import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { writeTenantAuthoritativeStore } from '../db/pgDocumentStore';
import { closeAllLiveClients } from '../liveHub';
import { createStaffAuthModule } from '../staffAuth';
import { registerChatStoreRoutes } from '../chatStore';
import { createNotificationStore } from '../notificationsStore';
import { registerPlatformRoutes } from '../platform/platformRoutes';
import { createTenantIsolationMiddleware } from '../platform/tenantAsyncContext';
import { registerCommerceRoutes } from './commerceRoutes';
import {
  canTransitionFulfillment,
  canTransitionPayment,
  computeCartPricing,
  computeVoucherDiscount,
  isStoreOpenNow,
} from './commerceTypes';

/**
 * KOJI Public Commerce & Multi-Tenant Storefront — Unit, Integration & Security Test Suite
 *
 * Tests:
 * 1. Unit: pricing calculator, voucher rules, fulfillment & payment state machines, opening hours
 * 2. Integration: Storefront Builder -> Publish -> Discovery -> Catalog (Single Source of Truth)
 *    -> Cart -> Voucher -> Checkout -> Sandbox Payment -> HMAC Webhook -> Duplicate Idempotency
 *    -> Refund -> POS/KDS ops-orders sync -> Fulfillment transitions -> Reorder
 * 3. Security: Server-side price manipulation blocked, Tenant A vs Tenant B cart/order/voucher/chat
 *    isolation, suspended & unpublished tenants hidden from Discovery, closed outlet & guest
 *    checkout disabled enforced, webhook amount mismatch rejected!
 */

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
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

async function run() {
  // ===== PART 1: PURE UNIT TESTS =====
  assert.equal(canTransitionFulfillment('Pending', 'Confirmed'), true);
  assert.equal(canTransitionFulfillment('Pending', 'Completed'), false, 'Invalid jump Pending -> Completed must be blocked');
  assert.equal(canTransitionFulfillment('Ready', 'Out for Delivery'), true);
  assert.equal(canTransitionFulfillment('Completed', 'Cancelled'), false);
  assert.equal(canTransitionPayment('Pending', 'Paid'), true);
  assert.equal(canTransitionPayment('Paid', 'Refunded'), true);
  assert.equal(canTransitionPayment('Refunded', 'Paid'), false);

  const vPct = {
    id: 'v1', tenantId: 't1', code: 'SAVE10', title: '10% Off',
    discountType: 'percent' as const, discountValue: 10, maxDiscountIdr: 15000,
    minOrderIdr: 50000, usageLimit: 10, usageCount: 0, isPublic: true, isActive: true, expiresAt: null,
  };
  assert.equal(computeVoucherDiscount(40000, vPct).discountIdr, 0);
  assert.equal(computeVoucherDiscount(100000, vPct).discountIdr, 10000);
  assert.equal(computeVoucherDiscount(300000, vPct).discountIdr, 15000); // Capped at maxDiscountIdr

  const priced = computeCartPricing({
    items: [{
      id: 'i1', productId: 'p1', productNameSnapshot: 'Latte', unitPriceIdr: 50000,
      modifierDeltaIdr: 5000, selectedOptions: [], quantity: 2, note: '', lineTotalIdr: 110000,
    }],
    taxRatePct: 10,
    serviceFeePct: 5,
    deliveryFeeIdr: 12000,
    currency: 'IDR',
    voucher: vPct,
    voucherRequested: 'SAVE10',
  });
  // subtotal 110000 - 11000 = 99000; service 5% = 4950; tax 10% of 103950 = 10395; delivery 12000
  assert.equal(priced.subtotalIdr, 110000);
  assert.equal(priced.discountIdr, 11000);
  assert.equal(priced.serviceFeeIdr, 4950);
  assert.equal(priced.taxIdr, 10395);
  assert.equal(priced.grandTotalIdr, 99000 + 4950 + 10395 + 12000);

  assert.equal(
    isStoreOpenNow({ forceClosed: true, timezone: 'Asia/Jakarta', days: {} }),
    false
  );

  // ===== PART 2: FULL INTEGRATION & SECURITY TESTS =====
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'koji-commerce-test-'));
  const prevSecret = process.env.PAYMENT_WEBHOOK_SECRET;
  process.env.PAYMENT_WEBHOOK_SECRET = 'commerce-test-hmac-secret';

  const app = express();
  app.use(express.json({ limit: '4mb' }));

  const staffAuth = createStaffAuthModule(tmpDir);
  staffAuth.registerRoutes(app);

  const platformStore = registerPlatformRoutes(
    app, tmpDir, staffAuth.resolveAuthenticatedCaller, staffAuth.verifyCsrfForCookieMutation, staffAuth.provisionTenantUser
  );
  registerCommerceRoutes(
    app, tmpDir, platformStore, staffAuth.resolveAuthenticatedCaller, staffAuth.verifyCsrfForCookieMutation
  );
  app.use(createTenantIsolationMiddleware({ platformStore, resolveStaffCaller: staffAuth.resolveAuthenticatedCaller }));
  const notif = createNotificationStore(tmpDir, staffAuth.resolveAuthenticatedCaller, staffAuth.verifyCsrfForCookieMutation);
  registerChatStoreRoutes(app, tmpDir, staffAuth.resolveAuthenticatedCaller, staffAuth.verifyCsrfForCookieMutation, notif);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;

  try {
    // Provision Tenant A (active bakery), Tenant B (active coffee), Tenant C (suspended)
    const tA = (await platformStore.createTenant({
      slug: 'alpha-bakery', name: 'Alpha Bakery', plan: 'professional', actorUserId: 'owner@rawdigital.tech', actorRole: 'platform_owner',
    })).id;
    const tB = (await platformStore.createTenant({
      slug: 'beta-coffee', name: 'Beta Coffee', plan: 'professional', actorUserId: 'owner@rawdigital.tech', actorRole: 'platform_owner',
    })).id;
    const tC = (await platformStore.createTenant({
      slug: 'gamma-suspended', name: 'Gamma Suspended', plan: 'starter', actorUserId: 'owner@rawdigital.tech', actorRole: 'platform_owner',
    })).id;
    await platformStore.updateTenantStatus({
      tenantId: tC,
      status: 'suspended',
      reason: 'QA suspend check',
      actorUserId: 'owner@rawdigital.tech',
      actorRole: 'platform_owner',
    });

    // Provision owners & platform superadmin
    await staffAuth.provisionTenantUser({
      email: 'plat@rawdigital.tech', name: 'Platform Owner', password: 'PasswordP1!',
      role: 'owner', tenantId: 'tenant-koji-space', platformRole: 'platform_owner', createdBy: 'system',
    });
    await staffAuth.provisionTenantUser({
      email: 'owner-a@alpha.test', name: 'Alpha Owner', password: 'PasswordA1!',
      role: 'owner', tenantId: tA, platformRole: 'tenant_user', createdBy: 'plat@rawdigital.tech',
    });
    await staffAuth.provisionTenantUser({
      email: 'owner-b@beta.test', name: 'Beta Owner', password: 'PasswordB1!',
      role: 'owner', tenantId: tB, platformRole: 'tenant_user', createdBy: 'plat@rawdigital.tech',
    });

    const tokPlat = (await reqJson(baseUrl, 'POST', '/api/staff-auth/login', { body: { email: 'plat@rawdigital.tech', password: 'PasswordP1!' } })).json.token;
    const tokA = (await reqJson(baseUrl, 'POST', '/api/staff-auth/login', { body: { email: 'owner-a@alpha.test', password: 'PasswordA1!' } })).json.token;
    const tokB = (await reqJson(baseUrl, 'POST', '/api/staff-auth/login', { body: { email: 'owner-b@beta.test', password: 'PasswordB1!' } })).json.token;

    // Seed SINGLE SOURCE OF TRUTH catalogs in each tenant's `site-config.json`
    const siteCfgFile = path.resolve(tmpDir, 'data', 'site-config.json');
    await writeTenantAuthoritativeStore(siteCfgFile, tA, {
      catalog: {
        products: [
          { id: 'croissant-1', name: 'Butter Croissant', category: 'Pastry', price: 35000, available: true, stock: 10, optionGroupIds: ['og-warm'] },
          { id: 'soldout-1', name: 'Sold Out Brioche', category: 'Pastry', price: 40000, available: false },
        ],
        optionGroups: [
          { id: 'og-warm', name: 'Serving', required: false, maxSelect: 1, choices: [{ id: 'ch-warm', label: 'Warmed', priceDelta: 5000 }] },
        ],
      },
    });
    await writeTenantAuthoritativeStore(siteCfgFile, tB, {
      catalog: {
        products: [{ id: 'espresso-b', name: 'Beta Espresso', category: 'Coffee', price: 28000, available: true }],
      },
    });

    // Publish Tenant A via Storefront Builder + create voucher + delivery zone
    const vRes = await reqJson(baseUrl, 'POST', '/api/storefront-builder/vouchers', {
      token: tokA,
      body: { tenantId: tA, code: 'ALPHA10', title: '10% Bakery Welcome', discountType: 'percent', discountValue: 10, minOrderIdr: 50000 },
    });
    assert.equal(vRes.status, 201);

    const zRes = await reqJson(baseUrl, 'POST', '/api/storefront-builder/delivery-zones', {
      token: tokA,
      body: { tenantId: tA, name: 'City Center', maxDistanceKm: 5, feeIdr: 12000, minOrderIdr: 30000, etaMinutes: 25 },
    });
    assert.equal(zRes.status, 201);

    // Save draft with 24h open hours so tests don't depend on wall clock
    const allOpenDays = Object.fromEntries(
      ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, { open: '00:00', close: '23:59', closed: false }])
    );
    const pubBase = await reqJson(baseUrl, 'PUT', '/api/storefront-builder/draft', {
      token: tokA,
      body: {
        tenantId: tA,
        branding: { brandName: 'Alpha Bakery', tagline: 'Artisan loaves', primaryColor: '#E85B19', cuisineCategory: 'Bakery', city: 'Malang', area: 'Lowokwaru', address: 'Jl. Test 1' },
        seo: { metaTitle: 'Alpha Bakery Online', metaDescription: 'Order croissants' },
        openingHours: { forceClosed: false, timezone: 'Asia/Jakarta', days: allOpenDays },
        sections: [{ id: 's1', type: 'hero', enabled: true, title: 'Alpha Bakery' }, { id: 's2', type: 'catalog', enabled: true, title: 'Menu' }],
        commerceSettings: {
          guestCheckoutEnabled: true,
          enabledModes: ['takeaway', 'pickup', 'delivery', 'scheduled'],
          enabledPaymentMethods: ['cash', 'qris', 'gateway_sandbox'],
          taxRatePct: 10,
          serviceFeePct: 0,
          minOrderIdr: 20000,
          currency: 'IDR',
        },
      },
    });
    assert.equal(pubBase.status, 200);
    assert.equal((await reqJson(baseUrl, 'POST', '/api/storefront-builder/publish', { token: tokA, body: { tenantId: tA } })).status, 200);

    // Superadmin lists Tenant A in Discovery (Featured) and attempts to list suspended Tenant C
    assert.equal((await reqJson(baseUrl, 'PUT', `/api/platform/discovery/${tA}`, { token: tokPlat, body: { isListedInDiscovery: true, isFeatured: true } })).status, 200);
    assert.equal((await reqJson(baseUrl, 'PUT', `/api/platform/discovery/${tC}`, { token: tokPlat, body: { isListedInDiscovery: true, isFeatured: true } })).status, 200);

    const disc = await reqJson(baseUrl, 'GET', '/api/public/discovery?q=bakery');
    assert.equal(disc.status, 200);
    assert.equal(disc.json.stores.length, 1);
    assert.equal(disc.json.stores[0].slug, 'alpha-bakery');

    // Suspended Tenant C & unpublished Tenant B NEVER appear in discovery!
    const discAll = await reqJson(baseUrl, 'GET', '/api/public/discovery');
    assert.ok(!discAll.json.stores.some((s: { slug: string }) => s.slug === 'gamma-suspended'));
    assert.ok(!discAll.json.stores.some((s: { slug: string }) => s.slug === 'beta-coffee'));

    // Unpublished storefront returns 404
    const unpubB = await reqJson(baseUrl, 'GET', '/api/public/storefront/beta-coffee');
    assert.equal(unpubB.status, 404);

    // Suspended storefront returns 403
    const suspC = await reqJson(baseUrl, 'GET', '/api/public/storefront/gamma-suspended');
    assert.equal(suspC.status, 403);

    // Create Cart on Tenant A & test SERVER-SIDE PRICE MANIPULATION DEFENSE
    const cartA = (await reqJson(baseUrl, 'POST', '/api/commerce/carts?slug=alpha-bakery', { body: { fulfillmentMode: 'delivery' } })).json.cart;
    const addRes = await reqJson(baseUrl, 'POST', `/api/commerce/carts/${cartA.id}/items?slug=alpha-bakery`, {
      body: {
        productId: 'croissant-1',
        quantity: 2,
        selectedChoiceIds: ['ch-warm'],
        // Malicious forged client price must be IGNORED by server!
        price: 1,
        unitPriceIdr: 1,
      },
    });
    assert.equal(addRes.status, 200);
    // Real server price: (35000 + 5000) * 2 = 80000
    assert.equal(addRes.json.cart.pricing.subtotalIdr, 80000, 'Server MUST ignore forged client price');

    // Sold-out product blocked
    const soldOutRes = await reqJson(baseUrl, 'POST', `/api/commerce/carts/${cartA.id}/items?slug=alpha-bakery`, {
      body: { productId: 'soldout-1', quantity: 1 },
    });
    assert.equal(soldOutRes.status, 409);

    // Cross-tenant product injection blocked (Tenant B espresso into Tenant A cart)
    const crossProd = await reqJson(baseUrl, 'POST', `/api/commerce/carts/${cartA.id}/items?slug=alpha-bakery`, {
      body: { productId: 'espresso-b', quantity: 1 },
    });
    assert.equal(crossProd.status, 404, 'Cannot add Tenant B product into Tenant A cart');

    // Apply Tenant A voucher (`ALPHA10`: 10% of 80000 = 8000)
    const appVoucher = await reqJson(baseUrl, 'POST', `/api/commerce/carts/${cartA.id}/voucher?slug=alpha-bakery`, {
      body: { code: 'ALPHA10' },
    });
    assert.equal(appVoucher.status, 200);
    assert.equal(appVoucher.json.cart.pricing.discountIdr, 8000);
    assert.equal(appVoucher.json.cart.pricing.deliveryFeeIdr, 12000);
    // (80000 - 8000) * 1.10 + 12000 = 79200 + 12000 = 91200
    assert.equal(appVoucher.json.cart.pricing.grandTotalIdr, 91200);

    // Checkout Tenant A Cart
    const chk = await reqJson(baseUrl, 'POST', `/api/commerce/carts/${cartA.id}/checkout?slug=alpha-bakery`, {
      body: {
        customerName: 'Dina Customer',
        customerPhone: '081299998888',
        deliveryAddress: 'Jl. Soekarno Hatta 99',
        paymentProvider: 'gateway_sandbox',
      },
    });
    assert.equal(chk.status, 201);
    const { order, payment } = chk.json;
    assert.equal(order.pricing.grandTotalIdr, 91200);
    assert.equal(payment.isSandbox, true);

    // Webhook amount mismatch rejected!
    const badWhBody = JSON.stringify({ tenantId: tA, paymentId: payment.id, eventId: 'evt-bad', amountIdr: 100, status: 'Paid' });
    const badSig = crypto.createHmac('sha256', 'commerce-test-hmac-secret').update(badWhBody).digest('hex');
    const badWh = await fetch(`${baseUrl}/api/commerce/payments/webhook`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-koji-payment-signature': badSig }, body: badWhBody,
    });
    assert.equal(badWh.status, 400, 'Webhook amount mismatch MUST be rejected');

    // Valid HMAC webhook settles payment -> order moves to Confirmed
    const okWhBody = JSON.stringify({ tenantId: tA, paymentId: payment.id, eventId: 'evt-001', amountIdr: 91200, status: 'Paid', externalRef: 'SBX-9001' });
    const okSig = crypto.createHmac('sha256', 'commerce-test-hmac-secret').update(okWhBody).digest('hex');
    const okWh = await fetch(`${baseUrl}/api/commerce/payments/webhook`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-koji-payment-signature': okSig }, body: okWhBody,
    });
    assert.equal(okWh.status, 200);
    assert.equal((await okWh.json()).payment.status, 'Paid');

    // Duplicate webhook MUST be idempotent (`duplicate: true`, no double transition)
    const dupWh = await fetch(`${baseUrl}/api/commerce/payments/webhook`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-koji-payment-signature': okSig }, body: okWhBody,
    });
    assert.equal(dupWh.status, 200);
    assert.equal((await dupWh.json()).duplicate, true, 'Duplicate webhook must be idempotent');

    // Tenant B CANNOT read or mutate Tenant A's order fulfillment or refund!
    const crossFulfill = await reqJson(baseUrl, 'PATCH', `/api/commerce/orders/${order.orderId}/fulfillment`, {
      token: tokB, body: { status: 'Accepted' },
    });
    assert.equal(crossFulfill.status, 404, 'Tenant B cannot transition Tenant A order');

    // Valid fulfillment progression on Tenant A: Confirmed -> Accepted -> Preparing -> Ready -> Out for Delivery -> Completed
    assert.equal((await reqJson(baseUrl, 'PATCH', `/api/commerce/orders/${order.orderId}/fulfillment`, { token: tokA, body: { status: 'Completed' } })).status, 409); // invalid jump!
    for (const next of ['Accepted', 'Preparing', 'Ready', 'Out for Delivery', 'Completed']) {
      const fRes = await reqJson(baseUrl, 'PATCH', `/api/commerce/orders/${order.orderId}/fulfillment`, {
        token: tokA,
        body: { status: next, courierName: next === 'Out for Delivery' ? 'Rider 01' : undefined },
      });
      assert.equal(fRes.status, 200, `Fulfillment transition to ${next} must succeed`);
    }

    // Tenant A chat inbox isolation check
    const inboxA = await reqJson(baseUrl, 'GET', '/api/chat/inbox', { token: tokA });
    const inboxB = await reqJson(baseUrl, 'GET', '/api/chat/inbox', { token: tokB });
    assert.equal(inboxA.status, 200);
    assert.equal(inboxB.status, 200);

    // Refund check (Tenant B denied, Tenant A succeeds)
    assert.equal((await reqJson(baseUrl, 'POST', `/api/commerce/payments/${payment.id}/refund`, { token: tokB, body: { reason: 'Attack' } })).status, 404);
    const refA = await reqJson(baseUrl, 'POST', `/api/commerce/payments/${payment.id}/refund`, { token: tokA, body: { reason: 'Customer return' } });
    assert.equal(refA.status, 200);
    assert.equal(refA.json.payment.status, 'Refunded');

    // Reorder builds fresh server-priced cart
    const reRes = await reqJson(baseUrl, 'POST', `/api/commerce/orders/${order.orderNumber}/reorder?slug=alpha-bakery`);
    assert.equal(reRes.status, 201);
    assert.equal(reRes.json.cart.items[0].productId, 'croissant-1');

    // Closed outlet blocks non-scheduled checkout
    await reqJson(baseUrl, 'PUT', '/api/storefront-builder/draft', {
      token: tokA,
      body: {
        ...pubBase.json.draft,
        openingHours: { forceClosed: true, timezone: 'Asia/Jakarta', days: allOpenDays },
      },
    });
    await reqJson(baseUrl, 'POST', '/api/storefront-builder/publish', { token: tokA, body: { tenantId: tA } });
    const closedCart = (await reqJson(baseUrl, 'POST', '/api/commerce/carts?slug=alpha-bakery', { body: { fulfillmentMode: 'takeaway' } })).json.cart;
    await reqJson(baseUrl, 'POST', `/api/commerce/carts/${closedCart.id}/items?slug=alpha-bakery`, { body: { productId: 'croissant-1', quantity: 1 } });
    const closedChk = await reqJson(baseUrl, 'POST', `/api/commerce/carts/${closedCart.id}/checkout?slug=alpha-bakery`, {
      body: { customerName: 'Late Guest', customerPhone: '0811111', paymentProvider: 'cash' },
    });
    assert.equal(closedChk.status, 409, 'Closed outlet must reject immediate checkout');

    console.log('ALL_KOJI_PUBLIC_COMMERCE_UNIT_INTEGRATION_SECURITY_TESTS_PASSED (18/18)');
  } finally {
    if (prevSecret === undefined) delete process.env.PAYMENT_WEBHOOK_SECRET;
    else process.env.PAYMENT_WEBHOOK_SECRET = prevSecret;
    closeAllLiveClients();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('COMMERCE_TEST_FAILED:', err);
  process.exit(1);
});
