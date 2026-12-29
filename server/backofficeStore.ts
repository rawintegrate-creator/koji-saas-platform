import crypto from 'node:crypto';
import fs from 'node:fs/promises';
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
  refundedCount: number;
  refundedTotal: number;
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
  jobdeskTemplates: Array<Record<string, unknown>>;
  jobdeskSubmissions: Array<Record<string, unknown>>;
  outletIssues: Array<Record<string, unknown>>;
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
  | 'serviceRequests'
  | 'jobdeskTemplates'
  | 'jobdeskSubmissions'
  | 'outletIssues';

type WritableCollectionName = ArrayCollectionName | 'storeConfig';

const ALLOWED_COLLECTIONS = new Set<WritableCollectionName>([
  'warehouseItems',
  'recipes',
  'inventoryLogs',
  'attendanceRecords',
  'qrTables',
  'qrEntries',
  'serviceRequests',
  'jobdeskTemplates',
  'jobdeskSubmissions',
  'outletIssues',
  'storeConfig',
]);

const MANAGER_ONLY_COLLECTIONS = new Set<WritableCollectionName>([
  'storeConfig',
  'qrTables',
  'qrEntries',
  'recipes',
  'jobdeskTemplates',
  'attendanceRecords',
  'jobdeskSubmissions',
]);

const MAX_ARRAY_LENGTH = 2000;
const MAX_CASH_AMOUNT = 100_000_000;

const DEFAULT_JOBDESK_TEMPLATES: Array<Record<string, unknown>> = [
  // Opening - Barista
  { id: 'tpl-bar-open-1', role: 'barista', shiftType: 'opening', areaId: 'bar', title: 'Bersihkan & nyalakan mesin espresso, cek tekanan & suhu', requiresPhoto: true, required: true, active: true, sortOrder: 1 },
  { id: 'tpl-bar-open-2', role: 'barista', shiftType: 'opening', areaId: 'bar', title: 'Kalibrasi grind size & test shot espresso pagi', requiresPhoto: false, required: true, active: true, sortOrder: 2 },
  { id: 'tpl-bar-open-3', role: 'barista', shiftType: 'opening', areaId: 'bar', title: 'Lap meja bar, susun cup, sirup, susu, dan es batu siap pakai', requiresPhoto: true, required: true, active: true, sortOrder: 3 },
  // Opening - Runner / Kebersihan Outlet
  { id: 'tpl-run-open-1', role: 'runner', shiftType: 'opening', areaId: 'outdoor', title: 'Sapu & rapikan halaman depan / area outdoor garden', requiresPhoto: true, required: true, active: true, sortOrder: 1 },
  { id: 'tpl-run-open-2', role: 'runner', shiftType: 'opening', areaId: 'indoor', title: 'Sapu, pel lantai indoor & lap seluruh meja/kursi tamu', requiresPhoto: true, required: true, active: true, sortOrder: 2 },
  { id: 'tpl-run-open-3', role: 'runner', shiftType: 'opening', areaId: 'toilet_mushola', title: 'Cek kebersihan toilet & mushola, isi ulang tisu & sabun', requiresPhoto: true, required: true, active: true, sortOrder: 3 },
  { id: 'tpl-run-open-4', role: 'runner', shiftType: 'opening', areaId: 'kitchen', title: 'Rapikan area kitchen/prep & pastikan tempat sampah kosong', requiresPhoto: false, required: true, active: true, sortOrder: 4 },
  // Opening - Kasir
  { id: 'tpl-kas-open-1', role: 'kasir', shiftType: 'opening', areaId: 'kasir', title: 'Bersihkan meja kasir, layar POS, printer struk & cek kertas', requiresPhoto: true, required: true, active: true, sortOrder: 1 },
  { id: 'tpl-kas-open-2', role: 'kasir', shiftType: 'opening', areaId: 'kasir', title: 'Hitung modal awal uang kas & buka Shift Register di sistem', requiresPhoto: false, required: true, active: true, sortOrder: 2 },
  { id: 'tpl-kas-open-3', role: 'kasir', shiftType: 'opening', areaId: 'kasir', title: 'Cek QRIS meja, Wi-Fi tamu, dan putar playlist KOJILISTEN', requiresPhoto: false, required: true, active: true, sortOrder: 3 },
  // Mid-Shift
  { id: 'tpl-mid-1', role: 'barista', shiftType: 'mid', areaId: 'bar', title: 'Flushing group head, lap steamer wand & restock susu/es', requiresPhoto: false, required: true, active: true, sortOrder: 1 },
  { id: 'tpl-mid-2', role: 'runner', shiftType: 'mid', areaId: 'indoor', title: 'Clear up meja kotor, cek kebersihan halaman & toilet siang', requiresPhoto: true, required: true, active: true, sortOrder: 2 },
  { id: 'tpl-mid-3', role: 'kasir', shiftType: 'mid', areaId: 'kasir', title: 'Cek antrian Web-to-POS, permintaan meja & serah terima kas', requiresPhoto: false, required: true, active: true, sortOrder: 3 },
  // Closing
  { id: 'tpl-bar-close-1', role: 'barista', shiftType: 'closing', areaId: 'bar', title: 'Backflush mesin espresso, cuci grinder hopper & lap area bar', requiresPhoto: true, required: true, active: true, sortOrder: 1 },
  { id: 'tpl-run-close-1', role: 'runner', shiftType: 'closing', areaId: 'outdoor', title: 'Masukkan kursi outdoor/halaman & buang sampah ke TPS', requiresPhoto: true, required: true, active: true, sortOrder: 2 },
  { id: 'tpl-run-close-2', role: 'runner', shiftType: 'closing', areaId: 'indoor', title: 'Sapu/pel lantai indoor & matikan lampu/AC area tamu', requiresPhoto: true, required: true, active: true, sortOrder: 3 },
  { id: 'tpl-kas-close-1', role: 'kasir', shiftType: 'closing', areaId: 'kasir', title: 'Hitung kas fisik, tutup Shift Register & catat selisih bila ada', requiresPhoto: false, required: true, active: true, sortOrder: 4 },
  // Manager
  { id: 'tpl-mgr-open-1', role: 'manager', shiftType: 'opening', areaId: 'indoor', title: 'Review foto kebersihan opening semua area & verifikasi absen tim', requiresPhoto: false, required: true, active: true, sortOrder: 1 },
  { id: 'tpl-mgr-close-1', role: 'manager', shiftType: 'closing', areaId: 'kasir', title: 'Verifikasi laporan Z-Report, rekonsiliasi kas & cek stok kritis', requiresPhoto: false, required: true, active: true, sortOrder: 2 },
];

function createEmptyState(): ServerBackofficeState {
  return {
    warehouseItems: [],
    recipes: [],
    inventoryLogs: [],
    attendanceRecords: [],
    qrTables: [],
    qrEntries: [],
    serviceRequests: [],
    jobdeskTemplates: DEFAULT_JOBDESK_TEMPLATES,
    jobdeskSubmissions: [],
    outletIssues: [],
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
    jobdeskTemplates:
      Array.isArray(raw.jobdeskTemplates) && raw.jobdeskTemplates.length > 0
        ? raw.jobdeskTemplates
        : DEFAULT_JOBDESK_TEMPLATES,
    jobdeskSubmissions: Array.isArray(raw.jobdeskSubmissions) ? raw.jobdeskSubmissions : [],
    outletIssues: Array.isArray(raw.outletIssues) ? raw.outletIssues : [],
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
  let refundedCount = 0;
  let refundedTotal = 0;

  for (const ord of orders) {
    const ext = ord as ServerOrderRecord & { posConfirmedAt?: number };
    if (ord.paymentStatus === 'refunded') {
      const refTime = ord.refundedAt ?? ord.updatedAt ?? ord.createdAt;
      if (refTime >= shift.openedAt && refTime <= endTs) {
        refundedCount += 1;
        refundedTotal += Math.max(0, Math.round(Number(ord.total || 0)));
      }
      continue;
    }
    if (ord.status === 'cancelled') continue;
    if (ord.paymentStatus !== 'paid') continue;
    const txTime = ord.paidAt ?? ext.posConfirmedAt ?? ord.createdAt;
    if (txTime < shift.openedAt || txTime > endTs) continue;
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
    refundedCount,
    refundedTotal,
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

  // Safe append endpoint for Staff Attendance + Area Cleaning Proof Photos
  app.post('/api/backoffice/attendance', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan untuk menyimpan absensi.' });
      return;
    }

    const type = req.body?.type === 'clock_out' ? 'clock_out' : 'clock_in';
    const photoUrl = String(req.body?.photoUrl || '').trim().slice(0, 400);
    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    const distanceMeters = Math.max(0, Math.round(Number(req.body?.distanceMeters || 0)));
    const withinRadius = Boolean(req.body?.withinRadius);
    const dateKey = String(req.body?.dateKey || new Date().toISOString().slice(0, 10)).slice(0, 16);
    const notes = String(req.body?.notes || '').trim().slice(0, 300);
    const handoverNote = String(req.body?.handoverNote || '').trim().slice(0, 400);

    if (!photoUrl || (!photoUrl.startsWith('/uploads/') && !photoUrl.startsWith('data:image/'))) {
      res.status(400).json({ error: 'Foto selfie kehadiran wajib diunggah.' });
      return;
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      res.status(400).json({ error: 'Koordinat GPS tidak valid.' });
      return;
    }

    const rawCleaning: unknown[] = Array.isArray(req.body?.cleaningPhotos) ? req.body.cleaningPhotos : [];
    const session: 'masuk' | 'pulang' = type === 'clock_out' ? 'pulang' : 'masuk';
    const cleaningPhotos = rawCleaning
      .filter((item: unknown): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
      .slice(0, 10)
      .map((item: Record<string, unknown>) => ({
        areaId: String(item.areaId || 'other').trim().slice(0, 32),
        areaLabel: String(item.areaLabel || 'Area Outlet').trim().slice(0, 60),
        session: item.session === 'pulang' ? 'pulang' : item.session === 'masuk' ? 'masuk' : session,
        photoUrl: String(item.photoUrl || '').trim().slice(0, 400),
        note: String(item.note || '').trim().slice(0, 200),
        capturedAt: typeof item.capturedAt === 'number' ? item.capturedAt : Date.now(),
      }))
      .filter((p) => p.photoUrl.startsWith('/uploads/') || p.photoUrl.startsWith('data:image/'));

    const state = await readState();
    const now = Date.now();
    const record: Record<string, unknown> = {
      id: `att-${dateKey}-${caller.account.id.slice(0, 8)}-${now.toString(36)}`,
      staffUid: caller.account.id,
      staffEmail: caller.email,
      staffName: callerLabel(caller),
      staffRole: caller.role,
      type,
      photoUrl,
      lat,
      lng,
      distanceMeters,
      withinRadius,
      dateKey,
      notes,
      handoverNote,
      cleaningPhotos,
      verificationStatus: 'pending',
      createdAt: now,
    };

    state.attendanceRecords = [record, ...state.attendanceRecords].slice(0, 1000);
    state.updatedAt = now;
    await writeState(state);
    broadcastLiveEvent('backoffice:updated', { collection: 'attendanceRecords', action: 'created', id: record.id });
    res.status(201).json({ record });
  });

  // Owner/Manager verification for attendance & area cleaning photos
  app.patch('/api/backoffice/attendance/:id/verify', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan.' });
      return;
    }
    if (!isManagerOrOwner(caller.role)) {
      res.status(403).json({ error: 'Hanya Owner atau Manager yang dapat memverifikasi bukti kebersihan.' });
      return;
    }

    const id = String(req.params.id || '').trim();
    const status = req.body?.status === 'redo' ? 'redo' : 'verified';
    const note = String(req.body?.note || '').trim().slice(0, 240);

    const state = await readState();
    const idx = state.attendanceRecords.findIndex((r) => String(r.id) === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Catatan absensi tidak ditemukan.' });
      return;
    }
    const now = Date.now();
    const updated = {
      ...state.attendanceRecords[idx],
      verificationStatus: status,
      verificationNote: note,
      verifiedBy: callerLabel(caller),
      verifiedAt: now,
    };
    state.attendanceRecords[idx] = updated;
    state.updatedAt = now;
    await writeState(state);
    broadcastLiveEvent('backoffice:updated', { collection: 'attendanceRecords', action: 'verified', id });
    res.json({ record: updated });
  });

  // Submit or update daily role/shift jobdesk checklist
  app.post('/api/backoffice/checklists/submit', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan untuk mengirim checklist jobdesk.' });
      return;
    }

    const dateKey = String(req.body?.dateKey || new Date().toISOString().slice(0, 10)).slice(0, 16);
    const shiftType = ['opening', 'mid', 'closing'].includes(String(req.body?.shiftType))
      ? String(req.body?.shiftType)
      : 'opening';
    const targetRole = String(req.body?.targetRole || caller.role).trim().slice(0, 24);
    const notes = String(req.body?.notes || '').trim().slice(0, 400);
    const rawItems: unknown[] = Array.isArray(req.body?.items) ? req.body.items : [];
    if (rawItems.length === 0) {
      res.status(400).json({ error: 'Checklist minimal berisi 1 tugas.' });
      return;
    }

    const items = rawItems
      .filter((i: unknown): i is Record<string, unknown> => Boolean(i) && typeof i === 'object')
      .slice(0, 80)
      .map((i: Record<string, unknown>) => ({
        templateId: String(i.templateId || '').trim().slice(0, 64),
        title: String(i.title || '').trim().slice(0, 180),
        areaId: String(i.areaId || 'other').trim().slice(0, 32),
        checked: Boolean(i.checked),
        note: String(i.note || '').trim().slice(0, 200),
        photoUrl: String(i.photoUrl || '').trim().slice(0, 400),
      }));

    const checkedCount = items.filter((i) => i.checked).length;
    const completionRate = Math.round((checkedCount / items.length) * 100);
    const now = Date.now();

    const state = await readState();
    const record: Record<string, unknown> = {
      id: `chk-${dateKey}-${shiftType}-${caller.account.id.slice(0, 6)}-${now.toString(36)}`,
      dateKey,
      shiftType,
      targetRole,
      staffUid: caller.account.id,
      staffName: callerLabel(caller),
      staffRole: caller.role,
      items,
      checkedCount,
      totalCount: items.length,
      completionRate,
      notes,
      verificationStatus: 'pending',
      createdAt: now,
    };
    state.jobdeskSubmissions = [record, ...state.jobdeskSubmissions].slice(0, 1000);
    state.updatedAt = now;
    await writeState(state);
    broadcastLiveEvent('backoffice:updated', { collection: 'jobdeskSubmissions', action: 'submitted', id: record.id });
    res.status(201).json({ submission: record });
  });

  // Owner/Manager verification for checklist submission
  app.patch('/api/backoffice/checklists/:id/verify', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan.' });
      return;
    }
    if (!isManagerOrOwner(caller.role)) {
      res.status(403).json({ error: 'Hanya Owner atau Manager yang dapat memverifikasi checklist.' });
      return;
    }
    const id = String(req.params.id || '').trim();
    const status = req.body?.status === 'redo' ? 'redo' : 'verified';
    const note = String(req.body?.note || '').trim().slice(0, 240);

    const state = await readState();
    const idx = state.jobdeskSubmissions.findIndex((s) => String(s.id) === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data checklist tidak ditemukan.' });
      return;
    }
    const now = Date.now();
    const updated = {
      ...state.jobdeskSubmissions[idx],
      verificationStatus: status,
      verificationNote: note,
      verifiedBy: callerLabel(caller),
      verifiedAt: now,
    };
    state.jobdeskSubmissions[idx] = updated;
    state.updatedAt = now;
    await writeState(state);
    broadcastLiveEvent('backoffice:updated', { collection: 'jobdeskSubmissions', action: 'verified', id });
    res.json({ submission: updated });
  });

  // Facility / Equipment Maintenance Issue Log
  app.post('/api/backoffice/issues', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan untuk melaporkan kendala.' });
      return;
    }
    const title = String(req.body?.title || '').trim().slice(0, 120);
    if (title.length < 3) {
      res.status(400).json({ error: 'Judul laporan kendala minimal 3 karakter.' });
      return;
    }
    const areaId = String(req.body?.areaId || 'bar').trim().slice(0, 32);
    const severity = ['low', 'medium', 'high'].includes(String(req.body?.severity))
      ? String(req.body?.severity)
      : 'medium';
    const description = String(req.body?.description || '').trim().slice(0, 500);
    const photoUrl = String(req.body?.photoUrl || '').trim().slice(0, 400);

    const state = await readState();
    const now = Date.now();
    const issue: Record<string, unknown> = {
      id: `iss-${now.toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      title,
      areaId,
      severity,
      description,
      photoUrl: photoUrl.startsWith('/uploads/') || photoUrl.startsWith('data:image/') ? photoUrl : '',
      status: 'open',
      reportedBy: callerLabel(caller),
      reportedRole: caller.role,
      createdAt: now,
      updatedAt: now,
    };
    state.outletIssues = [issue, ...state.outletIssues].slice(0, 500);
    state.updatedAt = now;
    await writeState(state);
    broadcastLiveEvent('backoffice:updated', { collection: 'outletIssues', action: 'created', id: issue.id });
    res.status(201).json({ issue });
  });

  app.patch('/api/backoffice/issues/:id', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan.' });
      return;
    }
    if (!isManagerOrOwner(caller.role)) {
      res.status(403).json({ error: 'Hanya Owner atau Manager yang dapat memperbarui status kendala.' });
      return;
    }
    const id = String(req.params.id || '').trim();
    const status = ['open', 'in_progress', 'resolved'].includes(String(req.body?.status))
      ? String(req.body?.status)
      : null;
    if (!status) {
      res.status(400).json({ error: 'Status kendala tidak valid.' });
      return;
    }
    const resolutionNote = String(req.body?.resolutionNote || '').trim().slice(0, 300);

    const state = await readState();
    const idx = state.outletIssues.findIndex((i) => String(i.id) === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Laporan kendala tidak ditemukan.' });
      return;
    }
    const now = Date.now();
    const updated = {
      ...state.outletIssues[idx],
      status,
      resolutionNote,
      resolvedBy: status === 'resolved' ? callerLabel(caller) : state.outletIssues[idx].resolvedBy,
      resolvedAt: status === 'resolved' ? now : state.outletIssues[idx].resolvedAt,
      updatedAt: now,
    };
    state.outletIssues[idx] = updated;
    state.updatedAt = now;
    await writeState(state);
    broadcastLiveEvent('backoffice:updated', { collection: 'outletIssues', action: 'updated', id });
    res.json({ issue: updated });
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
    if ((name === 'warehouseItems' || name === 'inventoryLogs') && caller.role === 'runner') {
      res.status(403).json({ error: 'Role runner tidak memiliki izin untuk mengubah stok gudang.' });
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

    // Automatic idempotent POS Shift Close -> ERP Cashbook sales_income posting
    let cashbookEntryId: string | undefined;
    if (summary.totalSales > 0) {
      const ERP_FILE = path.resolve(rootDir, 'data', 'erp-state.json');
      try {
        const erpRaw = await readJsonSafe<Record<string, unknown> | null>(ERP_FILE, null);
        const erpObj: Record<string, unknown> =
          erpRaw && typeof erpRaw === 'object' && !Array.isArray(erpRaw)
            ? { ...erpRaw }
            : { cashbookEntries: [], auditLogs: [] };
        const entries = Array.isArray(erpObj.cashbookEntries)
          ? [...(erpObj.cashbookEntries as Array<Record<string, unknown>>)]
          : [];
        const existingEntry = entries.find(
          (e) => e.referenceType === 'pos_shift_close' && e.referenceId === closedShift.id
        );
        if (existingEntry) {
          cashbookEntryId = String(existingEntry.id || '');
        } else {
          cashbookEntryId = `cb-shift-${closedShift.id}`;
          const dateKey = new Date(now).toISOString().slice(0, 10);
          entries.unshift({
            id: cashbookEntryId,
            dateKey,
            type: 'in',
            category: 'sales_income',
            amount: summary.totalSales,
            description: `POS Shift Close Sales (${summary.orderCount} paid orders · Cash Rp ${summary.cashSales.toLocaleString('id-ID')}, QRIS Rp ${summary.qrisSales.toLocaleString('id-ID')})`,
            referenceType: 'pos_shift_close',
            referenceId: closedShift.id,
            approvalStatus: 'approved',
            createdBy: callerLabel(caller),
            approvedBy: callerLabel(caller),
            createdAt: now,
          });
          erpObj.cashbookEntries = entries.slice(0, 5000);
          erpObj.updatedAt = now;
          await writeJsonAtomic(ERP_FILE, erpObj);
        }
      } catch {
        // Non-fatal if ERP file unavailable; shift closure remains committed
      }
    }

    broadcastLiveEvent('shifts:updated', { action: 'closed', id: closedShift.id });
    res.json({ closedShift, cashbookEntryId: cashbookEntryId || null });
  });

  // Owner-only backup & recovery endpoints (JSON snapshot + SHA-256 integrity + pre-restore backup)
  const DATA_DIR = path.resolve(rootDir, 'data');
  const BACKUPS_DIR = path.resolve(DATA_DIR, 'backups');
  const BACKUP_FILE_MAP = {
    siteConfig: 'site-config.json',
    opsOrders: 'ops-orders.json',
    groupOrders: 'group-orders.json',
    members: 'members.json',
    backofficeState: 'backoffice-state.json',
    erpState: 'erp-state.json',
    knowledgeArticles: 'knowledge-articles.json',
    knowledgeLogs: 'knowledge-logs.json',
    notificationSettings: 'notification-settings.json',
    notificationHistory: 'notification-history.json',
    chatMessages: 'chat-messages.json',
  } as const;
  type BackupKey = keyof typeof BACKUP_FILE_MAP;
  const RESTORABLE_KEYS = new Set<BackupKey>([
    'siteConfig',
    'opsOrders',
    'groupOrders',
    'members',
    'backofficeState',
    'erpState',
    'knowledgeArticles',
    'notificationSettings',
    'chatMessages',
  ]);
  const ARRAY_BACKUP_KEYS = new Set<BackupKey>([
    'opsOrders',
    'groupOrders',
    'members',
    'knowledgeArticles',
    'knowledgeLogs',
    'notificationHistory',
  ]);

  function computeBackupChecksum(dataPayload: Record<string, unknown>): string {
    return crypto.createHash('sha256').update(JSON.stringify(dataPayload)).digest('hex');
  }

  async function collectBackupPayload(): Promise<Record<string, unknown>> {
    const out: Record<string, unknown> = {};
    for (const [key, filename] of Object.entries(BACKUP_FILE_MAP) as Array<[BackupKey, string]>) {
      const filePath = path.resolve(DATA_DIR, filename);
      const fallback = ARRAY_BACKUP_KEYS.has(key) ? [] : key === 'chatMessages' ? {} : null;
      out[key] = await readJsonSafe<unknown>(filePath, fallback);
    }
    const rawStaff = await readJsonSafe<Array<Record<string, unknown>>>(
      path.resolve(DATA_DIR, 'staff-accounts.json'),
      []
    );
    out.staffDirectory = Array.isArray(rawStaff)
      ? rawStaff.map(({ passwordHash: _hash, ...safe }) => safe)
      : [];
    return out;
  }

  app.get('/api/backoffice/backup/export', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login Owner diperlukan untuk mengekspor backup data server.' });
      return;
    }
    if (caller.role !== 'owner') {
      res.status(403).json({ error: 'Hanya Owner yang dapat mengekspor backup data server.' });
      return;
    }
    try {
      const data = await collectBackupPayload();
      const checksumSha256 = computeBackupChecksum(data);
      const exportedAt = new Date().toISOString();
      const payload = {
        version: 1,
        app: 'KOJI SPACE',
        exportedAt,
        exportedBy: callerLabel(caller),
        checksumSha256,
        data,
      };
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="koji-space-backup-${exportedAt.slice(0, 10)}.json"`
      );
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'Gagal membuat snapshot backup server.' });
    }
  });

  app.post('/api/backoffice/backup/restore', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login Owner diperlukan untuk memulihkan backup data server.' });
      return;
    }
    if (caller.role !== 'owner') {
      res.status(403).json({ error: 'Hanya Owner yang dapat memulihkan backup data server.' });
      return;
    }

    const incoming = req.body as {
      version?: number;
      checksumSha256?: string;
      data?: Record<string, unknown>;
    } | null;

    if (!incoming || typeof incoming !== 'object' || !incoming.data || typeof incoming.data !== 'object' || Array.isArray(incoming.data)) {
      res.status(400).json({ error: 'Format file backup tidak valid (objek data tidak ditemukan).' });
      return;
    }

    if (incoming.checksumSha256) {
      const actualChecksum = computeBackupChecksum(incoming.data);
      if (String(incoming.checksumSha256).trim().toLowerCase() !== actualChecksum) {
        res.status(400).json({ error: 'Checksum backup tidak cocok. File mungkin rusak atau telah dimodifikasi.' });
        return;
      }
    }

    try {
      await fs.mkdir(BACKUPS_DIR, { recursive: true });
      const currentData = await collectBackupPayload();
      const snapshotTs = new Date().toISOString().replace(/[:.]/g, '-');
      const snapshotName = `pre-restore-${snapshotTs}.json`;
      await writeJsonAtomic(path.resolve(BACKUPS_DIR, snapshotName), {
        version: 1,
        app: 'KOJI SPACE',
        exportedAt: new Date().toISOString(),
        exportedBy: `pre-restore by ${callerLabel(caller)}`,
        checksumSha256: computeBackupChecksum(currentData),
        data: currentData,
      });

      const restoredCollections: string[] = [];
      for (const key of RESTORABLE_KEYS) {
        if (!(key in incoming.data)) continue;
        const val = incoming.data[key];
        const filename = BACKUP_FILE_MAP[key];
        const targetPath = path.resolve(DATA_DIR, filename);

        if (ARRAY_BACKUP_KEYS.has(key)) {
          if (!Array.isArray(val)) continue;
          await writeJsonAtomic(targetPath, val);
          restoredCollections.push(key);
        } else if (val === null) {
          await fs.unlink(targetPath).catch(() => undefined);
          restoredCollections.push(key);
        } else if (typeof val === 'object' && !Array.isArray(val)) {
          const toWrite =
            key === 'backofficeState' ? normalizeState(val as Partial<ServerBackofficeState>) : val;
          await writeJsonAtomic(targetPath, toWrite);
          restoredCollections.push(key);
        }
      }

      broadcastLiveEvent('site-config:updated', { source: 'backup_restore' });
      broadcastLiveEvent('orders:updated', { action: 'backup_restore' });
      broadcastLiveEvent('members:updated', { action: 'backup_restore' });
      broadcastLiveEvent('backoffice:updated', { collection: 'all', action: 'backup_restore' });
      broadcastLiveEvent('shifts:updated', { action: 'backup_restore' });

      res.json({
        ok: true,
        restoredCollections,
        preRestoreSnapshot: snapshotName,
        restoredAt: new Date().toISOString(),
      });
    } catch {
      res.status(500).json({ error: 'Gagal memulihkan data dari backup.' });
    }
  });
}
