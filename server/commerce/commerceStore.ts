import crypto from 'node:crypto';
import path from 'node:path';
import {
  readAuthoritativeStore,
  readTenantAuthoritativeStore,
  writeAuthoritativeStore,
  writeTenantAuthoritativeStore,
} from '../db/pgDocumentStore';
import type { ServerOrderRecord } from '../opsStore';
import { recordAuditEvent } from '../platform/auditLog';
import type { PlatformStore } from '../platform/platformStore';
import {
  canTransitionFulfillment,
  canTransitionPayment,
  computeCartPricing,
  isStoreOpenNow,
  mapFulfillmentToLegacyOpsStatus,
  type CartLineItem,
  type CartRecord,
  type CommerceFulfillmentStatus,
  type CommerceOrderTrackingRecord,
  type CommercePaymentStatus,
  type CommerceProductRecord,
  type CustomerAddressRecord,
  type DeliveryZoneRecord,
  type FulfillmentMode,
  type LoyaltyLedgerEntry,
  type OrderFeedbackRecord,
  type PaymentAttemptRecord,
  type PaymentEventRecord,
  type PaymentProvider,
  type StorefrontConfigSnapshot,
  type StorefrontDayHours,
  type TenantCommerceEntitlements,
  type VoucherRecord,
  type VoucherRedemptionRecord,
} from './commerceTypes';

export interface TenantCommerceState {
  draft: StorefrontConfigSnapshot | null;
  published: StorefrontConfigSnapshot | null;
  versions: StorefrontConfigSnapshot[];
  entitlements: TenantCommerceEntitlements;
  deliveryZones: DeliveryZoneRecord[];
  vouchers: VoucherRecord[];
  voucherRedemptions: VoucherRedemptionRecord[];
  carts: CartRecord[];
  orders: CommerceOrderTrackingRecord[];
  payments: PaymentAttemptRecord[];
  paymentEvents: PaymentEventRecord[];
  addresses: CustomerAddressRecord[];
  favorites: Record<string, string[]>; // customerId -> productId[]
  loyaltyLedger: LoyaltyLedgerEntry[];
  feedbacks: OrderFeedbackRecord[];
}

export interface DiscoveryEntry {
  tenantId: string;
  slug: string;
  brandName: string;
  tagline: string;
  cuisineCategory: string;
  city: string;
  area: string;
  primaryColor: string;
  logoUrl?: string;
  bannerUrl?: string;
  isPublished: boolean;
  isListedInDiscovery: boolean;
  isFeatured: boolean;
  isOpenNow: boolean;
  popularityScore: number;
  productTags: string[];
  updatedAt: string;
}

const DEFAULT_HOURS = (): Record<string, StorefrontDayHours> => ({
  mon: { open: '08:00', close: '22:00', closed: false },
  tue: { open: '08:00', close: '22:00', closed: false },
  wed: { open: '08:00', close: '22:00', closed: false },
  thu: { open: '08:00', close: '22:00', closed: false },
  fri: { open: '08:00', close: '23:00', closed: false },
  sat: { open: '08:00', close: '23:00', closed: false },
  sun: { open: '09:00', close: '21:00', closed: false },
});

export function defaultStorefrontSnapshot(
  tenantId: string,
  slug: string,
  name: string,
  status: 'draft' | 'published' = 'draft'
): StorefrontConfigSnapshot {
  const nowIso = new Date().toISOString();
  return {
    tenantId,
    slug,
    versionNumber: 1,
    status,
    branding: {
      brandName: name,
      tagline: 'Freshly crafted and served daily. Order directly online.',
      primaryColor: '#E85B19',
      cuisineCategory: 'Cafe & Coffee',
      city: '',
      area: '',
      address: '',
    },
    seo: {
      metaTitle: `${name} — Order Online`,
      metaDescription: `Browse the live menu and order directly from ${name}.`,
    },
    openingHours: {
      forceClosed: false,
      timezone: 'Asia/Jakarta',
      days: DEFAULT_HOURS(),
    },
    sections: [
      { id: 'sec-hero', type: 'hero', enabled: true, title: name, subtitle: 'Order directly for pickup, dine-in, or delivery.', ctaLabel: 'Browse Menu' },
      { id: 'sec-featured', type: 'featured_menu', enabled: true, title: 'Featured Favorites', subtitle: 'Hand-picked bestsellers from our kitchen.' },
      { id: 'sec-catalog', type: 'catalog', enabled: true, title: 'Full Menu', subtitle: 'Live availability directly linked to our POS & kitchen.' },
      { id: 'sec-promos', type: 'promotions', enabled: true, title: 'Offers & Vouchers', subtitle: 'Save more on direct orders.' },
      { id: 'sec-story', type: 'story', enabled: true, title: `About ${name}`, body: 'Direct ordering powered by KOJI Commerce.' },
      { id: 'sec-location', type: 'location_hours', enabled: true, title: 'Opening Hours & Location' },
    ],
    commerceSettings: {
      guestCheckoutEnabled: true,
      enabledModes: ['dine_in', 'takeaway', 'pickup', 'delivery', 'scheduled', 'preorder'],
      enabledPaymentMethods: ['cash', 'manual_transfer', 'qris', 'gateway_sandbox'],
      taxRatePct: 0,
      serviceFeePct: 0,
      minOrderIdr: 0,
      currency: 'IDR',
    },
    isListedInDiscovery: false,
    isFeatured: false,
    updatedBy: 'system',
    updatedAt: nowIso,
    publishedAt: status === 'published' ? nowIso : null,
  };
}

export function defaultCommerceEntitlements(): TenantCommerceEntitlements {
  return {
    storefront: true,
    discovery: true,
    guestCheckout: true,
    delivery: true,
    pickup: true,
    scheduledOrder: true,
    liveChat: true,
    loyalty: true,
    updatedBy: 'system',
    updatedAt: new Date().toISOString(),
  };
}

function emptyState(): TenantCommerceState {
  return {
    draft: null,
    published: null,
    versions: [],
    entitlements: defaultCommerceEntitlements(),
    deliveryZones: [],
    vouchers: [],
    voucherRedemptions: [],
    carts: [],
    orders: [],
    payments: [],
    paymentEvents: [],
    addresses: [],
    favorites: {},
    loyaltyLedger: [],
    feedbacks: [],
  };
}

export class CommerceStore {
  private readonly rootDir: string;
  private readonly commerceBaseFile: string;
  private readonly siteConfigBaseFile: string;
  private readonly opsOrdersBaseFile: string;
  private readonly discoveryFile: string;
  private readonly tenantLocks = new Map<string, Promise<void>>();

  constructor(rootDir: string) {
    this.rootDir = rootDir;
    this.commerceBaseFile = path.resolve(rootDir, 'data', 'commerce-state.json');
    this.siteConfigBaseFile = path.resolve(rootDir, 'data', 'site-config.json');
    this.opsOrdersBaseFile = path.resolve(rootDir, 'data', 'ops-orders.json');
    this.discoveryFile = path.resolve(rootDir, 'data', 'discovery-index.json');
  }

  /**
   * Serializes critical mutations (checkout + voucher redemption) per tenant to eliminate
   * TOCTOU concurrency race conditions on voucher usage limits.
   */
  async withTenantLock<T>(tenantId: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.tenantLocks.get(tenantId) || Promise.resolve();
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chained = prev.then(() => next);
    this.tenantLocks.set(tenantId, chained);
    await prev;
    try {
      return await fn();
    } finally {
      release();
      if (this.tenantLocks.get(tenantId) === chained) {
        this.tenantLocks.delete(tenantId);
      }
    }
  }

  async loadTenantState(tenantId: string): Promise<TenantCommerceState> {
    const raw = await readTenantAuthoritativeStore<Partial<TenantCommerceState> | null>(
      this.commerceBaseFile,
      tenantId,
      null
    );
    const base = emptyState();
    return {
      ...base,
      ...(raw || {}),
      entitlements: { ...base.entitlements, ...(raw?.entitlements || {}) },
      voucherRedemptions: Array.isArray(raw?.voucherRedemptions) ? raw.voucherRedemptions : [],
      loyaltyLedger: Array.isArray(raw?.loyaltyLedger) ? raw.loyaltyLedger : [],
      feedbacks: Array.isArray(raw?.feedbacks) ? raw.feedbacks : [],
    };
  }

  getCustomerLoyaltyBalance(state: TenantCommerceState, customerId: string): number {
    return state.loyaltyLedger
      .filter((l) => l.customerId === customerId)
      .reduce((sum, l) => sum + l.pointsDelta, 0);
  }

  /**
   * Idempotently awards loyalty points when a storefront order reaches `Completed`
   * and the tenant's `loyalty` entitlement is enabled. (1 point per Rp 10,000, min 1 pt).
   */
  creditOrderLoyaltyPointsIfEligible(
    state: TenantCommerceState,
    order: CommerceOrderTrackingRecord
  ): LoyaltyLedgerEntry | null {
    if (!state.entitlements.loyalty) return null;
    const customerKey = order.customerId || (order.customerPhone ? `phone:${order.customerPhone}` : null);
    if (!customerKey) return null;
    const reason = `order_completed:${order.orderNumber}`;
    if (state.loyaltyLedger.some((l) => l.orderId === order.orderId && l.reason === reason)) {
      return null; // strictly idempotent
    }
    const earned = Math.max(1, Math.floor((order.pricing.grandTotalIdr || 0) / 10000));
    const prevBal = this.getCustomerLoyaltyBalance(state, customerKey);
    const entry: LoyaltyLedgerEntry = {
      id: `loy-${crypto.randomBytes(5).toString('hex')}`,
      tenantId: order.tenantId,
      customerId: customerKey,
      orderId: order.orderId,
      pointsDelta: earned,
      balanceAfter: prevBal + earned,
      reason,
      createdAt: new Date().toISOString(),
    };
    state.loyaltyLedger.unshift(entry);
    return entry;
  }

  async getCommerceEntitlements(tenantId: string): Promise<TenantCommerceEntitlements> {
    const state = await this.loadTenantState(tenantId);
    return state.entitlements;
  }

  async updateCommerceEntitlements(
    tenantId: string,
    patch: Partial<Omit<TenantCommerceEntitlements, 'updatedBy' | 'updatedAt'>>,
    actorEmail: string
  ): Promise<TenantCommerceEntitlements> {
    return this.withTenantLock(tenantId, async () => {
      const state = await this.loadTenantState(tenantId);
      state.entitlements = {
        ...state.entitlements,
        ...patch,
        updatedBy: actorEmail,
        updatedAt: new Date().toISOString(),
      };
      await this.saveTenantState(tenantId, state);
      recordAuditEvent({
        actorUserId: actorEmail,
        actorRole: 'platform_owner',
        tenantId,
        action: 'platform.commerce_entitlements_updated',
        targetType: 'tenant_commerce_entitlements',
        targetId: tenantId,
        reason: JSON.stringify(patch),
      });
      return state.entitlements;
    });
  }

  async isLiveChatEnabled(tenantId: string): Promise<boolean> {
    const ent = await this.getCommerceEntitlements(tenantId);
    return ent.liveChat !== false;
  }

  async saveTenantState(tenantId: string, state: TenantCommerceState): Promise<void> {
    await writeTenantAuthoritativeStore(this.commerceBaseFile, tenantId, state);
  }

  /**
   * SINGLE SOURCE OF TRUTH: reads product catalog & option groups directly from the
   * tenant's existing `site-config.json` (which Back Office POS/KDS/Recipe edits).
   * Zero duplicate product table!
   */
  async readTenantCatalog(tenantId: string): Promise<CommerceProductRecord[]> {
    const cfg = await readTenantAuthoritativeStore<Record<string, unknown> | null>(
      this.siteConfigBaseFile,
      tenantId,
      null
    );
    if (!cfg || typeof cfg !== 'object') return [];

    const catalogObj = (cfg.catalog as Record<string, unknown>) || cfg;
    const rawProducts = Array.isArray(catalogObj.products)
      ? catalogObj.products
      : Array.isArray(cfg.products)
        ? cfg.products
        : [];
    const rawOptionGroups = Array.isArray(catalogObj.optionGroups)
      ? catalogObj.optionGroups
      : Array.isArray(cfg.optionGroups)
        ? cfg.optionGroups
        : [];

    const groupMap = new Map<string, CommerceProductRecord['optionGroups'][number]>();
    for (const g of rawOptionGroups as Array<Record<string, unknown>>) {
      if (!g || typeof g.id !== 'string') continue;
      const choices = Array.isArray(g.choices || g.options)
        ? ((g.choices || g.options) as Array<Record<string, unknown>>).map((c) => ({
            id: String(c.id || c.label || ''),
            label: String(c.label || c.name || ''),
            priceDeltaIdr: Number(c.priceDelta ?? c.priceDeltaIdr ?? 0) || 0,
          }))
        : [];
      groupMap.set(g.id, {
        id: g.id,
        name: String(g.name || g.label || 'Options'),
        required: Boolean(g.required),
        maxSelect: Math.max(1, Number(g.maxSelect || 1)),
        choices,
      });
    }

    return (rawProducts as Array<Record<string, unknown>>)
      .filter((p) => p && p.id && p.name)
      .map((p) => {
        const optionGroupIds = Array.isArray(p.optionGroupIds) ? (p.optionGroupIds as string[]) : [];
        const embeddedGroups = Array.isArray(p.optionGroups)
          ? (p.optionGroups as CommerceProductRecord['optionGroups'])
          : [];
        const resolvedGroups = embeddedGroups.length > 0
          ? embeddedGroups
          : optionGroupIds.map((gid) => groupMap.get(gid)).filter(Boolean) as CommerceProductRecord['optionGroups'];

        return {
          id: String(p.id),
          name: String(p.name),
          category: String(p.category || 'Menu'),
          subcategory: p.subcategory ? String(p.subcategory) : undefined,
          description: String(p.description || ''),
          image: p.image ? String(p.image) : undefined,
          priceIdr: Math.max(0, Math.round(Number(p.price ?? p.priceIdr ?? 0))),
          compareAtPriceIdr: p.compareAtPrice ? Math.round(Number(p.compareAtPrice)) : undefined,
          available: p.available !== false && p.isAvailable !== false,
          stock: typeof p.stock === 'number' ? p.stock : undefined,
          isBundle: Boolean(p.isBundle),
          tags: Array.isArray(p.tags) ? p.tags.map(String) : undefined,
          optionGroups: resolvedGroups,
          scheduleStart: p.scheduleStart ? String(p.scheduleStart) : undefined,
          scheduleEnd: p.scheduleEnd ? String(p.scheduleEnd) : undefined,
        };
      });
  }

  // ---------- Discovery Index (Global Public Metadata, Strictly Filtered) ----------
  private async readDiscoveryIndex(): Promise<Record<string, DiscoveryEntry>> {
    const raw = await readAuthoritativeStore<Record<string, DiscoveryEntry>>(this.discoveryFile, {});
    return raw && typeof raw === 'object' ? raw : {};
  }

  private async writeDiscoveryIndex(index: Record<string, DiscoveryEntry>): Promise<void> {
    await writeAuthoritativeStore(this.discoveryFile, index);
  }

  async syncDiscoveryEntry(tenantId: string, snapshot: StorefrontConfigSnapshot): Promise<void> {
    const index = await this.readDiscoveryIndex();
    const products = await this.readTenantCatalog(tenantId);
    const existing = index[tenantId];
    const tags = Array.from(
      new Set(products.flatMap((p) => [p.category, ...(p.tags || [])]).filter(Boolean))
    ).slice(0, 20);

    index[tenantId] = {
      tenantId,
      slug: snapshot.slug,
      brandName: snapshot.branding.brandName,
      tagline: snapshot.branding.tagline,
      cuisineCategory: snapshot.branding.cuisineCategory,
      city: snapshot.branding.city,
      area: snapshot.branding.area,
      primaryColor: snapshot.branding.primaryColor,
      logoUrl: snapshot.branding.logoUrl,
      bannerUrl: snapshot.branding.bannerUrl,
      isPublished: snapshot.status === 'published',
      isListedInDiscovery: existing?.isListedInDiscovery ?? snapshot.isListedInDiscovery,
      isFeatured: existing?.isFeatured ?? snapshot.isFeatured,
      isOpenNow: isStoreOpenNow(snapshot.openingHours),
      popularityScore: existing?.popularityScore ?? 10,
      productTags: tags,
      updatedAt: new Date().toISOString(),
    };
    await this.writeDiscoveryIndex(index);
  }

  async listPublicDiscoveryStores(
    platformStore: PlatformStore,
    filters: { q?: string; category?: string; city?: string; openNow?: boolean; featured?: boolean }
  ): Promise<DiscoveryEntry[]> {
    const [index, tenants] = await Promise.all([
      this.readDiscoveryIndex(),
      platformStore.listTenants(),
    ]);
    const activeTenantIds = new Set(
      tenants.filter((t) => t.status === 'active' || t.status === 'trial').map((t) => t.id)
    );

    const q = (filters.q || '').trim().toLowerCase();
    const category = (filters.category || '').trim().toLowerCase();
    const city = (filters.city || '').trim().toLowerCase();

    const rawMatches = Object.values(index)
      .filter((entry) => {
        // Hard security boundary: suspended/cancelled/unpublished/unlisted NEVER appear!
        if (!activeTenantIds.has(entry.tenantId)) return false;
        if (!entry.isPublished || !entry.isListedInDiscovery) return false;
        if (filters.featured && !entry.isFeatured) return false;
        if (filters.openNow && !entry.isOpenNow) return false;
        if (category && category !== 'all' && entry.cuisineCategory.toLowerCase() !== category) return false;
        if (city && city !== 'all' && entry.city.toLowerCase() !== city) return false;
        if (q) {
          const hay = [entry.brandName, entry.tagline, entry.cuisineCategory, entry.city, ...entry.productTags]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    // Backend enforcement: also verify Superadmin `discovery` & `storefront` entitlements per tenant
    const entitled: DiscoveryEntry[] = [];
    for (const entry of rawMatches) {
      const ent = await this.getCommerceEntitlements(entry.tenantId);
      if (ent.storefront && ent.discovery) {
        entitled.push(entry);
      }
    }

    return entitled.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || b.popularityScore - a.popularityScore);
  }

  async updateDiscoveryAdminFlags(
    tenantId: string,
    slug: string,
    brandName: string,
    patch: { isListedInDiscovery?: boolean; isFeatured?: boolean; popularityScore?: number }
  ): Promise<DiscoveryEntry> {
    const state = await this.loadTenantState(tenantId);
    const base = state.published || state.draft || defaultStorefrontSnapshot(tenantId, slug, brandName);
    if (patch.isListedInDiscovery !== undefined) {
      base.isListedInDiscovery = patch.isListedInDiscovery;
      if (state.published) state.published.isListedInDiscovery = patch.isListedInDiscovery;
      if (state.draft) state.draft.isListedInDiscovery = patch.isListedInDiscovery;
    }
    if (patch.isFeatured !== undefined) {
      base.isFeatured = patch.isFeatured;
      if (state.published) state.published.isFeatured = patch.isFeatured;
      if (state.draft) state.draft.isFeatured = patch.isFeatured;
    }
    await this.saveTenantState(tenantId, state);

    const index = await this.readDiscoveryIndex();
    const cur = index[tenantId] || {
      tenantId,
      slug,
      brandName: base.branding.brandName,
      tagline: base.branding.tagline,
      cuisineCategory: base.branding.cuisineCategory,
      city: base.branding.city,
      area: base.branding.area,
      primaryColor: base.branding.primaryColor,
      isPublished: Boolean(state.published),
      isListedInDiscovery: base.isListedInDiscovery,
      isFeatured: base.isFeatured,
      isOpenNow: isStoreOpenNow(base.openingHours),
      popularityScore: 10,
      productTags: [],
      updatedAt: new Date().toISOString(),
    };
    if (patch.isListedInDiscovery !== undefined) cur.isListedInDiscovery = patch.isListedInDiscovery;
    if (patch.isFeatured !== undefined) cur.isFeatured = patch.isFeatured;
    if (patch.popularityScore !== undefined) cur.popularityScore = patch.popularityScore;
    cur.isPublished = Boolean(state.published);
    cur.updatedAt = new Date().toISOString();
    index[tenantId] = cur;
    await this.writeDiscoveryIndex(index);
    return cur;
  }

  // ---------- Cart Pricing Recalculation (Authoritative Server-Side) ----------
  recomputeCart(cart: CartRecord, state: TenantCommerceState, snapshot: StorefrontConfigSnapshot): CartRecord {
    const voucher = cart.voucherCode
      ? state.vouchers.find((v) => v.code.toUpperCase() === cart.voucherCode!.toUpperCase())
      : null;

    let deliveryFeeIdr = 0;
    if (cart.fulfillmentMode === 'delivery') {
      const zone = cart.deliveryZoneId
        ? state.deliveryZones.find((z) => z.id === cart.deliveryZoneId && z.isActive)
        : state.deliveryZones.find((z) => z.isActive);
      if (zone) {
        cart.deliveryZoneId = zone.id;
        deliveryFeeIdr = zone.feeIdr;
      }
    }

    cart.pricing = computeCartPricing({
      items: cart.items,
      taxRatePct: snapshot.commerceSettings.taxRatePct,
      serviceFeePct: snapshot.commerceSettings.serviceFeePct,
      deliveryFeeIdr,
      currency: snapshot.commerceSettings.currency,
      voucher,
      voucherRequested: cart.voucherCode,
    });
    cart.updatedAt = new Date().toISOString();
    return cart;
  }

  // ---------- Push Order to Legacy POS / KDS (`ops-orders.json`) ----------
  async syncOrderToPosOps(
    tenantId: string,
    tracking: CommerceOrderTrackingRecord,
    opsPaymentStatus: ServerOrderRecord['paymentStatus']
  ): Promise<void> {
    const existing = await readTenantAuthoritativeStore<ServerOrderRecord[]>(
      this.opsOrdersBaseFile,
      tenantId,
      []
    );
    const list = Array.isArray(existing) ? [...existing] : [];
    const idx = list.findIndex((o) => o.id === tracking.orderId);

    const legacyType: ServerOrderRecord['orderType'] =
      tracking.fulfillmentMode === 'dine_in'
        ? 'Dine In'
        : tracking.fulfillmentMode === 'delivery'
          ? 'Delivery'
          : 'Takeaway';

    const rec: ServerOrderRecord = {
      id: tracking.orderId,
      orderNumber: tracking.orderNumber,
      userId: tracking.customerId || `guest-${tracking.orderNumber}`,
      customerName: tracking.customerName,
      customerPhone: tracking.customerPhone,
      orderType: legacyType,
      orderChannel: `Storefront (${tracking.fulfillmentMode})`,
      tableOrAddress:
        tracking.fulfillmentMode === 'dine_in'
          ? tracking.tableCode || 'Table'
          : tracking.deliveryAddress || tracking.fulfillmentMode,
      notes: tracking.notes,
      items: tracking.items.map((i) => ({
        productId: i.productId,
        name: i.productNameSnapshot,
        price: i.unitPriceIdr + i.modifierDeltaIdr,
        qty: i.quantity,
        variant: i.selectedOptions.map((o) => o.label).join(', ') || undefined,
        note: i.note || undefined,
      })),
      subtotal: tracking.pricing.subtotalIdr,
      discount: tracking.pricing.discountIdr,
      deliveryFee: tracking.pricing.deliveryFeeIdr,
      total: tracking.pricing.grandTotalIdr,
      paymentMethod: tracking.paymentProvider.toUpperCase(),
      paymentStatus: opsPaymentStatus,
      paymentRef: tracking.paymentId,
      memberId: tracking.customerId || '',
      status: mapFulfillmentToLegacyOpsStatus(tracking.fulfillmentStatus),
      posConfirmed: tracking.fulfillmentStatus !== 'Pending',
      createdAt: Date.parse(tracking.createdAt),
      updatedAt: Date.now(),
    };

    if (idx >= 0) list[idx] = { ...list[idx], ...rec };
    else list.unshift(rec);

    await writeTenantAuthoritativeStore(this.opsOrdersBaseFile, tenantId, list);
  }

  // ---------- Payment Transition Helper with Event Log ----------
  recordPaymentTransition(
    state: TenantCommerceState,
    payment: PaymentAttemptRecord,
    nextStatus: CommercePaymentStatus,
    eventKey: string,
    eventType: string,
    actor: string,
    note?: string
  ): { duplicate: boolean } {
    if (state.paymentEvents.some((e) => e.eventKey === eventKey)) {
      return { duplicate: true };
    }
    if (!canTransitionPayment(payment.status, nextStatus)) {
      throw Object.assign(
        new Error(`Invalid payment transition: ${payment.status} -> ${nextStatus}`),
        { statusCode: 409 }
      );
    }
    const prev = payment.status;
    payment.status = nextStatus;
    payment.updatedAt = new Date().toISOString();
    if (nextStatus === 'Paid' && !payment.paidAt) payment.paidAt = payment.updatedAt;

    state.paymentEvents.unshift({
      id: `pe-${crypto.randomBytes(6).toString('hex')}`,
      tenantId: payment.tenantId,
      paymentId: payment.id,
      eventKey,
      eventType,
      previousStatus: prev,
      nextStatus,
      actor,
      note,
      createdAt: payment.updatedAt,
    });

    const ord = state.orders.find((o) => o.orderId === payment.orderId);
    if (ord) {
      ord.paymentStatus = nextStatus;
      ord.updatedAt = payment.updatedAt;
      ord.timeline.push({
        status: `Payment: ${nextStatus}`,
        actor,
        note: note || eventType,
        ts: payment.updatedAt,
      });
      if (nextStatus === 'Paid' && ord.fulfillmentStatus === 'Pending') {
        ord.fulfillmentStatus = 'Confirmed';
        ord.timeline.push({
          status: 'Confirmed',
          actor: 'system',
          note: 'Payment verified — sent to kitchen/POS queue',
          ts: payment.updatedAt,
        });
      }
    }

    recordAuditEvent({
      actorUserId: actor,
      actorRole: 'commerce_payment',
      tenantId: payment.tenantId,
      action: `commerce.payment_${nextStatus.toLowerCase()}`,
      targetType: 'payment',
      targetId: payment.id,
      reason: `${prev} -> ${nextStatus} (${eventType})`,
    });

    return { duplicate: false };
  }

  // ---------- Fulfillment Transition Helper ----------
  transitionOrderFulfillment(
    state: TenantCommerceState,
    orderIdOrNum: string,
    nextStatus: CommerceFulfillmentStatus,
    actor: string,
    patch: { courierName?: string; etaMinutes?: number; proofOfDeliveryUrl?: string; note?: string }
  ): CommerceOrderTrackingRecord {
    const ord = state.orders.find((o) => o.orderId === orderIdOrNum || o.orderNumber === orderIdOrNum);
    if (!ord) {
      throw Object.assign(new Error('Order not found for this tenant.'), { statusCode: 404 });
    }
    if (!canTransitionFulfillment(ord.fulfillmentStatus, nextStatus)) {
      throw Object.assign(
        new Error(`Invalid fulfillment transition: ${ord.fulfillmentStatus} -> ${nextStatus}`),
        { statusCode: 409 }
      );
    }
    const prev = ord.fulfillmentStatus;
    ord.fulfillmentStatus = nextStatus;
    if (patch.courierName !== undefined) ord.courierName = patch.courierName;
    if (patch.etaMinutes !== undefined) ord.etaMinutes = patch.etaMinutes;
    if (patch.proofOfDeliveryUrl !== undefined) ord.proofOfDeliveryUrl = patch.proofOfDeliveryUrl;
    ord.updatedAt = new Date().toISOString();
    ord.timeline.push({
      status: nextStatus,
      actor,
      note: patch.note || `${prev} -> ${nextStatus}`,
      ts: ord.updatedAt,
    });
    return ord;
  }

  buildCartOptionsSnapshot(
    product: CommerceProductRecord,
    selectedChoiceIds: string[]
  ): {
    modifierDeltaIdr: number;
    selectedOptions: CartLineItem['selectedOptions'];
  } {
    const selectedSet = new Set(selectedChoiceIds);
    let modifierDeltaIdr = 0;
    const selectedOptions: CartLineItem['selectedOptions'] = [];

    for (const group of product.optionGroups) {
      const chosen = group.choices.filter((c) => selectedSet.has(c.id));
      if (group.required && chosen.length === 0) {
        throw Object.assign(
          new Error(`Option group "${group.name}" is required for ${product.name}.`),
          { statusCode: 400 }
        );
      }
      if (chosen.length > group.maxSelect) {
        throw Object.assign(
          new Error(`Too many choices selected for "${group.name}" (max ${group.maxSelect}).`),
          { statusCode: 400 }
        );
      }
      for (const c of chosen) {
        modifierDeltaIdr += c.priceDeltaIdr;
        selectedOptions.push({
          groupId: group.id,
          groupName: group.name,
          choiceId: c.id,
          label: c.label,
          priceDeltaIdr: c.priceDeltaIdr,
        });
      }
    }

    return { modifierDeltaIdr, selectedOptions };
  }

  findProductById(catalog: CommerceProductRecord[], productId: string): CommerceProductRecord | undefined {
    return catalog.find((p) => p.id === productId);
  }

  isProductScheduledAvailable(product: CommerceProductRecord, nowDate = new Date()): boolean {
    if (!product.available) return false;
    if (typeof product.stock === 'number' && product.stock <= 0) return false;
    if (product.scheduleStart && product.scheduleEnd) {
      const cur = `${String(nowDate.getHours()).padStart(2, '0')}:${String(nowDate.getMinutes()).padStart(2, '0')}`;
      return cur >= product.scheduleStart && cur <= product.scheduleEnd;
    }
    return true;
  }

  generateCartId(): string {
    return `crt-${crypto.randomBytes(8).toString('hex')}`;
  }

  generateOrderNumber(tenantSlug: string): string {
    const prefix = tenantSlug.replace(/[^a-z0-9]/gi, '').slice(0, 3).toUpperCase() || 'KJ';
    return `${prefix}-${Date.now().toString(36).slice(-4).toUpperCase()}${crypto.randomBytes(1).toString('hex').toUpperCase()}`;
  }

  createNewCart(tenantId: string, customerId: string | null, mode: FulfillmentMode = 'takeaway'): CartRecord {
    const nowIso = new Date().toISOString();
    return {
      id: this.generateCartId(),
      tenantId,
      customerId,
      sessionToken: crypto.randomBytes(16).toString('hex'),
      status: 'active',
      fulfillmentMode: mode,
      deliveryZoneId: null,
      tableCode: null,
      scheduledAt: null,
      voucherCode: null,
      notes: '',
      items: [],
      pricing: {
        currency: 'IDR',
        subtotalIdr: 0,
        discountIdr: 0,
        taxRatePct: 0,
        taxIdr: 0,
        serviceFeePct: 0,
        serviceFeeIdr: 0,
        deliveryFeeIdr: 0,
        grandTotalIdr: 0,
      },
      convertedOrderId: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  }
}
