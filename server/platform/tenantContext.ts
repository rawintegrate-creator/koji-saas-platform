/**
 * KOJI Server-Side Authorization & Tenant Context Primitives
 * Principles:
 * 1. Backend is authoritative (never trust raw client tenantId).
 * 2. Entitlement before permission.
 * 3. Outlet (branch) scope is explicitly verified against active tenant.
 */

export type PlatformRole =
  | 'platform_owner'
  | 'platform_admin'
  | 'support_agent'
  | 'billing_admin'
  | 'security_auditor'
  | 'tenant_user';

export type TenantRole =
  | 'owner'
  | 'hq_admin'
  | 'manager'
  | 'cashier'
  | 'barista'
  | 'kitchen'
  | 'waiter'
  | 'driver'
  | 'hr'
  | 'finance'
  | 'rnd'
  | 'investor';

export interface TenantEntitlement {
  tenantId: string;
  featureKey: string;
  source: 'plan' | 'addon' | 'override' | 'trial';
  isEnabled: boolean;
  effectiveFrom: number;
  effectiveUntil?: number | null;
}

export interface TenantMembership {
  tenantId: string;
  userId: string;
  role: TenantRole;
  allBranches: boolean;
  branchIds: string[];
  status: 'invited' | 'active' | 'suspended' | 'revoked';
}

export interface VerifiedActor {
  userId: string;
  email: string;
  platformRole: PlatformRole;
  memberships: TenantMembership[];
}

export interface ValidatedTenantContext {
  actor: VerifiedActor;
  tenantId: string;
  membership: TenantMembership;
  branchId: string | null;
}

export class AuthorizationError extends Error {
  statusCode: number;
  code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

/**
 * Resolves a trusted tenant context from a verified server actor and requested tenant/branch.
 * Rejects any cross-tenant or unauthorized branch access immediately.
 */
export function resolveTenantContext(params: {
  actor: VerifiedActor;
  requestedTenantId: string;
  requestedBranchId?: string | null;
  branchOwnerTenantMap: Record<string, string>;
}): ValidatedTenantContext {
  const { actor, requestedTenantId, requestedBranchId, branchOwnerTenantMap } = params;
  const tenantId = requestedTenantId?.trim();
  if (!tenantId) {
    throw new AuthorizationError(400, 'TENANT_CONTEXT_MISSING', 'Tenant context is required.');
  }

  const membership = actor.memberships.find(
    (m) => m.tenantId === tenantId && m.status === 'active'
  );
  if (!membership) {
    throw new AuthorizationError(
      403,
      'TENANT_ACCESS_DENIED',
      'Actor does not hold an active membership for the requested tenant.'
    );
  }

  let validatedBranchId: string | null = null;
  if (requestedBranchId && requestedBranchId.trim()) {
    const branchId = requestedBranchId.trim();
    const ownerTenant = branchOwnerTenantMap[branchId];
    if (!ownerTenant || ownerTenant !== tenantId) {
      throw new AuthorizationError(
        403,
        'BRANCH_TENANT_MISMATCH',
        'Requested branch does not belong to the active tenant.'
      );
    }
    if (!membership.allBranches && !membership.branchIds.includes(branchId)) {
      throw new AuthorizationError(
        403,
        'BRANCH_SCOPE_DENIED',
        'Actor is not authorized to access this branch.'
      );
    }
    validatedBranchId = branchId;
  }

  return { actor, tenantId, membership, branchId: validatedBranchId };
}

const SOURCE_PRECEDENCE: Record<TenantEntitlement['source'], number> = {
  override: 4,
  addon: 3,
  trial: 2,
  plan: 1,
};

/**
 * Evaluates effective entitlement for a tenant feature key using precedence:
 * override > addon > trial > plan. Respects effectiveFrom / effectiveUntil windows.
 */
export function hasEntitlement(
  entitlements: TenantEntitlement[],
  tenantId: string,
  featureKey: string,
  nowMs: number = Date.now()
): boolean {
  const active = entitlements
    .filter(
      (e) =>
        e.tenantId === tenantId &&
        e.featureKey === featureKey &&
        e.effectiveFrom <= nowMs &&
        (e.effectiveUntil == null || e.effectiveUntil > nowMs)
    )
    .sort((a, b) => SOURCE_PRECEDENCE[b.source] - SOURCE_PRECEDENCE[a.source]);

  if (active.length === 0) return false;
  return active[0].isEnabled;
}

/**
 * Enforces "Entitlement before permission" rule before any role check.
 */
export function assertFeatureAccess(params: {
  ctx: ValidatedTenantContext;
  entitlements: TenantEntitlement[];
  featureKey: string;
  allowedRoles: TenantRole[];
  nowMs?: number;
}): void {
  const { ctx, entitlements, featureKey, allowedRoles, nowMs } = params;
  if (!hasEntitlement(entitlements, ctx.tenantId, featureKey, nowMs)) {
    throw new AuthorizationError(
      403,
      'ENTITLEMENT_REQUIRED',
      `Tenant does not have an active entitlement for "${featureKey}".`
    );
  }
  if (!allowedRoles.includes(ctx.membership.role)) {
    throw new AuthorizationError(
      403,
      'PERMISSION_DENIED',
      `Role "${ctx.membership.role}" is not permitted to access "${featureKey}".`
    );
  }
}
