import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileBarChart2,
  Printer,
  RefreshCw,
} from 'lucide-react';
import { formatIDR } from '../../data/kojiOpsData';
import {
  fetchDailyShiftSummary,
  type DailyShiftSummary,
} from '../../services/opsSyncService';

interface ShiftReportPanelProps {
  resolveBearer: () => Promise<string | null>;
  refreshKey?: number;
}

export function ShiftReportPanel({ resolveBearer, refreshKey = 0 }: ShiftReportPanelProps) {
  const [rangeDays, setRangeDays] = useState<1 | 7 | 30>(1);
  const [summary, setSummary] = useState<DailyShiftSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await resolveBearer();
      const data = await fetchDailyShiftSummary(rangeDays, token);
      setSummary(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat ringkasan shift.');
    } finally {
      setLoading(false);
    }
  }, [rangeDays, resolveBearer]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary, refreshKey]);

  const handleExportCsv = () => {
    if (!summary) return;
    const rows: string[][] = [
      ['Laporan Shift KOJI SPACE', `Periode ${summary.rangeDays} Hari`],
      ['Dibuat Oleh', summary.generatedBy],
      ['Waktu Cetak', new Date(summary.generatedAt).toLocaleString('id-ID')],
      [],
      ['Metrik', 'Nilai'],
      ['Omzet Lunas', String(summary.metrics.revenue)],
      ['Subtotal Kotor', String(summary.metrics.grossSubtotal)],
      ['Total Diskon', String(summary.metrics.totalDiscount)],
      ['Total Order', String(summary.metrics.orderCount)],
      ['Order Lunas', String(summary.metrics.paidCount)],
      ['Order Pending', String(summary.metrics.pendingCount)],
      ['Order Batal', String(summary.metrics.cancelledCount)],
      ['Order Refund', String(summary.metrics.refundedCount ?? 0)],
      ['Nominal Refund', String(summary.metrics.refundedAmount ?? 0)],
      ['Rata-rata Transaksi (AOV)', String(summary.metrics.aov)],
      [],
      ['Metode Pembayaran', 'Order', 'Nominal Lunas'],
      ...summary.paymentBreakdown.map((p) => [p.method, String(p.count), String(p.total)]),
      [],
      ['Kanal Penjualan', 'Order', 'Total'],
      ...summary.channelBreakdown.map((c) => [c.channel, String(c.count), String(c.total)]),
      [],
      ['Menu Terlaris', 'Qty', 'Omzet'],
      ...summary.topProducts.map((t) => [t.name, String(t.qty), String(t.revenue)]),
    ];
    const csv = rows
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `koji-shift-report-${summary.rangeDays}d.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white border border-neutral-200 rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-3">
        <div>
          <h2 className="font-bold text-sm sm:text-base m-0 text-[#14261C] flex items-center gap-2">
            <FileBarChart2 className="w-4 h-4 text-[#EA580C]" />
            Laporan Tutup Shift &amp; Ringkasan Server (Z-Report)
          </h2>
          <p className="text-[11px] text-neutral-500 m-0 mt-0.5">
            Dihitung langsung dari catatan transaksi server KOJI SPACE (tersinkron real-time).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 rounded-lg bg-neutral-100 border border-neutral-200 gap-1">
            {([1, 7, 30] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setRangeDays(d)}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                  rangeDays === d
                    ? 'bg-[#14261C] text-[#F7F6F2]'
                    : 'text-neutral-600 hover:text-[#14261C]'
                }`}
              >
                {d === 1 ? 'Hari Ini' : `${d} Hari`}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void loadSummary()}
            disabled={loading}
            className="px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-[#F7F6F2] hover:bg-neutral-100 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Segarkan
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!summary}
            className="px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            disabled={!summary}
            className="px-2.5 py-1.5 rounded-lg bg-[#14261C] hover:bg-[#1E3A2B] text-[#F7F6F2] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
          {error}
        </div>
      )}

      {summary && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-[#F7F6F2] border border-neutral-200">
              <div className="text-[11px] font-mono uppercase text-neutral-500">Omzet Lunas</div>
              <div className="text-base sm:text-lg font-bold tabular-nums text-[#14261C]">
                {formatIDR(summary.metrics.revenue)}
              </div>
              <div className="text-[11px] text-neutral-500">{summary.metrics.paidCount} transaksi lunas</div>
            </div>
            <div className="p-3 rounded-xl bg-[#F7F6F2] border border-neutral-200">
              <div className="text-[11px] font-mono uppercase text-neutral-500">Total Order</div>
              <div className="text-base sm:text-lg font-bold tabular-nums text-[#14261C]">
                {summary.metrics.orderCount}
              </div>
              <div className="text-[11px] text-neutral-500">
                {summary.metrics.pendingCount} pending · {summary.metrics.cancelledCount} batal
                {(summary.metrics.refundedCount ?? 0) > 0
                  ? ` · ${summary.metrics.refundedCount} refund (${formatIDR(summary.metrics.refundedAmount ?? 0)})`
                  : ''}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#F7F6F2] border border-neutral-200">
              <div className="text-[11px] font-mono uppercase text-neutral-500">Rata-rata Nota</div>
              <div className="text-base sm:text-lg font-bold tabular-nums text-[#14261C]">
                {formatIDR(summary.metrics.aov)}
              </div>
              <div className="text-[11px] text-neutral-500">
                Diskon: {formatIDR(summary.metrics.totalDiscount)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#F7F6F2] border border-neutral-200">
              <div className="text-[11px] font-mono uppercase text-neutral-500">Peringatan Stok</div>
              <div className="text-base sm:text-lg font-bold tabular-nums text-[#EA580C]">
                {summary.lowStockProducts.length} Menu
              </div>
              <div className="text-[11px] text-neutral-500">Habis atau ≤ 10 porsi</div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded-xl border border-neutral-200 space-y-2">
              <div className="font-bold text-[#14261C]">Per Metode Pembayaran</div>
              {summary.paymentBreakdown.length === 0 ? (
                <p className="text-neutral-500 m-0">Belum ada transaksi.</p>
              ) : (
                <div className="space-y-1.5">
                  {summary.paymentBreakdown.map((pm) => (
                    <div key={pm.method} className="flex items-center justify-between gap-2">
                      <span className="text-neutral-700 truncate">
                        {pm.method} <span className="text-neutral-400">({pm.count})</span>
                      </span>
                      <span className="font-mono font-semibold tabular-nums">
                        {formatIDR(pm.total)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-3.5 rounded-xl border border-neutral-200 space-y-2">
              <div className="font-bold text-[#14261C]">Per Kanal Order</div>
              {summary.channelBreakdown.length === 0 ? (
                <p className="text-neutral-500 m-0">Belum ada transaksi.</p>
              ) : (
                <div className="space-y-1.5">
                  {summary.channelBreakdown.map((ch) => (
                    <div key={ch.channel} className="flex items-center justify-between gap-2">
                      <span className="text-neutral-700 truncate">
                        {ch.channel} <span className="text-neutral-400">({ch.count})</span>
                      </span>
                      <span className="font-mono font-semibold tabular-nums">
                        {formatIDR(ch.total)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-3.5 rounded-xl border border-neutral-200 space-y-2">
              <div className="font-bold text-[#14261C]">Menu Terlaris</div>
              {summary.topProducts.length === 0 ? (
                <p className="text-neutral-500 m-0">Belum ada transaksi.</p>
              ) : (
                <div className="space-y-1.5">
                  {summary.topProducts.slice(0, 5).map((tp) => (
                    <div key={tp.name} className="flex items-center justify-between gap-2">
                      <span className="text-neutral-700 truncate">{tp.name}</span>
                      <span className="font-mono font-semibold tabular-nums shrink-0">
                        {tp.qty}×
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {summary.lowStockProducts.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center gap-2 text-xs text-amber-950">
              <AlertTriangle className="w-4 h-4 text-[#EA580C] shrink-0" />
              <span className="font-bold">Perlu Restock:</span>
              <span>
                {summary.lowStockProducts
                  .map((p) => (p.available ? `${p.name} (${p.stock ?? 0})` : `${p.name} (Habis)`))
                  .join(' · ')}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
