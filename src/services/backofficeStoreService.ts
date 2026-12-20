export interface ShiftCashMovement {
  id: string;
  type: 'in' | 'out';
  amount: number;
  reason: string;
  createdBy: string;
  createdAt: number;
}

export interface ShiftSummary {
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

export interface ShiftRecord {
  id: string;
  status: 'open' | 'closed';
  openedAt: number;
  openedBy: string;
  openingCash: number;
  cashMovements: ShiftCashMovement[];
  closedAt?: number;
  closedBy?: string;
  actualCash?: number;
  expectedCash?: number;
  discrepancy?: number;
  closingNote?: string;
  summary?: ShiftSummary;
}

export type BackofficeCollectionName =
  | 'warehouseItems'
  | 'recipes'
  | 'inventoryLogs'
  | 'attendanceRecords'
  | 'qrTables'
  | 'qrEntries'
  | 'serviceRequests'
  | 'storeConfig';

export interface BackofficeServerState {
  warehouseItems: Array<Record<string, unknown>>;
  recipes: Array<Record<string, unknown>>;
  inventoryLogs: Array<Record<string, unknown>>;
  attendanceRecords: Array<Record<string, unknown>>;
  qrTables: Array<Record<string, unknown>>;
  qrEntries: Array<Record<string, unknown>>;
  serviceRequests: Array<Record<string, unknown>>;
  storeConfig: Record<string, unknown> | null;
  shifts: ShiftRecord[];
  updatedAt: number;
}

export interface ShiftApiPayload {
  activeShift: ShiftRecord | null;
  activeShiftStats: ShiftSummary | null;
  recentShifts: ShiftRecord[];
}

function buildHeaders(bearerToken?: string | null, includeJson = false): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }
  if (bearerToken) {
    headers.Authorization = `Bearer ${bearerToken}`;
  }
  return headers;
}

export async function fetchBackofficeState(bearerToken?: string | null): Promise<{
  state: BackofficeServerState;
  activeShift: ShiftRecord | null;
  activeShiftStats: ShiftSummary | null;
}> {
  const resp = await fetch('/api/backoffice/state', {
    credentials: 'include',
    headers: buildHeaders(bearerToken),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    state?: BackofficeServerState;
    activeShift?: ShiftRecord | null;
    activeShiftStats?: ShiftSummary | null;
    error?: string;
  };
  if (!resp.ok || !data.state) {
    throw new Error(data.error || 'Gagal memuat data Back Office dari server.');
  }
  return {
    state: data.state,
    activeShift: data.activeShift || null,
    activeShiftStats: data.activeShiftStats || null,
  };
}

export async function saveBackofficeCollection(
  collection: BackofficeCollectionName,
  payload: unknown,
  bearerToken?: string | null
): Promise<void> {
  const resp = await fetch(`/api/backoffice/collection/${encodeURIComponent(collection)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: buildHeaders(bearerToken, true),
    body: JSON.stringify({ data: payload }),
  });
  if (!resp.ok) {
    const data = (await resp.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || `Gagal menyimpan ${collection} ke server.`);
  }
}

export async function fetchShiftStatus(bearerToken?: string | null): Promise<ShiftApiPayload> {
  const resp = await fetch('/api/backoffice/shifts', {
    credentials: 'include',
    headers: buildHeaders(bearerToken),
  });
  const data = (await resp.json().catch(() => ({}))) as Partial<ShiftApiPayload> & {
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(data.error || 'Gagal memuat status shift kasir.');
  }
  return {
    activeShift: data.activeShift || null,
    activeShiftStats: data.activeShiftStats || null,
    recentShifts: Array.isArray(data.recentShifts) ? data.recentShifts : [],
  };
}

export async function openCashierShift(
  openingCash: number,
  bearerToken?: string | null
): Promise<{ activeShift: ShiftRecord; activeShiftStats: ShiftSummary }> {
  const resp = await fetch('/api/backoffice/shifts/open', {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(bearerToken, true),
    body: JSON.stringify({ openingCash }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    activeShift?: ShiftRecord;
    activeShiftStats?: ShiftSummary;
    error?: string;
  };
  if (!resp.ok || !data.activeShift || !data.activeShiftStats) {
    throw new Error(data.error || 'Gagal membuka shift kasir.');
  }
  return { activeShift: data.activeShift, activeShiftStats: data.activeShiftStats };
}

export async function recordShiftCashMovement(
  shiftId: string,
  payload: { type: 'in' | 'out'; amount: number; reason: string },
  bearerToken?: string | null
): Promise<{ activeShift: ShiftRecord; activeShiftStats: ShiftSummary }> {
  const resp = await fetch(`/api/backoffice/shifts/${encodeURIComponent(shiftId)}/cash-movement`, {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(bearerToken, true),
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    activeShift?: ShiftRecord;
    activeShiftStats?: ShiftSummary;
    error?: string;
  };
  if (!resp.ok || !data.activeShift || !data.activeShiftStats) {
    throw new Error(data.error || 'Gagal mencatat kas masuk/keluar.');
  }
  return { activeShift: data.activeShift, activeShiftStats: data.activeShiftStats };
}

export async function closeCashierShift(
  shiftId: string,
  payload: { actualCash: number; closingNote?: string },
  bearerToken?: string | null
): Promise<ShiftRecord> {
  const resp = await fetch(`/api/backoffice/shifts/${encodeURIComponent(shiftId)}/close`, {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(bearerToken, true),
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    closedShift?: ShiftRecord;
    error?: string;
  };
  if (!resp.ok || !data.closedShift) {
    throw new Error(data.error || 'Gagal menutup shift kasir.');
  }
  return data.closedShift;
}
