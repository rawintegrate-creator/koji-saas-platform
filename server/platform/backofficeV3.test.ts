import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { getMemberSessionSecret } from '../memberStore';
import { registerBackofficeV3Routes } from './backofficeV3Routes';
import { registerEcosystemRoutes } from './ecosystemRoutes';
import { registerPlatformRoutes } from './platformRoutes';
import { registerOpsStoreRoutes } from '../opsStore';
import { registerErpStoreRoutes } from '../erpStore';
import { defaultStorefrontSnapshot } from '../commerce/commerceStore';
import { runWithTenantContext } from './tenantAsyncContext';
import type { ResolvedStaffCaller } from '../staffAuth';

async function reqJson(
  baseUrl: string,
  method: string,
  urlPath: string,
  opts: { token?: string; body?: unknown; headers?: Record<string, string> } = {}
) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
      ...(opts.headers || {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

async function run() {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'koji-bo-v3-'));
  const app = express();
  app.use(express.json());

  const tA = 'tenant-koji-space';
  const tB = 'tenant-beta-roast';

  const makeCaller = (overrides: Partial<ResolvedStaffCaller> & { email: string; role: ResolvedStaffCaller['role']; tenantId: string }): ResolvedStaffCaller => ({
    ...overrides,
    authSource: overrides.authSource ?? 'bearer',
    platformRole: overrides.platformRole ?? 'tenant_user',
    memberships: overrides.memberships ?? [{ tenantId: overrides.tenantId, role: overrides.role, status: 'active' }],
    account: {
      id: overrides.email,
      name: overrides.email,
      phone: '-',
      email: overrides.email,
      authMethod: 'email',
      requestedRole: overrides.role,
      role: overrides.role,
      area: 'Operations',
      status: 'approved',
      active: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
  });

  const tokenMap: Record<string, ResolvedStaffCaller> = {
    'tok-owner-a': makeCaller({ email: 'owner-a@koji.local', role: 'owner', tenantId: tA }),
    'tok-mgr-a': makeCaller({ email: 'mgr-a@koji.local', role: 'manager', tenantId: tA }),
    'tok-owner-b': makeCaller({ email: 'owner-b@beta.local', role: 'owner', tenantId: tB }),
    'tok-support': makeCaller({
      email: 'support@rawdigital.tech',
      role: 'owner',
      tenantId: 'tenant-platform',
      platformRole: 'platform_support' as any,
      memberships: [],
    }),
  };

  const resolveCaller = async (req: express.Request): Promise<ResolvedStaffCaller | null> => {
    const auth = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    return tokenMap[auth] || null;
  };
  const verifyCsrf = () => true;

  const platformStore = registerPlatformRoutes(app, tmpDir, resolveCaller, verifyCsrf);
  registerEcosystemRoutes(app, tmpDir, platformStore, resolveCaller, verifyCsrf);
  registerBackofficeV3Routes(app, tmpDir, platformStore, resolveCaller, verifyCsrf);

  // Bind tenant async context for opsStore tests using the caller's tenantId
  app.use('/api/ops', async (req, _res, next) => {
    const caller = await resolveCaller(req);
    const tid = caller?.memberships?.[0]?.tenantId || tA;
    runWithTenantContext(
      { tenantId: tid, tenantSlug: tid, resolutionSource: 'authenticated_membership' } as any,
      () => next()
    );
  });
  registerOpsStoreRoutes(app, tmpDir, resolveCaller, verifyCsrf);
  registerErpStoreRoutes(app, tmpDir, resolveCaller, verifyCsrf);

  // Seed Tenant B
  await platformStore.createTenant({
    slug: 'beta-roast',
    name: 'Beta Roast',
    plan: 'enterprise',
    actorUserId: 'platform@rawdigital.tech',
    actorRole: 'platform_owner',
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  try {
    // 1. Navigation Builder Security (§48.1)
    const badRoute = await reqJson(baseUrl, 'PUT', '/api/backoffice-v3/navigation/draft', {
      token: 'tok-owner-a',
      body: { items: [{ id: 'x', label: 'Evil', routeKey: 'javascript:alert(1)', icon: 'Store', featureKey: 'pos.cashier', visibleRoles: ['owner'], sortOrder: 1, visible: true }] },
    });
    assert.equal(badRoute.status, 400, 'Unregistered / javascript: routeKey MUST be rejected');

    const badIcon = await reqJson(baseUrl, 'PUT', '/api/backoffice-v3/navigation/draft', {
      token: 'tok-owner-a',
      body: { items: [{ id: 'x', label: 'SVG', routeKey: 'overview', icon: '<svg onload=alert(1)>', featureKey: 'portal.owner', visibleRoles: ['owner'], sortOrder: 1, visible: true }] },
    });
    assert.equal(badIcon.status, 400, 'Inline SVG icon MUST be rejected');

    // Plain manager CANNOT publish navigation
    const mgrPub = await reqJson(baseUrl, 'POST', '/api/backoffice-v3/navigation/publish', { token: 'tok-mgr-a', body: {} });
    assert.equal(mgrPub.status, 403, 'Manager without backoffice.navigation.publish MUST get 403');

    // Owner CAN publish & restore
    const ownPub = await reqJson(baseUrl, 'POST', '/api/backoffice-v3/navigation/publish', { token: 'tok-owner-a', body: {} });
    assert.equal(ownPub.status, 201);
    const restored = await reqJson(baseUrl, 'POST', '/api/backoffice-v3/navigation/restore/1', { token: 'tok-owner-a', body: {} });
    assert.equal(restored.status, 201);

    // Cross-tenant isolation: Tenant B cannot access Tenant A nav via spoofed header
    const crossNav = await reqJson(baseUrl, 'GET', '/api/backoffice-v3/navigation', {
      token: 'tok-owner-b',
      headers: { 'X-Koji-Tenant-Id': tA },
    });
    assert.equal(crossNav.status, 403, 'Tenant B spoofing X-Koji-Tenant-Id=Tenant A MUST get 403');

    // 2. Dynamic Form Builder Security & Immutable Submission Snapshot
    const badExpr = await reqJson(baseUrl, 'POST', '/api/backoffice-v3/forms', {
      token: 'tok-owner-a',
      body: {
        name: 'Unsafe Form',
        extensionPoint: 'inspection',
        fields: [{ id: 'f1', key: 'bad', label: 'Bad Calc', fieldType: 'computed', required: false, computedExpression: 'process.env.SECRET' }],
      },
    });
    assert.equal(badExpr.status, 400, 'Unsafe computed expression MUST be rejected with 400');

    const okForm = await reqJson(baseUrl, 'POST', '/api/backoffice-v3/forms', {
      token: 'tok-owner-a',
      body: {
        name: 'Chiller Check',
        extensionPoint: 'inspection',
        allowNihil: true,
        fields: [
          { id: 'f1', key: 'temp_c', label: 'Temp v1', fieldType: 'number', required: true },
          { id: 'f2', key: 'score', label: 'Score', fieldType: 'computed', required: false, computedExpression: 'field.temp_c * 2 + 1' },
        ],
      },
    });
    assert.equal(okForm.status, 201);
    const formId = okForm.json.form.id;

    const v1Pub = await reqJson(baseUrl, 'POST', `/api/backoffice-v3/forms/${formId}/publish`, { token: 'tok-owner-a', body: {} });
    assert.equal(v1Pub.status, 201);
    const v1Id = v1Pub.json.version.id;

    const sub = await reqJson(baseUrl, 'POST', `/api/backoffice-v3/forms/${formId}/submissions`, {
      token: 'tok-owner-a',
      body: { answers: { temp_c: 4 } },
    });
    assert.equal(sub.status, 201);
    assert.equal(sub.json.submission.formVersionId, v1Id);
    assert.equal(sub.json.submission.schemaSnapshot[0].label, 'Temp v1');

    // Update & publish v2 — old submission MUST keep v1 label snapshot!
    await reqJson(baseUrl, 'PUT', `/api/backoffice-v3/forms/${formId}/draft`, {
      token: 'tok-owner-a',
      body: { fields: [{ id: 'f1', key: 'temp_c', label: 'Temp v2 Renamed', fieldType: 'number', required: true }] },
    });
    await reqJson(baseUrl, 'POST', `/api/backoffice-v3/forms/${formId}/publish`, { token: 'tok-owner-a', body: {} });
    const formsAfter = await reqJson(baseUrl, 'GET', '/api/backoffice-v3/forms', { token: 'tok-owner-a' });
    const oldSub = formsAfter.json.submissions.find((s: any) => s.id === sub.json.submission.id);
    assert.equal(oldSub.formVersionId, v1Id, 'Historical submission MUST remain pinned to v1 formVersionId');
    assert.equal(oldSub.schemaSnapshot[0].label, 'Temp v1', 'Historical submission snapshot MUST be immutable');

    // 3. Shift Builder V3: isSystemCore protection & migration enforcement
    const shifts0 = await reqJson(baseUrl, 'GET', '/api/backoffice-v3/shifts/v3', { token: 'tok-owner-a' });
    assert.equal(shifts0.status, 200);
    const delCore = await reqJson(baseUrl, 'PUT', '/api/backoffice-v3/shifts/v3', {
      token: 'tok-owner-a',
      body: {
        expectedVersion: shifts0.json.version,
        columns: shifts0.json.columns.map((c: any) => ({ ...c, tasks: (c.tasks || []).filter((t: any) => !t.isSystemCore) })),
      },
    });
    assert.equal(delCore.status, 409, 'Deleting isSystemCore task MUST return 409');

    const delColNoMig = await reqJson(baseUrl, 'PUT', '/api/backoffice-v3/shifts/v3', {
      token: 'tok-owner-a',
      body: { expectedVersion: shifts0.json.version, columns: [shifts0.json.columns[0]] },
    });
    assert.equal(delColNoMig.status, 400, 'Removing non-empty column without migrateTasksToColumnId MUST return 400');

    const execLog = await reqJson(baseUrl, 'POST', '/api/backoffice-v3/shifts/v3/executions', {
      token: 'tok-owner-a',
      body: { shiftDate: '2026-12-30', completions: [{ taskId: 'task-core-cash', done: true }] },
    });
    assert.equal(execLog.status, 201);
    assert.equal(execLog.json.executionLog.schemaVersion, shifts0.json.version);

    // 4. R&D Trade-Secret Isolation (§48.1): platform_support denied 403
    const supportRnd = await reqJson(baseUrl, 'GET', '/api/rnd/ingredients', {
      token: 'tok-support',
      headers: { 'X-Koji-Tenant-Id': tA },
    });
    assert.equal(supportRnd.status, 403, 'platform_support MUST be denied default read access to R&D formulas/ingredients');

    // 5. R&D Immutable Release SHA-256 snapshotHash
    const rel = await platformStore.releaseRndProject({
      tenantId: tA,
      projectId: 'rnd-001',
      actorUserId: 'owner-a@koji.local',
      actorRole: 'owner',
    });
    assert.ok(rel.releasedSnapshot?.snapshotHash && rel.releasedSnapshot.snapshotHash.length === 64, 'Release snapshot MUST contain SHA-256 snapshotHash');

    // 6. P0 §47 Member Secret fail-closed guard
    const prevEnv = process.env.NODE_ENV;
    const prevReq = process.env.REQUIRE_STABLE_SECRETS;
    const prevM = process.env.MEMBER_SESSION_SECRET;
    const prevS = process.env.STAFF_SESSION_SECRET;
    try {
      process.env.NODE_ENV = 'production';
      process.env.REQUIRE_STABLE_SECRETS = 'true';
      delete process.env.MEMBER_SESSION_SECRET;
      delete process.env.STAFF_SESSION_SECRET;
      assert.throws(() => getMemberSessionSecret(), /REQUIRE_STABLE_SECRETS/, 'Production must fail closed without stable session secret');
    } finally {
      if (prevEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = prevEnv;
      if (prevReq === undefined) delete process.env.REQUIRE_STABLE_SECRETS; else process.env.REQUIRE_STABLE_SECRETS = prevReq;
      if (prevM === undefined) delete process.env.MEMBER_SESSION_SECRET; else process.env.MEMBER_SESSION_SECRET = prevM;
      if (prevS === undefined) delete process.env.STAFF_SESSION_SECRET; else process.env.STAFF_SESSION_SECRET = prevS;
    }

    // 7. POS Cashbook Auto-Post, Recipe BOM Auto-Deduction/Restore & KDS Internal Staff Notes
    const dataDirA = path.join(tmpDir, 'data', 'tenants', tA);
    await fs.mkdir(dataDirA, { recursive: true });
    await fs.writeFile(
      path.join(dataDirA, 'backoffice-state.json'),
      JSON.stringify({
        warehouseItems: [{ id: 'w-beans', name: 'Espresso Beans', stock: 1000, unit: 'g' }],
        recipes: [{ productId: 'p-latte', productName: 'Koji Latte', ingredients: [{ warehouseItemId: 'w-beans', qty: 18 }] }],
        inventoryLogs: [],
      })
    );

    const posOrder = await reqJson(baseUrl, 'POST', '/api/ops/orders', {
      token: 'tok-owner-a',
      body: {
        id: 'POS-V3-TEST-1',
        orderNumber: 'POS-V3-TEST-1',
        customerName: 'QA Buyer',
        orderType: 'Takeaway',
        orderChannel: 'POS Kasir',
        items: [{ productId: 'p-latte', name: 'Koji Latte', price: 32000, qty: 2 }],
        paymentMethod: 'QRIS',
        paymentStatus: 'paid',
        status: 'preparing',
      },
    });
    assert.equal(posOrder.status, 201);
    assert.equal(posOrder.json.order.cashbookPosted, true, 'Paid POS order MUST auto-post to Cashbook');
    assert.equal(posOrder.json.order.bomDeducted, true, 'POS order MUST auto-deduct Recipe BOM from warehouse');

    const boAfterSale = JSON.parse(await fs.readFile(path.join(dataDirA, 'backoffice-state.json'), 'utf8'));
    assert.equal(boAfterSale.warehouseItems[0].stock, 964, '1000g - 2*18g MUST equal 964g');

    const erpAfterSale = JSON.parse(await fs.readFile(path.join(dataDirA, 'erp-state.json'), 'utf8'));
    assert.equal(erpAfterSale.cashbookEntries.length, 1);
    assert.equal(erpAfterSale.cashbookEntries[0].category, 'sales_income');
    assert.equal(erpAfterSale.cashbookEntries[0].amount, 64000);

    // KDS Internal Staff Notes (create, read, cross-tenant isolated)
    const noteRes = await reqJson(baseUrl, 'POST', '/api/ops/orders/POS-V3-TEST-1/notes', {
      token: 'tok-owner-a',
      body: { text: 'Less ice, extra shot' },
    });
    assert.equal(noteRes.status, 201);
    assert.equal(noteRes.json.notes.length, 1);

    const crossNote = await reqJson(baseUrl, 'GET', '/api/ops/orders/POS-V3-TEST-1/notes', {
      token: 'tok-owner-b',
    });
    assert.equal(crossNote.status, 404, 'Tenant B MUST NOT read Tenant A KDS internal notes');

    // Refund/Void MUST reverse Cashbook and restore Recipe BOM stock
    const voidRes = await reqJson(baseUrl, 'PATCH', '/api/ops/orders/POS-V3-TEST-1', {
      token: 'tok-owner-a',
      body: { status: 'cancelled', paymentStatus: 'refunded', cancelReason: 'QA refund test' },
    });
    assert.equal(voidRes.status, 200);
    assert.equal(voidRes.json.order.cashbookReversed, true, 'Voided paid order MUST reverse Cashbook');
    assert.equal(voidRes.json.order.bomRestored, true, 'Cancelled order MUST restore Recipe BOM');

    const boAfterRefund = JSON.parse(await fs.readFile(path.join(dataDirA, 'backoffice-state.json'), 'utf8'));
    assert.equal(boAfterRefund.warehouseItems[0].stock, 1000, 'Restored warehouse stock MUST return to 1000g');

    const erpAfterRefund = JSON.parse(await fs.readFile(path.join(dataDirA, 'erp-state.json'), 'utf8'));
    assert.equal(erpAfterRefund.cashbookEntries.length, 2);
    assert.equal(erpAfterRefund.cashbookEntries[0].category, 'reversal');

    // 8. Clean Production Guard: no gateway_sandbox by default & /api/erp/demo/seed locked in production
    const defaultSf = defaultStorefrontSnapshot('tenant-clean', 'Clean Tenant', 'draft');
    assert.equal(
      defaultSf.commerceSettings.enabledPaymentMethods.includes('gateway_sandbox'),
      false,
      'defaultStorefrontConfig MUST NOT enable gateway_sandbox'
    );
    const prevNodeEnv = process.env.NODE_ENV;
    const prevAllowDemo = process.env.KOJI_ALLOW_DEMO_SEEDS;
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.KOJI_ALLOW_DEMO_SEEDS;
      const demoSeedProd = await reqJson(baseUrl, 'POST', '/api/erp/demo/seed', {
        token: 'tok-owner-a',
        body: {},
      });
      assert.equal(demoSeedProd.status, 403, 'Demo seed endpoint MUST return 403 in production');
      assert.equal(demoSeedProd.json?.code, 'DEMO_DISABLED');
    } finally {
      if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevNodeEnv;
      if (prevAllowDemo === undefined) delete process.env.KOJI_ALLOW_DEMO_SEEDS;
      else process.env.KOJI_ALLOW_DEMO_SEEDS = prevAllowDemo;
    }

    console.log('ALL_BACKOFFICE_V3_SECURITY_BUILDERS_AND_RND_TESTS_PASSED (18/18)');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('BACKOFFICE_V3_TEST_FAILED:', err);
  process.exit(1);
});
