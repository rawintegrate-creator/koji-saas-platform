export function isPopupDismissal(err: unknown): boolean {
  const code = String((err as { code?: string })?.code || '').toLowerCase();
  return (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request'
  );
}

export function isUnauthorizedDomainError(err: unknown): boolean {
  const code = String((err as { code?: string })?.code || '').toLowerCase();
  const msg = String((err as { message?: string })?.message || '').toLowerCase();
  return code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain');
}

export function getCurrentAuthDomain(): string {
  if (typeof window === 'undefined') return '';
  return window.location.hostname || '';
}

export function validateFirebaseRuntimeConfig(cfg: {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  appId?: string;
}): { ok: boolean; missing: string[] } {
  const required: Array<keyof typeof cfg> = ['apiKey', 'authDomain', 'projectId', 'appId'];
  const missing = required.filter((k) => !String(cfg[k] || '').trim());
  return { ok: missing.length === 0, missing };
}

/**
 * Safe relative returnUrl guard to prevent open redirects after auth.
 */
export function sanitizeReturnUrl(raw?: string | null, fallback = '/'): string {
  if (!raw) return fallback;
  const trimmed = String(raw).trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }
  return trimmed;
}

/**
 * Only popup-blocking / unsupported browser errors should fall back to
 * full-page redirect. NEVER redirect on auth/unauthorized-domain or user
 * dismissal, because redirecting loops back with the same error.
 */
export function shouldFallbackToRedirect(err: unknown): boolean {
  if (isPopupDismissal(err) || isUnauthorizedDomainError(err)) return false;
  const code = String((err as { code?: string })?.code || '').toLowerCase();
  return (
    code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-supported-in-this-browser'
  );
}

export function describeAuthFailure(err: unknown): string {
  const code = String((err as { code?: string })?.code || '').toLowerCase();
  const message = String((err as { message?: string })?.message || '');
  const host = getCurrentAuthDomain() || 'domain ini';

  if (isUnauthorizedDomainError(err)) {
    return `Domain "${host}" belum terdaftar di Authorized Domains Firebase Auth. Tambahkan "${host}" di Firebase Console > Authentication > Settings > Authorized domains.`;
  }
  if (code === 'auth/popup-blocked') {
    return 'Popup login diblokir browser. Lanjutkan lewat halaman Google atau izinkan popup untuk situs ini lalu coba lagi.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Gagal menghubungi layanan Firebase Auth karena koneksi jaringan. Periksa internet Anda lalu coba lagi.';
  }
  if (code === 'auth/cancelled-popup-request' || code === 'auth/popup-closed-by-user') {
    return 'Jendela login Google ditutup sebelum selesai.';
  }
  if (code === 'auth/invalid-api-key' || code === 'auth/configuration-not-found') {
    return 'Konfigurasi Firebase Auth tidak lengkap atau tidak valid. Hubungi admin platform.';
  }
  return message || 'Gagal masuk dengan Google Auth.';
}
