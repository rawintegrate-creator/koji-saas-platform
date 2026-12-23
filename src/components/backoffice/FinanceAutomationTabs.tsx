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
  RotateCcw,
  Send,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { formatIDR, formatKojiDateTime } from '../../data/kojiOpsData';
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

/* ======================== REPORTS ======================== */
export function ReportsTab({
  totalSales,
  totalCogs,
  cashbook,
  purchaseOrders,
  payrollSlips,
  cashBalance,
}: {
  totalSales: number;
  totalCogs: number;
  cashbook: ErpCashbookEntry[];
  purchaseOrders: ErpPurchaseOrder[];
  payrollSlips: ErpPayrollSlip[];
  cashBalance: number;
}) {
  const totalPurchases = useMemo(() => purchaseOrders.filter((p) => p.status !== 'rejected').reduce((s, p) => s + p.totalAmount, 0), [purchaseOrders]);
  const totalPayrollPaid = useMemo(() => payrollSlips.filter((p) => p.status === 'paid').reduce((s, p) => s + p.netSalary, 0), [payrollSlips]);
  const cashIn = useMemo(() => cashbook.filter((e) => e.approvalStatus === 'approved' && e.type === 'in' && e.category !== 'reversal').reduce((s, e) => s + e.amount, 0), [cashbook]);
  const cashOut = useMemo(() => cashbook.filter((e) => e.approvalStatus === 'approved' && e.type === 'out' && e.category !== 'reversal').reduce((s, e) => s + e.amount, 0), [cashbook]);

  const chartData = [
    { name: 'Penjualan', nilai: totalSales },
    { name: 'Est. COGS', nilai: totalCogs },
    { name: 'Pembelian PO', nilai: totalPurchases },
    { name: 'Payroll Dibayar', nilai: totalPayrollPaid },
    { name: 'Kas Masuk', nilai: cashIn },
    { name: 'Kas Keluar', nilai: cashOut },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-neutral-200 rounded-xl p-4"><div className="text-[11px] font-mono text-neutral-500 uppercase">Penjualan POS</div><div className="text-xl font-bold font-mono text-[#14261C] mt-1">{formatIDR(totalSales)}</div></div>
        <div className="bg-white border border-neutral-200 rounded-xl p-4"><div className="text-[11px] font-mono text-neutral-500 uppercase">Est. Margin Kotor</div><div className="text-xl font-bold font-mono text-emerald-700 mt-1">{formatIDR(totalSales - totalCogs)}</div></div>
        <div className="bg-white border border-neutral-200 rounded-xl p-4"><div className="text-[11px] font-mono text-neutral-500 uppercase">Total Pembelian PO</div><div className="text-xl font-bold font-mono text-[#EA580C] mt-1">{formatIDR(totalPurchases)}</div></div>
        <div className="bg-white border border-neutral-200 rounded-xl p-4"><div className="text-[11px] font-mono text-neutral-500 uppercase">Saldo Kas Bersih</div><div className="text-xl font-bold font-mono text-[#14261C] mt-1">{formatIDR(cashBalance)}</div></div>
      </div>

      <div className="bg-white border border-neutral-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-bold text-sm text-[#14261C] inline-flex items-center gap-2"><TrendingUp className="w-4 h-4 text-[#EA580C]" /> Ringkasan Keuangan Terpadu (Persediaan ≠ COGS)</div>
          <button type="button" onClick={() => exportCsvSafely(`koji-report-${todayKey()}.csv`, ['Metrik', 'Nilai (Rp)'], chartData.map((d) => [d.name, d.nilai]))} className="px-3 py-1.5 rounded-lg bg-[#14261C] text-[#F7F6F2] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer">
            <Download className="w-3.5 h-3.5" /> Unduh Ringkasan CSV
          </button>
        </div>
        <div className="h-72 w-full">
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
    </div>
  );
}

/* ======================== AUTOMATION & AUDIT LOG ======================== */
export function AutomationTab({
  config,
  logs,
  auditLogs,
  resolveBearer,
  onRefresh,
  onToast,
}: {
  config: ClientAutomationConfig | null;
  logs: ErpAutomationLog[];
  auditLogs: ErpAuditLog[];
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
  const [busy, setBusy] = useState(false);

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
        },
        await resolveBearer()
      );
      setTgToken(''); setWaKey('');
      onToast('Konfigurasi otomasi disimpan di server.');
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

  return (
    <div className="space-y-5">
      <form onSubmit={handleSave} className="bg-white border border-neutral-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
          <div>
            <div className="font-bold text-sm text-[#14261C] inline-flex items-center gap-2"><Bell className="w-4 h-4 text-[#EA580C]" /> Otomasi Pengingat WhatsApp / Telegram</div>
            <div className="text-[11px] text-neutral-500 mt-0.5">Kunci API disimpan aman di server (disamarkan). Integrasi hanya dianggap aktif setelah uji kirim berhasil.</div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="w-4 h-4 accent-[#14261C]" /> Aktifkan Otomasi
          </label>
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
