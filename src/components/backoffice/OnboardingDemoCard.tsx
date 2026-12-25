import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Database,
  Loader2,
  Trash2,
} from 'lucide-react';
import { erpApi } from '../../services/erpService';

interface SetupStep {
  id: string;
  label: string;
  done: boolean;
  actionLabel?: string;
  onAction?: () => void;
}

interface OnboardingDemoCardProps {
  hasDemoData: boolean;
  steps: SetupStep[];
  resolveBearer: () => Promise<string | null>;
  onRefreshAll: () => void;
  onToast: (msg: string) => void;
  compact?: boolean;
}

export const OnboardingDemoCard: React.FC<OnboardingDemoCardProps> = ({
  hasDemoData,
  steps,
  resolveBearer,
  onRefreshAll,
  onToast,
  compact = false,
}) => {
  const [busy, setBusy] = useState<'seed' | 'clear' | null>(null);
  const doneCount = steps.filter((s) => s.done).length;
  const allDone = steps.length > 0 && doneCount === steps.length;

  const handleSeed = async () => {
    if (busy) return;
    setBusy('seed');
    try {
      const res = await erpApi.seedDemoData(await resolveBearer());
      onToast(res.message || 'Data demo operasional berhasil dimuat.');
      onRefreshAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memuat data demo.');
    } finally {
      setBusy(null);
    }
  };

  const handleClear = async () => {
    if (busy) return;
    setBusy('clear');
    try {
      const res = await erpApi.clearDemoData(await resolveBearer());
      onToast(res.message || 'Seluruh data demo berhasil dihapus.');
      onRefreshAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menghapus data demo.');
    } finally {
      setBusy(null);
    }
  };

  if (compact) {
    return (
      <div className="bg-white border border-neutral-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <div className="text-sm font-bold text-[#14261C] inline-flex items-center gap-2">
            <Database className="w-4 h-4 text-[#EA580C]" />
            <span>Data Demo Operasional</span>
          </div>
          <p className="text-xs text-neutral-600 m-0">
            {hasDemoData
              ? 'Data demo sedang aktif. Hapus kapan saja sebelum operasional asli berjalan — data asli dan akun tetap aman.'
              : 'Muat contoh stok, supplier, PO, shift, absensi foto, dan kas untuk mencoba seluruh alur Koji Space.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!hasDemoData ? (
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => void handleSeed()}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-[#EA580C] hover:bg-[#D44D06] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              {busy === 'seed' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Muat Data Demo</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => void handleClear()}
              className="min-h-[40px] px-4 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 disabled:opacity-50 text-red-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              {busy === 'clear' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
              <span>Hapus Data Demo</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // Hide full onboarding banner once setup is complete and no demo data is left
  if (allDone && !hasDemoData) return null;

  return (
    <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="text-xs text-neutral-500 font-medium">
            {hasDemoData ? 'Mode Simulasi Aktif · Data Demo' : `Panduan Setup Awal · ${doneCount}/${steps.length} selesai`}
          </div>
          <h2 className="font-bold text-base text-[#14261C] m-0">
            {hasDemoData ? 'Koji Space sedang memakai data demo operasional' : 'Siapkan Koji Space dalam beberapa langkah'}
          </h2>
          <p className="text-xs text-neutral-600 m-0 max-w-2xl">
            {hasDemoData
              ? 'Semua item demo diberi penanda khusus agar dapat dibersihkan dalam satu klik tanpa menghapus akun, pengaturan, atau transaksi asli.'
              : 'Lengkapi setup dasar outlet atau muat data demo satu klik untuk melihat stok menipis, audit selisih, jadwal shift, dan ringkasan notifikasi bekerja langsung.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!hasDemoData ? (
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => void handleSeed()}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-[#EA580C] hover:bg-[#D44D06] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {busy === 'seed' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Database className="w-3.5 h-3.5" />}
              <span>Muat Data Demo</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => void handleClear()}
              className="min-h-[40px] px-4 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 disabled:opacity-50 text-red-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {busy === 'clear' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
              <span>Hapus Data Demo</span>
            </button>
          )}
        </div>
      </div>

      {!allDone && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1 border-t border-neutral-100">
          {steps.map((step) => (
            <div
              key={step.id}
              className="flex items-center justify-between gap-2 py-2 px-3 rounded-lg bg-[#F7F6F2]/70"
            >
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2
                  className={`w-4 h-4 shrink-0 ${
                    step.done ? 'text-emerald-700' : 'text-neutral-300'
                  }`}
                />
                <span
                  className={`text-xs truncate ${
                    step.done ? 'text-neutral-500 line-through' : 'font-semibold text-[#14261C]'
                  }`}
                >
                  {step.label}
                </span>
              </div>
              {!step.done && step.actionLabel && step.onAction && (
                <button
                  type="button"
                  onClick={step.onAction}
                  className="text-xs font-semibold text-[#EA580C] hover:underline inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{step.actionLabel}</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
