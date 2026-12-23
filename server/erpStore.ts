import crypto from 'node:crypto';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import { broadcastLiveEvent } from './liveHub';
import { readJsonSafe, writeJsonAtomic, type ServerOrderRecord } from './opsStore';
import type { ResolvedStaffCaller } from './staffAuth';

export interface ErpEmployeeProfile {
  staffId: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  division: string;
  employmentStatus: 'tetap' | 'kontrak' | 'part_time' | 'probation';
  joinDate: string;
  baseSalary: number;
  allowance: number;
  overtimeHourlyRate: number;
  bankName: string;
  bankAccount: string;
  notes: string;
  updatedAt: number;
}

export interface ErpShiftSchedule {
  id: string;
  dateKey: string;
  staffId: string;
  staffName: string;
  role: string;
  shiftType: 'opening' | 'mid' | 'closing' | 'off';
  startTime: string;
  endTime: string;
  branchId: string;
  status: 'scheduled' | 'swap_requested' | 'swapped' | 'cancelled';
  swapTargetStaffId?: string;
  swapTargetStaffName?: string;
  swapReason?: string;
  swapStatus?: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  reviewedAt?: number;
  createdBy: string;
  createdAt: number;
}

export interface ErpPayrollSlip {
  id: string;
  periodKey: string; // YYYY-MM
  staffId: string;
  staffName: string;
  role: string;
  attendanceDays: number;
  lateCount: number;
  absentCount: number;
  disciplineScore: number; // Informational indicator only — NOT auto-deducted
  baseSalary: number;
  allowance: number;
  overtimeHours: number;
  overtimePay: number;
  deductionAmount: number;
  deductionReason: string;
  netSalary: number;
  status: 'draft' | 'approved' | 'paid';
  cashbookEntryId?: string;
  approvedBy?: string;
  approvedAt?: number;
  paidBy?: string;
  paidAt?: number;
  createdAt: number;
}

export interface ErpDailyStockCheckItem {
  itemId: string;
  itemName: string;
  unit: string;
  systemQty: number;
  actualWeight: number;
  wasteQty: number;
  transferQty: number;
  variance: number;
  photoUrl: string;
  note: string;
}

export interface ErpDailyStockCheck {
  id: string;
  dateKey: string;
  session: 'opening' | 'closing';
  branchId: string;
  staffId: string;
  staffName: string;
  staffRole: string;
  items: ErpDailyStockCheckItem[];
  notes: string;
  status: 'submitted' | 'audited';
  auditId?: string;
  createdAt: number;
}

export interface ErpManagementAuditItem {
  itemId: string;
  itemName: string;
  unit: string;
  unitCost: number;
  systemQty: number;
  blindActualQty: number;
  teamReportedQty: number | null;
  varianceVsSystem: number;
  varianceVsTeam: number | null;
  varianceCost: number;
}

export interface ErpManagementAudit {
  id: string;
  stockCheckId?: string;
  dateKey: string;
  session: 'opening' | 'closing' | 'spot';
  branchId: string;
  auditorId: string;
  auditorName: string;
  items: ErpManagementAuditItem[];
  totalVarianceCost: number;
  notes: string;
  status: 'pending_review' | 'approved' | 'rejected';
  reviewedBy?: string;
  reviewedAt?: number;
  reviewNote?: string;
  appliedToInventory: boolean;
  createdAt: number;
}

export interface ErpCentralWarehouseItem {
  id: string;
  name: string;
  sku: string;
  category: string;
  unit: string;
  stock: number;
  minStock: number;
  unitCost: number;
  updatedAt: number;
}

export interface ErpStockTransfer {
  id: string;
  requestNumber: string;
  branchId: string;
  items: Array<{ itemId: string; itemName: string; unit: string; requestedQty: number; shippedQty: number; receivedQty: number }>;
  status: 'requested' | 'approved' | 'shipped' | 'received' | 'rejected';
  requestedBy: string;
  approvedBy?: string;
  shippedBy?: string;
  receivedBy?: string;
  note: string;
  createdAt: number;
  updatedAt: number;
}

export interface ErpSupplier {
  id: string;
  name: string;
  contactName: string;
  phone: string;
  email: string;
  address: string;
  paymentTerms: string;
  rating: number;
  catalog: Array<{ itemName: string; unit: string; unitPrice: number }>;
  notes: string;
  active: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ErpPurchaseOrder {
  id: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  items: Array<{ itemId?: string; itemName: string; unit: string; qty: number; unitPrice: number; subtotal: number }>;
  totalAmount: number;
  status: 'requested' | 'approved' | 'ordered' | 'shipped' | 'received' | 'invoiced' | 'paid' | 'rejected';
  invoiceNumber?: string;
  invoiceAmount?: number;
  invoicePhotoUrl?: string;
  cashbookEntryId?: string;
  requestedBy: string;
  approvedBy?: string;
  receivedBy?: string;
  invoicedBy?: string;
  paidBy?: string;
  note: string;
  createdAt: number;
  updatedAt: number;
}

export type CashbookCategory =
  | 'sales_income'
  | 'other_income'
  | 'inventory_purchase'
  | 'supplier_payment'
  | 'operational_expense'
  | 'payroll'
  | 'debt_payment'
  | 'owner_draw'
  | 'capital_injection'
  | 'reversal';

export interface ErpCashbookEntry {
  id: string;
  dateKey: string;
  type: 'in' | 'out';
  category: CashbookCategory;
  amount: number;
  description: string;
  referenceType?: string;
  referenceId?: string;
  proofPhotoUrl?: string;
  approvalStatus: 'approved' | 'pending' | 'rejected';
  isReversed?: boolean;
  reversalOfId?: string;
  createdBy: string;
  approvedBy?: string;
  createdAt: number;
}

export interface ErpAutomationConfig {
  enabled: boolean;
  telegramEnabled: boolean;
  telegramBotToken: string; // server-side only, never returned plaintext
  telegramChatId: string;
  whatsappEnabled: boolean;
  whatsappApiUrl: string;
  whatsappApiKey: string; // server-side only, never returned plaintext
  whatsappTargetPhone: string;
  openingDeadlineTime: string; // HH:mm
  closingDeadlineTime: string; // HH:mm
  templates: {
    missingClockIn: string;
    missingClockOut: string;
    missingPhoto: string;
    lowStock: string;
    stockVariance: string;
    pendingExpense: string;
    shiftReminder: string;
  };
  lastTestAt?: number;
  lastTestStatus?: 'ok' | 'failed';
  lastTestMessage?: string;
  updatedAt: number;
}

export interface ErpAutomationLog {
  id: string;
  channel: 'internal' | 'telegram' | 'whatsapp';
  eventKey: string;
  message: string;
  status: 'sent' | 'logged' | 'failed';
  detail?: string;
  createdAt: number;
}

export interface ErpAuditLog {
  id: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: number;
}

export interface ErpState {
  employeeProfiles: ErpEmployeeProfile[];
  shiftSchedules: ErpShiftSchedule[];
  payrollSlips: ErpPayrollSlip[];
  dailyStockChecks: ErpDailyStockCheck[];
  managementAudits: ErpManagementAudit[];
  centralWarehouseItems: ErpCentralWarehouseItem[];
  stockTransfers: ErpStockTransfer[];
  suppliers: ErpSupplier[];
  purchaseOrders: ErpPurchaseOrder[];
  cashbookEntries: ErpCashbookEntry[];
  automationConfig: ErpAutomationConfig;
  automationLogs: ErpAutomationLog[];
  auditLogs: ErpAuditLog[];
  updatedAt: number;
}

const DEFAULT_AUTOMATION_CONFIG: ErpAutomationConfig = {
  enabled: false,
  telegramEnabled: false,
  telegramBotToken: '',
  telegramChatId: '',
  whatsappEnabled: false,
  whatsappApiUrl: '',
  whatsappApiKey: '',
  whatsappTargetPhone: '',
  openingDeadlineTime: '08:15',
  closingDeadlineTime: '22:30',
  templates: {
    missingClockIn: 'Pengingat Absen Masuk: {{staffName}} belum melakukan clock-in shift {{shift}} ({{date}}).',
    missingClockOut: 'Pengingat Absen Pulang: {{staffName}} belum melakukan clock-out hari ini ({{date}}).',
    missingPhoto: 'Peringatan Foto Bukti: Sesi {{session}} area {{areas}} belum lengkap ({{date}}).',
    lowStock: 'Stok Minimum: {{itemName}} tersisa {{qty}} {{unit}} (min {{minQty}} {{unit}}).',
    stockVariance: 'Selisih Stok Audit: Ditemukan selisih senilai {{varianceCost}} pada audit {{date}}. Segera tinjau.',
    pendingExpense: 'Persetujuan Pengeluaran: {{description}} senilai {{amount}} menunggu approval manajemen.',
    shiftReminder: 'Jadwal Shift: {{staffName}} dijadwalkan {{shift}} ({{time}}) pada {{date}}.',
  },
  updatedAt: Date.now(),
};

function emptyErpState(): ErpState {
  return {
    employeeProfiles: [],
    shiftSchedules: [],
    payrollSlips: [],
    dailyStockChecks: [],
    managementAudits: [],
    centralWarehouseItems: [],
    stockTransfers: [],
    suppliers: [],
    purchaseOrders: [],
    cashbookEntries: [],
    automationConfig: { ...DEFAULT_AUTOMATION_CONFIG },
    automationLogs: [],
    auditLogs: [],
    updatedAt: Date.now(),
  };
}

function maskSecret(val: string): string {
  if (!val) return '';
  if (val.length <= 6) return '••••••';
  return '••••' + val.slice(-4);
}

function sanitizeAutomationConfigForClient(cfg: ErpAutomationConfig) {
  return {
    enabled: cfg.enabled,
    telegramEnabled: cfg.telegramEnabled,
    hasTelegramToken: Boolean(cfg.telegramBotToken),
    telegramTokenMasked: maskSecret(cfg.telegramBotToken),
    telegramChatId: cfg.telegramChatId,
    whatsappEnabled: cfg.whatsappEnabled,
    whatsappApiUrl: cfg.whatsappApiUrl,
    hasWhatsappApiKey: Boolean(cfg.whatsappApiKey),
    whatsappApiKeyMasked: maskSecret(cfg.whatsappApiKey),
    whatsappTargetPhone: cfg.whatsappTargetPhone,
    openingDeadlineTime: cfg.openingDeadlineTime,
    closingDeadlineTime: cfg.closingDeadlineTime,
    templates: cfg.templates,
    lastTestAt: cfg.lastTestAt,
    lastTestStatus: cfg.lastTestStatus,
    lastTestMessage: cfg.lastTestMessage,
    updatedAt: cfg.updatedAt,
  };
}

function isSafeExternalHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    const h = parsed.hostname.toLowerCase();
    if (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h === '0.0.0.0' ||
      h === '169.254.169.254' ||
      h.startsWith('10.') ||
      h.startsWith('192.168.') ||
      h.endsWith('.local') ||
      h.endsWith('.internal') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function isManagerOrOwner(role: string): boolean {
  return role === 'owner' || role === 'manager';
}

function isFinanceRole(role: string): boolean {
  return role === 'owner' || role === 'manager' || role === 'admin';
}

function isWarehouseRole(role: string): boolean {
  return role === 'owner' || role === 'manager' || role === 'warehouse' || role === 'admin';
}

function callerLabel(caller: ResolvedStaffCaller): string {
  return caller.account.name || caller.email;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
}

function pushAudit(
  state: ErpState,
  caller: ResolvedStaffCaller,
  action: string,
  entityType: string,
  entityId: string,
  summary: string
) {
  state.auditLogs = [
    {
      id: makeId('aud'),
      actorName: callerLabel(caller),
      actorRole: caller.role,
      action,
      entityType,
      entityId,
      summary: summary.slice(0, 260),
      createdAt: Date.now(),
    },
    ...state.auditLogs,
  ].slice(0, 1500);
}

function formatRupiah(n: number): string {
  return `Rp${Math.round(n).toLocaleString('id-ID')}`;
}

function normalizeErpState(raw: Partial<ErpState> | null): ErpState {
  const base = emptyErpState();
  if (!raw || typeof raw !== 'object') return base;
  return {
    employeeProfiles: Array.isArray(raw.employeeProfiles) ? raw.employeeProfiles : [],
    shiftSchedules: Array.isArray(raw.shiftSchedules) ? raw.shiftSchedules : [],
    payrollSlips: Array.isArray(raw.payrollSlips) ? raw.payrollSlips : [],
    dailyStockChecks: Array.isArray(raw.dailyStockChecks) ? raw.dailyStockChecks : [],
    managementAudits: Array.isArray(raw.managementAudits) ? raw.managementAudits : [],
    centralWarehouseItems: Array.isArray(raw.centralWarehouseItems) ? raw.centralWarehouseItems : [],
    stockTransfers: Array.isArray(raw.stockTransfers) ? raw.stockTransfers : [],
    suppliers: Array.isArray(raw.suppliers) ? raw.suppliers : [],
    purchaseOrders: Array.isArray(raw.purchaseOrders) ? raw.purchaseOrders : [],
    cashbookEntries: Array.isArray(raw.cashbookEntries) ? raw.cashbookEntries : [],
    automationConfig: {
      ...DEFAULT_AUTOMATION_CONFIG,
      ...(raw.automationConfig && typeof raw.automationConfig === 'object' ? raw.automationConfig : {}),
      templates: {
        ...DEFAULT_AUTOMATION_CONFIG.templates,
        ...(raw.automationConfig?.templates && typeof raw.automationConfig.templates === 'object'
          ? raw.automationConfig.templates
          : {}),
      },
    },
    automationLogs: Array.isArray(raw.automationLogs) ? raw.automationLogs : [],
    auditLogs: Array.isArray(raw.auditLogs) ? raw.auditLogs : [],
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
  };
}

function computeCashBalance(entries: ErpCashbookEntry[]): number {
  return entries
    .filter((e) => e.approvalStatus === 'approved')
    .reduce((acc, e) => acc + (e.type === 'in' ? Number(e.amount || 0) : -Number(e.amount || 0)), 0);
}

async function sendTelegramMessage(token: string, chatId: string, text: string): Promise<{ ok: boolean; detail: string }> {
  if (!token || !chatId) return { ok: false, detail: 'Token bot Telegram atau Chat ID belum diisi.' };
  const url = `https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text }),
      signal: ctrl.signal,
    });
    const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; description?: string };
    if (resp.ok && data.ok) {
      return { ok: true, detail: 'Pesan Telegram berhasil terkirim.' };
    }
    return { ok: false, detail: data.description || `HTTP ${resp.status} dari Telegram API.` };
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : 'Gagal terhubung ke Telegram API.' };
  } finally {
    clearTimeout(timer);
  }
}

async function sendWhatsappWebhook(
  apiUrl: string,
  apiKey: string,
  targetPhone: string,
  text: string
): Promise<{ ok: boolean; detail: string }> {
  if (!apiUrl || !targetPhone) {
    return { ok: false, detail: 'URL Gateway WhatsApp atau nomor tujuan belum diisi.' };
  }
  if (!isSafeExternalHttpsUrl(apiUrl)) {
    return { ok: false, detail: 'URL Gateway WhatsApp harus HTTPS publik (bukan localhost/IP privat).' };
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const resp = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify({ target: targetPhone, phone: targetPhone, message: text }),
      signal: ctrl.signal,
    });
    if (resp.ok) {
      return { ok: true, detail: `Pesan diterima gateway WhatsApp (HTTP ${resp.status}).` };
    }
    const errText = await resp.text().catch(() => '');
    return { ok: false, detail: `Gateway HTTP ${resp.status}: ${errText.slice(0, 120)}` };
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : 'Gagal menghubungi gateway WhatsApp.' };
  } finally {
    clearTimeout(timer);
  }
}

export function registerErpStoreRoutes(
  app: Express,
  rootDir: string,
  resolveStaffCaller: (req: Request) => Promise<ResolvedStaffCaller | null>,
  verifyStaffCsrf: (req: Request) => boolean
) {
  const dataDir = path.resolve(rootDir, 'data');
  const erpFilePath = path.resolve(dataDir, 'erp-state.json');
  const backofficeFilePath = path.resolve(dataDir, 'backoffice-state.json');
  const ordersFilePath = path.resolve(dataDir, 'ops-orders.json');

  const readErp = async (): Promise<ErpState> =>
    normalizeErpState(await readJsonSafe<Partial<ErpState> | null>(erpFilePath, null));

  const writeErp = async (state: ErpState) => {
    state.updatedAt = Date.now();
    await writeJsonAtomic(erpFilePath, state);
    broadcastLiveEvent('backoffice:updated', { collection: 'erp', ts: state.updatedAt });
  };

  // ==================== 1. GET UNIFIED ERP STATE ====================
  app.get('/api/erp/state', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan.' });
      return;
    }
    const erp = await readErp();
    const cashBalance = computeCashBalance(erp.cashbookEntries);
    const canSeeFinance = isFinanceRole(caller.role);

    res.json({
      state: {
        employeeProfiles: canSeeFinance ? erp.employeeProfiles : [],
        shiftSchedules: erp.shiftSchedules,
        payrollSlips: canSeeFinance
          ? erp.payrollSlips
          : erp.payrollSlips.filter((s) => s.staffId === caller.account.id),
        dailyStockChecks: erp.dailyStockChecks,
        managementAudits: isManagerOrOwner(caller.role) ? erp.managementAudits : [],
        centralWarehouseItems: isWarehouseRole(caller.role) ? erp.centralWarehouseItems : erp.centralWarehouseItems.map((i) => ({ ...i, unitCost: 0 })),
        stockTransfers: erp.stockTransfers,
        suppliers: isWarehouseRole(caller.role) ? erp.suppliers : [],
        purchaseOrders: isWarehouseRole(caller.role) ? erp.purchaseOrders : [],
        cashbookEntries: canSeeFinance ? erp.cashbookEntries : [],
        cashBalance: canSeeFinance ? cashBalance : 0,
        automationConfig: isManagerOrOwner(caller.role)
          ? sanitizeAutomationConfigForClient(erp.automationConfig)
          : null,
        automationLogs: isManagerOrOwner(caller.role) ? erp.automationLogs.slice(0, 100) : [],
        auditLogs: isManagerOrOwner(caller.role) ? erp.auditLogs.slice(0, 200) : [],
        updatedAt: erp.updatedAt,
      },
    });
  });

  // ==================== 2. HR EMPLOYEE PROFILES ====================
  app.put('/api/erp/employees/:staffId', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login diperlukan.' });
      return;
    }
    if (!isFinanceRole(caller.role)) {
      res.status(403).json({ error: 'Hanya Owner, Manager, atau Admin yang dapat mengubah data HR.' });
      return;
    }
    const staffId = String(req.params.staffId || '').trim().slice(0, 80);
    const body = req.body || {};
    const status = ['tetap', 'kontrak', 'part_time', 'probation'].includes(String(body.employmentStatus))
      ? (String(body.employmentStatus) as ErpEmployeeProfile['employmentStatus'])
      : 'kontrak';
    const profile: ErpEmployeeProfile = {
      staffId,
      name: String(body.name || '').trim().slice(0, 80),
      email: String(body.email || '').trim().slice(0, 120),
      phone: String(body.phone || '').trim().slice(0, 30),
      role: String(body.role || 'staff').trim().slice(0, 30),
      division: String(body.division || 'Operasional').trim().slice(0, 50),
      employmentStatus: status,
      joinDate: String(body.joinDate || new Date().toISOString().slice(0, 10)).slice(0, 16),
      baseSalary: Math.max(0, Math.round(Number(body.baseSalary || 0))),
      allowance: Math.max(0, Math.round(Number(body.allowance || 0))),
      overtimeHourlyRate: Math.max(0, Math.round(Number(body.overtimeHourlyRate || 0))),
      bankName: String(body.bankName || '').trim().slice(0, 40),
      bankAccount: String(body.bankAccount || '').trim().slice(0, 40),
      notes: String(body.notes || '').trim().slice(0, 300),
      updatedAt: Date.now(),
    };
    const state = await readErp();
    const idx = state.employeeProfiles.findIndex((p) => p.staffId === staffId);
    if (idx === -1) state.employeeProfiles.unshift(profile);
    else state.employeeProfiles[idx] = profile;
    pushAudit(state, caller, 'HR_PROFILE_UPSERT', 'employee', staffId, `Update profil HR ${profile.name} (${profile.division})`);
    await writeErp(state);
    res.json({ profile });
  });

  // ==================== 3. SHIFT SCHEDULES & SWAPS ====================
  app.post('/api/erp/shifts', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login diperlukan.' });
      return;
    }
    if (!isManagerOrOwner(caller.role)) {
      res.status(403).json({ error: 'Hanya Owner atau Manager yang dapat membuat jadwal shift.' });
      return;
    }
    const body = req.body || {};
    const shiftType = ['opening', 'mid', 'closing', 'off'].includes(String(body.shiftType))
      ? (String(body.shiftType) as ErpShiftSchedule['shiftType'])
      : 'opening';
    const staffName = String(body.staffName || '').trim().slice(0, 80);
    if (!staffName) {
      res.status(400).json({ error: 'Nama karyawan wajib diisi.' });
      return;
    }
    const rec: ErpShiftSchedule = {
      id: makeId('shf'),
      dateKey: String(body.dateKey || new Date().toISOString().slice(0, 10)).slice(0, 16),
      staffId: String(body.staffId || staffName.toLowerCase().replace(/\s+/g, '-')).slice(0, 80),
      staffName,
      role: String(body.role || 'barista').slice(0, 30),
      shiftType,
      startTime: String(body.startTime || (shiftType === 'opening' ? '08:00' : shiftType === 'mid' ? '12:00' : '15:00')).slice(0, 8),
      endTime: String(body.endTime || (shiftType === 'opening' ? '16:00' : shiftType === 'mid' ? '20:00' : '23:00')).slice(0, 8),
      branchId: String(body.branchId || 'koji-malang-griya').slice(0, 60),
      status: 'scheduled',
      createdBy: callerLabel(caller),
      createdAt: Date.now(),
    };
    const state = await readErp();
    state.shiftSchedules = [rec, ...state.shiftSchedules].slice(0, 1500);
    pushAudit(state, caller, 'SHIFT_CREATED', 'shift', rec.id, `Jadwal ${rec.staffName} ${rec.shiftType} (${rec.dateKey})`);
    await writeErp(state);
    res.status(201).json({ shift: rec });
  });

  app.post('/api/erp/shifts/:id/request-swap', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login diperlukan.' });
      return;
    }
    const id = String(req.params.id || '');
    const state = await readErp();
    const idx = state.shiftSchedules.findIndex((s) => s.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Jadwal shift tidak ditemukan.' });
      return;
    }
    const targetName = String(req.body?.targetStaffName || '').trim().slice(0, 80);
    const reason = String(req.body?.reason || '').trim().slice(0, 240);
    if (!targetName) {
      res.status(400).json({ error: 'Nama pengganti shift wajib diisi.' });
      return;
    }
    state.shiftSchedules[idx] = {
      ...state.shiftSchedules[idx],
      status: 'swap_requested',
      swapTargetStaffName: targetName,
      swapReason: reason,
      swapStatus: 'pending',
    };
    pushAudit(state, caller, 'SHIFT_SWAP_REQUESTED', 'shift', id, `Pengajuan tukar shift ${state.shiftSchedules[idx].staffName} → ${targetName}`);
    await writeErp(state);
    res.json({ shift: state.shiftSchedules[idx] });
  });

  app.patch('/api/erp/shifts/:id/review-swap', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login diperlukan.' });
      return;
    }
    if (!isManagerOrOwner(caller.role)) {
      res.status(403).json({ error: 'Hanya Owner atau Manager yang dapat menyetujui tukar shift.' });
      return;
    }
    const id = String(req.params.id || '');
    const approve = req.body?.decision === 'approve';
    const state = await readErp();
    const idx = state.shiftSchedules.findIndex((s) => s.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Jadwal shift tidak ditemukan.' });
      return;
    }
    const cur = state.shiftSchedules[idx];
    if (cur.swapStatus !== 'pending') {
      res.status(409).json({ error: 'Pengajuan tukar shift ini sudah diproses.' });
      return;
    }
    state.shiftSchedules[idx] = {
      ...cur,
      staffName: approve && cur.swapTargetStaffName ? cur.swapTargetStaffName : cur.staffName,
      status: approve ? 'swapped' : 'scheduled',
      swapStatus: approve ? 'approved' : 'rejected',
      reviewedBy: callerLabel(caller),
      reviewedAt: Date.now(),
    };
    pushAudit(
      state,
      caller,
      approve ? 'SHIFT_SWAP_APPROVED' : 'SHIFT_SWAP_REJECTED',
      'shift',
      id,
      `${approve ? 'Setujui' : 'Tolak'} tukar shift ${cur.dateKey}`
    );
    await writeErp(state);
    res.json({ shift: state.shiftSchedules[idx] });
  });

  // ==================== 4. PAYROLL (APPROVAL & CASHBOOK SYNC) ====================
  app.post('/api/erp/payroll/generate', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login diperlukan.' });
      return;
    }
    if (!isFinanceRole(caller.role)) {
      res.status(403).json({ error: 'Hanya Owner, Manager, atau Admin yang dapat menghitung payroll.' });
      return;
    }
    const body = req.body || {};
    const periodKey = String(body.periodKey || new Date().toISOString().slice(0, 7)).slice(0, 7);
    const staffId = String(body.staffId || '').trim().slice(0, 80);
    const staffName = String(body.staffName || '').trim().slice(0, 80);
    if (!staffName) {
      res.status(400).json({ error: 'Nama karyawan wajib diisi.' });
      return;
    }
    const baseSalary = Math.max(0, Math.round(Number(body.baseSalary || 0)));
    const allowance = Math.max(0, Math.round(Number(body.allowance || 0)));
    const overtimeHours = Math.max(0, Number(body.overtimeHours || 0));
    const overtimeRate = Math.max(0, Math.round(Number(body.overtimeRate || 0)));
    const overtimePay = Math.round(overtimeHours * overtimeRate);
    const deductionAmount = Math.max(0, Math.round(Number(body.deductionAmount || 0)));
    const netSalary = Math.max(0, baseSalary + allowance + overtimePay - deductionAmount);

    const slip: ErpPayrollSlip = {
      id: makeId('pay'),
      periodKey,
      staffId: staffId || staffName.toLowerCase().replace(/\s+/g, '-'),
      staffName,
      role: String(body.role || 'staff').slice(0, 30),
      attendanceDays: Math.max(0, Math.round(Number(body.attendanceDays || 0))),
      lateCount: Math.max(0, Math.round(Number(body.lateCount || 0))),
      absentCount: Math.max(0, Math.round(Number(body.absentCount || 0))),
      disciplineScore: Math.max(0, Math.min(100, Math.round(Number(body.disciplineScore ?? 100)))),
      baseSalary,
      allowance,
      overtimeHours,
      overtimePay,
      deductionAmount,
      deductionReason: String(body.deductionReason || '').trim().slice(0, 200),
      netSalary,
      status: 'draft',
      createdAt: Date.now(),
    };
    const state = await readErp();
    state.payrollSlips = [slip, ...state.payrollSlips].slice(0, 1000);
    pushAudit(state, caller, 'PAYROLL_DRAFT', 'payroll', slip.id, `Draft slip gaji ${slip.staffName} (${periodKey}) ${formatRupiah(netSalary)}`);
    await writeErp(state);
    res.status(201).json({ slip });
  });

  app.patch('/api/erp/payroll/:id/approve', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller || !isManagerOrOwner(caller.role)) {
      res.status(caller ? 403 : 401).json({ error: 'Hanya Owner atau Manager yang dapat menyetujui payroll.' });
      return;
    }
    const state = await readErp();
    const idx = state.payrollSlips.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Slip gaji tidak ditemukan.' });
      return;
    }
    if (state.payrollSlips[idx].status !== 'draft') {
      res.status(409).json({ error: 'Slip gaji ini sudah disetujui atau dibayar.' });
      return;
    }
    state.payrollSlips[idx] = {
      ...state.payrollSlips[idx],
      status: 'approved',
      approvedBy: callerLabel(caller),
      approvedAt: Date.now(),
    };
    pushAudit(state, caller, 'PAYROLL_APPROVED', 'payroll', state.payrollSlips[idx].id, `Setujui gaji ${state.payrollSlips[idx].staffName}`);
    await writeErp(state);
    res.json({ slip: state.payrollSlips[idx] });
  });

  app.post('/api/erp/payroll/:id/pay', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller || !isFinanceRole(caller.role)) {
      res.status(caller ? 403 : 401).json({ error: 'Hanya Owner/Manager/Admin yang dapat memproses pembayaran gaji.' });
      return;
    }
    const state = await readErp();
    const idx = state.payrollSlips.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Slip gaji tidak ditemukan.' });
      return;
    }
    const slip = state.payrollSlips[idx];
    if (slip.status !== 'approved') {
      res.status(409).json({ error: 'Slip gaji harus disetujui terlebih dahulu dan belum pernah dibayar.' });
      return;
    }
    const now = Date.now();
    const cbEntry: ErpCashbookEntry = {
      id: makeId('cb'),
      dateKey: new Date(now).toISOString().slice(0, 10),
      type: 'out',
      category: 'payroll',
      amount: slip.netSalary,
      description: `Pembayaran gaji ${slip.staffName} (${slip.periodKey})`,
      referenceType: 'payroll',
      referenceId: slip.id,
      approvalStatus: 'approved',
      createdBy: callerLabel(caller),
      approvedBy: callerLabel(caller),
      createdAt: now,
    };
    state.cashbookEntries = [cbEntry, ...state.cashbookEntries].slice(0, 3000);
    state.payrollSlips[idx] = {
      ...slip,
      status: 'paid',
      cashbookEntryId: cbEntry.id,
      paidBy: callerLabel(caller),
      paidAt: now,
    };
    pushAudit(state, caller, 'PAYROLL_PAID', 'payroll', slip.id, `Bayar gaji ${slip.staffName} ${formatRupiah(slip.netSalary)} → Cashbook ${cbEntry.id}`);
    await writeErp(state);
    res.json({ slip: state.payrollSlips[idx], cashbookEntry: cbEntry });
  });

  // ==================== 5. DAILY STOCK CHECK (WEIGHING + PHOTO) ====================
  app.post('/api/erp/stock-checks', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan.' });
      return;
    }
    const body = req.body || {};
    const rawItems: unknown[] = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0) {
      res.status(400).json({ error: 'Minimal 1 bahan harus ditimbang.' });
      return;
    }
    const session = body.session === 'closing' ? 'closing' : 'opening';
    const items: ErpDailyStockCheckItem[] = rawItems
      .filter((x: unknown): x is Record<string, unknown> => Boolean(x) && typeof x === 'object')
      .slice(0, 100)
      .map((x: Record<string, unknown>) => {
        const systemQty = Number(x.systemQty || 0);
        const actualWeight = Math.max(0, Number(x.actualWeight || 0));
        const wasteQty = Math.max(0, Number(x.wasteQty || 0));
        const transferQty = Math.max(0, Number(x.transferQty || 0));
        return {
          itemId: String(x.itemId || '').slice(0, 64),
          itemName: String(x.itemName || 'Bahan').slice(0, 100),
          unit: String(x.unit || 'g').slice(0, 20),
          systemQty,
          actualWeight,
          wasteQty,
          transferQty,
          variance: Number((actualWeight - systemQty).toFixed(3)),
          photoUrl: String(x.photoUrl || '').slice(0, 400),
          note: String(x.note || '').slice(0, 200),
        };
      });

    const record: ErpDailyStockCheck = {
      id: makeId('wgh'),
      dateKey: String(body.dateKey || new Date().toISOString().slice(0, 10)).slice(0, 16),
      session,
      branchId: String(body.branchId || 'koji-malang-griya').slice(0, 60),
      staffId: caller.account.id,
      staffName: callerLabel(caller),
      staffRole: caller.role,
      items,
      notes: String(body.notes || '').trim().slice(0, 300),
      status: 'submitted',
      createdAt: Date.now(),
    };
    const state = await readErp();
    state.dailyStockChecks = [record, ...state.dailyStockChecks].slice(0, 1000);
    pushAudit(state, caller, 'STOCK_CHECK_SUBMITTED', 'stock_check', record.id, `Penimbangan stok ${session} (${items.length} bahan)`);
    await writeErp(state);
    res.status(201).json({ stockCheck: record });
  });

  // ==================== 6. MANAGEMENT BLIND AUDIT ====================
  app.post('/api/erp/stock-audits', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller || !isManagerOrOwner(caller.role)) {
      res.status(caller ? 403 : 401).json({ error: 'Hanya Owner atau Manager yang dapat melakukan blind audit stok.' });
      return;
    }
    const body = req.body || {};
    const rawItems: unknown[] = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0) {
      res.status(400).json({ error: 'Minimal 1 bahan harus diisi dalam blind recheck.' });
      return;
    }
    const state = await readErp();
    const linkedCheck = body.stockCheckId
      ? state.dailyStockChecks.find((c) => c.id === String(body.stockCheckId))
      : undefined;

    const items: ErpManagementAuditItem[] = rawItems
      .filter((x: unknown): x is Record<string, unknown> => Boolean(x) && typeof x === 'object')
      .slice(0, 100)
      .map((x: Record<string, unknown>) => {
        const itemId = String(x.itemId || '').slice(0, 64);
        const systemQty = Number(x.systemQty || 0);
        const blindActualQty = Math.max(0, Number(x.blindActualQty || 0));
        const unitCost = Math.max(0, Number(x.unitCost || 0));
        const teamItem = linkedCheck?.items.find((ti) => ti.itemId === itemId);
        const teamReportedQty = teamItem ? teamItem.actualWeight : null;
        const varianceVsSystem = Number((blindActualQty - systemQty).toFixed(3));
        const varianceVsTeam = teamReportedQty !== null ? Number((blindActualQty - teamReportedQty).toFixed(3)) : null;
        return {
          itemId,
          itemName: String(x.itemName || 'Bahan').slice(0, 100),
          unit: String(x.unit || 'g').slice(0, 20),
          unitCost,
          systemQty,
          blindActualQty,
          teamReportedQty,
          varianceVsSystem,
          varianceVsTeam,
          varianceCost: Math.round(varianceVsSystem * unitCost),
        };
      });

    const totalVarianceCost = items.reduce((sum, i) => sum + i.varianceCost, 0);
    const audit: ErpManagementAudit = {
      id: makeId('audchk'),
      stockCheckId: linkedCheck?.id,
      dateKey: String(body.dateKey || new Date().toISOString().slice(0, 10)).slice(0, 16),
      session: ['opening', 'closing', 'spot'].includes(String(body.session))
        ? (String(body.session) as ErpManagementAudit['session'])
        : 'spot',
      branchId: String(body.branchId || 'koji-malang-griya').slice(0, 60),
      auditorId: caller.account.id,
      auditorName: callerLabel(caller),
      items,
      totalVarianceCost,
      notes: String(body.notes || '').trim().slice(0, 300),
      status: 'pending_review',
      appliedToInventory: false,
      createdAt: Date.now(),
    };
    state.managementAudits = [audit, ...state.managementAudits].slice(0, 1000);
    if (linkedCheck) {
      const ci = state.dailyStockChecks.findIndex((c) => c.id === linkedCheck.id);
      if (ci !== -1) state.dailyStockChecks[ci] = { ...linkedCheck, status: 'audited', auditId: audit.id };
    }
    pushAudit(state, caller, 'BLIND_AUDIT_CREATED', 'stock_audit', audit.id, `Blind recheck ${items.length} bahan (selisih ${formatRupiah(totalVarianceCost)})`);
    await writeErp(state);
    res.status(201).json({ audit });
  });

  app.post('/api/erp/stock-audits/:id/review', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller || !isManagerOrOwner(caller.role)) {
      res.status(caller ? 403 : 401).json({ error: 'Hanya Owner atau Manager yang dapat menyetujui koreksi audit.' });
      return;
    }
    const approve = req.body?.decision === 'approve';
    const note = String(req.body?.note || '').trim().slice(0, 240);
    const state = await readErp();
    const idx = state.managementAudits.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data audit tidak ditemukan.' });
      return;
    }
    const audit = state.managementAudits[idx];
    if (audit.status !== 'pending_review') {
      res.status(409).json({ error: 'Audit ini sudah diproses sebelumnya.' });
      return;
    }

    if (approve && !audit.appliedToInventory) {
      const bo = await readJsonSafe<Record<string, unknown>>(backofficeFilePath, {});
      const whItems = Array.isArray(bo.warehouseItems) ? (bo.warehouseItems as Array<Record<string, unknown>>) : [];
      const invLogs = Array.isArray(bo.inventoryLogs) ? (bo.inventoryLogs as Array<Record<string, unknown>>) : [];
      const now = Date.now();
      for (const ai of audit.items) {
        const wi = whItems.findIndex((w) => String(w.id) === ai.itemId);
        if (wi !== -1 && ai.varianceVsSystem !== 0) {
          const prev = Number(whItems[wi].stock ?? whItems[wi].currentStock ?? 0);
          whItems[wi] = {
            ...whItems[wi],
            stock: ai.blindActualQty,
            currentStock: ai.blindActualQty,
            updatedAt: now,
          };
          invLogs.unshift({
            id: makeId('log'),
            itemId: ai.itemId,
            itemName: ai.itemName,
            type: 'adjustment',
            delta: ai.varianceVsSystem,
            previousStock: prev,
            newStock: ai.blindActualQty,
            reason: `Koreksi Audit Manajemen (${audit.id})${note ? ' — ' + note : ''}`,
            actor: callerLabel(caller),
            createdAt: now,
          });
        }
      }
      await writeJsonAtomic(backofficeFilePath, { ...bo, warehouseItems: whItems, inventoryLogs: invLogs.slice(0, 2000), updatedAt: now });
      broadcastLiveEvent('backoffice:updated', { collection: 'warehouseItems', action: 'audit_adjustment' });
    }

    state.managementAudits[idx] = {
      ...audit,
      status: approve ? 'approved' : 'rejected',
      appliedToInventory: approve,
      reviewedBy: callerLabel(caller),
      reviewedAt: Date.now(),
      reviewNote: note,
    };
    pushAudit(
      state,
      caller,
      approve ? 'AUDIT_CORRECTION_APPROVED' : 'AUDIT_CORRECTION_REJECTED',
      'stock_audit',
      audit.id,
      `${approve ? 'Setujui & sinkronkan stok' : 'Tolak koreksi'} audit ${audit.dateKey}`
    );
    await writeErp(state);
    res.json({ audit: state.managementAudits[idx] });
  });

  // ==================== 7. CENTRAL WAREHOUSE & TRANSFERS ====================
  app.post('/api/erp/central-warehouse', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller || !isWarehouseRole(caller.role)) {
      res.status(caller ? 403 : 401).json({ error: 'Akses gudang pusat terbatas untuk Warehouse/Manager/Owner.' });
      return;
    }
    const body = req.body || {};
    const name = String(body.name || '').trim().slice(0, 100);
    if (!name) {
      res.status(400).json({ error: 'Nama bahan gudang wajib diisi.' });
      return;
    }
    const item: ErpCentralWarehouseItem = {
      id: body.id ? String(body.id).slice(0, 64) : makeId('cwh'),
      name,
      sku: String(body.sku || `SKU-${Date.now().toString(36).toUpperCase()}`).slice(0, 32),
      category: String(body.category || 'Bahan Baku').slice(0, 40),
      unit: String(body.unit || 'kg').slice(0, 20),
      stock: Math.max(0, Number(body.stock || 0)),
      minStock: Math.max(0, Number(body.minStock || 0)),
      unitCost: Math.max(0, Math.round(Number(body.unitCost || 0))),
      updatedAt: Date.now(),
    };
    const state = await readErp();
    const idx = state.centralWarehouseItems.findIndex((i) => i.id === item.id);
    if (idx === -1) state.centralWarehouseItems.unshift(item);
    else state.centralWarehouseItems[idx] = item;
    pushAudit(state, caller, 'CWH_ITEM_SAVED', 'central_warehouse', item.id, `Simpan stok gudang pusat ${item.name}: ${item.stock} ${item.unit}`);
    await writeErp(state);
    res.status(201).json({ item });
  });

  app.post('/api/erp/transfers', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login diperlukan.' });
      return;
    }
    const rawItems: unknown[] = Array.isArray(req.body?.items) ? req.body.items : [];
    const items = rawItems
      .filter((x: unknown): x is Record<string, unknown> => Boolean(x) && typeof x === 'object')
      .map((x: Record<string, unknown>) => ({
        itemId: String(x.itemId || '').slice(0, 64),
        itemName: String(x.itemName || 'Bahan').slice(0, 100),
        unit: String(x.unit || 'kg').slice(0, 20),
        requestedQty: Math.max(0, Number(x.requestedQty || 0)),
        shippedQty: 0,
        receivedQty: 0,
      }))
      .filter((i) => i.requestedQty > 0);
    if (items.length === 0) {
      res.status(400).json({ error: 'Minimal 1 item permintaan stok dengan jumlah > 0.' });
      return;
    }
    const now = Date.now();
    const transfer: ErpStockTransfer = {
      id: makeId('trf'),
      requestNumber: `TRF-${new Date(now).toISOString().slice(2, 10).replace(/-/g, '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      branchId: String(req.body?.branchId || 'koji-malang-griya').slice(0, 60),
      items,
      status: 'requested',
      requestedBy: callerLabel(caller),
      note: String(req.body?.note || '').trim().slice(0, 240),
      createdAt: now,
      updatedAt: now,
    };
    const state = await readErp();
    state.stockTransfers = [transfer, ...state.stockTransfers].slice(0, 1000);
    pushAudit(state, caller, 'TRANSFER_REQUESTED', 'transfer', transfer.id, `Permintaan stok ${transfer.requestNumber} (${items.length} item)`);
    await writeErp(state);
    res.status(201).json({ transfer });
  });

  app.patch('/api/erp/transfers/:id/advance', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login diperlukan.' });
      return;
    }
    const nextStatus = String(req.body?.status || '') as ErpStockTransfer['status'];
    const state = await readErp();
    const idx = state.stockTransfers.findIndex((t) => t.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Permintaan transfer tidak ditemukan.' });
      return;
    }
    const cur = state.stockTransfers[idx];
    if (cur.status === 'received' || cur.status === 'rejected') {
      res.status(409).json({ error: 'Transfer ini sudah selesai atau ditolak (mencegah penerimaan ganda).' });
      return;
    }
    if ((nextStatus === 'approved' || nextStatus === 'shipped' || nextStatus === 'rejected') && !isWarehouseRole(caller.role)) {
      res.status(403).json({ error: 'Hanya Warehouse/Manager/Owner yang dapat memproses pengiriman gudang.' });
      return;
    }

    const updated = { ...cur, status: nextStatus, updatedAt: Date.now() };
    if (nextStatus === 'approved') updated.approvedBy = callerLabel(caller);
    if (nextStatus === 'shipped') {
      updated.shippedBy = callerLabel(caller);
      updated.items = cur.items.map((it) => ({ ...it, shippedQty: it.requestedQty }));
      for (const it of updated.items) {
        const ci = state.centralWarehouseItems.findIndex((c) => c.id === it.itemId);
        if (ci !== -1) {
          state.centralWarehouseItems[ci] = {
            ...state.centralWarehouseItems[ci],
            stock: Math.max(0, Number((state.centralWarehouseItems[ci].stock - it.shippedQty).toFixed(3))),
            updatedAt: Date.now(),
          };
        }
      }
    }
    if (nextStatus === 'received') {
      updated.receivedBy = callerLabel(caller);
      updated.items = cur.items.map((it) => ({ ...it, receivedQty: it.shippedQty || it.requestedQty }));
    }
    state.stockTransfers[idx] = updated;
    pushAudit(state, caller, `TRANSFER_${nextStatus.toUpperCase()}`, 'transfer', cur.id, `Transfer ${cur.requestNumber} → ${nextStatus}`);
    await writeErp(state);
    res.json({ transfer: updated });
  });

  // ==================== 8. SUPPLIERS ====================
  app.post('/api/erp/suppliers', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller || !isWarehouseRole(caller.role)) {
      res.status(caller ? 403 : 401).json({ error: 'Akses supplier terbatas untuk Warehouse/Admin/Manager/Owner.' });
      return;
    }
    const body = req.body || {};
    const name = String(body.name || '').trim().slice(0, 100);
    if (!name) {
      res.status(400).json({ error: 'Nama supplier wajib diisi.' });
      return;
    }
    const now = Date.now();
    const rawCat: unknown[] = Array.isArray(body.catalog) ? body.catalog : [];
    const supplier: ErpSupplier = {
      id: body.id ? String(body.id).slice(0, 64) : makeId('sup'),
      name,
      contactName: String(body.contactName || '').trim().slice(0, 80),
      phone: String(body.phone || '').trim().slice(0, 30),
      email: String(body.email || '').trim().slice(0, 120),
      address: String(body.address || '').trim().slice(0, 240),
      paymentTerms: String(body.paymentTerms || 'COD').trim().slice(0, 40),
      rating: Math.max(1, Math.min(5, Number(body.rating || 5))),
      catalog: rawCat
        .filter((x: unknown): x is Record<string, unknown> => Boolean(x) && typeof x === 'object')
        .slice(0, 60)
        .map((x: Record<string, unknown>) => ({
          itemName: String(x.itemName || '').trim().slice(0, 80),
          unit: String(x.unit || 'kg').trim().slice(0, 20),
          unitPrice: Math.max(0, Math.round(Number(x.unitPrice || 0))),
        }))
        .filter((c) => c.itemName),
      notes: String(body.notes || '').trim().slice(0, 240),
      active: body.active !== false,
      createdAt: now,
      updatedAt: now,
    };
    const state = await readErp();
    const idx = state.suppliers.findIndex((s) => s.id === supplier.id);
    if (idx === -1) state.suppliers.unshift(supplier);
    else state.suppliers[idx] = { ...supplier, createdAt: state.suppliers[idx].createdAt };
    pushAudit(state, caller, 'SUPPLIER_SAVED', 'supplier', supplier.id, `Simpan supplier ${supplier.name}`);
    await writeErp(state);
    res.status(201).json({ supplier });
  });

  // ==================== 9. PURCHASE ORDERS (FULL LIFECYCLE) ====================
  app.post('/api/erp/purchase-orders', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller || !isWarehouseRole(caller.role)) {
      res.status(caller ? 403 : 401).json({ error: 'Akses Purchase Order terbatas untuk Warehouse/Admin/Manager/Owner.' });
      return;
    }
    const body = req.body || {};
    const rawItems: unknown[] = Array.isArray(body.items) ? body.items : [];
    const items = rawItems
      .filter((x: unknown): x is Record<string, unknown> => Boolean(x) && typeof x === 'object')
      .map((x: Record<string, unknown>) => {
        const qty = Math.max(0, Number(x.qty || 0));
        const unitPrice = Math.max(0, Math.round(Number(x.unitPrice || 0)));
        return {
          itemId: x.itemId ? String(x.itemId).slice(0, 64) : undefined,
          itemName: String(x.itemName || 'Bahan').trim().slice(0, 100),
          unit: String(x.unit || 'kg').trim().slice(0, 20),
          qty,
          unitPrice,
          subtotal: Math.round(qty * unitPrice),
        };
      })
      .filter((i) => i.qty > 0);
    if (items.length === 0) {
      res.status(400).json({ error: 'PO minimal berisi 1 item dengan jumlah > 0.' });
      return;
    }
    const now = Date.now();
    const totalAmount = items.reduce((sum, i) => sum + i.subtotal, 0);
    const po: ErpPurchaseOrder = {
      id: makeId('po'),
      poNumber: `PO-${new Date(now).toISOString().slice(2, 10).replace(/-/g, '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      supplierId: String(body.supplierId || '').slice(0, 64),
      supplierName: String(body.supplierName || 'Supplier Umum').trim().slice(0, 100),
      items,
      totalAmount,
      status: 'requested',
      requestedBy: callerLabel(caller),
      note: String(body.note || '').trim().slice(0, 260),
      createdAt: now,
      updatedAt: now,
    };
    const state = await readErp();
    state.purchaseOrders = [po, ...state.purchaseOrders].slice(0, 1500);
    pushAudit(state, caller, 'PO_CREATED', 'purchase_order', po.id, `Permintaan PO ${po.poNumber} ${po.supplierName} (${formatRupiah(totalAmount)})`);
    await writeErp(state);
    res.status(201).json({ po });
  });

  app.patch('/api/erp/purchase-orders/:id/advance', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login diperlukan.' });
      return;
    }
    const nextStatus = String(req.body?.status || '') as ErpPurchaseOrder['status'];
    const state = await readErp();
    const idx = state.purchaseOrders.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'PO tidak ditemukan.' });
      return;
    }
    const cur = state.purchaseOrders[idx];
    if (cur.status === 'paid' || cur.status === 'rejected') {
      res.status(409).json({ error: 'PO ini sudah dibayar atau ditolak.' });
      return;
    }
    if ((nextStatus === 'approved' || nextStatus === 'rejected') && !isManagerOrOwner(caller.role)) {
      res.status(403).json({ error: 'Hanya Owner atau Manager yang dapat menyetujui/menolak PO.' });
      return;
    }
    if (nextStatus === 'paid' && !isFinanceRole(caller.role)) {
      res.status(403).json({ error: 'Hanya Owner/Manager/Admin yang dapat membayar PO.' });
      return;
    }

    const now = Date.now();
    const updated: ErpPurchaseOrder = { ...cur, status: nextStatus, updatedAt: now };
    if (nextStatus === 'approved') updated.approvedBy = callerLabel(caller);
    if (nextStatus === 'received') {
      updated.receivedBy = callerLabel(caller);
      // Add received quantities into central warehouse if matching itemId exists
      for (const it of cur.items) {
        if (!it.itemId) continue;
        const ci = state.centralWarehouseItems.findIndex((c) => c.id === it.itemId);
        if (ci !== -1) {
          state.centralWarehouseItems[ci] = {
            ...state.centralWarehouseItems[ci],
            stock: Number((state.centralWarehouseItems[ci].stock + it.qty).toFixed(3)),
            unitCost: it.unitPrice > 0 ? it.unitPrice : state.centralWarehouseItems[ci].unitCost,
            updatedAt: now,
          };
        }
      }
    }
    if (nextStatus === 'invoiced') {
      updated.invoiceNumber = String(req.body?.invoiceNumber || '').trim().slice(0, 60);
      updated.invoiceAmount = Math.max(0, Math.round(Number(req.body?.invoiceAmount ?? cur.totalAmount)));
      updated.invoicePhotoUrl = String(req.body?.invoicePhotoUrl || '').trim().slice(0, 400);
      updated.invoicedBy = callerLabel(caller);
    }
    if (nextStatus === 'paid') {
      if (cur.cashbookEntryId) {
        res.status(409).json({ error: 'PO ini sudah tercatat pembayarannya di Cashbook.' });
        return;
      }
      const payAmount = updated.invoiceAmount || cur.totalAmount;
      const cbEntry: ErpCashbookEntry = {
        id: makeId('cb'),
        dateKey: new Date(now).toISOString().slice(0, 10),
        type: 'out',
        category: 'supplier_payment',
        amount: payAmount,
        description: `Pembayaran PO ${cur.poNumber} — ${cur.supplierName}${cur.invoiceNumber ? ` (Inv ${cur.invoiceNumber})` : ''}`,
        referenceType: 'purchase_order',
        referenceId: cur.id,
        proofPhotoUrl: cur.invoicePhotoUrl,
        approvalStatus: 'approved',
        createdBy: callerLabel(caller),
        approvedBy: callerLabel(caller),
        createdAt: now,
      };
      state.cashbookEntries = [cbEntry, ...state.cashbookEntries].slice(0, 3000);
      updated.cashbookEntryId = cbEntry.id;
      updated.paidBy = callerLabel(caller);
    }
    state.purchaseOrders[idx] = updated;
    pushAudit(state, caller, `PO_${nextStatus.toUpperCase()}`, 'purchase_order', cur.id, `PO ${cur.poNumber} → ${nextStatus} (${formatRupiah(cur.totalAmount)})`);
    await writeErp(state);
    res.json({ po: updated });
  });

  // ==================== 10. CASHBOOK (IMMUTABLE + REVERSAL) ====================
  app.post('/api/erp/cashbook', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller || !isFinanceRole(caller.role)) {
      res.status(caller ? 403 : 401).json({ error: 'Akses Cashbook terbatas untuk Owner/Manager/Admin.' });
      return;
    }
    const body = req.body || {};
    const type = body.type === 'in' ? 'in' : 'out';
    const amount = Math.max(0, Math.round(Number(body.amount || 0)));
    if (amount <= 0) {
      res.status(400).json({ error: 'Nominal kas harus lebih dari 0.' });
      return;
    }
    const description = String(body.description || '').trim().slice(0, 260);
    if (description.length < 3) {
      res.status(400).json({ error: 'Keterangan transaksi minimal 3 karakter.' });
      return;
    }
    const validCategories = new Set<CashbookCategory>([
      'sales_income', 'other_income', 'inventory_purchase', 'supplier_payment',
      'operational_expense', 'payroll', 'debt_payment', 'owner_draw', 'capital_injection',
    ]);
    const category = validCategories.has(body.category)
      ? (body.category as CashbookCategory)
      : type === 'in' ? 'other_income' : 'operational_expense';

    const autoApprove = isManagerOrOwner(caller.role) || amount < 500_000;
    const entry: ErpCashbookEntry = {
      id: makeId('cb'),
      dateKey: String(body.dateKey || new Date().toISOString().slice(0, 10)).slice(0, 16),
      type,
      category,
      amount,
      description,
      proofPhotoUrl: String(body.proofPhotoUrl || '').trim().slice(0, 400),
      approvalStatus: autoApprove ? 'approved' : 'pending',
      createdBy: callerLabel(caller),
      approvedBy: autoApprove ? callerLabel(caller) : undefined,
      createdAt: Date.now(),
    };
    const state = await readErp();
    state.cashbookEntries = [entry, ...state.cashbookEntries].slice(0, 3000);
    pushAudit(state, caller, 'CASHBOOK_CREATED', 'cashbook', entry.id, `Kas ${type.toUpperCase()} ${formatRupiah(amount)} (${category}): ${description}`);
    await writeErp(state);
    res.status(201).json({ entry, cashBalance: computeCashBalance(state.cashbookEntries) });
  });

  app.patch('/api/erp/cashbook/:id/approve', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller || !isManagerOrOwner(caller.role)) {
      res.status(caller ? 403 : 401).json({ error: 'Hanya Owner/Manager yang dapat menyetujui pengeluaran.' });
      return;
    }
    const state = await readErp();
    const idx = state.cashbookEntries.findIndex((e) => e.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Entri kas tidak ditemukan.' });
      return;
    }
    state.cashbookEntries[idx] = { ...state.cashbookEntries[idx], approvalStatus: 'approved', approvedBy: callerLabel(caller) };
    pushAudit(state, caller, 'CASHBOOK_APPROVED', 'cashbook', req.params.id, `Setujui pengeluaran ${formatRupiah(state.cashbookEntries[idx].amount)}`);
    await writeErp(state);
    res.json({ entry: state.cashbookEntries[idx], cashBalance: computeCashBalance(state.cashbookEntries) });
  });

  app.post('/api/erp/cashbook/:id/reverse', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller || !isManagerOrOwner(caller.role)) {
      res.status(caller ? 403 : 401).json({ error: 'Hanya Owner/Manager yang dapat melakukan reversal kas.' });
      return;
    }
    const reason = String(req.body?.reason || 'Koreksi / Reversal transaksi').trim().slice(0, 200);
    const state = await readErp();
    const idx = state.cashbookEntries.findIndex((e) => e.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Entri kas tidak ditemukan.' });
      return;
    }
    const orig = state.cashbookEntries[idx];
    if (orig.isReversed) {
      res.status(409).json({ error: 'Transaksi ini sudah pernah di-reverse sebelumnya.' });
      return;
    }
    if (orig.approvalStatus === 'rejected') {
      res.status(409).json({ error: 'Transaksi yang sudah ditolak tidak dapat di-reverse.' });
      return;
    }
    // If original was never approved (pending), cancel/reject it cleanly without a bogus counter-entry
    if (orig.approvalStatus === 'pending') {
      const updatedOrig: ErpCashbookEntry = {
        ...orig,
        approvalStatus: 'rejected',
        isReversed: true,
        approvedBy: callerLabel(caller),
        description: `${orig.description} [DIBATALKAN: ${reason}]`,
      };
      state.cashbookEntries[idx] = updatedOrig;
      pushAudit(state, caller, 'CASHBOOK_CANCELLED_PENDING', 'cashbook', orig.id, `Batalkan entri pending ${orig.id} (${formatRupiah(orig.amount)})`);
      await writeErp(state);
      res.json({ reversal: updatedOrig, cashBalance: computeCashBalance(state.cashbookEntries) });
      return;
    }
    const reversal: ErpCashbookEntry = {
      id: makeId('cb'),
      dateKey: new Date().toISOString().slice(0, 10),
      type: orig.type === 'in' ? 'out' : 'in',
      category: 'reversal',
      amount: orig.amount,
      description: `[REVERSAL] ${orig.description} — ${reason}`,
      referenceType: 'cashbook',
      referenceId: orig.id,
      reversalOfId: orig.id,
      approvalStatus: 'approved',
      createdBy: callerLabel(caller),
      approvedBy: callerLabel(caller),
      createdAt: Date.now(),
    };
    state.cashbookEntries[idx] = { ...orig, isReversed: true };
    state.cashbookEntries = [reversal, ...state.cashbookEntries].slice(0, 3000);
    pushAudit(state, caller, 'CASHBOOK_REVERSED', 'cashbook', orig.id, `Reversal ${orig.id} (${formatRupiah(orig.amount)})`);
    await writeErp(state);
    res.json({ reversal, cashBalance: computeCashBalance(state.cashbookEntries) });
  });

  // ==================== 11. AUTOMATION (WHATSAPP / TELEGRAM) ====================
  app.put('/api/erp/automation/config', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller || !isManagerOrOwner(caller.role)) {
      res.status(caller ? 403 : 401).json({ error: 'Hanya Owner/Manager yang dapat mengatur otomasi notifikasi.' });
      return;
    }
    const body = req.body || {};
    const state = await readErp();
    const cur = state.automationConfig;
    const nextWaUrl = body.whatsappApiUrl !== undefined ? String(body.whatsappApiUrl).trim().slice(0, 300) : cur.whatsappApiUrl;
    if (nextWaUrl && !isSafeExternalHttpsUrl(nextWaUrl)) {
      res.status(400).json({ error: 'URL Gateway WhatsApp harus menggunakan HTTPS publik yang valid.' });
      return;
    }
    state.automationConfig = {
      ...cur,
      enabled: Boolean(body.enabled),
      telegramEnabled: Boolean(body.telegramEnabled),
      telegramBotToken:
        typeof body.telegramBotToken === 'string' && body.telegramBotToken.trim()
          ? body.telegramBotToken.trim().slice(0, 200)
          : cur.telegramBotToken,
      telegramChatId: body.telegramChatId !== undefined ? String(body.telegramChatId).trim().slice(0, 80) : cur.telegramChatId,
      whatsappEnabled: Boolean(body.whatsappEnabled),
      whatsappApiUrl: nextWaUrl,
      whatsappApiKey:
        typeof body.whatsappApiKey === 'string' && body.whatsappApiKey.trim()
          ? body.whatsappApiKey.trim().slice(0, 200)
          : cur.whatsappApiKey,
      whatsappTargetPhone:
        body.whatsappTargetPhone !== undefined ? String(body.whatsappTargetPhone).trim().slice(0, 30) : cur.whatsappTargetPhone,
      openingDeadlineTime: String(body.openingDeadlineTime || cur.openingDeadlineTime).slice(0, 8),
      closingDeadlineTime: String(body.closingDeadlineTime || cur.closingDeadlineTime).slice(0, 8),
      templates: {
        ...cur.templates,
        ...(body.templates && typeof body.templates === 'object' ? body.templates : {}),
      },
      updatedAt: Date.now(),
    };
    pushAudit(state, caller, 'AUTOMATION_CONFIG_UPDATED', 'automation', 'config', 'Update konfigurasi & template WhatsApp/Telegram');
    await writeErp(state);
    res.json({ config: sanitizeAutomationConfigForClient(state.automationConfig) });
  });

  app.post('/api/erp/automation/test', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller || !isManagerOrOwner(caller.role)) {
      res.status(caller ? 403 : 401).json({ error: 'Hanya Owner/Manager yang dapat menguji integrasi notifikasi.' });
      return;
    }
    const channel: 'telegram' | 'whatsapp' = req.body?.channel === 'whatsapp' ? 'whatsapp' : 'telegram';
    const testMsg = `[KOJI SPACE TEST] Uji kirim otomatis dari ${callerLabel(caller)} pada ${new Date().toLocaleString('id-ID')}.`;
    const state = await readErp();
    const result =
      channel === 'telegram'
        ? await sendTelegramMessage(state.automationConfig.telegramBotToken, state.automationConfig.telegramChatId, testMsg)
        : await sendWhatsappWebhook(
            state.automationConfig.whatsappApiUrl,
            state.automationConfig.whatsappApiKey,
            state.automationConfig.whatsappTargetPhone,
            testMsg
          );

    state.automationConfig.lastTestAt = Date.now();
    state.automationConfig.lastTestStatus = result.ok ? 'ok' : 'failed';
    state.automationConfig.lastTestMessage = result.detail;
    state.automationLogs = [
      {
        id: makeId('alog'),
        channel,
        eventKey: 'test',
        message: testMsg,
        status: (result.ok ? 'sent' : 'failed') as 'sent' | 'failed',
        detail: result.detail,
        createdAt: Date.now(),
      },
      ...state.automationLogs,
    ].slice(0, 500);
    await writeErp(state);
    res.status(result.ok ? 200 : 400).json({ ok: result.ok, detail: result.detail, config: sanitizeAutomationConfigForClient(state.automationConfig) });
  });

  app.post('/api/erp/automation/scan', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller || !isManagerOrOwner(caller.role)) {
      res.status(caller ? 403 : 401).json({ error: 'Hanya Owner/Manager yang dapat menjalankan scan pengingat.' });
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    const state = await readErp();
    const bo = await readJsonSafe<Record<string, unknown>>(backofficeFilePath, {});
    const whItems = Array.isArray(bo.warehouseItems) ? (bo.warehouseItems as Array<Record<string, unknown>>) : [];
    const attRecs = Array.isArray(bo.attendanceRecords) ? (bo.attendanceRecords as Array<Record<string, unknown>>) : [];

    const alerts: string[] = [];
    for (const w of whItems) {
      const stk = Number(w.stock ?? w.currentStock ?? 0);
      const min = Number(w.minStock ?? 0);
      if (min > 0 && stk <= min) {
        alerts.push(`Stok minimum: ${String(w.name || w.id)} (${stk} / min ${min} ${String(w.unit || '')})`);
      }
    }
    const todayIn = attRecs.filter((a) => String(a.dateKey) === today && a.type === 'clock_in');
    const todayOut = attRecs.filter((a) => String(a.dateKey) === today && a.type === 'clock_out');
    if (todayIn.length === 0) alerts.push(`Belum ada absen masuk tercatat hari ini (${today}).`);
    if (todayIn.length > 0 && todayOut.length === 0) alerts.push(`Pengingat closing: ${todayIn.length} staf masuk, belum ada absen pulang.`);

    const pendingExpenses = state.cashbookEntries.filter((e) => e.approvalStatus === 'pending');
    if (pendingExpenses.length > 0) alerts.push(`${pendingExpenses.length} pengeluaran kas menunggu persetujuan.`);

    const pendingAudits = state.managementAudits.filter((a) => a.status === 'pending_review');
    if (pendingAudits.length > 0) alerts.push(`${pendingAudits.length} hasil audit stok menunggu review manajemen.`);

    const summaryMsg =
      alerts.length > 0
        ? `[KOJI SPACE ALERT · ${today}]\n- ${alerts.join('\n- ')}`
        : `[KOJI SPACE · ${today}] Tidak ada peringatan kritis saat ini.`;

    const newLogs: ErpAutomationLog[] = [
      { id: makeId('alog'), channel: 'internal', eventKey: 'scan', message: summaryMsg, status: 'logged', createdAt: Date.now() },
    ];
    if (alerts.length > 0 && state.automationConfig.enabled && state.automationConfig.telegramEnabled && state.automationConfig.telegramBotToken) {
      const tr = await sendTelegramMessage(state.automationConfig.telegramBotToken, state.automationConfig.telegramChatId, summaryMsg);
      newLogs.push({ id: makeId('alog'), channel: 'telegram', eventKey: 'scan', message: summaryMsg, status: tr.ok ? 'sent' : 'failed', detail: tr.detail, createdAt: Date.now() });
    }
    if (alerts.length > 0 && state.automationConfig.enabled && state.automationConfig.whatsappEnabled && state.automationConfig.whatsappApiUrl) {
      const wr = await sendWhatsappWebhook(
        state.automationConfig.whatsappApiUrl,
        state.automationConfig.whatsappApiKey,
        state.automationConfig.whatsappTargetPhone,
        summaryMsg
      );
      newLogs.push({ id: makeId('alog'), channel: 'whatsapp', eventKey: 'scan', message: summaryMsg, status: wr.ok ? 'sent' : 'failed', detail: wr.detail, createdAt: Date.now() });
    }
    state.automationLogs = [...newLogs, ...state.automationLogs].slice(0, 500);
    await writeErp(state);
    res.json({ alerts, dispatched: newLogs });
  });

  // ==================== 12. SUMMARY REPORTS ====================
  app.get('/api/erp/reports/summary', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    if (!caller || !isFinanceRole(caller.role)) {
      res.status(caller ? 403 : 401).json({ error: 'Akses laporan terbatas untuk Owner/Manager/Admin.' });
      return;
    }
    const state = await readErp();
    const orders = await readJsonSafe<ServerOrderRecord[]>(ordersFilePath, []);
    const paidOrders = orders.filter((o) => o.paymentStatus === 'paid');
    const totalSales = paidOrders.reduce((s, o) => s + Number(o.total || 0), 0);
    const totalCogs = paidOrders.reduce((s, o) => s + Number((o as unknown as Record<string, unknown>).cogs || 0), 0);
    const totalPurchases = state.purchaseOrders
      .filter((p) => p.status !== 'rejected')
      .reduce((s, p) => s + p.totalAmount, 0);
    const totalWasteEvents = state.dailyStockChecks.reduce(
      (s, c) => s + c.items.reduce((is, it) => is + (it.wasteQty || 0), 0),
      0
    );
    const totalPayrollPaid = state.payrollSlips
      .filter((p) => p.status === 'paid')
      .reduce((s, p) => s + p.netSalary, 0);
    const cashIn = state.cashbookEntries
      .filter((e) => e.approvalStatus === 'approved' && e.type === 'in' && e.category !== 'reversal' && !e.isReversed)
      .reduce((s, e) => s + e.amount, 0);
    const cashOut = state.cashbookEntries
      .filter((e) => e.approvalStatus === 'approved' && e.type === 'out' && e.category !== 'reversal' && !e.isReversed)
      .reduce((s, e) => s + e.amount, 0);

    res.json({
      totalSales,
      paidOrderCount: paidOrders.length,
      totalCogs,
      grossMargin: totalSales - totalCogs,
      totalPurchases,
      totalWasteEvents,
      totalPayrollPaid,
      cashIn,
      cashOut,
      cashBalance: computeCashBalance(state.cashbookEntries),
      pendingAuditCount: state.managementAudits.filter((a) => a.status === 'pending_review').length,
      pendingPoCount: state.purchaseOrders.filter((p) => p.status === 'requested').length,
      pendingSwapCount: state.shiftSchedules.filter((s) => s.swapStatus === 'pending').length,
    });
  });
}
