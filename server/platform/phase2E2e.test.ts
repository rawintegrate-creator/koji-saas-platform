import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { closeAllLiveClients, registerLiveStreamRoute } from '../liveHub';
import { createStaffAuthModule } from '../staffAuth';
import { registerOpsStoreRoutes, writeJsonAtomic } from '../opsStore';
import { registerBackofficeStoreRoutes } from '../backofficeStore';
import { registerErpStoreRoutes } from '../erpStore';
import { registerPlatformRoutes } from './platformRoutes';
import { registerEcosystemRoutes } from './ecosystemRoutes';

/**
 * KOJI Phase 2 End-to-End Test Suite — 12 Critical User Journeys + Security & Restart Persistence
 * Uses isolated temp storage (os.tmpdir) — NEVER touches production or workspace data/.
 */

async function startTestApp(rootDir: string) {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  const siteConfigFile = path.resolve(rootDir, 'data', 'site-config.json');
  const staffAuth = createStaffAuthModule(rootDir);
  staffAuth.registerRoutes(app);
  registerLiveStreamRoute(app, staffAuth.resolveAuthenticatedCaller);

  const platformStore = registerPlatformRoutes(
    app,
    rootDir,
    staffAuth.resolveAuthenticatedCaller,
    staffAuth.verifyCsrfForCookieMutation,
    staffAuth.provisionTenantUser
  );
  registerEcosystemRoutes(
    app,
    rootDir,
    platformStore,
    staffAuth.resolveAuthenticatedCaller,
    staffAuth.verifyCsrfForCookieMutation
  );
  registerOpsStoreRoutes(
    app,
    rootDir,
    staffAuth.resolveAuthenticatedCaller,
    staffAuth.verifyCsrfForCookieMutation
  );
  registerBackofficeStoreRoutes(
    app,
    rootDir,
    staffAuth.resolveAuthenticatedCaller,
    staffAuth.verifyCsrfForCookieMutation
  );
  registerErpStoreRoutes(
    app,
    rootDir,
    staffAuth.resolveAuthenticatedCaller,
    staffAuth.verifyCsrfForCookieMutation
  );

  // Site-config catalog endpoints mirroring server.ts (for menu + inventory stock decrement linkage)
  app.get('/api/site-config', async (_req, res) => {
    try {
      const raw = await fs.readFile(siteConfigFile, 'utf8');
      res.json({ config: JSON.parse(raw) });
    } catch {
      res.json({ config: null });
    }
  });
  app.put('/api/site-config', async (req, res) => {
    const caller = await staffAuth.resolveAuthenticatedCaller(req);
    if (!caller || (caller.role !== 'owner' && caller.role !== 'manager')) {
      res.status(403).json({ error: 'Owner or Manager required.' });
      return;
    }
    await writeJsonAtomic(siteConfigFile, req.body.config);
    res.json({ config: req.body.config });
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Failed to bind test port');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  return {
    baseUrl,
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
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function run() {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'koji-phase2-e2e-'));
  let srv = await startTestApp(tmpDir);
  let passed = 0;

  try {
    // --- Bootstrap real Staff Auth accounts (Owner, Manager, Staff/Barista) ---
    const ownerClaim = await reqJson(srv.baseUrl, 'POST', '/api/staff-auth/claim-owner', {
      body: {
        email: 'kojispace@gmail.com',
        password: 'Phase2OwnerPassword!',
        name: 'Platform Owner QA',
      },
    });
    assert.equal(ownerClaim.status, 201);
    const ownerToken: string = ownerClaim.data.token;

    // Register & approve Manager and Barista via real staffAuth flow
    const mgrReg = await reqJson(srv.baseUrl, 'POST', '/api/staff-auth/register', {
      body: {
        name: 'Manager QA',
        phone: '081200000001',
        email: 'manager.qa@koji.test',
        password: 'ManagerPassword123!',
        requestedRole: 'manager',
        requestedArea: 'Main Outlet',
      },
    });
    assert.equal(mgrReg.status, 201);
    const approveMgr = await reqJson(srv.baseUrl, 'POST', '/api/staff-auth/approve', {
      token: ownerToken,
      body: { id: mgrReg.data.staff.id, role: 'manager', area: 'Main Outlet' },
    });
    assert.equal(approveMgr.status, 200);
    const mgrLogin = await reqJson(srv.baseUrl, 'POST', '/api/staff-auth/login', {
      body: { email: 'manager.qa@koji.test', password: 'ManagerPassword123!' },
    });
    assert.equal(mgrLogin.status, 200);
    const managerToken: string = mgrLogin.data.token;

    const barReg = await reqJson(srv.baseUrl, 'POST', '/api/staff-auth/register', {
      body: {
        name: 'Barista QA',
        phone: '081200000002',
        email: 'barista.qa@koji.test',
        password: 'BaristaPassword123!',
        requestedRole: 'barista',
        requestedArea: 'Espresso Bar',
      },
    });
    assert.equal(barReg.status, 201);
    await reqJson(srv.baseUrl, 'POST', '/api/staff-auth/approve', {
      token: ownerToken,
      body: { id: barReg.data.staff.id, role: 'barista', area: 'Espresso Bar' },
    });
    const barLogin = await reqJson(srv.baseUrl, 'POST', '/api/staff-auth/login', {
      body: { email: 'barista.qa@koji.test', password: 'BaristaPassword123!' },
    });
    assert.equal(barLogin.status, 200);
    const baristaToken: string = barLogin.data.token;

    // JOURNEY 1: Platform Superadmin creates & provisions isolated test tenant
    const createTenant = await reqJson(srv.baseUrl, 'POST', '/api/platform/tenants', {
      token: ownerToken,
      body: { name: 'Nordic Roast Test Tenant', slug: 'nordic-roast-qa', plan: 'enterprise' },
    });
    assert.equal(createTenant.status, 201);
    const isolatedTenantId: string = createTenant.data.tenant.id;
    assert.equal(isolatedTenantId, 'tenant-nordic-roast-qa');
    passed++;

    // JOURNEY 2: Tenant owner enters Back Office & resolves authoritative /api/platform/context
    const ctx = await reqJson(srv.baseUrl, 'GET', '/api/platform/context', {
      token: ownerToken,
      headers: { 'X-Koji-Tenant-Id': 'tenant-koji-space' },
    });
    assert.equal(ctx.status, 200);
    assert.equal(ctx.data.authenticated, true);
    assert.equal(ctx.data.capabilities.canAccessPlatform, true);
    assert.equal(ctx.data.capabilities.canAccessBackOffice, true);
    assert.equal(ctx.data.capabilities.canAccessRnd, true);

    const boState = await reqJson(srv.baseUrl, 'GET', '/api/backoffice/state', {
      token: ownerToken,
    });
    assert.equal(boState.status, 200);
    assert.ok(boState.data.state);
    passed++;

    // JOURNEY 3: Owner configures module entitlements & tenant operational/storefront settings
    const grantRnd = await reqJson(
      srv.baseUrl,
      'POST',
      `/api/platform/tenants/${isolatedTenantId}/entitlements`,
      {
        token: ownerToken,
        body: {
          featureKey: 'rnd.product_development',
          source: 'addon',
          isEnabled: true,
          reason: 'Provisioned R&D Studio for isolated QA tenant',
        },
      }
    );
    assert.equal(grantRnd.status, 200);

    const saveSf = await reqJson(srv.baseUrl, 'PUT', '/api/enterprise/storefront-config', {
      token: ownerToken,
      headers: { 'X-Koji-Tenant-Id': isolatedTenantId },
      body: {
        domain: 'nordic-qa.koji.store',
        brandName: 'Nordic Roast QA',
        primaryColor: '#E85B19',
        tagline: 'Isolated multi-tenant storefront test',
        kioskEnabled: true,
        customerDisplayEnabled: true,
      },
    });
    assert.equal(saveSf.status, 200);
    assert.equal(saveSf.data.config.brandName, 'Nordic Roast QA');
    passed++;

    // JOURNEY 4: Owner creates menu item (with tracked stock) & React Flow operational rule
    const saveMenu = await reqJson(srv.baseUrl, 'PUT', '/api/site-config', {
      token: ownerToken,
      body: {
        config: {
          catalog: {
            products: [
              { id: 'sku-latte-qa', name: 'Signature Oat Latte QA', price: 40000, stock: 25, available: true },
            ],
          },
        },
      },
    });
    assert.equal(saveMenu.status, 200);

    const createRule = await reqJson(srv.baseUrl, 'POST', '/api/builders/rules', {
      token: ownerToken,
      body: {
        name: 'High Discount Escalation QA',
        enabled: true,
        nodes: [
          { id: 't1', type: 'input', position: { x: 0, y: 0 }, data: { kind: 'trigger', label: 'Order Submitted' } },
          { id: 'c1', type: 'default', position: { x: 200, y: 0 }, data: { kind: 'condition', field: 'discountPct', operator: 'gt', threshold: 20 } },
          { id: 'a1', type: 'output', position: { x: 400, y: 0 }, data: { kind: 'action', actionKey: 'notify_finance_audit' } },
        ],
        edges: [
          { id: 'e1', source: 't1', target: 'c1' },
          { id: 'e2', source: 'c1', target: 'a1' },
        ],
      },
    });
    assert.equal(createRule.status, 201);
    const execRule = await reqJson(
      srv.baseUrl,
      'POST',
      `/api/builders/rules/${createRule.data.rule.id}/execute`,
      { token: ownerToken, body: { payload: { discountPct: 30 } } }
    );
    assert.equal(execRule.status, 200);
    assert.equal(execRule.data.execution.matched, true);
    assert.ok(execRule.data.execution.actionsExecuted.includes('notify_finance_audit'));
    passed++;

    // JOURNEY 5: Manager schedules staff via FullCalendar Roster API
    const roster = await reqJson(srv.baseUrl, 'POST', '/api/builders/roster', {
      token: managerToken,
      body: {
        title: 'Opening Espresso Bar QA',
        staffName: 'Barista QA',
        role: 'Barista',
        outlet: 'Main Outlet',
        start: '2026-12-30T07:00:00',
        end: '2026-12-30T15:00:00',
      },
    });
    assert.equal(roster.status, 201);
    passed++;

    // JOURNEY 6: Staff views assigned roster & submits photo inspection; Supervisor approves
    const staffRoster = await reqJson(srv.baseUrl, 'GET', '/api/builders/roster', {
      token: baristaToken,
    });
    assert.equal(staffRoster.status, 200);
    assert.ok(staffRoster.data.events.some((e: { staffName: string }) => e.staffName === 'Barista QA'));

    const photoSubmit = await reqJson(srv.baseUrl, 'POST', '/api/builders/photo-reports', {
      token: baristaToken,
      body: {
        outlet: 'Main Outlet',
        category: 'opening_inspection',
        summary: 'Espresso machine flushed & bar sanitized QA',
        checklistPassed: true,
      },
    });
    assert.equal(photoSubmit.status, 201);

    const photoReview = await reqJson(
      srv.baseUrl,
      'PATCH',
      `/api/builders/photo-reports/${photoSubmit.data.report.id}/review`,
      { token: managerToken, body: { reviewStatus: 'approved', reviewNote: 'Verified clean QA' } }
    );
    assert.equal(photoReview.status, 200);
    assert.equal(photoReview.data.report.reviewStatus, 'approved');
    passed++;

    // Open POS Cash Register Shift before order processing
    const openShift = await reqJson(srv.baseUrl, 'POST', '/api/backoffice/shifts/open', {
      token: managerToken,
      body: { openingCash: 500000 },
    });
    assert.equal(openShift.status, 201);

    // JOURNEY 7: Customer places an order (Self-Ordering Kiosk / Storefront unauthenticated)
    const custOrder = await reqJson(srv.baseUrl, 'POST', '/api/ops/orders', {
      body: {
        id: 'KSK-E2E-001',
        orderNumber: 'KSK-E2E-001',
        customerName: 'Guest Kiosk QA',
        orderType: 'Dine In',
        orderChannel: 'Self-Ordering Kiosk',
        tableOrAddress: 'Kiosk Counter',
        paymentMethod: 'QRIS',
        items: [{ productId: 'sku-latte-qa', name: 'Signature Oat Latte QA', price: 40000, qty: 2 }],
      },
    });
    assert.equal(custOrder.status, 201);
    assert.equal(custOrder.data.order.total, 80000);
    assert.equal(custOrder.data.order.paymentStatus, 'waiting_payment');
    assert.equal(custOrder.data.stockUpdated, true);
    passed++;

    // JOURNEY 8: POS processes the order (confirm payment -> preparing -> completed)
    const payOrder = await reqJson(srv.baseUrl, 'PATCH', '/api/ops/orders/KSK-E2E-001', {
      token: managerToken,
      body: { status: 'preparing', paymentStatus: 'paid', paymentMethod: 'QRIS' },
    });
    assert.equal(payOrder.status, 200);
    assert.equal(payOrder.data.order.paymentStatus, 'paid');

    const completeOrder = await reqJson(srv.baseUrl, 'PATCH', '/api/ops/orders/KSK-E2E-001', {
      token: managerToken,
      body: { status: 'completed' },
    });
    assert.equal(completeOrder.status, 200);
    assert.equal(completeOrder.data.order.status, 'completed');
    passed++;

    // JOURNEY 9: Verify Inventory stock decremented (25 -> 23) & Shift/Z-Report Financial Totals Consistent
    const cfgAfter = await reqJson(srv.baseUrl, 'GET', '/api/site-config');
    assert.equal(cfgAfter.data.config.catalog.products[0].stock, 23);

    const zReport = await reqJson(srv.baseUrl, 'GET', '/api/ops/summary?rangeDays=1', {
      token: managerToken,
    });
    assert.equal(zReport.status, 200);
    assert.equal(zReport.data.metrics.revenue, 80000);
    assert.equal(zReport.data.metrics.paidCount, 1);

    const shifts = await reqJson(srv.baseUrl, 'GET', '/api/backoffice/shifts', {
      token: managerToken,
    });
    assert.equal(shifts.status, 200);
    assert.equal(shifts.data.activeShiftStats.qrisSales, 80000);
    assert.equal(shifts.data.activeShiftStats.totalSales, 80000);

    // Close POS shift and verify automatic idempotent ERP Cashbook sales_income entry
    const closeShift = await reqJson(
      srv.baseUrl,
      'POST',
      `/api/backoffice/shifts/${shifts.data.activeShift.id}/close`,
      { token: managerToken, body: { actualCash: 500000, closingNote: 'E2E shift reconciliation' } }
    );
    assert.equal(closeShift.status, 200);
    assert.ok(closeShift.data.cashbookEntryId, 'Shift close must auto-post idempotent sales_income to ERP cashbook');

    const erpState = await reqJson(srv.baseUrl, 'GET', '/api/erp/state', { token: managerToken });
    assert.equal(erpState.status, 200);
    assert.ok(
      erpState.data.state.cashbookEntries.some(
        (e: { id: string; category: string; amount: number }) =>
          e.id === closeShift.data.cashbookEntryId && e.category === 'sales_income' && e.amount === 80000
      ),
      'ERP cashbook must contain Rp 80,000 sales_income linked to closed shift'
    );
    passed++;

    // JOURNEY 10: Customer Display receives tenant-scoped SSE live update (and other tenant does NOT)
    const sseControllerA = new AbortController();
    const sseControllerB = new AbortController();
    const receivedA: string[] = [];
    const receivedB: string[] = [];

    const listenSse = async (tenant: string, out: string[], signal: AbortSignal) => {
      const res = await fetch(`${srv.baseUrl}/api/live/events?tenantId=${tenant}`, { signal });
      const reader = res.body?.getReader();
      if (!reader) return;
      const dec = new TextDecoder();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          out.push(dec.decode(value, { stream: true }));
        }
      } catch {
        // aborted cleanly
      }
    };

    const pA = listenSse('tenant-koji-space', receivedA, sseControllerA.signal);
    const pB = listenSse(isolatedTenantId, receivedB, sseControllerB.signal);
    await new Promise((r) => setTimeout(r, 120));

    const pushDisplay = await reqJson(srv.baseUrl, 'PUT', '/api/enterprise/customer-display', {
      token: managerToken,
      body: {
        terminalId: 'POS-QA-01',
        items: [{ name: 'Signature Oat Latte QA', qty: 2, priceIdr: 40000 }],
        status: 'awaiting_payment',
      },
    });
    assert.equal(pushDisplay.status, 200);
    assert.equal(pushDisplay.data.display.totalIdr, 80000);

    await new Promise((r) => setTimeout(r, 150));
    sseControllerA.abort();
    sseControllerB.abort();
    await Promise.allSettled([pA, pB]);

    const streamTextA = receivedA.join('');
    const streamTextB = receivedB.join('');
    assert.ok(streamTextA.includes('customer_display_updated'), 'Tenant A display must receive SSE event');
    assert.ok(streamTextA.includes('Signature Oat Latte QA'), 'Tenant A display must receive exact cart item');
    assert.ok(!streamTextB.includes('customer_display_updated'), 'Tenant B display must NOT receive Tenant A SSE event');
    assert.ok(!streamTextA.includes('orders:updated'), 'Unauthenticated display SSE must NEVER receive private staff order events');
    passed++;

    // JOURNEY 11: R&D creates formula, trials it (stockDeducted === false), evaluates sensory
    const newRnd = await reqJson(srv.baseUrl, 'POST', '/api/rnd/projects', {
      token: managerToken,
      body: {
        code: 'RND-E2E-202',
        name: 'Black Sesame Oat Cortado',
        targetPriceIdr: 42000,
        estimatedHppIdr: 11200,
        allergens: ['Sesame', 'Gluten (Oats)'],
      },
    });
    assert.equal(newRnd.status, 201);
    const rndProjId: string = newRnd.data.project.id;

    // Verify unapproved concept project CANNOT be released (409 APPROVAL_REQUIRED)
    const blockedRelease = await reqJson(srv.baseUrl, 'POST', `/api/rnd/projects/${rndProjId}/release`, {
      token: ownerToken,
    });
    assert.equal(blockedRelease.status, 409);

    const ver = await reqJson(srv.baseUrl, 'POST', `/api/rnd/projects/${rndProjId}/versions`, {
      token: managerToken,
      body: {
        versionLabel: '1.0',
        changeReason: 'Initial black sesame ratio',
        baseBatchYield: 1,
        yieldUnit: 'portions',
        packagingCostPerUnitIdr: 1500,
        lines: [
          { ingredientId: 'ing-2', ingredientName: 'Barista Oat Milk', quantity: 120, unit: 'ml', unitCostIdr: 42, isSubRecipe: false },
        ],
      },
    });
    assert.equal(ver.status, 201);

    const trial = await reqJson(srv.baseUrl, 'POST', `/api/rnd/projects/${rndProjId}/trials`, {
      token: managerToken,
      body: {
        versionId: ver.data.version.id,
        batchCode: 'TB-E2E-01',
        plannedQty: 5,
        actualQty: 4.8,
        wasteQty: 0.2,
        notes: 'Smooth crema, zero separation',
      },
    });
    assert.equal(trial.status, 201);
    assert.equal(trial.data.trial.stockDeducted, false);
    // Double-check live production inventory remained 23 (never touched by R&D trial!)
    const cfgAfterTrial = await reqJson(srv.baseUrl, 'GET', '/api/site-config');
    assert.equal(cfgAfterTrial.data.config.catalog.products[0].stock, 23);

    const evalRes = await reqJson(srv.baseUrl, 'POST', `/api/rnd/projects/${rndProjId}/evaluations`, {
      token: baristaToken,
      body: {
        trialBatchId: trial.data.trial.id,
        taste: 5,
        aroma: 5,
        texture: 5,
        appearance: 4,
        notes: 'Ready for approval sign-off',
      },
    });
    assert.equal(evalRes.status, 201);
    passed++;

    // JOURNEY 12: Separation-of-duties approval -> Controlled Production Release
    const selfApprove = await reqJson(srv.baseUrl, 'POST', `/api/rnd/projects/${rndProjId}/approvals`, {
      token: managerToken,
      body: { versionId: ver.data.version.id, decision: 'approved', reason: 'Author self-approval attempt' },
    });
    assert.equal(selfApprove.status, 403);

    const ownerApprove = await reqJson(srv.baseUrl, 'POST', `/api/rnd/projects/${rndProjId}/approvals`, {
      token: ownerToken,
      body: {
        versionId: ver.data.version.id,
        decision: 'approved',
        reason: 'QA & HPP verified by Owner',
        shelfLifeDays: 2,
        packagingSpec: '250ml Double Wall Cup',
      },
    });
    assert.equal(ownerApprove.status, 201);

    const releaseOk = await reqJson(srv.baseUrl, 'POST', `/api/rnd/projects/${rndProjId}/release`, {
      token: ownerToken,
    });
    assert.equal(releaseOk.status, 200);
    assert.equal(releaseOk.data.project.stage, 'released');
    assert.ok(releaseOk.data.project.releasedSnapshot);

    // Verify controlled R&D release synced immutable recipe snapshot to BackOffice recipes
    const boAfterRelease = await reqJson(srv.baseUrl, 'GET', '/api/backoffice/state', { token: ownerToken });
    assert.ok(
      boAfterRelease.data.state.recipes.some(
        (r: { rndProjectId?: string; source?: string }) => r.rndProjectId === rndProjId && r.source === 'koji-rnd'
      ),
      'Released R&D formula must appear in operational BackOffice recipes'
    );
    passed++;

    // PLATFORM_ROLE vs TENANT OWNER SEPARATION (SEC-07 regression test)
    const provTenantBOwner = await reqJson(
      srv.baseUrl,
      'POST',
      `/api/platform/tenants/${isolatedTenantId}/users`,
      {
        token: ownerToken,
        body: {
          name: 'Nordic Tenant Owner',
          email: 'owner@nordic-roast-qa.test',
          password: 'TenantBOwnerPassword!',
          role: 'owner',
        },
      }
    );
    assert.equal(provTenantBOwner.status, 201);
    assert.equal(provTenantBOwner.data.user.platformRole, 'tenant_user');

    const tenantBLogin = await reqJson(srv.baseUrl, 'POST', '/api/staff-auth/login', {
      body: { email: 'owner@nordic-roast-qa.test', password: 'TenantBOwnerPassword!' },
    });
    assert.equal(tenantBLogin.status, 200);
    const tenantBOwnerToken: string = tenantBLogin.data.token;

    const tenantBCtx = await reqJson(srv.baseUrl, 'GET', '/api/platform/context', { token: tenantBOwnerToken });
    assert.equal(tenantBCtx.data.capabilities.canAccessPlatform, false, 'Tenant Owner must NEVER gain Platform Superadmin');

    const denyTenants = await reqJson(srv.baseUrl, 'GET', '/api/platform/tenants', { token: tenantBOwnerToken });
    assert.equal(denyTenants.status, 403, 'Tenant Owner must be denied GET /api/platform/tenants');

    const denyFlags = await reqJson(srv.baseUrl, 'GET', '/api/platform/flags', { token: tenantBOwnerToken });
    assert.equal(denyFlags.status, 403, 'Tenant Owner must be denied GET /api/platform/flags');

    const denyCrossTenantRnd = await reqJson(srv.baseUrl, 'GET', '/api/rnd/projects?tenantId=tenant-koji-space', {
      token: tenantBOwnerToken,
    });
    assert.equal(denyCrossTenantRnd.status, 403, 'Tenant B Owner must be denied Tenant A R&D projects');

    const allowOwnTenantRnd = await reqJson(srv.baseUrl, 'GET', `/api/rnd/projects?tenantId=${isolatedTenantId}`, {
      token: tenantBOwnerToken,
    });
    assert.equal(allowOwnTenantRnd.status, 200, 'Tenant B Owner must be allowed own Tenant B R&D projects');
    passed++;

    // SECURITY NEGATIVE CHECKS (IDOR Ticket Injection, Session Revocation, Cross-Tenant Isolation)
    const crossTenantTicket = await reqJson(srv.baseUrl, 'POST', '/api/platform/tickets', {
      token: managerToken,
      body: {
        tenantId: isolatedTenantId,
        subject: 'Cross-tenant IDOR attempt',
        priority: 'high',
        category: 'security',
      },
    });
    assert.equal(crossTenantTicket.status, 403, 'Non-owner must not create tickets for another tenant');

    // Revoke barista session & verify immediate 401
    const logoutBar = await reqJson(srv.baseUrl, 'POST', '/api/staff-auth/logout', {
      token: baristaToken,
    });
    assert.equal(logoutBar.status, 200);
    const afterLogout = await reqJson(srv.baseUrl, 'GET', '/api/staff-auth/me', {
      token: baristaToken,
    });
    assert.equal(afterLogout.status, 401, 'Revoked token must immediately fail with 401');
    passed++;

    // SERVER RESTART PERSISTENCE CHECK (Spin down Server #1, boot Server #2 on same temp storage)
    await srv.close();
    srv = await startTestApp(tmpDir);

    const tenantsAfterRestart = await reqJson(srv.baseUrl, 'GET', '/api/platform/tenants', {
      token: ownerToken,
    });
    assert.equal(tenantsAfterRestart.status, 200);
    assert.ok(
      tenantsAfterRestart.data.tenants.some((t: { id: string }) => t.id === isolatedTenantId),
      'Provisioned tenant must persist across server restart'
    );

    const ordersAfterRestart = await reqJson(srv.baseUrl, 'GET', '/api/ops/orders', {
      token: ownerToken,
    });
    assert.equal(ordersAfterRestart.status, 200);
    assert.ok(
      ordersAfterRestart.data.orders.some((o: { id: string }) => o.id === 'KSK-E2E-001'),
      'Completed kiosk/POS order must persist across server restart'
    );

    const rndAfterRestart = await reqJson(srv.baseUrl, 'GET', '/api/rnd/projects', {
      token: ownerToken,
    });
    assert.equal(rndAfterRestart.status, 200);
    assert.ok(
      rndAfterRestart.data.projects.some(
        (p: { id: string; stage: string }) => p.id === rndProjId && p.stage === 'released'
      ),
      'Released R&D project must persist across server restart'
    );
    passed++;

    console.log(`ALL_PHASE2_12_JOURNEYS_SECURITY_AND_RESTART_TESTS_PASSED (${passed}/${passed})`);
  } finally {
    await srv.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('PHASE2_E2E_FAILED:', err);
  process.exit(1);
});
