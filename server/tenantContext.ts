import type { NextFunction, Request, Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { nowMs, uid, type PlatformRole, type TenantRole } from './saasDb';
import type { ResolvedStaffCaller } from './staffAuth';

export interface PlatformActorRow {
  id: string;
  email: string;
  name: string;
  platform_role: PlatformRole;
  active: number;
}

export interface TenantMembershipRow {
  id: string;
  tenant_id: string;
  user_email: string;
  user_name: string;
  role: TenantRole;
  branch_scope: 'all' | 'restricted';
  status: 'active' | 'invited' | 'suspended';
  tenant_name: string;
  tenant_slug: string;
  tenant_status: string;
  website_type: 'flagship_3d' | 'standard_builder';
  is_flagship: number;
}

export interface SaasActorContext {
  email: string;
  name: string;
  staffCaller: ResolvedStaffCaller;
  isPlatformOperator: boolean;
  platformUser: PlatformActorRow | null;
  memberships: TenantMembershipRow[];
}

export interface ResolvedTenantAccess {
  actor: SaasActorContext;
  tenantId: string;
  tenantSlug: string;
  tenantName: string;
  websiteType: 'flagship_3d' | 'standard_builder';
  isFlagship: boolean;
  role: TenantRole | 'platform_support_grant';
  viaSupportGrantId?: string;
  branchScope: 'all' | 'restricted';
  allowedBranchIds: string[]; // empty when branchScope === 'all'
}

export const TENANT_ROLE_PERMISSIONS: Record<string, string[]> = {
  owner: ['*'],
  manager: [
    'dashboard:read',
    'website:read', 'website:write', 'website:publish',
    'commerce:read', 'commerce:write', 'commerce:refund',
    'orders:read', 'orders:write', 'orders:refund',
    'customers:read', 'customers:write',
    'inbox:read', 'inbox:write', 'inbox:assign',
    'ai:read', 'ai:use', 'ai:approve',
    'hospitality:read', 'hospitality:write',
    'finance:read', 'finance:write',
    'inventory:read', 'inventory:write',
    'crm:read', 'crm:write',
    'automations:read', 'automations:write',
    'analytics:read',
    'branches:read', 'branches:write',
    'files:write',
    'members:read', 'members:write',
    'billing:read',
    'audit:read',
  ],
  admin: [
    'dashboard:read',
    'website:read', 'website:write',
    'commerce:read', 'commerce:write',
    'orders:read', 'orders:write',
    'customers:read', 'customers:write',
    'inbox:read', 'inbox:write', 'inbox:assign',
    'ai:read', 'ai:use',
    'hospitality:read', 'hospitality:write',
    'finance:read',
    'inventory:read', 'inventory:write',
    'crm:read', 'crm:write',
    'automations:read',
    'analytics:read',
    'branches:read',
    'files:write',
    'members:read',
    'audit:read',
  ],
  warehouse: ['dashboard:read', 'commerce:read', 'commerce:write', 'inventory:read', 'inventory:write', 'orders:read', 'branches:read'],
  kasir: ['dashboard:read', 'commerce:read', 'orders:read', 'orders:write', 'customers:read', 'customers:write', 'crm:read', 'crm:write', 'inbox:read', 'inbox:write'],
  barista: ['dashboard:read', 'orders:read', 'orders:write', 'inbox:read'],
  runner: ['dashboard:read', 'orders:read', 'orders:write'],
  support: ['dashboard:read', 'orders:read', 'customers:read', 'crm:read', 'crm:write', 'inbox:read', 'inbox:write', 'inbox:assign', 'ai:read', 'ai:use'],
  platform_support_grant: ['dashboard:read', 'website:read', 'commerce:read', 'orders:read', 'customers:read', 'finance:read', 'inventory:read', 'crm:read', 'automations:read', 'analytics:read', 'inbox:read', 'ai:read', 'hospitality:read', 'branches:read', 'audit:read'],
};

export function hasTenantPermission(role: string, permission: string): boolean {
  const perms = TENANT_ROLE_PERMISSIONS[role] || [];
  return perms.includes('*') || perms.includes(permission);
}

export function getClientIp(req: Request): string {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || req.ip || req.socket?.remoteAddress || 'unknown';
}

export function securityHeadersMiddleware(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(self), microphone=()');
  next();
}

interface RateBucket {
  count: number;
  resetAt: number;
}

export function createRateLimiter(options: { windowMs: number; max: number; name: string }) {
  const buckets = new Map<string, RateBucket>();
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [k, b] of buckets.entries()) {
      if (now >= b.resetAt) buckets.delete(k);
    }
  }, Math.max(30_000, options.windowMs));
  if (typeof timer.unref === 'function') timer.unref();

  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${options.name}:${getClientIp(req)}`;
    const now = Date.now();
    let bucket = buckets.get(key);
    if (!bucket || now >= bucket.resetAt) {
      bucket = { count: 0, resetAt: now + options.windowMs };
      buckets.set(key, bucket);
    }
    bucket.count += 1;
    res.setHeader('X-RateLimit-Limit', String(options.max));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, options.max - bucket.count)));
    if (bucket.count > options.max) {
      res.status(429).json({
        error: 'Rate limit exceeded. Please wait before retrying.',
        code: 'RATE_LIMITED',
      });
      return;
    }
    next();
  };
}

export function logAuditEvent(
  db: DatabaseSync,
  params: {
    tenantId?: string | null;
    branchId?: string | null;
    actorType: 'platform' | 'tenant' | 'customer' | 'system';
    actorEmail: string;
    action: string;
    targetType: string;
    targetId?: string | null;
    metadata?: Record<string, unknown>;
    ipAddress?: string;
  }
): void {
  db.prepare(`
    INSERT INTO audit_events (
      id, tenant_id, branch_id, actor_type, actor_email, action,
      target_type, target_id, metadata_json, ip_address, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    uid('aud'),
    params.tenantId ?? null,
    params.branchId ?? null,
    params.actorType,
    params.actorEmail,
    params.action,
    params.targetType,
    params.targetId ?? null,
    JSON.stringify(params.metadata || {}),
    params.ipAddress || '',
    nowMs()
  );
}

export function checkTenantPlanQuota(
  db: DatabaseSync,
  tenantId: string,
  resource: 'branches' | 'staff' | 'products'
): { allowed: boolean; current: number; limit: number; planName: string } {
  const sub = db
    .prepare(`
      SELECT p.name AS plan_name, p.max_branches, p.max_staff, p.max_products
      FROM subscriptions s JOIN plans p ON p.id = s.plan_id
      WHERE s.tenant_id = ? AND s.status IN ('trialing', 'active', 'past_due')
      ORDER BY s.created_at DESC LIMIT 1
    `)
    .get(tenantId) as
    | { plan_name: string; max_branches: number; max_staff: number; max_products: number }
    | undefined;

  const planName = sub?.plan_name || 'Default Starter';
  let current = 0;
  let limit = 1;

  if (resource === 'branches') {
    limit = Number(sub?.max_branches ?? 1);
    current = Number(
      (db.prepare(`SELECT COUNT(*) AS cnt FROM branches WHERE tenant_id = ? AND status = 'active'`).get(tenantId) as { cnt: number }).cnt
    );
  } else if (resource === 'staff') {
    limit = Number(sub?.max_staff ?? 8);
    current = Number(
      (db.prepare(`SELECT COUNT(*) AS cnt FROM tenant_memberships WHERE tenant_id = ? AND status = 'active'`).get(tenantId) as { cnt: number }).cnt
    );
  } else {
    limit = Number(sub?.max_products ?? 100);
    current = Number(
      (db.prepare(`SELECT COUNT(*) AS cnt FROM commerce_products WHERE tenant_id = ? AND status != 'archived'`).get(tenantId) as { cnt: number }).cnt
    );
  }

  return { allowed: current < limit, current, limit, planName };
}

export function createTenantContextResolver(
  db: DatabaseSync,
  resolveAuthenticatedCaller: (req: Request) => Promise<ResolvedStaffCaller | null>,
  verifyCsrf: (req: Request) => boolean
) {
  const getPlatformUser = (email: string): PlatformActorRow | null => {
    const row = db
      .prepare(`SELECT id, email, name, platform_role, active FROM platform_users WHERE lower(email) = lower(?) AND active = 1`)
      .get(email) as PlatformActorRow | undefined;
    return row ?? null;
  };

  const getMemberships = (email: string): TenantMembershipRow[] => {
    return db
      .prepare(`
        SELECT m.id, m.tenant_id, m.user_email, m.user_name, m.role, m.branch_scope, m.status,
               t.name AS tenant_name, t.slug AS tenant_slug, t.status AS tenant_status,
               t.website_type, t.is_flagship
        FROM tenant_memberships m
        JOIN tenants t ON t.id = m.tenant_id
        WHERE lower(m.user_email) = lower(?) AND m.status = 'active' AND t.status != 'archived'
        ORDER BY t.is_flagship DESC, t.created_at ASC
      `)
      .all(email) as unknown as TenantMembershipRow[];
  };

  const resolveActor = async (req: Request): Promise<SaasActorContext | null> => {
    const caller = await resolveAuthenticatedCaller(req);
    if (!caller) return null;
    const email = caller.email.toLowerCase();
    // Enforce revoked_sessions timestamp check for signed portal tokens
    if (typeof caller.tokenIat === 'number') {
      try {
        const rev = db
          .prepare(`SELECT MAX(revoked_before) AS rb FROM revoked_sessions WHERE lower(email) = lower(?)`)
          .get(email) as { rb: number | null } | undefined;
        if (rev?.rb && caller.tokenIat <= rev.rb) {
          return null;
        }
      } catch {
        // Table may not exist in minimal unit contexts
      }
    }
    const platformUser = getPlatformUser(email);
    const memberships = getMemberships(email);
    return {
      email,
      name: caller.account?.name || email.split('@')[0],
      staffCaller: caller,
      isPlatformOperator: Boolean(platformUser),
      platformUser,
      memberships,
    };
  };

  const requirePlatformOperator = async (
    req: Request,
    res: Response,
    options?: { csrf?: boolean; roles?: PlatformRole[] }
  ): Promise<SaasActorContext | null> => {
    const actor = await resolveActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHENTICATED' });
      return null;
    }
    if (options?.csrf && !verifyCsrf(req)) {
      res.status(403).json({ error: 'Invalid CSRF request header.', code: 'CSRF_INVALID' });
      return null;
    }
    if (!actor.isPlatformOperator || !actor.platformUser) {
      logAuditEvent(db, {
        actorType: 'tenant',
        actorEmail: actor.email,
        action: 'super_admin.access_denied',
        targetType: 'route',
        targetId: req.path,
        ipAddress: getClientIp(req),
      });
      res.status(403).json({
        error: 'RAW DIGITAL TECH platform operator authorization required.',
        code: 'PLATFORM_FORBIDDEN',
      });
      return null;
    }
    if (options?.roles && !options.roles.includes(actor.platformUser.platform_role)) {
      res.status(403).json({
        error: 'Insufficient platform role for this operation.',
        code: 'PLATFORM_ROLE_FORBIDDEN',
      });
      return null;
    }
    return actor;
  };

  const resolveRequestedTenantId = (req: Request): string => {
    const headerId = String(req.headers['x-tenant-id'] || '').trim();
    const queryId = String(req.query.tenantId || '').trim();
    const bodyId = typeof req.body?.tenantId === 'string' ? req.body.tenantId.trim() : '';
    return headerId || queryId || bodyId || '';
  };

  const resolveTenantAccess = async (
    req: Request,
    res: Response,
    options?: { permission?: string; csrf?: boolean; branchId?: string | null }
  ): Promise<ResolvedTenantAccess | null> => {
    const actor = await resolveActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHENTICATED' });
      return null;
    }
    if (options?.csrf && !verifyCsrf(req)) {
      res.status(403).json({ error: 'Invalid CSRF request header.', code: 'CSRF_INVALID' });
      return null;
    }

    const requestedTenantId = resolveRequestedTenantId(req);

    // Explicitly validate requested tenant against verified memberships or active support grant.
    // NEVER trust a raw client tenantId without server-side verification!
    let targetMembership: TenantMembershipRow | undefined;
    let viaSupportGrantId: string | undefined;

    if (requestedTenantId) {
      targetMembership = actor.memberships.find((m) => m.tenant_id === requestedTenantId);
      if (!targetMembership && actor.isPlatformOperator && actor.platformUser) {
        // Check for an active, unexpired, non-revoked audited support access grant
        const grant = db
          .prepare(`
            SELECT id FROM support_access_grants
            WHERE tenant_id = ? AND platform_user_id = ? AND revoked_at IS NULL AND expires_at > ?
            ORDER BY created_at DESC LIMIT 1
          `)
          .get(requestedTenantId, actor.platformUser.id, nowMs()) as { id: string } | undefined;

        if (!grant) {
          logAuditEvent(db, {
            tenantId: requestedTenantId,
            actorType: 'platform',
            actorEmail: actor.email,
            action: 'tenant.access_denied_no_grant',
            targetType: 'tenant',
            targetId: requestedTenantId,
            metadata: { path: req.path },
            ipAddress: getClientIp(req),
          });
          res.status(403).json({
            error: 'No membership or active audited support grant for requested tenant.',
            code: 'TENANT_ACCESS_DENIED',
          });
          return null;
        }
        viaSupportGrantId = grant.id;
      } else if (!targetMembership) {
        logAuditEvent(db, {
          tenantId: requestedTenantId,
          actorType: 'tenant',
          actorEmail: actor.email,
          action: 'tenant.cross_tenant_denied',
          targetType: 'tenant',
          targetId: requestedTenantId,
          metadata: { path: req.path, method: req.method },
          ipAddress: getClientIp(req),
        });
        res.status(403).json({
          error: 'Cross-tenant access denied. You do not belong to the requested tenant.',
          code: 'TENANT_ACCESS_DENIED',
        });
        return null;
      }
    } else {
      targetMembership = actor.memberships[0];
    }

    let resolved: ResolvedTenantAccess;

    if (targetMembership) {
      let allowedBranchIds: string[] = [];
      if (targetMembership.branch_scope === 'restricted') {
        const rows = db
          .prepare(`SELECT branch_id FROM branch_grants WHERE membership_id = ? AND tenant_id = ?`)
          .all(targetMembership.id, targetMembership.tenant_id) as Array<{ branch_id: string }>;
        allowedBranchIds = rows.map((r) => r.branch_id);
      }
      resolved = {
        actor,
        tenantId: targetMembership.tenant_id,
        tenantSlug: targetMembership.tenant_slug,
        tenantName: targetMembership.tenant_name,
        websiteType: targetMembership.website_type,
        isFlagship: Boolean(targetMembership.is_flagship),
        role: targetMembership.role,
        branchScope: targetMembership.branch_scope,
        allowedBranchIds,
      };
    } else if (viaSupportGrantId && requestedTenantId) {
      const tenant = db
        .prepare(`SELECT id, slug, name, website_type, is_flagship FROM tenants WHERE id = ?`)
        .get(requestedTenantId) as
        | { id: string; slug: string; name: string; website_type: 'flagship_3d' | 'standard_builder'; is_flagship: number }
        | undefined;
      if (!tenant) {
        res.status(404).json({ error: 'Tenant not found.', code: 'TENANT_NOT_FOUND' });
        return null;
      }
      resolved = {
        actor,
        tenantId: tenant.id,
        tenantSlug: tenant.slug,
        tenantName: tenant.name,
        websiteType: tenant.website_type,
        isFlagship: Boolean(tenant.is_flagship),
        role: 'platform_support_grant',
        viaSupportGrantId,
        branchScope: 'all',
        allowedBranchIds: [],
      };
    } else {
      res.status(403).json({
        error: 'No active tenant membership found for this account.',
        code: 'NO_TENANT_MEMBERSHIP',
      });
      return null;
    }

    // Check permission matrix
    if (options?.permission && !hasTenantPermission(resolved.role, options.permission)) {
      res.status(403).json({
        error: `Permission denied: requires ${options.permission}.`,
        code: 'PERMISSION_DENIED',
      });
      return null;
    }

    // Validate requested branch belongs to active tenant AND is within allowed branch scope
    const candidateBranchId =
      options?.branchId ??
      (typeof req.body?.branchId === 'string' ? req.body.branchId.trim() : '') ??
      String(req.query.branchId || '').trim();

    const effectiveBranchId = candidateBranchId || String(req.headers['x-branch-id'] || '').trim();
    if (effectiveBranchId) {
      const branch = db
        .prepare(`SELECT id, tenant_id FROM branches WHERE id = ? AND tenant_id = ?`)
        .get(effectiveBranchId, resolved.tenantId) as { id: string; tenant_id: string } | undefined;
      if (!branch) {
        logAuditEvent(db, {
          tenantId: resolved.tenantId,
          branchId: effectiveBranchId,
          actorType: viaSupportGrantId ? 'platform' : 'tenant',
          actorEmail: actor.email,
          action: 'branch.cross_tenant_or_invalid_denied',
          targetType: 'branch',
          targetId: effectiveBranchId,
          ipAddress: getClientIp(req),
        });
        res.status(403).json({
          error: 'Branch does not belong to the active tenant.',
          code: 'BRANCH_TENANT_MISMATCH',
        });
        return null;
      }
      if (resolved.branchScope === 'restricted' && !resolved.allowedBranchIds.includes(effectiveBranchId)) {
        res.status(403).json({
          error: 'You are not authorized to access this branch.',
          code: 'BRANCH_ACCESS_DENIED',
        });
        return null;
      }
    }

    return resolved;
  };

  return {
    resolveActor,
    requirePlatformOperator,
    resolveTenantAccess,
    getMemberships,
    getPlatformUser,
  };
}
