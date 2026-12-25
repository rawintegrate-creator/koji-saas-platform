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
  const normalized = String(token || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) return false;
  const targetBuf = Buffer.from(normalized, 'utf8');
  for (let delta = -window; delta <= window; delta++) {
    const candidate = generateTotpCode(secretBase32, timestampMs + delta * 30_000);
    if (crypto.timingSafeEqual(Buffer.from(candidate, 'utf8'), targetBuf)) return true;
  }
  return false;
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
      verified_at INTEGER,
      updated_at INTEGER NOT NULL
    );
  `);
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
    const recoveryCodes = Array.from({ length: 8 }, () =>
      `${crypto.randomBytes(2).toString('hex').toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`
    );
    const recoveryHashes = recoveryCodes.map(hashCode);

    db.prepare(`
      INSERT INTO mfa_enrollments (email, secret_base32, recovery_hashes_json, enabled, updated_at)
      VALUES (?, ?, ?, 0, ?)
      ON CONFLICT(email) DO UPDATE SET
        secret_base32 = excluded.secret_base32,
        recovery_hashes_json = excluded.recovery_hashes_json,
        enabled = 0,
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
      .prepare(`SELECT secret_base32, recovery_hashes_json, enabled FROM mfa_enrollments WHERE lower(email) = lower(?)`)
      .get(actor.email) as { secret_base32: string; recovery_hashes_json: string; enabled: number } | undefined;
    if (!row) {
      res.status(404).json({ error: 'No MFA enrollment found for this account.' });
      return;
    }

    if (verifyTotpCode(row.secret_base32, code)) {
      const ts = nowMs();
      db.prepare(`UPDATE mfa_enrollments SET enabled = 1, verified_at = ?, updated_at = ? WHERE lower(email) = lower(?)`).run(ts, ts, actor.email);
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
