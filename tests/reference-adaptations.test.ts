import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import express from 'express';
import { createExternalStaffAccountLookup } from '../server/identityStore';
import { mountSaasPlatform } from '../server/saasRoutes';
import { createStaffAuthModule, type ResolvedStaffCaller } from '../server/staffAuth';

const mk = (email: string, role: any): ResolvedStaffCaller => ({
  email,
  role,
  authSource: 'bearer',
  account: {
    id: email,
    name: email,
    phone: '',
    email,
    authMethod: 'email',
    requestedRole: role,
    role,
    area: 'all',
    status: 'approved',
    active: true,
    createdAt: 1,
    updatedAt: 1,
  },
});

const TEST_TOKENS: Record<string, ResolvedStaffCaller> = {
  platform: mk('rawintegrate@gmail.com', 'owner'),
  a_owner: mk('owner@refa.test', 'owner'),
  b_owner: mk('owner@refb.test', 'owner'),
};

async function call(
  base: string,
  method: string,
  urlPath: string,
  opts?: { token?: string; tenantId?: string; body?: unknown }
) {
  const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
  if (opts?.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts?.tenantId) headers['X-Tenant-Id'] = opts.tenantId;
  if (opts?.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(base + urlPath, {
    method,
    headers,
    body: opts?.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, json, headers: res.headers };
}

describe('Reference-Adapted Domain Workflows (Identity Login/Revoke, Quotas, Accounting, Stock Ledger, Returns, Inbox SLA, CRM, Sitemap, Automations & BI)', () => {
  let tmp = '';
  let base = '';
  let server: http.Server;
  let mounted: ReturnType<typeof mountSaasPlatform>;
  let tenantAId = '';
  let tenantBId = '';
  let productAId = '';
  let orderAId = '';
  let customerAId = '';

  before(async () => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'koji-ref-adapt-'));
    const app = express();
    app.use(express.json());

    const staffAuth = createStaffAuthModule(tmp);
    const resolveCaller = async (req: express.Request): Promise<ResolvedStaffCaller | null> => {
      const auth = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
      if (TEST_TOKENS[auth]) return TEST_TOKENS[auth];
      return staffAuth.resolveAuthenticatedCaller(req);
    };
    staffAuth.registerRoutes(app);

    mounted = mountSaasPlatform(app, tmp, resolveCaller, () => true, {
      dbPath: path.join(tmp, 'saas.sqlite'),
    });
    staffAuth.setExternalAccountLookup(createExternalStaffAccountLookup(mounted.saasDb));

    server = http.createServer(app);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${(server.address() as any).port}`;

    // Tenant A on starter plan (max_branches = 1)
    const tA = await call(base, 'POST', '/api/super-admin/tenants', {
      token: 'platform',
      body: { name: 'Ref Cafe A', slug: 'ref-cafe-a', ownerEmail: 'owner@refa.test', templateId: 'cafe', planCode: 'starter' },
    });
    tenantAId = tA.json.tenant.id;

    // Tenant B on growth plan
    const tB = await call(base, 'POST', '/api/super-admin/tenants', {
      token: 'platform',
      body: { name: 'Ref Bistro B', slug: 'ref-bistro-b', ownerEmail: 'owner@refb.test', templateId: 'restaurant', planCode: 'growth' },
    });
    tenantBId = tB.json.tenant.id;
  });

  after(async () => {
    await new Promise<void>((r) => server.close(() => r()));
    mounted.saasDb.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('allows invited staff to log in via /api/staff-auth/login and invalidates token on revoke-all', async () => {
    const inv = await call(base, 'POST', '/api/saas/invitations', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: { email: 'invited.barista@refa.test', name: 'Invited Barista', role: 'manager', branchScope: 'all' },
    });
    assert.equal(inv.status, 201);

    const acc = await call(base, 'POST', '/api/saas/invitations/accept', {
      body: { token: inv.json.inviteTokenOnce, password: 'SafePassword123!' },
    });
    assert.equal(acc.status, 200);

    const login = await call(base, 'POST', '/api/staff-auth/login', {
      body: { email: 'invited.barista@refa.test', password: 'SafePassword123!' },
    });
    assert.equal(login.status, 200);
    const signedToken = login.json.token as string;
    assert.ok(signedToken);

    const ctxOk = await call(base, 'GET', '/api/saas/context', { token: signedToken, tenantId: tenantAId });
    assert.equal(ctxOk.status, 200);

    await new Promise((r) => setTimeout(r, 10));
    const revoke = await call(base, 'POST', '/api/saas/sessions/revoke-all', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: { email: 'invited.barista@refa.test', reason: 'security_test' },
    });
    assert.equal(revoke.status, 200);

    const ctxRevoked = await call(base, 'GET', '/api/saas/context', { token: signedToken, tenantId: tenantAId });
    assert.equal(ctxRevoked.status, 401);
  });

  it('enforces subscription plan quota (starter max_branches = 1 returns 402 PLAN_LIMIT_REACHED)', async () => {
    const res = await call(base, 'POST', '/api/saas/branches', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: { name: 'Second Branch Blocked', code: 'BR2' },
    });
    assert.equal(res.status, 402);
    assert.equal(res.json.code, 'PLAN_LIMIT_REACHED');
  });

  it('enforces double-entry balanced journal entries and isolates P&L / Trial Balance per tenant', async () => {
    const unbalanced = await call(base, 'POST', '/api/finance/journal', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: {
        memo: 'Bad entry',
        lines: [
          { accountCode: '1000', debitIdr: 50000, creditIdr: 0 },
          { accountCode: '4000', debitIdr: 0, creditIdr: 40000 },
        ],
      },
    });
    assert.equal(unbalanced.status, 400);
    assert.equal(unbalanced.json.code, 'UNBALANCED_JOURNAL');

    const balanced = await call(base, 'POST', '/api/finance/journal', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: {
        memo: 'Catering income',
        lines: [
          { accountCode: '1000', debitIdr: 200000, creditIdr: 0 },
          { accountCode: '4000', debitIdr: 0, creditIdr: 200000 },
        ],
      },
    });
    assert.equal(balanced.status, 201);

    const pnlA = await call(base, 'GET', '/api/finance/reports/pnl', { token: 'a_owner', tenantId: tenantAId });
    assert.equal(pnlA.status, 200);
    assert.equal(pnlA.json.revenueIdr, 200000);
    assert.equal(pnlA.json.netProfitIdr, 200000);

    const tbA = await call(base, 'GET', '/api/finance/reports/trial-balance', { token: 'a_owner', tenantId: tenantAId });
    assert.equal(tbA.json.balanced, true);

    const pnlB = await call(base, 'GET', '/api/finance/reports/pnl', { token: 'b_owner', tenantId: tenantBId });
    assert.equal(pnlB.json.revenueIdr, 0);
  });

  it('tracks immutable stock movements, auto-posts paid order journal, and restocks/reverses on return', async () => {
    const prd = await call(base, 'POST', '/api/commerce/products', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: { title: 'Espresso Tonic', slug: 'espresso-tonic', priceIdr: 50000, costIdr: 18000, stockQty: 10, status: 'active' },
    });
    productAId = prd.json.product.id;

    // Draft product must NOT appear in sitemap
    await call(base, 'POST', '/api/commerce/products', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: { title: 'Secret Draft Drink', slug: 'secret-draft', priceIdr: 50000, status: 'draft' },
    });

    const mv = await call(base, 'POST', '/api/inventory/movements', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: { productId: productAId, movementType: 'in', qtyDelta: 5, note: 'Restock' },
    });
    assert.equal(mv.status, 201);
    assert.equal(mv.json.balanceAfter, 15);

    const ord = await call(base, 'POST', '/api/commerce/orders', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: {
        customerName: 'Nadia',
        fulfillmentType: 'pos',
        items: [{ productId: productAId, quantity: 2 }],
      },
    });
    assert.equal(ord.status, 201);
    orderAId = ord.json.id;

    // Confirm paid -> auto-posts balanced revenue + tax journal
    const paid = await call(base, 'PATCH', `/api/commerce/orders/${orderAId}`, {
      token: 'a_owner',
      tenantId: tenantAId,
      body: { paymentStatus: 'paid' },
    });
    assert.equal(paid.status, 200);

    // Return 1 item with restock -> increments stock & posts reversal journal
    const ret = await call(base, 'POST', `/api/commerce/orders/${orderAId}/returns`, {
      token: 'a_owner',
      tenantId: tenantAId,
      body: { items: [{ productId: productAId, quantity: 1 }], refundIdr: 50000, restock: true, reason: 'Changed mind' },
    });
    assert.equal(ret.status, 201);
    assert.equal(ret.json.restocked, true);

    const ledger = await call(base, 'GET', `/api/inventory/ledger?productId=${productAId}`, { token: 'a_owner', tenantId: tenantAId });
    assert.equal(ledger.json.movements.length, 2);
    assert.equal(ledger.json.movements[0].movement_type, 'return');

    const tb = await call(base, 'GET', '/api/finance/reports/trial-balance', { token: 'a_owner', tenantId: tenantAId });
    assert.equal(tb.json.balanced, true);
  });

  it('supports Chatwoot-inspired saved replies, SLA analytics, and Twenty-inspired CRM segments/consent', async () => {
    const sr = await call(base, 'POST', '/api/inbox/saved-replies', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: { shortcode: 'greet', title: 'Greeting', content: 'Halo! Ada yang bisa kami bantu?' },
    });
    assert.equal(sr.status, 201);

    const bReplies = await call(base, 'GET', '/api/inbox/saved-replies', { token: 'b_owner', tenantId: tenantBId });
    assert.equal(bReplies.json.replies.length, 0);

    const sla = await call(base, 'GET', '/api/inbox/analytics', { token: 'a_owner', tenantId: tenantAId });
    assert.equal(sla.status, 200);
    assert.equal(typeof sla.json.slaBreached, 'number');

    const cus = await call(base, 'POST', '/api/commerce/customers', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: { name: 'Raka CRM', email: 'raka@example.com', phone: '08123456' },
    });
    customerAId = cus.json.id;

    const upd = await call(base, 'PATCH', `/api/crm/customers/${customerAId}`, {
      token: 'a_owner',
      tenantId: tenantAId,
      body: { marketingConsent: true, lifecycleStage: 'loyal', segment: 'vip' },
    });
    assert.equal(upd.status, 200);

    const seg = await call(base, 'GET', '/api/crm/segments', { token: 'a_owner', tenantId: tenantAId });
    assert.equal(seg.json.totalCustomers, 1);
    assert.equal(seg.json.consentedCount, 1);
  });

  it('generates published-only sitemap.xml (no drafts leak)', async () => {
    const beforePub = await call(base, 'GET', '/api/public/sites/ref-cafe-a/sitemap.xml');
    assert.equal(beforePub.status, 404);

    await call(base, 'POST', '/api/website/blog', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: { title: 'Published Story', excerpt: 'Live', status: 'published' },
    });
    await call(base, 'POST', '/api/website/blog', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: { title: 'Secret Draft Story', excerpt: 'Hidden', status: 'draft' },
    });
    await call(base, 'POST', '/api/website/publish', { token: 'a_owner', tenantId: tenantAId, body: { note: 'Launch' } });

    const xml = await call(base, 'GET', '/api/public/sites/ref-cafe-a/sitemap.xml');
    assert.equal(xml.status, 200);
    assert.match(String(xml.json), /espresso-tonic/);
    assert.match(String(xml.json), /published-story/);
    assert.doesNotMatch(String(xml.json), /secret-draft/);
    assert.doesNotMatch(String(xml.json), /secret-draft-story/);
  });

  it('executes idempotent durable automations and exports isolated BI CSV', async () => {
    const rule = await call(base, 'POST', '/api/automations/rules', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: { name: 'Auto Follow-up', triggerEvent: 'order.created', actionType: 'create_inbox_thread' },
    });
    assert.equal(rule.status, 201);

    const run1 = await call(base, 'POST', '/api/automations/trigger', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: { triggerEvent: 'order.created', idempotencyKey: 'evt-order-123', payload: { customerName: 'Dina' } },
    });
    assert.equal(run1.status, 200);
    assert.equal(run1.json.outcomes[0].duplicate, false);

    const run2 = await call(base, 'POST', '/api/automations/trigger', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: { triggerEvent: 'order.created', idempotencyKey: 'evt-order-123', payload: { customerName: 'Dina' } },
    });
    assert.equal(run2.json.outcomes[0].duplicate, true);

    const biA = await call(base, 'GET', '/api/analytics/bi', { token: 'a_owner', tenantId: tenantAId });
    assert.equal(biA.status, 200);
    assert.equal(biA.json.metrics.automationRunsCount, 1);

    const biCsv = await call(base, 'GET', '/api/analytics/bi/export.csv', { token: 'a_owner', tenantId: tenantAId });
    assert.equal(biCsv.status, 200);
    assert.match(String(biCsv.json), /glRevenueIdr/);

    const biB = await call(base, 'GET', '/api/analytics/bi', { token: 'b_owner', tenantId: tenantBId });
    assert.equal(biB.json.metrics.automationRunsCount, 0);
    assert.equal(biB.json.metrics.glRevenueIdr, 0);
  });
});
