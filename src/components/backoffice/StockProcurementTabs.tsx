import React, { useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ClipboardList,
  EyeOff,
  PackageCheck,
  Plus,
  Printer,
  Scale,
  ShoppingCart,
  Truck,
  Warehouse,
} from 'lucide-react';
import { WarehouseItem, formatIDR, formatKojiDateTime } from '../../data/kojiOpsData';
import { uploadAttendancePhoto } from '../../services/backofficeStoreService';
import { printPurchaseOrderSheet } from '../../utils/thermalPrint';
import {
  erpApi,
  type ErpCentralWarehouseItem,
  type ErpDailyStockCheck,
  type ErpManagementAudit,
  type ErpPurchaseOrder,
  type ErpStockTransfer,
  type ErpSupplier,
} from '../../services/erpService';

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca foto.'));
    reader.readAsDataURL(file);
  });
}

/* ======================== DAILY STOCK CHECK (WEIGHING + PHOTO) ======================== */
export function DailyStockCheckTab({
  warehouseItems,
  checks,
  resolveBearer,
  onRefresh,
  onToast,
}: {
  warehouseItems: WarehouseItem[];
  checks: ErpDailyStockCheck[];
  resolveBearer: () => Promise<string | null>;
  onRefresh: () => void;
  onToast: (m: string) => void;
}) {
  const [session, setSession] = useState<'opening' | 'closing'>('opening');
  const [drafts, setDrafts] = useState<Record<string, { weight: string; waste: string; wasteReason: string; photo: string; note: string }>>({});
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const highVarianceCount = useMemo(() => {
    return warehouseItems.filter((w) => {
      const val = drafts[w.id]?.weight;
      if (val === undefined || val === '') return false;
      const sys = Number(w.currentStock ?? 0);
      if (sys <= 0) return false;
      const pct = Math.abs((Number(val) - sys) / sys) * 100;
      return pct > 5;
    }).length;
  }, [warehouseItems, drafts]);

  const handlePhoto = async (itemId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const dataUrl = await fileToDataUrl(f);
      const uploaded = await uploadAttendancePhoto(dataUrl, 'weighing', await resolveBearer());
      setDrafts((prev) => ({
        ...prev,
        [itemId]: { weight: prev[itemId]?.weight || '', waste: prev[itemId]?.waste || '0', wasteReason: prev[itemId]?.wasteReason || '', photo: uploaded, note: prev[itemId]?.note || '' },
      }));
      onToast('Foto bukti timbangan terunggah.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal unggah foto.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const items = warehouseItems
      .filter((w) => drafts[w.id]?.weight !== undefined && drafts[w.id]?.weight !== '')
      .map((w) => {
        const d = drafts[w.id];
        const reasonTag = Number(d.waste || 0) > 0 && d.wasteReason ? `[Waste: ${d.wasteReason}] ` : '';
        return {
          itemId: w.id,
          itemName: w.name,
          unit: w.unit,
          systemQty: Number(w.currentStock ?? 0),
          actualWeight: Number(d.weight || 0),
          wasteQty: Number(d.waste || 0),
          transferQty: 0,
          photoUrl: d.photo || '',
          note: `${reasonTag}${d.note || ''}`.trim(),
        };
      });
    if (items.length === 0) {
      onToast('Isi minimal 1 berat aktual hasil timbangan.');
      return;
    }
    setBusy(true);
    try {
      await erpApi.submitStockCheck({ dateKey: todayKey(), session, items, notes }, await resolveBearer());
      setDrafts({});
      setNotes('');
      onToast(`Penimbangan stok ${session} tersimpan (${items.length} bahan).`);
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan penimbangan.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleSubmit} className="bg-white border border-neutral-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="font-bold text-sm text-[#14261C] inline-flex items-center gap-2">
            <Scale className="w-4 h-4 text-[#EA580C]" /> Penimbangan Stok Harian (Timbangan + Foto Bukti)
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setSession('opening')} className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${session === 'opening' ? 'bg-[#14261C] text-[#F7F6F2] border-[#14261C]' : 'bg-neutral-50 border-neutral-200'}`}>Opening</button>
            <button type="button" onClick={() => setSession('closing')} className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${session === 'closing' ? 'bg-[#EA580C] text-white border-[#EA580C]' : 'bg-neutral-50 border-neutral-200'}`}>Closing</button>
          </div>
        </div>
        {highVarianceCount > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
            <strong>Perhatian Selisih Tinggi:</strong> {highVarianceCount} bahan memiliki deviasi &gt; 5% dibanding stok sistem. Sertakan alasan waste atau foto timbangan untuk audit manajemen.
          </div>
        )}
        <div className="overflow-x-auto border border-neutral-200 rounded-xl">
          <table className="w-full text-xs">
            <thead className="bg-neutral-50 text-neutral-500 font-mono uppercase text-[11px]">
              <tr>
                <th className="text-left px-3 py-2">Bahan</th>
                <th className="text-right px-3 py-2">Sistem</th>
                <th className="text-left px-3 py-2">Berat Aktual</th>
                <th className="text-right px-3 py-2">Selisih</th>
                <th className="text-left px-3 py-2">Waste &amp; Alasan</th>
                <th className="text-left px-3 py-2">Foto Timbangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {warehouseItems.slice(0, 25).map((w) => {
                const d = drafts[w.id] || { weight: '', waste: '0', wasteReason: '', photo: '', note: '' };
                const hasVal = d.weight !== '';
                const variance = hasVal ? Number(d.weight) - Number(w.currentStock ?? 0) : 0;
                const variancePct = hasVal && w.currentStock > 0 ? (variance / w.currentStock) * 100 : 0;
                const isFlagged = hasVal && Math.abs(variancePct) > 5;
                return (
                  <tr key={w.id} className={isFlagged ? 'bg-amber-50/40' : ''}>
                    <td className="px-3 py-2 font-semibold text-[#14261C]">{w.name}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-neutral-500">{w.currentStock} {w.unit}</td>
                    <td className="px-3 py-2">
                      <input type="number" step="any" min="0" value={d.weight} onChange={(e) => setDrafts((p) => ({ ...p, [w.id]: { ...d, weight: e.target.value } }))} placeholder={w.unit} className="w-24 px-2 py-1.5 rounded border border-neutral-200 text-xs font-mono tabular-nums" />
                    </td>
                    <td className={`px-3 py-2 text-right font-mono tabular-nums whitespace-nowrap ${!hasVal ? 'text-neutral-400' : isFlagged ? 'text-amber-800 font-bold' : variance < 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                      {hasVal ? `${variance >= 0 ? '+' : ''}${Math.round(variance * 10) / 10} ${isFlagged ? `(${Math.round(variancePct)}%)` : ''}` : '—'}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-1.5">
                        <input type="number" step="any" min="0" value={d.waste} onChange={(e) => setDrafts((p) => ({ ...p, [w.id]: { ...d, waste: e.target.value } }))} className="w-16 px-2 py-1.5 rounded border border-neutral-200 text-xs font-mono tabular-nums" />
                        <select value={d.wasteReason} onChange={(e) => setDrafts((p) => ({ ...p, [w.id]: { ...d, wasteReason: e.target.value } }))} className="px-2 py-1.5 rounded border border-neutral-200 bg-white text-[11px]">
                          <option value="">Alasan</option>
                          <option value="Tumpah">Tumpah</option>
                          <option value="Kedaluwarsa">Kedaluwarsa</option>
                          <option value="Rusak">Rusak</option>
                          <option value="Kalibrasi">Kalibrasi</option>
                        </select>
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <label className={`px-2.5 py-1.5 rounded border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${d.photo ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-neutral-50 border-neutral-300'}`}>
                        <Camera className="w-3 h-3" /> {d.photo ? 'Foto ✓' : 'Unggah'}
                        <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => handlePhoto(w.id, e)} />
                      </label>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Catatan penimbangan (opsional)" className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
          <button type="submit" disabled={busy} className="px-5 py-2.5 rounded-xl bg-[#14261C] text-[#F7F6F2] text-xs font-bold cursor-pointer disabled:opacity-50">
            Simpan Hasil Penimbangan
          </button>
        </div>
      </form>

      <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-neutral-200 font-bold text-sm text-[#14261C]">Riwayat Penimbangan ({checks.length})</div>
        {checks.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral-500">Belum ada penimbangan stok harian.</div>
        ) : (
          <div className="divide-y divide-neutral-200">
            {checks.slice(0, 20).map((c) => (
              <div key={c.id} className="p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold text-[#14261C]">{c.dateKey} · <span className="uppercase">{c.session}</span> · {c.staffName}</div>
                  <div className="text-neutral-500">{c.items.length} bahan · {formatKojiDateTime(c.createdAt)}</div>
                </div>
                <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold uppercase ${c.status === 'audited' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}>{c.status}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ======================== MANAGEMENT BLIND AUDIT ======================== */
export function ManagementAuditTab({
  warehouseItems,
  checks,
  audits,
  resolveBearer,
  onRefresh,
  onToast,
}: {
  warehouseItems: WarehouseItem[];
  checks: ErpDailyStockCheck[];
  audits: ErpManagementAudit[];
  resolveBearer: () => Promise<string | null>;
  onRefresh: () => void;
  onToast: (m: string) => void;
}) {
  const [selectedCheckId, setSelectedCheckId] = useState('');
  const [blindQty, setBlindQty] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const pendingChecks = checks.filter((c) => c.status === 'submitted');

  const handleSubmitAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    const items = warehouseItems
      .filter((w) => blindQty[w.id] !== undefined && blindQty[w.id] !== '')
      .map((w) => ({
        itemId: w.id,
        itemName: w.name,
        unit: w.unit,
        unitCost: Number(w.costPerUnit ?? 0),
        systemQty: Number(w.currentStock ?? 0),
        blindActualQty: Number(blindQty[w.id] || 0),
      }));
    if (items.length === 0) {
      onToast('Isi minimal 1 angka blind recheck.');
      return;
    }
    setBusy(true);
    try {
      await erpApi.createBlindAudit(
        { stockCheckId: selectedCheckId || undefined, dateKey: todayKey(), session: 'spot', items, notes },
        await resolveBearer()
      );
      setBlindQty({});
      setNotes('');
      setSelectedCheckId('');
      onToast('Blind audit tersimpan! Perbandingan vs tim & sistem kini terbuka untuk review.');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan audit.');
    } finally {
      setBusy(false);
    }
  };

  const handleReview = async (id: string, decision: 'approve' | 'reject') => {
    try {
      await erpApi.reviewAudit(id, decision, '', await resolveBearer());
      onToast(decision === 'approve' ? 'Koreksi disetujui & stok gudang otomatis disinkronkan!' : 'Koreksi audit ditolak.');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memproses review audit.');
    }
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleSubmitAudit} className="bg-white border border-neutral-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-bold text-sm text-[#14261C] inline-flex items-center gap-2">
              <EyeOff className="w-4 h-4 text-[#EA580C]" /> Blind Recheck Manajemen
            </div>
            <p className="text-xs text-neutral-500 m-0 mt-0.5">
              Input hasil hitung fisik independen tanpa melihat angka laporan tim. Selisih dihitung otomatis setelah dikirim.
            </p>
          </div>
          <select value={selectedCheckId} onChange={(e) => setSelectedCheckId(e.target.value)} className="px-3 py-1.5 rounded-lg border border-neutral-200 text-xs">
            <option value="">Spot Check Independen</option>
            {pendingChecks.map((c) => (
              <option key={c.id} value={c.id}>Bandingkan dg {c.dateKey} {c.session} ({c.staffName})</option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {warehouseItems.slice(0, 12).map((w) => (
            <div key={w.id} className="border border-neutral-200 rounded-xl p-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-semibold text-xs truncate text-[#14261C]">{w.name}</div>
                <div className="text-[11px] text-neutral-400">Blind input ({w.unit})</div>
              </div>
              <input type="number" step="any" min="0" value={blindQty[w.id] || ''} onChange={(e) => setBlindQty((p) => ({ ...p, [w.id]: e.target.value }))} placeholder="0" className="w-20 px-2 py-1 rounded border border-neutral-300 text-xs font-mono text-right" />
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
          <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Catatan audit..." className="flex-1 px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
          <button type="submit" disabled={busy} className="px-5 py-2.5 rounded-xl bg-[#14261C] text-[#F7F6F2] text-xs font-bold cursor-pointer disabled:opacity-50">
            Submit Blind Recheck &amp; Hitung Selisih
          </button>
        </div>
      </form>

      <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-neutral-200 font-bold text-sm text-[#14261C]">Hasil Perbandingan &amp; Approval Koreksi ({audits.length})</div>
        {audits.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral-500">Belum ada hasil audit manajemen.</div>
        ) : (
          <div className="divide-y divide-neutral-200">
            {audits.map((a) => (
              <div key={a.id} className="p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-xs text-[#14261C]">{a.dateKey} · {a.auditorName} · Selisih: <span className="font-mono text-[#EA580C]">{formatIDR(a.totalVarianceCost)}</span></div>
                    <div className="text-[11px] text-neutral-500">{formatKojiDateTime(a.createdAt)}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold uppercase ${
                      a.status === 'approved' ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : a.status === 'rejected' ? 'bg-red-50 text-red-800 border-red-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}>{a.status}</span>
                    {a.status === 'pending_review' && (
                      <>
                        <button type="button" onClick={() => handleReview(a.id, 'approve')} className="px-2.5 py-1 rounded bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer">Setujui Koreksi</button>
                        <button type="button" onClick={() => handleReview(a.id, 'reject')} className="px-2.5 py-1 rounded border border-red-300 text-red-700 text-[11px] font-semibold cursor-pointer">Tolak</button>
                      </>
                    )}
                  </div>
                </div>
                <div className="overflow-x-auto border border-neutral-100 rounded-lg">
                  <table className="w-full text-[11px]">
                    <thead className="bg-neutral-50 text-neutral-500 font-mono">
                      <tr>
                        <th className="text-left px-2.5 py-1.5">Bahan</th>
                        <th className="text-right px-2.5 py-1.5">Sistem</th>
                        <th className="text-right px-2.5 py-1.5">Tim</th>
                        <th className="text-right px-2.5 py-1.5">Audit</th>
                        <th className="text-right px-2.5 py-1.5">Selisih</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 font-mono">
                      {a.items.map((it) => (
                        <tr key={it.itemId}>
                          <td className="px-2.5 py-1.5 font-sans font-medium">{it.itemName}</td>
                          <td className="px-2.5 py-1.5 text-right">{it.systemQty} {it.unit}</td>
                          <td className="px-2.5 py-1.5 text-right">{it.teamReportedQty ?? '—'}</td>
                          <td className="px-2.5 py-1.5 text-right font-bold">{it.blindActualQty} {it.unit}</td>
                          <td className={`px-2.5 py-1.5 text-right font-bold ${it.varianceVsSystem === 0 ? 'text-emerald-700' : 'text-red-700'}`}>{it.varianceVsSystem > 0 ? `+${it.varianceVsSystem}` : it.varianceVsSystem}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ======================== CENTRAL WAREHOUSE & TRANSFERS ======================== */
export function CentralWarehouseTab({
  items,
  transfers,
  isWarehouseManager,
  resolveBearer,
  onRefresh,
  onToast,
}: {
  items: ErpCentralWarehouseItem[];
  transfers: ErpStockTransfer[];
  isWarehouseManager: boolean;
  resolveBearer: () => Promise<string | null>;
  onRefresh: () => void;
  onToast: (m: string) => void;
}) {
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('kg');
  const [stock, setStock] = useState('0');
  const [minStock, setMinStock] = useState('5');
  const [unitCost, setUnitCost] = useState('0');
  const [reqItemId, setReqItemId] = useState('');
  const [reqQty, setReqQty] = useState('1');

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await erpApi.saveWarehouseItem({ name, unit, stock: Number(stock), minStock: Number(minStock), unitCost: Number(unitCost) }, await resolveBearer());
      setName('');
      onToast('Stok gudang pusat disimpan.');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan stok gudang.');
    }
  };

  const handleRequestTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = items.find((i) => i.id === reqItemId) || items[0];
    if (!target) { onToast('Tambahkan item gudang pusat terlebih dahulu.'); return; }
    try {
      await erpApi.createTransfer({ items: [{ itemId: target.id, itemName: target.name, unit: target.unit, requestedQty: Number(reqQty || 1) }] }, await resolveBearer());
      onToast('Permintaan distribusi stok dikirim ke Gudang Pusat.');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal membuat permintaan.');
    }
  };

  const handleAdvance = async (id: string, status: string) => {
    try {
      await erpApi.advanceTransfer(id, status, await resolveBearer());
      onToast(`Status transfer diperbarui: ${status}`);
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memperbarui transfer.');
    }
  };

  return (
    <div className="space-y-5">
      {isWarehouseManager && (
        <form onSubmit={handleSaveItem} className="bg-white border border-neutral-200 rounded-2xl p-5 space-y-3">
          <div className="font-bold text-sm text-[#14261C] inline-flex items-center gap-2"><Warehouse className="w-4 h-4 text-[#EA580C]" /> Tambah / Update Stok Gudang Pusat</div>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama bahan" className="col-span-2 px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
            <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="Satuan" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
            <input type="number" min="0" value={stock} onChange={(e) => setStock(e.target.value)} placeholder="Stok" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
            <input type="number" min="0" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} placeholder="Harga/unit" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#14261C] text-[#F7F6F2] text-xs font-bold cursor-pointer"><Plus className="w-3.5 h-3.5 inline" /> Simpan</button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-neutral-200 font-bold text-sm text-[#14261C]">Persediaan Pusat ({items.length})</div>
          {items.length === 0 ? <div className="p-8 text-center text-xs text-neutral-500">Belum ada stok di gudang pusat.</div> : (
            <div className="divide-y divide-neutral-200">
              {items.map((i) => (
                <div key={i.id} className="px-4 py-3 flex justify-between items-center text-xs">
                  <div><div className="font-bold">{i.name}</div><div className="text-[11px] font-mono text-neutral-500">{i.sku}</div></div>
                  <div className="text-right font-mono">
                    <div className={i.stock <= i.minStock ? 'text-red-700 font-bold' : 'font-bold'}>{i.stock} {i.unit}</div>
                    {isWarehouseManager && <div className="text-[10px] text-neutral-500">{formatIDR(i.unitCost)}/{i.unit}</div>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <form onSubmit={handleRequestTransfer} className="bg-white border border-neutral-200 rounded-2xl p-4 space-y-2.5">
            <div className="font-bold text-xs text-[#14261C] inline-flex items-center gap-1.5"><Truck className="w-4 h-4 text-[#EA580C]" /> Permintaan Distribusi Outlet</div>
            <div className="flex gap-2">
              <select value={reqItemId} onChange={(e) => setReqItemId(e.target.value)} className="flex-1 px-2.5 py-2 rounded-lg border border-neutral-200 text-xs">
                {items.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.stock} {i.unit})</option>)}
              </select>
              <input type="number" min="1" value={reqQty} onChange={(e) => setReqQty(e.target.value)} className="w-20 px-2 py-2 rounded-lg border border-neutral-200 text-xs font-mono" />
              <button type="submit" className="px-3 py-2 rounded-lg bg-[#EA580C] text-white text-xs font-bold cursor-pointer">Minta</button>
            </div>
          </form>

          <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-neutral-200 font-bold text-sm text-[#14261C]">Transfer &amp; Penerimaan ({transfers.length})</div>
            {transfers.length === 0 ? <div className="p-8 text-center text-xs text-neutral-500">Belum ada permintaan transfer.</div> : (
              <div className="divide-y divide-neutral-200">
                {transfers.map((t) => (
                  <div key={t.id} className="p-3.5 text-xs space-y-1.5">
                    <div className="flex justify-between items-center">
                      <span className="font-mono font-bold">{t.requestNumber}</span>
                      <span className="px-2 py-0.5 rounded border bg-neutral-50 text-[10px] font-semibold uppercase">{t.status}</span>
                    </div>
                    <div className="text-neutral-600">{t.items.map((it) => `${it.itemName} (${it.requestedQty} ${it.unit})`).join(', ')}</div>
                    <div className="flex gap-1.5">
                      {t.status === 'requested' && isWarehouseManager && <button type="button" onClick={() => handleAdvance(t.id, 'approved')} className="px-2.5 py-1 rounded bg-sky-700 text-white text-[11px] font-semibold cursor-pointer">Approve</button>}
                      {t.status === 'approved' && isWarehouseManager && <button type="button" onClick={() => handleAdvance(t.id, 'shipped')} className="px-2.5 py-1 rounded bg-[#EA580C] text-white text-[11px] font-semibold cursor-pointer">Kirim</button>}
                      {t.status === 'shipped' && <button type="button" onClick={() => handleAdvance(t.id, 'received')} className="px-2.5 py-1 rounded bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1"><PackageCheck className="w-3 h-3" /> Terima</button>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ======================== SUPPLIERS ======================== */
export function SuppliersTab({
  suppliers,
  resolveBearer,
  onRefresh,
  onToast,
}: {
  suppliers: ErpSupplier[];
  resolveBearer: () => Promise<string | null>;
  onRefresh: () => void;
  onToast: (m: string) => void;
}) {
  const [name, setName] = useState('');
  const [contactName, setContactName] = useState('');
  const [phone, setPhone] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('NET 14');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await erpApi.saveSupplier({ name, contactName, phone, paymentTerms, rating: 5 }, await resolveBearer());
      setName(''); setContactName(''); setPhone('');
      onToast('Data supplier disimpan.');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan supplier.');
    }
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleSave} className="bg-white border border-neutral-200 rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-5 gap-2.5">
        <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama Supplier" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
        <input value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="PIC / Kontak" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
        <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="No. WA / Telp" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
        <select value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} className="px-2.5 py-2 rounded-lg border border-neutral-200 text-xs">
          <option>COD</option><option>NET 7</option><option>NET 14</option><option>NET 30</option>
        </select>
        <button type="submit" className="px-4 py-2 rounded-lg bg-[#14261C] text-[#F7F6F2] text-xs font-bold cursor-pointer">Tambah Supplier</button>
      </form>
      <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-neutral-200 font-bold text-sm">Database Supplier ({suppliers.length})</div>
        {suppliers.length === 0 ? <div className="p-8 text-center text-xs text-neutral-500">Belum ada supplier terdaftar.</div> : (
          <div className="divide-y divide-neutral-200">
            {suppliers.map((s) => (
              <div key={s.id} className="p-4 flex justify-between items-center text-xs">
                <div>
                  <div className="font-bold text-[#14261C]">{s.name}</div>
                  <div className="text-neutral-500">{s.contactName} · {s.phone || '—'}</div>
                </div>
                <span className="px-2 py-0.5 rounded bg-neutral-100 border border-neutral-200 font-mono text-[11px]">{s.paymentTerms}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ======================== PURCHASE ORDERS ======================== */
export function PurchaseOrderTab({
  pos,
  suppliers,
  isManagerOrOwner,
  canFinance,
  resolveBearer,
  onRefresh,
  onToast,
}: {
  pos: ErpPurchaseOrder[];
  suppliers: ErpSupplier[];
  isManagerOrOwner: boolean;
  canFinance: boolean;
  resolveBearer: () => Promise<string | null>;
  onRefresh: () => void;
  onToast: (m: string) => void;
}) {
  const [supplierName, setSupplierName] = useState(suppliers[0]?.name || '');
  const [itemName, setItemName] = useState('');
  const [unit, setUnit] = useState('kg');
  const [qty, setQty] = useState('1');
  const [unitPrice, setUnitPrice] = useState('0');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) return;
    try {
      const sup = suppliers.find((s) => s.name === supplierName);
      await erpApi.createPO(
        {
          supplierId: sup?.id || '',
          supplierName: supplierName || 'Supplier Umum',
          items: [{ itemName, unit, qty: Number(qty || 1), unitPrice: Number(unitPrice || 0) }],
        },
        await resolveBearer()
      );
      setItemName('');
      onToast('Permintaan Purchase Order dibuat.');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal membuat PO.');
    }
  };

  const advance = async (id: string, body: Record<string, unknown>, msg: string) => {
    try {
      await erpApi.advancePO(id, body, await resolveBearer());
      onToast(msg);
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memperbarui PO.');
    }
  };

  const totalPO = useMemo(() => pos.filter((p) => p.status !== 'rejected').reduce((s, p) => s + p.totalAmount, 0), [pos]);

  return (
    <div className="space-y-5">
      <form onSubmit={handleCreate} className="bg-white border border-neutral-200 rounded-2xl p-5 space-y-3">
        <div className="font-bold text-sm text-[#14261C] inline-flex items-center gap-2"><ShoppingCart className="w-4 h-4 text-[#EA580C]" /> Permintaan Pembelian / Purchase Order</div>
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
          <input list="po-sup-list" value={supplierName} onChange={(e) => setSupplierName(e.target.value)} placeholder="Supplier" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
          <datalist id="po-sup-list">{suppliers.map((s) => <option key={s.id} value={s.name} />)}</datalist>
          <input required value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="Nama barang" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
          <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="Satuan" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs" />
          <input type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Qty" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono" />
          <input type="number" min="0" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} placeholder="Harga/unit" className="px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono" />
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#14261C] text-[#F7F6F2] text-xs font-bold cursor-pointer">Buat PO</button>
        </div>
      </form>

      <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-neutral-200 font-bold text-sm text-[#14261C] inline-flex items-center gap-2">
          <ClipboardList className="w-4 h-4 text-[#EA580C]" /> Alur Purchase Order ({pos.length}) · Total {formatIDR(totalPO)}
        </div>
        {pos.length === 0 ? <div className="p-8 text-center text-xs text-neutral-500">Belum ada Purchase Order.</div> : (
          <div className="divide-y divide-neutral-200">
            {pos.map((p) => (
              <div key={p.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-mono font-bold text-[#14261C]">{p.poNumber} · {p.supplierName} · {formatIDR(p.totalAmount)}</div>
                  <div className="text-neutral-600">{p.items.map((i) => `${i.itemName} ${i.qty} ${i.unit}`).join(', ')}</div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold uppercase text-neutral-600 mr-1">{p.status}</span>
                  <button
                    type="button"
                    onClick={() => {
                      const ok = printPurchaseOrderSheet(p, 'Koji Space');
                      onToast(ok ? `PO ${p.poNumber} siap dicetak.` : 'Gagal membuka pratinjau cetak.');
                    }}
                    className="px-2.5 py-1 rounded border border-neutral-300 bg-white hover:bg-neutral-50 text-[11px] font-semibold text-[#14261C] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="w-3 h-3" /> Cetak PO
                  </button>
                  {p.status === 'requested' && isManagerOrOwner && <button type="button" onClick={() => advance(p.id, { status: 'approved' }, 'PO disetujui.')} className="px-2.5 py-1 rounded bg-sky-700 text-white text-[11px] font-semibold cursor-pointer">Approve</button>}
                  {p.status === 'approved' && <button type="button" onClick={() => advance(p.id, { status: 'ordered' }, 'PO dikirim ke supplier.')} className="px-2.5 py-1 rounded bg-[#14261C] text-white text-[11px] font-semibold cursor-pointer">Kirim Order</button>}
                  {p.status === 'ordered' && <button type="button" onClick={() => advance(p.id, { status: 'received' }, 'Barang diterima & masuk gudang.')} className="px-2.5 py-1 rounded bg-amber-600 text-white text-[11px] font-semibold cursor-pointer">Terima Barang</button>}
                  {p.status === 'received' && <button type="button" onClick={() => advance(p.id, { status: 'invoiced', invoiceNumber: `INV-${p.poNumber}`, invoiceAmount: p.totalAmount }, 'Invoice diverifikasi.')} className="px-2.5 py-1 rounded bg-violet-700 text-white text-[11px] font-semibold cursor-pointer">Verif Invoice</button>}
                  {p.status === 'invoiced' && canFinance && <button type="button" onClick={() => advance(p.id, { status: 'paid' }, 'PO dibayar & tercatat ke Cashbook!')} className="px-2.5 py-1 rounded bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Bayar</button>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
