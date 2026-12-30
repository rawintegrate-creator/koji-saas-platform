import { z } from 'zod';

/**
 * KOJI Public Commerce & Multi-Tenant Storefront — Shared Types, State Machines & Pure Calculators
 * Adapted from patterns in medusajs/medusa (MIT), openshiporg/openfront-restaurant (MIT),
 * and JensLiu/restaurant-ordering-system-frontend.
 */

export type FulfillmentMode =
  | 'dine_in'
  | 'takeaway'
  | 'pickup'
  | 'delivery'
  | 'scheduled'
  | 'preorder';

export type PaymentProvider =
  | 'cash'
  | 'manual_transfer'
  | 'qris'
  | 'gateway_sandbox'
  | 'gateway_live';

export type CommercePaymentStatus =
  | 'Pending'
  | 'Processing'
  | 'Paid'
  | 'Failed'
  | 'Expired'
  | 'Cancelled'
  | 'Refunded';

export type CommerceFulfillmentStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Accepted'
  | 'Preparing'
  | 'Ready'
  | 'Out for Delivery'
  | 'Completed'
  | 'Cancelled'
  | 'Rejected';

// Strict fulfillment state machine (prevents invalid jumps like Pending -> Completed)
export const FULFILLMENT_TRANSITIONS: Record<CommerceFulfillmentStatus, CommerceFulfillmentStatus[]> = {
  Pending: ['Confirmed', 'Accepted', 'Cancelled', 'Rejected'],
  Confirmed: ['Accepted', 'Preparing', 'Cancelled', 'Rejected'],
  Accepted: ['Preparing', 'Cancelled', 'Rejected'],
  Preparing: ['Ready', 'Cancelled'],
  Ready: ['Out for Delivery', 'Completed', 'Cancelled'],
  'Out for Delivery': ['Completed', 'Cancelled'],
  Completed: [],
  Cancelled: [],
  Rejected: [],
};

export function canTransitionFulfillment(
  from: CommerceFulfillmentStatus,
  to: CommerceFulfillmentStatus
): boolean {
  if (from === to) return true;
  return (FULFILLMENT_TRANSITIONS[from] || []).includes(to);
}

// Strict payment state machine
export const PAYMENT_TRANSITIONS: Record<CommercePaymentStatus, CommercePaymentStatus[]> = {
  Pending: ['Processing', 'Paid', 'Failed', 'Expired', 'Cancelled'],
  Processing: ['Paid', 'Failed', 'Expired', 'Cancelled'],
  Paid: ['Refunded'],
  Failed: ['Pending', 'Processing', 'Cancelled'],
  Expired: [],
  Cancelled: [],
  Refunded: [],
};

export function canTransitionPayment(
  from: CommercePaymentStatus,
  to: CommercePaymentStatus
): boolean {
  if (from === to) return true;
  return (PAYMENT_TRANSITIONS[from] || []).includes(to);
}

export function mapFulfillmentToLegacyOpsStatus(
  status: CommerceFulfillmentStatus
): 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled' {
  switch (status) {
    case 'Pending':
    case 'Confirmed':
    case 'Accepted':
      return 'pending';
    case 'Preparing':
      return 'preparing';
    case 'Ready':
    case 'Out for Delivery':
      return 'ready';
    case 'Completed':
      return 'completed';
    case 'Cancelled':
    case 'Rejected':
      return 'cancelled';
  }
}

// ---------- Storefront Builder Structures ----------

export type StorefrontSectionType =
  | 'hero'
  | 'featured_menu'
  | 'catalog'
  | 'promotions'
  | 'story'
  | 'location_hours';

export interface StorefrontSection {
  id: string;
  type: StorefrontSectionType;
  enabled: boolean;
  title: string;
  subtitle?: string;
  ctaLabel?: string;
  body?: string;
}

export interface StorefrontDayHours {
  open: string; // HH:mm
  close: string; // HH:mm
  closed: boolean;
}

export interface StorefrontCommerceSettings {
  guestCheckoutEnabled: boolean;
  enabledModes: FulfillmentMode[];
  enabledPaymentMethods: PaymentProvider[];
  taxRatePct: number;
  serviceFeePct: number;
  minOrderIdr: number;
  currency: string;
  manualBankInfo?: string;
  qrisImageUrl?: string;
}

export interface StorefrontConfigSnapshot {
  tenantId: string;
  slug: string;
  versionNumber: number;
  status: 'draft' | 'published' | 'archived';
  branding: {
    brandName: string;
    tagline: string;
    primaryColor: string;
    logoUrl?: string;
    faviconUrl?: string;
    bannerUrl?: string;
    cuisineCategory: string;
    city: string;
    area: string;
    address: string;
    phone?: string;
  };
  seo: {
    metaTitle: string;
    metaDescription: string;
  };
  openingHours: {
    forceClosed: boolean;
    timezone: string;
    days: Record<string, StorefrontDayHours>; // mon..sun
  };
  sections: StorefrontSection[];
  commerceSettings: StorefrontCommerceSettings;
  isListedInDiscovery: boolean;
  isFeatured: boolean;
  updatedBy: string;
  updatedAt: string;
  publishedAt?: string | null;
}

// ---------- Single-Source-of-Truth Catalog Product Shape ----------

export interface CommerceOptionChoice {
  id: string;
  label: string;
  priceDeltaIdr: number;
}

export interface CommerceOptionGroup {
  id: string;
  name: string;
  required: boolean;
  maxSelect: number;
  choices: CommerceOptionChoice[];
}

export interface CommerceProductRecord {
  id: string;
  name: string;
  category: string;
  subcategory?: string;
  description: string;
  image?: string;
  priceIdr: number;
  compareAtPriceIdr?: number;
  available: boolean;
  stock?: number;
  isBundle?: boolean;
  tags?: string[];
  optionGroups: CommerceOptionGroup[];
  scheduleStart?: string; // HH:mm optional
  scheduleEnd?: string;   // HH:mm optional
}

export interface DeliveryZoneRecord {
  id: string;
  tenantId: string;
  name: string;
  maxDistanceKm: number;
  feeIdr: number;
  minOrderIdr: number;
  etaMinutes: number;
  isActive: boolean;
}

export interface VoucherRecord {
  id: string;
  tenantId: string;
  code: string;
  title: string;
  discountType: 'fixed' | 'percent';
  discountValue: number;
  maxDiscountIdr: number | null;
  minOrderIdr: number;
  usageLimit: number | null;
  usageCount: number;
  isPublic: boolean;
  isActive: boolean;
  expiresAt: string | null;
}

export interface CartLineItem {
  id: string;
  productId: string;
  productNameSnapshot: string;
  image?: string;
  unitPriceIdr: number;
  modifierDeltaIdr: number;
  selectedOptions: Array<{ groupId: string; groupName: string; choiceId: string; label: string; priceDeltaIdr: number }>;
  quantity: number;
  note: string;
  lineTotalIdr: number;
}

export interface CartRecord {
  id: string;
  tenantId: string;
  customerId: string | null;
  sessionToken: string;
  status: 'active' | 'converted' | 'abandoned' | 'expired';
  fulfillmentMode: FulfillmentMode;
  deliveryZoneId: string | null;
  tableCode: string | null;
  scheduledAt: string | null;
  voucherCode: string | null;
  notes: string;
  items: CartLineItem[];
  pricing: {
    currency: string;
    subtotalIdr: number;
    discountIdr: number;
    taxRatePct: number;
    taxIdr: number;
    serviceFeePct: number;
    serviceFeeIdr: number;
    deliveryFeeIdr: number;
    grandTotalIdr: number;
    appliedVoucherTitle?: string;
    voucherError?: string;
  };
  convertedOrderId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentEventRecord {
  id: string;
  tenantId: string;
  paymentId: string;
  eventKey: string;
  eventType: string;
  previousStatus: CommercePaymentStatus | null;
  nextStatus: CommercePaymentStatus | null;
  actor: string;
  note?: string;
  createdAt: string;
}

export interface PaymentAttemptRecord {
  id: string;
  tenantId: string;
  orderId: string;
  orderRef: string;
  cartId: string | null;
  provider: PaymentProvider;
  method: string;
  status: CommercePaymentStatus;
  amountIdr: number;
  refundedAmountIdr: number;
  currency: string;
  idempotencyKey: string;
  externalRef: string | null;
  isSandbox: boolean;
  expiresAt: string | null;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TenantCommerceEntitlements {
  storefront: boolean;
  discovery: boolean;
  guestCheckout: boolean;
  delivery: boolean;
  pickup: boolean;
  scheduledOrder: boolean;
  liveChat: boolean;
  loyalty: boolean;
  updatedBy: string;
  updatedAt: string;
}

export interface VoucherRedemptionRecord {
  id: string;
  tenantId: string;
  voucherId: string;
  code: string;
  orderId: string;
  customerId: string | null;
  discountIdr: number;
  redeemedAt: string;
}

export interface LoyaltyLedgerEntry {
  id: string;
  tenantId: string;
  customerId: string;
  orderId: string | null;
  pointsDelta: number;
  balanceAfter: number;
  reason: string;
  createdAt: string;
}

export interface OrderFeedbackRecord {
  id: string;
  tenantId: string;
  orderId: string;
  orderNumber: string;
  customerName: string;
  rating: number; // 1..5
  comment: string;
  createdAt: string;
}

export interface CommerceOrderTrackingRecord {
  orderId: string;
  orderNumber: string;
  trackingToken: string;
  tenantId: string;
  tenantSlug: string;
  fulfillmentMode: FulfillmentMode;
  fulfillmentStatus: CommerceFulfillmentStatus;
  paymentId: string;
  paymentStatus: CommercePaymentStatus;
  paymentProvider: PaymentProvider;
  isSandboxPayment: boolean;
  customerId: string | null;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  deliveryZoneName?: string;
  courierName?: string;
  etaMinutes?: number;
  proofOfDeliveryUrl?: string;
  tableCode?: string;
  scheduledAt?: string | null;
  notes: string;
  items: CartLineItem[]; // IMMUTABLE historical snapshot
  pricing: CartRecord['pricing'];
  timeline: Array<{ status: string; actor: string; note: string; ts: string }>;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerAddressRecord {
  id: string;
  tenantId: string;
  customerId: string;
  label: string;
  recipientName: string;
  recipientPhone: string;
  fullAddress: string;
  notes: string;
  isDefault: boolean;
  createdAt: string;
}

// ---------- Pure Server-Side Pricing & Opening-Hours Calculators (Unit-Testable) ----------

export function computeVoucherDiscount(
  subtotalIdr: number,
  voucher: VoucherRecord | null | undefined,
  nowMs = Date.now()
): { discountIdr: number; title?: string; error?: string } {
  if (!voucher) return { discountIdr: 0, error: 'Voucher code not found.' };
  if (!voucher.isActive) return { discountIdr: 0, error: 'Voucher is inactive.' };
  if (voucher.expiresAt && Date.parse(voucher.expiresAt) < nowMs) {
    return { discountIdr: 0, error: 'Voucher has expired.' };
  }
  if (voucher.usageLimit !== null && voucher.usageCount >= voucher.usageLimit) {
    return { discountIdr: 0, error: 'Voucher usage limit reached.' };
  }
  if (subtotalIdr < voucher.minOrderIdr) {
    return {
      discountIdr: 0,
      error: `Minimum order Rp ${voucher.minOrderIdr.toLocaleString('id-ID')} required.`,
    };
  }
  const raw =
    voucher.discountType === 'percent'
      ? Math.round((subtotalIdr * Math.min(100, Math.max(0, voucher.discountValue))) / 100)
      : Math.round(voucher.discountValue);
  const capped = voucher.maxDiscountIdr !== null ? Math.min(raw, voucher.maxDiscountIdr) : raw;
  return {
    discountIdr: Math.max(0, Math.min(subtotalIdr, capped)),
    title: voucher.title,
  };
}

export function computeCartPricing(params: {
  items: CartLineItem[];
  taxRatePct: number;
  serviceFeePct: number;
  deliveryFeeIdr: number;
  currency: string;
  voucher?: VoucherRecord | null;
  voucherRequested?: string | null;
  nowMs?: number;
}): CartRecord['pricing'] {
  const subtotalIdr = params.items.reduce((sum, i) => sum + Math.max(0, Math.round(i.lineTotalIdr)), 0);
  let discountIdr = 0;
  let appliedVoucherTitle: string | undefined;
  let voucherError: string | undefined;

  if (params.voucherRequested) {
    const res = computeVoucherDiscount(subtotalIdr, params.voucher, params.nowMs);
    discountIdr = res.discountIdr;
    appliedVoucherTitle = res.title;
    voucherError = res.error;
  }

  const netSubtotal = Math.max(0, subtotalIdr - discountIdr);
  const taxRatePct = Math.max(0, Math.min(30, Number(params.taxRatePct) || 0));
  const serviceFeePct = Math.max(0, Math.min(25, Number(params.serviceFeePct) || 0));
  const serviceFeeIdr = Math.round((netSubtotal * serviceFeePct) / 100);
  const taxIdr = Math.round(((netSubtotal + serviceFeeIdr) * taxRatePct) / 100);
  const deliveryFeeIdr = Math.max(0, Math.round(params.deliveryFeeIdr || 0));
  const grandTotalIdr = netSubtotal + serviceFeeIdr + taxIdr + deliveryFeeIdr;

  return {
    currency: params.currency || 'IDR',
    subtotalIdr,
    discountIdr,
    taxRatePct,
    taxIdr,
    serviceFeePct,
    serviceFeeIdr,
    deliveryFeeIdr,
    grandTotalIdr,
    appliedVoucherTitle,
    voucherError,
  };
}

export function isStoreOpenNow(
  openingHours: StorefrontConfigSnapshot['openingHours'],
  nowDate = new Date()
): boolean {
  if (openingHours.forceClosed) return false;
  const dayNames = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const dayKey = dayNames[nowDate.getDay()];
  const schedule = openingHours.days?.[dayKey];
  if (!schedule) return true;
  if (schedule.closed) return false;
  const hh = String(nowDate.getHours()).padStart(2, '0');
  const mm = String(nowDate.getMinutes()).padStart(2, '0');
  const cur = `${hh}:${mm}`;
  if (schedule.open <= schedule.close) {
    return cur >= schedule.open && cur <= schedule.close;
  }
  // Overnight schedule (e.g. 18:00 -> 02:00)
  return cur >= schedule.open || cur <= schedule.close;
}

// ---------- Zod Validation Schemas ----------

export const AddCartItemSchema = z.object({
  productId: z.string().min(1).max(120),
  quantity: z.number().int().min(1).max(99).default(1),
  selectedChoiceIds: z.array(z.string()).default([]),
  note: z.string().max(240).default(''),
});

export const UpdateCartItemSchema = z.object({
  quantity: z.number().int().min(0).max(99),
  note: z.string().max(240).optional(),
});

export const UpdateCartFulfillmentSchema = z.object({
  fulfillmentMode: z.enum(['dine_in', 'takeaway', 'pickup', 'delivery', 'scheduled', 'preorder']),
  deliveryZoneId: z.string().nullable().optional(),
  tableCode: z.string().max(40).nullable().optional(),
  scheduledAt: z.string().nullable().optional(),
  notes: z.string().max(300).optional(),
});

export const CheckoutCartSchema = z.object({
  customerName: z.string().min(2).max(100),
  customerPhone: z.string().min(5).max(32),
  deliveryAddress: z.string().max(300).default(''),
  paymentProvider: z.enum(['cash', 'manual_transfer', 'qris', 'gateway_sandbox', 'gateway_live']),
  idempotencyKey: z.string().min(6).max(120).optional(),
  notes: z.string().max(300).default(''),
});

export const VoucherCreateSchema = z.object({
  code: z.string().min(3).max(32).transform((v) => v.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '')),
  title: z.string().min(2).max(100),
  discountType: z.enum(['fixed', 'percent']),
  discountValue: z.number().positive().max(10_000_000),
  maxDiscountIdr: z.number().positive().nullable().optional(),
  minOrderIdr: z.number().min(0).default(0),
  usageLimit: z.number().int().positive().nullable().optional(),
  isPublic: z.boolean().default(true),
  isActive: z.boolean().default(true),
  expiresAt: z.string().nullable().optional(),
});

export const DeliveryZoneCreateSchema = z.object({
  name: z.string().min(2).max(80),
  maxDistanceKm: z.number().positive().max(200),
  feeIdr: z.number().min(0).max(5_000_000),
  minOrderIdr: z.number().min(0).default(0),
  etaMinutes: z.number().int().min(5).max(240),
  isActive: z.boolean().default(true),
});

export const StorefrontDraftUpdateSchema = z.object({
  branding: z.object({
    brandName: z.string().min(2).max(80),
    tagline: z.string().max(200).default(''),
    primaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
    logoUrl: z.string().max(400).optional(),
    faviconUrl: z.string().max(400).optional(),
    bannerUrl: z.string().max(400).optional(),
    cuisineCategory: z.string().min(2).max(60),
    city: z.string().max(60).default(''),
    area: z.string().max(60).default(''),
    address: z.string().max(240).default(''),
    phone: z.string().max(40).optional(),
  }),
  seo: z.object({
    metaTitle: z.string().max(120),
    metaDescription: z.string().max(260),
  }),
  openingHours: z.object({
    forceClosed: z.boolean(),
    timezone: z.string().max(60).default('Asia/Jakarta'),
    days: z.record(z.string(), z.object({
      open: z.string().regex(/^\d{2}:\d{2}$/),
      close: z.string().regex(/^\d{2}:\d{2}$/),
      closed: z.boolean(),
    })),
  }),
  sections: z.array(z.object({
    id: z.string().min(1).max(60),
    type: z.enum(['hero', 'featured_menu', 'catalog', 'promotions', 'story', 'location_hours']),
    enabled: z.boolean(),
    title: z.string().max(120),
    subtitle: z.string().max(240).optional(),
    ctaLabel: z.string().max(60).optional(),
    body: z.string().max(1000).optional(),
  })).min(1),
  commerceSettings: z.object({
    guestCheckoutEnabled: z.boolean(),
    enabledModes: z.array(z.enum(['dine_in', 'takeaway', 'pickup', 'delivery', 'scheduled', 'preorder'])).min(1),
    enabledPaymentMethods: z.array(z.enum(['cash', 'manual_transfer', 'qris', 'gateway_sandbox', 'gateway_live'])).min(1),
    taxRatePct: z.number().min(0).max(30),
    serviceFeePct: z.number().min(0).max(25),
    minOrderIdr: z.number().min(0),
    currency: z.string().default('IDR'),
    manualBankInfo: z.string().max(300).optional(),
    qrisImageUrl: z.string().max(400).optional(),
  }),
});
