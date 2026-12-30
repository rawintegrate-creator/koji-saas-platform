import type { Request } from 'express';
import { isPlatformAdminCaller, type ResolvedStaffCaller } from '../staffAuth';
import { recordAuditEvent } from './auditLog';
import type { EcosystemStore } from './ecosystemStore';
import type { PlatformStore, PlatformTenant } from './platformStore';
import { AuthorizationError } from './tenantContext';

export interface AuthoritativeTenantContext {
  tenantId: string;
  tenantSlug: string;
  tenantStatus: PlatformTenant['status'];
  resolutionSource: 'membership' | 'platform_switch' | 'public_domain' | 'public_slug' | 'public_tenant_id';
  actorEmail: string | null;
  actorRole: string | null;
  isPlatformOperator: boolean;
}

function getActiveMemberships(caller: ResolvedStaffCaller): Array<{ tenantId: string; role: string; status: string }> {
  if (Array.isArray(caller.memberships) && caller.memberships.length > 0) {
    return caller.memberships.filter((m) => m.status === 'active');
  }
  if (caller.tenantId && caller.tenantId.trim()) {
    return [{ tenantId: caller.tenantId.trim(), role: caller.role, status: 'active' }];
  }
  return [];
}

/**
 * Resolves the authoritative TenantContext for an authenticated staff/platform request.
 *
 * Security invariants:
 * - Non-platform actors CANNOT spoof tenantId via body, query, or header.
 * - Attempting to target an unauthorized tenant throws 403 CROSS_TENANT_ACCESS_DENIED.
 * - Missing membership throws 403 TENANT_CONTEXT_MISSING (fail closed).
 * - Suspended/cancelled tenants throw 403 TENANT_SUSPENDED for tenant actors.
 * - Platform operators explicitly switching tenant context are audited.
 */
export async function resolveAuthenticatedTenantContext(
  req: Request,
  caller: ResolvedStaffCaller | null,
  platformStore: PlatformStore,
  options: { requireActiveTenant?: boolean } = {}
): Promise<AuthoritativeTenantContext> {
  if (!caller) {
    throw new AuthorizationError(401, 'AUTHENTICATION_REQUIRED', 'Authentication required.');
  }

  const isPlatformOp = isPlatformAdminCaller(caller);
  const memberships = getActiveMemberships(caller);

  // Explicit tenant switch headers/params (NEVER trusted unless verified against memberships or platform admin)
  const headerTenant = String(req.headers['x-koji-tenant-id'] || '').trim();
  const queryTenant = typeof req.query.tenantId === 'string' ? req.query.tenantId.trim() : '';
  const bodyTenant =
    req.body && typeof req.body === 'object' && typeof req.body.tenantId === 'string'
      ? req.body.tenantId.trim()
      : '';
  const requestedTenantId = headerTenant || queryTenant || bodyTenant;

  let resolvedTenantId = '';
  let resolutionSource: AuthoritativeTenantContext['resolutionSource'] = 'membership';

  if (isPlatformOp) {
    if (requestedTenantId) {
      resolvedTenantId = requestedTenantId;
      resolutionSource = 'platform_switch';
      recordAuditEvent({
        actorUserId: caller.email,
        actorRole: caller.platformRole || 'platform_admin',
        tenantId: requestedTenantId,
        action: 'platform.tenant_context_switch',
        targetType: 'tenant',
        targetId: requestedTenantId,
        reason: `Explicit platform operator switch via ${headerTenant ? 'header' : queryTenant ? 'query' : 'body'}`,
      });
    } else if (memberships.length > 0) {
      resolvedTenantId = memberships[0].tenantId;
      resolutionSource = 'membership';
    } else {
      throw new AuthorizationError(400, 'TENANT_CONTEXT_MISSING', 'Target tenantId is required for platform operation.');
    }
  } else {
    if (memberships.length === 0) {
      throw new AuthorizationError(
        403,
        'TENANT_CONTEXT_MISSING',
        'No active tenant membership found for this account.'
      );
    }

    if (requestedTenantId) {
      const authorized = memberships.some((m) => m.tenantId === requestedTenantId);
      if (!authorized) {
        throw new AuthorizationError(
          403,
          'CROSS_TENANT_ACCESS_DENIED',
          'Cross-tenant access denied: requested tenantId does not match authenticated membership.'
        );
      }
      resolvedTenantId = requestedTenantId;
    } else {
      resolvedTenantId = memberships[0].tenantId;
    }
  }

  const tenant = await platformStore.getTenantById(resolvedTenantId);
  if (!tenant) {
    throw new AuthorizationError(404, 'TENANT_NOT_FOUND', `Tenant "${resolvedTenantId}" does not exist.`);
  }

  const requireActive = options.requireActiveTenant !== false;
  if (requireActive && !isPlatformOp && (tenant.status === 'suspended' || tenant.status === 'cancelled')) {
    throw new AuthorizationError(403, 'TENANT_SUSPENDED', `Tenant workspace is ${tenant.status}.`);
  }

  return {
    tenantId: tenant.id,
    tenantSlug: tenant.slug,
    tenantStatus: tenant.status,
    resolutionSource,
    actorEmail: caller.email,
    actorRole: caller.role,
    isPlatformOperator: isPlatformOp,
  };
}

/**
 * Resolves a public storefront / kiosk / display request to a VERIFIED tenant identity.
 *
 * Security invariants:
 * - NO substring matching (`host.includes('kojispace')` is FORBIDDEN).
 * - NO silent fallback to `tenant-koji-space` on unknown or unverified domains!
 * - Rejects suspended or cancelled tenants safely (403).
 */
export async function resolvePublicTenantContext(
  req: Request,
  platformStore: PlatformStore,
  ecosystemStore?: EcosystemStore | null
): Promise<AuthoritativeTenantContext> {
  const hostInput = String(req.query.host || req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase()
    .replace(/:\d+$/, '');
  const slugInput = String(req.query.slug || req.headers['x-koji-tenant-slug'] || '')
    .trim()
    .toLowerCase();
  const explicitTenantId = String(
    req.query.tenantId || req.headers['x-koji-tenant-id'] || ''
  ).trim();

  const tenants = await platformStore.listTenants();

  // 1. Exact registered slug match
  if (slugInput) {
    const matched = tenants.find((t) => t.slug.toLowerCase() === slugInput || t.id === slugInput);
    if (!matched) {
      throw new AuthorizationError(404, 'TENANT_NOT_FOUND', `Unregistered tenant slug: "${slugInput}".`);
    }
    if (matched.status === 'suspended' || matched.status === 'cancelled') {
      throw new AuthorizationError(403, 'TENANT_SUSPENDED', 'This storefront is currently unavailable.');
    }
    return {
      tenantId: matched.id,
      tenantSlug: matched.slug,
      tenantStatus: matched.status,
      resolutionSource: 'public_slug',
      actorEmail: null,
      actorRole: 'public',
      isPlatformOperator: false,
    };
  }

  // 2. Exact verified custom domain match from storefrontConfigs
  if (hostInput && hostInput !== 'localhost' && hostInput !== '127.0.0.1' && ecosystemStore) {
    for (const t of tenants) {
      const cfg = await ecosystemStore.getStorefrontConfig(t.id);
      const cfgDomain = String(cfg.domain || '').trim().toLowerCase().replace(/:\d+$/, '');
      if (cfgDomain && cfgDomain === hostInput) {
        if (t.status === 'suspended' || t.status === 'cancelled') {
          throw new AuthorizationError(403, 'TENANT_SUSPENDED', 'This storefront is currently unavailable.');
        }
        return {
          tenantId: t.id,
          tenantSlug: t.slug,
          tenantStatus: t.status,
          resolutionSource: 'public_domain',
          actorEmail: null,
          actorRole: 'public',
          isPlatformOperator: false,
        };
      }
    }
  }

  // 3. Explicit registered tenantId (e.g. kiosk / QR table / explicit storefront link)
  if (explicitTenantId) {
    const matched = tenants.find((t) => t.id === explicitTenantId || t.slug === explicitTenantId);
    if (!matched) {
      throw new AuthorizationError(404, 'TENANT_NOT_FOUND', `Unregistered tenant: "${explicitTenantId}".`);
    }
    if (matched.status === 'suspended' || matched.status === 'cancelled') {
      throw new AuthorizationError(403, 'TENANT_SUSPENDED', 'This storefront is currently unavailable.');
    }
    return {
      tenantId: matched.id,
      tenantSlug: matched.slug,
      tenantStatus: matched.status,
      resolutionSource: 'public_tenant_id',
      actorEmail: null,
      actorRole: 'public',
      isPlatformOperator: false,
    };
  }

  throw new AuthorizationError(
    404,
    'TENANT_UNRESOLVED',
    'Could not resolve a verified tenant for this domain or request. Refusing silent fallback.'
  );
}
