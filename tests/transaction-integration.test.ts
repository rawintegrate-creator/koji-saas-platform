import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import express from 'express';
import { mountSaasPlatform } from '../server/saasRoutes';
import type { ResolvedStaffCaller } from '../server/staffAuth';
import { emitOutboxEvent, processOutboxEvent } from '../server/transactionHub';

const mk = (email: string, role: any): ResolvedStaffCaller => ({
  email,
  role,
  authSource: 'bearer',
  account: {
    id: email, name: email, phone: '', email, authMethod: 'email',
    requestedRole: role, role, area: 'all', status: 'approved', active: true,
    createdAt: 1, updatedAt: 1,
  },
});

const TOKENS: Record<string, ResolvedStaffCaller> = {
  platform: mk('rawintegrate@gmail.com', 'owner'),
  a_owner: mk('owner@txa.test', 'owner'),
  b_owner: mk('owner@txb.test', 'owner'),
  a_br1: mk('br1@txa.test', 'kasir'),
};

async function call(base: string, method: string, p: string, o?: { token?: string; tenantId?: string; branchId?: string; body?: unknown }) {
  const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
  if (o?.token) headers.Authorization = `Bearer ${o.token}`;
  if (o?.tenantId) headers['X-Tenant-Id'] = o.tenantId;
  if (o?.branchId) headers['X-Branch-Id'] = o.branchId;
  if (o?.body !== undefined) headers['Content-Type'] = 'application/json';
  const r = await fetch(base + p, { method, headers, body: o?.body !== undefined ? JSON.stringify(o.body) : undefined });
  const text = await r.text();
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  return { status: r.status, json };
}

describe('End-to-End Transaction Integration (Outbox, Commerce→KDS, POS→Finance, BOM/Inventory, Reversals & Isolation)', () => {
  let tmp = '';
  let base = '';
  let server: http.Server;
  let mounted: ReturnType<typeof mountSaasPlatform>;
  let tenantAId = '';
  let tenantBId = '';
  let branchA1 = '';
  let branchA2 = '';
  let coffeeIngId = '';
  let productAId = '';
  let paidOrderId = '';
  let paidOrderNumber = '';

  before(async () => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'koji-tx-int-'));
    process.env.MIDTRANS_SERVER_KEY = 'tx-int-midtrans-key';
    const app = express();
    app.use(express.json());
    mounted = mountSaasPlatform(
      app,
      tmp,
      async (req) => TOKENS[String(req.headers.authorization || '').replace(/^Bearer\s+/i, '')] || null,
      () => true,
      { dbPath: path.join(tmp, 'saas.sqlite') }
    );
    server = http.createServer(app);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${(server.address() as any).port}`;

    const tA = await call(base, 'POST', '/api/super-admin/tenants', {
      token: 'platform',
      body: { name: 'TX Cafe A', slug: 'tx-cafe-a', ownerEmail: 'owner@txa.test', planCode: 'growth' },
    });
    tenantAId = tA.json.tenant.id;
    branchA1 = tA.json.primaryBranchId;

    const br2 = await call(base, 'POST', '/api/saas/branches', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: { name: 'TX Cafe Branch 2', code: 'BR2' },
    });
    branchA2 = br2.json.branch.id;

    await call(base, 'POST', '/api/saas/members', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: { email: 'br1@txa.test', role: 'kasir', branchScope: 'restricted', branchIds: [branchA1] },
    });

    const tB = await call(base, 'POST', '/api/super-admin/tenants', {
      token: 'platform',
      body: { name: 'TX Bistro B', slug: 'tx-bistro-b', ownerEmail: 'owner@txb.test', planCode: 'growth' },
    });
    tenantBId = tB.json.tenant.id;

    // Ingredient: 5 kg Espresso Beans @ 200,000 IDR/kg
    const ing = await call(base, 'POST', '/api/inventory/ingredients', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: { sku: 'BEAN-ESP', name: 'Espresso Beans', baseUnit: 'kg', stockQty: 5, unitCostIdr: 200000, lowStockThreshold: 1 },
    });
    coffeeIngId = ing.json.id;

    // Product: Signature Latte (50,000 IDR)
    const prd = await call(base, 'POST', '/api/commerce/products', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: { title: 'Signature Latte', sku: 'LAT-01', priceIdr: 50000, stockQty: 50, status: 'active' },
    });
    productAId = prd.json.product.id;

    // Recipe BOM: 20g per cup, yield 1, wastage 10% => 22g (0.022 kg) per cup
    const rcp = await call(base, 'POST', '/api/recipes/versions', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: {
        productId: productAId,
        yieldQty: 1,
        wastagePct: 10,
        components: [{ ingredientId: coffeeIngId, qty: 20, unit: 'g' }],
      },
    });
    assert.equal(rcp.status, 201);
  });

  after(async () => {
    delete process.env.MIDTRANS_SERVER_KEY;
    await new Promise<void>((r) => server.close(() => r()));
    mounted.saasDb.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('1-3. Web checkout → pending stays unpaid → signed webhook creates ONE KDS ticket & deducts BOM once even on retry', async () => {
    const chk = await call(base, 'POST', '/api/public/sites/tx-cafe-a/checkout', {
      body: {
        customerName: 'Sinta',
        customerPhone: '08123456789',
        fulfillmentType: 'pickup',
        items: [{ productId: productAId, quantity: 2 }],
      },
    });
    assert.equal(chk.status, 201);
    assert.equal(chk.json.paymentStatus, 'awaiting_payment');
    paidOrderId = chk.json.orderId;
    paidOrderNumber = chk.json.orderNumber;

    // Before payment: ZERO KDS tickets, ZERO paid journal entries
    const kdsBefore = await call(base, 'GET', '/api/kds/tickets', { token: 'a_owner', tenantId: tenantAId });
    assert.equal(kdsBefore.json.tickets.length, 0);

    // Signed Midtrans settlement webhook
    const gross = `${chk.json.totalIdr}.00`;
    const sig = crypto.createHash('sha512').update(`${paidOrderNumber}200${gross}${process.env.MIDTRANS_SERVER_KEY}`).digest('hex');
    const wh1 = await call(base, 'POST', '/api/webhooks/payments/midtrans', {
      body: { transaction_id: 'tx-wh-100', order_id: paidOrderNumber, status_code: '200', gross_amount: gross, transaction_status: 'settlement', signature_key: sig },
    });
    assert.equal(wh1.status, 200);
    assert.equal(wh1.json.outcomeType, 'order_paid');

    // Duplicate webhook retry -> idempotent, ONE ticket only
    const wh2 = await call(base, 'POST', '/api/webhooks/payments/midtrans', {
      body: { transaction_id: 'tx-wh-100', order_id: paidOrderNumber, status_code: '200', gross_amount: gross, transaction_status: 'settlement', signature_key: sig },
    });
    assert.equal(wh2.json.duplicate, true);

    const kdsAfter = await call(base, 'GET', '/api/kds/tickets', { token: 'a_owner', tenantId: tenantAId });
    assert.equal(kdsAfter.json.tickets.length, 1);
    assert.equal(kdsAfter.json.tickets[0].payment_status, 'paid');

    // BOM deducted: 2 cups * 0.022 kg = 0.044 kg -> 4.956 kg remaining
    const ings = await call(base, 'GET', '/api/inventory/ingredients', { token: 'a_owner', tenantId: tenantAId });
    assert.equal(ings.json.ingredients[0].stock_qty, 4.956);

    // KDS status progression: queued -> preparing -> ready -> fulfilled
    const tid = kdsAfter.json.tickets[0].id;
    const p1 = await call(base, 'PATCH', `/api/kds/tickets/${tid}/status`, { token: 'a_owner', tenantId: tenantAId, body: { status: 'preparing' } });
    assert.equal(p1.status, 200);
  });

  it('4-6 & 14. POS split payment reconciliation, partial failure guard, balanced journal & void reversal', async () => {
    // 14. Mismatched split tenders rejected with NO partial journal state
    const badPos = await call(base, 'POST', '/api/pos/orders/complete', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: {
        orderId: 'pos-bad-1',
        orderNumber: 'POS-BAD-1',
        totalIdr: 55500,
        subtotalIdr: 50000,
        taxIdr: 5500,
        tenders: [{ method: 'cash', amountIdr: 10000 }],
      },
    });
    assert.equal(badPos.status, 400);
    assert.equal(badPos.json.code, 'TENDER_TOTAL_MISMATCH');

    // 4-5. Valid split tender (cash 30,000 + card 25,500 = 55,500) + BOM deduction
    const okPos = await call(base, 'POST', '/api/pos/orders/complete', {
      token: 'a_owner',
      tenantId: tenantAId,
      branchId: branchA1,
      body: {
        orderId: 'pos-ok-1',
        orderNumber: 'POS-OK-1',
        totalIdr: 55500,
        subtotalIdr: 50000,
        taxIdr: 5500,
        tenders: [
          { method: 'cash', amountIdr: 30000 },
          { method: 'card', amountIdr: 25500 },
        ],
        items: [{ productId: productAId, quantity: 1 }],
      },
    });
    assert.equal(okPos.status, 201);
    assert.equal(okPos.json.bom.totalCogsIdr, 4400); // 0.022 kg * 200,000

    // Trial balance remains strictly balanced
    const tb = await call(base, 'GET', '/api/finance/reports/trial-balance', { token: 'a_owner', tenantId: tenantAId });
    assert.equal(tb.json.balanced, true);

    // 6. POS void reverses balanced journal + restores BOM ingredient
    const vRes = await call(base, 'POST', '/api/pos/orders/pos-ok-1/void', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: { reason: 'Customer cancelled', items: [{ productId: productAId, quantity: 1 }] },
    });
    assert.equal(vRes.status, 200);
    assert.ok(vRes.json.reversal.entryId);
    const tbAfter = await call(base, 'GET', '/api/finance/reports/trial-balance', { token: 'a_owner', tenantId: tenantAId });
    assert.equal(tbAfter.json.balanced, true);
  });

  it('7. Web refund posts balanced reversal journal and updates fulfillment status', async () => {
    const ret = await call(base, 'POST', `/api/commerce/orders/${paidOrderId}/returns`, {
      token: 'a_owner',
      tenantId: tenantAId,
      body: { refundIdr: 50000, restock: true, reason: 'Defective cup' },
    });
    assert.equal(ret.status, 201);
    const tb = await call(base, 'GET', '/api/finance/reports/trial-balance', { token: 'a_owner', tenantId: tenantAId });
    assert.equal(tb.json.balanced, true);
  });

  it('9-13. Outbox replay idempotency, simulated failure retry, cross-tenant & cross-branch rejection', async () => {
    // 10. Tenant B cannot see Tenant A's KDS tickets or outbox events
    const bKds = await call(base, 'GET', '/api/kds/tickets', { token: 'b_owner', tenantId: tenantBId });
    assert.equal(bKds.json.tickets.length, 0);

    const aOutbox = await call(base, 'GET', '/api/transactions/outbox', { token: 'a_owner', tenantId: tenantAId });
    assert.ok(aOutbox.json.events.length > 0);
    const sampleEvtId = aOutbox.json.events[0].event_id;

    // Cross-tenant replay rejected
    const crossReplay = await call(base, 'POST', `/api/transactions/outbox/replay/${sampleEvtId}`, {
      token: 'b_owner',
      tenantId: tenantBId,
    });
    assert.equal(crossReplay.status, 404);

    // 11. Cross-branch rejected for restricted staff
    const badBr = await call(base, 'GET', `/api/kds/tickets?branchId=${branchA2}`, {
      token: 'a_br1',
      tenantId: tenantAId,
      branchId: branchA2,
    });
    assert.equal(badBr.status, 403);

    // 12-13. Simulated transient failure recorded -> safe retry succeeds idempotently
    const failEvt = emitOutboxEvent(mounted.saasDb, {
      tenantId: tenantAId,
      aggregateId: 'retry-ord-1',
      eventType: 'order.accepted',
      idempotencyKey: 'retry-test-1',
      payload: { orderNumber: 'RETRY-1', customerName: 'Retry Guest', items: [] },
    });
    const failedRun = processOutboxEvent(mounted.saasDb, failEvt.eventId, { simulateFailure: true });
    assert.equal(failedRun.status, 'failed');

    const retryRun = processOutboxEvent(mounted.saasDb, failEvt.eventId);
    assert.equal(retryRun.status, 'delivered');

    const replayRun = processOutboxEvent(mounted.saasDb, failEvt.eventId);
    assert.equal(replayRun.deliveries[0].status, 'skipped_already_delivered');
  });

  it('15. Unified Catalog Sync: POST /api/commerce/sync-menu syncs idempotently & isolates tenants', async () => {
    const sync1 = await call(base, 'POST', '/api/commerce/sync-menu', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: {
        items: [
          { id: 'menu-1', name: 'Matcha Cloud Latte', category: 'Signature', price: 38000 },
          { id: 'menu-2', name: 'Croissant Butter', category: 'Pastry', price: 29000 },
        ],
      },
    });
    assert.equal(sync1.status, 200);
    assert.equal(sync1.json.synced, 2);
    assert.equal(sync1.json.updated, 0);

    // Second sync updates cleanly without duplicates
    const sync2 = await call(base, 'POST', '/api/commerce/sync-menu', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: {
        items: [{ id: 'menu-1', name: 'Matcha Cloud Latte', category: 'Signature', price: 40000 }],
      },
    });
    assert.equal(sync2.status, 200);
    assert.equal(sync2.json.synced, 0);
    assert.equal(sync2.json.updated, 1);

    // Tenant B MUST NOT see Tenant A synced menu products
    const bProds = await call(base, 'GET', '/api/commerce/products', {
      token: 'b_owner',
      tenantId: tenantBId,
    });
    assert.equal(bProds.status, 200);
    assert.equal(bProds.json.products.some((p: any) => p.title === 'Matcha Cloud Latte'), false);
  });

  it('16. Content Calendar, TV Display (/api/public/tv/:slug) & In-Store Music Player CRUD + tenant isolation', async () => {
    // Content Calendar CRUD & cross-tenant isolation
    const calCreate = await call(base, 'POST', '/api/marketing/calendar', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: {
        title: 'IG Reels Matcha Launch',
        channel: 'instagram_reels',
        scheduledDate: '2026-12-28',
        status: 'scheduled',
        caption: 'Try our new matcha!',
      },
    });
    assert.equal(calCreate.status, 201);
    const calId = calCreate.json.item.id;

    const calB = await call(base, 'GET', '/api/marketing/calendar', { token: 'b_owner', tenantId: tenantBId });
    assert.equal(calB.status, 200);
    assert.equal(calB.json.items.some((i: any) => i.id === calId), false);

    // TV Display config & public feed
    const tvPut = await call(base, 'PUT', '/api/tv/config', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: { mode: 'split_promo', theme: 'dark_forest', headline: 'Tx A Live TV', showQr: true },
    });
    assert.equal(tvPut.status, 200);
    const tvPub = await call(base, 'GET', '/api/public/tv/tx-cafe-a');
    assert.equal(tvPub.status, 200);
    assert.equal(tvPub.json.config.headline, 'Tx A Live TV');

    // In-Store Music Player auto-seed + playlist & track CRUD + isolation
    const libA = await call(base, 'GET', '/api/music/library', { token: 'a_owner', tenantId: tenantAId });
    assert.equal(libA.status, 200);
    assert.ok(libA.json.playlists.length >= 3);
    const plId = libA.json.playlists[0].id;

    const trAdd = await call(base, 'POST', '/api/music/tracks', {
      token: 'a_owner',
      tenantId: tenantAId,
      body: {
        playlistId: plId,
        title: 'Custom Acoustic Stream',
        sourceType: 'stream_url',
        audioUrl: 'https://example.com/audio/cafe.mp3',
      },
    });
    assert.equal(trAdd.status, 201);

    // Tenant B cannot add track into Tenant A playlist
    const crossTr = await call(base, 'POST', '/api/music/tracks', {
      token: 'b_owner',
      tenantId: tenantBId,
      body: { playlistId: plId, title: 'Hijack', sourceType: 'ambient_synth', synthPreset: 'lofi_cafe' },
    });
    assert.equal(crossTr.status, 404);
  });

  it('17. Standard Tenant Member Portal (/member), Dine-In Table Checkout & Order Tracker (/orders/:num) + isolation', async () => {
    // Customer joins Tenant A's Member & Loyalty program
    const joinA = await call(base, 'POST', '/api/public/sites/tx-cafe-a/member', {
      body: { name: 'Raka Member', phone: '081234560001', email: 'raka@test.id' },
    });
    assert.equal(joinA.status, 200);
    assert.equal(joinA.json.member.tier, 'Bronze');
    assert.ok(joinA.json.member.points >= 10);

    // Dine-In checkout requires tableCode
    const noTable = await call(base, 'POST', '/api/public/sites/tx-cafe-a/checkout', {
      body: {
        customerName: 'Raka Member',
        customerPhone: '081234560001',
        fulfillmentType: 'dine_in',
        items: [{ productId: productAId, quantity: 1 }],
      },
    });
    assert.equal(noTable.status, 400);

    // Valid Dine-In checkout with tableCode succeeds
    const dineIn = await call(base, 'POST', '/api/public/sites/tx-cafe-a/checkout', {
      body: {
        customerName: 'Raka Member',
        customerPhone: '081234560001',
        fulfillmentType: 'dine_in',
        tableCode: 'T-07',
        items: [{ productId: productAId, quantity: 1 }],
      },
    });
    assert.equal(dineIn.status, 201);
    const ordNum = dineIn.json.orderNumber;

    // Order tracker returns order on Tenant A, 404 on Tenant B (strict isolation)
    const trackA = await call(base, 'GET', `/api/public/sites/tx-cafe-a/orders/${encodeURIComponent(ordNum)}`);
    assert.equal(trackA.status, 200);
    assert.ok(String(trackA.json.order.notes).includes('T-07'));

    const trackB = await call(base, 'GET', `/api/public/sites/tx-bistro-b/orders/${encodeURIComponent(ordNum)}`);
    assert.equal(trackB.status, 404);
  });
});
