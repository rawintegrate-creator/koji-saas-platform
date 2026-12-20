export function isPopupDismissal(err: unknown): boolean {
  const code = String((err as { code?: string })?.code || '').toLowerCase();
  return (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request'
  );
}

export function describeAuthFailure(err: unknown): string {
  const code = String((err as { code?: string })?.code || '').toLowerCase();
  const message = String((err as { message?: string })?.message || '');

  if (code === 'auth/popup-blocked') {
    return 'Popup login diblokir browser. Izinkan popup atau gunakan Mode Preview Operasional.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Domain preview belum terdaftar di Authorized Domains Firebase Auth. Gunakan Mode Preview Operasional atau tambahkan domain di Firebase Console.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Gagal menghubungi layanan Firebase Auth karena koneksi jaringan.';
  }
  if (isPopupDismissal(err)) {
    return 'Jendela login ditutup sebelum selesai.';
  }
  return message || 'Gagal masuk dengan Google Auth.';
}
