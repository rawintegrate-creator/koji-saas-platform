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
  alertRules: {
    lowStock: boolean;
    stockVariance: boolean;
    missingClockIn: boolean;
    missingClockOut: boolean;
    missingChecklist: boolean;
    pendingExpense: boolean;
    shiftReminder: boolean;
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

export interface ErpSpTemplate {
  id: string;
  level: 'SP1' | 'SP2' | 'SP3';
  title: string;
  subject: string;
  body: string;
  validDays: number;
  updatedAt: number;
}

export interface ErpWarningLetter {
  id: string;
  letterNumber: string;
  level: 'SP1' | 'SP2' | 'SP3';
  staffId: string;
  staffName: string;
  staffRole: string;
  staffPhone: string;
  issuedDate: string; // YYYY-MM-DD
  validUntil: string; // YYYY-MM-DD
  reason: string;
  subject: string;
  body: string;
  consequenceNote?: string;
  status: 'draft' | 'sent' | 'acknowledged' | 'resolved';
  sentVia?: 'wa_api' | 'manual_wa';
  waSentAt?: number;
  waLastDetail?: string;
  issuedBy: string;
  createdAt: number;
  updatedAt: number;
}

export interface ErpState {
  employeeProfiles: ErpEmployeeProfile[];
  shiftSchedules: ErpShiftSchedule[];
  payrollSlips: ErpPayrollSlip[];
  warningLetters: ErpWarningLetter[];
  spTemplates: ErpSpTemplate[];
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
  alertRules: {
    lowStock: true,
    stockVariance: true,
    missingClockIn: true,
    missingClockOut: true,
    missingChecklist: true,
    pendingExpense: true,
    shiftReminder: true,
  },
  updatedAt: Date.now(),
};

const DEFAULT_SP_TEMPLATES: ErpSpTemplate[] = [
  {
    id: 'tpl-sp1-default',
    level: 'SP1',
    title: 'Template Standar SP1 (Peringatan Pertama)',
    subject: 'Surat Peringatan Pertama (SP1) — Pembinaan Disiplin Kerja',
    body: `Dengan hormat,\n\nBerdasarkan catatan evaluasi operasional {{toko}}, manajemen menyampaikan Surat Peringatan Pertama (SP1) Nomor {{nomor}} kepada:\n- Nama: {{nama}}\n- Jabatan: {{role}}\n\nHal ini diberikan atas pelanggaran / ketidaksesuaian berikut:\n{{alasan}}\n\nSurat peringatan ini berlaku sejak {{tanggal}} hingga {{berlaku}} (60 hari kalender). Kami mengharapkan perbaikan sikap, kedisiplinan, dan pelaksanaan SOP kerja agar operasional berjalan baik.\n\nDemikian surat peringatan ini disampaikan untuk menjadi perhatian dan perbaikan bersama.`,
    validDays: 60,
    updatedAt: 0,
  },
  {
    id: 'tpl-sp2-default',
    level: 'SP2',
    title: 'Template Standar SP2 (Peringatan Kedua)',
    subject: 'Surat Peringatan Kedua (SP2) — Evaluasi Pelanggaran Berulang',
    body: `Dengan hormat,\n\nMenindaklanjuti catatan pembinaan sebelumnya, manajemen {{toko}} menerbitkan Surat Peringatan Kedua (SP2) Nomor {{nomor}} kepada:\n- Nama: {{nama}}\n- Jabatan: {{role}}\n\nAlasan penerbitan SP2:\n{{alasan}}\n\nSurat peringatan ini berlaku sejak {{tanggal}} hingga {{berlaku}} (90 hari kalender). Apabila dalam masa berlaku kembali terjadi pelanggaran serupa atau pelanggaran SOP berat lainnya, manajemen akan meninjau penerbitan SP3.\n\nMohon segera berkoordinasi dengan Store Manager/Owner untuk rencana perbaikan.`,
    validDays: 90,
    updatedAt: 0,
  },
  {
    id: 'tpl-sp3-default',
    level: 'SP3',
    title: 'Template Standar SP3 (Peringatan Terakhir)',
    subject: 'Surat Peringatan Ketiga / Terakhir (SP3)',
    body: `Dengan hormat,\n\nManajemen {{toko}} menerbitkan Surat Peringatan Ketiga / Terakhir (SP3) Nomor {{nomor}} kepada:\n- Nama: {{nama}}\n- Jabatan: {{role}}\n\nDasar penerbitan SP3:\n{{alasan}}\n\nSurat ini berlaku sejak {{tanggal}} hingga {{berlaku}} (90 hari kalender). Surat ini merupakan peringatan terakhir sebelum manajemen mengambil keputusan lanjutan sesuai perjanjian kerja dan ketentuan ketenagakerjaan yang berlaku.\n\nHarap segera melakukan pertemuan klarifikasi dengan manajemen.`,
    validDays: 90,
    updatedAt: 0,
  },
];

function emptyErpState(): ErpState {
  return {
    employeeProfiles: [],
    shiftSchedules: [],
    payrollSlips: [],
    warningLetters: [],
    spTemplates: DEFAULT_SP_TEMPLATES.map((t) => ({ ...t })),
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
    alertRules: { ...DEFAULT_AUTOMATION_CONFIG.alertRules, ...(cfg.alertRules || {}) },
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
    warningLetters: Array.isArray(raw.warningLetters) ? raw.warningLetters : [],
    spTemplates:
      Array.isArray(raw.spTemplates) && raw.spTemplates.length > 0
        ? raw.spTemplates
        : DEFAULT_SP_TEMPLATES.map((t) => ({ ...t })),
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
        warningLetters: isManagerOrOwner(caller.role) || caller.role === 'admin'
          ? erp.warningLetters
          : erp.warningLetters.filter(
              (w) => w.staffId === caller.account.id || w.staffName.toLowerCase() === callerLabel(caller).toLowerCase()
            ),
        spTemplates: isManagerOrOwner(caller.role) || caller.role === 'admin' ? erp.spTemplates : [],
        dailyStockChecks: erp.dailyStockChecks,
        managementAudits: isManagerOrOwner(caller.role) ? erp.managementAudits : [],
        centralWarehouseItems: isWarehouseRole(caller.role) ? erp.centralWarehouseItems : erp.centralWarehouseItems.map((i) => ({ ...i, unitCost: 0 })),
        stockTransfers: erp.stockTransfers,
        suppliers: isWarehouseRole(caller.role) ? erp.suppliers : [],
        purchaseOrders: isWarehouseRole(caller.role) ? erp.purchaseOrders : [],
        cashbookEntries: canSeeFinance ? erp.cashbookEntries : [],
        cashBalance: canSeeFinance ? cashBalance : 0,
        automationConfig: caller.role === 'owner'
          ? sanitizeAutomationConfigForClient(erp.automationConfig)
          : null,
        automationLogs: caller.role === 'owner' ? erp.automationLogs.slice(0, 100) : [],
        auditLogs: caller.role === 'owner' ? erp.auditLogs.slice(0, 200) : [],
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

  app.patch('/api/erp/shifts/:id', async (req: Request, res: Response) => {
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
      res.status(403).json({ error: 'Hanya Owner atau Manager yang dapat mengubah jadwal shift.' });
      return;
    }
    const id = String(req.params.id || '');
    const state = await readErp();
    const idx = state.shiftSchedules.findIndex((s) => s.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Jadwal shift tidak ditemukan.' });
      return;
    }
    const cur = state.shiftSchedules[idx];
    const body = req.body || {};
    const shiftType = ['opening', 'mid', 'closing', 'off'].includes(String(body.shiftType))
      ? (String(body.shiftType) as ErpShiftSchedule['shiftType'])
      : cur.shiftType;
    const updated: ErpShiftSchedule = {
      ...cur,
      staffName: body.staffName !== undefined ? String(body.staffName).trim().slice(0, 80) || cur.staffName : cur.staffName,
      role: body.role !== undefined ? String(body.role).slice(0, 30) : cur.role,
      dateKey: body.dateKey !== undefined ? String(body.dateKey).slice(0, 16) : cur.dateKey,
      shiftType,
      startTime: body.startTime !== undefined ? String(body.startTime).slice(0, 8) : cur.startTime,
      endTime: body.endTime !== undefined ? String(body.endTime).slice(0, 8) : cur.endTime,
    };
    state.shiftSchedules[idx] = updated;
    pushAudit(state, caller, 'SHIFT_UPDATED', 'shift', id, `Ubah jadwal ${updated.staffName} ${updated.shiftType} (${updated.dateKey})`);
    await writeErp(state);
    res.json({ shift: updated });
  });

  app.delete('/api/erp/shifts/:id', async (req: Request, res: Response) => {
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
      res.status(403).json({ error: 'Hanya Owner atau Manager yang dapat menghapus jadwal shift.' });
      return;
    }
    const id = String(req.params.id || '');
    const state = await readErp();
    const cur = state.shiftSchedules.find((s) => s.id === id);
    if (!cur) {
      res.status(404).json({ error: 'Jadwal shift tidak ditemukan.' });
      return;
    }
    state.shiftSchedules = state.shiftSchedules.filter((s) => s.id !== id);
    pushAudit(state, caller, 'SHIFT_DELETED', 'shift', id, `Hapus jadwal ${cur.staffName} (${cur.dateKey})`);
    await writeErp(state);
    res.json({ ok: true, id });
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

  app.delete('/api/erp/payroll/:id', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller || !isManagerOrOwner(caller.role)) {
      res.status(caller ? 403 : 401).json({ error: 'Hanya Owner atau Manager yang dapat menghapus draft slip gaji.' });
      return;
    }
    const state = await readErp();
    const cur = state.payrollSlips.find((s) => s.id === req.params.id);
    if (!cur) {
      res.status(404).json({ error: 'Slip gaji tidak ditemukan.' });
      return;
    }
    if (cur.status !== 'draft') {
      res.status(409).json({ error: 'Hanya slip gaji berstatus draft yang dapat dihapus.' });
      return;
    }
    state.payrollSlips = state.payrollSlips.filter((s) => s.id !== req.params.id);
    pushAudit(state, caller, 'PAYROLL_DRAFT_DELETED', 'payroll', cur.id, `Hapus draft slip gaji ${cur.staffName} (${cur.periodKey})`);
    await writeErp(state);
    res.json({ ok: true, id: cur.id });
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
    if (!caller || caller.role !== 'owner') {
      res.status(caller ? 403 : 401).json({ error: 'Hanya Owner yang dapat mengatur otomasi notifikasi.' });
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
      alertRules: {
        ...DEFAULT_AUTOMATION_CONFIG.alertRules,
        ...(cur.alertRules || {}),
        ...(body.alertRules && typeof body.alertRules === 'object'
          ? {
              ...(body.alertRules.lowStock !== undefined ? { lowStock: Boolean(body.alertRules.lowStock) } : {}),
              ...(body.alertRules.stockVariance !== undefined ? { stockVariance: Boolean(body.alertRules.stockVariance) } : {}),
              ...(body.alertRules.missingClockIn !== undefined ? { missingClockIn: Boolean(body.alertRules.missingClockIn) } : {}),
              ...(body.alertRules.missingClockOut !== undefined ? { missingClockOut: Boolean(body.alertRules.missingClockOut) } : {}),
              ...(body.alertRules.missingChecklist !== undefined ? { missingChecklist: Boolean(body.alertRules.missingChecklist) } : {}),
              ...(body.alertRules.pendingExpense !== undefined ? { pendingExpense: Boolean(body.alertRules.pendingExpense) } : {}),
              ...(body.alertRules.shiftReminder !== undefined ? { shiftReminder: Boolean(body.alertRules.shiftReminder) } : {}),
            }
          : {}),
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
    if (!caller || caller.role !== 'owner') {
      res.status(caller ? 403 : 401).json({ error: 'Hanya Owner yang dapat menguji integrasi notifikasi.' });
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
    const checkSubs = Array.isArray(bo.jobdeskSubmissions) ? (bo.jobdeskSubmissions as Array<Record<string, unknown>>) : [];
    const rules = { ...DEFAULT_AUTOMATION_CONFIG.alertRules, ...(state.automationConfig.alertRules || {}) };

    const alerts: string[] = [];
    if (rules.lowStock) {
      for (const w of whItems) {
        const stk = Number(w.stock ?? w.currentStock ?? 0);
        const min = Number(w.minStock ?? 0);
        if (min > 0 && stk <= min) {
          alerts.push(`Stok minimum: ${String(w.name || w.id)} (${stk} / min ${min} ${String(w.unit || '')})`);
        }
      }
    }
    const todayIn = attRecs.filter((a) => String(a.dateKey) === today && a.type === 'clock_in');
    const todayOut = attRecs.filter((a) => String(a.dateKey) === today && a.type === 'clock_out');
    if (rules.missingClockIn && todayIn.length === 0) alerts.push(`Belum ada absen masuk tercatat hari ini (${today}).`);
    if (rules.missingClockOut && todayIn.length > 0 && todayOut.length === 0) alerts.push(`Pengingat closing: ${todayIn.length} staf masuk, belum ada absen pulang.`);

    if (rules.missingChecklist) {
      const hasOpenCheck = checkSubs.some((c) => String(c.dateKey) === today && c.shiftType === 'opening');
      if (!hasOpenCheck) alerts.push(`Checklist jobdesk opening hari ini (${today}) belum dikirim.`);
    }

    if (rules.pendingExpense) {
      const pendingExpenses = state.cashbookEntries.filter((e) => e.approvalStatus === 'pending');
      if (pendingExpenses.length > 0) alerts.push(`${pendingExpenses.length} pengeluaran kas menunggu persetujuan.`);
    }

    if (rules.stockVariance) {
      const pendingAudits = state.managementAudits.filter((a) => a.status === 'pending_review');
      if (pendingAudits.length > 0) alerts.push(`${pendingAudits.length} hasil audit stok menunggu review manajemen.`);
    }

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

  // ==================== 13. OWNER-ONLY ONE-CLICK DEMO SEED & CLEAR ====================
  app.post('/api/erp/demo/seed', async (req: Request, res: Response) => {
    if (process.env.NODE_ENV === 'production' && process.env.KOJI_ALLOW_DEMO_SEEDS !== 'true') {
      res.status(403).json({
        error: 'Demo data seeding is permanently disabled in production.',
        code: 'DEMO_DISABLED',
      });
      return;
    }
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller || caller.role !== 'owner') {
      res.status(caller ? 403 : 401).json({ error: 'Hanya Owner yang dapat memuat data demo.' });
      return;
    }

    const now = Date.now();
    const d = new Date(now);
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const tomorrowDate = new Date(now + 86400000);
    const tomorrow = `${tomorrowDate.getFullYear()}-${String(tomorrowDate.getMonth() + 1).padStart(2, '0')}-${String(tomorrowDate.getDate()).padStart(2, '0')}`;
    const periodKey = today.slice(0, 7);

    const erp = await readErp();
    const hasDemo = (arr: Array<{ id: string }>, id: string) => arr.some((x) => x.id === id);

    // Suppliers
    const demoSuppliers: ErpSupplier[] = [
      { id: 'demo-sup-roastery', name: 'Rasa Nusantara Roastery', contactName: 'Bapak Hendra', phone: '6281234560101', email: 'order@rasanusantara.example', address: 'Bandung Selatan', paymentTerms: 'NET 14', rating: 4.8, catalog: [{ itemName: 'House Blend Espresso', unit: 'gr', unitPrice: 240 }], notes: 'Pengiriman setiap Selasa & Jumat', active: true, createdAt: now - 86400000 * 14, updatedAt: now },
      { id: 'demo-sup-dairy', name: 'Segar Dairy Farm', contactName: 'Ibu Sari', phone: '6281234560202', email: 'halo@segardairy.example', address: 'Lembang, Bandung', paymentTerms: 'COD', rating: 4.7, catalog: [{ itemName: 'Fresh Milk Pasteurized', unit: 'ml', unitPrice: 22 }], notes: 'Minimum order 12 liter', active: true, createdAt: now - 86400000 * 12, updatedAt: now },
      { id: 'demo-sup-pack', name: 'Kemas Kita Supply', contactName: 'Riko', phone: '6281234560303', email: 'cs@kemaskita.example', address: 'Jakarta Timur', paymentTerms: 'NET 7', rating: 4.5, catalog: [{ itemName: 'Cup Iced 12oz + Lid', unit: 'pcs', unitPrice: 950 }], notes: 'Cup, lid, paper bag custom logo', active: true, createdAt: now - 86400000 * 10, updatedAt: now },
    ];
    for (const sup of demoSuppliers) if (!hasDemo(erp.suppliers, sup.id)) erp.suppliers.push(sup);

    // Central Warehouse
    const demoCentral: ErpCentralWarehouseItem[] = [
      { id: 'demo-cw-beans', sku: 'CW-BN-01', name: 'House Blend Koji Espresso', category: 'Coffee Beans', unit: 'gr', stock: 8000, minStock: 3000, unitCost: 240, updatedAt: now },
      { id: 'demo-cw-matcha', sku: 'CW-MT-01', name: 'Uji Matcha Ceremonial', category: 'Tea & Matcha', unit: 'gr', stock: 650, minStock: 400, unitCost: 1100, updatedAt: now },
    ];
    for (const cw of demoCentral) if (!hasDemo(erp.centralWarehouseItems, cw.id)) erp.centralWarehouseItems.push(cw);

    // Purchase Orders
    const demoPOs: ErpPurchaseOrder[] = [
      {
        id: 'demo-po-1',
        poNumber: 'PO-DEMO-001',
        supplierId: 'demo-sup-dairy',
        supplierName: 'Segar Dairy Farm',
        items: [{ itemId: 'demo-wh-milk', itemName: 'Fresh Milk Pasteurized', unit: 'ml', qty: 12000, unitPrice: 22, subtotal: 264000 }],
        totalAmount: 264000,
        status: 'approved',
        requestedBy: 'Manager Raka',
        approvedBy: 'Owner Koji',
        note: 'Restock susu harian prioritas',
        createdAt: now - 86400000 * 2,
        updatedAt: now - 86400000,
      },
      {
        id: 'demo-po-2',
        poNumber: 'PO-DEMO-002',
        supplierId: 'demo-sup-roastery',
        supplierName: 'Rasa Nusantara Roastery',
        items: [{ itemId: 'demo-wh-beans', itemName: 'House Blend Espresso', unit: 'gr', qty: 3000, unitPrice: 240, subtotal: 720000 }],
        totalAmount: 720000,
        status: 'requested',
        requestedBy: 'Barista Dimas',
        note: 'Persiapan akhir pekan',
        createdAt: now - 3600000 * 6,
        updatedAt: now - 3600000 * 6,
      },
    ];
    for (const po of demoPOs) if (!hasDemo(erp.purchaseOrders, po.id)) erp.purchaseOrders.unshift(po);

    // Daily Stock Check + Management Audit
    const demoChecks: ErpDailyStockCheck[] = [
      {
        id: 'demo-sc-open',
        dateKey: today,
        session: 'opening',
        branchId: 'main',
        staffId: 'demo-emp-barista',
        staffName: 'Dimas Pratama',
        staffRole: 'barista',
        items: [
          { itemId: 'demo-wh-beans', itemName: 'House Blend Espresso', unit: 'gr', systemQty: 1850, actualWeight: 1710, wasteQty: 40, transferQty: 0, variance: -140, photoUrl: '', note: 'Kalibrasi dial-in pagi 40gr' },
          { itemId: 'demo-wh-milk', itemName: 'Fresh Milk Pasteurized', unit: 'ml', systemQty: 2500, actualWeight: 2400, wasteQty: 100, transferQty: 0, variance: -100, photoUrl: '', note: 'Steaming test' },
        ],
        notes: 'Kalibrasi espresso opening selesai.',
        status: 'submitted',
        createdAt: now - 3600000 * 4,
      },
    ];
    for (const sc of demoChecks) if (!hasDemo(erp.dailyStockChecks, sc.id)) erp.dailyStockChecks.unshift(sc);

    if (!hasDemo(erp.managementAudits, 'demo-audit-1')) {
      erp.managementAudits.unshift({
        id: 'demo-audit-1',
        dateKey: today,
        session: 'opening',
        branchId: 'main',
        stockCheckId: 'demo-sc-open',
        auditorId: caller.account.id,
        auditorName: caller.account.name || 'Owner',
        items: [
          { itemId: 'demo-wh-beans', itemName: 'House Blend Espresso', unit: 'gr', systemQty: 1850, teamReportedQty: 1710, blindActualQty: 1690, varianceVsSystem: -160, varianceVsTeam: -20, unitCost: 240, varianceCost: -38400 },
        ],
        totalVarianceCost: -38400,
        notes: 'Selisih beans perlu dikonfirmasi ke tim bar.',
        status: 'pending_review',
        appliedToInventory: false,
        createdAt: now - 3600000 * 2,
      });
    }

    // Employee Profiles & Weekly Shifts
    const demoProfiles: ErpEmployeeProfile[] = [
      { staffId: 'demo-emp-barista', name: 'Dimas Pratama', email: 'dimas.demo@kojispace.local', phone: '081200000101', role: 'barista', division: 'Bar & Coffee', employmentStatus: 'tetap', joinDate: '2026-01-10', baseSalary: 3200000, allowance: 400000, overtimeHourlyRate: 28000, bankName: 'BCA', bankAccount: '123000111', notes: 'Data demo', updatedAt: now },
      { staffId: 'demo-emp-kasir', name: 'Nadia Putri', email: 'nadia.demo@kojispace.local', phone: '081200000102', role: 'kasir', division: 'Frontliner', employmentStatus: 'tetap', joinDate: '2026-02-01', baseSalary: 3000000, allowance: 350000, overtimeHourlyRate: 25000, bankName: 'Mandiri', bankAccount: '123000222', notes: 'Data demo', updatedAt: now },
      { staffId: 'demo-emp-runner', name: 'Arif Santoso', email: 'arif.demo@kojispace.local', phone: '081200000103', role: 'runner', division: 'Kitchen & Floor', employmentStatus: 'kontrak', joinDate: '2026-03-15', baseSalary: 2700000, allowance: 300000, overtimeHourlyRate: 22000, bankName: 'BRI', bankAccount: '123000333', notes: 'Data demo', updatedAt: now },
    ];
    for (const pr of demoProfiles) {
      if (!erp.employeeProfiles.some((x) => x.staffId === pr.staffId)) erp.employeeProfiles.push(pr);
    }

    const createdBy = callerLabel(caller);
    const demoShifts: ErpShiftSchedule[] = [
      { id: 'demo-sh-1', staffId: 'demo-emp-barista', staffName: 'Dimas Pratama', role: 'barista', branchId: 'main', dateKey: today, shiftType: 'opening', startTime: '08:00', endTime: '16:00', status: 'scheduled', createdBy, createdAt: now },
      { id: 'demo-sh-2', staffId: 'demo-emp-kasir', staffName: 'Nadia Putri', role: 'kasir', branchId: 'main', dateKey: today, shiftType: 'opening', startTime: '08:00', endTime: '16:00', status: 'swap_requested', swapStatus: 'pending', swapTargetStaffName: 'Arif Santoso', swapReason: 'Keperluan kampus pagi', createdBy, createdAt: now },
      { id: 'demo-sh-3', staffId: 'demo-emp-runner', staffName: 'Arif Santoso', role: 'runner', branchId: 'main', dateKey: today, shiftType: 'closing', startTime: '14:00', endTime: '22:00', status: 'scheduled', createdBy, createdAt: now },
      { id: 'demo-sh-4', staffId: 'demo-emp-barista', staffName: 'Dimas Pratama', role: 'barista', branchId: 'main', dateKey: tomorrow, shiftType: 'mid', startTime: '11:00', endTime: '19:00', status: 'scheduled', createdBy, createdAt: now },
      { id: 'demo-sh-5', staffId: 'demo-emp-kasir', staffName: 'Nadia Putri', role: 'kasir', branchId: 'main', dateKey: tomorrow, shiftType: 'closing', startTime: '14:00', endTime: '22:00', status: 'scheduled', createdBy, createdAt: now },
    ];
    for (const sh of demoShifts) if (!hasDemo(erp.shiftSchedules, sh.id)) erp.shiftSchedules.push(sh);

    // Payroll Drafts
    const demoSlips: ErpPayrollSlip[] = [
      {
        id: 'demo-pay-1',
        periodKey,
        staffId: 'demo-emp-barista',
        staffName: 'Dimas Pratama',
        role: 'barista',
        attendanceDays: 22,
        lateCount: 1,
        absentCount: 0,
        disciplineScore: 92,
        baseSalary: 3200000,
        allowance: 400000,
        overtimeHours: 4,
        overtimePay: 112000,
        deductionAmount: 0,
        deductionReason: '',
        netSalary: 3712000,
        status: 'draft',
        createdAt: now - 3600000 * 12,
      },
      {
        id: 'demo-pay-2',
        periodKey,
        staffId: 'demo-emp-kasir',
        staffName: 'Nadia Putri',
        role: 'kasir',
        attendanceDays: 23,
        lateCount: 0,
        absentCount: 0,
        disciplineScore: 98,
        baseSalary: 3000000,
        allowance: 350000,
        overtimeHours: 2,
        overtimePay: 50000,
        deductionAmount: 0,
        deductionReason: '',
        netSalary: 3400000,
        status: 'approved',
        approvedBy: 'Owner Koji',
        approvedAt: now - 3600000 * 5,
        createdAt: now - 86400000,
      },
    ];
    for (const sl of demoSlips) if (!hasDemo(erp.payrollSlips, sl.id)) erp.payrollSlips.unshift(sl);

    // Cashbook Entries
    const demoCash: ErpCashbookEntry[] = [
      { id: 'demo-cb-1', dateKey: today, type: 'in', category: 'sales_income', amount: 1850000, description: 'Rekap Penjualan Shift Pagi (Demo)', approvalStatus: 'approved', createdBy: 'Nadia Putri', approvedBy: 'Owner Koji', createdAt: now - 3600000 * 5 },
      { id: 'demo-cb-2', dateKey: today, type: 'out', category: 'operational_expense', amount: 95000, description: 'Es batu kristal & galon air isi ulang (Demo)', approvalStatus: 'pending', createdBy: 'Dimas Pratama', createdAt: now - 3600000 * 1 },
      { id: 'demo-cb-3', dateKey: today, type: 'out', category: 'inventory_purchase', amount: 264000, description: 'DP Fresh Milk Segar Dairy (Demo)', approvalStatus: 'approved', createdBy: 'Manager Raka', approvedBy: 'Owner Koji', createdAt: now - 86400000 },
    ];
    for (const cb of demoCash) if (!hasDemo(erp.cashbookEntries, cb.id)) erp.cashbookEntries.unshift(cb);

    pushAudit(erp, caller, 'DEMO_SEEDED', 'system', 'demo', 'Memuat paket data demo operasional lengkap');
    await writeErp(erp);

    // Backoffice Warehouse Items, Attendance (with safe SVG placeholder photos), Checklists
    const bo = await readJsonSafe<Record<string, unknown>>(backofficeFilePath, {});
    const whArr = Array.isArray(bo.warehouseItems) ? [...(bo.warehouseItems as Array<Record<string, unknown>>)] : [];
    const makeSvgPhoto = (label: string, accent: string) =>
      `data:image/svg+xml;utf8,${encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400"><rect width="640" height="400" fill="#14261C"/><rect x="20" y="20" width="600" height="360" rx="18" fill="#1f3829" stroke="${accent}" stroke-width="4"/><text x="320" y="185" fill="#F7F6F2" font-family="sans-serif" font-size="28" font-weight="700" text-anchor="middle">${label}</text><text x="320" y="225" fill="${accent}" font-family="monospace" font-size="16" text-anchor="middle">KOJI SPACE · DEMO ${today}</text></svg>`
      )}`;

    const demoWhItems = [
      { id: 'demo-wh-beans', sku: 'BN-001', name: 'House Blend Espresso', category: 'Coffee Beans', unit: 'gr', currentStock: 1710, minStock: 1000, costPerUnit: 240, supplier: 'Rasa Nusantara Roastery' },
      { id: 'demo-wh-milk', sku: 'ML-001', name: 'Fresh Milk Pasteurized', category: 'Dairy & Susu', unit: 'ml', currentStock: 1800, minStock: 3000, costPerUnit: 22, supplier: 'Segar Dairy Farm' },
      { id: 'demo-wh-matcha', sku: 'MT-001', name: 'Uji Matcha Grade A', category: 'Tea & Matcha', unit: 'gr', currentStock: 120, minStock: 250, costPerUnit: 1100, supplier: 'Rasa Nusantara Roastery' },
      { id: 'demo-wh-cup', sku: 'PK-001', name: 'Cup Iced 12oz + Lid', category: 'Packaging', unit: 'pcs', currentStock: 420, minStock: 150, costPerUnit: 950, supplier: 'Kemas Kita Supply' },
      { id: 'demo-wh-syrup', sku: 'SY-001', name: 'Sirup Aren Organik', category: 'Syrup', unit: 'ml', currentStock: 1500, minStock: 500, costPerUnit: 85, supplier: 'Rasa Nusantara Roastery' },
    ];
    for (const w of demoWhItems) {
      if (!whArr.some((x) => String(x.id) === w.id)) whArr.push(w);
    }

    const attArr = Array.isArray(bo.attendanceRecords) ? [...(bo.attendanceRecords as Array<Record<string, unknown>>)] : [];
    const demoAtt = [
      {
        id: 'demo-att-in-1',
        staffUid: 'demo-emp-barista',
        staffEmail: 'dimas.demo@kojispace.local',
        staffName: 'Dimas Pratama',
        staffRole: 'barista',
        type: 'clock_in',
        lat: -7.9432,
        lng: 112.6171,
        withinRadius: true,
        distanceMeters: 18,
        dateKey: today,
        photoUrl: makeSvgPhoto('SELFIE MASUK · DIMAS', '#4ade80'),
        cleaningPhotos: [
          { areaId: 'bar_area', areaLabel: 'Area Bar Espresso', session: 'masuk', photoUrl: makeSvgPhoto('BAR · OPENING BERSIH', '#4ade80'), capturedAt: now - 3600000 * 5 },
          { areaId: 'outdoor_yard', areaLabel: 'Halaman & Teras', session: 'masuk', photoUrl: makeSvgPhoto('HALAMAN · OPENING RAPI', '#4ade80'), capturedAt: now - 3600000 * 5 },
        ],
        verificationStatus: 'verified',
        createdAt: now - 3600000 * 5,
      },
      {
        id: 'demo-att-out-1',
        staffUid: 'demo-emp-barista',
        staffEmail: 'dimas.demo@kojispace.local',
        staffName: 'Dimas Pratama',
        staffRole: 'barista',
        type: 'clock_out',
        lat: -7.9432,
        lng: 112.6171,
        withinRadius: true,
        distanceMeters: 15,
        dateKey: today,
        photoUrl: makeSvgPhoto('SELFIE PULANG · DIMAS', '#fb923c'),
        cleaningPhotos: [
          { areaId: 'bar_area', areaLabel: 'Area Bar Espresso', session: 'pulang', photoUrl: makeSvgPhoto('BAR · CLOSING BERSIH', '#fb923c'), capturedAt: now - 3600000 * 1 },
          { areaId: 'outdoor_yard', areaLabel: 'Halaman & Teras', session: 'pulang', photoUrl: makeSvgPhoto('HALAMAN · CLOSING RAPI', '#fb923c'), capturedAt: now - 3600000 * 1 },
        ],
        verificationStatus: 'pending',
        createdAt: now - 3600000 * 1,
      },
    ];
    for (const a of demoAtt) {
      if (!attArr.some((x) => String(x.id) === a.id)) attArr.unshift(a);
    }

    const subArr = Array.isArray(bo.jobdeskSubmissions) ? [...(bo.jobdeskSubmissions as Array<Record<string, unknown>>)] : [];
    const demoSub = {
      id: 'demo-sub-open',
      dateKey: today,
      shiftType: 'opening',
      staffUid: 'demo-emp-barista',
      staffName: 'Dimas Pratama',
      staffRole: 'barista',
      completedTaskIds: ['t1', 't2', 't3'],
      totalTasks: 4,
      notes: 'Mesin espresso sudah dial-in, area bar bersih siap buka.',
      verificationStatus: 'pending',
      createdAt: now - 3600000 * 4,
    };
    if (!subArr.some((x) => String(x.id) === demoSub.id)) subArr.unshift(demoSub);

    const nextBo = {
      ...bo,
      warehouseItems: whArr,
      attendanceRecords: attArr,
      jobdeskSubmissions: subArr,
    };
    await writeJsonAtomic(backofficeFilePath, nextBo);
    broadcastLiveEvent('backoffice:updated', { collection: 'all', action: 'demo_seeded' });

    res.json({
      ok: true,
      message: 'Data demo operasional lengkap berhasil dimuat.',
      counts: {
        warehouseItems: demoWhItems.length,
        suppliers: demoSuppliers.length,
        purchaseOrders: demoPOs.length,
        shifts: demoShifts.length,
        payrollSlips: demoSlips.length,
        cashbookEntries: demoCash.length,
        attendanceRecords: demoAtt.length,
      },
    });
  });

  app.post('/api/erp/demo/clear', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller || caller.role !== 'owner') {
      res.status(caller ? 403 : 401).json({ error: 'Hanya Owner yang dapat menghapus data demo.' });
      return;
    }

    const isDemoId = (id: unknown) => String(id || '').startsWith('demo-');
    const erp = await readErp();
    erp.suppliers = erp.suppliers.filter((x) => !isDemoId(x.id));
    erp.centralWarehouseItems = erp.centralWarehouseItems.filter((x) => !isDemoId(x.id));
    erp.stockTransfers = erp.stockTransfers.filter((x) => !isDemoId(x.id));
    erp.purchaseOrders = erp.purchaseOrders.filter((x) => !isDemoId(x.id));
    erp.dailyStockChecks = erp.dailyStockChecks.filter((x) => !isDemoId(x.id));
    erp.managementAudits = erp.managementAudits.filter((x) => !isDemoId(x.id));
    erp.employeeProfiles = erp.employeeProfiles.filter((x) => !isDemoId(x.staffId));
    erp.shiftSchedules = erp.shiftSchedules.filter((x) => !isDemoId(x.id));
    erp.payrollSlips = erp.payrollSlips.filter((x) => !isDemoId(x.id));
    erp.warningLetters = erp.warningLetters.filter((x) => !isDemoId(x.id));
    erp.cashbookEntries = erp.cashbookEntries.filter((x) => !isDemoId(x.id));
    pushAudit(erp, caller, 'DEMO_CLEARED', 'system', 'demo', 'Menghapus seluruh data demo operasional');
    await writeErp(erp);

    const bo = await readJsonSafe<Record<string, unknown>>(backofficeFilePath, {});
    const filterList = (v: unknown) => (Array.isArray(v) ? v.filter((x) => !isDemoId((x as Record<string, unknown>)?.id)) : v);
    const nextBo = {
      ...bo,
      warehouseItems: filterList(bo.warehouseItems),
      attendanceRecords: filterList(bo.attendanceRecords),
      jobdeskSubmissions: filterList(bo.jobdeskSubmissions),
    };
    await writeJsonAtomic(backofficeFilePath, nextBo);
    broadcastLiveEvent('backoffice:updated', { collection: 'all', action: 'demo_cleared' });

    res.json({ ok: true, message: 'Seluruh data demo telah dihapus. Data asli tetap aman.' });
  });

  // ==================== 14. SURAT PERINGATAN (SP) & TEMPLATE CRUD + WA ====================
  const normalizePhoneForWa = (raw: string): string => {
    const digits = String(raw || '').replace(/[^\d]/g, '');
    if (!digits) return '';
    if (digits.startsWith('0')) return '62' + digits.slice(1);
    return digits;
  };

  app.post('/api/erp/warning-letters', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller || !isManagerOrOwner(caller.role)) {
      res.status(caller ? 403 : 401).json({ error: 'Hanya Owner atau Manager yang dapat membuat Surat Peringatan.' });
      return;
    }
    const body = req.body || {};
    const level: ErpWarningLetter['level'] = ['SP1', 'SP2', 'SP3'].includes(String(body.level))
      ? (String(body.level) as ErpWarningLetter['level'])
      : 'SP1';
    const staffName = String(body.staffName || '').trim().slice(0, 80);
    const letterBody = String(body.body || '').trim().slice(0, 4000);
    if (!staffName || !letterBody) {
      res.status(400).json({ error: 'Nama karyawan dan isi surat SP wajib diisi.' });
      return;
    }
    const state = await readErp();
    const now = Date.now();
    const issuedDate = String(body.issuedDate || new Date(now).toISOString().slice(0, 10)).slice(0, 10);
    const validUntil = String(
      body.validUntil || new Date(Date.parse(issuedDate) + 60 * 86400000).toISOString().slice(0, 10)
    ).slice(0, 10);
    const seq = String(state.warningLetters.filter((w) => w.level === level).length + 1).padStart(3, '0');
    const ym = issuedDate.slice(0, 7).replace('-', '/');
    const letterNumber = String(body.letterNumber || '').trim().slice(0, 60) || `${level}/KOJI/${ym}/${seq}`;
    const letter: ErpWarningLetter = {
      id: makeId('sp'),
      letterNumber,
      level,
      staffId: String(body.staffId || staffName.toLowerCase().replace(/\s+/g, '-')).slice(0, 80),
      staffName,
      staffRole: String(body.staffRole || 'staff').slice(0, 30),
      staffPhone: normalizePhoneForWa(String(body.staffPhone || '')).slice(0, 24),
      issuedDate,
      validUntil,
      reason: String(body.reason || '').trim().slice(0, 500),
      subject: String(body.subject || `Surat Peringatan (${level})`).trim().slice(0, 180),
      body: letterBody,
      consequenceNote: String(body.consequenceNote || '').trim().slice(0, 400),
      status: 'draft',
      issuedBy: callerLabel(caller),
      createdAt: now,
      updatedAt: now,
    };
    state.warningLetters = [letter, ...state.warningLetters].slice(0, 500);
    pushAudit(state, caller, 'SP_CREATED', 'warning_letter', letter.id, `Buat ${letter.level} (${letter.letterNumber}) untuk ${letter.staffName}`);
    await writeErp(state);
    res.status(201).json({ letter });
  });

  app.patch('/api/erp/warning-letters/:id', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller || !isManagerOrOwner(caller.role)) {
      res.status(caller ? 403 : 401).json({ error: 'Hanya Owner atau Manager yang dapat mengubah Surat Peringatan.' });
      return;
    }
    const state = await readErp();
    const idx = state.warningLetters.findIndex((w) => w.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Surat Peringatan tidak ditemukan.' });
      return;
    }
    const cur = state.warningLetters[idx];
    const body = req.body || {};
    const status: ErpWarningLetter['status'] = ['draft', 'sent', 'acknowledged', 'resolved'].includes(String(body.status))
      ? (String(body.status) as ErpWarningLetter['status'])
      : cur.status;
    const level: ErpWarningLetter['level'] = ['SP1', 'SP2', 'SP3'].includes(String(body.level))
      ? (String(body.level) as ErpWarningLetter['level'])
      : cur.level;
    const updated: ErpWarningLetter = {
      ...cur,
      letterNumber: body.letterNumber !== undefined ? String(body.letterNumber).trim().slice(0, 60) || cur.letterNumber : cur.letterNumber,
      level,
      staffName: body.staffName !== undefined ? String(body.staffName).trim().slice(0, 80) || cur.staffName : cur.staffName,
      staffRole: body.staffRole !== undefined ? String(body.staffRole).slice(0, 30) : cur.staffRole,
      staffPhone: body.staffPhone !== undefined ? normalizePhoneForWa(String(body.staffPhone)).slice(0, 24) : cur.staffPhone,
      issuedDate: body.issuedDate !== undefined ? String(body.issuedDate).slice(0, 10) : cur.issuedDate,
      validUntil: body.validUntil !== undefined ? String(body.validUntil).slice(0, 10) : cur.validUntil,
      reason: body.reason !== undefined ? String(body.reason).trim().slice(0, 500) : cur.reason,
      subject: body.subject !== undefined ? String(body.subject).trim().slice(0, 180) : cur.subject,
      body: body.body !== undefined ? String(body.body).trim().slice(0, 4000) : cur.body,
      consequenceNote: body.consequenceNote !== undefined ? String(body.consequenceNote).trim().slice(0, 400) : cur.consequenceNote,
      status,
      updatedAt: Date.now(),
    };
    state.warningLetters[idx] = updated;
    pushAudit(state, caller, 'SP_UPDATED', 'warning_letter', updated.id, `Update ${updated.level} (${updated.letterNumber}) — ${updated.staffName}`);
    await writeErp(state);
    res.json({ letter: updated });
  });

  app.delete('/api/erp/warning-letters/:id', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller || !isManagerOrOwner(caller.role)) {
      res.status(caller ? 403 : 401).json({ error: 'Hanya Owner atau Manager yang dapat menghapus Surat Peringatan.' });
      return;
    }
    const state = await readErp();
    const cur = state.warningLetters.find((w) => w.id === req.params.id);
    if (!cur) {
      res.status(404).json({ error: 'Surat Peringatan tidak ditemukan.' });
      return;
    }
    state.warningLetters = state.warningLetters.filter((w) => w.id !== req.params.id);
    pushAudit(state, caller, 'SP_DELETED', 'warning_letter', cur.id, `Hapus ${cur.level} (${cur.letterNumber}) — ${cur.staffName}`);
    await writeErp(state);
    res.json({ ok: true, id: cur.id });
  });

  app.post('/api/erp/warning-letters/:id/send-wa', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller || !isManagerOrOwner(caller.role)) {
      res.status(caller ? 403 : 401).json({ error: 'Hanya Owner atau Manager yang dapat mengirim SP via WhatsApp.' });
      return;
    }
    const state = await readErp();
    const idx = state.warningLetters.findIndex((w) => w.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Surat Peringatan tidak ditemukan.' });
      return;
    }
    const letter = state.warningLetters[idx];
    const overridePhone = normalizePhoneForWa(String(req.body?.phone || ''));
    const targetPhone = overridePhone || letter.staffPhone || normalizePhoneForWa(state.automationConfig.whatsappTargetPhone);
    if (!targetPhone) {
      res.status(400).json({ error: 'Nomor WhatsApp tujuan belum diisi (isi di SP atau Profil Karyawan).' });
      return;
    }
    if (!state.automationConfig.whatsappApiUrl) {
      res.status(400).json({ error: 'Gateway WhatsApp API belum dikonfigurasi di Pengaturan > Notifikasi & Automation. Gunakan tombol Salin Pesan WA atau Buka WhatsApp.' });
      return;
    }
    const message = `*${letter.subject}*\nNo: ${letter.letterNumber}\nKepada: ${letter.staffName} (${letter.staffRole.toUpperCase()})\nBerlaku: ${letter.issuedDate} s/d ${letter.validUntil}\n\n${letter.body}${letter.consequenceNote ? `\n\nCatatan: ${letter.consequenceNote}` : ''}`;
    const result = await sendWhatsappWebhook(
      state.automationConfig.whatsappApiUrl,
      state.automationConfig.whatsappApiKey,
      targetPhone,
      message
    );
    const now = Date.now();
    state.automationLogs = [
      {
        id: makeId('log'),
        channel: 'whatsapp' as const,
        eventKey: `sp_${letter.level.toLowerCase()}`,
        message: `Kirim ${letter.level} (${letter.letterNumber}) ke ${targetPhone}`,
        status: result.ok ? ('sent' as const) : ('failed' as const),
        detail: result.detail,
        createdAt: now,
      },
      ...state.automationLogs,
    ].slice(0, 300);

    if (result.ok) {
      state.warningLetters[idx] = {
        ...letter,
        staffPhone: targetPhone,
        status: 'sent',
        sentVia: 'wa_api',
        waSentAt: now,
        waLastDetail: result.detail,
        updatedAt: now,
      };
      pushAudit(state, caller, 'SP_SENT_WA', 'warning_letter', letter.id, `Kirim ${letter.level} (${letter.letterNumber}) via WA API ke ${targetPhone}`);
      await writeErp(state);
      res.json({ ok: true, detail: result.detail, letter: state.warningLetters[idx] });
      return;
    }

    state.warningLetters[idx] = {
      ...letter,
      waLastDetail: result.detail,
      updatedAt: now,
    };
    await writeErp(state);
    res.status(502).json({ ok: false, error: result.detail, letter: state.warningLetters[idx] });
  });

  app.post('/api/erp/warning-letters/:id/mark-sent', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller || !isManagerOrOwner(caller.role)) {
      res.status(caller ? 403 : 401).json({ error: 'Hanya Owner atau Manager yang dapat memperbarui status SP.' });
      return;
    }
    const state = await readErp();
    const idx = state.warningLetters.findIndex((w) => w.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Surat Peringatan tidak ditemukan.' });
      return;
    }
    const now = Date.now();
    state.warningLetters[idx] = {
      ...state.warningLetters[idx],
      status: 'sent',
      sentVia: 'manual_wa',
      waSentAt: now,
      waLastDetail: 'Ditandai terkirim manual via WhatsApp Web / salin pesan.',
      updatedAt: now,
    };
    pushAudit(state, caller, 'SP_MARKED_SENT', 'warning_letter', req.params.id, `Tandai terkirim manual ${state.warningLetters[idx].letterNumber}`);
    await writeErp(state);
    res.json({ letter: state.warningLetters[idx] });
  });

  app.post('/api/erp/sp-templates', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller || !isManagerOrOwner(caller.role)) {
      res.status(caller ? 403 : 401).json({ error: 'Hanya Owner atau Manager yang dapat mengelola template SP.' });
      return;
    }
    const body = req.body || {};
    const title = String(body.title || '').trim().slice(0, 120);
    const tplBody = String(body.body || '').trim().slice(0, 4000);
    if (!title || !tplBody) {
      res.status(400).json({ error: 'Judul dan isi template SP wajib diisi.' });
      return;
    }
    const level: ErpSpTemplate['level'] = ['SP1', 'SP2', 'SP3'].includes(String(body.level))
      ? (String(body.level) as ErpSpTemplate['level'])
      : 'SP1';
    const tpl: ErpSpTemplate = {
      id: makeId('sptpl'),
      level,
      title,
      subject: String(body.subject || `Surat Peringatan (${level})`).trim().slice(0, 180),
      body: tplBody,
      validDays: Math.max(1, Math.min(365, Math.round(Number(body.validDays || 60)))),
      updatedAt: Date.now(),
    };
    const state = await readErp();
    state.spTemplates = [tpl, ...state.spTemplates].slice(0, 50);
    pushAudit(state, caller, 'SP_TEMPLATE_CREATED', 'sp_template', tpl.id, `Tambah template SP: ${tpl.title}`);
    await writeErp(state);
    res.status(201).json({ template: tpl });
  });

  app.put('/api/erp/sp-templates/:id', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller || !isManagerOrOwner(caller.role)) {
      res.status(caller ? 403 : 401).json({ error: 'Hanya Owner atau Manager yang dapat mengubah template SP.' });
      return;
    }
    const state = await readErp();
    const idx = state.spTemplates.findIndex((t) => t.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Template SP tidak ditemukan.' });
      return;
    }
    const cur = state.spTemplates[idx];
    const body = req.body || {};
    const level: ErpSpTemplate['level'] = ['SP1', 'SP2', 'SP3'].includes(String(body.level))
      ? (String(body.level) as ErpSpTemplate['level'])
      : cur.level;
    const updated: ErpSpTemplate = {
      ...cur,
      level,
      title: body.title !== undefined ? String(body.title).trim().slice(0, 120) || cur.title : cur.title,
      subject: body.subject !== undefined ? String(body.subject).trim().slice(0, 180) : cur.subject,
      body: body.body !== undefined ? String(body.body).trim().slice(0, 4000) || cur.body : cur.body,
      validDays: body.validDays !== undefined ? Math.max(1, Math.min(365, Math.round(Number(body.validDays || 60)))) : cur.validDays,
      updatedAt: Date.now(),
    };
    state.spTemplates[idx] = updated;
    pushAudit(state, caller, 'SP_TEMPLATE_UPDATED', 'sp_template', updated.id, `Update template SP: ${updated.title}`);
    await writeErp(state);
    res.json({ template: updated });
  });

  app.delete('/api/erp/sp-templates/:id', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller || !isManagerOrOwner(caller.role)) {
      res.status(caller ? 403 : 401).json({ error: 'Hanya Owner atau Manager yang dapat menghapus template SP.' });
      return;
    }
    const state = await readErp();
    const cur = state.spTemplates.find((t) => t.id === req.params.id);
    if (!cur) {
      res.status(404).json({ error: 'Template SP tidak ditemukan.' });
      return;
    }
    state.spTemplates = state.spTemplates.filter((t) => t.id !== req.params.id);
    pushAudit(state, caller, 'SP_TEMPLATE_DELETED', 'sp_template', cur.id, `Hapus template SP: ${cur.title}`);
    await writeErp(state);
    res.json({ ok: true, id: cur.id });
  });
}
