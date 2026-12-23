import type { MembershipTier } from '../types/koji';

export type ServerMemberAuthMethod = 'google' | 'gmail' | 'whatsapp' | 'staff';

export interface ServerMemberProfile {
  id: string;
  memberCode: string;
  name: string;
  phone: string;
  email: string;
  authMethod: ServerMemberAuthMethod;
  googleVerified: boolean;
  hasPendingGoogleLink?: boolean;
  pendingGoogleLinkEmail?: string;
  points: number;
  lifetimePoints: number;
  tier: MembershipTier;
  totalOrders: number;
  totalSpent: number;
  welcomeBonusClaimed: boolean;
  marketingConsent: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface RegisterGoogleMemberPayload {
  idToken: string;
  name?: string;
  phone?: string;
  acceptedTerms: boolean;
  marketingConsent?: boolean;
}

export interface RegisterMemberResult {
  member: ServerMemberProfile;
  alreadyExists: boolean;
  bonusAwarded: number;
}

export class MemberApiError extends Error {
  status: number;
  code?: string;
  memberCode?: string;
  googleProfile?: { email?: string; name?: string };

  constructor(
    message: string,
    status: number,
    code?: string,
    extra?: { memberCode?: string; googleProfile?: { email?: string; name?: string } }
  ) {
    super(message);
    this.name = 'MemberApiError';
    this.status = status;
    this.code = code;
    this.memberCode = extra?.memberCode;
    this.googleProfile = extra?.googleProfile;
  }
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

/**
 * Registers or resumes a member strictly using a verified Firebase Google ID token.
 * Phone number is optional profile metadata collected after Google authentication.
 */
export async function registerMemberAccount(
  payload: RegisterGoogleMemberPayload
): Promise<RegisterMemberResult> {
  const resp = await fetch('/api/members/register', {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(payload.idToken, true),
    body: JSON.stringify({
      name: payload.name,
      phone: payload.phone,
      acceptedTerms: payload.acceptedTerms,
      marketingConsent: payload.marketingConsent,
    }),
  });
  const data = (await resp.json().catch(() => ({}))) as Partial<RegisterMemberResult> & {
    error?: string;
    code?: string;
    memberCode?: string;
  };
  if (!resp.ok || !data.member) {
    throw new MemberApiError(
      data.error || 'Gagal mengaktifkan akun member dengan Google. Coba lagi.',
      resp.status,
      data.code,
      { memberCode: data.memberCode }
    );
  }
  return {
    member: data.member,
    alreadyExists: Boolean(data.alreadyExists),
    bonusAwarded: Number(data.bonusAwarded || 0),
  };
}

/**
 * Authenticates an existing member strictly via a verified Firebase Google ID token.
 * Phone, WhatsApp, email, and raw UID logins are rejected by the server (401).
 */
export async function loginMemberWithGoogleToken(idToken: string): Promise<ServerMemberProfile> {
  const resp = await fetch('/api/members/login', {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(idToken, true),
    body: JSON.stringify({}),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    member?: ServerMemberProfile;
    error?: string;
    code?: string;
    memberCode?: string;
    googleProfile?: { email?: string; name?: string };
  };
  if (!resp.ok || !data.member) {
    throw new MemberApiError(
      data.error || 'Gagal masuk dengan Akun Google.',
      resp.status,
      data.code,
      { memberCode: data.memberCode, googleProfile: data.googleProfile }
    );
  }
  return data.member;
}

export async function requestLegacyAccountLink(
  memberIdOrCode: string,
  idToken: string
): Promise<{ ok: boolean; memberCode: string; message: string }> {
  const resp = await fetch(`/api/members/${encodeURIComponent(memberIdOrCode)}/request-link`, {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(idToken, true),
    body: JSON.stringify({}),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    memberCode?: string;
    message?: string;
    error?: string;
    code?: string;
  };
  if (!resp.ok || !data.ok) {
    throw new MemberApiError(
      data.error || 'Gagal mengajukan penautan Akun Google.',
      resp.status,
      data.code
    );
  }
  return {
    ok: true,
    memberCode: data.memberCode || memberIdOrCode,
    message: data.message || 'Permintaan penautan Akun Google berhasil dikirim.',
  };
}

export async function restoreMemberSession(): Promise<ServerMemberProfile | null> {
  try {
    const resp = await fetch('/api/members/me', {
      credentials: 'include',
      headers: buildHeaders(),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as { member?: ServerMemberProfile };
    return data.member || null;
  } catch {
    return null;
  }
}

export async function fetchMemberDashboard(): Promise<{
  member: ServerMemberProfile;
  orders: Array<Record<string, unknown>>;
}> {
  const resp = await fetch('/api/members/dashboard', {
    credentials: 'include',
    headers: buildHeaders(),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    member?: ServerMemberProfile;
    orders?: Array<Record<string, unknown>>;
    error?: string;
  };
  if (!resp.ok || !data.member) {
    throw new MemberApiError(data.error || 'Login Google diperlukan.', resp.status);
  }
  return {
    member: data.member,
    orders: Array.isArray(data.orders) ? data.orders : [],
  };
}

export async function updateOwnMemberProfile(
  memberId: string,
  patch: { name?: string; phone?: string; marketingConsent?: boolean }
): Promise<ServerMemberProfile> {
  const resp = await fetch(`/api/members/${encodeURIComponent(memberId)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: buildHeaders(null, true),
    body: JSON.stringify(patch),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    member?: ServerMemberProfile;
    error?: string;
  };
  if (!resp.ok || !data.member) {
    throw new MemberApiError(data.error || 'Gagal memperbarui profil member.', resp.status);
  }
  return data.member;
}

export async function logoutMemberSession(): Promise<void> {
  await fetch('/api/members/logout', {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(),
  }).catch(() => undefined);
}

export async function fetchServerMembers(
  bearerToken?: string | null
): Promise<ServerMemberProfile[]> {
  const resp = await fetch('/api/members', {
    credentials: 'include',
    headers: buildHeaders(bearerToken),
  });
  if (!resp.ok) {
    const data = (await resp.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Gagal memuat daftar member.');
  }
  const data = (await resp.json()) as { members?: ServerMemberProfile[] };
  return Array.isArray(data.members) ? data.members : [];
}

export async function createServerMemberByStaff(
  payload: { name: string; phone?: string; email?: string },
  bearerToken?: string | null
): Promise<ServerMemberProfile> {
  const resp = await fetch('/api/members/admin-create', {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(bearerToken, true),
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    member?: ServerMemberProfile;
    error?: string;
  };
  if (!resp.ok || !data.member) {
    throw new Error(data.error || 'Gagal mendaftarkan member.');
  }
  return data.member;
}

export async function approveLegacyAccountLink(
  memberId: string,
  bearerToken?: string | null
): Promise<ServerMemberProfile> {
  const resp = await fetch(`/api/members/${encodeURIComponent(memberId)}/approve-link`, {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(bearerToken, true),
    body: JSON.stringify({}),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    member?: ServerMemberProfile;
    error?: string;
  };
  if (!resp.ok || !data.member) {
    throw new Error(data.error || 'Gagal menyetujui penautan Akun Google.');
  }
  return data.member;
}

export async function rejectLegacyAccountLink(
  memberId: string,
  bearerToken?: string | null
): Promise<ServerMemberProfile> {
  const resp = await fetch(`/api/members/${encodeURIComponent(memberId)}/reject-link`, {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(bearerToken, true),
    body: JSON.stringify({}),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    member?: ServerMemberProfile;
    error?: string;
  };
  if (!resp.ok || !data.member) {
    throw new Error(data.error || 'Gagal menolak penautan Akun Google.');
  }
  return data.member;
}

export async function adjustServerMemberPoints(
  memberId: string,
  delta: number,
  bearerToken?: string | null
): Promise<ServerMemberProfile> {
  const resp = await fetch(`/api/members/${encodeURIComponent(memberId)}/points`, {
    method: 'PATCH',
    credentials: 'include',
    headers: buildHeaders(bearerToken, true),
    body: JSON.stringify({ delta }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    member?: ServerMemberProfile;
    error?: string;
  };
  if (!resp.ok || !data.member) {
    throw new Error(data.error || 'Gagal menyesuaikan poin member.');
  }
  return data.member;
}
