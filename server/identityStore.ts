import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import { KOJI_FLAGSHIP_TENANT_ID, nowMs, uid, type SaasDb } from './saasDb';
import { getClientIp, logAuditEvent, checkTenantPlanQuota, type createTenantContextResolver } from './tenantContext';
import type { PortalStaffRole, StaffAccountRecord } from './staffAuth';

const VALID_PORTAL_ROLES = new Set<PortalStaffRole>(['owner', 'manager', 'admin', 'warehouse', 'barista', 'kasir', 'runner']);

export function createExternalStaffAccountLookup(saasDb: SaasDb): (email: string) => StaffAccountRecord | null {
  ensureIdentityTables(saasDb);
  return (email: string) => {
    const row = saasDb.db
      .prepare(`SELECT * FROM tenant_staff_accounts WHERE lower(email) = lower(?) AND active = 1 ORDER BY updated_at DESC LIMIT 1`)
      .get(email) as Record<string, unknown> | undefined;
    if (!row) return null;
    const rawRole = String(row.role || 'barista') as PortalStaffRole;
    const role: PortalStaffRole = VALID_PORTAL_ROLES.has(rawRole) ? rawRole : 'admin';
    const rawStatus = String(row.status || 'approved');
    const status = rawStatus === 'pending' || rawStatus === 'rejected' ? rawStatus : 'approved';
    return {
      id: String(row.id),
      name: String(row.name || email.split('@')[0]),
      phone: String(row.phone || ''),
      email: String(row.email),
      passwordHash: String(row.password_hash || ''),
      authMethod: 'email',
      requestedRole: role,
      role,
      area: 'Outlet',
      status,
      active: Boolean(row.active) && rawStatus !== 'suspended',
      createdAt: Number(row.created_at || nowMs()),
      updatedAt: Number(row.updated_at || nowMs()),
    };
  };
}

type TenantContextResolver = ReturnType<typeof createTenantContextResolver>;

function hashSecret(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPasswordScrypt(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function ensureIdentityTables(saasDb: SaasDb): void {
  saasDb.db.exec(`
    CREATE TABLE IF NOT EXISTS tenant_staff_accounts (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      email TEXT NOT NULL,
      name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')) DEFAULT 'approved',
      active INTEGER NOT NULL DEFAULT 1,
      mfa_enabled INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE (tenant_id, email),
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tenant_invitations (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      email TEXT NOT NULL,
      name TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL,
      branch_scope TEXT NOT NULL CHECK (branch_scope IN ('all', 'restricted')) DEFAULT 'all',
      branch_ids_json TEXT NOT NULL DEFAULT '[]',
      token_hash TEXT NOT NULL UNIQUE,
      invited_by TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      accepted_at INTEGER,
      revoked_at INTEGER,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at INTEGER NOT NULL,
      used_at INTEGER,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS revoked_sessions (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      tenant_id TEXT,
      revoked_before INTEGER NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      revoked_by TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_staff_acc_tenant ON tenant_staff_accounts(tenant_id, email);
    CREATE INDEX IF NOT EXISTS idx_invitations_tenant ON tenant_invitations(tenant_id, email);
    CREATE INDEX IF NOT EXISTS idx_revoked_email ON revoked_sessions(email, revoked_before DESC);
  `);
}

/**
 * Safely migrates legacy `data/staff-accounts.json` records into `tenant_staff_accounts`
 * scoped to KOJI_FLAGSHIP_TENANT_ID (idempotent, never overwrites existing records).
 */
export async function migrateStaffAccountsToSaasDb(
  saasDb: SaasDb,
  rootDir: string,
  tenantId = KOJI_FLAGSHIP_TENANT_ID
): Promise<{ migrated: number; skipped: number }> {
  ensureIdentityTables(saasDb);
  const filePath = path.resolve(rootDir, 'data', 'staff-accounts.json');
  let raw: string;
  try {
    raw = await fs.readFile(filePath, 'utf8');
  } catch {
    return { migrated: 0, skipped: 0 };
  }
  let list: Array<Record<string, unknown>> = [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) list = parsed;
  } catch {
    return { migrated: 0, skipped: 0 };
  }

  let migrated = 0;
  let skipped = 0;
  const ts = nowMs();

  saasDb.transaction(() => {
    const insertAcc = saasDb.db.prepare(`
      INSERT INTO tenant_staff_accounts (
        id, tenant_id, email, name, phone, password_hash, role, status, active, mfa_enabled, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
      ON CONFLICT DO NOTHING
    `);
    const insertMem = saasDb.db.prepare(`
      INSERT INTO tenant_memberships (
        id, tenant_id, user_email, user_name, role, branch_scope, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'all', 'active', ?, ?)
      ON CONFLICT DO NOTHING
    `);

    for (const acc of list) {
      const email = String(acc.email || '').trim().toLowerCase();
      if (!email) {
        skipped++;
        continue;
      }
      const status = ['pending', 'approved', 'rejected', 'suspended'].includes(String(acc.status))
        ? String(acc.status)
        : 'approved';
      const role = String(acc.role || 'barista');
      const r = insertAcc.run(
        String(acc.id || uid('stf')),
        tenantId,
        email,
        String(acc.name || email.split('@')[0]),
        String(acc.phone || ''),
        String(acc.passwordHash || ''),
        role,
        status,
        acc.active === false ? 0 : 1,
        Number(acc.createdAt || ts),
        Number(acc.updatedAt || ts)
      );
      if (Number(r.changes) > 0) {
        migrated++;
        if (status === 'approved' && acc.active !== false) {
          insertMem.run(uid('mem'), tenantId, email, String(acc.name || email.split('@')[0]), role, ts, ts);
        }
      } else {
        skipped++;
      }
    }
  });

  return { migrated, skipped };
}

export function isSessionRevoked(saasDb: SaasDb, email: string, tokenIssuedAtMs: number): boolean {
  const row = saasDb.db
    .prepare(`SELECT MAX(revoked_before) AS rb FROM revoked_sessions WHERE lower(email) = lower(?)`)
    .get(email) as { rb: number | null } | undefined;
  return Boolean(row?.rb && tokenIssuedAtMs <= row.rb);
}

export function registerIdentityRoutes(
  app: Express,
  saasDb: SaasDb,
  ctx: TenantContextResolver
): void {
  ensureIdentityTables(saasDb);
  const { db } = saasDb;

  // Public zero-PII tenant branding lookup for dedicated per-tenant login pages (/t/:slug/login)
  app.get('/api/public/tenant-auth/:slug', (req: Request, res: Response) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const tenant = db
      .prepare(`SELECT id, slug, name, brand_color, logo_url, website_type, status FROM tenants WHERE slug = ? AND status != 'archived'`)
      .get(slug) as Record<string, unknown> | undefined;
    if (!tenant) {
      res.status(404).json({ error: 'Workspace bisnis tidak ditemukan.' });
      return;
    }
    res.json({
      tenant: {
        id: String(tenant.id),
        slug: String(tenant.slug),
        name: String(tenant.name),
        brandColor: String(tenant.brand_color || '#1A3A24'),
        logoUrl: String(tenant.logo_url || ''),
        websiteType: String(tenant.website_type || 'standard_builder'),
      },
    });
  });

  // List invitations for active tenant
  app.get('/api/saas/invitations', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'members:read' });
    if (!access) return;
    const rows = db
      .prepare(`SELECT id, email, name, role, branch_scope, invited_by, expires_at, accepted_at, revoked_at, created_at FROM tenant_invitations WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 100`)
      .all(access.tenantId);
    res.json({ invitations: rows });
  });

  // Create secure, expiring, single-use staff invitation
  app.post('/api/saas/invitations', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'members:write', csrf: true });
    if (!access) return;
    const email = String(req.body?.email || '').trim().toLowerCase();
    const role = String(req.body?.role || 'kasir').trim();
    const name = String(req.body?.name || email.split('@')[0]).trim().slice(0, 80);
    const branchScope = req.body?.branchScope === 'restricted' ? 'restricted' : 'all';
    const branchIds: string[] = Array.isArray(req.body?.branchIds) ? req.body.branchIds.map(String) : [];

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Valid invitee email is required.' });
      return;
    }

    const quota = checkTenantPlanQuota(db, access.tenantId, 'staff');
    if (!quota.allowed) {
      res.status(402).json({
        error: `Staff limit reached for ${quota.planName} (${quota.current}/${quota.limit}). Upgrade plan to invite more staff.`,
        code: 'PLAN_LIMIT_REACHED',
        current: quota.current,
        limit: quota.limit,
      });
      return;
    }

    // Validate any restricted branches belong to active tenant
    if (branchScope === 'restricted') {
      for (const bid of branchIds) {
        const b = db.prepare(`SELECT id FROM branches WHERE id = ? AND tenant_id = ?`).get(bid, access.tenantId);
        if (!b) {
          res.status(403).json({ error: `Branch "${bid}" does not belong to active tenant.`, code: 'BRANCH_TENANT_MISMATCH' });
          return;
        }
      }
    }

    const rawToken = `inv_${crypto.randomBytes(24).toString('base64url')}`;
    const tokenHash = hashSecret(rawToken);
    const id = uid('invt');
    const ts = nowMs();
    const expiresAt = ts + 72 * 3600_000;

    db.prepare(`
      INSERT INTO tenant_invitations (
        id, tenant_id, email, name, role, branch_scope, branch_ids_json, token_hash, invited_by, expires_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, access.tenantId, email, name, role, branchScope, JSON.stringify(branchIds), tokenHash, access.actor.email, expiresAt, ts);

    logAuditEvent(db, {
      tenantId: access.tenantId,
      actorType: 'tenant',
      actorEmail: access.actor.email,
      action: 'identity.invitation_created',
      targetType: 'tenant_invitation',
      targetId: id,
      metadata: { email, role, branchScope },
      ipAddress: getClientIp(req),
    });

    res.status(201).json({
      id,
      email,
      role,
      expiresAt,
      inviteTokenOnce: rawToken,
    });
  });

  // Accept invitation (public endpoint using single-use token + password)
  app.post('/api/saas/invitations/accept', (req: Request, res: Response) => {
    const rawToken = String(req.body?.token || '').trim();
    const password = String(req.body?.password || '');
    const nameOverride = String(req.body?.name || '').trim().slice(0, 80);

    if (!rawToken || password.length < 8) {
      res.status(400).json({ error: 'Valid invite token and password (min 8 characters) are required.' });
      return;
    }

    const inv = db
      .prepare(`SELECT * FROM tenant_invitations WHERE token_hash = ?`)
      .get(hashSecret(rawToken)) as Record<string, unknown> | undefined;

    if (!inv || inv.revoked_at || inv.accepted_at || Number(inv.expires_at) < nowMs()) {
      res.status(400).json({ error: 'Invitation token is invalid, expired, or already used.', code: 'INVITE_INVALID' });
      return;
    }

    const ts = nowMs();
    const tenantId = String(inv.tenant_id);
    const email = String(inv.email);
    const name = nameOverride || String(inv.name || email.split('@')[0]);
    const role = String(inv.role);
    const branchScope = String(inv.branch_scope) === 'restricted' ? 'restricted' : 'all';
    let branchIds: string[] = [];
    try {
      branchIds = JSON.parse(String(inv.branch_ids_json || '[]'));
    } catch {
      branchIds = [];
    }

    const passwordHash = hashPasswordScrypt(password);
    const membershipId = uid('mem');

    saasDb.transaction(() => {
      db.prepare(`UPDATE tenant_invitations SET accepted_at = ? WHERE id = ?`).run(ts, String(inv.id));

      db.prepare(`
        INSERT INTO tenant_staff_accounts (
          id, tenant_id, email, name, phone, password_hash, role, status, active, mfa_enabled, created_at, updated_at
        ) VALUES (?, ?, ?, ?, '', ?, ?, 'approved', 1, 0, ?, ?)
        ON CONFLICT(tenant_id, email) DO UPDATE SET
          name = excluded.name,
          password_hash = excluded.password_hash,
          role = excluded.role,
          status = 'approved',
          active = 1,
          updated_at = excluded.updated_at
      `).run(uid('stf'), tenantId, email, name, passwordHash, role, ts, ts);

      db.prepare(`
        INSERT INTO tenant_memberships (
          id, tenant_id, user_email, user_name, role, branch_scope, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)
        ON CONFLICT(tenant_id, user_email) DO UPDATE SET
          role = excluded.role,
          branch_scope = excluded.branch_scope,
          status = 'active',
          updated_at = excluded.updated_at
      `).run(membershipId, tenantId, email, name, role, branchScope, ts, ts);

      if (branchScope === 'restricted') {
        const memRow = db.prepare(`SELECT id FROM tenant_memberships WHERE tenant_id = ? AND user_email = ?`).get(tenantId, email) as { id: string };
        for (const bid of branchIds) {
          db.prepare(`INSERT INTO branch_grants (membership_id, tenant_id, branch_id, created_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING`).run(memRow.id, tenantId, bid, ts);
        }
      }

      logAuditEvent(db, {
        tenantId,
        actorType: 'tenant',
        actorEmail: email,
        action: 'identity.invitation_accepted',
        targetType: 'tenant_invitation',
        targetId: String(inv.id),
        metadata: { role, branchScope },
        ipAddress: getClientIp(req),
      });
    });

    const tenantInfo = db.prepare(`SELECT slug, name FROM tenants WHERE id = ?`).get(tenantId) as
      | { slug?: string; name?: string }
      | undefined;
    res.json({
      ok: true,
      tenantId,
      tenantSlug: tenantInfo?.slug || '',
      tenantName: tenantInfo?.name || '',
      email,
      role,
    });
  });

  // Password Reset Request & Confirm (hashed single-use token)
  app.post('/api/staff-auth/reset-request', (req: Request, res: Response) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Valid email is required.' });
      return;
    }
    const rawToken = `rst_${crypto.randomBytes(24).toString('base64url')}`;
    const ts = nowMs();
    db.prepare(`
      INSERT INTO password_reset_tokens (id, email, token_hash, expires_at, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(uid('rst'), email, hashSecret(rawToken), ts + 30 * 60_000, ts);

    logAuditEvent(db, {
      actorType: 'tenant',
      actorEmail: email,
      action: 'identity.password_reset_requested',
      targetType: 'password_reset',
      ipAddress: getClientIp(req),
    });

    // In production without SMTP configured, token is returned ONLY in non-production/test mode;
    // when NODE_ENV=production without SMTP, do not leak reset tokens in public HTTP response!
    const smtpConfigured = Boolean(process.env.SMTP_HOST);
    res.json({
      ok: true,
      emailDelivery: smtpConfigured ? 'queued' : 'smtp_not_configured',
      ...(process.env.NODE_ENV !== 'production' ? { devResetTokenOnce: rawToken } : {}),
    });
  });

  app.post('/api/staff-auth/reset-confirm', (req: Request, res: Response) => {
    const rawToken = String(req.body?.token || '').trim();
    const newPassword = String(req.body?.newPassword || '');
    if (!rawToken || newPassword.length < 8) {
      res.status(400).json({ error: 'Valid reset token and newPassword (min 8 chars) are required.' });
      return;
    }
    const row = db
      .prepare(`SELECT * FROM password_reset_tokens WHERE token_hash = ?`)
      .get(hashSecret(rawToken)) as Record<string, unknown> | undefined;

    if (!row || row.used_at || Number(row.expires_at) < nowMs()) {
      res.status(400).json({ error: 'Reset token is invalid or expired.', code: 'RESET_TOKEN_INVALID' });
      return;
    }

    const ts = nowMs();
    const email = String(row.email);
    const passwordHash = hashPasswordScrypt(newPassword);

    saasDb.transaction(() => {
      db.prepare(`UPDATE password_reset_tokens SET used_at = ? WHERE id = ?`).run(ts, String(row.id));
      db.prepare(`UPDATE tenant_staff_accounts SET password_hash = ?, updated_at = ? WHERE lower(email) = lower(?)`).run(
        passwordHash,
        ts,
        email
      );
      // Revoke all prior sessions upon password reset
      db.prepare(`
        INSERT INTO revoked_sessions (id, email, revoked_before, reason, revoked_by, created_at)
        VALUES (?, ?, ?, 'password_reset', ?, ?)
      `).run(uid('rev'), email, ts, email, ts);
      logAuditEvent(db, {
        actorType: 'tenant',
        actorEmail: email,
        action: 'identity.password_reset_confirmed',
        targetType: 'password_reset',
        targetId: String(row.id),
        ipAddress: getClientIp(req),
      });
    });

    res.json({ ok: true, sessionsRevoked: true });
  });

  // Session Revocation
  app.post('/api/saas/sessions/revoke-all', async (req: Request, res: Response) => {
    const access = await ctx.resolveTenantAccess(req, res, { permission: 'members:write', csrf: true });
    if (!access) return;
    const targetEmail = String(req.body?.email || access.actor.email).trim().toLowerCase();
    const ts = nowMs();
    db.prepare(`
      INSERT INTO revoked_sessions (id, email, tenant_id, revoked_before, reason, revoked_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(uid('rev'), targetEmail, access.tenantId, ts, String(req.body?.reason || 'manual_revocation'), access.actor.email, ts);

    logAuditEvent(db, {
      tenantId: access.tenantId,
      actorType: 'tenant',
      actorEmail: access.actor.email,
      action: 'identity.sessions_revoked',
      targetType: 'user',
      targetId: targetEmail,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, email: targetEmail, revokedBefore: ts });
  });
}
