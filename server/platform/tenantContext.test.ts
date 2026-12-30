import assert from 'node:assert/strict';
import { KOJI_FEATURE_CATALOG } from './featureCatalog';
import {
  AuthorizationError,
  assertFeatureAccess,
  hasEntitlement,
  resolveTenantContext,
  type TenantEntitlement,
  type VerifiedActor,
} from './tenantContext';

const actorA: VerifiedActor = {
  userId: 'usr-a',
  email: 'owner@kojispace.id',
  platformRole: 'tenant_user',
  memberships: [
    {
      tenantId: 'tenant-a',
      userId: 'usr-a',
      role: 'manager',
      allBranches: false,
      branchIds: ['branch-a1'],
      status: 'active',
    },
  ],
};

const branches = {
  'branch-a1': 'tenant-a',
  'branch-a2': 'tenant-a',
  'branch-b1': 'tenant-b',
};

// 1. Feature catalog has all 35 module groups
assert.equal(KOJI_FEATURE_CATALOG.length, 35, 'Catalog must contain exactly 35 module groups');

// 2. Valid tenant + allowed branch resolves cleanly
const ctx = resolveTenantContext({
  actor: actorA,
  requestedTenantId: 'tenant-a',
  requestedBranchId: 'branch-a1',
  branchOwnerTenantMap: branches,
});
assert.equal(ctx.tenantId, 'tenant-a');
assert.equal(ctx.branchId, 'branch-a1');

// 3. Cross-tenant access MUST fail
assert.throws(
  () =>
    resolveTenantContext({
      actor: actorA,
      requestedTenantId: 'tenant-b',
      branchOwnerTenantMap: branches,
    }),
  (err: unknown) => err instanceof AuthorizationError && err.code === 'TENANT_ACCESS_DENIED'
);

// 4. Branch belonging to Tenant B MUST fail under Tenant A context
assert.throws(
  () =>
    resolveTenantContext({
      actor: actorA,
      requestedTenantId: 'tenant-a',
      requestedBranchId: 'branch-b1',
      branchOwnerTenantMap: branches,
    }),
  (err: unknown) => err instanceof AuthorizationError && err.code === 'BRANCH_TENANT_MISMATCH'
);

// 5. Unauthorized branch inside same tenant MUST fail
assert.throws(
  () =>
    resolveTenantContext({
      actor: actorA,
      requestedTenantId: 'tenant-a',
      requestedBranchId: 'branch-a2',
      branchOwnerTenantMap: branches,
    }),
  (err: unknown) => err instanceof AuthorizationError && err.code === 'BRANCH_SCOPE_DENIED'
);

// 6. Entitlement precedence: override disables plan feature
const now = Date.now();
const entitlements: TenantEntitlement[] = [
  { tenantId: 'tenant-a', featureKey: 'rnd.product_development', source: 'plan', isEnabled: true, effectiveFrom: now - 1000 },
  { tenantId: 'tenant-a', featureKey: 'rnd.product_development', source: 'override', isEnabled: false, effectiveFrom: now - 500 },
  { tenantId: 'tenant-a', featureKey: 'pos.cashier', source: 'plan', isEnabled: true, effectiveFrom: now - 1000 },
];
assert.equal(hasEntitlement(entitlements, 'tenant-a', 'rnd.product_development', now), false);
assert.equal(hasEntitlement(entitlements, 'tenant-a', 'pos.cashier', now), true);

// 7. Entitlement before permission enforced
assert.throws(
  () =>
    assertFeatureAccess({
      ctx,
      entitlements,
      featureKey: 'rnd.product_development',
      allowedRoles: ['owner', 'manager'],
      nowMs: now,
    }),
  (err: unknown) => err instanceof AuthorizationError && err.code === 'ENTITLEMENT_REQUIRED'
);

// 8. Permission denied even when entitled
assert.throws(
  () =>
    assertFeatureAccess({
      ctx,
      entitlements,
      featureKey: 'pos.cashier',
      allowedRoles: ['owner'],
      nowMs: now,
    }),
  (err: unknown) => err instanceof AuthorizationError && err.code === 'PERMISSION_DENIED'
);

console.log('ALL_TENANT_ISOLATION_AND_ENTITLEMENT_TESTS_PASSED (8/8)');
