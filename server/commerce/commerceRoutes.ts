import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { z } from 'zod';
import { verifyPaymentWebhookSignature } from '../infra/providers';
import { attachOrderTrackingClient, broadcastLiveEvent } from '../liveHub';
import { resolveMemberTokenFromRequest } from '../memberStore';
import { recordAuditEvent } from '../platform/auditLog';
import type { EcosystemStore } from '../platform/ecosystemStore';
import type { PlatformStore } from '../platform/platformStore';
import { resolveAuthenticatedTenantContext, resolveHostRoute } from '../platform/tenantResolver';
import { isPlatformAdminCaller, type ResolvedStaffCaller } from '../staffAuth';
import { CommerceStore, defaultStorefrontSnapshot } from './commerceStore';
import {
  AddCartItemSchema,
  CheckoutCartSchema,
  DeliveryZoneCreateSchema,
  StorefrontDraftUpdateSchema,
  UpdateCartFulfillmentSchema,
  UpdateCartItemSchema,
  VoucherCreateSchema,
  isStoreOpenNow,
  type CartRecord,
  type CommerceFulfillmentStatus,
  type CommerceOrderTrackingRecord,
  type FulfillmentMode,
  type PaymentAttemptRecord,
  type TenantCommerceEntitlements,
} from './commerceTypes';

type ResolveCallerFn = (req: Request) => Promise<ResolvedStaffCaller | null>;
type VerifyCsrfFn = (req: Request) => boolean;

const WEBHOOK_REPLAY_WINDOW_SEC = 300; // ±5 minutes

function sendErr(res: Response, err: unknown) {
  if (err instanceof z.ZodError) {
    res.status(400).json({ error: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') });
    return;
  }
  const code = (err as { statusCode?: number }).statusCode || 500;
  res.status(code).json({ error: err instanceof Error ? err.message : 'Internal server error' });
}

function isPlatformOp(caller: ResolvedStaffCaller | null): boolean {
  if (!caller) return false;
  return isPlatformAdminCaller(caller);
}

function timingSafeEqualsStr(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function assertFulfillmentEntitlement(mode: FulfillmentMode, ent: TenantCommerceEntitlements): void {
  if (mode === 'delivery' && !ent.delivery) {
    throw Object.assign(new Error('Delivery fulfillment is disabled by platform entitlement.'), { statusCode: 403 });
  }
  if ((mode === 'pickup' || mode === 'takeaway') && !ent.pickup) {
    throw Object.assign(new Error('Pickup / takeaway fulfillment is disabled by platform entitlement.'), { statusCode: 403 });
  }
  if ((mode === 'scheduled' || mode === 'preorder') && !ent.scheduledOrder) {
    throw Object.assign(new Error('Scheduled / pre-order fulfillment is disabled by platform entitlement.'), { statusCode: 403 });
  }
}

export function registerCommerceRoutes(
  app: Express,
  rootDir: string,
  platformStore: PlatformStore,
  resolveStaffCaller: ResolveCallerFn,
  verifyCsrf: VerifyCsrfFn,
  ecosystemStore?: EcosystemStore | null
): CommerceStore {
  const store = new CommerceStore(rootDir);

  /**
   * Resolves public storefront tenant strictly from:
   *  1. URL path `:slug`, query `slug`, or `X-Koji-Tenant-Slug`
   *  2. Verified Host / Subdomain (`{slug}.rawdigital.tech` or registered custom domain)
   * NEVER trusts arbitrary `X-Koji-Tenant-Id` from unauthenticated guests!
   */
  async function resolvePublicTenantBySlugOrHost(req: Request) {
    const slug = String(req.params.slug || req.headers['x-koji-tenant-slug'] || req.query.slug || '')
      .trim()
      .toLowerCase();
    const tenants = await platformStore.listTenants();

    if (slug) {
      const found = tenants.find((t) => t.slug.toLowerCase() === slug);
      if (!found) {
        throw Object.assign(new Error('Storefront tenant not found.'), { statusCode: 404 });
      }
      if (found.status === 'suspended' || found.status === 'cancelled') {
        throw Object.assign(new Error(`Storefront is currently ${found.status}.`), { statusCode: 403 });
      }
      // Guard against guest trying to spoof a conflicting X-Koji-Tenant-Id header
      const rawHeaderTid = String(req.headers['x-koji-tenant-id'] || '').trim();
      if (rawHeaderTid && rawHeaderTid !== found.id) {
        throw Object.assign(new Error('Conflicting tenant header rejected.'), { statusCode: 403 });
      }
      return found;
    }

    const hostInput = String(req.query.host || req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim()
      .toLowerCase()
      .replace(/:\d+$/, '');

    if (hostInput && hostInput !== 'localhost' && hostInput !== '127.0.0.1' && hostInput !== '[::1]') {
      const customDomainMap: Record<string, string> = {};
      if (ecosystemStore) {
        for (const t of tenants) {
          const cfg = await ecosystemStore.getStorefrontConfig(t.id);
          const cfgDomain = String(cfg.domain || '').trim().toLowerCase().replace(/:\d+$/, '');
          if (cfgDomain) customDomainMap[cfgDomain] = t.id;
        }
      }
      const decision = resolveHostRoute({ rawHost: hostInput, tenants, customDomainMap });
      if (decision.kind === 'platform') {
        throw Object.assign(new Error('Platform host does not serve a single tenant storefront.'), { statusCode: 400 });
      }
      return decision.tenant;
    }

    throw Object.assign(
      new Error('Verified storefront slug or custom domain host is required.'),
      { statusCode: 400 }
    );
  }

  function resolveCustomerActor(req: Request, tenantId: string): { customerId: string; isGuest: boolean } {
    const member = resolveMemberTokenFromRequest(req);
    if (member && (!member.tenantId || member.tenantId === tenantId)) {
      return { customerId: member.sub, isGuest: false };
    }
    const guestId = String(req.headers['x-guest-session'] || '').trim();
    return { customerId: guestId || '', isGuest: true };
  }

  async function isAuthorizedTenantStaff(req: Request, tenantId: string): Promise<boolean> {
    const caller = await resolveStaffCaller(req).catch(() => null);
    if (!caller) return false;
    if (isPlatformOp(caller)) return true;
    const memberships =
      Array.isArray(caller.memberships) && caller.memberships.length > 0
        ? caller.memberships.filter((m) => m.status === 'active')
        : caller.tenantId
          ? [{ tenantId: caller.tenantId, role: caller.role, status: 'active' }]
          : [];
    return memberships.some((m) => m.tenantId === tenantId);
  }

  /**
   * IDOR Guard for Cart endpoints: requires matching `X-Cart-Token` / `?cartToken=`,
   * OR matching authenticated owning `customerId`, OR verified tenant staff.
   */
  async function assertCartAccess(req: Request, cart: CartRecord, tenantId: string): Promise<void> {
    const suppliedToken = String(req.headers['x-cart-token'] || req.query.cartToken || '').trim();
    if (suppliedToken && timingSafeEqualsStr(suppliedToken, cart.sessionToken)) {
      return;
    }
    const customer = resolveCustomerActor(req, tenantId);
    if (!customer.isGuest && cart.customerId && customer.customerId === cart.customerId) {
      return;
    }
    if (await isAuthorizedTenantStaff(req, tenantId)) {
      return;
    }
    throw Object.assign(new Error('Cart access denied: valid X-Cart-Token or owner session required.'), {
      statusCode: 403,
    });
  }

  /**
   * IDOR Guard for Order Tracking / Reorder / Sandbox Payment:
   * requires matching `X-Tracking-Token` / `?trackingToken=`, OR owning logged-in `customerId`, OR tenant staff.
   */
  async function assertOrderAccess(
    req: Request,
    order: CommerceOrderTrackingRecord,
    tenantId: string
  ): Promise<void> {
    const suppliedToken = String(req.headers['x-tracking-token'] || req.query.trackingToken || '').trim();
    if (suppliedToken && order.trackingToken && timingSafeEqualsStr(suppliedToken, order.trackingToken)) {
      return;
    }
    const customer = resolveCustomerActor(req, tenantId);
    if (!customer.isGuest && order.customerId && customer.customerId === order.customerId) {
      return;
    }
    if (await isAuthorizedTenantStaff(req, tenantId)) {
      return;
    }
    throw Object.assign(new Error('Order tracking access denied: valid X-Tracking-Token or owner session required.'), {
      statusCode: 403,
    });
  }

  // ==================== 1. PUBLIC STORE DISCOVERY & SUPERADMIN GOVERNANCE ====================
  app.get('/api/public/discovery', async (req, res) => {
    try {
      const stores = await store.listPublicDiscoveryStores(platformStore, {
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        category: typeof req.query.category === 'string' ? req.query.category : undefined,
        city: typeof req.query.city === 'string' ? req.query.city : undefined,
        openNow: req.query.openNow === 'true' || req.query.openNow === '1',
        featured: req.query.featured === 'true' || req.query.featured === '1',
      });
      const categories = Array.from(new Set(stores.map((s) => s.cuisineCategory))).sort();
      const cities = Array.from(new Set(stores.map((s) => s.city).filter(Boolean))).sort();
      res.json({ stores, categories, cities, total: stores.length });
    } catch (err) {
      sendErr(res, err);
    }
  });

  app.put('/api/platform/discovery/:tenantId', async (req, res) => {
    if (!verifyCsrf(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveStaffCaller(req);
    if (!isPlatformOp(caller)) {
      res.status(403).json({ error: 'Platform Owner/Admin privilege required.' });
      return;
    }
    try {
      const tenant = await platformStore.getTenantById(String(req.params.tenantId));
      if (!tenant) { res.status(404).json({ error: 'Tenant not found.' }); return; }
      const entry = await store.updateDiscoveryAdminFlags(tenant.id, tenant.slug, tenant.name, {
        isListedInDiscovery: typeof req.body?.isListedInDiscovery === 'boolean' ? req.body.isListedInDiscovery : undefined,
        isFeatured: typeof req.body?.isFeatured === 'boolean' ? req.body.isFeatured : undefined,
        popularityScore: typeof req.body?.popularityScore === 'number' ? req.body.popularityScore : undefined,
      });
      recordAuditEvent({
        actorUserId: caller!.email,
        actorRole: caller!.platformRole || 'platform_owner',
        tenantId: tenant.id,
        action: 'platform.discovery_updated',
        targetType: 'discovery',
        targetId: tenant.id,
        reason: `listed=${entry.isListedInDiscovery}, featured=${entry.isFeatured}`,
      });
      res.json({ entry });
    } catch (err) { sendErr(res, err); }
  });

  // Superadmin backend-enforced commerce entitlements per tenant
  app.get('/api/platform/commerce-entitlements/:tenantId', async (req, res) => {
    const caller = await resolveStaffCaller(req);
    if (!isPlatformOp(caller)) {
      res.status(403).json({ error: 'Platform Owner/Admin privilege required.' });
      return;
    }
    try {
      const tenant = await platformStore.getTenantById(String(req.params.tenantId));
      if (!tenant) { res.status(404).json({ error: 'Tenant not found.' }); return; }
      res.json({ entitlements: await store.getCommerceEntitlements(tenant.id) });
    } catch (err) { sendErr(res, err); }
  });

  app.put('/api/platform/commerce-entitlements/:tenantId', async (req, res) => {
    if (!verifyCsrf(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveStaffCaller(req);
    if (!isPlatformOp(caller)) {
      res.status(403).json({ error: 'Platform Owner/Admin privilege required.' });
      return;
    }
    try {
      const tenant = await platformStore.getTenantById(String(req.params.tenantId));
      if (!tenant) { res.status(404).json({ error: 'Tenant not found.' }); return; }
      const keys = ['storefront', 'discovery', 'guestCheckout', 'delivery', 'pickup', 'scheduledOrder', 'liveChat', 'loyalty'] as const;
      const patch: Partial<Record<(typeof keys)[number], boolean>> = {};
      for (const k of keys) {
        if (typeof req.body?.[k] === 'boolean') patch[k] = req.body[k];
      }
      const entitlements = await store.updateCommerceEntitlements(tenant.id, patch, caller!.email);
      res.json({ entitlements });
    } catch (err) { sendErr(res, err); }
  });

  // ==================== 2. PUBLIC TENANT STOREFRONT & CATALOG ====================
  app.get('/api/public/storefront/:slug', async (req, res) => {
    try {
      const tenant = await resolvePublicTenantBySlugOrHost(req);
      const state = await store.loadTenantState(tenant.id);
      if (!state.entitlements.storefront) {
        res.status(403).json({ error: 'Storefront entitlement is disabled for this tenant.', code: 'ENTITLEMENT_DISABLED' });
        return;
      }
      let activeStorefront = state.published;
      if (!activeStorefront || activeStorefront.branding?.brandName === 'published') {
        if (!state.draft || activeStorefront?.branding?.brandName === 'published') {
          activeStorefront = defaultStorefrontSnapshot(tenant.id, tenant.slug, tenant.name, 'published');
          state.published = activeStorefront;
          await store.saveTenantState(tenant.id, state);
        } else {
          res.status(404).json({ error: 'This storefront has not been published yet.', code: 'STOREFRONT_UNPUBLISHED' });
          return;
        }
      }
      const catalog = await store.readTenantCatalog(tenant.id);
      const publicVouchers = state.vouchers.filter(
        (v) => v.isActive && v.isPublic && (!v.expiresAt || Date.parse(v.expiresAt) >= Date.now())
      );
      const categories = Array.from(new Set(catalog.map((p) => p.category))).sort();
      const activeZones = state.deliveryZones.filter((z) => z.isActive);

      const isProdPay =
        process.env.NODE_ENV === 'production' ||
        String(process.env.PAYMENT_PROVIDER_MODE || '').trim().toLowerCase() === 'live';
      const storefrontOut = isProdPay
        ? {
            ...activeStorefront,
            commerceSettings: {
              ...activeStorefront.commerceSettings,
              enabledPaymentMethods: (activeStorefront.commerceSettings.enabledPaymentMethods || []).filter(
                (m) => m !== 'gateway_sandbox'
              ),
            },
          }
        : activeStorefront;

      res.json({
        tenant: { id: tenant.id, slug: tenant.slug, name: tenant.name },
        storefront: storefrontOut,
        entitlements: {
          guestCheckout: state.entitlements.guestCheckout,
          delivery: state.entitlements.delivery,
          pickup: state.entitlements.pickup,
          scheduledOrder: state.entitlements.scheduledOrder,
          liveChat: state.entitlements.liveChat,
          loyalty: state.entitlements.loyalty,
        },
        isOpenNow: isStoreOpenNow(activeStorefront.openingHours),
        catalog: catalog.map((p) => ({
          ...p,
          isCurrentlyAvailable: store.isProductScheduledAvailable(p),
        })),
        categories,
        deliveryZones: activeZones,
        promotions: publicVouchers.map((v) => ({
          code: v.code,
          title: v.title,
          discountType: v.discountType,
          discountValue: v.discountValue,
          minOrderIdr: v.minOrderIdr,
          expiresAt: v.expiresAt,
        })),
      });
    } catch (err) { sendErr(res, err); }
  });

  // ==================== 3. CART ENGINE (1 CART = 1 TENANT + IDOR GUARD) ====================
  app.post('/api/commerce/carts', async (req, res) => {
    try {
      const tenant = await resolvePublicTenantBySlugOrHost(req);
      const state = await store.loadTenantState(tenant.id);
      if (!state.entitlements.storefront) {
        res.status(403).json({ error: 'Storefront entitlement is disabled for this tenant.' });
        return;
      }
      if (!state.published) {
        res.status(403).json({ error: 'Storefront is not published.' });
        return;
      }
      const customer = resolveCustomerActor(req, tenant.id);
      const mode = (req.body?.fulfillmentMode || 'takeaway') as FulfillmentMode;
      assertFulfillmentEntitlement(mode, state.entitlements);
      const cart = store.createNewCart(tenant.id, customer.isGuest ? null : customer.customerId, mode);
      store.recomputeCart(cart, state, state.published);
      state.carts.unshift(cart);
      state.carts = state.carts.slice(0, 500);
      await store.saveTenantState(tenant.id, state);
      res.status(201).json({ cart, cartToken: cart.sessionToken });
    } catch (err) { sendErr(res, err); }
  });

  app.get('/api/commerce/carts/:cartId', async (req, res) => {
    try {
      const tenant = await resolvePublicTenantBySlugOrHost(req);
      const state = await store.loadTenantState(tenant.id);
      const cart = state.carts.find((c) => c.id === req.params.cartId && c.tenantId === tenant.id);
      if (!cart) { res.status(404).json({ error: 'Cart not found for this tenant.' }); return; }
      await assertCartAccess(req, cart, tenant.id);
      if (state.published) {
        store.recomputeCart(cart, state, state.published);
        await store.saveTenantState(tenant.id, state);
      }
      res.json({ cart });
    } catch (err) { sendErr(res, err); }
  });

  app.post('/api/commerce/carts/:cartId/items', async (req, res) => {
    try {
      const tenant = await resolvePublicTenantBySlugOrHost(req);
      const state = await store.loadTenantState(tenant.id);
      if (!state.published) { res.status(403).json({ error: 'Storefront is not published.' }); return; }
      const cart = state.carts.find((c) => c.id === req.params.cartId && c.tenantId === tenant.id);
      if (!cart || cart.status !== 'active') {
        res.status(404).json({ error: 'Active cart not found for this tenant.' });
        return;
      }
      await assertCartAccess(req, cart, tenant.id);

      const parsed = AddCartItemSchema.parse(req.body);
      const catalog = await store.readTenantCatalog(tenant.id);
      const product = store.findProductById(catalog, parsed.productId);
      if (!product) {
        res.status(404).json({ error: 'Product not found in this tenant catalog.' });
        return;
      }
      if (!store.isProductScheduledAvailable(product)) {
        res.status(409).json({ error: `"${product.name}" is currently unavailable or out of stock.` });
        return;
      }

      const { modifierDeltaIdr, selectedOptions } = store.buildCartOptionsSnapshot(
        product,
        parsed.selectedChoiceIds
      );
      const unitWithMod = product.priceIdr + modifierDeltaIdr;
      const optKey = selectedOptions.map((o) => o.choiceId).sort().join('|');
      const existing = cart.items.find(
        (i) =>
          i.productId === product.id &&
          i.selectedOptions.map((o) => o.choiceId).sort().join('|') === optKey &&
          i.note === parsed.note.trim()
      );

      if (existing) {
        existing.quantity = Math.min(99, existing.quantity + parsed.quantity);
        existing.unitPriceIdr = product.priceIdr;
        existing.modifierDeltaIdr = modifierDeltaIdr;
        existing.lineTotalIdr = unitWithMod * existing.quantity;
      } else {
        cart.items.push({
          id: `li-${crypto.randomBytes(5).toString('hex')}`,
          productId: product.id,
          productNameSnapshot: product.name,
          image: product.image,
          unitPriceIdr: product.priceIdr,
          modifierDeltaIdr,
          selectedOptions,
          quantity: parsed.quantity,
          note: parsed.note.trim(),
          lineTotalIdr: unitWithMod * parsed.quantity,
        });
      }

      store.recomputeCart(cart, state, state.published);
      await store.saveTenantState(tenant.id, state);
      res.json({ cart });
    } catch (err) { sendErr(res, err); }
  });

  app.patch('/api/commerce/carts/:cartId/items/:itemId', async (req, res) => {
    try {
      const tenant = await resolvePublicTenantBySlugOrHost(req);
      const state = await store.loadTenantState(tenant.id);
      if (!state.published) { res.status(403).json({ error: 'Storefront is not published.' }); return; }
      const cart = state.carts.find((c) => c.id === req.params.cartId && c.tenantId === tenant.id);
      if (!cart || cart.status !== 'active') { res.status(404).json({ error: 'Active cart not found.' }); return; }
      await assertCartAccess(req, cart, tenant.id);

      const parsed = UpdateCartItemSchema.parse(req.body);
      if (parsed.quantity <= 0) {
        cart.items = cart.items.filter((i) => i.id !== req.params.itemId);
      } else {
        const line = cart.items.find((i) => i.id === req.params.itemId);
        if (!line) { res.status(404).json({ error: 'Cart item not found.' }); return; }
        line.quantity = parsed.quantity;
        if (parsed.note !== undefined) line.note = parsed.note.trim();
        line.lineTotalIdr = (line.unitPriceIdr + line.modifierDeltaIdr) * line.quantity;
      }
      store.recomputeCart(cart, state, state.published);
      await store.saveTenantState(tenant.id, state);
      res.json({ cart });
    } catch (err) { sendErr(res, err); }
  });

  app.delete('/api/commerce/carts/:cartId/items/:itemId', async (req, res) => {
    try {
      const tenant = await resolvePublicTenantBySlugOrHost(req);
      const state = await store.loadTenantState(tenant.id);
      if (!state.published) { res.status(403).json({ error: 'Storefront is not published.' }); return; }
      const cart = state.carts.find((c) => c.id === req.params.cartId && c.tenantId === tenant.id);
      if (!cart || cart.status !== 'active') { res.status(404).json({ error: 'Active cart not found.' }); return; }
      await assertCartAccess(req, cart, tenant.id);

      cart.items = cart.items.filter((i) => i.id !== req.params.itemId);
      store.recomputeCart(cart, state, state.published);
      await store.saveTenantState(tenant.id, state);
      res.json({ cart });
    } catch (err) { sendErr(res, err); }
  });

  app.post('/api/commerce/carts/:cartId/voucher', async (req, res) => {
    try {
      const tenant = await resolvePublicTenantBySlugOrHost(req);
      const state = await store.loadTenantState(tenant.id);
      if (!state.published) { res.status(403).json({ error: 'Storefront is not published.' }); return; }
      const cart = state.carts.find((c) => c.id === req.params.cartId && c.tenantId === tenant.id);
      if (!cart || cart.status !== 'active') { res.status(404).json({ error: 'Active cart not found.' }); return; }
      await assertCartAccess(req, cart, tenant.id);

      const code = String(req.body?.code || '').trim().toUpperCase();
      cart.voucherCode = code || null;
      store.recomputeCart(cart, state, state.published);
      await store.saveTenantState(tenant.id, state);
      if (cart.pricing.voucherError) {
        res.status(400).json({ error: cart.pricing.voucherError, cart });
        return;
      }
      res.json({ cart });
    } catch (err) { sendErr(res, err); }
  });

  app.patch('/api/commerce/carts/:cartId/fulfillment', async (req, res) => {
    try {
      const tenant = await resolvePublicTenantBySlugOrHost(req);
      const state = await store.loadTenantState(tenant.id);
      if (!state.published) { res.status(403).json({ error: 'Storefront is not published.' }); return; }
      const cart = state.carts.find((c) => c.id === req.params.cartId && c.tenantId === tenant.id);
      if (!cart || cart.status !== 'active') { res.status(404).json({ error: 'Active cart not found.' }); return; }
      await assertCartAccess(req, cart, tenant.id);

      const parsed = UpdateCartFulfillmentSchema.parse(req.body);
      assertFulfillmentEntitlement(parsed.fulfillmentMode, state.entitlements);
      if (!state.published.commerceSettings.enabledModes.includes(parsed.fulfillmentMode)) {
        res.status(403).json({ error: `Fulfillment mode "${parsed.fulfillmentMode}" is disabled for this store.` });
        return;
      }
      cart.fulfillmentMode = parsed.fulfillmentMode;
      if (parsed.deliveryZoneId !== undefined) cart.deliveryZoneId = parsed.deliveryZoneId;
      if (parsed.tableCode !== undefined) cart.tableCode = parsed.tableCode;
      if (parsed.scheduledAt !== undefined) cart.scheduledAt = parsed.scheduledAt;
      if (parsed.notes !== undefined) cart.notes = parsed.notes.trim();

      store.recomputeCart(cart, state, state.published);
      await store.saveTenantState(tenant.id, state);
      res.json({ cart });
    } catch (err) { sendErr(res, err); }
  });

  // ==================== 4. CHECKOUT ENGINE (ATOMIC VOUCHER LOCK + ENTITLEMENT ENFORCEMENT) ====================
  app.post('/api/commerce/carts/:cartId/checkout', async (req, res) => {
    try {
      const tenant = await resolvePublicTenantBySlugOrHost(req);
      const parsed = CheckoutCartSchema.parse(req.body);

      const result = await store.withTenantLock(tenant.id, async () => {
        const state = await store.loadTenantState(tenant.id);
        const sf = state.published;
        if (!state.entitlements.storefront) {
          throw Object.assign(new Error('Storefront entitlement is disabled for this tenant.'), { statusCode: 403 });
        }
        if (!sf) {
          throw Object.assign(new Error('Storefront is unpublished and cannot accept orders.'), { statusCode: 403 });
        }
        const cart = state.carts.find((c) => c.id === req.params.cartId && c.tenantId === tenant.id);
        if (!cart) throw Object.assign(new Error('Cart not found for this tenant.'), { statusCode: 404 });
        await assertCartAccess(req, cart, tenant.id);

        const idempKey = parsed.idempotencyKey || `chk-${cart.id}`;

        // Idempotency: return existing payment/order if cart was already converted
        if (cart.status === 'converted' && cart.convertedOrderId) {
          const existingOrd = state.orders.find((o) => o.orderId === cart.convertedOrderId);
          const existingPay = state.payments.find((p) => p.orderId === cart.convertedOrderId);
          return { status: 200, body: { order: existingOrd, payment: existingPay, trackingToken: existingOrd?.trackingToken, duplicate: true } };
        }

        if (cart.items.length === 0) {
          throw Object.assign(new Error('Cannot checkout an empty cart.'), { statusCode: 400 });
        }

        const customer = resolveCustomerActor(req, tenant.id);
        if (customer.isGuest && (!sf.commerceSettings.guestCheckoutEnabled || !state.entitlements.guestCheckout)) {
          throw Object.assign(new Error('Please sign in — guest checkout is disabled by store or platform entitlement.'), { statusCode: 401 });
        }

        assertFulfillmentEntitlement(cart.fulfillmentMode, state.entitlements);

        const isScheduled = cart.fulfillmentMode === 'scheduled' || cart.fulfillmentMode === 'preorder';
        if (!isScheduled && !isStoreOpenNow(sf.openingHours)) {
          throw Object.assign(new Error('This outlet is currently closed. Please place a scheduled order instead.'), { statusCode: 409 });
        }

        if (!sf.commerceSettings.enabledPaymentMethods.includes(parsed.paymentProvider)) {
          throw Object.assign(new Error(`Payment method "${parsed.paymentProvider}" is not enabled.`), { statusCode: 403 });
        }

        if (parsed.paymentProvider === 'gateway_live' && !process.env.PAYMENT_API_KEY) {
          throw Object.assign(new Error('Live payment gateway credentials are not configured on this server.'), { statusCode: 503 });
        }

        // Re-verify catalog availability & authoritative live prices
        const catalog = await store.readTenantCatalog(tenant.id);
        for (const item of cart.items) {
          const prod = store.findProductById(catalog, item.productId);
          if (!prod || !store.isProductScheduledAvailable(prod)) {
            throw Object.assign(new Error(`"${item.productNameSnapshot}" is no longer available.`), { statusCode: 409 });
          }
          item.unitPriceIdr = prod.priceIdr;
          item.lineTotalIdr = (prod.priceIdr + item.modifierDeltaIdr) * item.quantity;
        }

        // Atomic voucher re-evaluation inside serialized per-tenant lock (eliminates concurrency race!)
        store.recomputeCart(cart, state, sf);
        if (cart.voucherCode && cart.pricing.voucherError) {
          throw Object.assign(new Error(`Voucher invalid at checkout: ${cart.pricing.voucherError}`), { statusCode: 409 });
        }

        if (cart.pricing.subtotalIdr < sf.commerceSettings.minOrderIdr) {
          throw Object.assign(
            new Error(`Minimum order is Rp ${sf.commerceSettings.minOrderIdr.toLocaleString('id-ID')}.`),
            { statusCode: 400 }
          );
        }

        let deliveryZoneName: string | undefined;
        let etaMinutes = 20;
        if (cart.fulfillmentMode === 'delivery') {
          if (!parsed.deliveryAddress.trim()) {
            throw Object.assign(new Error('Delivery address is required for delivery orders.'), { statusCode: 400 });
          }
          const zone = state.deliveryZones.find((z) => z.id === cart.deliveryZoneId && z.isActive);
          if (zone) {
            if (cart.pricing.subtotalIdr < zone.minOrderIdr) {
              throw Object.assign(
                new Error(`Minimum order for zone "${zone.name}" is Rp ${zone.minOrderIdr.toLocaleString('id-ID')}.`),
                { statusCode: 400 }
              );
            }
            deliveryZoneName = zone.name;
            etaMinutes = zone.etaMinutes;
          }
        }

        const nowIso = new Date().toISOString();
        const orderId = `ord-${crypto.randomBytes(6).toString('hex')}`;
        const orderNumber = store.generateOrderNumber(tenant.slug);
        const trackingToken = crypto.randomBytes(16).toString('hex');
        const paymentId = `pay-${crypto.randomBytes(6).toString('hex')}`;
        const isProdPay =
          process.env.NODE_ENV === 'production' ||
          String(process.env.PAYMENT_PROVIDER_MODE || '').trim().toLowerCase() === 'live';
        if (parsed.paymentProvider === 'gateway_sandbox' && isProdPay) {
          throw Object.assign(
            new Error('Sandbox payment gateway is disabled in production.'),
            { statusCode: 403, code: 'SANDBOX_LOCKED' }
          );
        }
        const isSandbox = parsed.paymentProvider !== 'gateway_live';

        // Atomic voucher usage increment + `voucherRedemptions` ledger write inside tenant lock
        if (cart.voucherCode && !cart.pricing.voucherError && cart.pricing.discountIdr > 0) {
          const v = state.vouchers.find((x) => x.code.toUpperCase() === cart.voucherCode!.toUpperCase());
          if (!v || !v.isActive || (v.usageLimit !== null && v.usageCount >= v.usageLimit)) {
            throw Object.assign(new Error('Voucher quota exhausted during concurrent checkout.'), { statusCode: 409 });
          }
          v.usageCount += 1;
          state.voucherRedemptions.unshift({
            id: `vred-${crypto.randomBytes(5).toString('hex')}`,
            tenantId: tenant.id,
            voucherId: v.id,
            code: v.code,
            orderId,
            customerId: customer.isGuest ? null : customer.customerId,
            discountIdr: cart.pricing.discountIdr,
            redeemedAt: nowIso,
          });
        }

        const payment: PaymentAttemptRecord = {
          id: paymentId,
          tenantId: tenant.id,
          orderId,
          orderRef: orderNumber,
          cartId: cart.id,
          provider: parsed.paymentProvider,
          method: parsed.paymentProvider,
          status: 'Pending',
          amountIdr: cart.pricing.grandTotalIdr,
          refundedAmountIdr: 0,
          currency: cart.pricing.currency,
          idempotencyKey: idempKey,
          externalRef: null,
          isSandbox,
          expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
          paidAt: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        const tracking: CommerceOrderTrackingRecord = {
          orderId,
          orderNumber,
          trackingToken,
          tenantId: tenant.id,
          tenantSlug: tenant.slug,
          fulfillmentMode: cart.fulfillmentMode,
          fulfillmentStatus: 'Pending',
          paymentId,
          paymentStatus: 'Pending',
          paymentProvider: parsed.paymentProvider,
          isSandboxPayment: isSandbox,
          customerId: customer.isGuest ? null : customer.customerId,
          customerName: parsed.customerName.trim(),
          customerPhone: parsed.customerPhone.trim(),
          deliveryAddress: parsed.deliveryAddress.trim(),
          deliveryZoneName,
          etaMinutes,
          tableCode: cart.tableCode || undefined,
          scheduledAt: cart.scheduledAt,
          notes: (parsed.notes || cart.notes || '').trim(),
          items: cart.items.map((i) => ({ ...i })),
          pricing: { ...cart.pricing },
          timeline: [{ status: 'Pending', actor: parsed.customerName.trim(), note: 'Order submitted via storefront checkout', ts: nowIso }],
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        cart.status = 'converted';
        cart.convertedOrderId = orderId;
        cart.updatedAt = nowIso;

        state.payments.unshift(payment);
        state.orders.unshift(tracking);
        state.paymentEvents.unshift({
          id: `pe-${crypto.randomBytes(5).toString('hex')}`,
          tenantId: tenant.id,
          paymentId,
          eventKey: `init-${paymentId}`,
          eventType: 'payment.initialized',
          previousStatus: null,
          nextStatus: 'Pending',
          actor: 'checkout',
          note: `Method=${parsed.paymentProvider} sandbox=${isSandbox}`,
          createdAt: nowIso,
        });

        await store.saveTenantState(tenant.id, state);
        await store.syncOrderToPosOps(tenant.id, tracking, 'waiting_payment');
        broadcastLiveEvent('orders:updated', { orderId, orderNumber, action: 'commerce_created' }, { tenantId: tenant.id });

        return { status: 201, body: { order: tracking, payment, trackingToken } };
      });

      res.status(result.status).json(result.body);
    } catch (err) { sendErr(res, err); }
  });

  // ==================== 5. PAYMENT ABSTRACTION, HARD-LOCKED SANDBOX, WEBHOOK & REFUND ====================
  app.post('/api/commerce/payments/:paymentId/sandbox-action', async (req, res) => {
    // HARD-LOCK: Never allow sandbox payment simulation in production or live payment mode!
    if (
      process.env.NODE_ENV === 'production' ||
      String(process.env.PAYMENT_PROVIDER_MODE || '').trim().toLowerCase() === 'live'
    ) {
      res.status(403).json({
        error: 'Sandbox payment simulator is permanently disabled in production / live payment mode.',
        code: 'SANDBOX_LOCKED',
      });
      return;
    }

    try {
      const tenant = await resolvePublicTenantBySlugOrHost(req);
      const state = await store.loadTenantState(tenant.id);
      const payment = state.payments.find((p) => p.id === req.params.paymentId && p.tenantId === tenant.id);
      if (!payment) { res.status(404).json({ error: 'Payment not found for this tenant.' }); return; }
      if (!payment.isSandbox) {
        res.status(403).json({ error: 'Sandbox actions are blocked for live gateway payments.' });
        return;
      }
      const ord = state.orders.find((o) => o.orderId === payment.orderId);
      if (ord) {
        await assertOrderAccess(req, ord, tenant.id);
      }

      const action = String(req.body?.action || '').toLowerCase();
      const map: Record<string, 'Paid' | 'Failed' | 'Expired' | 'Cancelled'> = {
        confirm: 'Paid',
        fail: 'Failed',
        expire: 'Expired',
        cancel: 'Cancelled',
      };
      const next = map[action];
      if (!next) { res.status(400).json({ error: 'Invalid sandbox action.' }); return; }

      const evKey = `sandbox-${payment.id}-${next}`;
      const result = store.recordPaymentTransition(
        state,
        payment,
        next,
        evKey,
        `sandbox.${action}`,
        'sandbox-simulator',
        `SANDBOX: payment marked ${next}`
      );
      await store.saveTenantState(tenant.id, state);

      if (ord) {
        const opsStatus = next === 'Paid' ? 'paid' : next === 'Cancelled' ? 'unpaid' : 'waiting_payment';
        await store.syncOrderToPosOps(tenant.id, ord, opsStatus);
        broadcastLiveEvent('orders:updated', { orderId: ord.orderId, action: `payment_${next.toLowerCase()}` }, { tenantId: tenant.id });
      }
      res.json({ payment, order: ord, duplicate: result.duplicate, sandbox: true });
    } catch (err) { sendErr(res, err); }
  });

  // Fail-closed HMAC-SHA256 webhook with timestamp/replay guard, strict amount check & idempotency
  app.post('/api/commerce/payments/webhook', async (req, res) => {
    const signature = String(req.headers['x-koji-payment-signature'] || '').trim();
    const rawBody = JSON.stringify(req.body || {});
    if (!signature || !verifyPaymentWebhookSignature(rawBody, signature)) {
      res.status(401).json({ error: 'Missing, invalid, or unconfigured payment webhook signature.' });
      return;
    }

    // Timestamp & replay window check (±300 seconds)
    const rawTs = req.headers['x-koji-payment-timestamp'] ?? req.body?.timestamp;
    const tsSec = Number(rawTs);
    if (!Number.isFinite(tsSec) || tsSec <= 0) {
      res.status(401).json({ error: 'Missing or invalid webhook timestamp (x-koji-payment-timestamp).' });
      return;
    }
    // Support both Unix seconds and Unix milliseconds cleanly
    const normalizedSec = tsSec > 10_000_000_000 ? Math.floor(tsSec / 1000) : Math.floor(tsSec);
    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - normalizedSec) > WEBHOOK_REPLAY_WINDOW_SEC) {
      res.status(401).json({ error: 'Stale or replayed webhook timestamp outside allowed ±300s window.' });
      return;
    }

    try {
      const tenantId = String(req.body?.tenantId || '').trim();
      const paymentId = String(req.body?.paymentId || '').trim();
      const eventId = String(req.body?.eventId || '').trim();
      const amountIdr = Number(req.body?.amountIdr);
      const nextStatus = String(req.body?.status || 'Paid') as 'Paid' | 'Failed' | 'Expired';
      if (!tenantId || !paymentId || !eventId) {
        res.status(400).json({ error: 'tenantId, paymentId, and eventId are required.' });
        return;
      }

      const state = await store.loadTenantState(tenantId);
      const payment = state.payments.find((p) => p.id === paymentId && p.tenantId === tenantId);
      if (!payment) { res.status(404).json({ error: 'Payment not found.' }); return; }

      if (Number.isFinite(amountIdr) && Math.round(amountIdr) !== payment.amountIdr) {
        res.status(400).json({ error: 'Webhook amount mismatch against authoritative order total.' });
        return;
      }

      if (req.body?.externalRef) payment.externalRef = String(req.body.externalRef);
      const result = store.recordPaymentTransition(
        state,
        payment,
        nextStatus,
        `wh-${eventId}`,
        'webhook.callback',
        'payment-webhook',
        `Verified webhook event ${eventId}`
      );
      await store.saveTenantState(tenantId, state);
      const ord = state.orders.find((o) => o.orderId === payment.orderId);
      if (ord && !result.duplicate) {
        await store.syncOrderToPosOps(tenantId, ord, nextStatus === 'Paid' ? 'paid' : 'waiting_payment');
        broadcastLiveEvent('orders:updated', { orderId: ord.orderId, action: 'webhook_payment' }, { tenantId });
      }
      res.json({ ok: true, payment, duplicate: result.duplicate });
    } catch (err) { sendErr(res, err); }
  });

  app.post('/api/commerce/payments/:paymentId/refund', async (req, res) => {
    if (!verifyCsrf(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveStaffCaller(req);
    if (!caller || !['owner', 'manager'].includes(caller.role)) {
      res.status(403).json({ error: 'Owner or Manager required to issue refunds.' });
      return;
    }
    try {
      const ctx = await resolveAuthenticatedTenantContext(req, caller, platformStore);
      const state = await store.loadTenantState(ctx.tenantId);
      const payment = state.payments.find((p) => p.id === req.params.paymentId && p.tenantId === ctx.tenantId);
      if (!payment) { res.status(404).json({ error: 'Payment not found for this tenant.' }); return; }
      const refundAmount = Number(req.body?.amountIdr || payment.amountIdr);
      if (!Number.isFinite(refundAmount) || refundAmount <= 0 || refundAmount > payment.amountIdr) {
        res.status(400).json({ error: 'Invalid refund amount.' });
        return;
      }
      payment.refundedAmountIdr = Math.round(refundAmount);
      store.recordPaymentTransition(
        state,
        payment,
        'Refunded',
        `refund-${payment.id}-${Date.now()}`,
        'payment.refunded',
        caller.email,
        String(req.body?.reason || 'Operator refund')
      );
      await store.saveTenantState(ctx.tenantId, state);
      const ord = state.orders.find((o) => o.orderId === payment.orderId);
      if (ord) {
        await store.syncOrderToPosOps(ctx.tenantId, ord, 'refunded');
        broadcastLiveEvent('orders:updated', { orderId: ord.orderId, action: 'refunded' }, { tenantId: ctx.tenantId });
      }
      res.json({ payment });
    } catch (err) { sendErr(res, err); }
  });

  // ==================== 6. ORDER TRACKING (IDOR-GUARDED), REALTIME SSE, FULFILLMENT & REORDER ====================
  app.get('/api/commerce/orders/:orderRef/stream', async (req, res) => {
    try {
      const tenant = await resolvePublicTenantBySlugOrHost(req);
      const state = await store.loadTenantState(tenant.id);
      const ref = String(req.params.orderRef || '').trim();
      const order = state.orders.find(
        (o) => (o.orderId === ref || o.orderNumber.toUpperCase() === ref.toUpperCase()) && o.tenantId === tenant.id
      );
      if (!order) { res.status(404).json({ error: 'Order not found for this tenant.' }); return; }
      await assertOrderAccess(req, order, tenant.id);
      attachOrderTrackingClient(req, res, {
        tenantId: tenant.id,
        orderId: order.orderId,
        orderNumber: order.orderNumber,
      });
    } catch (err) { sendErr(res, err); }
  });

  app.get('/api/commerce/orders/:orderRef', async (req, res) => {
    try {
      const tenant = await resolvePublicTenantBySlugOrHost(req);
      const state = await store.loadTenantState(tenant.id);
      const ref = String(req.params.orderRef || '').trim();
      const order = state.orders.find(
        (o) => (o.orderId === ref || o.orderNumber.toUpperCase() === ref.toUpperCase()) && o.tenantId === tenant.id
      );
      if (!order) { res.status(404).json({ error: 'Order not found for this tenant.' }); return; }
      await assertOrderAccess(req, order, tenant.id);
      const payment = state.payments.find((p) => p.id === order.paymentId) || null;
      const events = state.paymentEvents.filter((e) => e.paymentId === order.paymentId);
      const feedback = state.feedbacks.find((f) => f.orderId === order.orderId) || null;
      res.json({ order, payment, paymentEvents: events, feedback });
    } catch (err) { sendErr(res, err); }
  });

  app.post('/api/commerce/orders/:orderRef/feedback', async (req, res) => {
    try {
      const tenant = await resolvePublicTenantBySlugOrHost(req);
      const state = await store.loadTenantState(tenant.id);
      const ref = String(req.params.orderRef || '').trim();
      const order = state.orders.find(
        (o) => (o.orderId === ref || o.orderNumber.toUpperCase() === ref.toUpperCase()) && o.tenantId === tenant.id
      );
      if (!order) { res.status(404).json({ error: 'Order not found for this tenant.' }); return; }
      await assertOrderAccess(req, order, tenant.id);

      if (!['Ready', 'Out for Delivery', 'Completed'].includes(order.fulfillmentStatus)) {
        res.status(409).json({ error: 'Feedback can be submitted once the order is Ready or Completed.' });
        return;
      }

      const rating = Math.round(Number(req.body?.rating));
      if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
        res.status(400).json({ error: 'Rating must be an integer between 1 and 5.' });
        return;
      }
      const comment = String(req.body?.comment || '').trim().slice(0, 500);
      const existing = state.feedbacks.find((f) => f.orderId === order.orderId);
      if (existing) {
        res.status(200).json({ feedback: existing, duplicate: true });
        return;
      }

      const feedback = {
        id: `fb-${crypto.randomBytes(5).toString('hex')}`,
        tenantId: tenant.id,
        orderId: order.orderId,
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        rating,
        comment,
        createdAt: new Date().toISOString(),
      };
      state.feedbacks.unshift(feedback);
      await store.saveTenantState(tenant.id, state);
      res.status(201).json({ feedback });
    } catch (err) { sendErr(res, err); }
  });

  app.get('/api/storefront-builder/feedback', async (req, res) => {
    const caller = await resolveStaffCaller(req);
    if (!caller) { res.status(401).json({ error: 'Staff authentication required.' }); return; }
    try {
      const ctx = await resolveAuthenticatedTenantContext(req, caller, platformStore);
      const state = await store.loadTenantState(ctx.tenantId);
      const count = state.feedbacks.length;
      const avgRating =
        count > 0
          ? Math.round((state.feedbacks.reduce((s, f) => s + f.rating, 0) / count) * 100) / 100
          : 0;
      res.json({ feedbacks: state.feedbacks.slice(0, 100), count, avgRating });
    } catch (err) { sendErr(res, err); }
  });

  app.patch('/api/commerce/orders/:orderId/fulfillment', async (req, res) => {
    if (!verifyCsrf(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveStaffCaller(req);
    if (!caller) { res.status(401).json({ error: 'Staff authentication required.' }); return; }
    try {
      const ctx = await resolveAuthenticatedTenantContext(req, caller, platformStore);
      const state = await store.loadTenantState(ctx.tenantId);
      const nextStatus = String(req.body?.status || '') as CommerceFulfillmentStatus;
      const order = store.transitionOrderFulfillment(state, String(req.params.orderId), nextStatus, caller.email, {
        courierName: req.body?.courierName,
        etaMinutes: typeof req.body?.etaMinutes === 'number' ? req.body.etaMinutes : undefined,
        proofOfDeliveryUrl: req.body?.proofOfDeliveryUrl,
        note: req.body?.note,
      });
      let loyaltyAwarded = null;
      if (nextStatus === 'Completed') {
        loyaltyAwarded = store.creditOrderLoyaltyPointsIfEligible(state, order);
      }
      await store.saveTenantState(ctx.tenantId, state);
      const opsPay = order.paymentStatus === 'Paid' ? 'paid' : order.paymentStatus === 'Refunded' ? 'refunded' : 'waiting_payment';
      await store.syncOrderToPosOps(ctx.tenantId, order, opsPay);
      broadcastLiveEvent('orders:updated', { orderId: order.orderId, status: nextStatus }, { tenantId: ctx.tenantId });
      res.json({ order, loyaltyAwarded });
    } catch (err) { sendErr(res, err); }
  });

  app.post('/api/commerce/orders/:orderRef/reorder', async (req, res) => {
    try {
      const tenant = await resolvePublicTenantBySlugOrHost(req);
      const state = await store.loadTenantState(tenant.id);
      if (!state.published) { res.status(403).json({ error: 'Storefront unpublished.' }); return; }
      const ref = String(req.params.orderRef || '').trim();
      const prev = state.orders.find((o) => o.orderId === ref || o.orderNumber.toUpperCase() === ref.toUpperCase());
      if (!prev) { res.status(404).json({ error: 'Previous order not found.' }); return; }
      await assertOrderAccess(req, prev, tenant.id);

      const catalog = await store.readTenantCatalog(tenant.id);
      const customer = resolveCustomerActor(req, tenant.id);
      const cart = store.createNewCart(tenant.id, customer.isGuest ? null : customer.customerId, prev.fulfillmentMode);

      for (const oldItem of prev.items) {
        const live = store.findProductById(catalog, oldItem.productId);
        if (!live || !store.isProductScheduledAvailable(live)) continue;
        const unit = live.priceIdr + oldItem.modifierDeltaIdr;
        cart.items.push({
          ...oldItem,
          id: `li-${crypto.randomBytes(5).toString('hex')}`,
          unitPriceIdr: live.priceIdr,
          lineTotalIdr: unit * oldItem.quantity,
        });
      }
      store.recomputeCart(cart, state, state.published);
      state.carts.unshift(cart);
      await store.saveTenantState(tenant.id, state);
      res.status(201).json({ cart, cartToken: cart.sessionToken });
    } catch (err) { sendErr(res, err); }
  });

  // ==================== 7. CUSTOMER ACCOUNT (ADDRESSES, FAVORITES, ORDERS + LOYALTY ENTITLEMENT) ====================
  app.get('/api/commerce/account/profile', async (req, res) => {
    try {
      const tenant = await resolvePublicTenantBySlugOrHost(req);
      const customer = resolveCustomerActor(req, tenant.id);
      if (!customer.customerId) {
        res.status(401).json({ error: 'Sign in or provide session identifier.' });
        return;
      }
      const state = await store.loadTenantState(tenant.id);
      const loyaltyEnabled = state.entitlements.loyalty;
      const customerLedger = loyaltyEnabled
        ? state.loyaltyLedger.filter((l) => l.customerId === customer.customerId)
        : [];
      const loyaltyPoints = loyaltyEnabled
        ? store.getCustomerLoyaltyBalance(state, customer.customerId)
        : 0;
      res.json({
        customerId: customer.customerId,
        isGuest: customer.isGuest,
        loyaltyEnabled,
        loyaltyPoints,
        loyaltyLedger: customerLedger.slice(0, 50),
        addresses: state.addresses.filter((a) => a.customerId === customer.customerId),
        favorites: state.favorites[customer.customerId] || [],
        orders: state.orders.filter((o) => o.customerId === customer.customerId),
      });
    } catch (err) { sendErr(res, err); }
  });

  app.post('/api/commerce/account/addresses', async (req, res) => {
    try {
      const tenant = await resolvePublicTenantBySlugOrHost(req);
      const customer = resolveCustomerActor(req, tenant.id);
      if (!customer.customerId) { res.status(401).json({ error: 'Authentication required.' }); return; }
      const state = await store.loadTenantState(tenant.id);
      const addr = {
        id: `adr-${crypto.randomBytes(5).toString('hex')}`,
        tenantId: tenant.id,
        customerId: customer.customerId,
        label: String(req.body?.label || 'Home').slice(0, 40),
        recipientName: String(req.body?.recipientName || '').slice(0, 80),
        recipientPhone: String(req.body?.recipientPhone || '').slice(0, 32),
        fullAddress: String(req.body?.fullAddress || '').slice(0, 260),
        notes: String(req.body?.notes || '').slice(0, 160),
        isDefault: Boolean(req.body?.isDefault),
        createdAt: new Date().toISOString(),
      };
      if (!addr.recipientName || !addr.fullAddress) {
        res.status(400).json({ error: 'recipientName and fullAddress are required.' });
        return;
      }
      if (addr.isDefault) {
        for (const a of state.addresses) {
          if (a.customerId === customer.customerId) a.isDefault = false;
        }
      }
      state.addresses.unshift(addr);
      await store.saveTenantState(tenant.id, state);
      res.status(201).json({ address: addr });
    } catch (err) { sendErr(res, err); }
  });

  app.delete('/api/commerce/account/addresses/:id', async (req, res) => {
    try {
      const tenant = await resolvePublicTenantBySlugOrHost(req);
      const customer = resolveCustomerActor(req, tenant.id);
      if (!customer.customerId) { res.status(401).json({ error: 'Authentication required.' }); return; }
      const state = await store.loadTenantState(tenant.id);
      state.addresses = state.addresses.filter(
        (a) => !(a.id === req.params.id && a.customerId === customer.customerId)
      );
      await store.saveTenantState(tenant.id, state);
      res.json({ ok: true });
    } catch (err) { sendErr(res, err); }
  });

  app.post('/api/commerce/account/favorites/toggle', async (req, res) => {
    try {
      const tenant = await resolvePublicTenantBySlugOrHost(req);
      const customer = resolveCustomerActor(req, tenant.id);
      if (!customer.customerId) { res.status(401).json({ error: 'Authentication required.' }); return; }
      const productId = String(req.body?.productId || '').trim();
      if (!productId) { res.status(400).json({ error: 'productId is required.' }); return; }
      const state = await store.loadTenantState(tenant.id);
      const cur = new Set(state.favorites[customer.customerId] || []);
      let favored = false;
      if (cur.has(productId)) cur.delete(productId);
      else { cur.add(productId); favored = true; }
      state.favorites[customer.customerId] = Array.from(cur);
      await store.saveTenantState(tenant.id, state);
      res.json({ productId, favored, favorites: state.favorites[customer.customerId] });
    } catch (err) { sendErr(res, err); }
  });

  // ==================== 8. STOREFRONT BUILDER (OWNER/MANAGER RBAC + VERSIONING) ====================
  app.get('/api/storefront-builder/config', async (req, res) => {
    const caller = await resolveStaffCaller(req);
    if (!caller || !['owner', 'manager', 'admin'].includes(caller.role)) {
      res.status(403).json({ error: 'Owner or Manager access required.' });
      return;
    }
    try {
      const ctx = await resolveAuthenticatedTenantContext(req, caller, platformStore);
      const state = await store.loadTenantState(ctx.tenantId);
      const tenant = await platformStore.getTenantById(ctx.tenantId);
      const draft = state.draft || defaultStorefrontSnapshot(ctx.tenantId, ctx.tenantSlug, tenant?.name || ctx.tenantSlug, 'draft');
      res.json({
        tenantId: ctx.tenantId,
        slug: ctx.tenantSlug,
        draft,
        published: state.published,
        entitlements: state.entitlements,
        versions: state.versions,
        vouchers: state.vouchers,
        voucherRedemptions: state.voucherRedemptions.slice(0, 50),
        deliveryZones: state.deliveryZones,
        orders: state.orders.slice(0, 50),
      });
    } catch (err) { sendErr(res, err); }
  });

  app.put('/api/storefront-builder/draft', async (req, res) => {
    if (!verifyCsrf(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveStaffCaller(req);
    if (!caller || !['owner', 'manager'].includes(caller.role)) {
      res.status(403).json({ error: 'Owner or Manager required.' });
      return;
    }
    try {
      const ctx = await resolveAuthenticatedTenantContext(req, caller, platformStore);
      const parsed = StorefrontDraftUpdateSchema.parse(req.body);
      const state = await store.loadTenantState(ctx.tenantId);
      const nextVersion = (state.versions[0]?.versionNumber || 0) + 1;
      const draft = {
        tenantId: ctx.tenantId,
        slug: ctx.tenantSlug,
        versionNumber: nextVersion,
        status: 'draft' as const,
        ...parsed,
        isListedInDiscovery: state.draft?.isListedInDiscovery ?? state.published?.isListedInDiscovery ?? false,
        isFeatured: state.draft?.isFeatured ?? state.published?.isFeatured ?? false,
        updatedBy: caller.email,
        updatedAt: new Date().toISOString(),
        publishedAt: null,
      };
      state.draft = draft;
      await store.saveTenantState(ctx.tenantId, state);
      res.json({ draft });
    } catch (err) { sendErr(res, err); }
  });

  app.post('/api/storefront-builder/publish', async (req, res) => {
    if (!verifyCsrf(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveStaffCaller(req);
    if (!caller || !['owner', 'manager'].includes(caller.role)) {
      res.status(403).json({ error: 'Owner or Manager required.' });
      return;
    }
    try {
      const ctx = await resolveAuthenticatedTenantContext(req, caller, platformStore);
      const state = await store.loadTenantState(ctx.tenantId);
      const tenant = await platformStore.getTenantById(ctx.tenantId);
      const source = state.draft || defaultStorefrontSnapshot(ctx.tenantId, ctx.tenantSlug, tenant?.name || ctx.tenantSlug, 'draft');
      const nowIso = new Date().toISOString();
      const versionNumber = (state.versions[0]?.versionNumber || 0) + 1;

      if (state.published) {
        state.versions = state.versions.map((v) =>
          v.status === 'published' ? { ...v, status: 'archived' as const } : v
        );
      }

      const published = {
        ...source,
        versionNumber,
        status: 'published' as const,
        updatedBy: caller.email,
        updatedAt: nowIso,
        publishedAt: nowIso,
      };
      state.published = published;
      state.draft = { ...published, status: 'draft' as const };
      state.versions.unshift(published);
      state.versions = state.versions.slice(0, 20);
      await store.saveTenantState(ctx.tenantId, state);
      await store.syncDiscoveryEntry(ctx.tenantId, published);
      broadcastLiveEvent('site-config:updated', { tenantSlug: ctx.tenantSlug, version: versionNumber }, { tenantId: ctx.tenantId });
      recordAuditEvent({
        actorUserId: caller.email,
        actorRole: caller.role,
        tenantId: ctx.tenantId,
        action: 'storefront.published',
        targetType: 'storefront_version',
        targetId: String(versionNumber),
        reason: `Published storefront v${versionNumber}`,
      });
      res.json({ published, versions: state.versions });
    } catch (err) { sendErr(res, err); }
  });

  app.post('/api/storefront-builder/unpublish', async (req, res) => {
    if (!verifyCsrf(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveStaffCaller(req);
    if (!caller || !['owner', 'manager'].includes(caller.role)) {
      res.status(403).json({ error: 'Owner or Manager required.' });
      return;
    }
    try {
      const ctx = await resolveAuthenticatedTenantContext(req, caller, platformStore);
      const state = await store.loadTenantState(ctx.tenantId);
      state.published = null;
      await store.saveTenantState(ctx.tenantId, state);
      if (state.draft) {
        await store.syncDiscoveryEntry(ctx.tenantId, { ...state.draft, status: 'archived' });
      }
      res.json({ ok: true });
    } catch (err) { sendErr(res, err); }
  });

  app.post('/api/storefront-builder/rollback/:versionNumber', async (req, res) => {
    if (!verifyCsrf(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveStaffCaller(req);
    if (!caller || !['owner', 'manager'].includes(caller.role)) {
      res.status(403).json({ error: 'Owner or Manager required.' });
      return;
    }
    try {
      const ctx = await resolveAuthenticatedTenantContext(req, caller, platformStore);
      const targetNum = Number(req.params.versionNumber);
      const state = await store.loadTenantState(ctx.tenantId);
      const snap = state.versions.find((v) => v.versionNumber === targetNum);
      if (!snap) { res.status(404).json({ error: `Storefront version v${targetNum} not found.` }); return; }
      const nowIso = new Date().toISOString();
      state.published = { ...snap, status: 'published', updatedBy: caller.email, publishedAt: nowIso, updatedAt: nowIso };
      state.draft = { ...snap, status: 'draft', updatedBy: caller.email, updatedAt: nowIso };
      await store.saveTenantState(ctx.tenantId, state);
      await store.syncDiscoveryEntry(ctx.tenantId, state.published);
      res.json({ published: state.published });
    } catch (err) { sendErr(res, err); }
  });

  app.post('/api/storefront-builder/vouchers', async (req, res) => {
    if (!verifyCsrf(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveStaffCaller(req);
    if (!caller || !['owner', 'manager'].includes(caller.role)) {
      res.status(403).json({ error: 'Owner or Manager required.' });
      return;
    }
    try {
      const ctx = await resolveAuthenticatedTenantContext(req, caller, platformStore);
      const parsed = VoucherCreateSchema.parse(req.body);
      const state = await store.loadTenantState(ctx.tenantId);
      const existing = state.vouchers.find((v) => v.code === parsed.code);
      if (existing) { res.status(409).json({ error: `Voucher code "${parsed.code}" already exists.` }); return; }
      const voucher = {
        id: `vch-${crypto.randomBytes(5).toString('hex')}`,
        tenantId: ctx.tenantId,
        code: parsed.code,
        title: parsed.title,
        discountType: parsed.discountType,
        discountValue: parsed.discountValue,
        maxDiscountIdr: parsed.maxDiscountIdr ?? null,
        minOrderIdr: parsed.minOrderIdr,
        usageLimit: parsed.usageLimit ?? null,
        usageCount: 0,
        isPublic: parsed.isPublic,
        isActive: parsed.isActive,
        expiresAt: parsed.expiresAt ?? null,
      };
      state.vouchers.unshift(voucher);
      await store.saveTenantState(ctx.tenantId, state);
      res.status(201).json({ voucher });
    } catch (err) { sendErr(res, err); }
  });

  app.post('/api/storefront-builder/delivery-zones', async (req, res) => {
    if (!verifyCsrf(req)) { res.status(403).json({ error: 'Invalid CSRF token.' }); return; }
    const caller = await resolveStaffCaller(req);
    if (!caller || !['owner', 'manager'].includes(caller.role)) {
      res.status(403).json({ error: 'Owner or Manager required.' });
      return;
    }
    try {
      const ctx = await resolveAuthenticatedTenantContext(req, caller, platformStore);
      const parsed = DeliveryZoneCreateSchema.parse(req.body);
      const state = await store.loadTenantState(ctx.tenantId);
      const zone = { id: `dz-${crypto.randomBytes(4).toString('hex')}`, tenantId: ctx.tenantId, ...parsed };
      state.deliveryZones.push(zone);
      await store.saveTenantState(ctx.tenantId, state);
      res.status(201).json({ zone });
    } catch (err) { sendErr(res, err); }
  });

  return store;
}
