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
  resolutionSource:
    | 'membership'
    | 'platform_switch'
    | 'public_domain'
    | 'public_subdomain'
    | 'public_slug';
  actorEmail: string | null;
  actorRole: string | null;
  isPlatformOperator: boolean;
}

export type HostRouteDecision =
  | { kind: 'platform'; host: string }
  | {
      kind: 'tenant';
      host: string;
      tenant: PlatformTenant;
      source: 'public_domain' | 'public_subdomain';
    };

function getPlatformPublicHosts(): Set<string> {
  const configured = (process.env.PLATFORM_PUBLIC_HOSTS || 'usekoji.rawdigital.tech')
    .split(',')
    .map((h) => h.trim().toLowerCase().replace(/:\d+$/, ''))
    .filter(Boolean);
  return new Set(configured);
}

function getTenantSubdomainBase(): string {
  return (process.env.KOJI_TENANT_BASE_DOMAIN || 'rawdigital.tech')
    .trim()
    .toLowerCase()
    .replace(/^\.+/, '')
    .replace(/:\d+$/, '');
}

/**
 * Pure, deterministic host-header router separating:
 *  - `usekoji.rawdigital.tech` -> Public KOJI Platform (`/`, `/discover`)
 *  - `{slug}.rawdigital.tech` -> Tenant Storefront (exact slug match; `kojispace` exact label -> `koji-space`)
 *  - Verified Custom Domain -> Exact match in tenant storefront configs
 *  - Suspended/cancelled tenant -> throws 403 TENANT_SUSPENDED
 *  - Unknown host -> throws 404 TENANT_UNRESOLVED (NEVER falls back to KOJI SPACE!)
 */
export function resolveHostRoute(params: {
  rawHost: string;
  tenants: PlatformTenant[];
  customDomainMap: Record<string, string>; // lower(domain) -> tenantId
}): HostRouteDecision {
  const host = String(params.rawHost || '')
    .split(',')[0]
    .trim()
    .toLowerCase()
    .replace(/:\d+$/, '');

  if (!host) {
    throw new AuthorizationError(404, 'TENANT_UNRESOLVED', 'Empty host cannot be resolved.');
  }

  // 1. Official KOJI Public Platform Host (`usekoji.rawdigital.tech`)
  if (getPlatformPublicHosts().has(host)) {
    return { kind: 'platform', host };
  }

  // 2. Exact Verified Custom Domain lookup
  const customTenantId = params.customDomainMap[host];
  if (customTenantId) {
    const matched = params.tenants.find((t) => t.id === customTenantId);
    if (!matched) {
      throw new AuthorizationError(404, 'TENANT_NOT_FOUND', 'Configured domain tenant does not exist.');
    }
    if (matched.status === 'suspended' || matched.status === 'cancelled') {
      throw new AuthorizationError(403, 'TENANT_SUSPENDED', `Storefront is currently ${matched.status}.`);
    }
    return { kind: 'tenant', host, tenant: matched, source: 'public_domain' };
  }

  // 3. Exact Tenant Subdomain under `*.rawdigital.tech` (single-label subdomain ONLY; zero substring matching!)
  const baseDomain = getTenantSubdomainBase();
  const suffix = `.${baseDomain}`;
  if (baseDomain && host.endsWith(suffix)) {
    const subLabel = host.slice(0, -suffix.length);
    if (subLabel && !subLabel.includes('.')) {
      const normalizedCompact = subLabel.replace(/-/g, '');
      const matched = params.tenants.find(
        (t) =>
          t.slug.toLowerCase() === subLabel ||
          // Allows exact canonical `kojispace.rawdigital.tech` -> `koji-space` without any substring matching
          (subLabel === 'kojispace' && t.slug.toLowerCase() === 'koji-space') ||
          t.slug.toLowerCase().replace(/-/g, '') === normalizedCompact
      );
      if (matched) {
        if (matched.status === 'suspended' || matched.status === 'cancelled') {
          throw new AuthorizationError(403, 'TENANT_SUSPENDED', `Storefront is currently ${matched.status}.`);
        }
        return { kind: 'tenant', host, tenant: matched, source: 'public_subdomain' };
      }
    }
  }

  throw new AuthorizationError(
    404,
    'TENANT_UNRESOLVED',
    `Unregistered or unverified domain "${host}". Refusing fallback.`
  );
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
 * Non-platform actors CANNOT spoof tenantId via body, query, or header.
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
      throw new AuthorizationError(403, 'TENANT_CONTEXT_MISSING', 'No active tenant membership found for this account.');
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
 * - NEVER trusts arbitrary `X-Koji-Tenant-Id` from unauthenticated guests!
 * - Resolves strictly from verified Host / Subdomain / Registered Slug.
 * - Rejects `usekoji.rawdigital.tech` as platform-only (never resolves to a tenant).
 * - Rejects unknown/unverified domains (`404`) and suspended tenants (`403`) with ZERO fallback to KOJI SPACE.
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

  const tenants = await platformStore.listTenants();

  // 1. Exact registered slug match (e.g. /s/:slug)
  if (slugInput) {
    const matched = tenants.find((t) => t.slug.toLowerCase() === slugInput);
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

  // 2. Host / Subdomain / Verified Custom Domain resolution
  if (hostInput && hostInput !== 'localhost' && hostInput !== '127.0.0.1' && hostInput !== '[::1]') {
    const customDomainMap: Record<string, string> = {};
    if (ecosystemStore) {
      for (const t of tenants) {
        const cfg = await ecosystemStore.getStorefrontConfig(t.id);
        const cfgDomain = String(cfg.domain || '').trim().toLowerCase().replace(/:\d+$/, '');
        if (cfgDomain) customDomainMap[cfgDomain] = t.id;
      }
    }
    const decision = resolveHostRoute({ rawHost: hostInput, tenants, customDomainMap });
    if (decision.kind === 'platform') {
      throw new AuthorizationError(
        400,
        'PLATFORM_HOST_NOT_TENANT',
        'Public platform host does not resolve to a tenant storefront.'
      );
    }
    return {
      tenantId: decision.tenant.id,
      tenantSlug: decision.tenant.slug,
      tenantStatus: decision.tenant.status,
      resolutionSource: decision.source,
      actorEmail: null,
      actorRole: 'public',
      isPlatformOperator: false,
    };
  }

  throw new AuthorizationError(
    404,
    'TENANT_UNRESOLVED',
    'Could not resolve a verified tenant from host or registered slug. Refusing silent fallback.'
  );
}
