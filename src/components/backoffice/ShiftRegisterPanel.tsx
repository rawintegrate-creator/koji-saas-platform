import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Clock,
  Lock,
  Printer,
  RefreshCw,
  Unlock,
  X,
} from 'lucide-react';
import { formatIDR, formatKojiDateTime } from '../../data/kojiOpsData';
import {
  closeCashierShift,
  fetchShiftStatus,
  openCashierShift,
  recordShiftCashMovement,
  type ShiftRecord,
  type ShiftSummary,
} from '../../services/backofficeStoreService';

interface ShiftRegisterPanelProps {
  resolveBearer: () => Promise<string | null>;
  refreshKey?: number;
  canManage?: boolean;
  onToast: (msg: string) => void;
  compact?: boolean;
}

const FLOAT_PRESETS = [200000, 300000, 500000, 1000000];

export const ShiftRegisterPanel: React.FC<ShiftRegisterPanelProps> = ({
  resolveBearer,
  refreshKey = 0,
  canManage = true,
  onToast,
  compact = false,
}) => {
  const [activeShift, setActiveShift] = useState<ShiftRecord | null>(null);
  const [stats, setStats] = useState<ShiftSummary | null>(null);
  const [recentShifts, setRecentShifts] = useState<ShiftRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Open shift form
  const [showOpenModal, setShowOpenModal] = useState(false);
  const [openingCashInput, setOpeningCashInput] = useState('300000');

  // Cash movement modal
  const [showMoveModal, setShowMoveModal] = useState(false);
  const [moveType, setMoveType] = useState<'in' | 'out'>('out');
  const [moveAmountInput, setMoveAmountInput] = useState('');
  const [moveReason, setMoveReason] = useState('');

  // Close shift modal
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [actualCashInput, setActualCashInput] = useState('');
  const [closingNote, setClosingNote] = useState('');

  // Closed shift printable receipt modal
  const [closedPreview, setClosedPreview] = useState<ShiftRecord | null>(null);

  const loadShifts = useCallback(async () => {
    try {
      const bearer = await resolveBearer();
      const data = await fetchShiftStatus(bearer);
      setActiveShift(data.activeShift);
      setStats(data.activeShiftStats);
      setRecentShifts(data.recentShifts);
    } catch {
      // leave previous state intact
    } finally {
      setLoading(false);
    }
  }, [resolveBearer]);

  useEffect(() => {
    void loadShifts();
  }, [loadShifts, refreshKey]);

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Math.max(0, Math.round(Number(openingCashInput.replace(/\D+/g, '')) || 0));
    setBusy(true);
    try {
      const bearer = await resolveBearer();
      const res = await openCashierShift(amount, bearer);
      setActiveShift(res.activeShift);
      setStats(res.activeShiftStats);
      setShowOpenModal(false);
      onToast(`Shift ${res.activeShift.id} dibuka dengan modal ${formatIDR(amount)}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal membuka shift kasir.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShift) return;
    const amount = Math.max(0, Math.round(Number(moveAmountInput.replace(/\D+/g, '')) || 0));
    if (amount <= 0 || moveReason.trim().length < 2) {
      onToast('Isi nominal kas dan alasan singkat.');
      return;
    }
    setBusy(true);
    try {
      const bearer = await resolveBearer();
      const res = await recordShiftCashMovement(
        activeShift.id,
        { type: moveType, amount, reason: moveReason.trim() },
        bearer
      );
      setActiveShift(res.activeShift);
      setStats(res.activeShiftStats);
      setShowMoveModal(false);
      setMoveAmountInput('');
      setMoveReason('');
      onToast(
        moveType === 'in'
          ? `Kas masuk ${formatIDR(amount)} dicatat.`
          : `Kas keluar ${formatIDR(amount)} dicatat.`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mencatat arus kas.');
    } finally {
      setBusy(false);
    }
  };

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShift) return;
    const actualCash = Math.max(0, Math.round(Number(actualCashInput.replace(/\D+/g, '')) || 0));
    setBusy(true);
    try {
      const bearer = await resolveBearer();
      const closed = await closeCashierShift(
        activeShift.id,
        { actualCash, closingNote: closingNote.trim() },
        bearer
      );
      setActiveShift(null);
      setStats(null);
      setRecentShifts((prev) => [closed, ...prev].slice(0, 20));
      setShowCloseModal(false);
      setActualCashInput('');
      setClosingNote('');
      setClosedPreview(closed);
      onToast(`Shift ${closed.id} ditutup & disimpan.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menutup shift.');
    } finally {
      setBusy(false);
    }
  };

  const expectedCash = stats?.expectedCash ?? activeShift?.openingCash ?? 0;
  const typedActualCash =
    actualCashInput.trim() === ''
      ? null
      : Math.max(0, Math.round(Number(actualCashInput.replace(/\D+/g, '')) || 0));
  const liveDiscrepancy = typedActualCash === null ? null : typedActualCash - expectedCash;

  if (compact) {
    return (
      <>
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-white border border-[#14261C]/12 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Banknote className="w-4 h-4 text-[#14261C] shrink-0" />
            {activeShift ? (
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[#14261C]">
                <span className="font-bold">Shift Aktif</span>
                <span className="font-mono text-[#14261C]/60">{activeShift.id}</span>
                <span className="text-[#14261C]/40">·</span>
                <span>
                  Laci:{' '}
                  <strong className="font-mono tabular-nums">{formatIDR(expectedCash)}</strong>
                </span>
              </div>
            ) : (
              <span className="text-[#14261C]/70">
                {loading ? 'Memuat status shift...' : 'Shift kasir belum dibuka'}
              </span>
            )}
          </div>
          {canManage && (
            <div className="flex items-center gap-1.5">
              {activeShift ? (
                <>
                  <button
                    type="button"
                    onClick={() => setShowMoveModal(true)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#14261C]/15 bg-[#F7F6F2] hover:bg-[#ECEAE3] text-[#14261C] text-[11px] font-semibold cursor-pointer"
                  >
                    Kas +/-
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActualCashInput(String(expectedCash));
                      setShowCloseModal(true);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-[#14261C] hover:bg-[#1E3A2B] text-[#F7F6F2] text-[11px] font-semibold cursor-pointer"
                  >
                    Tutup Shift
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowOpenModal(true)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-[11px] font-semibold cursor-pointer"
                >
                  Buka Shift
                </button>
              )}
            </div>
          )}
        </div>
        {renderModals()}
      </>
    );
  }

  function renderModals() {
    return (
      <>
        {/* Open Shift Modal */}
        {showOpenModal && (
          <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
            <form
              onSubmit={handleOpenShift}
              className="w-full max-w-sm rounded-2xl bg-white border border-[#14261C]/15 p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#14261C] m-0">Buka Shift Kasir</h3>
                  <p className="text-[11px] text-[#14261C]/60 m-0 mt-0.5">
                    Masukkan modal awal uang tunai di laci kasir.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowOpenModal(false)}
                  className="p-1.5 rounded-lg hover:bg-neutral-100 cursor-pointer"
                >
                  <X className="w-4 h-4 text-[#14261C]" />
                </button>
              </div>
              <div className="space-y-2">
                <label className="block text-[11px] font-semibold text-[#14261C]/80">
                  Modal Awal (Rp)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={openingCashInput}
                  onChange={(e) => setOpeningCashInput(e.target.value.replace(/\D+/g, ''))}
                  placeholder="300000"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#14261C]/20 font-mono text-base font-bold text-[#14261C] focus:outline-none focus:border-[#14261C]"
                  autoFocus
                />
                <div className="grid grid-cols-4 gap-1.5">
                  {FLOAT_PRESETS.map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setOpeningCashInput(String(val))}
                      className="py-1.5 rounded-lg border border-[#14261C]/15 bg-[#F7F6F2] hover:bg-[#14261C] hover:text-[#F7F6F2] font-mono text-[11px] font-semibold text-[#14261C] cursor-pointer transition-colors"
                    >
                      {val / 1000}k
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-[#14261C] hover:bg-[#1E3A2B] text-[#F7F6F2] text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Membuka Shift...' : 'Konfirmasi Buka Shift'}
              </button>
            </form>
          </div>
        )}

        {/* Cash In / Out Modal */}
        {showMoveModal && activeShift && (
          <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
            <form
              onSubmit={handleAddMovement}
              className="w-full max-w-sm rounded-2xl bg-white border border-[#14261C]/15 p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#14261C] m-0">Catat Kas Masuk / Keluar</h3>
                  <p className="text-[11px] text-[#14261C]/60 m-0 mt-0.5">
                    Shift {activeShift.id} · otomatis terhitung di rekonsiliasi laci.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMoveModal(false)}
                  className="p-1.5 rounded-lg hover:bg-neutral-100 cursor-pointer"
                >
                  <X className="w-4 h-4 text-[#14261C]" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMoveType('out')}
                  className={`py-2 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    moveType === 'out'
                      ? 'bg-[#EA580C] text-white border-[#EA580C]'
                      : 'bg-[#F7F6F2] text-[#14261C] border-[#14261C]/15'
                  }`}
                >
                  <ArrowUpRight className="w-3.5 h-3.5" /> Kas Keluar
                </button>
                <button
                  type="button"
                  onClick={() => setMoveType('in')}
                  className={`py-2 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    moveType === 'in'
                      ? 'bg-[#14261C] text-[#F7F6F2] border-[#14261C]'
                      : 'bg-[#F7F6F2] text-[#14261C] border-[#14261C]/15'
                  }`}
                >
                  <ArrowDownLeft className="w-3.5 h-3.5" /> Kas Masuk
                </button>
              </div>
              <div className="space-y-1.5">
                <label className="block text-[11px] font-semibold text-[#14261C]/80">
                  Nominal (Rp)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={moveAmountInput}
                  onChange={(e) => setMoveAmountInput(e.target.value.replace(/\D+/g, ''))}
                  placeholder="25000"
                  className="w-full px-3.5 py-2 rounded-xl border border-[#14261C]/20 font-mono text-sm font-bold text-[#14261C] focus:outline-none focus:border-[#14261C]"
                  autoFocus
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-[11px] font-semibold text-[#14261C]/80">
                  Alasan / Keperluan
                </label>
                <input
                  type="text"
                  value={moveReason}
                  onChange={(e) => setMoveReason(e.target.value)}
                  placeholder="Contoh: Beli es batu / tambahan uang kembalian"
                  className="w-full px-3.5 py-2 rounded-xl border border-[#14261C]/20 text-xs text-[#14261C] focus:outline-none focus:border-[#14261C]"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-[#14261C] hover:bg-[#1E3A2B] text-[#F7F6F2] text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Menyimpan...' : 'Simpan Catatan Kas'}
              </button>
            </form>
          </div>
        )}

        {/* Close Shift Modal */}
        {showCloseModal && activeShift && (
          <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
            <form
              onSubmit={handleCloseShift}
              className="w-full max-w-md rounded-2xl bg-white border border-[#14261C]/15 p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#14261C] m-0">Tutup Shift & Rekonsiliasi</h3>
                  <p className="text-[11px] text-[#14261C]/60 m-0 mt-0.5">
                    Hitung uang fisik di laci lalu bandingkan dengan ekspektasi sistem.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCloseModal(false)}
                  className="p-1.5 rounded-lg hover:bg-neutral-100 cursor-pointer"
                >
                  <X className="w-4 h-4 text-[#14261C]" />
                </button>
              </div>
              <div className="rounded-xl bg-[#F7F6F2] border border-[#14261C]/10 p-3.5 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#14261C]/70">Modal Awal</span>
                  <span className="font-mono tabular-nums font-semibold">
                    {formatIDR(activeShift.openingCash)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#14261C]/70">Penjualan Tunai ({stats?.orderCount || 0} order)</span>
                  <span className="font-mono tabular-nums font-semibold">
                    +{formatIDR(stats?.cashSales || 0)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#14261C]/70">Kas Masuk / Keluar</span>
                  <span className="font-mono tabular-nums font-semibold">
                    +{formatIDR(stats?.cashInTotal || 0)} / -{formatIDR(stats?.cashOutTotal || 0)}
                  </span>
                </div>
                <div className="flex justify-between pt-1.5 border-t border-[#14261C]/12 text-[#14261C] font-bold">
                  <span>Ekspektasi Uang di Laci</span>
                  <span className="font-mono tabular-nums">{formatIDR(expectedCash)}</span>
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="block text-[11px] font-semibold text-[#14261C]/80">
                  Hasil Hitung Uang Fisik (Rp)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={actualCashInput}
                  onChange={(e) => setActualCashInput(e.target.value.replace(/\D+/g, ''))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#14261C]/20 font-mono text-base font-bold text-[#14261C] focus:outline-none focus:border-[#14261C]"
                  autoFocus
                />
                {liveDiscrepancy !== null && (
                  <div
                    className={`text-xs font-semibold flex justify-between px-3 py-1.5 rounded-lg ${
                      liveDiscrepancy === 0
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : liveDiscrepancy < 0
                        ? 'bg-red-50 text-red-700 border border-red-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    <span>
                      {liveDiscrepancy === 0
                        ? 'Kas Laci Pas'
                        : liveDiscrepancy < 0
                        ? 'Selisih Kurang'
                        : 'Selisih Lebih'}
                    </span>
                    <span className="font-mono tabular-nums">
                      {liveDiscrepancy > 0 ? '+' : ''}
                      {formatIDR(liveDiscrepancy)}
                    </span>
                  </div>
                )}
              </div>
              <div className="space-y-1.5">
                <label className="block text-[11px] font-semibold text-[#14261C]/80">
                  Catatan Penutupan (opsional)
                </label>
                <input
                  type="text"
                  value={closingNote}
                  onChange={(e) => setClosingNote(e.target.value)}
                  placeholder="Misal: Setor ke brankas pagi"
                  className="w-full px-3.5 py-2 rounded-xl border border-[#14261C]/20 text-xs text-[#14261C] focus:outline-none focus:border-[#14261C]"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Menutup Shift...' : 'Simpan & Tutup Shift'}
              </button>
            </form>
          </div>
        )}

        {/* Closed Shift Printable Summary Modal */}
        {closedPreview && (
          <div className="fixed inset-0 z-[135] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <div className="w-full max-w-sm rounded-2xl bg-white border border-[#14261C]/15 overflow-hidden shadow-2xl">
              <div className="no-print px-4 py-3 bg-[#F7F6F2] border-b border-[#14261C]/10 flex items-center justify-between">
                <span className="text-xs font-bold text-[#14261C]">Laporan Tutup Shift</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-3 py-1.5 rounded-lg bg-[#14261C] text-[#F7F6F2] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> Cetak
                  </button>
                  <button
                    type="button"
                    onClick={() => setClosedPreview(null)}
                    className="p-1.5 rounded-lg hover:bg-neutral-200 cursor-pointer"
                  >
                    <X className="w-4 h-4 text-[#14261C]" />
                  </button>
                </div>
              </div>
              <div className="p-5 font-mono text-xs text-[#14261C] space-y-2.5">
                <div className="text-center border-b border-dashed border-neutral-400 pb-2.5">
                  <div className="font-bold text-sm">KOJI SPACE · TUTUP SHIFT</div>
                  <div className="text-[11px] opacity-70">{closedPreview.id}</div>
                </div>
                <div className="space-y-1 text-[11px] border-b border-dashed border-neutral-400 pb-2.5">
                  <div className="flex justify-between">
                    <span>Dibuka:</span>
                    <span>{formatKojiDateTime(closedPreview.openedAt)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Ditutup:</span>
                    <span>{formatKojiDateTime(closedPreview.closedAt || Date.now())}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Kasir Tutup:</span>
                    <span>{closedPreview.closedBy || '-'}</span>
                  </div>
                </div>
                <div className="space-y-1 text-[11px] border-b border-dashed border-neutral-400 pb-2.5">
                  <div className="flex justify-between">
                    <span>Modal Awal</span>
                    <span>{formatIDR(closedPreview.openingCash)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Penjualan Tunai</span>
                    <span>{formatIDR(closedPreview.summary?.cashSales || 0)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>QRIS / Digital</span>
                    <span>{formatIDR(closedPreview.summary?.qrisSales || 0)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Partner App</span>
                    <span>{formatIDR(closedPreview.summary?.partnerSales || 0)}</span>
                  </div>
                  <div className="flex justify-between font-bold pt-1 border-t border-neutral-200">
                    <span>Total Omzet Shift</span>
                    <span>{formatIDR(closedPreview.summary?.totalSales || 0)}</span>
                  </div>
                </div>
                <div className="space-y-1 text-[11px]">
                  <div className="flex justify-between">
                    <span>Ekspektasi Laci</span>
                    <span>{formatIDR(closedPreview.expectedCash || 0)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Uang Fisik</span>
                    <span>{formatIDR(closedPreview.actualCash || 0)}</span>
                  </div>
                  <div className="flex justify-between font-bold">
                    <span>Selisih</span>
                    <span>
                      {(closedPreview.discrepancy || 0) > 0 ? '+' : ''}
                      {formatIDR(closedPreview.discrepancy || 0)}
                    </span>
                  </div>
                </div>
                {closedPreview.closingNote && (
                  <div className="text-[11px] opacity-75 pt-2 border-t border-dashed border-neutral-400">
                    Catatan: {closedPreview.closingNote}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="bg-white border border-[#14261C]/12 rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-bold text-sm m-0 text-[#14261C] flex items-center gap-2">
            <Banknote className="w-4 h-4 text-[#14261C]" />
            Register Shift & Kas Laci
          </h2>
          <p className="text-[11px] text-[#14261C]/60 m-0 mt-0.5">
            {activeShift
              ? `Aktif ${activeShift.id} · dibuka ${formatKojiDateTime(activeShift.openedAt)} oleh ${activeShift.openedBy}`
              : 'Buka shift sebelum mulai transaksi tunai agar rekonsiliasi laci akurat.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadShifts()}
            className="p-2 rounded-lg border border-[#14261C]/12 hover:bg-[#F7F6F2] text-[#14261C] cursor-pointer"
            title="Muat ulang status shift"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          {canManage &&
            (activeShift ? (
              <>
                <button
                  type="button"
                  onClick={() => setShowMoveModal(true)}
                  className="px-3 py-1.5 rounded-lg border border-[#14261C]/15 bg-[#F7F6F2] hover:bg-[#ECEAE3] text-[#14261C] text-xs font-semibold cursor-pointer"
                >
                  Catat Kas +/-
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActualCashInput(String(expectedCash));
                    setShowCloseModal(true);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#14261C] hover:bg-[#1E3A2B] text-[#F7F6F2] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" /> Tutup Shift
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setShowOpenModal(true)}
                className="px-3.5 py-1.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Unlock className="w-3.5 h-3.5" /> Buka Shift Kasir
              </button>
            ))}
        </div>
      </div>

      {activeShift && stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl bg-[#F7F6F2] border border-[#14261C]/10 p-3">
            <div className="text-[11px] font-semibold text-[#14261C]/60">Modal Awal</div>
            <div className="font-mono tabular-nums font-bold text-base text-[#14261C] mt-0.5">
              {formatIDR(activeShift.openingCash)}
            </div>
          </div>
          <div className="rounded-xl bg-[#F7F6F2] border border-[#14261C]/10 p-3">
            <div className="text-[11px] font-semibold text-[#14261C]/60">Penjualan Tunai</div>
            <div className="font-mono tabular-nums font-bold text-base text-[#14261C] mt-0.5">
              {formatIDR(stats.cashSales)}
            </div>
            <div className="text-[11px] text-[#14261C]/55 mt-0.5">{stats.orderCount} transaksi lunas</div>
          </div>
          <div className="rounded-xl bg-[#F7F6F2] border border-[#14261C]/10 p-3">
            <div className="text-[11px] font-semibold text-[#14261C]/60">QRIS & Partner</div>
            <div className="font-mono tabular-nums font-bold text-base text-[#14261C] mt-0.5">
              {formatIDR(stats.qrisSales + stats.partnerSales + stats.otherSales)}
            </div>
            <div className="text-[11px] text-[#14261C]/55 mt-0.5">
              Kas: +{formatIDR(stats.cashInTotal)} / -{formatIDR(stats.cashOutTotal)}
            </div>
          </div>
          <div className="rounded-xl bg-[#14261C] text-[#F7F6F2] p-3">
            <div className="text-[11px] font-semibold text-[#F7F6F2]/70">Ekspektasi Uang Laci</div>
            <div className="font-mono tabular-nums font-bold text-base mt-0.5">
              {formatIDR(stats.expectedCash)}
            </div>
            <div className="text-[11px] text-[#F7F6F2]/60 mt-0.5">Siap direkonsiliasi</div>
          </div>
        </div>
      )}

      {activeShift && activeShift.cashMovements.length > 0 && (
        <div className="border-t border-[#14261C]/10 pt-3 space-y-1.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#14261C]/55">
            Catatan Kas Shift Ini
          </div>
          <div className="space-y-1 max-h-32 overflow-y-auto">
            {activeShift.cashMovements.slice(0, 8).map((mv) => (
              <div
                key={mv.id}
                className="flex items-center justify-between text-xs py-1 border-b border-neutral-100 last:border-0"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`font-semibold text-[11px] ${
                      mv.type === 'in' ? 'text-emerald-700' : 'text-[#EA580C]'
                    }`}
                  >
                    {mv.type === 'in' ? 'MASUK' : 'KELUAR'}
                  </span>
                  <span className="truncate text-[#14261C]">{mv.reason}</span>
                </div>
                <span className="font-mono tabular-nums font-semibold text-[#14261C] shrink-0">
                  {mv.type === 'in' ? '+' : '-'}
                  {formatIDR(mv.amount)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {recentShifts.length > 0 && (
        <div className="border-t border-[#14261C]/10 pt-3 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#14261C]/55 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" /> Riwayat Tutup Shift
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#14261C]/10 text-[11px] text-[#14261C]/60">
                  <th className="py-1.5 pr-3 font-semibold">Shift</th>
                  <th className="py-1.5 px-2 font-semibold">Kasir</th>
                  <th className="py-1.5 px-2 font-semibold text-right">Omzet</th>
                  <th className="py-1.5 px-2 font-semibold text-right">Selisih</th>
                  <th className="py-1.5 pl-2 font-semibold text-right">Cetak</th>
                </tr>
              </thead>
              <tbody>
                {recentShifts.slice(0, 5).map((sh) => {
                  const diff = sh.discrepancy || 0;
                  return (
                    <tr key={sh.id} className="border-b border-neutral-100 last:border-0">
                      <td className="py-2 pr-3 font-mono text-[11px] text-[#14261C]">
                        <div>{sh.id}</div>
                        <div className="text-[#14261C]/50">
                          {formatKojiDateTime(sh.closedAt || sh.openedAt)}
                        </div>
                      </td>
                      <td className="py-2 px-2 text-[#14261C]/80">{sh.closedBy || sh.openedBy}</td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums font-semibold text-[#14261C]">
                        {formatIDR(sh.summary?.totalSales || 0)}
                      </td>
                      <td
                        className={`py-2 px-2 text-right font-mono tabular-nums font-semibold ${
                          diff === 0
                            ? 'text-emerald-700'
                            : diff < 0
                            ? 'text-red-600'
                            : 'text-amber-700'
                        }`}
                      >
                        {diff === 0 ? 'Pas' : `${diff > 0 ? '+' : ''}${formatIDR(diff)}`}
                      </td>
                      <td className="py-2 pl-2 text-right">
                        <button
                          type="button"
                          onClick={() => setClosedPreview(sh)}
                          className="text-[11px] font-semibold text-[#14261C] underline cursor-pointer bg-transparent border-0 p-0"
                        >
                          Laporan
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {renderModals()}
    </div>
  );
};
