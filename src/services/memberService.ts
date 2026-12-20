import type { MembershipTier } from '../types/koji';

export type ServerMemberAuthMethod = 'google' | 'gmail' | 'whatsapp' | 'staff';

export interface ServerMemberProfile {
  id: string;
  memberCode: string;
  name: string;
  phone: string;
  email: string;
  authMethod: ServerMemberAuthMethod;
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

export interface RegisterMemberPayload {
  name: string;
  phone: string;
  email?: string;
  acceptedTerms: boolean;
  marketingConsent?: boolean;
  authMethod: 'google' | 'gmail' | 'whatsapp';
  firebaseUid?: string;
}

export interface RegisterMemberResult {
  member: ServerMemberProfile;
  alreadyExists: boolean;
  bonusAwarded: number;
}

export class MemberApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'MemberApiError';
    this.status = status;
    this.code = code;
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

export async function registerMemberAccount(
  payload: RegisterMemberPayload
): Promise<RegisterMemberResult> {
  const resp = await fetch('/api/members/register', {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(null, true),
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as Partial<RegisterMemberResult> & {
    error?: string;
    code?: string;
  };
  if (!resp.ok || !data.member) {
    throw new MemberApiError(
      data.error || 'Gagal mengaktifkan akun member. Coba lagi.',
      resp.status,
      data.code
    );
  }
  return {
    member: data.member,
    alreadyExists: Boolean(data.alreadyExists),
    bonusAwarded: Number(data.bonusAwarded || 0),
  };
}

export async function loginMemberAccount(payload: {
  identifier?: string;
  email?: string;
  phone?: string;
  firebaseUid?: string;
}): Promise<ServerMemberProfile> {
  const resp = await fetch('/api/members/login', {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(null, true),
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    member?: ServerMemberProfile;
    error?: string;
    code?: string;
  };
  if (!resp.ok || !data.member) {
    throw new MemberApiError(
      data.error || 'Gagal masuk ke akun member.',
      resp.status,
      data.code
    );
  }
  return data.member;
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
