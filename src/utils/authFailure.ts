export function isPopupDismissal(err: unknown): boolean {
  const code = String((err as { code?: string })?.code || '').toLowerCase();
  return (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request'
  );
}

/**
 * Popup diblokir (atau domain belum terdaftar untuk popup) -> Firebase mendukung
 * fallback full-page redirect. dipakai pemanggil untuk lanjut otomatis via
 * signInWithRedirect, bukan menampilkan peringatan mati.
 */
export function shouldFallbackToRedirect(err: unknown): boolean {
  const code = String((err as { code?: string })?.code || '').toLowerCase();
  return (
    code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-supported-in-this-browser' ||
    code === 'auth/unauthorized-domain' ||
    isPopupDismissal(err)
  );
}

export function describeAuthFailure(err: unknown): string {
  const code = String((err as { code?: string })?.code || '').toLowerCase();
  const message = String((err as { message?: string })?.message || '');

  if (code === 'auth/popup-blocked') {
    return 'Popup login diblokir browser. Kita lanjutkan lewat halaman Google otomatis — jika masih gagal, izinkan popup lalu coba lagi.';
  }
  if (code === 'auth/unauthorized-domain') {
    return `Domain ${typeof window !== 'undefined' ? window.location.hostname : 'situs ini'} belum terdaftar di Authorized Domains Firebase Auth. Tambahkan domain tersebut di Firebase Console > Authentication > Settings.`;
  }
  if (code === 'auth/network-request-failed') {
    return 'Gagal menghubungi layanan Firebase Auth karena koneksi jaringan.';
  }
  if (isPopupDismissal(err)) {
    return 'Jendela login ditutup sebelum selesai.';
  }
  return message || 'Gagal masuk dengan Google Auth.';
}
