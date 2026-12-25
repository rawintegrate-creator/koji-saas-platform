import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { nowMs, safeJsonParse, type SaasDb } from './saasDb';
import { getClientIp, logAuditEvent, type createTenantContextResolver } from './tenantContext';

type TenantContextResolver = ReturnType<typeof createTenantContextResolver>;

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < buf.length; i++) {
    value = (value << 8) | buf[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(str: string): Buffer {
  const cleaned = str.replace(/=+$/g, '').replace(/\s+/g, '').toUpperCase();
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < cleaned.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) throw new Error('Invalid Base32 character');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/**
 * Generates an RFC 6238 TOTP code (6 digits, 30s period, HMAC-SHA1).
 */
export function generateTotpCode(secretBase32: string, timestampMs = Date.now(), stepSec = 30): string {
  const key = base32Decode(secretBase32);
  const counter = Math.floor(timestampMs / 1000 / stepSec);
  const msg = Buffer.alloc(8);
  msg.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  msg.writeUInt32BE(counter >>> 0, 4);
  const digest = crypto.createHmac('sha1', key).update(msg).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

export function verifyTotpCode(secretBase32: string, token: string, window = 1, timestampMs = Date.now()): boolean {
  return verifyTotpWithStep(secretBase32, token, window, timestampMs) !== null;
}

/**
 * Returns the matched 30-second TOTP time step when valid, or null when invalid.
 * Callers persist this step to block same-window replay attacks.
 */
export function verifyTotpWithStep(
  secretBase32: string,
  token: string,
  window = 1,
  timestampMs = Date.now()
): number | null {
  const normalized = String(token || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) return null;
  const targetBuf = Buffer.from(normalized, 'utf8');
  const baseStep = Math.floor(timestampMs / 1000 / 30);
  for (let delta = -window; delta <= window; delta++) {
    const step = baseStep + delta;
    const candidate = generateTotpCode(secretBase32, step * 30_000);
    if (crypto.timingSafeEqual(Buffer.from(candidate, 'utf8'), targetBuf)) return step;
  }
  return null;
}

function hashCode(raw: string): string {
  return crypto.createHash('sha256').update(raw.trim().toUpperCase()).digest('hex');
}

export function ensureMfaTables(saasDb: SaasDb): void {
  saasDb.db.exec(`
    CREATE TABLE IF NOT EXISTS mfa_enrollments (
      email TEXT PRIMARY KEY,
      secret_base32 TEXT NOT NULL,
      recovery_hashes_json TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 0,
      last_totp_step INTEGER,
      verified_at INTEGER,
      updated_at INTEGER NOT NULL
    );
  `);
  // Safe additive migration for pre-Phase-11 SQLite databases
  try {
    saasDb.db.exec(`ALTER TABLE mfa_enrollments ADD COLUMN last_totp_step INTEGER`);
  } catch {
    // Column already exists
  }
}

function generateRecoveryCodes(): { plain: string[]; hashes: string[] } {
  const plain = Array.from({ length: 8 }, () =>
    `${crypto.randomBytes(2).toString('hex').toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`
  );
  return { plain, hashes: plain.map(hashCode) };
}

export interface MfaLoginCheckResult {
  required: boolean;
  ok: boolean;
  code?: 'MFA_REQUIRED' | 'MFA_INVALID' | 'MFA_REPLAY';
  method?: 'totp' | 'recovery_code';
  error?: string;
}

/**
 * Enforces TOTP MFA during login whenever:
 *  - The user has MFA enabled in `mfa_enrollments`, OR
 *  - The user is a `platform_operator` with an active enrollment (or `MFA_ENFORCE_PLATFORM_OPERATORS=true`).
 */
export function createPlatformMfaLoginHook(saasDb: SaasDb) {
  ensureMfaTables(saasDb);
  const { db } = saasDb;

  return (email: string, suppliedCode?: string): MfaLoginCheckResult => {
    const enrollment = db
      .prepare(`SELECT secret_base32, recovery_hashes_json, enabled, last_totp_step FROM mfa_enrollments WHERE lower(email) = lower(?)`)
      .get(email) as { secret_base32: string; recovery_hashes_json: string; enabled: number; last_totp_step: number | null } | undefined;

    const platformUser = db
      .prepare(`SELECT platform_role, active FROM platform_users WHERE lower(email) = lower(?)`)
      .get(email) as { platform_role: string; active: number } | undefined;

    const isOperator = Boolean(platformUser && platformUser.active === 1 && platformUser.platform_role !== 'none');
    const requireOperatorEnrollment = isOperator && process.env.MFA_ENFORCE_PLATFORM_OPERATORS === 'true';

    if (!enrollment?.enabled && !requireOperatorEnrollment) {
      return { required: false, ok: true };
    }

    if (!enrollment?.enabled && requireOperatorEnrollment) {
      logAuditEvent(db, {
        actorType: 'platform',
        actorEmail: email,
        action: 'security.mfa_login_blocked_unenrolled',
        targetType: 'user',
        targetId: email,
      });
      return {
        required: true,
        ok: false,
        code: 'MFA_REQUIRED',
        error: 'Platform operator account requires TOTP MFA enrollment before signing in.',
      };
    }

    const code = String(suppliedCode || '').trim();
    if (!code) {
      return {
        required: true,
        ok: false,
        code: 'MFA_REQUIRED',
        error: 'TOTP MFA verification code required.',
      };
    }

    const matchedStep = verifyTotpWithStep(enrollment!.secret_base32, code);
    if (matchedStep !== null) {
      if (enrollment!.last_totp_step !== null && matchedStep <= enrollment!.last_totp_step) {
        logAuditEvent(db, {
          actorType: isOperator ? 'platform' : 'tenant',
          actorEmail: email,
          action: 'security.mfa_replay_blocked',
          targetType: 'user',
          targetId: email,
        });
        return {
          required: true,
          ok: false,
          code: 'MFA_REPLAY',
          error: 'MFA code was already used. Wait for the next 30-second code.',
        };
      }
      db.prepare(`UPDATE mfa_enrollments SET last_totp_step = ?, updated_at = ? WHERE lower(email) = lower(?)`).run(
        matchedStep,
        nowMs(),
        email
      );
      logAuditEvent(db, {
        actorType: isOperator ? 'platform' : 'tenant',
        actorEmail: email,
        action: 'security.mfa_login_verified',
        targetType: 'user',
        targetId: email,
        metadata: { method: 'totp' },
      });
      return { required: true, ok: true, method: 'totp' };
    }

    const hashes = safeJsonParse<string[]>(enrollment!.recovery_hashes_json, []);
    const idx = hashes.indexOf(hashCode(code));
    if (idx !== -1) {
      hashes.splice(idx, 1);
      db.prepare(`UPDATE mfa_enrollments SET recovery_hashes_json = ?, updated_at = ? WHERE lower(email) = lower(?)`).run(
        JSON.stringify(hashes),
        nowMs(),
        email
      );
      logAuditEvent(db, {
        actorType: isOperator ? 'platform' : 'tenant',
        actorEmail: email,
        action: 'security.mfa_login_verified',
        targetType: 'user',
        targetId: email,
        metadata: { method: 'recovery_code', remaining: hashes.length },
      });
      return { required: true, ok: true, method: 'recovery_code' };
    }

    logAuditEvent(db, {
      actorType: isOperator ? 'platform' : 'tenant',
      actorEmail: email,
      action: 'security.mfa_login_failed',
      targetType: 'user',
      targetId: email,
    });
    return {
      required: true,
      ok: false,
      code: 'MFA_INVALID',
      error: 'Invalid MFA verification code.',
    };
  };
}

export function registerTotpMfaRoutes(
  app: Express,
  saasDb: SaasDb,
  ctx: TenantContextResolver
): void {
  ensureMfaTables(saasDb);
  const { db } = saasDb;

  app.get('/api/saas/mfa/status', async (req: Request, res: Response) => {
    const actor = await ctx.resolveActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const row = db
      .prepare(`SELECT enabled, verified_at, recovery_hashes_json FROM mfa_enrollments WHERE lower(email) = lower(?)`)
      .get(actor.email) as { enabled: number; verified_at: number | null; recovery_hashes_json: string } | undefined;
    const recoveryRemaining = row ? safeJsonParse<string[]>(row.recovery_hashes_json, []).length : 0;
    res.json({ enabled: Boolean(row?.enabled), verifiedAt: row?.verified_at ?? null, recoveryCodesRemaining: recoveryRemaining });
  });

  app.post('/api/saas/mfa/enroll', async (req: Request, res: Response) => {
    const actor = await ctx.resolveActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const secret = base32Encode(crypto.randomBytes(20));
    const { plain: recoveryCodes, hashes: recoveryHashes } = generateRecoveryCodes();

    db.prepare(`
      INSERT INTO mfa_enrollments (email, secret_base32, recovery_hashes_json, enabled, last_totp_step, updated_at)
      VALUES (?, ?, ?, 0, NULL, ?)
      ON CONFLICT(email) DO UPDATE SET
        secret_base32 = excluded.secret_base32,
        recovery_hashes_json = excluded.recovery_hashes_json,
        enabled = 0,
        last_totp_step = NULL,
        verified_at = NULL,
        updated_at = excluded.updated_at
    `).run(actor.email, secret, JSON.stringify(recoveryHashes), nowMs());

    const otpauthUri = `otpauth://totp/KOJI:${encodeURIComponent(actor.email)}?secret=${secret}&issuer=KOJI`;
    res.status(201).json({ secret, otpauthUri, recoveryCodesOnce: recoveryCodes });
  });

  app.post('/api/saas/mfa/verify', async (req: Request, res: Response) => {
    const actor = await ctx.resolveActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const code = String(req.body?.code || '').trim();
    const row = db
      .prepare(`SELECT secret_base32, recovery_hashes_json, enabled, last_totp_step FROM mfa_enrollments WHERE lower(email) = lower(?)`)
      .get(actor.email) as { secret_base32: string; recovery_hashes_json: string; enabled: number; last_totp_step: number | null } | undefined;
    if (!row) {
      res.status(404).json({ error: 'No MFA enrollment found for this account.' });
      return;
    }

    const matchedStep = verifyTotpWithStep(row.secret_base32, code);
    if (matchedStep !== null) {
      if (row.last_totp_step !== null && matchedStep <= row.last_totp_step) {
        logAuditEvent(db, { actorType: actor.isPlatformOperator ? 'platform' : 'tenant', actorEmail: actor.email, action: 'security.mfa_replay_blocked', targetType: 'user', targetId: actor.email, ipAddress: getClientIp(req) });
        res.status(401).json({ error: 'MFA code was already used. Wait for the next 30-second code.', code: 'MFA_REPLAY' });
        return;
      }
      const ts = nowMs();
      db.prepare(`UPDATE mfa_enrollments SET enabled = 1, last_totp_step = ?, verified_at = ?, updated_at = ? WHERE lower(email) = lower(?)`).run(matchedStep, ts, ts, actor.email);
      db.prepare(`UPDATE platform_users SET mfa_enabled = 1 WHERE lower(email) = lower(?)`).run(actor.email);
      logAuditEvent(db, { actorType: actor.isPlatformOperator ? 'platform' : 'tenant', actorEmail: actor.email, action: 'security.mfa_verified', targetType: 'user', targetId: actor.email, ipAddress: getClientIp(req) });
      res.json({ ok: true, method: 'totp', enabled: true });
      return;
    }

    // Single-use recovery code fallback
    const hashes = safeJsonParse<string[]>(row.recovery_hashes_json, []);
    const incomingHash = hashCode(code);
    const idx = hashes.indexOf(incomingHash);
    if (idx !== -1) {
      hashes.splice(idx, 1);
      db.prepare(`UPDATE mfa_enrollments SET recovery_hashes_json = ?, updated_at = ? WHERE lower(email) = lower(?)`).run(JSON.stringify(hashes), nowMs(), actor.email);
      logAuditEvent(db, { actorType: actor.isPlatformOperator ? 'platform' : 'tenant', actorEmail: actor.email, action: 'security.mfa_recovery_used', targetType: 'user', targetId: actor.email, ipAddress: getClientIp(req) });
      res.json({ ok: true, method: 'recovery_code', recoveryCodesRemaining: hashes.length });
      return;
    }

    res.status(401).json({ error: 'Invalid MFA verification code.', code: 'MFA_INVALID' });
  });

  app.post('/api/saas/mfa/recovery-codes/rotate', async (req: Request, res: Response) => {
    const actor = await ctx.resolveActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const code = String(req.body?.code || '').trim();
    const row = db
      .prepare(`SELECT secret_base32 FROM mfa_enrollments WHERE lower(email) = lower(?) AND enabled = 1`)
      .get(actor.email) as { secret_base32: string } | undefined;
    if (!row || !verifyTotpCode(row.secret_base32, code)) {
      res.status(401).json({ error: 'Valid current TOTP code required to rotate recovery codes.' });
      return;
    }
    const { plain: recoveryCodes, hashes: recoveryHashes } = generateRecoveryCodes();
    db.prepare(`UPDATE mfa_enrollments SET recovery_hashes_json = ?, updated_at = ? WHERE lower(email) = lower(?)`).run(
      JSON.stringify(recoveryHashes),
      nowMs(),
      actor.email
    );
    logAuditEvent(db, { actorType: actor.isPlatformOperator ? 'platform' : 'tenant', actorEmail: actor.email, action: 'security.mfa_recovery_rotated', targetType: 'user', targetId: actor.email, ipAddress: getClientIp(req) });
    res.json({ ok: true, recoveryCodesOnce: recoveryCodes });
  });

  app.post('/api/saas/mfa/disable', async (req: Request, res: Response) => {
    const actor = await ctx.resolveActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const code = String(req.body?.code || '').trim();
    const row = db
      .prepare(`SELECT secret_base32 FROM mfa_enrollments WHERE lower(email) = lower(?) AND enabled = 1`)
      .get(actor.email) as { secret_base32: string } | undefined;
    if (!row || !verifyTotpCode(row.secret_base32, code)) {
      res.status(401).json({ error: 'Valid current TOTP code required to disable MFA.' });
      return;
    }
    db.prepare(`DELETE FROM mfa_enrollments WHERE lower(email) = lower(?)`).run(actor.email);
    db.prepare(`UPDATE platform_users SET mfa_enabled = 0 WHERE lower(email) = lower(?)`).run(actor.email);
    logAuditEvent(db, { actorType: actor.isPlatformOperator ? 'platform' : 'tenant', actorEmail: actor.email, action: 'security.mfa_disabled', targetType: 'user', targetId: actor.email, ipAddress: getClientIp(req) });
    res.json({ ok: true, enabled: false });
  });
}

/**
 * Pure async MFA service backed by `AsyncDatabase` (PostgreSQL 16 FORCE RLS compatible).
 * Uses zero `node:sqlite` imports or synchronous calls.
 */
export function createAsyncMfaService(asyncDb: import('./asyncDb').AsyncDatabase) {
  const parseRecoveryHashes = (val: unknown): string[] => {
    if (Array.isArray(val)) return val.map(String);
    if (typeof val === 'string') return safeJsonParse<string[]>(val, []);
    return [];
  };

  return {
    async enroll(email: string) {
      const secret = base32Encode(crypto.randomBytes(20));
      const { plain: recoveryCodes, hashes: recoveryHashes } = generateRecoveryCodes();
      await asyncDb.withTransaction({ tenantId: null, userEmail: email }, async (tx) => {
        await tx.execute(
          `INSERT INTO mfa_enrollments (email, secret_base32, recovery_hashes_json, enabled, last_totp_step)
           VALUES (?, ?, ?, ?, NULL)
           ON CONFLICT (email) DO UPDATE SET
             secret_base32 = EXCLUDED.secret_base32,
             recovery_hashes_json = EXCLUDED.recovery_hashes_json,
             enabled = EXCLUDED.enabled,
             last_totp_step = NULL,
             verified_at = NULL`,
          [email, secret, JSON.stringify(recoveryHashes), false]
        );
      });
      return {
        secret,
        otpauthUri: `otpauth://totp/KOJI:${encodeURIComponent(email)}?secret=${secret}&issuer=KOJI`,
        recoveryCodesOnce: recoveryCodes,
      };
    },

    async verify(email: string, code: string): Promise<MfaLoginCheckResult> {
      return asyncDb.withTransaction({ tenantId: null, userEmail: email }, async (tx) => {
        const row = await tx.queryOne<{
          secret_base32: string;
          recovery_hashes_json: unknown;
          enabled: boolean | number;
          last_totp_step: string | number | null;
        }>(
          `SELECT secret_base32, recovery_hashes_json, enabled, last_totp_step FROM mfa_enrollments WHERE lower(email) = lower(?)`,
          [email]
        );
        if (!row) {
          return { required: true, ok: false, code: 'MFA_INVALID', error: 'No MFA enrollment found.' };
        }
        const lastStep = row.last_totp_step === null || row.last_totp_step === undefined ? null : Number(row.last_totp_step);
        const step = verifyTotpWithStep(row.secret_base32, code);
        if (step !== null) {
          if (lastStep !== null && step <= lastStep) {
            return { required: true, ok: false, code: 'MFA_REPLAY', error: 'MFA code already used.' };
          }
          await tx.execute(
            `UPDATE mfa_enrollments SET enabled = ?, last_totp_step = ? WHERE lower(email) = lower(?)`,
            [true, step, email]
          );
          return { required: true, ok: true, method: 'totp' };
        }
        const hashes = parseRecoveryHashes(row.recovery_hashes_json);
        const idx = hashes.indexOf(hashCode(code));
        if (idx !== -1) {
          hashes.splice(idx, 1);
          await tx.execute(
            `UPDATE mfa_enrollments SET recovery_hashes_json = ? WHERE lower(email) = lower(?)`,
            [JSON.stringify(hashes), email]
          );
          return { required: true, ok: true, method: 'recovery_code' };
        }
        return { required: true, ok: false, code: 'MFA_INVALID', error: 'Invalid MFA verification code.' };
      });
    },

    async rotateRecoveryCodes(email: string, code: string): Promise<{ ok: boolean; recoveryCodesOnce?: string[] }> {
      return asyncDb.withTransaction({ tenantId: null, userEmail: email }, async (tx) => {
        const row = await tx.queryOne<{ secret_base32: string; enabled: boolean | number }>(
          `SELECT secret_base32, enabled FROM mfa_enrollments WHERE lower(email) = lower(?)`,
          [email]
        );
        if (!row || !row.enabled || !verifyTotpCode(row.secret_base32, code)) {
          return { ok: false };
        }
        const { plain, hashes } = generateRecoveryCodes();
        await tx.execute(
          `UPDATE mfa_enrollments SET recovery_hashes_json = ? WHERE lower(email) = lower(?)`,
          [JSON.stringify(hashes), email]
        );
        return { ok: true, recoveryCodesOnce: plain };
      });
    },

    async disable(email: string, code: string): Promise<boolean> {
      return asyncDb.withTransaction({ tenantId: null, userEmail: email }, async (tx) => {
        const row = await tx.queryOne<{ secret_base32: string; enabled: boolean | number }>(
          `SELECT secret_base32, enabled FROM mfa_enrollments WHERE lower(email) = lower(?)`,
          [email]
        );
        if (!row || !row.enabled || !verifyTotpCode(row.secret_base32, code)) return false;
        await tx.execute(`DELETE FROM mfa_enrollments WHERE lower(email) = lower(?)`, [email]);
        return true;
      });
    },
  };
}
