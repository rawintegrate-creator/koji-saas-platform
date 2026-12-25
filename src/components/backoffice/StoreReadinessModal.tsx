import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Store,
  X,
} from 'lucide-react';

export interface ReadinessCheckItem {
  id: string;
  label: string;
  detail: string;
  done: boolean;
  actionLabel?: string;
  onAction?: () => void;
}

interface StoreReadinessModalProps {
  open: boolean;
  mode: 'open' | 'close';
  busy?: boolean;
  checks: ReadinessCheckItem[];
  onClose: () => void;
  onConfirm: () => void;
}

export const StoreReadinessModal: React.FC<StoreReadinessModalProps> = ({
  open,
  mode,
  busy = false,
  checks,
  onClose,
  onConfirm,
}) => {
  if (!open) return null;

  const isOpening = mode === 'open';
  const doneCount = checks.filter((c) => c.done).length;
  const allReady = doneCount === checks.length;
  const pendingCount = checks.length - doneCount;

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/55 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={isOpening ? 'Checklist Buka Toko' : 'Checklist Tutup Toko'}
    >
      <div className="bg-white border border-neutral-200 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-200 bg-[#F7F6F2] flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span
              className={`w-9 h-9 rounded-xl inline-flex items-center justify-center shrink-0 ${
                isOpening ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
              }`}
            >
              <ClipboardCheck className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[#14261C] m-0">
                {isOpening ? 'Checklist Buka Toko' : 'Checklist Tutup Toko'}
              </h2>
              <p className="text-xs text-neutral-600 m-0 mt-0.5">
                {isOpening
                  ? 'Pastikan kesiapan operasional sebelum membuka Koji Space untuk pelanggan.'
                  : 'Periksa penutupan shift, stok, dan kebersihan sebelum menandai toko tutup.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="w-9 h-9 rounded-lg hover:bg-neutral-200/70 inline-flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3 max-h-[60vh] overflow-y-auto">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-neutral-600">
              Progres kesiapan hari ini
            </span>
            <span
              className={`font-mono tabular-nums ${
                allReady ? 'text-emerald-700' : 'text-[#C2410C]'
              }`}
            >
              {doneCount}/{checks.length} selesai
            </span>
          </div>

          <div className="w-full h-2 rounded-full bg-neutral-200 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                allReady ? 'bg-emerald-600' : 'bg-[#EA580C]'
              }`}
              style={{
                width: `${checks.length ? Math.round((doneCount / checks.length) * 100) : 0}%`,
              }}
            />
          </div>

          <div className="space-y-2 pt-1">
            {checks.map((item) => (
              <div
                key={item.id}
                className={`rounded-xl border p-3 flex items-start justify-between gap-3 ${
                  item.done
                    ? 'bg-emerald-50/50 border-emerald-200/80'
                    : 'bg-amber-50/40 border-amber-200'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  {item.done ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#14261C]">{item.label}</div>
                    <div className="text-[11px] text-neutral-600 mt-0.5">{item.detail}</div>
                  </div>
                </div>
                {item.actionLabel && item.onAction && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      item.onAction?.();
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-100 text-[11px] font-semibold text-[#14261C] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>{item.actionLabel}</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {!allReady && (
            <div className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              Masih ada <b>{pendingCount} poin</b> yang belum selesai. Anda tetap dapat{' '}
              {isOpening ? 'membuka' : 'menutup'} toko sekarang jika diperlukan oleh kondisi
              lapangan.
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-neutral-200 bg-neutral-50 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-xl border border-neutral-300 bg-white hover:bg-neutral-100 text-xs font-semibold text-[#14261C] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`min-h-[40px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
              isOpening
                ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                : 'bg-[#14261C] hover:bg-[#233D2B] text-[#F7F6F2]'
            }`}
          >
            <Store className="w-3.5 h-3.5" />
            <span>
              {busy
                ? 'Memproses...'
                : isOpening
                ? allReady
                  ? 'Buka Toko Sekarang'
                  : 'Tetap Buka Toko'
                : allReady
                ? 'Tutup Toko Sekarang'
                : 'Tetap Tutup Toko'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
