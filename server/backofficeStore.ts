import crypto from 'node:crypto';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import { broadcastLiveEvent } from './liveHub';
import { readJsonSafe, writeJsonAtomic, type ServerOrderRecord } from './opsStore';
import type { ResolvedStaffCaller } from './staffAuth';

export interface ServerCashMovement {
  id: string;
  type: 'in' | 'out';
  amount: number;
  reason: string;
  createdBy: string;
  createdAt: number;
}

export interface ServerShiftSummary {
  totalSales: number;
  cashSales: number;
  qrisSales: number;
  partnerSales: number;
  otherSales: number;
  orderCount: number;
  cashInTotal: number;
  cashOutTotal: number;
  expectedCash: number;
}

export interface ServerShiftRecord {
  id: string;
  status: 'open' | 'closed';
  openedAt: number;
  openedBy: string;
  openingCash: number;
  cashMovements: ServerCashMovement[];
  closedAt?: number;
  closedBy?: string;
  actualCash?: number;
  expectedCash?: number;
  discrepancy?: number;
  closingNote?: string;
  summary?: ServerShiftSummary;
}

export interface ServerBackofficeState {
  warehouseItems: Array<Record<string, unknown>>;
  recipes: Array<Record<string, unknown>>;
  inventoryLogs: Array<Record<string, unknown>>;
  attendanceRecords: Array<Record<string, unknown>>;
  qrTables: Array<Record<string, unknown>>;
  qrEntries: Array<Record<string, unknown>>;
  serviceRequests: Array<Record<string, unknown>>;
  storeConfig: Record<string, unknown> | null;
  shifts: ServerShiftRecord[];
  updatedAt: number;
}

type ArrayCollectionName =
  | 'warehouseItems'
  | 'recipes'
  | 'inventoryLogs'
  | 'attendanceRecords'
  | 'qrTables'
  | 'qrEntries'
  | 'serviceRequests';

type WritableCollectionName = ArrayCollectionName | 'storeConfig';

const ALLOWED_COLLECTIONS = new Set<WritableCollectionName>([
  'warehouseItems',
  'recipes',
  'inventoryLogs',
  'attendanceRecords',
  'qrTables',
  'qrEntries',
  'serviceRequests',
  'storeConfig',
]);

const MANAGER_ONLY_COLLECTIONS = new Set<WritableCollectionName>([
  'storeConfig',
  'qrTables',
  'qrEntries',
  'recipes',
]);

const MAX_ARRAY_LENGTH = 2000;
const MAX_CASH_AMOUNT = 100_000_000;

function createEmptyState(): ServerBackofficeState {
  return {
    warehouseItems: [],
    recipes: [],
    inventoryLogs: [],
    attendanceRecords: [],
    qrTables: [],
    qrEntries: [],
    serviceRequests: [],
    storeConfig: null,
    shifts: [],
    updatedAt: 0,
  };
}

function normalizeState(raw: Partial<ServerBackofficeState> | null): ServerBackofficeState {
  const empty = createEmptyState();
  if (!raw || typeof raw !== 'object') return empty;
  return {
    warehouseItems: Array.isArray(raw.warehouseItems) ? raw.warehouseItems : [],
    recipes: Array.isArray(raw.recipes) ? raw.recipes : [],
    inventoryLogs: Array.isArray(raw.inventoryLogs) ? raw.inventoryLogs : [],
    attendanceRecords: Array.isArray(raw.attendanceRecords) ? raw.attendanceRecords : [],
    qrTables: Array.isArray(raw.qrTables) ? raw.qrTables : [],
    qrEntries: Array.isArray(raw.qrEntries) ? raw.qrEntries : [],
    serviceRequests: Array.isArray(raw.serviceRequests) ? raw.serviceRequests : [],
    storeConfig:
      raw.storeConfig && typeof raw.storeConfig === 'object' && !Array.isArray(raw.storeConfig)
        ? (raw.storeConfig as Record<string, unknown>)
        : null,
    shifts: Array.isArray(raw.shifts) ? raw.shifts : [],
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : 0,
  };
}

function stripSensitiveStoreConfig(
  cfg: Record<string, unknown> | null
): Record<string, unknown> | null {
  if (!cfg) return null;
  const blockedKeyPattern = /secret|apikey|api_key|privatekey|serverkey|password|token/i;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(cfg)) {
    if (blockedKeyPattern.test(k)) continue;
    out[k] = v;
  }
  return out;
}

function canManageShifts(role: ResolvedStaffCaller['role']): boolean {
  return role === 'owner' || role === 'manager' || role === 'kasir';
}

function isManagerOrOwner(role: ResolvedStaffCaller['role']): boolean {
  return role === 'owner' || role === 'manager';
}

function callerLabel(caller: ResolvedStaffCaller): string {
  return caller.account?.name || caller.email || 'Staf';
}

function sanitizeAmount(raw: unknown): number | null {
  const n = Math.round(Number(raw));
  if (!Number.isFinite(n) || n < 0 || n > MAX_CASH_AMOUNT) return null;
  return n;
}

export function computeShiftSummary(
  shift: ServerShiftRecord,
  orders: ServerOrderRecord[],
  endTs: number = shift.closedAt ?? Date.now()
): ServerShiftSummary {
  let cashSales = 0;
  let qrisSales = 0;
  let partnerSales = 0;
  let otherSales = 0;
  let orderCount = 0;

  for (const ord of orders) {
    if (ord.status === 'cancelled') continue;
    if (ord.paymentStatus !== 'paid') continue;
    if (ord.createdAt < shift.openedAt || ord.createdAt > endTs) continue;
    const total = Math.max(0, Math.round(Number(ord.total || 0)));
    const method = String(ord.paymentMethod || '').toLowerCase();
    orderCount += 1;
    if (method.includes('tunai') || method.includes('cash')) {
      cashSales += total;
    } else if (method.includes('qris')) {
      qrisSales += total;
    } else if (
      method.includes('partner') ||
      method.includes('gofood') ||
      method.includes('grab') ||
      method.includes('shopee')
    ) {
      partnerSales += total;
    } else {
      otherSales += total;
    }
  }

  let cashInTotal = 0;
  let cashOutTotal = 0;
  for (const mv of shift.cashMovements || []) {
    const amt = Math.max(0, Math.round(Number(mv.amount || 0)));
    if (mv.type === 'in') cashInTotal += amt;
    else cashOutTotal += amt;
  }

  const totalSales = cashSales + qrisSales + partnerSales + otherSales;
  const expectedCash = Math.max(0, shift.openingCash + cashSales + cashInTotal - cashOutTotal);

  return {
    totalSales,
    cashSales,
    qrisSales,
    partnerSales,
    otherSales,
    orderCount,
    cashInTotal,
    cashOutTotal,
    expectedCash,
  };
}

export function registerBackofficeStoreRoutes(
  app: Express,
  rootDir: string,
  resolveStaffCaller: (req: Request) => Promise<ResolvedStaffCaller | null>,
  verifyStaffCsrf: (req: Request) => boolean
): void {
  const STATE_FILE = path.resolve(rootDir, 'data', 'backoffice-state.json');
  const ORDERS_FILE = path.resolve(rootDir, 'data', 'ops-orders.json');

  async function readState(): Promise<ServerBackofficeState> {
    const raw = await readJsonSafe<Partial<ServerBackofficeState> | null>(STATE_FILE, null);
    return normalizeState(raw);
  }

  async function writeState(state: ServerBackofficeState): Promise<void> {
    await writeJsonAtomic(STATE_FILE, state);
  }

  async function readOrders(): Promise<ServerOrderRecord[]> {
    const list = await readJsonSafe<ServerOrderRecord[]>(ORDERS_FILE, []);
    return Array.isArray(list) ? list : [];
  }

  // Public non-sensitive store config & QR directory for storefront / table QR landing
  app.get('/api/backoffice/public-config', async (_req: Request, res: Response) => {
    const state = await readState();
    res.json({
      storeConfig: stripSensitiveStoreConfig(state.storeConfig),
      qrTables: state.qrTables.filter((t) => t.isActive !== false),
      qrEntries: state.qrEntries.filter((e) => e.isActive !== false),
      updatedAt: state.updatedAt,
    });
  });

  // Public guest table service request (call waiter / tissue / bill / Wi-Fi help)
  app.post('/api/backoffice/service-requests', async (req: Request, res: Response) => {
    const tableCode = String(req.body?.tableCode || req.body?.tableName || '')
      .trim()
      .slice(0, 48);
    const category = String(req.body?.category || req.body?.type || 'bantuan')
      .trim()
      .slice(0, 48);
    const note = String(req.body?.note || '').trim().slice(0, 240);
    const customerName = String(req.body?.customerName || 'Tamu Meja').trim().slice(0, 64);

    if (!tableCode) {
      res.status(400).json({ error: 'Kode meja wajib diisi.' });
      return;
    }

    const state = await readState();
    const now = Date.now();
    const record: Record<string, unknown> = {
      id: `sr-${crypto.randomBytes(5).toString('hex')}`,
      tableCode,
      category,
      note,
      customerName,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };
    state.serviceRequests = [record, ...state.serviceRequests].slice(0, 500);
    state.updatedAt = now;
    await writeState(state);
    broadcastLiveEvent('backoffice:updated', { collection: 'serviceRequests', action: 'created' });
    res.status(201).json({ request: record });
  });

  // Staff-only full Back Office portal state
  app.get('/api/backoffice/state', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan untuk memuat data Back Office.' });
      return;
    }
    const [state, orders] = await Promise.all([readState(), readOrders()]);
    const activeShift = state.shifts.find((s) => s.status === 'open') || null;
    const activeShiftStats = activeShift ? computeShiftSummary(activeShift, orders) : null;
    res.json({
      state,
      activeShift,
      activeShiftStats,
    });
  });

  // Staff-only collection replacement (atomic JSON persistence per module)
  app.put('/api/backoffice/collection/:name', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan untuk menyimpan data Back Office.' });
      return;
    }
    const name = String(req.params.name || '').trim() as WritableCollectionName;
    if (!ALLOWED_COLLECTIONS.has(name)) {
      res.status(400).json({ error: 'Koleksi data tidak dikenal.' });
      return;
    }
    if (MANAGER_ONLY_COLLECTIONS.has(name) && !isManagerOrOwner(caller.role)) {
      res.status(403).json({ error: 'Hanya Owner atau Manager yang dapat mengubah pengaturan ini.' });
      return;
    }

    const state = await readState();
    const now = Date.now();

    if (name === 'storeConfig') {
      const value = req.body?.data;
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        res.status(400).json({ error: 'Format storeConfig tidak valid.' });
        return;
      }
      state.storeConfig = {
        ...(state.storeConfig || {}),
        ...(value as Record<string, unknown>),
        updatedAt: now,
        updatedBy: callerLabel(caller),
      };
    } else {
      const items = req.body?.data;
      if (!Array.isArray(items)) {
        res.status(400).json({ error: `Format ${name} harus berupa array.` });
        return;
      }
      if (items.length > MAX_ARRAY_LENGTH) {
        res.status(413).json({ error: `Jumlah item ${name} melebihi batas maksimal ${MAX_ARRAY_LENGTH}.` });
        return;
      }
      const cleanItems = items
        .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object' && !Array.isArray(item))
        .slice(0, MAX_ARRAY_LENGTH);
      state[name] = cleanItems;
    }

    state.updatedAt = now;
    await writeState(state);
    broadcastLiveEvent('backoffice:updated', { collection: name, updatedBy: callerLabel(caller) });
    if (name === 'storeConfig') {
      broadcastLiveEvent('site-config:updated', { source: 'backoffice' });
    }
    res.json({ ok: true, collection: name, updatedAt: now });
  });

  // Staff-only shift register list + live stats
  app.get('/api/backoffice/shifts', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan untuk melihat status shift kasir.' });
      return;
    }
    const [state, orders] = await Promise.all([readState(), readOrders()]);
    const activeShift = state.shifts.find((s) => s.status === 'open') || null;
    const activeShiftStats = activeShift ? computeShiftSummary(activeShift, orders) : null;
    const recentShifts = state.shifts
      .filter((s) => s.status === 'closed')
      .sort((a, b) => (b.closedAt || 0) - (a.closedAt || 0))
      .slice(0, 20);
    res.json({ activeShift, activeShiftStats, recentShifts });
  });

  // Open new shift register
  app.post('/api/backoffice/shifts/open', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan.' });
      return;
    }
    if (!canManageShifts(caller.role)) {
      res.status(403).json({ error: 'Hanya Owner, Manager, atau Kasir yang dapat membuka shift.' });
      return;
    }

    const openingCash = sanitizeAmount(req.body?.openingCash);
    if (openingCash === null) {
      res.status(400).json({ error: 'Modal awal kas harus berupa angka yang valid.' });
      return;
    }

    const state = await readState();
    const existingOpen = state.shifts.find((s) => s.status === 'open');
    if (existingOpen) {
      res.status(409).json({ error: 'Masih ada shift kasir yang aktif. Tutup shift terlebih dahulu.' });
      return;
    }

    const now = Date.now();
    const shift: ServerShiftRecord = {
      id: `SHF-${now.toString(36).toUpperCase()}`,
      status: 'open',
      openedAt: now,
      openedBy: callerLabel(caller),
      openingCash,
      cashMovements: [],
    };
    state.shifts = [shift, ...state.shifts].slice(0, 200);
    state.updatedAt = now;
    await writeState(state);

    const orders = await readOrders();
    const activeShiftStats = computeShiftSummary(shift, orders);
    broadcastLiveEvent('shifts:updated', { action: 'opened', id: shift.id });
    res.status(201).json({ activeShift: shift, activeShiftStats });
  });

  // Record petty cash movement (in / out) on open shift
  app.post('/api/backoffice/shifts/:id/cash-movement', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan.' });
      return;
    }
    if (!canManageShifts(caller.role)) {
      res.status(403).json({ error: 'Hanya Owner, Manager, atau Kasir yang dapat mencatat kas.' });
      return;
    }

    const shiftId = String(req.params.id || '').trim();
    const type = req.body?.type === 'in' ? 'in' : req.body?.type === 'out' ? 'out' : null;
    const amount = sanitizeAmount(req.body?.amount);
    const reason = String(req.body?.reason || '').trim().slice(0, 140);

    if (!type) {
      res.status(400).json({ error: 'Tipe arus kas harus "in" (masuk) atau "out" (keluar).' });
      return;
    }
    if (amount === null || amount <= 0) {
      res.status(400).json({ error: 'Nominal kas harus lebih dari 0.' });
      return;
    }
    if (reason.length < 2) {
      res.status(400).json({ error: 'Tulis alasan singkat untuk catatan kas ini.' });
      return;
    }

    const state = await readState();
    const idx = state.shifts.findIndex((s) => s.id === shiftId && s.status === 'open');
    if (idx === -1) {
      res.status(404).json({ error: 'Shift aktif tidak ditemukan.' });
      return;
    }

    const now = Date.now();
    const movement: ServerCashMovement = {
      id: `mv-${crypto.randomBytes(4).toString('hex')}`,
      type,
      amount,
      reason,
      createdBy: callerLabel(caller),
      createdAt: now,
    };
    const updated: ServerShiftRecord = {
      ...state.shifts[idx],
      cashMovements: [movement, ...(state.shifts[idx].cashMovements || [])].slice(0, 100),
    };
    state.shifts[idx] = updated;
    state.updatedAt = now;
    await writeState(state);

    const orders = await readOrders();
    const activeShiftStats = computeShiftSummary(updated, orders);
    broadcastLiveEvent('shifts:updated', { action: 'cash_movement', id: updated.id });
    res.json({ activeShift: updated, activeShiftStats, movement });
  });

  // Close open shift register & compute reconciliation summary
  app.post('/api/backoffice/shifts/:id/close', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan.' });
      return;
    }
    if (!canManageShifts(caller.role)) {
      res.status(403).json({ error: 'Hanya Owner, Manager, atau Kasir yang dapat menutup shift.' });
      return;
    }

    const shiftId = String(req.params.id || '').trim();
    const actualCash = sanitizeAmount(req.body?.actualCash);
    const closingNote = String(req.body?.closingNote || '').trim().slice(0, 240);
    if (actualCash === null) {
      res.status(400).json({ error: 'Nominal uang fisik di laci harus berupa angka valid.' });
      return;
    }

    const state = await readState();
    const idx = state.shifts.findIndex((s) => s.id === shiftId && s.status === 'open');
    if (idx === -1) {
      res.status(404).json({ error: 'Shift aktif tidak ditemukan.' });
      return;
    }

    const now = Date.now();
    const orders = await readOrders();
    const current = state.shifts[idx];
    const summary = computeShiftSummary(current, orders, now);
    const closedShift: ServerShiftRecord = {
      ...current,
      status: 'closed',
      closedAt: now,
      closedBy: callerLabel(caller),
      actualCash,
      expectedCash: summary.expectedCash,
      discrepancy: actualCash - summary.expectedCash,
      closingNote,
      summary,
    };

    state.shifts[idx] = closedShift;
    state.updatedAt = now;
    await writeState(state);
    broadcastLiveEvent('shifts:updated', { action: 'closed', id: closedShift.id });
    res.json({ closedShift });
  });
}
