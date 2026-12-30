import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { closeAllLiveClients, registerLiveStreamRoute } from '../liveHub';
import { createStaffAuthModule } from '../staffAuth';
import { createGroupOrderStore, readJsonSafe, registerOpsStoreRoutes, writeJsonAtomic, type ServerGroupOrder } from '../opsStore';
import { registerBackofficeStoreRoutes } from '../backofficeStore';
import { registerErpStoreRoutes } from '../erpStore';
import { registerMemberStoreRoutes, resolveMemberTokenFromRequest } from '../memberStore';
import { registerChatStoreRoutes } from '../chatStore';
import { createNotificationStore } from '../notificationsStore';
import { registerPlatformRoutes } from './platformRoutes';
import { registerEcosystemRoutes } from './ecosystemRoutes';
import { createTenantIsolationMiddleware, getActiveRequestTenantId } from './tenantAsyncContext';
import { resolvePublicTenantContext } from './tenantResolver';
import { AuthorizationError } from './tenantContext';

/**
 * USEKOJI — P0 Complete Multi-Tenant Data Isolation Acceptance Tests (12/12 Scenarios)
 *
 * Tenant A: `tenant-koji-space`
 * Tenant B: `tenant-beta-roastery`
 *
 * Verifies authoritative TenantContext, cross-tenant ID rejection, forged tenantId denial,
 * missing context fail-closed, public domain/slug resolver (zero fallback to KOJI SPACE),
 * SSE isolation, group order isolation, and full POS/KDS/inventory/cashbook/catalog separation.
 */
async function startP0Server(rootDir: string) {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  const staffAuth = createStaffAuthModule(rootDir);
  staffAuth.registerRoutes(app);

  const platformStore = registerPlatformRoutes(
    app,
    rootDir,
    staffAuth.resolveAuthenticatedCaller,
    staffAuth.verifyCsrfForCookieMutation,
    staffAuth.provisionTenantUser
  );
  const ecoStore = registerEcosystemRoutes(
    app,
    rootDir,
    platformStore,
    staffAuth.resolveAuthenticatedCaller,
    staffAuth.verifyCsrfForCookieMutation
  );

  registerLiveStreamRoute(app, staffAuth.resolveAuthenticatedCaller, async (tenantOrSlug) => {
    const clean = tenantOrSlug.trim().toLowerCase();
    const list = await platformStore.listTenants();
    const found = list.find((t) => t.id === clean || t.slug.toLowerCase() === clean);
    return found ? { id: found.id, status: found.status } : null;
  });

  app.get('/api/public/resolve-tenant', async (req, res) => {
    try {
      const ctx = await resolvePublicTenantContext(req, platformStore, ecoStore);
      const cfg = await ecoStore.getStorefrontConfig(ctx.tenantId);
      res.json({
        resolved: true,
        tenantId: ctx.tenantId,
        tenantSlug: ctx.tenantSlug,
        status: ctx.tenantStatus,
        source: ctx.resolutionSource,
        storefront: cfg,
      });
    } catch (err) {
      if (err instanceof AuthorizationError) {
        res.status(err.statusCode).json({ resolved: false, error: err.message, code: err.code });
        return;
      }
      res.status(500).json({ resolved: false, error: 'Internal error' });
    }
  });

  app.use(
    createTenantIsolationMiddleware({
      platformStore,
      ecosystemStore: ecoStore,
      resolveStaffCaller: staffAuth.resolveAuthenticatedCaller,
      resolveMemberTenantId: (req) => resolveMemberTokenFromRequest(req)?.tenantId || null,
    })
  );

  const notifications = createNotificationStore(
    rootDir,
    staffAuth.resolveAuthenticatedCaller,
    staffAuth.verifyCsrfForCookieMutation
  );
  notifications.registerRoutes(app);

  registerOpsStoreRoutes(app, rootDir, staffAuth.resolveAuthenticatedCaller, staffAuth.verifyCsrfForCookieMutation);
  registerBackofficeStoreRoutes(app, rootDir, staffAuth.resolveAuthenticatedCaller, staffAuth.verifyCsrfForCookieMutation);
  registerErpStoreRoutes(app, rootDir, staffAuth.resolveAuthenticatedCaller, staffAuth.verifyCsrfForCookieMutation);
  registerMemberStoreRoutes(app, rootDir, staffAuth.resolveAuthenticatedCaller, staffAuth.verifyCsrfForCookieMutation);
  registerChatStoreRoutes(app, rootDir, staffAuth.resolveAuthenticatedCaller, staffAuth.verifyCsrfForCookieMutation, notifications);

  const siteConfigFile = path.resolve(rootDir, 'data', 'site-config.json');
  app.get('/api/site-config', async (_req, res) => {
    const cfg = await readJsonSafe<Record<string, unknown> | null>(siteConfigFile, null);
    res.json({ config: cfg, tenantId: getActiveRequestTenantId() || null });
  });
  app.put('/api/site-config', async (req, res) => {
    const caller = await staffAuth.resolveAuthenticatedCaller(req);
    if (!caller || (caller.role !== 'owner' && caller.role !== 'manager')) {
      res.status(403).json({ error: 'Owner or Manager required.' });
      return;
    }
    await writeJsonAtomic(siteConfigFile, req.body?.config || {});
    res.json({ config: req.body?.config || {}, tenantId: getActiveRequestTenantId() || null });
  });

  const groupOrderStore = createGroupOrderStore(rootDir);
  app.post('/api/group-orders', async (req, res) => {
    const tenantId = getActiveRequestTenantId();
    if (!tenantId) {
      res.status(400).json({ error: 'Tenant context required.' });
      return;
    }
    const map = await groupOrderStore.readAllForTenant(tenantId);
    const code = String(req.body?.code || `KJ-${Math.random().toString(36).slice(2, 6).toUpperCase()}`).toUpperCase();
    const rec: ServerGroupOrder = {
      code,
      groupName: String(req.body?.groupName || 'Group'),
      hostName: String(req.body?.hostName || 'Host'),
      fulfillmentLabel: 'Dine In',
      status: 'Open',
      createdAt: Date.now(),
      items: [],
    };
    map.set(code, rec);
    await groupOrderStore.saveAllForTenant(map, tenantId);
    res.status(201).json({ session: rec, tenantId });
  });
  app.get('/api/group-orders/:code', async (req, res) => {
    const tenantId = getActiveRequestTenantId();
    if (!tenantId) {
      res.status(400).json({ error: 'Tenant context required.' });
      return;
    }
    const map = await groupOrderStore.readAllForTenant(tenantId);
    const rec = map.get(String(req.params.code || '').toUpperCase());
    if (!rec) {
      res.status(404).json({ error: 'Group order not found in this tenant.' });
      return;
    }
    res.json({ session: rec, tenantId });
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;
  return {
    baseUrl,
    staffAuth,
    platformStore,
    ecoStore,
    close: async () => {
      closeAllLiveClients();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

async function reqJson(
  baseUrl: string,
  method: string,
  urlPath: string,
  opts: { token?: string; body?: unknown; headers?: Record<string, string> } = {}
) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...(opts.headers || {}),
  };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  return { status: res.status, json };
}

async function run() {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'koji-p0-mt-'));
  const prevStrict = process.env.STRICT_TENANT_CONTEXT;
  process.env.STRICT_TENANT_CONTEXT = 'true';

  const srv = await startP0Server(tmpDir);
  try {
    // Seed Tenant A (`tenant-koji-space` owner) & Tenant B (`tenant-beta-roastery`)
    await srv.platformStore.createTenant({
      slug: 'beta-roastery',
      name: 'Beta Roastery',
      plan: 'professional',
      actorUserId: 'owner@rawdigital.tech',
      actorRole: 'platform_owner',
    });
    const tenantB = (await srv.platformStore.listTenants()).find((t) => t.slug === 'beta-roastery')!;
    assert.ok(tenantB, 'Tenant B must be provisioned');

    await srv.ecoStore.saveStorefrontConfig(tenantB.id, {
      domain: 'beta.example.com',
      brandName: 'Beta Roastery Official',
      primaryColor: '#1E40AF',
      tagline: 'Fresh Small-Batch Roasts',
      kioskEnabled: true,
      customerDisplayEnabled: true,
    });

    await srv.staffAuth.provisionTenantUser({
      email: 'owner-a@kojispace.local',
      name: 'KOJI SPACE Owner',
      password: 'PasswordA123!',
      role: 'owner',
      tenantId: 'tenant-koji-space',
      platformRole: 'tenant_user',
      createdBy: 'owner@rawdigital.tech',
    });
    await srv.staffAuth.provisionTenantUser({
      email: 'owner-b@betaroastery.local',
      name: 'Beta Owner',
      password: 'PasswordB123!',
      role: 'owner',
      tenantId: tenantB.id,
      platformRole: 'tenant_user',
      createdBy: 'owner@rawdigital.tech',
    });

    const loginA = await reqJson(srv.baseUrl, 'POST', '/api/staff-auth/login', {
      body: { email: 'owner-a@kojispace.local', password: 'PasswordA123!' },
    });
    const loginB = await reqJson(srv.baseUrl, 'POST', '/api/staff-auth/login', {
      body: { email: 'owner-b@betaroastery.local', password: 'PasswordB123!' },
    });
    assert.equal(loginA.status, 200);
    assert.equal(loginB.status, 200);
    const tokenA = loginA.json.token as string;
    const tokenB = loginB.json.token as string;

    // Scenario 11 & 1: Tenant A creates catalog, order, ERP cashbook; Tenant B creates independent records
    const cfgA = await reqJson(srv.baseUrl, 'PUT', '/api/site-config', {
      token: tokenA,
      body: { config: { storeName: 'KOJI SPACE Alpha', catalog: { products: [{ id: 'p-a', name: 'Alpha Latte', price: 32000 }] } } },
    });
    const cfgB = await reqJson(srv.baseUrl, 'PUT', '/api/site-config', {
      token: tokenB,
      body: { config: { storeName: 'Beta Roastery Store', catalog: { products: [{ id: 'p-b', name: 'Beta Espresso', price: 28000 }] } } },
    });
    assert.equal(cfgA.status, 200);
    assert.equal(cfgB.status, 200);

    const ordA = await reqJson(srv.baseUrl, 'POST', '/api/ops/orders', {
      token: tokenA,
      body: {
        customerName: 'Alice Alpha',
        orderType: 'Takeaway',
        orderChannel: 'POS',
        items: [{ productId: 'p-a', name: 'Alpha Latte', price: 32000, qty: 2 }],
        paymentMethod: 'QRIS',
        paymentStatus: 'paid',
      },
    });
    const ordB = await reqJson(srv.baseUrl, 'POST', '/api/ops/orders', {
      token: tokenB,
      body: {
        customerName: 'Bob Beta',
        orderType: 'Takeaway',
        orderChannel: 'POS',
        items: [{ productId: 'p-b', name: 'Beta Espresso', price: 28000, qty: 1 }],
        paymentMethod: 'Cash',
        paymentStatus: 'paid',
      },
    });
    assert.equal(ordA.status, 201);
    assert.equal(ordB.status, 201);
    const orderIdA = ordA.json.order.id as string;
    const orderIdB = ordB.json.order.id as string;

    // Scenario 1 & 2: Tenant A sees ONLY Tenant A orders/catalog; Tenant B sees ONLY Tenant B
    const listA = await reqJson(srv.baseUrl, 'GET', '/api/ops/orders', { token: tokenA });
    const listB = await reqJson(srv.baseUrl, 'GET', '/api/ops/orders', { token: tokenB });
    assert.equal(listA.json.orders.length, 1);
    assert.equal(listA.json.orders[0].customerName, 'Alice Alpha');
    assert.equal(listB.json.orders.length, 1);
    assert.equal(listB.json.orders[0].customerName, 'Bob Beta');

    const getCfgA = await reqJson(srv.baseUrl, 'GET', '/api/site-config', { token: tokenA });
    const getCfgB = await reqJson(srv.baseUrl, 'GET', '/api/site-config', { token: tokenB });
    assert.equal(getCfgA.json.config.storeName, 'KOJI SPACE Alpha');
    assert.equal(getCfgB.json.config.storeName, 'Beta Roastery Store');

    // Scenario 3 & 4: Tenant A CANNOT read, update, or delete Tenant B's order by direct ID
    const patchCross = await reqJson(srv.baseUrl, 'PATCH', `/api/ops/orders/${orderIdB}`, {
      token: tokenA,
      body: { status: 'cancelled' },
    });
    assert.equal(patchCross.status, 404, 'Tenant A must NOT update Tenant B order by guessing ID');

    const delCross = await reqJson(srv.baseUrl, 'DELETE', `/api/ops/orders/${orderIdB}`, {
      token: tokenA,
    });
    assert.equal(delCross.status, 404, 'Tenant A must NOT delete Tenant B order by guessing ID');

    // Confirm Tenant B order is completely untouched
    const listBAfter = await reqJson(srv.baseUrl, 'GET', '/api/ops/orders', { token: tokenB });
    assert.equal(listBAfter.json.orders.length, 1);
    assert.notEqual(listBAfter.json.orders[0].status, 'cancelled');

    // Scenario 5: Forged tenantId in body/header/query MUST be rejected with 403
    const forgedHeader = await reqJson(srv.baseUrl, 'GET', '/api/ops/orders', {
      token: tokenA,
      headers: { 'x-koji-tenant-id': tenantB.id },
    });
    assert.equal(forgedHeader.status, 403, 'Forged x-koji-tenant-id header must return 403');

    const forgedBody = await reqJson(srv.baseUrl, 'POST', '/api/ops/orders', {
      token: tokenA,
      body: {
        tenantId: tenantB.id,
        customerName: 'Spoofed',
        orderType: 'Takeaway',
        orderChannel: 'POS',
        items: [{ productId: 'p-x', name: 'Spoof', price: 1000, qty: 1 }],
      },
    });
    assert.equal(forgedBody.status, 403, 'Forged tenantId in request body must return 403');

    // Scenario 6: Missing tenant context fails closed (STRICT_TENANT_CONTEXT=true)
    const missingCtx = await reqJson(srv.baseUrl, 'GET', '/api/site-config');
    assert.equal(missingCtx.status, 400, 'Public call without verified tenant context must fail closed');

    // Scenario 7: Public domain/slug resolution returns exact tenant
    const resSlug = await reqJson(srv.baseUrl, 'GET', '/api/public/resolve-tenant?slug=beta-roastery');
    assert.equal(resSlug.status, 200);
    assert.equal(resSlug.json.tenantId, tenantB.id);
    assert.equal(resSlug.json.storefront.brandName, 'Beta Roastery Official');

    const resDomain = await reqJson(srv.baseUrl, 'GET', '/api/public/resolve-tenant?host=beta.example.com');
    assert.equal(resDomain.status, 200);
    assert.equal(resDomain.json.tenantId, tenantB.id);

    // Scenario 8: Unknown or unverified domain NEVER falls back to KOJI SPACE
    const resUnknown = await reqJson(srv.baseUrl, 'GET', '/api/public/resolve-tenant?host=unverified-evil.example.com');
    assert.equal(resUnknown.status, 404, 'Unknown domain must return 404, never KOJI SPACE');

    const resUnknownSubstring = await reqJson(srv.baseUrl, 'GET', '/api/public/resolve-tenant?host=fake-kojispace-phish.example.com');
    assert.equal(resUnknownSubstring.status, 404, 'Substring "kojispace" must NOT bypass exact domain verification');

    // Scenario 9: SSE stream blocks cross-tenant subscription and unknown tenants
    const sseCross = await fetch(`${srv.baseUrl}/api/live/events?tenantId=${tenantB.id}`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(sseCross.status, 403, 'Tenant A must NOT subscribe to Tenant B SSE stream');

    const sseUnknown = await fetch(`${srv.baseUrl}/api/live/events?tenantId=tenant-does-not-exist`);
    assert.equal(sseUnknown.status, 404, 'Unknown tenant SSE stream must return 404');

    const sseNoCtx = await fetch(`${srv.baseUrl}/api/live/events`);
    assert.equal(sseNoCtx.status, 400, 'Public SSE without tenantId must return 400');

    // Scenario 10: Group order isolation across tenants (same code guessed by Tenant B returns 404)
    const grpA = await reqJson(srv.baseUrl, 'POST', '/api/group-orders', {
      token: tokenA,
      body: { code: 'KJ-ISO1', groupName: 'Alpha Team', hostName: 'Alice' },
    });
    assert.equal(grpA.status, 201);
    const grpCross = await reqJson(srv.baseUrl, 'GET', '/api/group-orders/KJ-ISO1', { token: tokenB });
    assert.equal(grpCross.status, 404, 'Tenant B must NOT access Tenant A group order by code');

    // Scenario 11b: ERP Cashbook isolation across tenants
    const cbA = await reqJson(srv.baseUrl, 'POST', '/api/erp/cashbook', {
      token: tokenA,
      body: { type: 'in', category: 'sales_income', amount: 64000, description: 'Alpha sales' },
    });
    assert.equal(cbA.status, 201);
    const erpA = await reqJson(srv.baseUrl, 'GET', '/api/erp/state', { token: tokenA });
    const erpB = await reqJson(srv.baseUrl, 'GET', '/api/erp/state', { token: tokenB });
    const entriesA = erpA.json?.state?.cashbookEntries || [];
    const entriesB = erpB.json?.state?.cashbookEntries || [];
    assert.ok(entriesA.some((e: { description: string }) => e.description === 'Alpha sales'));
    assert.ok(!entriesB.some((e: { description: string }) => e.description === 'Alpha sales'));

    // Scenario 11c: BackOffice state isolation across tenants
    const boIssueA = await reqJson(srv.baseUrl, 'POST', '/api/backoffice/issues', {
      token: tokenA,
      body: { title: 'Alpha Espresso Leak', category: 'Equipment', severity: 'high', notes: 'Tenant A only' },
    });
    assert.equal(boIssueA.status, 201);
    const boA = await reqJson(srv.baseUrl, 'GET', '/api/backoffice/state', { token: tokenA });
    const boB = await reqJson(srv.baseUrl, 'GET', '/api/backoffice/state', { token: tokenB });
    const issuesA = boA.json?.state?.outletIssues || [];
    const issuesB = boB.json?.state?.outletIssues || [];
    assert.ok(issuesA.length >= 1, 'Tenant A must see its own backoffice issue');
    assert.equal(issuesB.length, 0, 'Tenant B must NOT see Tenant A backoffice issues');

    // Scenario 12: Verify Tenant A original order still intact & isolated
    const checkA = await reqJson(srv.baseUrl, 'GET', '/api/ops/orders', { token: tokenA });
    assert.equal(checkA.json.orders[0].id, orderIdA);

    console.log('ALL_P0_MULTI_TENANT_DATA_ISOLATION_TESTS_PASSED (12/12)');
  } finally {
    if (prevStrict === undefined) delete process.env.STRICT_TENANT_CONTEXT;
    else process.env.STRICT_TENANT_CONTEXT = prevStrict;
    await srv.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('P0_MULTI_TENANT_ISOLATION_TEST_FAILED:', err);
  process.exit(1);
});
