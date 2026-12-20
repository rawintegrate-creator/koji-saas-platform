import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import { broadcastLiveEvent } from './liveHub';
import type { ResolvedStaffCaller } from './staffAuth';

export async function readJsonSafe<T>(filePath: string, fallback: T): Promise<T> {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

export async function writeJsonAtomic(filePath: string, data: unknown): Promise<void> {
  const dir = path.dirname(filePath);
  await fs.mkdir(dir, { recursive: true });
  const tmpPath = `${filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  const payload = JSON.stringify(data, null, 2);
  await fs.writeFile(tmpPath, payload, 'utf8');
  await fs.rename(tmpPath, filePath);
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

  async function readAll(): Promise<Map<string, ServerGroupOrder>> {
    const raw = await readJsonSafe<ServerGroupOrder[]>(GROUP_ORDERS_FILE, []);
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

  async function saveAll(map: Map<string, ServerGroupOrder>): Promise<void> {
    const list = Array.from(map.values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 200);
    await writeJsonAtomic(GROUP_ORDERS_FILE, list);
  }

  return { readAll, saveAll };
}

export function registerOpsStoreRoutes(
  app: Express,
  rootDir: string,
  resolveStaffCaller: (req: Request) => Promise<ResolvedStaffCaller | null>,
  verifyCsrfForCookieMutation: (req: Request) => boolean
): void {
  const ORDERS_FILE = path.resolve(rootDir, 'data', 'ops-orders.json');
  const SITE_CONFIG_FILE = path.resolve(rootDir, 'data', 'site-config.json');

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

  async function decrementStockInSiteConfig(items: ServerOrderItem[]): Promise<boolean> {
    const config = await readJsonSafe<Record<string, unknown> | null>(SITE_CONFIG_FILE, null);
    if (!config || typeof config !== 'object') return false;
    const catalog = config.catalog as { products?: Array<Record<string, unknown>> } | undefined;
    if (!catalog || !Array.isArray(catalog.products)) return false;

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
      const nextStock = Math.max(0, Math.round(prod.stock - orderedQty));
      if (nextStock !== prod.stock || (nextStock === 0 && prod.available !== false)) {
        changed = true;
        return {
          ...prod,
          stock: nextStock,
          available: nextStock === 0 ? false : prod.available !== false,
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
    const paymentStatus: ServerPaymentStatus =
      caller && VALID_PAYMENT_STATUSES.has(requestedPayStatus)
        ? requestedPayStatus
        : 'waiting_payment';

    const subtotal = clampMoney(body.subtotal);
    const discount = Math.min(subtotal, clampMoney(body.discount));
    const deliveryFee = clampMoney(body.deliveryFee);
    const total = Math.max(0, clampMoney(body.total ?? subtotal - discount + deliveryFee));
    const now = Date.now();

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
      paymentRef: sanitizeShortText(body.paymentRef, 120, `QRIS-${id}`),
      memberId: sanitizeShortText(body.memberId, 60, 'KJ-GUEST'),
      status,
      posConfirmed: Boolean(caller && (body.posConfirmed ?? true)),
      posConfirmedBy: caller ? caller.email : undefined,
      posConfirmedAt: caller ? now : undefined,
      cashTendered: caller && body.cashTendered !== undefined ? clampMoney(body.cashTendered) : undefined,
      changeAmount: caller && body.changeAmount !== undefined ? clampMoney(body.changeAmount) : undefined,
      earnedPoints: clampMoney(body.earnedPoints),
      voucherUsed: body.voucherUsed ? sanitizeShortText(body.voucherUsed, 80) : undefined,
      pickupTime: body.pickupTime ? sanitizeShortText(body.pickupTime, 60) : undefined,
      queueNumber: body.queueNumber ? sanitizeShortText(body.queueNumber, 20) : undefined,
      branchId: body.branchId ? sanitizeShortText(body.branchId, 60) : undefined,
      createdAt: typeof body.createdAt === 'number' && Number.isFinite(body.createdAt) ? body.createdAt : now,
      updatedAt: now,
    };

    const existingList = await readOrders();
    const existingIdx = existingList.findIndex((o) => o.id === id);
    if (existingIdx >= 0 && !caller) {
      res.status(409).json({ error: 'ID pesanan sudah terdaftar.' });
      return;
    }

    if (existingIdx >= 0) {
      existingList[existingIdx] = record;
    } else {
      existingList.unshift(record);
    }
    await writeOrders(existingList);

    const stockChanged = await decrementStockInSiteConfig(items).catch(() => false);
    broadcastLiveEvent('orders:updated', { orderId: record.id, action: 'created' });
    if (stockChanged) {
      broadcastLiveEvent('site-config:updated', { reason: 'stock_decrement' });
    }

    res.status(201).json({ order: record, stockUpdated: stockChanged });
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

    const orders = await readOrders();
    const idx = orders.findIndex((o) => o.id === id || o.orderNumber === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }
    const current = orders[idx];
    const now = Date.now();

    if (!caller) {
      const providedRef = sanitizeShortText(body.paymentRef, 120);
      const isPendingPayment =
        current.paymentStatus === 'waiting_payment' || current.paymentStatus === 'unpaid';
      if (!isPendingPayment || !providedRef || providedRef !== current.paymentRef) {
        res.status(403).json({ error: 'Hanya staf terautentikasi yang dapat mengubah status pesanan ini.' });
        return;
      }

      const nextPay = sanitizeShortText(body.paymentStatus, 24) as ServerPaymentStatus;
      if (!['paid', 'unpaid', 'waiting_payment', 'pending_verification'].includes(nextPay)) {
        res.status(400).json({ error: 'Status pembayaran tidak valid.' });
        return;
      }
      const nextStatus: ServerOrderStatus =
        body.status === 'cancelled'
          ? 'cancelled'
          : nextPay === 'paid'
          ? 'preparing'
          : current.status;

      const updated: ServerOrderRecord = {
        ...current,
        paymentStatus: nextPay,
        status: nextStatus,
        earnedPoints:
          body.earnedPoints !== undefined ? clampMoney(body.earnedPoints) : current.earnedPoints,
        updatedAt: now,
      };
      orders[idx] = updated;
      await writeOrders(orders);
      broadcastLiveEvent('orders:updated', { orderId: updated.id, action: 'payment_updated' });
      res.json({ order: updated });
      return;
    }

    const nextStatusRaw = body.status ? (String(body.status) as ServerOrderStatus) : current.status;
    const nextPayRaw = body.paymentStatus
      ? (String(body.paymentStatus) as ServerPaymentStatus)
      : current.paymentStatus;

    if (!VALID_ORDER_STATUSES.has(nextStatusRaw)) {
      res.status(400).json({ error: 'Status pesanan tidak valid.' });
      return;
    }
    if (!VALID_PAYMENT_STATUSES.has(nextPayRaw)) {
      res.status(400).json({ error: 'Status pembayaran tidak valid.' });
      return;
    }

    const confirmPos = Boolean(
      body.posConfirmed || current.posConfirmed || nextStatusRaw !== 'pending'
    );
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
      updatedAt: now,
    };

    orders[idx] = updated;
    await writeOrders(orders);
    broadcastLiveEvent('orders:updated', { orderId: updated.id, action: 'updated' });
    res.json({ order: updated });
  });

  // DELETE order (Owner / Manager only)
  app.delete('/api/ops/orders/:id', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    if (!caller || (caller.role !== 'owner' && caller.role !== 'manager')) {
      res.status(403).json({ error: 'Hanya Owner atau Manager yang dapat menghapus pesanan.' });
      return;
    }
    if (!verifyCsrfForCookieMutation(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }

    const id = sanitizeShortText(req.params.id, 64);
    const orders = await readOrders();
    const next = orders.filter((o) => o.id !== id && o.orderNumber !== id);
    if (next.length === orders.length) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }
    await writeOrders(next);
    broadcastLiveEvent('orders:updated', { orderId: id, action: 'deleted' });
    res.json({ ok: true });
  });

  // Daily Ops / Shift Closing Summary (Z-Report)
  app.get('/api/ops/summary', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan untuk melihat laporan shift.' });
      return;
    }

    const rawRange = Number(req.query.rangeDays || 1);
    const rangeDays = rawRange === 30 ? 30 : rawRange === 7 ? 7 : 1;
    const now = Date.now();
    const startMs = getStartOfDayMs(now) - (rangeDays - 1) * 86_400_000;

    const orders = await readOrders();
    const windowOrders = orders.filter((o) => (o.createdAt || 0) >= startMs);
    const activeValidOrders = windowOrders.filter((o) => o.status !== 'cancelled');
    const paidOrders = activeValidOrders.filter((o) => o.paymentStatus === 'paid');
    const pendingOrders = activeValidOrders.filter(
      (o) => o.status === 'pending' || o.paymentStatus === 'waiting_payment'
    );
    const cancelledOrders = windowOrders.filter((o) => o.status === 'cancelled');

    const revenue = paidOrders.reduce((sum, o) => sum + (o.total || 0), 0);
    const grossSubtotal = activeValidOrders.reduce((sum, o) => sum + (o.subtotal || 0), 0);
    const totalDiscount = activeValidOrders.reduce((sum, o) => sum + (o.discount || 0), 0);
    const aov = paidOrders.length > 0 ? Math.round(revenue / paidOrders.length) : 0;

    const paymentMap = new Map<string, { method: string; count: number; total: number }>();
    const channelMap = new Map<string, { channel: string; count: number; total: number }>();
    const productMap = new Map<string, { name: string; qty: number; revenue: number }>();

    for (const o of activeValidOrders) {
      const pmKey = o.paymentMethod || 'QRIS';
      const pmCur = paymentMap.get(pmKey) || { method: pmKey, count: 0, total: 0 };
      pmCur.count += 1;
      pmCur.total += o.paymentStatus === 'paid' ? o.total || 0 : 0;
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
