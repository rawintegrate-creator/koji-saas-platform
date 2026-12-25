import type {
  ErpAuditLog,
  ErpAutomationLog,
  ErpCashbookEntry,
  ErpCentralWarehouseItem,
  ErpDailyStockCheck,
  ErpEmployeeProfile,
  ErpManagementAudit,
  ErpPayrollSlip,
  ErpPurchaseOrder,
  ErpShiftSchedule,
  ErpSpTemplate,
  ErpStockTransfer,
  ErpSupplier,
  ErpWarningLetter,
} from '../../server/erpStore';

export type {
  ErpAuditLog,
  ErpAutomationLog,
  ErpCashbookEntry,
  ErpCentralWarehouseItem,
  ErpDailyStockCheck,
  ErpEmployeeProfile,
  ErpManagementAudit,
  ErpPayrollSlip,
  ErpPurchaseOrder,
  ErpShiftSchedule,
  ErpSpTemplate,
  ErpStockTransfer,
  ErpSupplier,
  ErpWarningLetter,
};

export interface ClientAutomationConfig {
  enabled: boolean;
  telegramEnabled: boolean;
  hasTelegramToken: boolean;
  telegramTokenMasked: string;
  telegramChatId: string;
  whatsappEnabled: boolean;
  whatsappApiUrl: string;
  hasWhatsappApiKey: boolean;
  whatsappApiKeyMasked: string;
  whatsappTargetPhone: string;
  openingDeadlineTime: string;
  closingDeadlineTime: string;
  templates: {
    missingClockIn: string;
    missingClockOut: string;
    missingPhoto: string;
    lowStock: string;
    stockVariance: string;
    pendingExpense: string;
    shiftReminder: string;
  };
  alertRules?: {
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

export interface ClientErpState {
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
  cashBalance: number;
  automationConfig: ClientAutomationConfig | null;
  automationLogs: ErpAutomationLog[];
  auditLogs: ErpAuditLog[];
  updatedAt: number;
}

function headers(bearer?: string | null): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
  };
}

async function reqJson<T>(url: string, init: RequestInit): Promise<T> {
  const resp = await fetch(url, { credentials: 'include', ...init });
  const data = (await resp.json().catch(() => ({}))) as T & { error?: string };
  if (!resp.ok) {
    throw new Error(data.error || `Gagal menghubungi server (HTTP ${resp.status}).`);
  }
  return data;
}

export const erpApi = {
  getState: (bearer?: string | null) =>
    reqJson<{ state: ClientErpState }>('/api/erp/state', { headers: headers(bearer) }),

  saveEmployee: (staffId: string, body: Record<string, unknown>, bearer?: string | null) =>
    reqJson<{ profile: ErpEmployeeProfile }>(`/api/erp/employees/${encodeURIComponent(staffId)}`, {
      method: 'PUT',
      headers: headers(bearer),
      body: JSON.stringify(body),
    }),

  createShift: (body: Record<string, unknown>, bearer?: string | null) =>
    reqJson<{ shift: ErpShiftSchedule }>('/api/erp/shifts', {
      method: 'POST',
      headers: headers(bearer),
      body: JSON.stringify(body),
    }),

  updateShift: (id: string, body: Record<string, unknown>, bearer?: string | null) =>
    reqJson<{ shift: ErpShiftSchedule }>(`/api/erp/shifts/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: headers(bearer),
      body: JSON.stringify(body),
    }),

  deleteShift: (id: string, bearer?: string | null) =>
    reqJson<{ ok: boolean; id: string }>(`/api/erp/shifts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: headers(bearer),
    }),

  requestShiftSwap: (id: string, targetStaffName: string, reason: string, bearer?: string | null) =>
    reqJson<{ shift: ErpShiftSchedule }>(`/api/erp/shifts/${encodeURIComponent(id)}/request-swap`, {
      method: 'POST',
      headers: headers(bearer),
      body: JSON.stringify({ targetStaffName, reason }),
    }),

  reviewShiftSwap: (id: string, decision: 'approve' | 'reject', bearer?: string | null) =>
    reqJson<{ shift: ErpShiftSchedule }>(`/api/erp/shifts/${encodeURIComponent(id)}/review-swap`, {
      method: 'PATCH',
      headers: headers(bearer),
      body: JSON.stringify({ decision }),
    }),

  generatePayroll: (body: Record<string, unknown>, bearer?: string | null) =>
    reqJson<{ slip: ErpPayrollSlip }>('/api/erp/payroll/generate', {
      method: 'POST',
      headers: headers(bearer),
      body: JSON.stringify(body),
    }),

  approvePayroll: (id: string, bearer?: string | null) =>
    reqJson<{ slip: ErpPayrollSlip }>(`/api/erp/payroll/${encodeURIComponent(id)}/approve`, {
      method: 'PATCH',
      headers: headers(bearer),
    }),

  deletePayrollDraft: (id: string, bearer?: string | null) =>
    reqJson<{ ok: boolean; id: string }>(`/api/erp/payroll/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: headers(bearer),
    }),

  payPayroll: (id: string, bearer?: string | null) =>
    reqJson<{ slip: ErpPayrollSlip; cashbookEntry: ErpCashbookEntry }>(
      `/api/erp/payroll/${encodeURIComponent(id)}/pay`,
      { method: 'POST', headers: headers(bearer) }
    ),

  submitStockCheck: (body: Record<string, unknown>, bearer?: string | null) =>
    reqJson<{ stockCheck: ErpDailyStockCheck }>('/api/erp/stock-checks', {
      method: 'POST',
      headers: headers(bearer),
      body: JSON.stringify(body),
    }),

  createBlindAudit: (body: Record<string, unknown>, bearer?: string | null) =>
    reqJson<{ audit: ErpManagementAudit }>('/api/erp/stock-audits', {
      method: 'POST',
      headers: headers(bearer),
      body: JSON.stringify(body),
    }),

  reviewAudit: (id: string, decision: 'approve' | 'reject', note: string, bearer?: string | null) =>
    reqJson<{ audit: ErpManagementAudit }>(`/api/erp/stock-audits/${encodeURIComponent(id)}/review`, {
      method: 'POST',
      headers: headers(bearer),
      body: JSON.stringify({ decision, note }),
    }),

  saveWarehouseItem: (body: Record<string, unknown>, bearer?: string | null) =>
    reqJson<{ item: ErpCentralWarehouseItem }>('/api/erp/central-warehouse', {
      method: 'POST',
      headers: headers(bearer),
      body: JSON.stringify(body),
    }),

  createTransfer: (body: Record<string, unknown>, bearer?: string | null) =>
    reqJson<{ transfer: ErpStockTransfer }>('/api/erp/transfers', {
      method: 'POST',
      headers: headers(bearer),
      body: JSON.stringify(body),
    }),

  advanceTransfer: (id: string, status: string, bearer?: string | null) =>
    reqJson<{ transfer: ErpStockTransfer }>(`/api/erp/transfers/${encodeURIComponent(id)}/advance`, {
      method: 'PATCH',
      headers: headers(bearer),
      body: JSON.stringify({ status }),
    }),

  saveSupplier: (body: Record<string, unknown>, bearer?: string | null) =>
    reqJson<{ supplier: ErpSupplier }>('/api/erp/suppliers', {
      method: 'POST',
      headers: headers(bearer),
      body: JSON.stringify(body),
    }),

  createPO: (body: Record<string, unknown>, bearer?: string | null) =>
    reqJson<{ po: ErpPurchaseOrder }>('/api/erp/purchase-orders', {
      method: 'POST',
      headers: headers(bearer),
      body: JSON.stringify(body),
    }),

  advancePO: (id: string, body: Record<string, unknown>, bearer?: string | null) =>
    reqJson<{ po: ErpPurchaseOrder }>(`/api/erp/purchase-orders/${encodeURIComponent(id)}/advance`, {
      method: 'PATCH',
      headers: headers(bearer),
      body: JSON.stringify(body),
    }),

  createCashbook: (body: Record<string, unknown>, bearer?: string | null) =>
    reqJson<{ entry: ErpCashbookEntry; cashBalance: number }>('/api/erp/cashbook', {
      method: 'POST',
      headers: headers(bearer),
      body: JSON.stringify(body),
    }),

  approveCashbook: (id: string, bearer?: string | null) =>
    reqJson<{ entry: ErpCashbookEntry; cashBalance: number }>(
      `/api/erp/cashbook/${encodeURIComponent(id)}/approve`,
      { method: 'PATCH', headers: headers(bearer) }
    ),

  reverseCashbook: (id: string, reason: string, bearer?: string | null) =>
    reqJson<{ reversal: ErpCashbookEntry; cashBalance: number }>(
      `/api/erp/cashbook/${encodeURIComponent(id)}/reverse`,
      { method: 'POST', headers: headers(bearer), body: JSON.stringify({ reason }) }
    ),

  saveAutomationConfig: (body: Record<string, unknown>, bearer?: string | null) =>
    reqJson<{ config: ClientAutomationConfig }>('/api/erp/automation/config', {
      method: 'PUT',
      headers: headers(bearer),
      body: JSON.stringify(body),
    }),

  testAutomation: (channel: 'telegram' | 'whatsapp', bearer?: string | null) =>
    reqJson<{ ok: boolean; detail: string; config: ClientAutomationConfig }>(
      '/api/erp/automation/test',
      { method: 'POST', headers: headers(bearer), body: JSON.stringify({ channel }) }
    ),

  scanAutomation: (bearer?: string | null) =>
    reqJson<{ alerts: string[]; dispatched: ErpAutomationLog[] }>('/api/erp/automation/scan', {
      method: 'POST',
      headers: headers(bearer),
    }),

  getReportsSummary: (bearer?: string | null) =>
    reqJson<{
      totalSales: number;
      paidOrderCount: number;
      totalCogs: number;
      grossMargin: number;
      totalPurchases: number;
      totalWasteEvents: number;
      totalPayrollPaid: number;
      cashIn: number;
      cashOut: number;
      cashBalance: number;
      pendingAuditCount: number;
      pendingPoCount: number;
      pendingSwapCount: number;
    }>('/api/erp/reports/summary', { headers: headers(bearer) }),

  seedDemoData: (bearer?: string | null) =>
    reqJson<{ ok: boolean; message: string; counts: Record<string, number> }>('/api/erp/demo/seed', {
      method: 'POST',
      headers: headers(bearer),
    }),

  clearDemoData: (bearer?: string | null) =>
    reqJson<{ ok: boolean; message: string }>('/api/erp/demo/clear', {
      method: 'POST',
      headers: headers(bearer),
    }),

  createWarningLetter: (body: Record<string, unknown>, bearer?: string | null) =>
    reqJson<{ letter: ErpWarningLetter }>('/api/erp/warning-letters', {
      method: 'POST',
      headers: headers(bearer),
      body: JSON.stringify(body),
    }),

  updateWarningLetter: (id: string, body: Record<string, unknown>, bearer?: string | null) =>
    reqJson<{ letter: ErpWarningLetter }>(`/api/erp/warning-letters/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: headers(bearer),
      body: JSON.stringify(body),
    }),

  deleteWarningLetter: (id: string, bearer?: string | null) =>
    reqJson<{ ok: boolean; id: string }>(`/api/erp/warning-letters/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: headers(bearer),
    }),

  sendWarningLetterWa: (id: string, phone?: string, bearer?: string | null) =>
    reqJson<{ ok: boolean; detail?: string; error?: string; letter: ErpWarningLetter }>(
      `/api/erp/warning-letters/${encodeURIComponent(id)}/send-wa`,
      { method: 'POST', headers: headers(bearer), body: JSON.stringify({ phone: phone || '' }) }
    ),

  markWarningLetterSent: (id: string, bearer?: string | null) =>
    reqJson<{ letter: ErpWarningLetter }>(
      `/api/erp/warning-letters/${encodeURIComponent(id)}/mark-sent`,
      { method: 'POST', headers: headers(bearer) }
    ),

  createSpTemplate: (body: Record<string, unknown>, bearer?: string | null) =>
    reqJson<{ template: ErpSpTemplate }>('/api/erp/sp-templates', {
      method: 'POST',
      headers: headers(bearer),
      body: JSON.stringify(body),
    }),

  updateSpTemplate: (id: string, body: Record<string, unknown>, bearer?: string | null) =>
    reqJson<{ template: ErpSpTemplate }>(`/api/erp/sp-templates/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: headers(bearer),
      body: JSON.stringify(body),
    }),

  deleteSpTemplate: (id: string, bearer?: string | null) =>
    reqJson<{ ok: boolean; id: string }>(`/api/erp/sp-templates/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: headers(bearer),
    }),
};

export function exportCsvSafely(filename: string, headersRow: string[], rows: Array<Array<string | number>>) {
  const esc = (v: string | number) => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const csv = [headersRow.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
