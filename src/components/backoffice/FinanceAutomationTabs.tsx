import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Bell,
  Camera,
  CheckCircle2,
  Download,
  History,
  Landmark,
  Printer,
  RotateCcw,
  Send,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import {
  formatIDR,
  formatKojiDateTime,
  getFirestoreTimestampMs,
  type KojiOrder,
} from '../../data/kojiOpsData';
import { printExecutiveReportPdf } from '../../utils/thermalPrint';
import { uploadAttendancePhoto } from '../../services/backofficeStoreService';
import {
  erpApi,
  exportCsvSafely,
  type ClientAutomationConfig,
  type ErpAuditLog,
  type ErpAutomationLog,
  type ErpCashbookEntry,
  type ErpPayrollSlip,
  type ErpPurchaseOrder,
} from '../../services/erpService';

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ''));
    r.onerror = () => reject(new Error('Gagal membaca file.'));
    r.readAsDataURL(file);
  });
}

const CATEGORY_LABELS: Record<string, string> = {
  sales_income: 'Penjualan (Masuk)',
  other_income: 'Pemasukan Lain',
  capital_injection: 'Modal Masuk',
  inventory_purchase: 'Pembelian Persediaan',
  supplier_payment: 'Pembayaran Supplier',
  operational_expense: 'Biaya Operasional',
  payroll: 'Pembayaran Gaji',
  debt_payment: 'Pelunasan Utang',
  owner_draw: 'Prive / Penarikan Owner',
  reversal: 'Reversal / Koreksi',
};

/* ======================== CASHBOOK (IMMUTABLE + REVERSAL) ======================== */
export function CashbookTab({
  entries,
  cashBalance,
  isManagerOrOwner,
  resolveBearer,
  onRefresh,
  onToast,
}: {
  entries: ErpCashbookEntry[];
  cashBalance: number;
  isManagerOrOwner: boolean;
  resolveBearer: () => Promise<string | null>;
  onRefresh: () => void;
  onToast: (m: string) => void;
}) {
  const [type, setType] = useState<'in' | 'out'>('out');
  const [category, setCategory] = useState('operational_expense');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [filterCat, setFilterCat] = useState('all');
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(
    () => entries.filter((e) => (filterCat === 'all' ? true : e.category === filterCat)),
    [entries, filterCat]
  );

  const totals = useMemo(() => {
    const approved = entries.filter((e) => e.approvalStatus === 'approved' && e.category !== 'reversal');
    const kasIn = approved.filter((e) => e.type === 'in').reduce((s, e) => s + e.amount, 0);
    const kasOut = approved.filter((e) => e.type === 'out').reduce((s, e) => s + e.amount, 0);
    const persediaan = approved.filter((e) => e.category === 'inventory_purchase' || e.category === 'supplier_payment').reduce((s, e) => s + e.amount, 0);
    const ops = approved.filter((e) => e.category === 'operational_expense').reduce((s, e) => s + e.amount, 0);
    return { kasIn, kasOut, persediaan, ops };
  }, [entries]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (Number(amount) <= 0 || description.trim().length < 3) return;
    setBusy(true);
    try {
      await erpApi.createCashbook(
        { dateKey: todayKey(), type, category, amount: Number(amount), description: description.trim(), proofPhotoUrl: proofUrl },
        await resolveBearer()
      );
      setAmount(''); setDescription(''); setProofUrl('');
      onToast('Transaksi Cashbook tersimpan.');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan transaksi.');
    } finally {
      setBusy(false);
    }
  };

  const handleReverse = async (id: string) => {
    try {
      await erpApi.reverseCashbook(id, 'Reversal koreksi oleh manajemen', await resolveBearer());
      onToast('Reversal tercatat tanpa menghapus histori asli.');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal melakukan reversal.');
    }
  };

  const handleApprove = async (id: string) => {
    try {
      await erpApi.approveCashbook(id, await resolveBearer());
      onToast('Pengeluaran kas disetujui.');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyetujui.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-neutral-200 rounded-xl p-4">
          <div className="text-[11px] font-mono uppercase text-neutral-500">Saldo Kas Disetujui</div>
          <div className="text-xl font-bold font-mono text-[#14261C] mt-1">{formatIDR(cashBalance)}</div>
        </div>
        <div className="bg-white border border-neutral-200 rounded-xl p-4">
          <div className="text-[11px] font-mono uppercase text-neutral-500">Total Kas Masuk</div>
          <div className="text-xl font-bold font-mono text-emerald-700 mt-1">{formatIDR(totals.kasIn)}</div>
        </div>
        <div className="bg-white border border-neutral-200 rounded-xl p-4">
          <div className="text-[11px] font-mono uppercase text-neutral-500">Pembelian &amp; Supplier</div>
          <div className="text-xl font-bold font-mono text-[#EA580C] mt-1">{formatIDR(totals.persediaan)}</div>
        </div>
        <div className="bg-white border border-neutral-200 rounded-xl p-4">
          <div className="text-[11px] font-mono uppercase text-neutral-500">Biaya Operasional</div>
          <div className="text-xl font-bold font-mono text-neutral-800 mt-1">{formatIDR(totals.ops)}</div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="bg-white border border-neutral-200 rounded-2xl p-5 space-y-3">
        <div className="font-bold text-sm text-[#14261C] inline-flex items-center gap-2"><Landmark className="w-4 h-4 text-[#EA580C]" /> Catat Kas Masuk / Keluar (Histori Tidak Dihapus — Gunakan Reversal)</div>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
          <select value={type} onChange={(e) => setType(e.target.value as 'in' | 'out')} className="px-3 py-2 rounded-lg border border-neutral-200 text-xs font-semibold">
            <option value="out">Kas Keluar (-)</option>
            <option value="in">Kas Masuk (+)</option>
          </select>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="px-3 py-2 rounded-lg border border-neutral-200 text-xs">
            {Object.entries(CATEGORY_LABELS).filter(([k]) => k !== 'reversal').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <input type="number" min="1" required value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Nominal (Rp)" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono" />
          <input required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Keterangan transaksi" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
          <div className="flex gap-1.5">
            <label className={`px-2.5 py-2 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${proofUrl ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-neutral-50 border-neutral-300'}`}>
              <Camera className="w-3.5 h-3.5" /> {proofUrl ? '✓' : 'Bukti'}
              <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
                const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
                try { setProofUrl(await uploadAttendancePhoto(await fileToDataUrl(f), 'cashbook', await resolveBearer())); }
                catch { onToast('Gagal unggah bukti.'); }
              }} />
            </label>
            <button type="submit" disabled={busy} className="flex-1 px-3 py-2 rounded-lg bg-[#14261C] text-[#F7F6F2] text-xs font-bold cursor-pointer disabled:opacity-50">Catat</button>
          </div>
        </div>
      </form>

      <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-2">
          <div className="font-bold text-sm">Buku Kas ({filtered.length})</div>
          <div className="flex gap-2">
            <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs">
              <option value="all">Semua Kategori</option>
              {Object.entries(CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <button type="button" onClick={() => exportCsvSafely(`cashbook-${todayKey()}.csv`, ['Tanggal', 'Tipe', 'Kategori', 'Nominal', 'Keterangan', 'Status'], filtered.map((e) => [e.dateKey, e.type, e.category, e.amount, e.description, e.approvalStatus]))} className="px-3 py-1.5 rounded-lg border border-neutral-300 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer">
              <Download className="w-3.5 h-3.5" /> CSV
            </button>
          </div>
        </div>
        {filtered.length === 0 ? <div className="p-8 text-center text-xs text-neutral-500">Belum ada transaksi kas.</div> : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-neutral-50 text-neutral-500 font-mono uppercase text-[11px]">
                <tr>
                  <th className="text-left px-4 py-2.5">Tanggal</th>
                  <th className="text-left px-4 py-2.5">Kategori</th>
                  <th className="text-left px-4 py-2.5">Keterangan</th>
                  <th className="text-right px-4 py-2.5">Nominal</th>
                  <th className="text-center px-3 py-2.5">Status</th>
                  <th className="text-right px-4 py-2.5">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {filtered.map((e) => (
                  <tr key={e.id} className={e.isReversed ? 'opacity-55 bg-neutral-50' : ''}>
                    <td className="px-4 py-3 font-mono">{e.dateKey}</td>
                    <td className="px-4 py-3">{CATEGORY_LABELS[e.category] || e.category}</td>
                    <td className="px-4 py-3">{e.description}</td>
                    <td className={`px-4 py-3 text-right font-mono font-bold ${e.type === 'in' ? 'text-emerald-700' : 'text-red-700'}`}>
                      {e.type === 'in' ? '+' : '-'}{formatIDR(e.amount)}
                    </td>
                    <td className="px-3 py-3 text-center">
                      <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold uppercase ${e.approvalStatus === 'approved' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}>{e.approvalStatus}</span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-1">
                      {e.approvalStatus === 'pending' && isManagerOrOwner && (
                        <button type="button" onClick={() => handleApprove(e.id)} className="px-2 py-1 rounded bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer">Setujui</button>
                      )}
                      {!e.isReversed && e.category !== 'reversal' && isManagerOrOwner && (
                        <button type="button" onClick={() => handleReverse(e.id)} className="px-2 py-1 rounded border border-neutral-300 text-[11px] inline-flex items-center gap-1 cursor-pointer"><RotateCcw className="w-3 h-3" /> Reverse</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* ======================== REPORTS (REAL-TIME CSV & PRINTABLE PDF) ======================== */
type ReportRange = 'today' | '7d' | '30d' | 'all';

const REPORT_RANGE_LABELS: Record<ReportRange, string> = {
  today: 'Hari Ini',
  '7d': '7 Hari',
  '30d': '30 Hari',
  all: 'Semua Waktu',
};

function getRangeStartMs(range: ReportRange): number {
  if (range === 'all') return 0;
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (range === 'today') return start;
  if (range === '7d') return start - 6 * 86400000;
  return start - 29 * 86400000;
}

function getDateKeyMs(dateKey: string): number {
  if (!dateKey) return 0;
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return 0;
  return new Date(y, m - 1, d).getTime();
}

export function ReportsTab({
  storeName = 'KOJI SPACE',
  orders = [],
  totalSales,
  totalCogs,
  cashbook,
  purchaseOrders,
  payrollSlips,
  cashBalance,
  onToast,
}: {
  storeName?: string;
  orders?: KojiOrder[];
  totalSales: number;
  totalCogs: number;
  cashbook: ErpCashbookEntry[];
  purchaseOrders: ErpPurchaseOrder[];
  payrollSlips: ErpPayrollSlip[];
  cashBalance: number;
  onToast?: (msg: string) => void;
}) {
  const [range, setRange] = useState<ReportRange>('30d');
  const startMs = useMemo(() => getRangeStartMs(range), [range]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (o.status === 'cancelled' || o.paymentStatus === 'refunded') return false;
      const ts = getFirestoreTimestampMs(o.createdAt);
      return range === 'all' ? true : ts >= startMs;
    });
  }, [orders, range, startMs]);

  const filteredCashbook = useMemo(() => {
    return cashbook.filter((e) => {
      if (range === 'all') return true;
      return getDateKeyMs(e.dateKey) >= startMs;
    });
  }, [cashbook, range, startMs]);

  const filteredPos = useMemo(() => {
    return purchaseOrders.filter((p) => {
      if (range === 'all') return true;
      const ts = typeof p.createdAt === 'number' ? p.createdAt : getFirestoreTimestampMs(p.createdAt as unknown as { seconds: number; nanoseconds: number });
      return ts ? ts >= startMs : true;
    });
  }, [purchaseOrders, range, startMs]);

  const periodSales = useMemo(() => {
    if (orders.length === 0) return totalSales;
    return filteredOrders.reduce((s, o) => s + Math.max(0, Math.round(Number(o.total || 0))), 0);
  }, [filteredOrders, orders.length, totalSales]);

  const periodCogs = useMemo(() => {
    if (orders.length === 0) return totalCogs;
    const sum = filteredOrders.reduce((s, o) => s + Math.max(0, Math.round(Number(o.cogsAmount || 0))), 0);
    return sum > 0 ? sum : totalSales > 0 ? Math.round((totalCogs / totalSales) * periodSales) : 0;
  }, [filteredOrders, orders.length, periodSales, totalCogs, totalSales]);

  const grossProfit = Math.max(0, periodSales - periodCogs);
  const grossMarginPct = periodSales > 0 ? Number(((grossProfit / periodSales) * 100).toFixed(1)) : 0;

  const totalPurchases = useMemo(
    () => filteredPos.filter((p) => p.status !== 'rejected').reduce((s, p) => s + p.totalAmount, 0),
    [filteredPos]
  );
  const totalPayrollPaid = useMemo(
    () => payrollSlips.filter((p) => p.status === 'paid').reduce((s, p) => s + p.netSalary, 0),
    [payrollSlips]
  );
  const cashIn = useMemo(
    () =>
      filteredCashbook
        .filter((e) => e.approvalStatus === 'approved' && e.type === 'in' && e.category !== 'reversal' && !e.isReversed)
        .reduce((s, e) => s + e.amount, 0),
    [filteredCashbook]
  );
  const cashOut = useMemo(
    () =>
      filteredCashbook
        .filter((e) => e.approvalStatus === 'approved' && e.type === 'out' && e.category !== 'reversal' && !e.isReversed)
        .reduce((s, e) => s + e.amount, 0),
    [filteredCashbook]
  );

  const paymentBreakdown = useMemo(() => {
    const map = new Map<string, { method: string; count: number; total: number }>();
    for (const o of filteredOrders) {
      const m = o.paymentMethod || 'Lainnya';
      const cur = map.get(m) || { method: m, count: 0, total: 0 };
      cur.count += 1;
      cur.total += Math.max(0, Math.round(Number(o.total || 0)));
      map.set(m, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [filteredOrders]);

  const topItems = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const o of filteredOrders) {
      for (const it of o.items || []) {
        const key = it.name || it.productId;
        const cur = map.get(key) || { name: key, qty: 0, revenue: 0 };
        cur.qty += it.qty || 0;
        cur.revenue += Math.max(0, Math.round((it.price || 0) * (it.qty || 0)));
        map.set(key, cur);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 8);
  }, [filteredOrders]);

  const chartData = [
    { name: 'Penjualan', nilai: periodSales },
    { name: 'Est. COGS', nilai: periodCogs },
    { name: 'Pembelian PO', nilai: totalPurchases },
    { name: 'Payroll', nilai: totalPayrollPaid },
    { name: 'Kas Masuk', nilai: cashIn },
    { name: 'Kas Keluar', nilai: cashOut },
  ];

  const handlePrintPdf = () => {
    const ok = printExecutiveReportPdf({
      storeName,
      periodLabel: REPORT_RANGE_LABELS[range],
      generatedAt: formatKojiDateTime(Date.now()),
      summary: {
        sales: periodSales,
        ordersCount: filteredOrders.length,
        cogs: periodCogs,
        grossProfit,
        grossMarginPct,
        purchases: totalPurchases,
        payrollPaid: totalPayrollPaid,
        cashIn,
        cashOut,
        cashBalance,
      },
      paymentBreakdown,
      topItems,
    });
    if (ok) {
      onToast?.('Menyiapkan laporan PDF siap cetak...');
    } else {
      onToast?.('Tidak dapat membuka dialog cetak PDF di browser ini.');
    }
  };

  const handleExportSalesCsv = () => {
    exportCsvSafely(
      `koji-penjualan-${range}-${todayKey()}.csv`,
      ['No Order', 'Waktu', 'Channel', 'Meja/Tujuan', 'Pelanggan', 'Metode', 'Status Bayar', 'Subtotal', 'Diskon', 'Total'],
      filteredOrders.map((o) => [
        o.orderNumber,
        formatKojiDateTime(o.createdAt),
        o.orderChannel || o.orderType,
        o.tableOrAddress,
        o.customerName,
        o.paymentMethod || '',
        o.paymentStatus,
        o.subtotal,
        o.discount,
        o.total,
      ])
    );
    onToast?.(`CSV Penjualan (${filteredOrders.length} transaksi) diunduh.`);
  };

  const handleExportCashbookCsv = () => {
    exportCsvSafely(
      `koji-cashbook-${range}-${todayKey()}.csv`,
      ['Tanggal', 'Tipe', 'Kategori', 'Nominal', 'Keterangan', 'Status', 'Reversal'],
      filteredCashbook.map((e) => [
        e.dateKey,
        e.type,
        CATEGORY_LABELS[e.category] || e.category,
        e.amount,
        e.description,
        e.approvalStatus,
        e.isReversed ? 'Ya' : 'Tidak',
      ])
    );
    onToast?.(`CSV Cashbook (${filteredCashbook.length} baris) diunduh.`);
  };

  const handleExportPoCsv = () => {
    exportCsvSafely(
      `koji-po-${range}-${todayKey()}.csv`,
      ['No PO', 'Supplier', 'Status', 'Total (Rp)', 'Catatan'],
      filteredPos.map((p) => [p.poNumber || p.id, p.supplierName || '', p.status, p.totalAmount, p.note || ''])
    );
    onToast?.(`CSV Purchase Order (${filteredPos.length} PO) diunduh.`);
  };

  const handleExportPayrollCsv = () => {
    exportCsvSafely(
      `koji-payroll-${todayKey()}.csv`,
      ['Periode', 'Nama', 'Role', 'Gaji Pokok', 'Tunjangan', 'Lembur', 'Potongan', 'Gaji Bersih', 'Status'],
      payrollSlips.map((p) => [
        p.periodKey,
        p.staffName,
        p.role,
        p.baseSalary,
        p.allowance,
        p.overtimePay,
        p.deductionAmount,
        p.netSalary,
        p.status,
      ])
    );
    onToast?.(`CSV Payroll (${payrollSlips.length} slip) diunduh.`);
  };

  return (
    <div className="space-y-5">
      {/* Period Selector + Export Bar */}
      <div className="bg-white border border-neutral-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-lg bg-[#F7F6F2] border border-neutral-200 overflow-x-auto">
          {(['today', '7d', '30d', 'all'] as ReportRange[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setRange(key)}
              className={`min-h-[36px] px-3 py-1 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                range === key ? 'bg-[#14261C] text-[#F7F6F2]' : 'text-neutral-600 hover:text-[#14261C]'
              }`}
            >
              {REPORT_RANGE_LABELS[key]}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrintPdf}
            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak / PDF</span>
          </button>
          <button
            type="button"
            onClick={handleExportSalesCsv}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#14261C] text-[#F7F6F2] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV Penjualan</span>
          </button>
          <button
            type="button"
            onClick={handleExportCashbookCsv}
            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-[#14261C] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV Kas</span>
          </button>
          <button
            type="button"
            onClick={handleExportPoCsv}
            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-[#14261C] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV PO</span>
          </button>
          <button
            type="button"
            onClick={handleExportPayrollCsv}
            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-[#14261C] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV Payroll</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-neutral-200 rounded-xl p-4">
          <div className="text-[11px] font-mono text-neutral-500 uppercase">Penjualan POS</div>
          <div className="text-xl font-bold font-mono text-[#14261C] mt-1 tabular-nums">{formatIDR(periodSales)}</div>
          <div className="text-[11px] text-neutral-500 mt-0.5 tabular-nums">{filteredOrders.length} transaksi</div>
        </div>
        <div className="bg-white border border-neutral-200 rounded-xl p-4">
          <div className="text-[11px] font-mono text-neutral-500 uppercase">Est. Margin Kotor</div>
          <div className="text-xl font-bold font-mono text-emerald-700 mt-1 tabular-nums">{formatIDR(grossProfit)}</div>
          <div className="text-[11px] text-emerald-700/80 mt-0.5 font-mono tabular-nums">{grossMarginPct}% · COGS {formatIDR(periodCogs)}</div>
        </div>
        <div className="bg-white border border-neutral-200 rounded-xl p-4">
          <div className="text-[11px] font-mono text-neutral-500 uppercase">Total Pembelian PO</div>
          <div className="text-xl font-bold font-mono text-[#EA580C] mt-1 tabular-nums">{formatIDR(totalPurchases)}</div>
          <div className="text-[11px] text-neutral-500 mt-0.5 tabular-nums">{filteredPos.length} PO periode ini</div>
        </div>
        <div className="bg-white border border-neutral-200 rounded-xl p-4">
          <div className="text-[11px] font-mono text-neutral-500 uppercase">Saldo Kas Bersih</div>
          <div className="text-xl font-bold font-mono text-[#14261C] mt-1 tabular-nums">{formatIDR(cashBalance)}</div>
          <div className="text-[11px] text-neutral-500 mt-0.5 tabular-nums">Masuk {formatIDR(cashIn)}</div>
        </div>
      </div>

      {/* Chart */}
      <div className="bg-white border border-neutral-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-bold text-sm text-[#14261C] inline-flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#EA580C]" />
            Ringkasan Keuangan Terpadu · {REPORT_RANGE_LABELS[range]}
          </div>
          <button
            type="button"
            onClick={() =>
              exportCsvSafely(
                `koji-ringkasan-${range}-${todayKey()}.csv`,
                ['Metrik', 'Nilai (Rp)'],
                chartData.map((d) => [d.name, d.nilai])
              )
            }
            className="px-3 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-[#14261C] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> CSV Ringkasan
          </button>
        </div>
        <div className="h-64 sm:h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(val) => formatIDR(Number(val || 0))} />
              <Bar dataKey="nilai" fill="#14261C" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Breakdown tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-neutral-200 font-bold text-sm text-[#14261C]">
            Metode Pembayaran ({REPORT_RANGE_LABELS[range]})
          </div>
          {paymentBreakdown.length === 0 ? (
            <div className="p-6 text-center text-xs text-neutral-500">Belum ada transaksi pada periode ini.</div>
          ) : (
            <table className="w-full text-xs">
              <thead className="bg-neutral-50 text-neutral-500 font-mono uppercase text-[11px]">
                <tr>
                  <th className="text-left px-4 py-2">Metode</th>
                  <th className="text-right px-4 py-2">Order</th>
                  <th className="text-right px-4 py-2">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {paymentBreakdown.map((p) => (
                  <tr key={p.method}>
                    <td className="px-4 py-2.5 font-semibold">{p.method}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{p.count}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums">{formatIDR(p.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-neutral-200 font-bold text-sm text-[#14261C]">
            Menu Terlaris ({REPORT_RANGE_LABELS[range]})
          </div>
          {topItems.length === 0 ? (
            <div className="p-6 text-center text-xs text-neutral-500">Belum ada penjualan produk pada periode ini.</div>
          ) : (
            <table className="w-full text-xs">
              <thead className="bg-neutral-50 text-neutral-500 font-mono uppercase text-[11px]">
                <tr>
                  <th className="text-left px-4 py-2">Menu</th>
                  <th className="text-right px-4 py-2">Qty</th>
                  <th className="text-right px-4 py-2">Omzet</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {topItems.map((it) => (
                  <tr key={it.name}>
                    <td className="px-4 py-2.5 font-semibold truncate max-w-[180px]">{it.name}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{it.qty}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums">{formatIDR(it.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

/* ======================== AUTOMATION & AUDIT LOG ======================== */
export function AutomationTab({
  config,
  logs,
  auditLogs,
  liveDigestAlerts = [],
  resolveBearer,
  onRefresh,
  onToast,
}: {
  config: ClientAutomationConfig | null;
  logs: ErpAutomationLog[];
  auditLogs: ErpAuditLog[];
  liveDigestAlerts?: string[];
  resolveBearer: () => Promise<string | null>;
  onRefresh: () => void;
  onToast: (m: string) => void;
}) {
  const [enabled, setEnabled] = useState(Boolean(config?.enabled));
  const [tgEnabled, setTgEnabled] = useState(Boolean(config?.telegramEnabled));
  const [tgToken, setTgToken] = useState('');
  const [tgChatId, setTgChatId] = useState(config?.telegramChatId || '');
  const [waEnabled, setWaEnabled] = useState(Boolean(config?.whatsappEnabled));
  const [waUrl, setWaUrl] = useState(config?.whatsappApiUrl || '');
  const [waKey, setWaKey] = useState('');
  const [waPhone, setWaPhone] = useState(config?.whatsappTargetPhone || '');
  const [rules, setRules] = useState({
    lowStock: config?.alertRules?.lowStock ?? true,
    stockVariance: config?.alertRules?.stockVariance ?? true,
    missingClockIn: config?.alertRules?.missingClockIn ?? true,
    missingClockOut: config?.alertRules?.missingClockOut ?? true,
    missingChecklist: config?.alertRules?.missingChecklist ?? true,
    pendingExpense: config?.alertRules?.pendingExpense ?? true,
    shiftReminder: config?.alertRules?.shiftReminder ?? true,
  });
  const [templates, setTemplates] = useState({
    lowStock: config?.templates?.lowStock || 'Stok Minimum: {{itemName}} tersisa {{qty}} {{unit}} (min {{minQty}} {{unit}}).',
    missingClockIn: config?.templates?.missingClockIn || 'Pengingat Absen Masuk: {{staffName}} belum melakukan clock-in shift {{shift}} ({{date}}).',
    missingClockOut: config?.templates?.missingClockOut || 'Pengingat Absen Pulang: {{staffName}} belum melakukan clock-out hari ini ({{date}}).',
    stockVariance: config?.templates?.stockVariance || 'Selisih Stok Audit: Ditemukan selisih senilai {{varianceCost}} pada audit {{date}}.',
    pendingExpense: config?.templates?.pendingExpense || 'Persetujuan Pengeluaran: {{description}} senilai {{amount}} menunggu approval manajemen.',
  });
  const [showTemplates, setShowTemplates] = useState(false);
  const [busy, setBusy] = useState(false);

  const digestMessage =
    liveDigestAlerts.length > 0
      ? `[KOJI SPACE ALERT · ${todayKey()}]\n${liveDigestAlerts.map((a) => `- ${a}`).join('\n')}\n\nMohon tindak lanjuti segera.`
      : `[KOJI SPACE · ${todayKey()}] Semua indikator operasional aman saat ini.`;

  const copyDigest = async () => {
    try {
      await navigator.clipboard.writeText(digestMessage);
      onToast('Pesan ringkasan siap ditempel ke WhatsApp / Telegram.');
    } catch {
      onToast('Gagal menyalin otomatis. Silakan salin manual dari kotak pratinjau.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await erpApi.saveAutomationConfig(
        {
          enabled,
          telegramEnabled: tgEnabled,
          ...(tgToken ? { telegramBotToken: tgToken } : {}),
          telegramChatId: tgChatId,
          whatsappEnabled: waEnabled,
          whatsappApiUrl: waUrl,
          ...(waKey ? { whatsappApiKey: waKey } : {}),
          whatsappTargetPhone: waPhone,
          alertRules: rules,
          templates: { ...(config?.templates || {}), ...templates },
        },
        await resolveBearer()
      );
      setTgToken(''); setWaKey('');
      onToast('Konfigurasi & aturan pengingat disimpan di server.');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan konfigurasi.');
    } finally {
      setBusy(false);
    }
  };

  const handleTest = async (channel: 'telegram' | 'whatsapp') => {
    try {
      const res = await erpApi.testAutomation(channel, await resolveBearer());
      onToast(res.detail);
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Tes kirim gagal.');
      onRefresh();
    }
  };

  const handleScan = async () => {
    try {
      const res = await erpApi.scanAutomation(await resolveBearer());
      onToast(`Scan selesai: ${res.alerts.length} peringatan ditemukan.`);
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Scan gagal.');
    }
  };

  const isVerified = config?.lastTestStatus === 'ok';

  return (
    <div className="space-y-5">
      {/* Live In-App Alert Digest (works immediately even without external API keys) */}
      <div className="bg-white border border-neutral-200 rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-bold text-sm text-[#14261C] inline-flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#EA580C]" /> Ringkasan Peringatan Hari Ini ({liveDigestAlerts.length})
            </div>
            <div className="text-[11px] text-neutral-500 mt-0.5">
              Pesan otomatis siap salin ke grup WhatsApp / Telegram tim — tetap berfungsi meski API eksternal belum diaktifkan.
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void copyDigest()}
              className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#14261C] text-[#F7F6F2] text-xs font-semibold cursor-pointer"
            >
              Salin Pesan WA
            </button>
          </div>
        </div>
        <pre className="m-0 rounded-xl bg-[#F7F6F2] border border-neutral-200 p-3.5 text-xs font-mono whitespace-pre-wrap text-[#14261C] leading-relaxed">
          {digestMessage}
        </pre>
      </div>

      <form onSubmit={handleSave} className="bg-white border border-neutral-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
          <div>
            <div className="font-bold text-sm text-[#14261C] inline-flex items-center gap-2">
              Otomasi Pengingat WhatsApp / Telegram
              <span className={`text-[11px] font-semibold ${isVerified ? 'text-emerald-700' : 'text-amber-700'}`}>
                · {isVerified ? 'Teruji Aktif' : 'Belum Teruji'}
              </span>
            </div>
            <div className="text-[11px] text-neutral-500 mt-0.5">Kunci API disimpan aman di server (disamarkan). Integrasi hanya dianggap aktif setelah uji kirim berhasil.</div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="w-4 h-4 accent-[#14261C]" /> Aktifkan Otomasi
          </label>
        </div>

        {/* Per-event Alert Rules */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-[#14261C]">Aturan Pemicu Pengingat</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
            {(
              [
                ['lowStock', 'Stok bahan ≤ minimum'],
                ['stockVariance', 'Selisih / audit stok pending'],
                ['missingClockIn', 'Belum ada absensi masuk'],
                ['missingClockOut', 'Belum absensi pulang (closing)'],
                ['missingChecklist', 'Checklist opening belum masuk'],
                ['pendingExpense', 'Pengeluaran kas menunggu approval'],
                ['shiftReminder', 'Pengingat jadwal shift'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#F7F6F2]/70 border border-neutral-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rules[key]}
                  onChange={(e) => setRules((r) => ({ ...r, [key]: e.target.checked }))}
                  className="w-4 h-4 accent-[#14261C]"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-neutral-200 p-4 space-y-2.5 bg-[#F7F6F2]/60">
            <label className="inline-flex items-center gap-2 text-xs font-bold"><input type="checkbox" checked={tgEnabled} onChange={(e) => setTgEnabled(e.target.checked)} /> Telegram Bot API</label>
            <input type="password" value={tgToken} onChange={(e) => setTgToken(e.target.value)} placeholder={config?.hasTelegramToken ? `Tersimpan (${config.telegramTokenMasked}) — kosongkan jika tidak diubah` : 'Bot Token (dari @BotFather)'} className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs" />
            <input value={tgChatId} onChange={(e) => setTgChatId(e.target.value)} placeholder="Chat ID / Group ID" className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs" />
            <button type="button" onClick={() => handleTest('telegram')} className="px-3 py-1.5 rounded-lg border border-neutral-300 bg-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"><Send className="w-3 h-3" /> Uji Kirim Telegram</button>
          </div>
          <div className="rounded-xl border border-neutral-200 p-4 space-y-2.5 bg-[#F7F6F2]/60">
            <label className="inline-flex items-center gap-2 text-xs font-bold"><input type="checkbox" checked={waEnabled} onChange={(e) => setWaEnabled(e.target.checked)} /> WhatsApp Gateway (HTTPS)</label>
            <input value={waUrl} onChange={(e) => setWaUrl(e.target.value)} placeholder="https://gateway-anda.com/send" className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs" />
            <input type="password" value={waKey} onChange={(e) => setWaKey(e.target.value)} placeholder={config?.hasWhatsappApiKey ? `Tersimpan (${config.whatsappApiKeyMasked})` : 'API Key / Bearer Token'} className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs" />
            <input value={waPhone} onChange={(e) => setWaPhone(e.target.value)} placeholder="Nomor Tujuan (mis. 6281234567890)" className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs" />
            <button type="button" onClick={() => handleTest('whatsapp')} className="px-3 py-1.5 rounded-lg border border-neutral-300 bg-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"><Send className="w-3 h-3" /> Uji Kirim WhatsApp</button>
          </div>
        </div>

        {/* Editable Templates */}
        <div className="border-t border-neutral-100 pt-3 space-y-2.5">
          <button
            type="button"
            onClick={() => setShowTemplates((v) => !v)}
            className="text-xs font-semibold text-[#14261C] hover:text-[#EA580C] underline cursor-pointer"
          >
            {showTemplates ? 'Sembunyikan Editor Template Pesan' : 'Ubah Template Pesan Bahasa Indonesia'}
          </button>
          {showTemplates && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {(
                [
                  ['lowStock', 'Template Stok Minimum'],
                  ['missingClockIn', 'Template Belum Absen Masuk'],
                  ['missingClockOut', 'Template Belum Absen Pulang'],
                  ['stockVariance', 'Template Selisih Audit Stok'],
                  ['pendingExpense', 'Template Pengeluaran Pending'],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="space-y-1">
                  <label className="text-[11px] font-semibold text-neutral-600">{label}</label>
                  <textarea
                    rows={2}
                    value={templates[key]}
                    onChange={(e) => setTemplates((t) => ({ ...t, [key]: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs"
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {config?.lastTestMessage && (
          <div className={`text-xs rounded-lg p-2.5 border ${config.lastTestStatus === 'ok' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-red-50 text-red-800 border-red-200'}`}>
            <strong>Hasil Uji Terakhir:</strong> {config.lastTestMessage}
          </div>
        )}

        <div className="flex flex-wrap gap-2 justify-end">
          <button type="button" onClick={handleScan} className="px-4 py-2 rounded-lg border border-[#EA580C] text-[#EA580C] text-xs font-bold cursor-pointer">Jalankan Scan Pengingat Sekarang</button>
          <button type="submit" disabled={busy} className="px-5 py-2 rounded-lg bg-[#14261C] text-[#F7F6F2] text-xs font-bold cursor-pointer disabled:opacity-50"><CheckCircle2 className="w-3.5 h-3.5 inline mr-1" /> Simpan Konfigurasi</button>
        </div>
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-neutral-200 font-bold text-sm inline-flex items-center gap-2"><History className="w-4 h-4 text-[#EA580C]" /> Log Pengingat ({logs.length})</div>
          <div className="max-h-80 overflow-y-auto divide-y divide-neutral-200">
            {logs.length === 0 ? <div className="p-6 text-center text-xs text-neutral-500">Belum ada log otomasi.</div> : logs.map((l) => (
              <div key={l.id} className="p-3 text-xs space-y-0.5">
                <div className="flex justify-between"><span className="font-mono uppercase text-[10px] font-bold">{l.channel} · {l.status}</span><span className="text-[10px] text-neutral-500">{formatKojiDateTime(l.createdAt)}</span></div>
                <div className="text-neutral-700 whitespace-pre-line">{l.message}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-neutral-200 font-bold text-sm inline-flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-[#EA580C]" /> Audit Log Sistem ({auditLogs.length})</div>
          <div className="max-h-80 overflow-y-auto divide-y divide-neutral-200">
            {auditLogs.length === 0 ? <div className="p-6 text-center text-xs text-neutral-500">Belum ada catatan audit.</div> : auditLogs.map((a) => (
              <div key={a.id} className="p-3 text-xs space-y-0.5">
                <div className="flex justify-between"><span className="font-bold text-[#14261C]">{a.action}</span><span className="text-[10px] text-neutral-500">{formatKojiDateTime(a.createdAt)}</span></div>
                <div className="text-neutral-600">{a.summary} · <span className="font-mono">{a.actorName} ({a.actorRole})</span></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
