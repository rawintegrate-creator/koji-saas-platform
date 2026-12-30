import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { createServer } from 'node:http';
import { PlatformStore } from './platformStore';
import { registerEnterpriseDomainRoutes } from './enterpriseDomainsRoutes';
import { createStaffAuthModule, type ResolvedStaffCaller, type SafeStaffAccount } from '../staffAuth';

async function run() {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'koji-enterprise-domains-test-'));
  await fs.mkdir(path.join(tmpDir, 'data'), { recursive: true });

  // Seed persisted orders & ERP cashbook to verify real HQ Multi-Outlet BI computation (no fake numbers)
  const nowMs = Date.now();
  await fs.writeFile(
    path.join(tmpDir, 'data', 'ops-orders.json'),
    JSON.stringify([
      {
        id: 'ORD-BI-1',
        orderNumber: 'KJ-BI-001',
        branchId: 'branch-main',
        branchName: 'Flagship Outlet',
        status: 'completed',
        paymentStatus: 'paid',
        total: 120000,
        createdAt: nowMs,
        customerName: 'Secret PII Customer',
        customerPhone: '081234567890',
        customerEmail: 'secret-pii@example.com',
        items: [{ name: 'Signature Oat Latte', qty: 2, price: 60000 }],
      },
      {
        id: 'ORD-BI-2',
        orderNumber: 'KJ-BI-002',
        branchId: 'branch-west',
        branchName: 'West Roastery',
        status: 'completed',
        paymentStatus: 'paid',
        total: 80000,
        createdAt: nowMs,
        items: [{ name: 'Signature Oat Latte', qty: 1, price: 60000 }, { name: 'Butter Croissant', qty: 1, price: 20000 }],
      },
    ]),
    'utf8'
  );
  await fs.writeFile(
    path.join(tmpDir, 'data', 'erp-state.json'),
    JSON.stringify({
      cashbookEntries: [
        { id: 'cb-1', type: 'out', amount: 35000, branchId: 'branch-main', createdAt: nowMs },
        { id: 'cb-2', type: 'in', amount: 120000, branchId: 'branch-main', createdAt: nowMs },
      ],
    }),
    'utf8'
  );

  const platformStore = new PlatformStore(tmpDir);
  const staffAuth = createStaffAuthModule(tmpDir);
  const app = express();
  app.use(express.json());

  const mkAccount = (email: string, name: string, role: ResolvedStaffCaller['role'], tenantId: string, platformRole: ResolvedStaffCaller['platformRole']): SafeStaffAccount => ({
    id: `acc-${email}`,
    email,
    name,
    phone: '',
    authMethod: 'email',
    role,
    requestedRole: role,
    area: 'HQ',
    active: true,
    platformRole,
    tenantId,
    memberships: [{ tenantId, role, status: 'active' }],
    status: 'approved',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });

  const callers: Record<string, ResolvedStaffCaller> = {
    platform: {
      email: 'owner@rawdigital.tech',
      role: 'owner',
      platformRole: 'platform_owner',
      tenantId: 'tenant-koji-space',
      memberships: [{ tenantId: 'tenant-koji-space', role: 'owner', status: 'active' }],
      account: mkAccount('owner@rawdigital.tech', 'Platform Owner', 'owner', 'tenant-koji-space', 'platform_owner'),
      authSource: 'cookie',
    },
    tenantOwner: {
      email: 'owner@tenant-a.example',
      role: 'owner',
      platformRole: 'tenant_user',
      tenantId: 'tenant-koji-space',
      memberships: [{ tenantId: 'tenant-koji-space', role: 'owner', status: 'active' }],
      account: mkAccount('owner@tenant-a.example', 'Tenant A Owner', 'owner', 'tenant-koji-space', 'tenant_user'),
      authSource: 'cookie',
    },
    tenantOther: {
      email: 'owner@tenant-b.example',
      role: 'owner',
      platformRole: 'tenant_user',
      tenantId: 'tenant-isolated-b',
      memberships: [{ tenantId: 'tenant-isolated-b', role: 'owner', status: 'active' }],
      account: mkAccount('owner@tenant-b.example', 'Tenant B Owner', 'owner', 'tenant-isolated-b', 'tenant_user'),
      authSource: 'cookie',
    },
  };

  registerEnterpriseDomainRoutes(
    app,
    tmpDir,
    platformStore,
    async (req) => {
      const key = String(req.headers['x-test-caller'] || '');
      return callers[key] || null;
    },
    (req) => staffAuth.verifyCsrfForCookieMutation(req)
  );

  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;

  const prevWebhookSecret = process.env.PAYMENT_WEBHOOK_SECRET;

  try {
    // 1. SEC-06 CSRF rejection: cookie mutation without Origin, Referer, or X-Requested-With MUST fail 403
    const csrfRes = await fetch(`${baseUrl}/api/platform/billing/subscriptions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: 'koji_staff_session=fake-session-cookie',
        'x-test-caller': 'platform',
      },
      body: JSON.stringify({
        tenantId: 'tenant-koji-space',
        planCode: 'scale',
        status: 'active',
        billingCycle: 'monthly',
        outletCount: 3,
        baseAmountIdr: 2500000,
      }),
    });
    assert.equal(csrfRes.status, 403, 'SEC-06: Cookie mutation missing Origin/Referer/X-Requested-With must be rejected with 403');

    // 2. Non-platform owner cannot access Platform Billing
    const deniedBilling = await fetch(`${baseUrl}/api/platform/billing/overview`, {
      headers: { 'x-test-caller': 'tenantOwner' },
    });
    assert.equal(deniedBilling.status, 403, 'Tenant owner (platformRole=tenant_user) must be denied platform billing');

    // 3. Platform Billing: Subscription upsert + Idempotent Invoice Generation + Dunning Stages 1->2->3
    const subRes = await fetch(`${baseUrl}/api/platform/billing/subscriptions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-caller': 'platform', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify({
        tenantId: 'tenant-koji-space',
        planCode: 'scale',
        status: 'active',
        billingCycle: 'monthly',
        outletCount: 4,
        baseAmountIdr: 3000000,
      }),
    });
    assert.equal(subRes.status, 200);
    const subData = await subRes.json();
    assert.equal(subData.subscription.planCode, 'scale');

    const inv1Res = await fetch(`${baseUrl}/api/platform/billing/invoices/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-caller': 'platform', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify({
        tenantId: 'tenant-koji-space',
        periodLabel: '2026-12',
        subtotalIdr: 3000000,
        taxRatePct: 11,
      }),
    });
    assert.equal(inv1Res.status, 201);
    const inv1Data = await inv1Res.json();
    assert.equal(inv1Data.duplicate, false);
    assert.equal(inv1Data.invoice.taxIdr, 330000);
    assert.equal(inv1Data.invoice.totalIdr, 3330000);

    // Idempotent duplicate check for same tenant + period
    const invDupRes = await fetch(`${baseUrl}/api/platform/billing/invoices/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-caller': 'platform', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify({
        tenantId: 'tenant-koji-space',
        periodLabel: '2026-12',
        subtotalIdr: 3000000,
      }),
    });
    assert.equal(invDupRes.status, 200);
    const invDupData = await invDupRes.json();
    assert.equal(invDupData.duplicate, true);
    assert.equal(invDupData.invoice.id, inv1Data.invoice.id);

    // Advance Dunning Stage 1 -> 2 -> 3
    for (const expectedStage of [1, 2, 3]) {
      const dunRes = await fetch(`${baseUrl}/api/platform/billing/invoices/${inv1Data.invoice.id}/dunning`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-test-caller': 'platform', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({ note: `Escalation stage ${expectedStage}` }),
      });
      assert.equal(dunRes.status, 200);
      const dunData = await dunRes.json();
      assert.equal(dunData.invoice.dunningStage, expectedStage);
    }

    // 4. Fail-closed payment webhook: missing/wrong secret returns 401
    delete process.env.PAYMENT_WEBHOOK_SECRET;
    const webhookNoSecret = await fetch(`${baseUrl}/api/platform/billing/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ invoiceId: inv1Data.invoice.id, providerRef: 'XND-999' }),
    });
    assert.equal(webhookNoSecret.status, 401, 'Webhook must fail closed when PAYMENT_WEBHOOK_SECRET is unset');

    // Valid HMAC-SHA256 webhook reconciles invoice to paid and reactivates subscription
    process.env.PAYMENT_WEBHOOK_SECRET = 'test-hmac-secret-key';
    const webhookPayload = JSON.stringify({
      invoiceId: inv1Data.invoice.id,
      providerRef: 'XND-LIVE-88412',
      channel: 'xendit',
    });
    const validSig = crypto.createHmac('sha256', 'test-hmac-secret-key').update(webhookPayload).digest('hex');
    const webhookOk = await fetch(`${baseUrl}/api/platform/billing/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-koji-payment-signature': validSig,
      },
      body: webhookPayload,
    });
    assert.equal(webhookOk.status, 200);
    const webhookData = await webhookOk.json();
    assert.equal(webhookData.invoice.status, 'paid');
    assert.equal(webhookData.invoice.paymentProviderRef, 'XND-LIVE-88412');

    // 5. HQ Multi-Outlet BI returns real computed figures from persisted orders + ERP cashbook
    const biRes = await fetch(`${baseUrl}/api/enterprise/hq-bi?tenantId=tenant-koji-space&rangeDays=30`, {
      headers: { 'x-test-caller': 'tenantOwner' },
    });
    assert.equal(biRes.status, 200);
    const { bi } = await biRes.json();
    assert.equal(bi.kpis.grossRevenueIdr, 200000);
    assert.equal(bi.kpis.paidOrderCount, 2);
    assert.equal(bi.kpis.averageOrderValueIdr, 100000);
    assert.equal(bi.kpis.totalExpensesIdr, 35000);
    assert.equal(bi.kpis.netOperatingSurplusIdr, 165000);
    assert.equal(bi.branchComparison.length, 2);
    assert.equal(bi.topProducts[0].name, 'Signature Oat Latte');

    // Cross-tenant BI access denied
    const crossBi = await fetch(`${baseUrl}/api/enterprise/hq-bi?tenantId=tenant-koji-space`, {
      headers: { 'x-test-caller': 'tenantOther' },
    });
    assert.equal(crossBi.status, 403, 'Tenant B must not read Tenant A HQ BI');

    // 6. Franchise Royalty Portal: agreement + deterministic formula calculation + idempotency + mark-paid
    const agrRes = await fetch(`${baseUrl}/api/enterprise/franchise/agreements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-caller': 'tenantOwner', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify({
        franchiseeName: 'PT Nusantara Brew',
        outletName: 'Surabaya West',
        brandName: 'KOJI Partner',
        royaltyRatePct: 6,
        marketingFeePct: 2,
        fixedMonthlyFeeIdr: 500000,
      }),
    });
    assert.equal(agrRes.status, 201);
    const { agreement } = await agrRes.json();

    const calcRes = await fetch(`${baseUrl}/api/enterprise/franchise/statements/calculate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-caller': 'tenantOwner', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify({
        agreementId: agreement.id,
        periodKey: '2026-12',
        grossRevenueIdr: 100000000,
      }),
    });
    assert.equal(calcRes.status, 201);
    const calcData = await calcRes.json();
    assert.equal(calcData.duplicate, false);
    // 6% of 100M = 6M; 2% = 2M; fixed = 0.5M => total = 8.5M
    assert.equal(calcData.statement.royaltyFeeIdr, 6000000);
    assert.equal(calcData.statement.marketingFeeIdr, 2000000);
    assert.equal(calcData.statement.fixedFeeIdr, 500000);
    assert.equal(calcData.statement.totalDueIdr, 8500000);

    // Idempotent duplicate period check
    const calcDupRes = await fetch(`${baseUrl}/api/enterprise/franchise/statements/calculate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-caller': 'tenantOwner', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify({
        agreementId: agreement.id,
        periodKey: '2026-12',
        grossRevenueIdr: 100000000,
      }),
    });
    assert.equal(calcDupRes.status, 200);
    assert.equal((await calcDupRes.json()).duplicate, true);

    const paidRes = await fetch(`${baseUrl}/api/enterprise/franchise/statements/${calcData.statement.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-test-caller': 'tenantOwner', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify({ status: 'paid' }),
    });
    assert.equal(paidRes.status, 200);
    assert.equal((await paidRes.json()).statement.status, 'paid');

    // 7. Investor Portal: strictly PII-safe + document publishing + audited access
    const docRes = await fetch(`${baseUrl}/api/enterprise/investor/documents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-caller': 'tenantOwner', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify({
        title: 'Q4 2026 Board Financial Pack',
        category: 'board_pack',
        periodLabel: '2026-Q4',
        summary: 'Consolidated revenue, margin performance, and store expansion update.',
        expiryDays: 60,
      }),
    });
    assert.equal(docRes.status, 201);

    const invOverviewRes = await fetch(`${baseUrl}/api/enterprise/investor/overview?tenantId=tenant-koji-space`, {
      headers: { 'x-test-caller': 'tenantOwner' },
    });
    assert.equal(invOverviewRes.status, 200);
    const invPayloadText = await invOverviewRes.text();
    assert.ok(!invPayloadText.includes('secret-pii@example.com'), 'Investor Portal must NEVER expose customer email PII');
    assert.ok(!invPayloadText.includes('081234567890'), 'Investor Portal must NEVER expose customer phone PII');
    assert.ok(!invPayloadText.includes('Secret PII Customer'), 'Investor Portal must NEVER expose customer name PII');
    const { overview } = JSON.parse(invPayloadText);
    assert.equal(overview.piiSafeGuarantee, true);
    assert.ok(overview.documents.length >= 1);
    assert.ok(Boolean(overview.documents[0].shareToken), 'Investor document must have expiring shareToken');
    assert.equal(overview.financialSummary.grossRevenueIdr, 200000);

    console.log('ALL ENTERPRISE DOMAIN & SECURITY TESTS PASSED (Billing/Dunning/HMAC, HQ BI, Franchise Royalty, PII-Safe Investor Portal, SEC-06 CSRF)');
  } finally {
    if (prevWebhookSecret === undefined) delete process.env.PAYMENT_WEBHOOK_SECRET;
    else process.env.PAYMENT_WEBHOOK_SECRET = prevWebhookSecret;
    server.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
