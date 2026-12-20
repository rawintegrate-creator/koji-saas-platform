export interface FirestoreFailureInfo {
  code: string;
  message: string;
  isPermissionDenied: boolean;
}

export function describeFirestoreFailure(
  err: unknown,
  fallback = 'Operasi Firestore gagal'
): FirestoreFailureInfo {
  if (!err) {
    return { code: 'unknown', message: fallback, isPermissionDenied: false };
  }
  if (typeof err === 'string') {
    return { code: 'error', message: err || fallback, isPermissionDenied: false };
  }

  const maybeErr = err as { code?: string; message?: string };
  const code = String(maybeErr.code || 'unknown').toLowerCase();
  const rawMessage = String(maybeErr.message || '');
  const isPermissionDenied =
    code.includes('permission-denied') ||
    rawMessage.includes('Missing or insufficient permissions');

  if (isPermissionDenied) {
    return {
      code,
      isPermissionDenied: true,
      message:
        'Akses ditolak aturan keamanan Firestore (periksa akun staff/owner atau kelengkapan field wajib).',
    };
  }
  if (code.includes('unavailable') || rawMessage.toLowerCase().includes('offline')) {
    return {
      code,
      isPermissionDenied: false,
      message: 'Koneksi ke Firestore terputus atau offline. Coba lagi beberapa saat.',
    };
  }
  if (code.includes('failed-precondition')) {
    return {
      code,
      isPermissionDenied: false,
      message: 'Prasyarat data Firestore belum terpenuhi (indeks atau transaksi konflik).',
    };
  }
  if (code.includes('not-found')) {
    return {
      code,
      isPermissionDenied: false,
      message: 'Dokumen tidak ditemukan di database.',
    };
  }
  return {
    code,
    isPermissionDenied: false,
    message: rawMessage || fallback,
  };
}
