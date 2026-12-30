import crypto from 'node:crypto';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import {
  GoogleTokenVerificationError,
  getConfiguredFirebaseProjectId,
  verifyGoogleFirebaseIdToken,
  type VerifiedGoogleIdentity,
} from './googleTokenVerifier';
import { broadcastLiveEvent } from './liveHub';
import { readJsonSafe, writeJsonAtomic, type ServerOrderRecord } from './opsStore';
import { getActiveRequestTenantId } from './platform/tenantAsyncContext';
import type { ResolvedStaffCaller } from './staffAuth';

export type MemberTier = 'Seed' | 'Brew' | 'Roast' | 'Reserve';
export type MemberAuthMethod = 'google' | 'gmail' | 'whatsapp' | 'staff';

export interface PendingGoogleLinkRequest {
  uid: string;
  email: string;
  emailNormalized: string;
  name: string;
  requestedAt: number;
}

export interface ServerMemberRecord {
  id: string;
  memberCode: string;
  name: string;
  phone: string;
  phoneNormalized: string;
  email: string;
  emailNormalized: string;
  authMethod: MemberAuthMethod;
  firebaseUid?: string;
  googleVerified?: boolean;
  googleLinkedAt?: number;
  pendingGoogleLink?: PendingGoogleLinkRequest | null;
  points: number;
  lifetimePoints: number;
  tier: MemberTier;
  totalOrders: number;
  totalSpent: number;
  welcomeBonusClaimed: boolean;
  acceptedTerms: boolean;
  acceptedTermsAt: number;
  marketingConsent: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface SafeMemberRecord {
  id: string;
  memberCode: string;
  name: string;
  phone: string;
  email: string;
  authMethod: MemberAuthMethod;
  googleVerified: boolean;
  hasPendingGoogleLink: boolean;
  pendingGoogleLinkEmail?: string;
  points: number;
  lifetimePoints: number;
  tier: MemberTier;
  totalOrders: number;
  totalSpent: number;
  welcomeBonusClaimed: boolean;
  marketingConsent: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface MemberTokenPayload {
  sub: string;
  uid: string;
  memberCode: string;
  tenantId?: string;
  jti: string;
  iat: number;
  exp: number;
}

export interface MemberStoreOptions {
  /** Test-only override for injecting a local RS256 public certificate verifier in automated tests. */
  verifyGoogleToken?: (rawToken: string) => Promise<VerifiedGoogleIdentity>;
}

const MEMBER_COOKIE_NAME = 'koji_member_session';
const MEMBER_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const WELCOME_BONUS_POINTS = 10;
const EPHEMERAL_MEMBER_SECRET = crypto.randomBytes(32).toString('hex');
const inMemoryRevokedHashes = new Map<string, number>();

export function getMemberSessionSecret(): string {
  const configured =
    (process.env.MEMBER_SESSION_SECRET || '').trim() ||
    (process.env.STAFF_SESSION_SECRET || '').trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production' && process.env.REQUIRE_STABLE_SECRETS === 'true') {
    throw new Error(
      'REQUIRE_STABLE_SECRETS=true in production requires MEMBER_SESSION_SECRET or STAFF_SESSION_SECRET.'
    );
  }
  return EPHEMERAL_MEMBER_SECRET;
}

function computeTier(lifetimePoints: number): MemberTier {
  if (lifetimePoints >= 300) return 'Reserve';
  if (lifetimePoints >= 150) return 'Roast';
  if (lifetimePoints >= 50) return 'Brew';
  return 'Seed';
}

export function normalizePhoneDigits(raw: unknown): string {
  const digits = String(raw || '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.startsWith('620')) return `62${digits.slice(3)}`;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

function formatDisplayPhone(raw: string, normalized: string): string {
  const cleaned = raw.trim().slice(0, 24);
  if (cleaned) return cleaned;
  if (normalized.startsWith('62')) return `0${normalized.slice(2)}`;
  return normalized;
}

function normalizeEmail(raw: unknown): string {
  return String(raw || '').trim().toLowerCase().slice(0, 120);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function sanitizeMember(rec: ServerMemberRecord): SafeMemberRecord {
  return {
    id: rec.id,
    memberCode: rec.memberCode,
    name: rec.name,
    phone: rec.phone,
    email: rec.email,
    authMethod: rec.authMethod,
    googleVerified: Boolean(rec.googleVerified && rec.firebaseUid),
    hasPendingGoogleLink: Boolean(rec.pendingGoogleLink?.uid),
    pendingGoogleLinkEmail: rec.pendingGoogleLink?.email || undefined,
    points: rec.points,
    lifetimePoints: rec.lifetimePoints,
    tier: rec.tier,
    totalOrders: rec.totalOrders,
    totalSpent: rec.totalSpent,
    welcomeBonusClaimed: rec.welcomeBonusClaimed,
    marketingConsent: rec.marketingConsent,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
  };
}

function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function signMemberToken(payload: MemberTokenPayload): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getMemberSessionSecret())
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

function verifyMemberToken(token: string): MemberTokenPayload | null {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const body = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!body || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getMemberSessionSecret())
    .update(body)
    .digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as MemberTokenPayload;
    if (
      !parsed ||
      typeof parsed.sub !== 'string' ||
      typeof parsed.uid !== 'string' ||
      !parsed.uid ||
      typeof parsed.jti !== 'string' ||
      !parsed.jti ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function isHttpsRequest(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return proto === 'https' || Boolean(req.secure);
}

function setMemberSessionCookie(req: Request, res: Response, token: string): void {
  const maxAgeSec = Math.floor(MEMBER_TOKEN_TTL_MS / 1000);
  const https = isHttpsRequest(req);
  const attrs = [
    `${MEMBER_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${maxAgeSec}`,
    'HttpOnly',
    https ? 'Secure' : '',
    https ? 'SameSite=None' : 'SameSite=Lax',
    https ? 'Partitioned' : '',
  ].filter(Boolean);
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearMemberSessionCookie(req: Request, res: Response): void {
  const https = isHttpsRequest(req);
  const attrs = [
    `${MEMBER_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    https ? 'Secure' : '',
    https ? 'SameSite=None' : 'SameSite=Lax',
    https ? 'Partitioned' : '',
  ].filter(Boolean);
  res.setHeader('Set-Cookie', attrs.join('; '));
}

export function verifyMemberCsrf(req: Request): boolean {
  const cookies = parseCookies(req.headers.cookie);
  if (!cookies[MEMBER_COOKIE_NAME]) return true;
  if (String(req.headers['x-requested-with'] || '').trim()) return true;
  const origin = String(req.headers.origin || '').trim();
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const fwdHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim().toLowerCase();
    const host = String(req.headers.host || '').trim().toLowerCase();
    return originHost === fwdHost || originHost === host;
  } catch {
    return false;
  }
}

export function resolveMemberTokenFromRequest(req: Request): MemberTokenPayload | null {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[MEMBER_COOKIE_NAME] || '';
  if (!token) return null;
  const hash = hashSessionToken(token);
  const revExp = inMemoryRevokedHashes.get(hash);
  if (revExp && revExp > Date.now()) return null;
  return verifyMemberToken(token);
}

function extractGoogleIdToken(req: Request): string {
  const authHeader = String(req.headers.authorization || '').trim();
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  if (typeof req.body?.idToken === 'string' && req.body.idToken.trim()) {
    return req.body.idToken.trim();
  }
  return '';
}

function generateMemberCode(existing: ServerMemberRecord[]): string {
  const used = new Set(existing.map((m) => m.memberCode));
  for (let i = 0; i < 20; i++) {
    const code = `KP-${crypto.randomInt(10000, 99999)}`;
    if (!used.has(code)) return code;
  }
  return `KP-${Date.now().toString().slice(-5)}`;
}

function isStaffAllowedToManageMembers(role: ResolvedStaffCaller['role']): boolean {
  return role === 'owner' || role === 'manager' || role === 'kasir';
}

function isManagerOrOwner(role: ResolvedStaffCaller['role']): boolean {
  return role === 'owner' || role === 'manager';
}

export function registerMemberStoreRoutes(
  app: Express,
  rootDir: string,
  resolveStaffCaller: (req: Request) => Promise<ResolvedStaffCaller | null>,
  verifyStaffCsrf: (req: Request) => boolean,
  options: MemberStoreOptions = {}
): void {
  const MEMBERS_FILE = path.resolve(rootDir, 'data', 'members.json');
  const ORDERS_FILE = path.resolve(rootDir, 'data', 'ops-orders.json');
  const REVOKED_FILE = path.resolve(rootDir, 'data', 'member-revoked-tokens.json');
  const POINT_ADJUSTMENTS_FILE = path.resolve(rootDir, 'data', 'point-adjustments.json');

  // Hydrate persisted revoked member token hashes on boot so logout revocations survive restart
  void readJsonSafe<Record<string, number>>(REVOKED_FILE, {}).then((persisted) => {
    const now = Date.now();
    for (const [hash, exp] of Object.entries(persisted || {})) {
      if (Number(exp) > now) inMemoryRevokedHashes.set(hash, Number(exp));
    }
  });

  let memberLockChain: Promise<void> = Promise.resolve();
  async function withMemberLock<T>(fn: () => Promise<T>): Promise<T> {
    const prev = memberLockChain;
    let release!: () => void;
    memberLockChain = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }

  async function verifyGoogleToken(rawToken: string): Promise<VerifiedGoogleIdentity> {
    if (options.verifyGoogleToken) {
      return options.verifyGoogleToken(rawToken);
    }
    const projectId = await getConfiguredFirebaseProjectId(rootDir);
    return verifyGoogleFirebaseIdToken(rawToken, { projectId });
  }

  async function readMembers(): Promise<ServerMemberRecord[]> {
    const data = await readJsonSafe<ServerMemberRecord[]>(MEMBERS_FILE, []);
    return Array.isArray(data) ? data : [];
  }

  async function writeMembers(list: ServerMemberRecord[]): Promise<void> {
    await writeJsonAtomic(MEMBERS_FILE, list);
  }

  async function readRevokedMap(): Promise<Record<string, number>> {
    const raw = await readJsonSafe<Record<string, number>>(REVOKED_FILE, {});
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const now = Date.now();
    const cleaned: Record<string, number> = {};
    for (const [k, exp] of Object.entries(raw)) {
      if (Number(exp) > now) cleaned[k] = Number(exp);
    }
    return cleaned;
  }

  async function revokeSessionToken(token: string, expMs: number): Promise<void> {
    const hash = hashSessionToken(token);
    inMemoryRevokedHashes.set(hash, expMs);
    const map = await readRevokedMap();
    map[hash] = expMs;
    await writeJsonAtomic(REVOKED_FILE, map);
  }

  async function isTokenRevoked(token: string): Promise<boolean> {
    const hash = hashSessionToken(token);
    const memExp = inMemoryRevokedHashes.get(hash);
    if (memExp && memExp > Date.now()) return true;
    const map = await readRevokedMap();
    const fileExp = map[hash];
    if (fileExp && fileExp > Date.now()) {
      inMemoryRevokedHashes.set(hash, fileExp);
      return true;
    }
    return false;
  }

  async function resolveAuthenticatedMember(
    req: Request
  ): Promise<{ payload: MemberTokenPayload; member: ServerMemberRecord; rawToken: string } | null> {
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[MEMBER_COOKIE_NAME] || '';
    if (!rawToken) return null;
    const payload = verifyMemberToken(rawToken);
    if (!payload) return null;
    if (await isTokenRevoked(rawToken)) return null;

    const members = await readMembers();
    const matched = members.find(
      (m) =>
        m.id === payload.sub &&
        Boolean(m.firebaseUid) &&
        m.firebaseUid === payload.uid &&
        m.authMethod === 'google'
    );
    if (!matched) return null;
    return { payload, member: matched, rawToken };
  }

  function issueMemberSession(req: Request, res: Response, member: ServerMemberRecord, verifiedUid: string): void {
    const now = Date.now();
    const token = signMemberToken({
      sub: member.id,
      uid: verifiedUid,
      memberCode: member.memberCode,
      tenantId: getActiveRequestTenantId() || 'tenant-koji-space',
      jti: crypto.randomBytes(16).toString('hex'),
      iat: now,
      exp: now + MEMBER_TOKEN_TTL_MS,
    });
    setMemberSessionCookie(req, res, token);
  }

  function handleGoogleVerifyError(res: Response, err: unknown): void {
    if (err instanceof GoogleTokenVerificationError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    res.status(401).json({
      error: 'Gagal memverifikasi Akun Google. Silakan coba login ulang.',
      code: 'GOOGLE_AUTH_FAILED',
    });
  }

  // STRICT GOOGLE-ONLY MEMBER REGISTRATION
  // Requires a verified Firebase Google ID token. Phone number is optional profile metadata collected AFTER Google auth.
  app.post('/api/members/register', async (req: Request, res: Response) => {
    if (!verifyMemberCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }

    const idToken = extractGoogleIdToken(req);
    let verified: VerifiedGoogleIdentity;
    try {
      verified = await verifyGoogleToken(idToken);
    } catch (err) {
      handleGoogleVerifyError(res, err);
      return;
    }

    const acceptedTerms = req.body?.acceptedTerms === true;
    const marketingConsent = Boolean(req.body?.marketingConsent);
    const requestedName = String(req.body?.name || '').trim().slice(0, 80);
    const name = requestedName.length >= 2 ? requestedName : verified.name;
    const rawPhone = String(req.body?.phone || '').trim();
    const phoneNormalized = normalizePhoneDigits(rawPhone);

    if (!acceptedTerms) {
      res.status(400).json({
        error: 'Setujui Ketentuan Layanan dan Kebijakan Privasi untuk mengaktifkan akun member.',
      });
      return;
    }
    if (name.length < 2) {
      res.status(400).json({ error: 'Masukkan nama panggilan atau nama lengkap minimal 2 karakter.' });
      return;
    }
    if (rawPhone && (phoneNormalized.length < 10 || phoneNormalized.length > 15)) {
      res.status(400).json({
        error: 'Masukkan nomor WhatsApp yang valid (contoh: 081234567890).',
      });
      return;
    }

    const result = await withMemberLock(async () => {
      const members = await readMembers();
      const now = Date.now();

      // 1. Existing member already bound to this exact verified Google UID -> return safely (no duplicate / no double bonus)
      const byUid = members.find((m) => m.firebaseUid === verified.uid);
      if (byUid) {
        const updated: ServerMemberRecord = {
          ...byUid,
          name: requestedName.length >= 2 ? requestedName : byUid.name,
          phone: rawPhone ? formatDisplayPhone(rawPhone, phoneNormalized) : byUid.phone,
          phoneNormalized: rawPhone ? phoneNormalized : byUid.phoneNormalized,
          email: verified.email,
          emailNormalized: verified.emailNormalized,
          authMethod: 'google',
          googleVerified: true,
          googleLinkedAt: byUid.googleLinkedAt || now,
          marketingConsent: req.body?.marketingConsent !== undefined ? marketingConsent : byUid.marketingConsent,
          acceptedTerms: true,
          acceptedTermsAt: byUid.acceptedTermsAt || now,
          updatedAt: now,
        };
        const idx = members.findIndex((m) => m.id === byUid.id);
        members[idx] = updated;
        await writeMembers(members);
        return { kind: 'existing' as const, member: updated };
      }

      // 2. Existing legacy/unlinked or different-Google account with same email or phone -> NEVER auto-link or overwrite!
      const conflict = members.find(
        (m) =>
          (m.emailNormalized && m.emailNormalized === verified.emailNormalized) ||
          (phoneNormalized && m.phoneNormalized === phoneNormalized)
      );
      if (conflict) {
        return {
          kind: 'conflict' as const,
          legacyMemberId: conflict.id,
          legacyMemberCode: conflict.memberCode,
          isUnlinkedLegacy: !conflict.firebaseUid,
        };
      }

      // 3. Brand new verified Google member
      const memberCode = generateMemberCode(members);
      const record: ServerMemberRecord = {
        id: `mem-${crypto.randomBytes(6).toString('hex')}`,
        memberCode,
        name,
        phone: rawPhone ? formatDisplayPhone(rawPhone, phoneNormalized) : '',
        phoneNormalized: rawPhone ? phoneNormalized : '',
        email: verified.email,
        emailNormalized: verified.emailNormalized,
        authMethod: 'google',
        firebaseUid: verified.uid,
        googleVerified: true,
        googleLinkedAt: now,
        pendingGoogleLink: null,
        points: WELCOME_BONUS_POINTS,
        lifetimePoints: WELCOME_BONUS_POINTS,
        tier: computeTier(WELCOME_BONUS_POINTS),
        totalOrders: 0,
        totalSpent: 0,
        welcomeBonusClaimed: true,
        acceptedTerms: true,
        acceptedTermsAt: now,
        marketingConsent,
        createdAt: now,
        updatedAt: now,
      };
      await writeMembers([record, ...members]);
      return { kind: 'created' as const, member: record };
    });

    if (result.kind === 'conflict') {
      res.status(409).json({
        error: result.isUnlinkedLegacy
          ? `Kami menemukan akun member lama (${result.legacyMemberCode}) dengan email/nomor ini. Demi keamanan, akun tidak ditautkan otomatis — ajukan verifikasi penautan Akun Google melalui tim KOJI SPACE.`
          : 'Email atau nomor WhatsApp ini sudah terhubung dengan akun member Google lain.',
        code: result.isUnlinkedLegacy ? 'ACCOUNT_LINK_REQUIRED' : 'MEMBER_EXISTS',
        memberCode: result.legacyMemberCode,
      });
      return;
    }

    issueMemberSession(req, res, result.member, verified.uid);
    broadcastLiveEvent('members:updated', {
      action: result.kind === 'created' ? 'registered' : 'updated',
      id: result.member.id,
    });

    res.status(result.kind === 'created' ? 201 : 200).json({
      member: sanitizeMember(result.member),
      alreadyExists: result.kind === 'existing',
      bonusAwarded: result.kind === 'created' ? WELCOME_BONUS_POINTS : 0,
    });
  });

  // STRICT GOOGLE-ONLY MEMBER LOGIN
  // Rejects phone, WhatsApp, email, memberCode, or client-submitted UID without a valid verified Google ID token.
  app.post('/api/members/login', async (req: Request, res: Response) => {
    const idToken = extractGoogleIdToken(req);
    let verified: VerifiedGoogleIdentity;
    try {
      verified = await verifyGoogleToken(idToken);
    } catch (err) {
      handleGoogleVerifyError(res, err);
      return;
    }

    const members = await readMembers();
    const byUid = members.find(
      (m) => m.firebaseUid === verified.uid && m.authMethod === 'google'
    );

    if (byUid) {
      issueMemberSession(req, res, byUid, verified.uid);
      res.json({ member: sanitizeMember(byUid) });
      return;
    }

    // Check if an unlinked legacy profile happens to share the verified email.
    // NEVER auto-link! Require explicit verified account linking flow.
    const unlinkedLegacy = members.find(
      (m) => !m.firebaseUid && m.emailNormalized && m.emailNormalized === verified.emailNormalized
    );
    if (unlinkedLegacy) {
      res.status(409).json({
        error: `Akun member lama (${unlinkedLegacy.memberCode}) ditemukan dan belum tertaut ke Akun Google. Demi keamanan, lakukan penautan akun terverifikasi bersama tim KOJI SPACE.`,
        code: 'ACCOUNT_LINK_REQUIRED',
        memberCode: unlinkedLegacy.memberCode,
      });
      return;
    }

    res.status(404).json({
      error: 'Akun Google ini belum terdaftar sebagai member Koji People. Lengkapi pendaftaran untuk klaim +10 Poin!',
      code: 'MEMBER_NOT_FOUND',
      googleProfile: {
        email: verified.email,
        name: verified.name,
      },
    });
  });

  // Restore current logged-in member from verified, non-revoked HttpOnly cookie
  app.get('/api/members/me', async (req: Request, res: Response) => {
    const resolved = await resolveAuthenticatedMember(req);
    if (!resolved) {
      clearMemberSessionCookie(req, res);
      res.status(401).json({ error: 'Sesi member tidak valid atau sudah berakhir. Silakan masuk dengan Akun Google.' });
      return;
    }
    res.json({ member: sanitizeMember(resolved.member) });
  });

  // Protected member dashboard summary (authenticated Google member ONLY, scoped to own records)
  app.get('/api/members/dashboard', async (req: Request, res: Response) => {
    const resolved = await resolveAuthenticatedMember(req);
    if (!resolved) {
      clearMemberSessionCookie(req, res);
      res.status(401).json({ error: 'Login Akun Google diperlukan untuk mengakses dashboard member.' });
      return;
    }
    const orders = await readJsonSafe<ServerOrderRecord[]>(ORDERS_FILE, []);
    const ownOrders = Array.isArray(orders)
      ? orders.filter(
          (o) =>
            o.memberId === resolved.member.id ||
            o.memberId === resolved.member.memberCode
        )
      : [];
    res.json({
      member: sanitizeMember(resolved.member),
      orders: ownOrders.slice(0, 50),
    });
  });

  // Logout & cryptographically revoke member session cookie server-side
  app.post('/api/members/logout', async (req: Request, res: Response) => {
    if (!verifyMemberCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[MEMBER_COOKIE_NAME] || '';
    if (rawToken) {
      const payload = verifyMemberToken(rawToken);
      await revokeSessionToken(rawToken, payload?.exp || Date.now() + MEMBER_TOKEN_TTL_MS);
    }
    clearMemberSessionCookie(req, res);
    res.json({ ok: true });
  });

  // Safe, verified legacy account linking request (does NOT grant access until Owner/Manager approves ownership!)
  app.post('/api/members/:id/request-link', async (req: Request, res: Response) => {
    const idToken = extractGoogleIdToken(req);
    let verified: VerifiedGoogleIdentity;
    try {
      verified = await verifyGoogleToken(idToken);
    } catch (err) {
      handleGoogleVerifyError(res, err);
      return;
    }

    const targetRef = String(req.params.id || '').trim();
    if (!targetRef) {
      res.status(400).json({ error: 'ID atau kode member wajib diisi.' });
      return;
    }

    const outcome = await withMemberLock(async () => {
      const members = await readMembers();
      const idx = members.findIndex(
        (m) => m.id === targetRef || m.memberCode.toUpperCase() === targetRef.toUpperCase()
      );
      if (idx === -1) return { kind: 'not_found' as const };
      const target = members[idx];
      if (target.firebaseUid) {
        return { kind: 'already_linked' as const };
      }
      const uidAlreadyUsed = members.some((m) => m.firebaseUid === verified.uid);
      if (uidAlreadyUsed) {
        return { kind: 'uid_in_use' as const };
      }
      const now = Date.now();
      const updated: ServerMemberRecord = {
        ...target,
        pendingGoogleLink: {
          uid: verified.uid,
          email: verified.email,
          emailNormalized: verified.emailNormalized,
          name: verified.name,
          requestedAt: now,
        },
        updatedAt: now,
      };
      members[idx] = updated;
      await writeMembers(members);
      return { kind: 'requested' as const, memberCode: updated.memberCode };
    });

    if (outcome.kind === 'not_found') {
      res.status(404).json({ error: 'Akun member lama tidak ditemukan.' });
      return;
    }
    if (outcome.kind === 'already_linked') {
      res.status(409).json({ error: 'Akun member ini sudah tertaut ke Akun Google.' });
      return;
    }
    if (outcome.kind === 'uid_in_use') {
      res.status(409).json({ error: 'Akun Google ini sudah terhubung dengan akun member lain.' });
      return;
    }

    broadcastLiveEvent('members:updated', { action: 'link_requested', memberCode: outcome.memberCode });
    res.status(202).json({
      ok: true,
      status: 'pending_verification',
      memberCode: outcome.memberCode,
      message: 'Permintaan penautan Akun Google terkirim. Tunjukkan kartu/kode member atau konfirmasi ke kasir/manager untuk aktivasi.',
    });
  });

  // Owner/Manager approves a verified legacy member -> Google identity link (preserves all points/orders/history!)
  app.post('/api/members/:id/approve-link', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan untuk menyetujui penautan akun member.' });
      return;
    }
    if (!isManagerOrOwner(caller.role)) {
      res.status(403).json({ error: 'Hanya Owner atau Manager yang dapat menyetujui penautan akun member.' });
      return;
    }

    const id = String(req.params.id || '').trim();
    const outcome = await withMemberLock(async () => {
      const members = await readMembers();
      const idx = members.findIndex((m) => m.id === id);
      if (idx === -1) return { kind: 'not_found' as const };
      const target = members[idx];
      if (!target.pendingGoogleLink?.uid) return { kind: 'no_pending' as const };
      if (target.firebaseUid) return { kind: 'already_linked' as const };

      const reqLink = target.pendingGoogleLink;
      if (members.some((m) => m.firebaseUid === reqLink.uid && m.id !== target.id)) {
        return { kind: 'uid_in_use' as const };
      }

      const now = Date.now();
      const updated: ServerMemberRecord = {
        ...target,
        firebaseUid: reqLink.uid,
        email: reqLink.email,
        emailNormalized: reqLink.emailNormalized,
        authMethod: 'google',
        googleVerified: true,
        googleLinkedAt: now,
        pendingGoogleLink: null,
        updatedAt: now,
      };
      members[idx] = updated;
      await writeMembers(members);
      return { kind: 'approved' as const, member: updated };
    });

    if (outcome.kind === 'not_found') {
      res.status(404).json({ error: 'Member tidak ditemukan.' });
      return;
    }
    if (outcome.kind === 'no_pending') {
      res.status(400).json({ error: 'Tidak ada permintaan penautan Akun Google yang menunggu.' });
      return;
    }
    if (outcome.kind === 'already_linked') {
      res.status(409).json({ error: 'Member sudah tertaut ke Akun Google.' });
      return;
    }
    if (outcome.kind === 'uid_in_use') {
      res.status(409).json({ error: 'UID Google sudah dipakai akun member lain.' });
      return;
    }

    broadcastLiveEvent('members:updated', { action: 'link_approved', id: outcome.member.id });
    res.json({ member: sanitizeMember(outcome.member) });
  });

  // Owner/Manager rejects a pending legacy account link request
  app.post('/api/members/:id/reject-link', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan untuk menolak penautan akun member.' });
      return;
    }
    if (!isManagerOrOwner(caller.role)) {
      res.status(403).json({ error: 'Hanya Owner atau Manager yang dapat menolak penautan akun member.' });
      return;
    }

    const id = String(req.params.id || '').trim();
    const updatedMember = await withMemberLock(async () => {
      const members = await readMembers();
      const idx = members.findIndex((m) => m.id === id);
      if (idx === -1) return null;
      const updated: ServerMemberRecord = {
        ...members[idx],
        pendingGoogleLink: null,
        updatedAt: Date.now(),
      };
      members[idx] = updated;
      await writeMembers(members);
      return updated;
    });

    if (!updatedMember) {
      res.status(404).json({ error: 'Member tidak ditemukan.' });
      return;
    }
    broadcastLiveEvent('members:updated', { action: 'link_rejected', id: updatedMember.id });
    res.json({ member: sanitizeMember(updatedMember) });
  });

  // Staff-only list of all members for Back Office Koji People tab
  app.get('/api/members', async (req: Request, res: Response) => {
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan untuk melihat direktori member.' });
      return;
    }
    const members = await readMembers();
    const sorted = [...members].sort((a, b) => b.updatedAt - a.updatedAt);
    res.json({ members: sorted.map(sanitizeMember) });
  });

  // Staff-only manual member creation (legacy unlinked profile; cannot log in until linked to a verified Google account)
  app.post('/api/members/admin-create', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan.' });
      return;
    }
    if (!isStaffAllowedToManageMembers(caller.role)) {
      res.status(403).json({ error: 'Hanya Owner, Manager, atau Kasir yang dapat menambah member.' });
      return;
    }

    const name = String(req.body?.name || '').trim().slice(0, 80);
    const rawPhone = String(req.body?.phone || '').trim();
    const phoneNormalized = normalizePhoneDigits(rawPhone);
    const emailNormalized = normalizeEmail(req.body?.email);

    if (name.length < 2) {
      res.status(400).json({ error: 'Nama member minimal 2 karakter.' });
      return;
    }
    if (emailNormalized && !isValidEmail(emailNormalized)) {
      res.status(400).json({ error: 'Format email tidak valid.' });
      return;
    }

    const result = await withMemberLock(async () => {
      const members = await readMembers();
      const duplicate = members.find(
        (m) =>
          (Boolean(phoneNormalized) && m.phoneNormalized === phoneNormalized) ||
          (Boolean(emailNormalized) && m.emailNormalized === emailNormalized)
      );
      if (duplicate) {
        return { duplicate };
      }

      const now = Date.now();
      const record: ServerMemberRecord = {
        id: `mem-${crypto.randomBytes(6).toString('hex')}`,
        memberCode: generateMemberCode(members),
        name,
        phone: formatDisplayPhone(rawPhone, phoneNormalized),
        phoneNormalized,
        email: emailNormalized,
        emailNormalized,
        authMethod: 'staff',
        googleVerified: false,
        pendingGoogleLink: null,
        points: WELCOME_BONUS_POINTS,
        lifetimePoints: WELCOME_BONUS_POINTS,
        tier: computeTier(WELCOME_BONUS_POINTS),
        totalOrders: 0,
        totalSpent: 0,
        welcomeBonusClaimed: true,
        acceptedTerms: true,
        acceptedTermsAt: now,
        marketingConsent: true,
        createdAt: now,
        updatedAt: now,
      };
      await writeMembers([record, ...members]);
      return { record };
    });

    if ('duplicate' in result && result.duplicate) {
      res.status(409).json({
        error: `Nomor atau email ini sudah terdaftar atas nama ${result.duplicate.name} (${result.duplicate.memberCode}).`,
      });
      return;
    }

    broadcastLiveEvent('members:updated', { action: 'admin_created', id: result.record.id });
    res.status(201).json({ member: sanitizeMember(result.record) });
  });

  // Read single member (staff OR the exact authenticated Google member owning this ID; prevents impersonation)
  app.get('/api/members/:id', async (req: Request, res: Response) => {
    const id = String(req.params.id || '').trim();
    const staffCaller = await resolveStaffCaller(req);
    const resolvedMember = await resolveAuthenticatedMember(req);

    if (!staffCaller && !resolvedMember) {
      res.status(401).json({ error: 'Autentikasi diperlukan untuk melihat profil member.' });
      return;
    }
    if (!staffCaller && resolvedMember && resolvedMember.member.id !== id && resolvedMember.member.memberCode !== id) {
      res.status(403).json({ error: 'Anda tidak memiliki akses ke profil member lain.' });
      return;
    }

    const members = await readMembers();
    const matched = members.find((m) => m.id === id || m.memberCode === id);
    if (!matched) {
      res.status(404).json({ error: 'Member tidak ditemukan.' });
      return;
    }
    res.json({ member: sanitizeMember(matched) });
  });

  // Update own safe profile fields (name, phone, marketingConsent). NEVER allows altering points/tier/UID/email.
  app.patch('/api/members/:id', async (req: Request, res: Response) => {
    if (!verifyMemberCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const id = String(req.params.id || '').trim();
    const resolvedMember = await resolveAuthenticatedMember(req);
    if (!resolvedMember) {
      res.status(401).json({ error: 'Login Akun Google diperlukan untuk memperbarui profil.' });
      return;
    }
    if (resolvedMember.member.id !== id && resolvedMember.member.memberCode !== id) {
      res.status(403).json({ error: 'Anda tidak dapat mengubah profil member lain.' });
      return;
    }

    const updated = await withMemberLock(async () => {
      const members = await readMembers();
      const idx = members.findIndex((m) => m.id === resolvedMember.member.id);
      if (idx === -1) return null;
      const cur = members[idx];

      const nextName =
        typeof req.body?.name === 'string' && req.body.name.trim().length >= 2
          ? req.body.name.trim().slice(0, 80)
          : cur.name;
      const hasPhone = req.body?.phone !== undefined;
      const rawPhone = hasPhone ? String(req.body.phone || '').trim() : cur.phone;
      const phoneNorm = normalizePhoneDigits(rawPhone);
      if (hasPhone && rawPhone && (phoneNorm.length < 10 || phoneNorm.length > 15)) {
        return { error: 'Nomor WhatsApp tidak valid (contoh: 081234567890).' as const };
      }
      const nextConsent =
        req.body?.marketingConsent !== undefined
          ? Boolean(req.body.marketingConsent)
          : cur.marketingConsent;

      const rec: ServerMemberRecord = {
        ...cur,
        name: nextName,
        phone: hasPhone ? (rawPhone ? formatDisplayPhone(rawPhone, phoneNorm) : '') : cur.phone,
        phoneNormalized: hasPhone ? (rawPhone ? phoneNorm : '') : cur.phoneNormalized,
        marketingConsent: nextConsent,
        updatedAt: Date.now(),
      };
      members[idx] = rec;
      await writeMembers(members);
      return { member: rec };
    });

    if (!updated) {
      res.status(404).json({ error: 'Member tidak ditemukan.' });
      return;
    }
    if ('error' in updated) {
      res.status(400).json({ error: updated.error });
      return;
    }

    broadcastLiveEvent('members:updated', { action: 'profile_updated', id: updated.member.id });
    res.json({ member: sanitizeMember(updated.member) });
  });

  // Staff-only member points adjustment (with optional idempotencyKey guard)
  app.patch('/api/members/:id/points', async (req: Request, res: Response) => {
    if (!verifyStaffCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    const caller = await resolveStaffCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Login staf diperlukan.' });
      return;
    }
    if (!isStaffAllowedToManageMembers(caller.role)) {
      res.status(403).json({ error: 'Hanya Owner, Manager, atau Kasir yang dapat mengubah poin member.' });
      return;
    }

    const id = String(req.params.id || '').trim();
    const delta = Number(req.body?.delta);
    const idempotencyKey = String(req.body?.idempotencyKey || '').trim().slice(0, 120);
    if (!id || !Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 5000) {
      res.status(400).json({ error: 'Nilai perubahan poin harus bilangan bulat antara -5000 hingga 5000.' });
      return;
    }

    const result = await withMemberLock(async () => {
      const members = await readMembers();
      const idx = members.findIndex((m) => m.id === id);
      if (idx === -1) return { kind: 'not_found' as const };

      if (idempotencyKey) {
        const usedKeys = await readJsonSafe<Array<{ key: string; memberId: string; delta: number; at: number }>>(
          POINT_ADJUSTMENTS_FILE,
          []
        );
        if (Array.isArray(usedKeys) && usedKeys.some((u) => u.key === idempotencyKey)) {
          return { kind: 'duplicate' as const, member: members[idx] };
        }
        const current = members[idx];
        const nextPoints = Math.max(0, current.points + delta);
        const appliedDelta = nextPoints - current.points;
        const nextLifetime = Math.max(0, current.lifetimePoints + (appliedDelta > 0 ? appliedDelta : 0));
        const now = Date.now();
        const updated: ServerMemberRecord = {
          ...current,
          points: nextPoints,
          lifetimePoints: nextLifetime,
          tier: computeTier(nextLifetime),
          updatedAt: now,
        };
        members[idx] = updated;
        await writeMembers(members);
        const nextKeys = [
          { key: idempotencyKey, memberId: id, delta: appliedDelta, at: now },
          ...(Array.isArray(usedKeys) ? usedKeys : []),
        ].slice(0, 2000);
        await writeJsonAtomic(POINT_ADJUSTMENTS_FILE, nextKeys);
        return { kind: 'updated' as const, member: updated };
      }

      const current = members[idx];
      const nextPoints = Math.max(0, current.points + delta);
      const appliedDelta = nextPoints - current.points;
      const nextLifetime = Math.max(0, current.lifetimePoints + (appliedDelta > 0 ? appliedDelta : 0));
      const updated: ServerMemberRecord = {
        ...current,
        points: nextPoints,
        lifetimePoints: nextLifetime,
        tier: computeTier(nextLifetime),
        updatedAt: Date.now(),
      };
      members[idx] = updated;
      await writeMembers(members);
      return { kind: 'updated' as const, member: updated };
    });

    if (result.kind === 'not_found') {
      res.status(404).json({ error: 'Member tidak ditemukan.' });
      return;
    }

    if (result.kind === 'updated') {
      broadcastLiveEvent('members:updated', {
        action: 'points_adjusted',
        id: result.member.id,
        memberCode: result.member.memberCode,
        points: result.member.points,
        tier: result.member.tier,
      });
    }

    res.json({
      member: sanitizeMember(result.member),
      ...(result.kind === 'duplicate' ? { duplicate: true } : {}),
    });
  });
}
