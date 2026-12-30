import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { ResolvedStaffCaller } from '../staffAuth';
import type { EcosystemStore } from './ecosystemStore';
import type { PlatformStore } from './platformStore';
import { AuthorizationError } from './tenantContext';
import {
  resolveAuthenticatedTenantContext,
  resolvePublicTenantContext,
  type AuthoritativeTenantContext,
} from './tenantResolver';

const tenantAls = new AsyncLocalStorage<AuthoritativeTenantContext>();

export function runWithTenantContext<T>(ctx: AuthoritativeTenantContext, fn: () => T): T {
  return tenantAls.run(ctx, fn);
}

export function getActiveTenantContext(): AuthoritativeTenantContext | undefined {
  return tenantAls.getStore();
}

export function getActiveRequestTenantId(): string | undefined {
  return tenantAls.getStore()?.tenantId;
}

const TENANT_SCOPED_PREFIXES = [
  '/api/ops',
  '/api/backoffice',
  '/api/erp',
  '/api/members',
  '/api/chat',
  '/api/knowledge',
  '/api/notifications',
  '/api/site-config',
  '/api/group-orders',
  '/api/settings',
  '/api/products',
];

function isTenantScopedPath(pathname: string): boolean {
  return TENANT_SCOPED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function isLocalLoopbackHost(hostHeader: string): boolean {
  const clean = hostHeader.split(',')[0].trim().toLowerCase().replace(/:\d+$/, '');
  return !clean || clean === 'localhost' || clean === '127.0.0.1' || clean === '[::1]';
}

export interface TenantMiddlewareDeps {
  platformStore: PlatformStore;
  ecosystemStore?: EcosystemStore | null;
  resolveStaffCaller: (req: Request) => Promise<ResolvedStaffCaller | null>;
  resolveMemberTenantId?: (req: Request) => string | null;
}

/**
 * Authoritative Express middleware that binds AsyncLocalStorage TenantContext
 * for every tenant-scoped API path.
 *
 * Security behavior:
 * - Authenticated staff callers: tenant resolved strictly from verified memberships
 *   (or audited platform operator switch). Forged tenantId returns 403.
 * - Authenticated member callers: tenant resolved from signed member JWT claim.
 * - Public storefront / kiosk / group-order callers:
 *   - Must pass a verified custom domain, registered slug, or explicit registered tenantId.
 *   - Unknown or unverified domains return 404 (ZERO silent fallback to tenant-koji-space).
 *   - Suspended/cancelled tenants return 403.
 *   - If STRICT_TENANT_CONTEXT=true, even loopback requests without explicit tenant fail closed (400/404).
 */
export function createTenantIsolationMiddleware(deps: TenantMiddlewareDeps): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    const pathname = req.path || '';
    if (!isTenantScopedPath(pathname)) {
      next();
      return;
    }

    try {
      // 1. Authenticated Staff / Platform Operator (highest authority)
      const staffCaller = await deps.resolveStaffCaller(req).catch(() => null);
      if (staffCaller) {
        const ctx = await resolveAuthenticatedTenantContext(req, staffCaller, deps.platformStore);
        runWithTenantContext(ctx, () => next());
        return;
      }

      // 2. Authenticated Customer Member JWT (when supplied)
      const memberTenant = deps.resolveMemberTenantId ? deps.resolveMemberTenantId(req) : null;
      if (memberTenant) {
        const requestedBodyTenant =
          req.body && typeof req.body === 'object' && typeof req.body.tenantId === 'string'
            ? req.body.tenantId.trim()
            : '';
        const requestedHeaderTenant = String(req.headers['x-koji-tenant-id'] || '').trim();
        const requestedQueryTenant = typeof req.query.tenantId === 'string' ? req.query.tenantId.trim() : '';
        const forged = requestedHeaderTenant || requestedQueryTenant || requestedBodyTenant;
        if (forged && forged !== memberTenant) {
          res.status(403).json({
            error: 'Cross-tenant access denied: member session does not belong to requested tenant.',
            code: 'CROSS_TENANT_ACCESS_DENIED',
          });
          return;
        }
        const tenant = await deps.platformStore.getTenantById(memberTenant);
        if (!tenant) {
          res.status(404).json({ error: 'Member tenant not found.', code: 'TENANT_NOT_FOUND' });
          return;
        }
        if (tenant.status === 'suspended' || tenant.status === 'cancelled') {
          res.status(403).json({ error: `Tenant workspace is ${tenant.status}.`, code: 'TENANT_SUSPENDED' });
          return;
        }
        runWithTenantContext(
          {
            tenantId: tenant.id,
            tenantSlug: tenant.slug,
            tenantStatus: tenant.status,
            resolutionSource: 'membership',
            actorEmail: null,
            actorRole: 'member',
            isPlatformOperator: false,
          },
          () => next()
        );
        return;
      }

      // 3. Public endpoints: require verified host, registered slug, or registered tenantId
      const hostRaw = String(req.headers['x-forwarded-host'] || req.headers.host || '');
      const hasExplicitTenantHint = Boolean(
        req.query.slug ||
          req.query.host ||
          req.query.tenantId ||
          req.headers['x-koji-tenant-slug'] ||
          req.headers['x-koji-tenant-id'] ||
          (req.body && typeof req.body === 'object' && typeof req.body.tenantId === 'string' && req.body.tenantId.trim())
      );

      // Unknown external host OR explicit tenant/slug hint MUST pass strict resolver (never falls back!)
      if (hasExplicitTenantHint || !isLocalLoopbackHost(hostRaw)) {
        const ctx = await resolvePublicTenantContext(req, deps.platformStore, deps.ecosystemStore);
        runWithTenantContext(ctx, () => next());
        return;
      }

      // STRICT mode blocks even hint-less loopback requests
      if (process.env.STRICT_TENANT_CONTEXT === 'true') {
        res.status(400).json({
          error: 'Tenant context is required.',
          code: 'TENANT_CONTEXT_MISSING',
        });
        return;
      }

      // Note: Do NOT silently assign `tenant-koji-space` to protected/unauthenticated calls that
      // require auth (those routes still enforce 401/403 themselves). For strictly public local dev
      // requests (e.g. local Vite dev preview without custom domain), pass through with NO spoofed
      // auth context so individual route auth guards remain fail-closed.
      next();
    } catch (err) {
      if (err instanceof AuthorizationError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      res.status(500).json({ error: 'Tenant resolution error.' });
    }
  };
}
