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
  refundedCount?: number;
  refundedTotal?: number;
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
  | 'jobdeskTemplates'
  | 'jobdeskSubmissions'
  | 'outletIssues'
  | 'storeConfig';

export interface BackofficeServerState {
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

export interface ServerBackupPayload {
  version: number;
  app: string;
  exportedAt: string;
  exportedBy: string;
  checksumSha256: string;
  data: Record<string, unknown>;
}

export async function exportServerBackup(
  bearerToken?: string | null
): Promise<ServerBackupPayload> {
  const resp = await fetch('/api/backoffice/backup/export', {
    credentials: 'include',
    headers: buildHeaders(bearerToken),
  });
  const data = (await resp.json().catch(() => ({}))) as Partial<ServerBackupPayload> & {
    error?: string;
  };
  if (!resp.ok || !data.data) {
    throw new Error(data.error || 'Gagal mengekspor backup data server.');
  }
  return data as ServerBackupPayload;
}

export async function restoreServerBackup(
  payload: ServerBackupPayload,
  bearerToken?: string | null
): Promise<{
  ok: boolean;
  restoredCollections: string[];
  preRestoreSnapshot: string;
  restoredAt: string;
}> {
  const resp = await fetch('/api/backoffice/backup/restore', {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(bearerToken, true),
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    restoredCollections?: string[];
    preRestoreSnapshot?: string;
    restoredAt?: string;
    error?: string;
  };
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || 'Gagal memulihkan backup data server.');
  }
  return {
    ok: true,
    restoredCollections: Array.isArray(data.restoredCollections) ? data.restoredCollections : [],
    preRestoreSnapshot: data.preRestoreSnapshot || '',
    restoredAt: data.restoredAt || new Date().toISOString(),
  };
}

export async function uploadAttendancePhoto(
  imageDataUrl: string,
  kind: 'selfie' | 'cleaning' | 'checklist' | 'issue' | 'weighing' | 'cashbook',
  bearerToken?: string | null
): Promise<string> {
  const resp = await fetch('/api/backoffice/attendance-photo', {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(bearerToken, true),
    body: JSON.stringify({ imageDataUrl, kind }),
  });
  const data = (await resp.json().catch(() => ({}))) as { imageUrl?: string; error?: string };
  if (!resp.ok || !data.imageUrl) {
    throw new Error(data.error || 'Gagal mengunggah foto bukti ke server.');
  }
  return data.imageUrl;
}

export async function submitServerAttendance(
  payload: {
    type: 'clock_in' | 'clock_out';
    photoUrl: string;
    lat: number;
    lng: number;
    distanceMeters: number;
    withinRadius: boolean;
    dateKey: string;
    notes?: string;
    handoverNote?: string;
    cleaningPhotos?: Array<{
      areaId: string;
      areaLabel: string;
      photoUrl: string;
      note?: string;
      capturedAt?: number;
    }>;
  },
  bearerToken?: string | null
): Promise<Record<string, unknown>> {
  const resp = await fetch('/api/backoffice/attendance', {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(bearerToken, true),
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as { record?: Record<string, unknown>; error?: string };
  if (!resp.ok || !data.record) {
    throw new Error(data.error || 'Gagal menyimpan absensi ke server.');
  }
  return data.record;
}

export async function verifyServerAttendance(
  id: string,
  status: 'verified' | 'redo',
  note: string,
  bearerToken?: string | null
): Promise<Record<string, unknown>> {
  const resp = await fetch(`/api/backoffice/attendance/${encodeURIComponent(id)}/verify`, {
    method: 'PATCH',
    credentials: 'include',
    headers: buildHeaders(bearerToken, true),
    body: JSON.stringify({ status, note }),
  });
  const data = (await resp.json().catch(() => ({}))) as { record?: Record<string, unknown>; error?: string };
  if (!resp.ok || !data.record) {
    throw new Error(data.error || 'Gagal memverifikasi bukti absensi.');
  }
  return data.record;
}

export async function submitServerChecklist(
  payload: {
    dateKey: string;
    shiftType: 'opening' | 'mid' | 'closing';
    targetRole: string;
    notes?: string;
    items: Array<{
      templateId: string;
      title: string;
      areaId: string;
      checked: boolean;
      note?: string;
      photoUrl?: string;
    }>;
  },
  bearerToken?: string | null
): Promise<Record<string, unknown>> {
  const resp = await fetch('/api/backoffice/checklists/submit', {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(bearerToken, true),
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as { submission?: Record<string, unknown>; error?: string };
  if (!resp.ok || !data.submission) {
    throw new Error(data.error || 'Gagal mengirim checklist jobdesk.');
  }
  return data.submission;
}

export async function verifyServerChecklist(
  id: string,
  status: 'verified' | 'redo',
  note: string,
  bearerToken?: string | null
): Promise<Record<string, unknown>> {
  const resp = await fetch(`/api/backoffice/checklists/${encodeURIComponent(id)}/verify`, {
    method: 'PATCH',
    credentials: 'include',
    headers: buildHeaders(bearerToken, true),
    body: JSON.stringify({ status, note }),
  });
  const data = (await resp.json().catch(() => ({}))) as { submission?: Record<string, unknown>; error?: string };
  if (!resp.ok || !data.submission) {
    throw new Error(data.error || 'Gagal memverifikasi checklist jobdesk.');
  }
  return data.submission;
}

export async function createServerIssue(
  payload: {
    title: string;
    areaId: string;
    severity: 'low' | 'medium' | 'high';
    description?: string;
    photoUrl?: string;
  },
  bearerToken?: string | null
): Promise<Record<string, unknown>> {
  const resp = await fetch('/api/backoffice/issues', {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(bearerToken, true),
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as { issue?: Record<string, unknown>; error?: string };
  if (!resp.ok || !data.issue) {
    throw new Error(data.error || 'Gagal mengirim laporan kendala.');
  }
  return data.issue;
}

export async function updateServerIssue(
  id: string,
  payload: { status: 'open' | 'in_progress' | 'resolved'; resolutionNote?: string },
  bearerToken?: string | null
): Promise<Record<string, unknown>> {
  const resp = await fetch(`/api/backoffice/issues/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: buildHeaders(bearerToken, true),
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as { issue?: Record<string, unknown>; error?: string };
  if (!resp.ok || !data.issue) {
    throw new Error(data.error || 'Gagal memperbarui status kendala.');
  }
  return data.issue;
}
