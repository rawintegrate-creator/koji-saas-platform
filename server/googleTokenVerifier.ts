import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export interface VerifiedGoogleIdentity {
  uid: string;
  email: string;
  emailNormalized: string;
  emailVerified: boolean;
  name: string;
  picture?: string;
  provider: 'google.com';
  iat: number;
  exp: number;
  authTime?: number;
}

export class GoogleTokenVerificationError extends Error {
  code:
    | 'TOKEN_MISSING'
    | 'TOKEN_MALFORMED'
    | 'TOKEN_EXPIRED'
    | 'TOKEN_NOT_YET_VALID'
    | 'TOKEN_INVALID_SIGNATURE'
    | 'TOKEN_INVALID_ISSUER'
    | 'TOKEN_INVALID_AUDIENCE'
    | 'TOKEN_INVALID_PROVIDER'
    | 'TOKEN_EMAIL_UNVERIFIED'
    | 'TOKEN_CONFIG_ERROR'
    | 'TOKEN_CERT_UNAVAILABLE';
  status: number;

  constructor(
    message: string,
    code: GoogleTokenVerificationError['code'],
    status = 401
  ) {
    super(message);
    this.name = 'GoogleTokenVerificationError';
    this.code = code;
    this.status = status;
  }
}

const GOOGLE_SECURETOKEN_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const CLOCK_SKEW_SECONDS = 60;
const DEFAULT_CACHE_TTL_MS = 60 * 60 * 1000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface JwtHeader {
  alg?: unknown;
  kid?: unknown;
  typ?: unknown;
}

interface FirebaseJwtPayload {
  iss?: unknown;
  aud?: unknown;
  sub?: unknown;
  user_id?: unknown;
  iat?: unknown;
  exp?: unknown;
  auth_time?: unknown;
  email?: unknown;
  email_verified?: unknown;
  name?: unknown;
  picture?: unknown;
  firebase?: {
    sign_in_provider?: unknown;
  };
}

let cachedProjectId: string | null = null;
let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

export async function getConfiguredFirebaseProjectId(rootDir: string): Promise<string> {
  const envProject = (process.env.FIREBASE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || '').trim();
  if (envProject) return envProject;
  if (cachedProjectId) return cachedProjectId;

  const configPath = path.resolve(rootDir, 'src', 'firebase-applet-config.json');
  try {
    const raw = await fs.readFile(configPath, 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    const projectId = String(parsed.projectId || '').trim();
    if (projectId) {
      cachedProjectId = projectId;
      return projectId;
    }
  } catch {
    // fall through
  }
  throw new GoogleTokenVerificationError(
    'Firebase projectId belum terkonfigurasi di server.',
    'TOKEN_CONFIG_ERROR',
    500
  );
}

function parseMaxAgeMs(cacheControl: string | null): number {
  if (!cacheControl) return DEFAULT_CACHE_TTL_MS;
  const match = cacheControl.match(/max-age=(\d+)/i);
  if (!match) return DEFAULT_CACHE_TTL_MS;
  const seconds = Number(match[1]);
  if (!Number.isFinite(seconds) || seconds <= 0) return DEFAULT_CACHE_TTL_MS;
  return Math.min(24 * 60 * 60 * 1000, Math.max(60 * 1000, seconds * 1000));
}

async function fetchGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && cachedCerts && now < cachedCerts.expiresAt) {
    return cachedCerts.certs;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(GOOGLE_SECURETOKEN_CERTS_URL, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    const json = (await resp.json()) as Record<string, unknown>;
    const certs: Record<string, string> = {};
    for (const [k, v] of Object.entries(json || {})) {
      if (typeof v === 'string' && v.includes('BEGIN CERTIFICATE')) {
        certs[k] = v;
      }
    }
    if (Object.keys(certs).length === 0) {
      throw new Error('Empty certificate map');
    }
    cachedCerts = {
      certs,
      expiresAt: now + parseMaxAgeMs(resp.headers.get('cache-control')),
    };
    return certs;
  } catch {
    if (cachedCerts) return cachedCerts.certs;
    throw new GoogleTokenVerificationError(
      'Gagal memuat sertifikat publik Google untuk verifikasi identitas.',
      'TOKEN_CERT_UNAVAILABLE',
      401
    );
  } finally {
    clearTimeout(timeout);
  }
}

function decodeBase64UrlJson<T>(segment: string): T {
  try {
    const raw = Buffer.from(segment, 'base64url').toString('utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Not object');
    }
    return parsed as T;
  } catch {
    throw new GoogleTokenVerificationError(
      'Format token autentikasi Google tidak valid.',
      'TOKEN_MALFORMED',
      401
    );
  }
}

export interface VerifyGoogleTokenOptions {
  projectId: string;
  nowSec?: number;
  getCerts?: (forceRefresh: boolean) => Promise<Record<string, string>>;
}

export async function verifyGoogleFirebaseIdToken(
  rawToken: string,
  options: VerifyGoogleTokenOptions
): Promise<VerifiedGoogleIdentity> {
  const token = String(rawToken || '').trim();
  if (!token) {
    throw new GoogleTokenVerificationError(
      'Autentikasi Akun Google diperlukan. Silakan klik CONTINUE WITH GOOGLE.',
      'TOKEN_MISSING',
      401
    );
  }

  const parts = token.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new GoogleTokenVerificationError(
      'Token autentikasi Google tidak valid atau tidak lengkap.',
      'TOKEN_MALFORMED',
      401
    );
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<JwtHeader>(headerB64);
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid.trim()) {
    throw new GoogleTokenVerificationError(
      'Algoritma atau key ID token Google tidak valid.',
      'TOKEN_INVALID_SIGNATURE',
      401
    );
  }

  const certsLoader = options.getCerts || fetchGooglePublicCerts;
  let certs = await certsLoader(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    certs = await certsLoader(true);
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw new GoogleTokenVerificationError(
      'Sertifikat tanda tangan token Google tidak dikenali.',
      'TOKEN_INVALID_SIGNATURE',
      401
    );
  }

  let signatureValid = false;
  try {
    const signatureBuf = Buffer.from(signatureB64, 'base64url');
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    signatureValid = verifier.verify(certPem, signatureBuf);
  } catch {
    signatureValid = false;
  }
  if (!signatureValid) {
    throw new GoogleTokenVerificationError(
      'Tanda tangan kriptografis token Google tidak valid.',
      'TOKEN_INVALID_SIGNATURE',
      401
    );
  }

  const payload = decodeBase64UrlJson<FirebaseJwtPayload>(payloadB64);
  const nowSec = typeof options.nowSec === 'number' ? options.nowSec : Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${options.projectId}`;

  if (payload.iss !== expectedIssuer) {
    throw new GoogleTokenVerificationError(
      'Penerbit (issuer) token Google tidak sesuai dengan KOJI SPACE.',
      'TOKEN_INVALID_ISSUER',
      401
    );
  }

  if (payload.aud !== options.projectId) {
    throw new GoogleTokenVerificationError(
      'Audiens (audience) token Google tidak sesuai dengan KOJI SPACE.',
      'TOKEN_INVALID_AUDIENCE',
      401
    );
  }

  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
    throw new GoogleTokenVerificationError(
      'Token Google tidak memiliki waktu kedaluwarsa yang valid.',
      'TOKEN_MALFORMED',
      401
    );
  }
  if (nowSec >= payload.exp) {
    throw new GoogleTokenVerificationError(
      'Sesi Google telah kedaluwarsa. Silakan klik CONTINUE WITH GOOGLE kembali.',
      'TOKEN_EXPIRED',
      401
    );
  }

  if (typeof payload.iat !== 'number' || !Number.isFinite(payload.iat) || payload.iat > nowSec + CLOCK_SKEW_SECONDS) {
    throw new GoogleTokenVerificationError(
      'Waktu penerbitan token Google tidak valid.',
      'TOKEN_NOT_YET_VALID',
      401
    );
  }

  if (
    payload.auth_time !== undefined &&
    (typeof payload.auth_time !== 'number' || !Number.isFinite(payload.auth_time) || payload.auth_time > nowSec + CLOCK_SKEW_SECONDS)
  ) {
    throw new GoogleTokenVerificationError(
      'Waktu autentikasi token Google tidak valid.',
      'TOKEN_NOT_YET_VALID',
      401
    );
  }

  const uid = typeof payload.sub === 'string' ? payload.sub.trim() : '';
  if (!uid || uid.length > 128) {
    throw new GoogleTokenVerificationError(
      'Identitas pengguna (sub) pada token Google tidak valid.',
      'TOKEN_MALFORMED',
      401
    );
  }
  if (typeof payload.user_id === 'string' && payload.user_id.trim() && payload.user_id.trim() !== uid) {
    throw new GoogleTokenVerificationError(
      'Ketidakcocokan identitas user_id dan sub pada token Google.',
      'TOKEN_MALFORMED',
      401
    );
  }

  const signInProvider = payload.firebase?.sign_in_provider;
  if (signInProvider !== 'google.com') {
    throw new GoogleTokenVerificationError(
      'Akses member hanya diizinkan menggunakan Akun Google terverifikasi.',
      'TOKEN_INVALID_PROVIDER',
      401
    );
  }

  const email = typeof payload.email === 'string' ? payload.email.trim() : '';
  const emailNormalized = email.toLowerCase();
  if (!emailNormalized || !EMAIL_RE.test(emailNormalized) || payload.email_verified !== true) {
    throw new GoogleTokenVerificationError(
      'Alamat email pada Akun Google wajib terverifikasi.',
      'TOKEN_EMAIL_UNVERIFIED',
      401
    );
  }

  const name =
    typeof payload.name === 'string' && payload.name.trim()
      ? payload.name.trim().slice(0, 80)
      : emailNormalized.split('@')[0].slice(0, 80);

  return {
    uid,
    email,
    emailNormalized,
    emailVerified: true,
    name,
    picture: typeof payload.picture === 'string' ? payload.picture.slice(0, 500) : undefined,
    provider: 'google.com',
    iat: payload.iat,
    exp: payload.exp,
    authTime: typeof payload.auth_time === 'number' ? payload.auth_time : undefined,
  };
}
