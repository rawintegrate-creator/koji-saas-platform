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

    console.log('ALL_BACKOFFICE_V3_SECURITY_BUILDERS_AND_RND_TESTS_PASSED (12/12)');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('BACKOFFICE_V3_TEST_FAILED:', err);
  process.exit(1);
});
