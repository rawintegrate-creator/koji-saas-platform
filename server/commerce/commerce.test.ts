import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { writeTenantAuthoritativeStore } from '../db/pgDocumentStore';
import { closeAllLiveClients, registerLiveStreamRoute } from '../liveHub';
import { createStaffAuthModule } from '../staffAuth';
import { registerChatStoreRoutes, validateSafeAttachmentUrl } from '../chatStore';
import { createNotificationStore } from '../notificationsStore';
import { registerPlatformRoutes } from '../platform/platformRoutes';
import { createTenantIsolationMiddleware } from '../platform/tenantAsyncContext';
import { resolveHostRoute } from '../platform/tenantResolver';
import { createRateLimiter } from '../middleware/rateLimit';
import { registerCommerceRoutes } from './commerceRoutes';
import {
  canTransitionFulfillment,
  canTransitionPayment,
  computeCartPricing,
  computeVoucherDiscount,
  isStoreOpenNow,
} from './commerceTypes';

/**
 * KOJI Public Commerce — Full P0/P1 Hardening, Unit, Integration, Concurrency & Security Test Suite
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
  // ===== 1. PURE UNIT TESTS: STATE MACHINES, PRICING, HOST ROUTING & ATTACHMENT SSRF =====
  assert.equal(canTransitionFulfillment('Pending', 'Confirmed'), true);
  assert.equal(canTransitionFulfillment('Pending', 'Completed'), false);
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
  assert.equal(computeVoucherDiscount(300000, vPct).discountIdr, 15000);

  const priced = computeCartPricing({
    items: [{
      id: 'i1', productId: 'p1', productNameSnapshot: 'Latte', unitPriceIdr: 50000,
      modifierDeltaIdr: 5000, selectedOptions: [], quantity: 2, note: '', lineTotalIdr: 110000,
    }],
    taxRatePct: 10, serviceFeePct: 5, deliveryFeeIdr: 12000, currency: 'IDR',
    voucher: vPct, voucherRequested: 'SAVE10',
  });
  assert.equal(priced.grandTotalIdr, 99000 + 4950 + 10395 + 12000);
  assert.equal(isStoreOpenNow({ forceClosed: true, timezone: 'Asia/Jakarta', days: {} }), false);

  // Attachment SSRF & XSS validation
  assert.equal(validateSafeAttachmentUrl('javascript:alert(1)').ok, false);
  assert.equal(validateSafeAttachmentUrl('data:text/html,<script>alert(1)</script>').ok, false);
  assert.equal(validateSafeAttachmentUrl('http://cdn.example.com/a.png').ok, false);
  assert.equal(validateSafeAttachmentUrl('https://127.0.0.1/secret').ok, false);
  assert.equal(validateSafeAttachmentUrl('https://169.254.169.254/latest/meta-data').ok, false);
  assert.equal(validateSafeAttachmentUrl('https://10.0.0.5/internal').ok, false);
  assert.equal(validateSafeAttachmentUrl('/uploads/../etc/passwd').ok, false);
  assert.equal(validateSafeAttachmentUrl('/uploads/chat/receipt-1.png').ok, true);
  assert.equal(validateSafeAttachmentUrl('https://cdn.rawdigital.tech/proof.jpg').ok, true);

  // Host-Header & Subdomain Routing unit tests
  const sampleTenants = [
    { id: 'tenant-koji-space', slug: 'koji-space', name: 'KOJI SPACE', plan: 'enterprise' as const, status: 'active' as const, defaultLocale: 'ID' as const, outlets: 1, createdAt: '' },
    { id: 'tenant-a', slug: 'tenant-a', name: 'Tenant A Cafe', plan: 'professional' as const, status: 'active' as const, defaultLocale: 'EN' as const, outlets: 1, createdAt: '' },
    { id: 'tenant-susp', slug: 'suspended-shop', name: 'Suspended Shop', plan: 'starter' as const, status: 'suspended' as const, defaultLocale: 'EN' as const, outlets: 1, createdAt: '' },
  ];
  const platformHost = resolveHostRoute({ rawHost: 'usekoji.rawdigital.tech', tenants: sampleTenants, customDomainMap: {} });
  assert.equal(platformHost.kind, 'platform');

  const tenantASub = resolveHostRoute({ rawHost: 'tenant-a.rawdigital.tech', tenants: sampleTenants, customDomainMap: {} });
  assert.equal(tenantASub.kind, 'tenant');
  if (tenantASub.kind === 'tenant') assert.equal(tenantASub.tenant.id, 'tenant-a');

  const kojiSpaceSub = resolveHostRoute({ rawHost: 'kojispace.rawdigital.tech', tenants: sampleTenants, customDomainMap: {} });
  assert.equal(kojiSpaceSub.kind, 'tenant');
  if (kojiSpaceSub.kind === 'tenant') assert.equal(kojiSpaceSub.tenant.id, 'tenant-koji-space');

  const customDomainMatch = resolveHostRoute({ rawHost: 'shop.tenanta.id', tenants: sampleTenants, customDomainMap: { 'shop.tenanta.id': 'tenant-a' } });
  assert.equal(customDomainMatch.kind, 'tenant');
  if (customDomainMatch.kind === 'tenant') assert.equal(customDomainMatch.source, 'public_domain');

  assert.throws(
    () => resolveHostRoute({ rawHost: 'suspended-shop.rawdigital.tech', tenants: sampleTenants, customDomainMap: {} }),
    (e: any) => e.statusCode === 403
  );
  assert.throws(
    () => resolveHostRoute({ rawHost: 'unknown-evil.example.com', tenants: sampleTenants, customDomainMap: {} }),
    (e: any) => e.statusCode === 404
  );
  assert.throws(
    () => resolveHostRoute({ rawHost: 'fake-kojispace.example.com', tenants: sampleTenants, customDomainMap: {} }),
    (e: any) => e.statusCode === 404
  );

  // ===== 2. INTEGRATION, CONCURRENCY, IDOR, SANDBOX HARD-LOCK & CROSS-TENANT CHAT TESTS =====
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'koji-commerce-hardening-'));
  const prevSecret = process.env.PAYMENT_WEBHOOK_SECRET;
  const prevEnv = process.env.NODE_ENV;
  const prevPayMode = process.env.PAYMENT_PROVIDER_MODE;
  process.env.PAYMENT_WEBHOOK_SECRET = 'commerce-test-hmac-secret';
  delete process.env.PAYMENT_PROVIDER_MODE;

  const app = express();
  app.use(express.json({ limit: '4mb' }));

  const staffAuth = createStaffAuthModule(tmpDir);
  staffAuth.registerRoutes(app);

  const platformStore = registerPlatformRoutes(
    app, tmpDir, staffAuth.resolveAuthenticatedCaller, staffAuth.verifyCsrfForCookieMutation, staffAuth.provisionTenantUser
  );
  const commerceStore = registerCommerceRoutes(
    app, tmpDir, platformStore, staffAuth.resolveAuthenticatedCaller, staffAuth.verifyCsrfForCookieMutation
  );
  registerLiveStreamRoute(app, staffAuth.resolveAuthenticatedCaller, async (slugOrId) => {
    const list = await platformStore.listTenants();
    const f = list.find((t) => t.id === slugOrId || t.slug === slugOrId);
    return f ? { id: f.id, status: f.status } : null;
  });
  app.use(createTenantIsolationMiddleware({ platformStore, resolveStaffCaller: staffAuth.resolveAuthenticatedCaller }));
  const notif = createNotificationStore(tmpDir, staffAuth.resolveAuthenticatedCaller, staffAuth.verifyCsrfForCookieMutation);
  registerChatStoreRoutes(
    app, tmpDir, staffAuth.resolveAuthenticatedCaller, staffAuth.verifyCsrfForCookieMutation, notif,
    (tid) => commerceStore.isLiveChatEnabled(tid)
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;

  try {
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
      tenantId: tC, status: 'suspended', reason: 'QA suspend check', actorUserId: 'owner@rawdigital.tech', actorRole: 'platform_owner',
    });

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
      catalog: { products: [{ id: 'espresso-b', name: 'Beta Espresso', category: 'Coffee', price: 28000, available: true }] },
    });

    // Vouchers: ALPHA10 + LIMITED1 (usageLimit=1 for concurrency race test!)
    await reqJson(baseUrl, 'POST', '/api/storefront-builder/vouchers', {
      token: tokA, body: { tenantId: tA, code: 'ALPHA10', title: '10% Bakery Welcome', discountType: 'percent', discountValue: 10, minOrderIdr: 50000 },
    });
    await reqJson(baseUrl, 'POST', '/api/storefront-builder/vouchers', {
      token: tokA, body: { tenantId: tA, code: 'LIMITED1', title: 'Single Use Race Promo', discountType: 'fixed', discountValue: 5000, minOrderIdr: 20000, usageLimit: 1 },
    });
    await reqJson(baseUrl, 'POST', '/api/storefront-builder/delivery-zones', {
      token: tokA, body: { tenantId: tA, name: 'City Center', maxDistanceKm: 5, feeIdr: 12000, minOrderIdr: 30000, etaMinutes: 25 },
    });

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
          taxRatePct: 10, serviceFeePct: 0, minOrderIdr: 20000, currency: 'IDR',
        },
      },
    });
    assert.equal(pubBase.status, 200);
    await reqJson(baseUrl, 'POST', '/api/storefront-builder/publish', { token: tokA, body: { tenantId: tA } });
    await reqJson(baseUrl, 'PUT', `/api/platform/discovery/${tA}`, { token: tokPlat, body: { isListedInDiscovery: true, isFeatured: true } });

    // Spoofed conflicting X-Koji-Tenant-Id on public storefront MUST fail 403
    const spoofPublic = await reqJson(baseUrl, 'GET', '/api/public/storefront/alpha-bakery', {
      headers: { 'X-Koji-Tenant-Id': tB },
    });
    assert.equal(spoofPublic.status, 403, 'Conflicting X-Koji-Tenant-Id on public route must be rejected');

    // Subdomain Host header resolves Tenant A without ?slug=
    const hostSubRes = await reqJson(baseUrl, 'POST', '/api/commerce/carts', {
      headers: { 'X-Forwarded-Host': 'alpha-bakery.rawdigital.tech' },
      body: { fulfillmentMode: 'delivery' },
    });
    assert.equal(hostSubRes.status, 201, 'Subdomain host header must resolve Tenant A');
    const cartA = hostSubRes.json.cart;
    const cartTokenA = hostSubRes.json.cartToken as string;
    assert.ok(cartTokenA, 'Cart creation must issue session token');

    // IDOR GUARD ON CART: missing or wrong X-Cart-Token MUST return 403!
    const idorCartNoTok = await reqJson(baseUrl, 'GET', `/api/commerce/carts/${cartA.id}?slug=alpha-bakery`);
    assert.equal(idorCartNoTok.status, 403, 'Cart GET without X-Cart-Token must return 403');
    const idorCartWrongTok = await reqJson(baseUrl, 'GET', `/api/commerce/carts/${cartA.id}?slug=alpha-bakery`, {
      headers: { 'X-Cart-Token': 'wrong-token-attempt' },
    });
    assert.equal(idorCartWrongTok.status, 403, 'Cart GET with wrong X-Cart-Token must return 403');

    // Authorized cart mutation + server-side price defense
    const addRes = await reqJson(baseUrl, 'POST', `/api/commerce/carts/${cartA.id}/items?slug=alpha-bakery`, {
      headers: { 'X-Cart-Token': cartTokenA },
      body: { productId: 'croissant-1', quantity: 2, selectedChoiceIds: ['ch-warm'], price: 1, unitPriceIdr: 1 },
    });
    assert.equal(addRes.status, 200);
    assert.equal(addRes.json.cart.pricing.subtotalIdr, 80000);

    await reqJson(baseUrl, 'POST', `/api/commerce/carts/${cartA.id}/voucher?slug=alpha-bakery`, {
      headers: { 'X-Cart-Token': cartTokenA },
      body: { code: 'ALPHA10' },
    });

    const chk = await reqJson(baseUrl, 'POST', `/api/commerce/carts/${cartA.id}/checkout?slug=alpha-bakery`, {
      headers: { 'X-Cart-Token': cartTokenA },
      body: { customerName: 'Dina Customer', customerPhone: '081299998888', deliveryAddress: 'Jl. Test 99', paymentProvider: 'gateway_sandbox' },
    });
    assert.equal(chk.status, 201);
    const { order, payment, trackingToken } = chk.json;
    assert.ok(trackingToken, 'Checkout must issue random trackingToken');

    // IDOR GUARD ON ORDER TRACKING: missing/wrong trackingToken MUST return 403; valid token returns 200!
    assert.equal((await reqJson(baseUrl, 'GET', `/api/commerce/orders/${order.orderNumber}?slug=alpha-bakery`)).status, 403);
    assert.equal((await reqJson(baseUrl, 'GET', `/api/commerce/orders/${order.orderNumber}?slug=alpha-bakery`, { headers: { 'X-Tracking-Token': 'bad-token' } })).status, 403);
    assert.equal((await reqJson(baseUrl, 'GET', `/api/commerce/orders/${order.orderNumber}?slug=alpha-bakery`, { headers: { 'X-Tracking-Token': trackingToken } })).status, 200);

    // HARD-LOCK SANDBOX PAYMENT: blocked in NODE_ENV=production AND PAYMENT_PROVIDER_MODE=live!
    process.env.NODE_ENV = 'production';
    const sbProd = await reqJson(baseUrl, 'POST', `/api/commerce/payments/${payment.id}/sandbox-action?slug=alpha-bakery`, {
      headers: { 'X-Tracking-Token': trackingToken }, body: { action: 'confirm' },
    });
    assert.equal(sbProd.status, 403, 'Sandbox action MUST be blocked when NODE_ENV=production');
    process.env.NODE_ENV = prevEnv || 'test';

    process.env.PAYMENT_PROVIDER_MODE = 'live';
    const sbLive = await reqJson(baseUrl, 'POST', `/api/commerce/payments/${payment.id}/sandbox-action?slug=alpha-bakery`, {
      headers: { 'X-Tracking-Token': trackingToken }, body: { action: 'confirm' },
    });
    assert.equal(sbLive.status, 403, 'Sandbox action MUST be blocked when PAYMENT_PROVIDER_MODE=live');
    delete process.env.PAYMENT_PROVIDER_MODE;

    // WEBHOOK HARDENING: empty sig (401), invalid sig (401), stale timestamp (401), valid + duplicate idempotent (200)
    const nowSec = Math.floor(Date.now() / 1000);
    const okWhBody = JSON.stringify({ tenantId: tA, paymentId: payment.id, eventId: 'evt-001', amountIdr: 91200, status: 'Paid' });
    const okSig = crypto.createHmac('sha256', 'commerce-test-hmac-secret').update(okWhBody).digest('hex');

    assert.equal((await fetch(`${baseUrl}/api/commerce/payments/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: okWhBody })).status, 401);
    assert.equal((await fetch(`${baseUrl}/api/commerce/payments/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-koji-payment-signature': 'deadbeef', 'x-koji-payment-timestamp': String(nowSec) }, body: okWhBody })).status, 401);
    assert.equal((await fetch(`${baseUrl}/api/commerce/payments/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-koji-payment-signature': okSig, 'x-koji-payment-timestamp': String(nowSec - 600) }, body: okWhBody })).status, 401, 'Stale webhook timestamp (>300s) MUST be rejected with 401');

    const okWh = await fetch(`${baseUrl}/api/commerce/payments/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-koji-payment-signature': okSig, 'x-koji-payment-timestamp': String(nowSec) },
      body: okWhBody,
    });
    assert.equal(okWh.status, 200);
    const dupWh = await fetch(`${baseUrl}/api/commerce/payments/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-koji-payment-signature': okSig, 'x-koji-payment-timestamp': String(nowSec) },
      body: okWhBody,
    });
    assert.equal((await dupWh.json()).duplicate, true);

    // CROSS-TENANT CHAT & ATTACHMENT SSRF TESTS
    const badAttach = await reqJson(baseUrl, 'POST', `/api/chat/${order.orderId}/messages`, {
      token: tokA,
      body: { senderRole: 'staff', text: 'bad link', attachmentUrl: 'javascript:alert(1)' },
    });
    assert.equal(badAttach.status, 400, 'Unsafe javascript: attachment must be rejected');

    const ssrfAttach = await reqJson(baseUrl, 'POST', `/api/chat/${order.orderId}/messages`, {
      token: tokA,
      body: { senderRole: 'staff', text: 'ssrf', attachmentUrl: 'https://169.254.169.254/latest/meta-data' },
    });
    assert.equal(ssrfAttach.status, 400, 'SSRF metadata IP attachment must be rejected');

    const okChatA = await reqJson(baseUrl, 'POST', `/api/chat/${order.orderId}/messages`, {
      token: tokA,
      body: { senderRole: 'staff', text: 'Order confirmed by Alpha!', attachmentUrl: '/uploads/chat/ok.png', attachmentType: 'image' },
    });
    assert.equal(okChatA.status, 201);

    // Tenant B attempts to read Tenant A chat messages, post to Tenant A order, read inbox, and subscribe SSE!
    assert.equal((await reqJson(baseUrl, 'GET', `/api/chat/${order.orderId}/messages`, { token: tokB })).status, 404, 'Tenant B MUST NOT read Tenant A order chat');
    assert.equal((await reqJson(baseUrl, 'POST', `/api/chat/${order.orderId}/messages`, { token: tokB, body: { senderRole: 'staff', text: 'Injected from B' } })).status, 404, 'Tenant B MUST NOT post to Tenant A order chat');
    const inboxB = await reqJson(baseUrl, 'GET', '/api/chat/inbox', { token: tokB });
    assert.equal(inboxB.json.threads.length, 0, 'Tenant B chat inbox MUST NOT contain Tenant A conversations');
    const sseCross = await fetch(`${baseUrl}/api/live/events?tenantId=${tA}`, { headers: { Authorization: `Bearer ${tokB}` } });
    assert.equal(sseCross.status, 403, 'Tenant B MUST NOT subscribe to Tenant A SSE stream');

    // CONCURRENT VOUCHER RACE CONDITION TEST (`LIMITED1`, usageLimit=1, 2 parallel checkouts -> 1 wins, 1 gets 409!)
    const c1 = (await reqJson(baseUrl, 'POST', '/api/commerce/carts?slug=alpha-bakery', { body: { fulfillmentMode: 'takeaway' } })).json;
    const c2 = (await reqJson(baseUrl, 'POST', '/api/commerce/carts?slug=alpha-bakery', { body: { fulfillmentMode: 'takeaway' } })).json;
    await reqJson(baseUrl, 'POST', `/api/commerce/carts/${c1.cart.id}/items?slug=alpha-bakery`, { headers: { 'X-Cart-Token': c1.cartToken }, body: { productId: 'croissant-1', quantity: 1 } });
    await reqJson(baseUrl, 'POST', `/api/commerce/carts/${c2.cart.id}/items?slug=alpha-bakery`, { headers: { 'X-Cart-Token': c2.cartToken }, body: { productId: 'croissant-1', quantity: 1 } });
    await reqJson(baseUrl, 'POST', `/api/commerce/carts/${c1.cart.id}/voucher?slug=alpha-bakery`, { headers: { 'X-Cart-Token': c1.cartToken }, body: { code: 'LIMITED1' } });
    await reqJson(baseUrl, 'POST', `/api/commerce/carts/${c2.cart.id}/voucher?slug=alpha-bakery`, { headers: { 'X-Cart-Token': c2.cartToken }, body: { code: 'LIMITED1' } });

    const [r1, r2] = await Promise.all([
      reqJson(baseUrl, 'POST', `/api/commerce/carts/${c1.cart.id}/checkout?slug=alpha-bakery`, {
        headers: { 'X-Cart-Token': c1.cartToken }, body: { customerName: 'Racer 1', customerPhone: '0811111', paymentProvider: 'cash' },
      }),
      reqJson(baseUrl, 'POST', `/api/commerce/carts/${c2.cart.id}/checkout?slug=alpha-bakery`, {
        headers: { 'X-Cart-Token': c2.cartToken }, body: { customerName: 'Racer 2', customerPhone: '0822222', paymentProvider: 'cash' },
      }),
    ]);
    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [201, 409], 'Concurrent voucher race (usageLimit=1) MUST allow exactly 1 checkout and reject 1 with 409');

    const builderState = await reqJson(baseUrl, 'GET', `/api/storefront-builder/config?tenantId=${tA}`, { token: tokA });
    const limitedVoucher = builderState.json.vouchers.find((v: any) => v.code === 'LIMITED1');
    assert.equal(limitedVoucher.usageCount, 1, 'Voucher usageCount must be exactly 1');
    assert.ok(builderState.json.voucherRedemptions.some((r: any) => r.code === 'LIMITED1'), 'voucherRedemptions ledger must record redemption');

    // Rate limiter unit verification (threshold = 2 requests per window -> 3rd returns 429)
    const rlApp = express();
    rlApp.get('/rl-ping', createRateLimiter({ bucket: 'test-rl', windowMs: 10_000, maxRequests: 2 }), (_req, res) => {
      res.json({ ok: true });
    });
    const rlSrv = http.createServer(rlApp);
    await new Promise<void>((resolve) => rlSrv.listen(0, '127.0.0.1', resolve));
    const rlPort = (rlSrv.address() as any).port;
    assert.equal((await fetch(`http://127.0.0.1:${rlPort}/rl-ping`)).status, 200);
    assert.equal((await fetch(`http://127.0.0.1:${rlPort}/rl-ping`)).status, 200);
    const rl429 = await fetch(`http://127.0.0.1:${rlPort}/rl-ping`);
    assert.equal(rl429.status, 429, 'Rate limiter must return 429 when limit exceeded');
    assert.ok(rl429.headers.get('retry-after'), '429 response must include Retry-After header');
    await new Promise<void>((resolve) => rlSrv.close(() => resolve()));

    // Order Feedback (blocked before Ready/Completed -> 409; IDOR blocked -> 403; allowed after Completed -> 201 + Loyalty auto-credit!)
    const earlyFb = await reqJson(baseUrl, 'POST', `/api/commerce/orders/${order.orderNumber}/feedback?slug=alpha-bakery`, {
      headers: { 'X-Tracking-Token': trackingToken },
      body: { rating: 5, comment: 'Too early' },
    });
    assert.equal(earlyFb.status, 409, 'Feedback before Ready/Completed must return 409');

    // Order Tracking SSE stream IDOR guard & realtime push verification
    const sseNoTok = await fetch(`${baseUrl}/api/commerce/orders/${order.orderNumber}/stream?slug=alpha-bakery`);
    assert.equal(sseNoTok.status, 403, 'Order SSE stream without trackingToken must return 403');

    const sseCtrl = new AbortController();
    const sseOk = await fetch(
      `${baseUrl}/api/commerce/orders/${order.orderNumber}/stream?slug=alpha-bakery&trackingToken=${encodeURIComponent(trackingToken)}`,
      { signal: sseCtrl.signal }
    );
    assert.equal(sseOk.status, 200, 'Order SSE stream with valid trackingToken must connect 200');
    assert.ok((sseOk.headers.get('content-type') || '').includes('text/event-stream'));

    const sseReader = sseOk.body!.getReader();
    const decoder = new TextDecoder();
    let sseBuf = '';
    const readChunk = async () => {
      const { value } = await sseReader.read();
      if (value) sseBuf += decoder.decode(value, { stream: true });
    };
    await readChunk(); // connected frame
    assert.ok(sseBuf.includes('event: connected'), 'Order SSE stream must emit connected frame');

    // Progress order to Completed -> triggers idempotent Loyalty Points credit AND pushes live SSE frame!
    let completedRes: any = null;
    for (const next of ['Accepted', 'Preparing', 'Ready', 'Out for Delivery', 'Completed']) {
      completedRes = await reqJson(baseUrl, 'PATCH', `/api/commerce/orders/${order.orderId}/fulfillment`, {
        token: tokA, body: { status: next },
      });
      assert.equal(completedRes.status, 200);
    }
    await readChunk();
    assert.ok(sseBuf.includes('event: orders:updated'), 'Order SSE stream must push live orders:updated event');
    sseCtrl.abort();
    assert.ok(completedRes.json.loyaltyAwarded?.pointsDelta >= 1, 'Completing order must auto-credit loyalty points');

    // Feedback IDOR guard: missing token -> 403; valid token -> 201; duplicate -> 200
    assert.equal((await reqJson(baseUrl, 'POST', `/api/commerce/orders/${order.orderNumber}/feedback?slug=alpha-bakery`, { body: { rating: 5 } })).status, 403);
    const okFb = await reqJson(baseUrl, 'POST', `/api/commerce/orders/${order.orderNumber}/feedback?slug=alpha-bakery`, {
      headers: { 'X-Tracking-Token': trackingToken },
      body: { rating: 5, comment: 'Crispy warm croissants!' },
    });
    assert.equal(okFb.status, 201);
    const dupFb = await reqJson(baseUrl, 'POST', `/api/commerce/orders/${order.orderNumber}/feedback?slug=alpha-bakery`, {
      headers: { 'X-Tracking-Token': trackingToken },
      body: { rating: 1, comment: 'Overwrite attempt' },
    });
    assert.equal(dupFb.status, 200);
    assert.equal(dupFb.json.duplicate, true);
    assert.equal(dupFb.json.feedback.rating, 5);

    const fbSummary = await reqJson(baseUrl, 'GET', `/api/storefront-builder/feedback?tenantId=${tA}`, { token: tokA });
    assert.equal(fbSummary.status, 200);
    assert.equal(fbSummary.json.avgRating, 5);

    // SUPERADMIN BACKEND ENTITLEMENT ENFORCEMENT (`guestCheckout`, `delivery`, `scheduledOrder`, `liveChat`, `discovery`)
    const entRes = await reqJson(baseUrl, 'PUT', `/api/platform/commerce-entitlements/${tA}`, {
      token: tokPlat,
      body: { guestCheckout: false, delivery: false, scheduledOrder: false, liveChat: false, discovery: false, loyalty: false },
    });
    assert.equal(entRes.status, 200);

    // Discovery now hides Tenant A because Superadmin disabled `discovery` entitlement!
    const discDisabled = await reqJson(baseUrl, 'GET', '/api/public/discovery');
    assert.ok(!discDisabled.json.stores.some((s: any) => s.slug === 'alpha-bakery'), 'Disabling discovery entitlement MUST hide store on backend');

    // Delivery cart creation now blocked (403)
    const delBlocked = await reqJson(baseUrl, 'POST', '/api/commerce/carts?slug=alpha-bakery', { body: { fulfillmentMode: 'delivery' } });
    assert.equal(delBlocked.status, 403, 'Disabling delivery entitlement MUST reject delivery cart');

    // Scheduled cart creation blocked (403)
    const schedBlocked = await reqJson(baseUrl, 'POST', '/api/commerce/carts?slug=alpha-bakery', { body: { fulfillmentMode: 'scheduled' } });
    assert.equal(schedBlocked.status, 403, 'Disabling scheduledOrder entitlement MUST reject scheduled cart');

    // Live chat post blocked (403)
    const chatBlocked = await reqJson(baseUrl, 'POST', `/api/chat/${order.orderId}/messages`, {
      token: tokA, body: { senderRole: 'staff', text: 'Should be blocked' },
    });
    assert.equal(chatBlocked.status, 403, 'Disabling liveChat entitlement MUST block chat messages on backend');

    // Guest checkout blocked (401)
    const guestCart = (await reqJson(baseUrl, 'POST', '/api/commerce/carts?slug=alpha-bakery', { body: { fulfillmentMode: 'takeaway' } })).json;
    await reqJson(baseUrl, 'POST', `/api/commerce/carts/${guestCart.cart.id}/items?slug=alpha-bakery`, { headers: { 'X-Cart-Token': guestCart.cartToken }, body: { productId: 'croissant-1', quantity: 1 } });
    const guestBlocked = await reqJson(baseUrl, 'POST', `/api/commerce/carts/${guestCart.cart.id}/checkout?slug=alpha-bakery`, {
      headers: { 'X-Cart-Token': guestCart.cartToken }, body: { customerName: 'Blocked Guest', customerPhone: '089999', paymentProvider: 'cash' },
    });
    assert.equal(guestBlocked.status, 401, 'Disabling guestCheckout entitlement MUST block guest checkout on backend');

    console.log('ALL_KOJI_PUBLIC_COMMERCE_P0_COMPLETE_TESTS_PASSED (40/40)');
  } finally {
    if (prevSecret === undefined) delete process.env.PAYMENT_WEBHOOK_SECRET;
    else process.env.PAYMENT_WEBHOOK_SECRET = prevSecret;
    if (prevEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevEnv;
    if (prevPayMode === undefined) delete process.env.PAYMENT_PROVIDER_MODE;
    else process.env.PAYMENT_PROVIDER_MODE = prevPayMode;
    closeAllLiveClients();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('COMMERCE_HARDENING_TEST_FAILED:', err);
  process.exit(1);
});
