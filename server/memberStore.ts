import crypto from 'node:crypto';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import { broadcastLiveEvent } from './liveHub';
import { readJsonSafe, writeJsonAtomic } from './opsStore';
import type { ResolvedStaffCaller } from './staffAuth';

export type MemberTier = 'Seed' | 'Brew' | 'Roast' | 'Reserve';
export type MemberAuthMethod = 'google' | 'gmail' | 'whatsapp' | 'staff';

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

interface MemberTokenPayload {
  sub: string;
  memberCode: string;
  iat: number;
  exp: number;
}

const MEMBER_COOKIE_NAME = 'koji_member_session';
const MEMBER_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const WELCOME_BONUS_POINTS = 10;
const EPHEMERAL_MEMBER_SECRET = crypto.randomBytes(32).toString('hex');

function getMemberSessionSecret(): string {
  return (
    (process.env.MEMBER_SESSION_SECRET || '').trim() ||
    (process.env.STAFF_SESSION_SECRET || '').trim() ||
    EPHEMERAL_MEMBER_SECRET
  );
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
    if (!parsed || typeof parsed.sub !== 'string' || typeof parsed.exp !== 'number') {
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
  return verifyMemberToken(token);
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

export function registerMemberStoreRoutes(
  app: Express,
  rootDir: string,
  resolveStaffCaller: (req: Request) => Promise<ResolvedStaffCaller | null>,
  verifyStaffCsrf: (req: Request) => boolean
): void {
  const MEMBERS_FILE = path.resolve(rootDir, 'data', 'members.json');

  async function readMembers(): Promise<ServerMemberRecord[]> {
    const data = await readJsonSafe<ServerMemberRecord[]>(MEMBERS_FILE, []);
    return Array.isArray(data) ? data : [];
  }

  async function writeMembers(list: ServerMemberRecord[]): Promise<void> {
    await writeJsonAtomic(MEMBERS_FILE, list);
  }

  function resolveMemberFromCookie(req: Request): MemberTokenPayload | null {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[MEMBER_COOKIE_NAME] || '';
    if (!token) return null;
    return verifyMemberToken(token);
  }

  // Public 3-step member signup (name + WhatsApp + optional Google/Gmail + acceptedTerms)
  app.post('/api/members/register', async (req: Request, res: Response) => {
    if (!verifyMemberCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }

    const name = String(req.body?.name || '').trim().slice(0, 80);
    const rawPhone = String(req.body?.phone || '').trim();
    const phoneNormalized = normalizePhoneDigits(rawPhone);
    const emailNormalized = normalizeEmail(req.body?.email);
    const acceptedTerms = req.body?.acceptedTerms === true;
    const marketingConsent = Boolean(req.body?.marketingConsent);
    const rawAuthMethod = String(req.body?.authMethod || 'whatsapp').trim();
    const authMethod: MemberAuthMethod =
      rawAuthMethod === 'google' || rawAuthMethod === 'gmail' ? rawAuthMethod : 'whatsapp';
    const firebaseUid =
      typeof req.body?.firebaseUid === 'string' && req.body.firebaseUid.trim()
        ? req.body.firebaseUid.trim().slice(0, 128)
        : undefined;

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
    if (phoneNormalized.length < 10 || phoneNormalized.length > 15) {
      res.status(400).json({
        error: 'Masukkan nomor WhatsApp yang valid (contoh: 081234567890).',
      });
      return;
    }
    if (emailNormalized && !isValidEmail(emailNormalized)) {
      res.status(400).json({ error: 'Format alamat Gmail / email tidak valid.' });
      return;
    }

    const members = await readMembers();
    const now = Date.now();
    const existingIdx = members.findIndex(
      (m) =>
        m.phoneNormalized === phoneNormalized ||
        (Boolean(emailNormalized) && m.emailNormalized === emailNormalized)
    );

    if (existingIdx !== -1) {
      const existing = members[existingIdx];
      const updated: ServerMemberRecord = {
        ...existing,
        name: name || existing.name,
        email: emailNormalized || existing.email,
        emailNormalized: emailNormalized || existing.emailNormalized,
        firebaseUid: firebaseUid || existing.firebaseUid,
        marketingConsent: marketingConsent || existing.marketingConsent,
        acceptedTerms: true,
        acceptedTermsAt: existing.acceptedTermsAt || now,
        updatedAt: now,
      };
      members[existingIdx] = updated;
      await writeMembers(members);

      const token = signMemberToken({
        sub: updated.id,
        memberCode: updated.memberCode,
        iat: now,
        exp: now + MEMBER_TOKEN_TTL_MS,
      });
      setMemberSessionCookie(req, res, token);
      broadcastLiveEvent('members:updated', { action: 'updated', id: updated.id });
      res.status(200).json({
        member: sanitizeMember(updated),
        alreadyExists: true,
        bonusAwarded: 0,
      });
      return;
    }

    const memberCode = generateMemberCode(members);
    const record: ServerMemberRecord = {
      id: `mem-${crypto.randomBytes(6).toString('hex')}`,
      memberCode,
      name,
      phone: formatDisplayPhone(rawPhone, phoneNormalized),
      phoneNormalized,
      email: emailNormalized,
      emailNormalized,
      authMethod,
      firebaseUid,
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

    const next = [record, ...members];
    await writeMembers(next);

    const token = signMemberToken({
      sub: record.id,
      memberCode: record.memberCode,
      iat: now,
      exp: now + MEMBER_TOKEN_TTL_MS,
    });
    setMemberSessionCookie(req, res, token);
    broadcastLiveEvent('members:updated', { action: 'registered', id: record.id });
    res.status(201).json({
      member: sanitizeMember(record),
      alreadyExists: false,
      bonusAwarded: WELCOME_BONUS_POINTS,
    });
  });

  // Member lookup login via Google/Gmail or WhatsApp
  app.post('/api/members/login', async (req: Request, res: Response) => {
    const rawIdentifier = String(
      req.body?.identifier || req.body?.email || req.body?.phone || ''
    ).trim();
    const firebaseUid = String(req.body?.firebaseUid || '').trim();
    const phoneNorm = normalizePhoneDigits(rawIdentifier);
    const emailNorm = rawIdentifier.includes('@') ? normalizeEmail(rawIdentifier) : '';

    if (!firebaseUid && !emailNorm && phoneNorm.length < 9) {
      res.status(400).json({ error: 'Masukkan nomor WhatsApp atau alamat Gmail yang terdaftar.' });
      return;
    }

    const members = await readMembers();
    const matched = members.find(
      (m) =>
        (firebaseUid && m.firebaseUid === firebaseUid) ||
        (emailNorm && m.emailNormalized === emailNorm) ||
        (!emailNorm && phoneNorm.length >= 9 && m.phoneNormalized === phoneNorm)
    );

    if (!matched) {
      res.status(404).json({
        error: 'Akun belum terdaftar sebagai member Koji People. Yuk daftar 10 detik dan dapat +10 Poin!',
        code: 'MEMBER_NOT_FOUND',
      });
      return;
    }

    const now = Date.now();
    const token = signMemberToken({
      sub: matched.id,
      memberCode: matched.memberCode,
      iat: now,
      exp: now + MEMBER_TOKEN_TTL_MS,
    });
    setMemberSessionCookie(req, res, token);
    res.json({ member: sanitizeMember(matched) });
  });

  // Restore current logged-in member from HttpOnly cookie
  app.get('/api/members/me', async (req: Request, res: Response) => {
    const payload = resolveMemberFromCookie(req);
    if (!payload) {
      res.status(401).json({ error: 'Belum ada sesi member aktif.' });
      return;
    }
    const members = await readMembers();
    const matched = members.find((m) => m.id === payload.sub);
    if (!matched) {
      clearMemberSessionCookie(req, res);
      res.status(401).json({ error: 'Sesi member tidak ditemukan.' });
      return;
    }
    res.json({ member: sanitizeMember(matched) });
  });

  // Logout member cookie
  app.post('/api/members/logout', (req: Request, res: Response) => {
    if (!verifyMemberCsrf(req)) {
      res.status(403).json({ error: 'Permintaan tidak valid.' });
      return;
    }
    clearMemberSessionCookie(req, res);
    res.json({ ok: true });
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

  // Staff-only manual member creation from Back Office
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

    const members = await readMembers();
    const duplicate = members.find(
      (m) =>
        (Boolean(phoneNormalized) && m.phoneNormalized === phoneNormalized) ||
        (Boolean(emailNormalized) && m.emailNormalized === emailNormalized)
    );
    if (duplicate) {
      res.status(409).json({
        error: `Nomor atau email ini sudah terdaftar atas nama ${duplicate.name} (${duplicate.memberCode}).`,
      });
      return;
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
    broadcastLiveEvent('members:updated', { action: 'admin_created', id: record.id });
    res.status(201).json({ member: sanitizeMember(record) });
  });

  // Staff-only member points adjustment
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
    if (!id || !Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 5000) {
      res.status(400).json({ error: 'Nilai perubahan poin harus bilangan bulat antara -5000 hingga 5000.' });
      return;
    }

    const members = await readMembers();
    const idx = members.findIndex((m) => m.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Member tidak ditemukan.' });
      return;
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
    broadcastLiveEvent('members:updated', {
      action: 'points_adjusted',
      id: updated.id,
      memberCode: updated.memberCode,
      points: updated.points,
      tier: updated.tier,
    });
    res.json({ member: sanitizeMember(updated) });
  });
}
