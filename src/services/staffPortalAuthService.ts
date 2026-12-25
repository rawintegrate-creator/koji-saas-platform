import type { StaffRole } from '../data/kojiOpsData';

export type PortalApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface PortalStaffAccount {
  id: string;
  name: string;
  phone: string;
  email: string;
  authMethod: 'email' | 'gmail';
  requestedRole: StaffRole;
  role: StaffRole;
  area: string;
  status: PortalApprovalStatus;
  active: boolean;
  firebaseUid?: string;
  rejectionReason?: string;
  approvedBy?: string;
  approvedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface PortalAuthSession {
  token: string;
  staff: PortalStaffAccount;
}

export interface StaffLoginResponse {
  token?: string;
  staff?: PortalStaffAccount;
  error?: string;
  code?: 'PENDING_APPROVAL' | 'REJECTED' | 'INACTIVE' | 'OWNER_UNCLAIMED';
  staffName?: string;
  requestedRole?: StaffRole;
}

function buildAuthHeaders(bearerToken?: string | null, includeJson = false): Record<string, string> {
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

export async function fetchPortalAuthStatus(): Promise<{ hasUnclaimedOwner: boolean }> {
  const resp = await fetch('/api/staff-auth/status', {
    credentials: 'include',
  });
  if (!resp.ok) return { hasUnclaimedOwner: false };
  return (await resp.json()) as { hasUnclaimedOwner: boolean };
}

export async function restoreStaffPortalSession(): Promise<PortalStaffAccount | null> {
  try {
    const resp = await fetch('/api/staff-auth/me', {
      credentials: 'include',
      headers: buildAuthHeaders(),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as { staff?: PortalStaffAccount };
    return data.staff || null;
  } catch {
    return null;
  }
}

export async function logoutStaffPortal(): Promise<void> {
  await fetch('/api/staff-auth/logout', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(),
  }).catch(() => undefined);
}

export async function loginWithStaffEmail(
  email: string,
  password: string
): Promise<{ ok: true; session: PortalAuthSession } | { ok: false; data: StaffLoginResponse }> {
  const resp = await fetch('/api/staff-auth/login', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(null, true),
    body: JSON.stringify({ email, password }),
  });
  const data = (await resp.json().catch(() => ({}))) as StaffLoginResponse;
  if (resp.ok && data.token && data.staff) {
    return { ok: true, session: { token: data.token, staff: data.staff } };
  }
  return { ok: false, data };
}

export async function claimOwnerPortalPassword(payload: {
  email: string;
  password: string;
  name?: string;
}): Promise<{ ok: true; session: PortalAuthSession } | { ok: false; error: string }> {
  const resp = await fetch('/api/staff-auth/claim-owner', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(null, true),
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    token?: string;
    staff?: PortalStaffAccount;
    error?: string;
  };
  if (resp.ok && data.token && data.staff) {
    return { ok: true, session: { token: data.token, staff: data.staff } };
  }
  return { ok: false, error: data.error || 'Gagal mengaktivasi password Owner.' };
}

export async function registerStaffRequest(payload: {
  name: string;
  phone: string;
  email: string;
  password: string;
  requestedRole: Exclude<StaffRole, 'owner'>;
  requestedArea: string;
  authMethod: 'email' | 'gmail';
  firebaseUid?: string;
}): Promise<{ ok: true; staff: PortalStaffAccount; message: string } | { ok: false; error: string }> {
  const resp = await fetch('/api/staff-auth/register', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(null, true),
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    staff?: PortalStaffAccount;
    message?: string;
    error?: string;
  };
  if (resp.ok && data.staff) {
    return {
      ok: true,
      staff: data.staff,
      message: data.message || 'Permintaan akses tim berhasil dikirim.',
    };
  }
  return { ok: false, error: data.error || 'Gagal mengirim pengajuan tim.' };
}

export async function listStaffAccounts(bearerToken?: string | null): Promise<PortalStaffAccount[]> {
  const resp = await fetch('/api/staff-auth/requests', {
    credentials: 'include',
    headers: buildAuthHeaders(bearerToken),
  });
  if (!resp.ok) {
    const data = (await resp.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Gagal memuat daftar pengajuan tim.');
  }
  const data = (await resp.json()) as { staff?: PortalStaffAccount[] };
  return Array.isArray(data.staff) ? data.staff : [];
}

export async function approveStaffRequest(
  bearerToken: string | null | undefined,
  payload: { id: string; role: StaffRole; area: string }
): Promise<PortalStaffAccount> {
  const resp = await fetch('/api/staff-auth/approve', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(bearerToken, true),
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    staff?: PortalStaffAccount;
    error?: string;
  };
  if (!resp.ok || !data.staff) {
    throw new Error(data.error || 'Gagal menyetujui pengajuan tim.');
  }
  return data.staff;
}

export async function rejectStaffRequest(
  bearerToken: string | null | undefined,
  payload: { id: string; reason?: string }
): Promise<PortalStaffAccount> {
  const resp = await fetch('/api/staff-auth/reject', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(bearerToken, true),
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    staff?: PortalStaffAccount;
    error?: string;
  };
  if (!resp.ok || !data.staff) {
    throw new Error(data.error || 'Gagal menolak pengajuan tim.');
  }
  return data.staff;
}

export async function togglePortalStaffActive(
  bearerToken: string | null | undefined,
  id: string
): Promise<PortalStaffAccount> {
  const resp = await fetch('/api/staff-auth/toggle-active', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(bearerToken, true),
    body: JSON.stringify({ id }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    staff?: PortalStaffAccount;
    error?: string;
  };
  if (!resp.ok || !data.staff) {
    throw new Error(data.error || 'Gagal mengubah status aktif tim.');
  }
  return data.staff;
}

export async function deletePortalStaffAccount(
  bearerToken: string | null | undefined,
  id: string
): Promise<void> {
  const resp = await fetch(`/api/staff-auth/accounts/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: buildAuthHeaders(bearerToken),
  });
  if (!resp.ok) {
    const data = (await resp.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Gagal menghapus akun tim.');
  }
}

export async function changeStaffPortalPassword(
  bearerToken: string | null | undefined,
  payload: { currentPassword: string; newPassword: string }
): Promise<string> {
  const resp = await fetch('/api/staff-auth/change-password', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(bearerToken, true),
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    message?: string;
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(data.error || 'Gagal memperbarui password.');
  }
  return data.message || 'Password berhasil diperbarui.';
}

export async function listStaffDirectory(
  bearerToken?: string | null
): Promise<{ id: string; name: string; role: StaffRole; area: string }[]> {
  const resp = await fetch('/api/staff-auth/directory', {
    credentials: 'include',
    headers: buildAuthHeaders(bearerToken),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    staff?: { id: string; name: string; role: StaffRole; area: string }[];
  };
  if (!resp.ok || !Array.isArray(data.staff)) return [];
  return data.staff;
}

export async function updatePortalStaffRole(
  bearerToken: string | null | undefined,
  payload: { id: string; role: StaffRole; area?: string }
): Promise<PortalStaffAccount> {
  const resp = await fetch('/api/staff-auth/update-role', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(bearerToken, true),
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    staff?: PortalStaffAccount;
    error?: string;
  };
  if (!resp.ok || !data.staff) {
    throw new Error(data.error || 'Gagal mengubah role akun.');
  }
  return data.staff;
}

export async function adminResetStaffPassword(
  bearerToken: string | null | undefined,
  payload: { id: string; newPassword: string }
): Promise<string> {
  const resp = await fetch('/api/staff-auth/admin-reset-password', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(bearerToken, true),
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    message?: string;
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(data.error || 'Gagal mereset password akun.');
  }
  return data.message || 'Password akun berhasil direset.';
}
