import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import {
  readAuthoritativeStore,
  readTenantAuthoritativeStore,
  writeAuthoritativeStore,
  writeTenantAuthoritativeStore,
} from './db/pgDocumentStore';
import { getActiveRequestTenantId } from './platform/tenantAsyncContext';
import { broadcastLiveEvent } from './liveHub';
import type { ResolvedStaffCaller } from './staffAuth';

export async function readJsonSafe<T>(filePath: string, fallback: T): Promise<T> {
  const activeTenantId = getActiveRequestTenantId();
  if (activeTenantId) {
    return readTenantAuthoritativeStore<T>(filePath, activeTenantId, fallback);
  }
  return readAuthoritativeStore<T>(filePath, fallback);
}

export async function writeJsonAtomic(filePath: string, data: unknown): Promise<void> {
  const activeTenantId = getActiveRequestTenantId();
  if (activeTenantId) {
    await writeTenantAuthoritativeStore(filePath, activeTenantId, data);
    return;
  }
  await writeAuthoritativeStore(filePath, data);
}

export type ServerOrderStatus = 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled';
export type ServerPaymentStatus =
  | 'unpaid'
  | 'waiting_payment'
  | 'pending_verification'
  | 'paid'
  | 'refunded';

export interface ServerOrderItem {
  productId: string;
  name: string;
  price: number;
  qty: number;
  variant?: string;
  note?: string;
  color?: string;
  ice?: string;
  sugar?: string;
}

export interface ServerOrderRecord {
  id: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerPhone: string;
  orderType: 'Dine In' | 'Takeaway' | 'Delivery';
  orderChannel: string;
  tableOrAddress: string;
  notes: string;
  items: ServerOrderItem[];
  subtotal: number;
  discount: number;
  deliveryFee?: number;
  total: number;
  paymentMethod: string;
  paymentStatus: ServerPaymentStatus;
  paymentRef: string;
  memberId: string;
  status: ServerOrderStatus;
  posConfirmed: boolean;
  posConfirmedBy?: string;
  posConfirmedAt?: number;
  cashTendered?: number;
  changeAmount?: number;
  earnedPoints?: number;
  voucherUsed?: string;
  cancelReason?: string;
  pickupTime?: string;
  queueNumber?: string;
  branchId?: string;
  stockDecremented?: boolean;
  stockRestored?: boolean;
  loyaltyCredited?: boolean;
  loyaltyReversed?: boolean;
  cashbookPosted?: boolean;
  cashbookEntryId?: string;
  cashbookReversed?: boolean;
  bomDeducted?: boolean;
  bomRestored?: boolean;
  internalNotes?: Array<{
    id: string;
    orderId: string;
    senderUid: string;
    senderName: string;
    senderRole: string;
    text: string;
    createdAt: number;
  }>;
  paidAt?: number;
  refundedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface ServerGroupOrderItem {
  id: string;
  productId: string;
  name: string;
  image?: string;
  cupTint: string;
  unitPrice: number;
  quantity: number;
  participantName: string;
  iceLevel?: 'Normal Ice' | 'Less Ice' | 'No Ice' | 'Hot';
  sugarLevel?: 'Normal Sugar' | 'Less Sugar' | 'No Sugar';
  notes?: string;
}

export interface ServerGroupOrder {
  code: string;
  groupName: string;
  hostName: string;
  fulfillmentLabel: string;
  status: 'Open' | 'CheckedOut';
  orderId?: string;
  createdAt: number;
  items: ServerGroupOrderItem[];
}

const VALID_ORDER_STATUSES = new Set<ServerOrderStatus>([
  'pending',
  'preparing',
  'ready',
  'completed',
  'cancelled',
]);

const VALID_PAYMENT_STATUSES = new Set<ServerPaymentStatus>([
  'unpaid',
  'waiting_payment',
  'pending_verification',
  'paid',
  'refunded',
]);

const VALID_ORDER_TYPES = new Set<ServerOrderRecord['orderType']>([
  'Dine In',
  'Takeaway',
  'Delivery',
]);

const MAX_ORDERS_RETAINED = 1000;

function sanitizeShortText(value: unknown, maxLen: number, fallback = ''): string {
  const s = typeof value === 'string' ? value.trim() : '';
  return (s || fallback).slice(0, maxLen);
}

function clampMoney(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(100_000_000, Math.round(n));
}

function sanitizeOrderItem(raw: unknown, idx: number): ServerOrderItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const name = sanitizeShortText(obj.name, 100);
  if (!name) return null;
  const qty = Math.max(1, Math.min(99, Math.round(Number(obj.qty) || 1)));
  const price = clampMoney(obj.price);
  return {
    productId: sanitizeShortText(obj.productId, 80, `item-${idx}`),
    name,
    price,
    qty,
    variant: obj.variant ? sanitizeShortText(obj.variant, 120) : undefined,
    note: obj.note ? sanitizeShortText(obj.note, 200) : undefined,
    color: obj.color ? sanitizeShortText(obj.color, 20) : undefined,
    ice: obj.ice ? sanitizeShortText(obj.ice, 30) : undefined,
    sugar: obj.sugar ? sanitizeShortText(obj.sugar, 30) : undefined,
  };
}

function getStartOfDayMs(nowMs: number): number {
  const d = new Date(nowMs);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function createGroupOrderStore(rootDir: string) {
  const GROUP_ORDERS_FILE = path.resolve(rootDir, 'data', 'group-orders.json');

  async function readAllForTenant(tenantId?: string): Promise<Map<string, ServerGroupOrder>> {
    const effectiveTenant = tenantId || getActiveRequestTenantId();
    const raw = effectiveTenant
      ? await readTenantAuthoritativeStore<ServerGroupOrder[]>(GROUP_ORDERS_FILE, effectiveTenant, [])
      : await readJsonSafe<ServerGroupOrder[]>(GROUP_ORDERS_FILE, []);
    const map = new Map<string, ServerGroupOrder>();
    if (Array.isArray(raw)) {
      for (const entry of raw) {
        if (entry && typeof entry.code === 'string' && Array.isArray(entry.items)) {
          map.set(entry.code.toUpperCase(), entry);
        }
      }
    }
    return map;
  }

  async function saveAllForTenant(map: Map<string, ServerGroupOrder>, tenantId?: string): Promise<void> {
    const effectiveTenant = tenantId || getActiveRequestTenantId();
    const list = Array.from(map.values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 200);
    if (effectiveTenant) {
      await writeTenantAuthoritativeStore(GROUP_ORDERS_FILE, effectiveTenant, list);
    } else {
      await writeJsonAtomic(GROUP_ORDERS_FILE, list);
    }
  }

  return {
    readAllForTenant,
    saveAllForTenant,
    readAll: () => readAllForTenant(),
    saveAll: (map: Map<string, ServerGroupOrder>) => saveAllForTenant(map),
  };
}

export function registerOpsStoreRoutes(
  app: Express,
  rootDir: string,
  resolveStaffCaller: (req: Request) => Promise<ResolvedStaffCaller | null>,
  verifyCsrfForCookieMutation: (req: Request) => boolean
): void {
  const ORDERS_FILE = path.resolve(rootDir, 'data', 'ops-orders.json');
  const SITE_CONFIG_FILE = path.resolve(rootDir, 'data', 'site-config.json');
  const MEMBERS_FILE = path.resolve(rootDir, 'data', 'members.json');
  const ERP_STATE_FILE = path.resolve(rootDir, 'data', 'erp-state.json');
  const BACKOFFICE_STATE_FILE = path.resolve(rootDir, 'data', 'backoffice-state.json');

  let opsLockChain: Promise<void> = Promise.resolve();
  async function withOpsLock<T>(fn: () => Promise<T>): Promise<T> {
    const prev = opsLockChain;
    let release!: () => void;
    opsLockChain = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }

  function computeMemberTierServer(lifetimePoints: number): 'Seed' | 'Brew' | 'Roast' | 'Reserve' {
    if (lifetimePoints >= 300) return 'Reserve';
    if (lifetimePoints >= 150) return 'Roast';
    if (lifetimePoints >= 50) return 'Brew';
    return 'Seed';
  }

  async function applyMemberOrderLoyalty(params: {
    memberRef: string;
    pointsDelta: number;
    ordersDelta: number;
    spentDelta: number;
  }): Promise<boolean> {
    const ref = params.memberRef.trim();
    if (!ref || ref === 'KJ-GUEST') return false;
    const members = await readJsonSafe<Array<Record<string, unknown>>>(MEMBERS_FILE, []);
    if (!Array.isArray(members) || members.length === 0) return false;
    const idx = members.findIndex(
      (m) => String(m.id || '') === ref || String(m.memberCode || '') === ref
    );
    if (idx === -1) return false;
    const cur = members[idx];
    const nextPoints = Math.max(0, Math.round(Number(cur.points || 0)) + params.pointsDelta);
    const nextLifetime = Math.max(
      0,
      Math.round(Number(cur.lifetimePoints || 0)) + params.pointsDelta
    );
    const nextOrders = Math.max(0, Math.round(Number(cur.totalOrders || 0)) + params.ordersDelta);
    const nextSpent = Math.max(0, Math.round(Number(cur.totalSpent || 0)) + params.spentDelta);
    members[idx] = {
      ...cur,
      points: nextPoints,
      lifetimePoints: nextLifetime,
      tier: computeMemberTierServer(nextLifetime),
      totalOrders: nextOrders,
      totalSpent: nextSpent,
      updatedAt: Date.now(),
    };
    await writeJsonAtomic(MEMBERS_FILE, members);
    broadcastLiveEvent('members:updated', {
      action: params.pointsDelta >= 0 ? 'order_loyalty_credit' : 'order_loyalty_reversal',
      id: String(cur.id || ''),
      memberCode: String(cur.memberCode || ''),
      points: nextPoints,
      tier: computeMemberTierServer(nextLifetime),
    });
    return true;
  }

  async function readOrders(): Promise<ServerOrderRecord[]> {
    const list = await readJsonSafe<ServerOrderRecord[]>(ORDERS_FILE, []);
    return Array.isArray(list) ? list : [];
  }

  async function writeOrders(orders: ServerOrderRecord[]): Promise<void> {
    const sorted = [...orders]
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .slice(0, MAX_ORDERS_RETAINED);
    await writeJsonAtomic(ORDERS_FILE, sorted);
  }

  async function adjustStockInSiteConfig(
    items: ServerOrderItem[],
    direction: 'decrement' | 'restore'
  ): Promise<boolean> {
    const config = await readJsonSafe<Record<string, unknown> | null>(SITE_CONFIG_FILE, null);
    if (!config || typeof config !== 'object') return false;
    const catalog = config.catalog as { products?: Array<Record<string, unknown>> } | undefined;
    if (!catalog || !Array.isArray(catalog.products)) return false;

    const sign = direction === 'restore' ? 1 : -1;
    let changed = false;
    const updatedProducts = catalog.products.map((prod) => {
      if (typeof prod.stock !== 'number' || !Number.isFinite(prod.stock)) return prod;
      const prodId = String(prod.id || '').toLowerCase();
      const prodName = String(prod.name || '').toLowerCase();
      const orderedQty = items.reduce((sum, it) => {
        const matchId = prodId && it.productId.toLowerCase() === prodId;
        const matchName = prodName && it.name.toLowerCase() === prodName;
        return matchId || matchName ? sum + it.qty : sum;
      }, 0);
      if (orderedQty <= 0) return prod;
      const nextStock = Math.max(0, Math.round(prod.stock + sign * orderedQty));
      const nextAvailable =
        direction === 'restore'
          ? nextStock > 0
            ? true
            : prod.available !== false
          : nextStock === 0
          ? false
          : prod.available !== false;
      if (nextStock !== prod.stock || nextAvailable !== (prod.available !== false)) {
        changed = true;
        return {
          ...prod,
          stock: nextStock,
          available: nextAvailable,
        };
      }
      return prod;
    });

    if (!changed) return false;
    const nextConfig = {
      ...config,
      catalog: {
        ...catalog,
        products: updatedProducts,
      },
    };
    await writeJsonAtomic(SITE_CONFIG_FILE, nextConfig);
    return true;
  }

  async function syncOrderCashbook(
    order: ServerOrderRecord,
    mode: 'sale' | 'reversal',
    actor: string
  ): Promise<{ posted: boolean; entryId?: string }> {
    if (!order || order.total <= 0) return { posted: false };
    const erp = await readJsonSafe<Record<string, unknown>>(ERP_STATE_FILE, {});
    const entries: Array<Record<string, unknown>> = Array.isArray(erp.cashbookEntries)
      ? [...(erp.cashbookEntries as Array<Record<string, unknown>>)]
      : [];
    const dateKey = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);

    if (mode === 'sale') {
      const existing = entries.find(
        (e) => e.referenceType === 'pos_order' && e.referenceId === order.id
      );
      if (existing) return { posted: true, entryId: String(existing.id || `cb-pos-${order.id}`) };
      const entryId = `cb-pos-${order.id}`;
      entries.unshift({
        id: entryId,
        dateKey,
        type: 'in',
        category: 'sales_income',
        amount: order.total,
        description: `POS Sale ${order.orderNumber} (${order.paymentMethod} · ${order.customerName})`,
        referenceType: 'pos_order',
        referenceId: order.id,
        approvalStatus: 'approved',
        createdBy: actor,
        approvedBy: actor,
        createdAt: Date.now(),
      });
      await writeJsonAtomic(ERP_STATE_FILE, {
        ...erp,
        cashbookEntries: entries.slice(0, 3000),
        updatedAt: Date.now(),
      });
      broadcastLiveEvent('backoffice:updated', { collection: 'erp', ts: Date.now() });
      return { posted: true, entryId };
    }

    const existingRev = entries.find(
      (e) => e.referenceType === 'pos_order_refund' && e.referenceId === order.id
    );
    if (existingRev) return { posted: true, entryId: String(existingRev.id || `cb-rev-${order.id}`) };
    const revId = `cb-rev-${order.id}`;
    entries.unshift({
      id: revId,
      dateKey,
      type: 'out',
      category: 'reversal',
      amount: order.total,
      description: `POS Void/Refund ${order.orderNumber}${order.cancelReason ? ` — ${order.cancelReason}` : ''}`,
      referenceType: 'pos_order_refund',
      referenceId: order.id,
      reversalOfId: order.cashbookEntryId || `cb-pos-${order.id}`,
      approvalStatus: 'approved',
      createdBy: actor,
      approvedBy: actor,
      createdAt: Date.now(),
    });
    await writeJsonAtomic(ERP_STATE_FILE, {
      ...erp,
      cashbookEntries: entries.slice(0, 3000),
      updatedAt: Date.now(),
    });
    broadcastLiveEvent('backoffice:updated', { collection: 'erp', ts: Date.now() });
    return { posted: true, entryId: revId };
  }

  async function syncOrderRecipeBom(
    order: ServerOrderRecord,
    direction: 'decrement' | 'restore',
    actor: string
  ): Promise<boolean> {
    const state = await readJsonSafe<Record<string, unknown>>(BACKOFFICE_STATE_FILE, {});
    const warehouseItems = Array.isArray(state.warehouseItems)
      ? [...(state.warehouseItems as Array<Record<string, unknown>>)]
      : [];
    const recipes = Array.isArray(state.recipes)
      ? (state.recipes as Array<Record<string, unknown>>)
      : [];
    if (warehouseItems.length === 0 || recipes.length === 0) return false;

    const deltas = new Map<string, number>();
    for (const orderItem of order.items) {
      const pid = String(orderItem.productId || '').toLowerCase();
      const pname = String(orderItem.name || '').toLowerCase();
      const recipe = recipes.find((r) => {
        const rpId = String(r.productId || '').toLowerCase();
        const rpName = String(r.productName || '').toLowerCase();
        return (pid && rpId === pid) || (pname && rpName === pname);
      });
      if (!recipe || !Array.isArray(recipe.ingredients)) continue;
      for (const rawIng of recipe.ingredients as Array<Record<string, unknown>>) {
        const wId = String(rawIng.warehouseItemId || rawIng.itemId || '').trim();
        const qtyPerUnit = Number(rawIng.qty ?? rawIng.amount ?? rawIng.quantity ?? 0);
        if (!wId || !Number.isFinite(qtyPerUnit) || qtyPerUnit <= 0) continue;
        deltas.set(wId, (deltas.get(wId) || 0) + qtyPerUnit * orderItem.qty);
      }
    }
    if (deltas.size === 0) return false;

    const sign = direction === 'restore' ? 1 : -1;
    const now = Date.now();
    const newLogs: Array<Record<string, unknown>> = [];
    let changed = false;
    let idx = 0;

    const updatedItems = warehouseItems.map((item) => {
      const itemId = String(item.id || '').trim();
      const delta = deltas.get(itemId);
      if (!delta) return item;
      const stockKey = typeof item.stock === 'number' ? 'stock' : 'currentStock';
      const curStock = Number(item[stockKey] ?? 0);
      const nextStock = Math.max(0, Number((curStock + sign * delta).toFixed(3)));
      changed = true;
      idx += 1;
      newLogs.push({
        id: `inv-${now}-${idx}`,
        itemId,
        itemName: String(item.name || itemId),
        delta: Number((sign * delta).toFixed(3)),
        reason:
          direction === 'decrement'
            ? `POS BOM auto-deduct ${order.orderNumber}`
            : `POS BOM restore ${order.orderNumber}`,
        orderId: order.id,
        createdBy: actor,
        createdAt: now,
      });
      return {
        ...item,
        [stockKey]: nextStock,
        updatedAt: now,
      };
    });

    if (!changed) return false;
    const existingLogs = Array.isArray(state.inventoryLogs)
      ? (state.inventoryLogs as Array<Record<string, unknown>>)
      : [];
    await writeJsonAtomic(BACKOFFICE_STATE_FILE, {
      ...state,
      warehouseItems: updatedItems,
      inventoryLogs: [...newLogs, ...existingLogs].slice(0, 2000),
      updatedAt: now,
    });
    broadcastLiveEvent('backoffice:updated', { collection: 'warehouseItems', ts: now });
    return true;
  }

  // GET orders (staff gets full list; customer can query specific orderIds for live tracking)
  app.get('/api/ops/orders', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    const orders = await readOrders();

    if (caller) {
      res.json({ orders });
      return;
    }

    const rawIds = String(req.query.orderIds || '').trim();
    if (!rawIds) {
      res.status(401).json({ error: 'Login staf diperlukan untuk mengakses seluruh pesanan.' });
      return;
    }
    const idSet = new Set(
      rawIds
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 50)
    );
    const matched = orders
      .filter((o) => idSet.has(o.id) || idSet.has(o.orderNumber))
      .map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status,
        paymentStatus: o.paymentStatus,
        orderType: o.orderType,
        tableOrAddress: o.tableOrAddress,
        pickupTime: o.pickupTime,
        queueNumber: o.queueNumber,
        subtotal: o.subtotal,
        discount: o.discount,
        deliveryFee: o.deliveryFee,
        total: o.total,
        earnedPoints: o.earnedPoints,
        items: o.items,
        createdAt: o.createdAt,
        updatedAt: o.updatedAt,
      }));
    res.json({ orders: matched });
  });

  // POST new order (storefront checkout or authenticated POS kasir)
  app.post('/api/ops/orders', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    if (caller && !verifyCsrfForCookieMutation(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const items = rawItems
      .map((item, idx) => sanitizeOrderItem(item, idx))
      .filter((x): x is ServerOrderItem => x !== null)
      .slice(0, 80);

    if (items.length === 0) {
      res.status(400).json({ error: 'Pesanan minimal harus memiliki 1 item menu.' });
      return;
    }

    const id = sanitizeShortText(
      body.id || body.orderNumber,
      64,
      `KJ-${Date.now().toString(36).toUpperCase()}`
    ).replace(/[^A-Za-z0-9_-]/g, '');
    if (!id) {
      res.status(400).json({ error: 'ID pesanan tidak valid.' });
      return;
    }

    const orderTypeRaw = sanitizeShortText(body.orderType, 20, 'Dine In') as ServerOrderRecord['orderType'];
    const orderType = VALID_ORDER_TYPES.has(orderTypeRaw) ? orderTypeRaw : 'Dine In';

    const requestedStatus = sanitizeShortText(body.status, 24, 'pending') as ServerOrderStatus;
    const requestedPayStatus = sanitizeShortText(
      body.paymentStatus,
      24,
      'waiting_payment'
    ) as ServerPaymentStatus;

    // Only authenticated staff can submit pre-confirmed/completed/paid orders directly
    const status: ServerOrderStatus =
      caller && VALID_ORDER_STATUSES.has(requestedStatus) ? requestedStatus : 'pending';
    const canCreatePaid = Boolean(
      caller && (caller.role === 'owner' || caller.role === 'manager' || caller.role === 'kasir')
    );
    const paymentStatus: ServerPaymentStatus =
      caller && VALID_PAYMENT_STATUSES.has(requestedPayStatus)
        ? requestedPayStatus === 'paid' && !canCreatePaid
          ? 'waiting_payment'
          : requestedPayStatus === 'refunded'
            ? 'waiting_payment'
            : requestedPayStatus
        : 'waiting_payment';

    const computedSubtotal = items.reduce((sum, it) => sum + it.price * it.qty, 0);
    const subtotal = computedSubtotal > 0 ? computedSubtotal : clampMoney(body.subtotal);
    const discount = Math.min(subtotal, clampMoney(body.discount));
    const deliveryFee = clampMoney(body.deliveryFee);
    const total = Math.max(0, subtotal - discount + deliveryFee);
    const now = Date.now();
    const eligibleNet = Math.max(0, subtotal - discount);
    const serverEarnedPoints = eligibleNet > 0 ? Math.floor(eligibleNet / 5000) : 0;
    const isInitialPaid = paymentStatus === 'paid' && status !== 'cancelled';

    const generatedRef = `QRIS-${id}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const paymentRef = caller
      ? sanitizeShortText(body.paymentRef, 120, `POS-${id}`)
      : generatedRef;

    const outcome = await withOpsLock(async () => {
      const existingList = await readOrders();
      const existing = existingList.find((o) => o.id === id);
      if (existing) {
        return { duplicate: true as const, order: existing, stockChanged: false };
      }

      const record: ServerOrderRecord = {
        id,
        orderNumber: sanitizeShortText(body.orderNumber || id, 64, id),
        userId: sanitizeShortText(body.userId, 80, caller ? caller.account.id : 'storefront-customer'),
        customerName: sanitizeShortText(body.customerName, 80, 'Pelanggan Koji'),
        customerPhone: sanitizeShortText(body.customerPhone, 30, ''),
        orderType,
        orderChannel: sanitizeShortText(body.orderChannel, 40, caller ? 'POS Kasir' : 'QR Meja'),
        tableOrAddress: sanitizeShortText(body.tableOrAddress, 160, 'A01'),
        notes: sanitizeShortText(body.notes, 300, ''),
        items,
        subtotal,
        discount,
        deliveryFee: deliveryFee > 0 ? deliveryFee : undefined,
        total,
        paymentMethod: sanitizeShortText(body.paymentMethod, 40, 'QRIS'),
        paymentStatus,
        paymentRef,
        memberId: sanitizeShortText(body.memberId, 60, 'KJ-GUEST'),
        status,
        posConfirmed: Boolean(caller && (body.posConfirmed ?? true)),
        posConfirmedBy: caller ? caller.email : undefined,
        posConfirmedAt: caller ? now : undefined,
        cashTendered: caller && body.cashTendered !== undefined ? clampMoney(body.cashTendered) : undefined,
        changeAmount: caller && body.changeAmount !== undefined ? clampMoney(body.changeAmount) : undefined,
        earnedPoints: isInitialPaid ? serverEarnedPoints : 0,
        voucherUsed: body.voucherUsed ? sanitizeShortText(body.voucherUsed, 80) : undefined,
        pickupTime: body.pickupTime ? sanitizeShortText(body.pickupTime, 60) : undefined,
        queueNumber: body.queueNumber ? sanitizeShortText(body.queueNumber, 20) : undefined,
        branchId: body.branchId ? sanitizeShortText(body.branchId, 60) : undefined,
        stockDecremented: false,
        stockRestored: false,
        loyaltyCredited: false,
        loyaltyReversed: false,
        paidAt: isInitialPaid ? now : undefined,
        createdAt: typeof body.createdAt === 'number' && Number.isFinite(body.createdAt) ? body.createdAt : now,
        updatedAt: now,
      };

      const stockChanged = await adjustStockInSiteConfig(items, 'decrement').catch(() => false);
      record.stockDecremented = stockChanged;

      const bomChanged = await syncOrderRecipeBom(record, 'decrement', caller?.email || 'storefront').catch(
        () => false
      );
      record.bomDeducted = bomChanged;

      if (isInitialPaid) {
        const cb = await syncOrderCashbook(record, 'sale', caller?.email || 'pos-system').catch(() => ({
          posted: false as const,
          entryId: undefined,
        }));
        record.cashbookPosted = cb.posted;
        record.cashbookEntryId = cb.entryId;
      }

      if (isInitialPaid && record.memberId && record.memberId !== 'KJ-GUEST') {
        const credited = await applyMemberOrderLoyalty({
          memberRef: record.memberId,
          pointsDelta: serverEarnedPoints,
          ordersDelta: 1,
          spentDelta: record.total,
        }).catch(() => false);
        record.loyaltyCredited = credited;
      }

      existingList.unshift(record);
      await writeOrders(existingList);
      return { duplicate: false as const, order: record, stockChanged };
    });

    if (outcome.duplicate) {
      if (!caller) {
        res.status(409).json({ error: 'ID pesanan sudah terdaftar.' });
        return;
      }
      res.status(200).json({
        order: outcome.order,
        stockUpdated: false,
        duplicate: true,
      });
      return;
    }

    broadcastLiveEvent('orders:updated', { orderId: outcome.order.id, action: 'created' });
    if (outcome.stockChanged) {
      broadcastLiveEvent('site-config:updated', { reason: 'stock_decrement' });
    }

    res.status(201).json({ order: outcome.order, stockUpdated: outcome.stockChanged });
  });

  // PATCH order (staff updates any operational field; customer may confirm own pending QRIS ref)
  app.patch('/api/ops/orders/:id', async (req: Request, res: Response) => {
    const id = sanitizeShortText(req.params.id, 64);
    const body = (req.body || {}) as Record<string, unknown>;
    const caller = await resolveStaffCaller(req);

    if (caller && !verifyCsrfForCookieMutation(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }

    const patchResult = await withOpsLock(async () => {
      const orders = await readOrders();
      const idx = orders.findIndex((o) => o.id === id || o.orderNumber === id);
      if (idx === -1) {
        return { code: 404 as const, error: 'Pesanan tidak ditemukan.' };
      }
      const current = orders[idx];
      const now = Date.now();

      if (!caller) {
        const providedRef = sanitizeShortText(body.paymentRef, 120);
        const isPendingPayment =
          current.paymentStatus === 'waiting_payment' ||
          current.paymentStatus === 'unpaid' ||
          current.paymentStatus === 'pending_verification';
        if (!isPendingPayment || !providedRef || providedRef !== current.paymentRef) {
          return {
            code: 403 as const,
            error: 'Hanya staf terautentikasi yang dapat mengubah status pesanan ini.',
          };
        }

        const requestedPay = sanitizeShortText(body.paymentStatus, 24) as ServerPaymentStatus;
        if (
          requestedPay &&
          !['unpaid', 'waiting_payment', 'pending_verification'].includes(requestedPay)
        ) {
          return {
            code: 403 as const,
            error: 'Verifikasi lunas hanya dapat dilakukan oleh kasir/staf KOJI SPACE.',
          };
        }

        const nextStatus: ServerOrderStatus =
          body.status === 'cancelled' && current.status === 'pending'
            ? 'cancelled'
            : current.status;
        const nextPay: ServerPaymentStatus = requestedPay || current.paymentStatus;

        let stockRestored = Boolean(current.stockRestored);
        let stockChanged = false;
        let bomRestored = Boolean(current.bomRestored);
        if (nextStatus === 'cancelled' && current.stockDecremented && !stockRestored) {
          stockChanged = await adjustStockInSiteConfig(current.items, 'restore').catch(() => false);
          stockRestored = stockChanged || stockRestored;
        }
        if (nextStatus === 'cancelled' && current.bomDeducted && !bomRestored) {
          const okBom = await syncOrderRecipeBom(current, 'restore', 'customer-cancel').catch(() => false);
          bomRestored = okBom || bomRestored;
        }

        const updated: ServerOrderRecord = {
          ...current,
          paymentStatus: nextPay,
          status: nextStatus,
          stockRestored,
          bomRestored,
          updatedAt: now,
        };
        orders[idx] = updated;
        await writeOrders(orders);
        return { code: 200 as const, order: updated, action: 'payment_updated', stockChanged };
      }

      const nextStatusRaw = body.status ? (String(body.status) as ServerOrderStatus) : current.status;
      const nextPayRaw = body.paymentStatus
        ? (String(body.paymentStatus) as ServerPaymentStatus)
        : current.paymentStatus;

      if (!VALID_ORDER_STATUSES.has(nextStatusRaw)) {
        return { code: 400 as const, error: 'Status pesanan tidak valid.' };
      }
      if (!VALID_PAYMENT_STATUSES.has(nextPayRaw)) {
        return { code: 400 as const, error: 'Status pembayaran tidak valid.' };
      }

      const canProcessPayment =
        caller.role === 'owner' || caller.role === 'manager' || caller.role === 'kasir';
      const canRefundOrVoidPaid =
        caller.role === 'owner' || caller.role === 'manager';

      const isModifyingPaymentDetails =
        body.paymentMethod !== undefined ||
        body.cashTendered !== undefined ||
        body.changeAmount !== undefined;
      const isChangingPaymentStatus = nextPayRaw !== current.paymentStatus;
      const isCancellingPaidOrder =
        nextStatusRaw === 'cancelled' && current.paymentStatus === 'paid' && current.status !== 'cancelled';

      if (nextPayRaw === 'refunded' && current.paymentStatus !== 'refunded' && !canRefundOrVoidPaid) {
        return {
          code: 403 as const,
          error: 'Hanya Owner atau Manager yang dapat memproses refund atau void transaksi lunas.',
        };
      }
      if (isCancellingPaidOrder && !canRefundOrVoidPaid) {
        return {
          code: 403 as const,
          error: 'Hanya Owner atau Manager yang dapat membatalkan pesanan yang sudah lunas.',
        };
      }
      if ((isChangingPaymentStatus || isModifyingPaymentDetails) && !canProcessPayment) {
        return {
          code: 403 as const,
          error: 'Hanya Kasir, Manager, atau Owner yang dapat mengubah status atau detail pembayaran.',
        };
      }

      const confirmPos = Boolean(
        body.posConfirmed || current.posConfirmed || nextStatusRaw !== 'pending'
      );
      const isCancellingOrRefunding =
        nextStatusRaw === 'cancelled' || nextPayRaw === 'refunded';
      const isBecomingPaid =
        nextPayRaw === 'paid' && !isCancellingOrRefunding;

      let stockRestored = Boolean(current.stockRestored);
      let stockChanged = false;
      if (isCancellingOrRefunding && current.stockDecremented && !stockRestored) {
        stockChanged = await adjustStockInSiteConfig(current.items, 'restore').catch(() => false);
        stockRestored = true;
      }

      let earnedPoints = current.earnedPoints || 0;
      let loyaltyCredited = Boolean(current.loyaltyCredited);
      let loyaltyReversed = Boolean(current.loyaltyReversed);
      let cashbookPosted = Boolean(current.cashbookPosted);
      let cashbookEntryId = current.cashbookEntryId;
      let cashbookReversed = Boolean(current.cashbookReversed);
      let bomRestored = Boolean(current.bomRestored);
      let paidAt = current.paidAt;
      let refundedAt = current.refundedAt;

      const eligibleNet = Math.max(0, current.subtotal - current.discount);
      if (isBecomingPaid && !paidAt) {
        paidAt = now;
      }
      if (isBecomingPaid && !cashbookPosted && !cashbookReversed) {
        const cb = await syncOrderCashbook(current, 'sale', caller.email).catch(() => ({
          posted: false as const,
          entryId: undefined,
        }));
        cashbookPosted = cb.posted;
        cashbookEntryId = cb.entryId;
      }
      if (isBecomingPaid && !loyaltyCredited && !loyaltyReversed) {
        const computedPts = eligibleNet > 0 ? Math.floor(eligibleNet / 5000) : 0;
        earnedPoints = computedPts;
        if (current.memberId && current.memberId !== 'KJ-GUEST') {
          const ok = await applyMemberOrderLoyalty({
            memberRef: current.memberId,
            pointsDelta: computedPts,
            ordersDelta: 1,
            spentDelta: current.total,
          }).catch(() => false);
          loyaltyCredited = ok;
        }
      }
      if (isCancellingOrRefunding) {
        if (nextPayRaw === 'refunded' && !refundedAt) {
          refundedAt = now;
        }
        if (current.bomDeducted && !bomRestored) {
          const okBom = await syncOrderRecipeBom(current, 'restore', caller.email).catch(() => false);
          bomRestored = okBom || bomRestored;
        }
        if ((cashbookPosted || current.paymentStatus === 'paid') && !cashbookReversed) {
          const cbRev = await syncOrderCashbook(
            {
              ...current,
              cashbookEntryId,
              cancelReason:
                body.cancelReason !== undefined
                  ? sanitizeShortText(body.cancelReason, 240)
                  : current.cancelReason,
            },
            'reversal',
            caller.email
          ).catch(() => ({ posted: false as const, entryId: undefined }));
          if (cbRev.posted) cashbookReversed = true;
        }
        if (loyaltyCredited && !loyaltyReversed && current.memberId && current.memberId !== 'KJ-GUEST') {
          const ok = await applyMemberOrderLoyalty({
            memberRef: current.memberId,
            pointsDelta: -(current.earnedPoints || 0),
            ordersDelta: -1,
            spentDelta: -current.total,
          }).catch(() => false);
          if (ok) loyaltyReversed = true;
        }
      }

      const updated: ServerOrderRecord = {
        ...current,
        status: nextStatusRaw,
        paymentStatus: nextPayRaw,
        posConfirmed: confirmPos,
        posConfirmedBy: confirmPos ? current.posConfirmedBy || caller.email : undefined,
        posConfirmedAt: confirmPos ? current.posConfirmedAt || now : undefined,
        cancelReason:
          body.cancelReason !== undefined
            ? sanitizeShortText(body.cancelReason, 240)
            : current.cancelReason,
        paymentMethod:
          body.paymentMethod !== undefined
            ? sanitizeShortText(body.paymentMethod, 40, current.paymentMethod)
            : current.paymentMethod,
        cashTendered:
          body.cashTendered !== undefined ? clampMoney(body.cashTendered) : current.cashTendered,
        changeAmount:
          body.changeAmount !== undefined ? clampMoney(body.changeAmount) : current.changeAmount,
        earnedPoints,
        stockRestored,
        bomRestored,
        cashbookPosted,
        cashbookEntryId,
        cashbookReversed,
        loyaltyCredited,
        loyaltyReversed,
        paidAt,
        refundedAt,
        updatedAt: now,
      };

      orders[idx] = updated;
      await writeOrders(orders);
      return { code: 200 as const, order: updated, action: 'updated', stockChanged };
    });

    if (patchResult.code !== 200) {
      res.status(patchResult.code).json({ error: patchResult.error });
      return;
    }

    broadcastLiveEvent('orders:updated', { orderId: patchResult.order.id, action: patchResult.action });
    if (patchResult.stockChanged) {
      broadcastLiveEvent('site-config:updated', { reason: 'stock_restored' });
    }
    res.json({ order: patchResult.order });
  });

  // DELETE order (Owner / Manager only)
  app.delete('/api/ops/orders/:id', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan untuk menghapus pesanan.' });
      return;
    }
    if (caller.role !== 'owner' && caller.role !== 'manager') {
      res.status(403).json({ error: 'Hanya Owner atau Manager yang dapat menghapus pesanan.' });
      return;
    }
    if (!verifyCsrfForCookieMutation(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }

    const id = sanitizeShortText(req.params.id, 64);
    const deleted = await withOpsLock(async () => {
      const orders = await readOrders();
      const next = orders.filter((o) => o.id !== id && o.orderNumber !== id);
      if (next.length === orders.length) return false;
      await writeOrders(next);
      return true;
    });
    if (!deleted) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }
    broadcastLiveEvent('orders:updated', { orderId: id, action: 'deleted' });
    res.json({ ok: true });
  });

  // GET KDS internal staff notes (tenant-scoped, authenticated staff only)
  app.get('/api/ops/orders/:id/notes', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan untuk membaca catatan internal.' });
      return;
    }
    const id = sanitizeShortText(req.params.id, 64);
    const orders = await readOrders();
    const order = orders.find((o) => o.id === id || o.orderNumber === id);
    if (!order) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }
    res.json({ notes: Array.isArray(order.internalNotes) ? order.internalNotes : [] });
  });

  // POST KDS internal staff note (tenant-scoped, authenticated staff only + CSRF)
  app.post('/api/ops/orders/:id/notes', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan untuk menambah catatan internal.' });
      return;
    }
    if (!verifyCsrfForCookieMutation(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const text = sanitizeShortText((req.body || {}).text, 500);
    if (!text) {
      res.status(400).json({ error: 'Isi catatan internal tidak boleh kosong.' });
      return;
    }
    const id = sanitizeShortText(req.params.id, 64);

    const result = await withOpsLock(async () => {
      const orders = await readOrders();
      const idx = orders.findIndex((o) => o.id === id || o.orderNumber === id);
      if (idx === -1) return null;
      const target = orders[idx];
      const now = Date.now();
      const note = {
        id: `note-${now}-${crypto.randomBytes(3).toString('hex')}`,
        orderId: target.id,
        senderUid: caller.account.id,
        senderName: (caller.account.name || caller.email).trim().slice(0, 80),
        senderRole: caller.role,
        text,
        createdAt: now,
      };
      const existingNotes = Array.isArray(target.internalNotes) ? target.internalNotes : [];
      const nextNotes = [...existingNotes, note].slice(-100);
      orders[idx] = { ...target, internalNotes: nextNotes, updatedAt: now };
      await writeOrders(orders);
      return { orderId: target.id, note, notes: nextNotes };
    });

    if (!result) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }
    broadcastLiveEvent('orders:updated', { orderId: result.orderId, action: 'note_added' });
    res.status(201).json({ note: result.note, notes: result.notes });
  });

  // Daily Ops / Shift Closing Summary (Z-Report)
  app.get('/api/ops/summary', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan untuk melihat laporan shift.' });
      return;
    }

    const rawRange = Number(req.query.rangeDays || req.query.range || 1);
    const rangeDays = rawRange === 30 ? 30 : rawRange === 7 ? 7 : 1;
    const now = Date.now();
    const startMs = getStartOfDayMs(now) - (rangeDays - 1) * 86_400_000;

    const orders = await readOrders();
    const windowOrders = orders.filter((o) => (o.createdAt || 0) >= startMs);
    const refundedOrders = windowOrders.filter((o) => o.paymentStatus === 'refunded');
    const cancelledOrders = windowOrders.filter(
      (o) => o.status === 'cancelled' && o.paymentStatus !== 'refunded'
    );
    const activeValidOrders = windowOrders.filter(
      (o) => o.status !== 'cancelled' && o.paymentStatus !== 'refunded'
    );
    const paidOrders = activeValidOrders.filter((o) => o.paymentStatus === 'paid');
    const pendingOrders = activeValidOrders.filter(
      (o) =>
        o.status === 'pending' ||
        o.paymentStatus === 'waiting_payment' ||
        o.paymentStatus === 'pending_verification'
    );

    const revenue = paidOrders.reduce((sum, o) => sum + (o.total || 0), 0);
    const grossSubtotal = paidOrders.reduce((sum, o) => sum + (o.subtotal || 0), 0);
    const totalDiscount = paidOrders.reduce((sum, o) => sum + (o.discount || 0), 0);
    const refundedAmount = refundedOrders.reduce((sum, o) => sum + (o.total || 0), 0);
    const aov = paidOrders.length > 0 ? Math.round(revenue / paidOrders.length) : 0;

    const paymentMap = new Map<string, { method: string; count: number; total: number }>();
    const channelMap = new Map<string, { channel: string; count: number; total: number }>();
    const productMap = new Map<string, { name: string; qty: number; revenue: number }>();

    for (const o of paidOrders) {
      const pmKey = o.paymentMethod || 'QRIS';
      const pmCur = paymentMap.get(pmKey) || { method: pmKey, count: 0, total: 0 };
      pmCur.count += 1;
      pmCur.total += o.total || 0;
      paymentMap.set(pmKey, pmCur);

      const chKey = o.orderChannel || 'QR Meja';
      const chCur = channelMap.get(chKey) || { channel: chKey, count: 0, total: 0 };
      chCur.count += 1;
      chCur.total += o.total || 0;
      channelMap.set(chKey, chCur);

      for (const it of o.items) {
        const cur = productMap.get(it.name) || { name: it.name, qty: 0, revenue: 0 };
        cur.qty += it.qty;
        cur.revenue += it.price * it.qty;
        productMap.set(it.name, cur);
      }
    }

    const config = await readJsonSafe<Record<string, unknown> | null>(SITE_CONFIG_FILE, null);
    const catalogProducts =
      ((config?.catalog as { products?: Array<Record<string, unknown>> } | undefined)?.products) || [];
    const lowStockProducts = catalogProducts
      .filter((p) => {
        if (p.available === false) return true;
        return typeof p.stock === 'number' && p.stock <= 10;
      })
      .map((p) => ({
        id: String(p.id || ''),
        name: String(p.name || ''),
        stock: typeof p.stock === 'number' ? p.stock : null,
        available: p.available !== false,
      }))
      .slice(0, 12);

    res.json({
      rangeDays,
      generatedAt: now,
      generatedBy: caller.account.name,
      metrics: {
        revenue,
        grossSubtotal,
        totalDiscount,
        orderCount: windowOrders.length,
        paidCount: paidOrders.length,
        pendingCount: pendingOrders.length,
        cancelledCount: cancelledOrders.length,
        refundedCount: refundedOrders.length,
        refundedAmount,
        aov,
      },
      paymentBreakdown: Array.from(paymentMap.values()).sort((a, b) => b.total - a.total),
      channelBreakdown: Array.from(channelMap.values()).sort((a, b) => b.total - a.total),
      topProducts: Array.from(productMap.values())
        .sort((a, b) => b.qty - a.qty)
        .slice(0, 6),
      lowStockProducts,
    });
  });
}
