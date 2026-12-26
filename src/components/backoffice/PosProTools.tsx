import React, { useMemo, useState } from 'react';
import {
  Banknote,
  Calculator,
  Clock,
  PauseCircle,
  PlayCircle,
  Plus,
  Minus,
  Trash2,
  Users,
  Wallet,
  X,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import {
  OrderChannel,
  OrderItem,
  PaymentMethod,
  formatIDR,
} from '../../data/kojiOpsData';

export interface HeldOrder {
  id: string;
  label: string;
  createdAt: number;
  channel: OrderChannel;
  tableOrAddress: string;
  customerName: string;
  customerPhone: string;
  notes: string;
  cart: OrderItem[];
  discountInput: number;
  paymentMethod: PaymentMethod;
}

export interface CashShiftMovement {
  id: string;
  type: 'in' | 'out';
  amount: number;
  reason: string;
  at: number;
}

export interface CashShiftState {
  openedAt: number | null;
  openedBy: string;
  openingFloat: number;
  movements: CashShiftMovement[];
  closedAt?: number | null;
  closingCount?: number | null;
}

export interface SplitTenderLine {
  method: PaymentMethod;
  amount: number;
}

export interface ModifierOption {
  label: string;
  priceDelta: number;
  group: 'temp' | 'sugar' | 'addon' | 'spice';
}

export const QUICK_MODIFIER_OPTIONS: ModifierOption[] = [
  { label: 'Ice', priceDelta: 0, group: 'temp' },
  { label: 'Hot', priceDelta: 0, group: 'temp' },
  { label: 'Normal Sugar', priceDelta: 0, group: 'sugar' },
  { label: 'Less Sugar', priceDelta: 0, group: 'sugar' },
  { label: 'No Sugar', priceDelta: 0, group: 'sugar' },
  { label: 'Less Ice', priceDelta: 0, group: 'temp' },
  { label: 'Extra Shot', priceDelta: 5000, group: 'addon' },
  { label: 'Oat Milk', priceDelta: 8000, group: 'addon' },
  { label: 'Upsize L', priceDelta: 6000, group: 'addon' },
  { label: 'Add Syrup', priceDelta: 4000, group: 'addon' },
  { label: 'Level 1', priceDelta: 0, group: 'spice' },
  { label: 'Level 2', priceDelta: 0, group: 'spice' },
  { label: 'Level 3', priceDelta: 0, group: 'spice' },
];

const HELD_KEY = 'koji_pos_held_orders_v1';
const SHIFT_KEY = 'koji_pos_cash_shift_v1';

export function loadHeldOrders(): HeldOrder[] {
  try {
    const raw = localStorage.getItem(HELD_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveHeldOrders(list: HeldOrder[]) {
  try {
    localStorage.setItem(HELD_KEY, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}

export function loadCashShift(defaultStaff: string): CashShiftState {
  try {
    const raw = localStorage.getItem(SHIFT_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return { openedAt: null, openedBy: defaultStaff, openingFloat: 300000, movements: [] };
}

export function saveCashShift(shift: CashShiftState) {
  try {
    localStorage.setItem(SHIFT_KEY, JSON.stringify(shift));
  } catch {
    // ignore
  }
}

export function PosHeldOrdersModal({
  heldOrders,
  onRecall,
  onDelete,
  onClose,
}: {
  heldOrders: HeldOrder[];
  onRecall: (order: HeldOrder) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[120] bg-black/45 backdrop-blur-xs flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="w-full max-w-lg rounded-3xl bg-[#F6F8F4] border border-white shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-[#16281B] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <PauseCircle className="w-5 h-5 text-[#A6B392]" />
            <div>
              <h3 className="text-sm font-extrabold">Open Bills / Pesanan Ditahan ({heldOrders.length})</h3>
              <p className="text-[11px] text-white/70">Klik Lanjutkan untuk mengembalikan item ke keranjang kasir.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 max-h-[60vh] overflow-y-auto space-y-2.5">
          {heldOrders.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#5A6A5C]">
              Belum ada pesanan yang ditahan. Gunakan tombol <b>Tahan Bill (F2)</b> saat tamu masih memilih menu.
            </div>
          ) : (
            heldOrders.map((h) => {
              const total = h.cart.reduce((s, it) => s + it.price * it.qty, 0);
              const qty = h.cart.reduce((s, it) => s + it.qty, 0);
              const mins = Math.max(0, Math.round((Date.now() - h.createdAt) / 60000));
              return (
                <div key={h.id} className="rounded-2xl bg-white border border-[#DCE3D8] p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold text-[#16281B] truncate">{h.label}</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#EEF2EC] text-[#34432D]">
                        {qty} item
                      </span>
                    </div>
                    <div className="text-[11px] text-[#5A6A5C] mt-0.5 flex items-center gap-1.5">
                      <Clock className="w-3 h-3" />
                      <span>{mins === 0 ? 'Baru saja' : `${mins} mnt lalu`}</span>
                      <span>·</span>
                      <span>{h.tableOrAddress || h.channel}</span>
                    </div>
                    <div className="text-xs font-black text-[#1A3A24] mt-1">{formatIDR(total)}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRecall(h)}
                      className="px-3 py-2 rounded-xl bg-[#1A3A24] text-white text-[11px] font-bold inline-flex items-center gap-1 hover:opacity-95"
                    >
                      <PlayCircle className="w-3.5 h-3.5" />
                      Lanjutkan
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(h.id)}
                      className="p-2 rounded-xl bg-red-50 text-red-600 hover:bg-red-100"
                      title="Hapus bill"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

export function PosModifierModal({
  item,
  onSave,
  onClose,
}: {
  item: OrderItem;
  onSave: (nextName: string, nextPrice: number) => void;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [note, setNote] = useState('');

  const toggle = (label: string) => {
    setSelected((prev) => (prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label]));
  };

  const addonTotal = useMemo(() => {
    return selected.reduce((sum, label) => {
      const found = QUICK_MODIFIER_OPTIONS.find((o) => o.label === label);
      return sum + (found?.priceDelta || 0);
    }, 0);
  }, [selected]);

  const handleApply = () => {
    const parts = [...selected];
    if (note.trim()) parts.push(note.trim());
    const baseName = item.name.replace(/\s*\([^)]*\)\s*$/, '');
    const nextName = parts.length > 0 ? `${baseName} (${parts.join(', ')})` : baseName;
    onSave(nextName, item.price + addonTotal);
  };

  return (
    <div className="fixed inset-0 z-[125] bg-black/45 backdrop-blur-xs flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-3xl bg-[#F6F8F4] border border-white shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-[#16281B] text-white flex items-center justify-between">
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-wider text-[#A6B392] font-bold">Quick Modifier &amp; Catatan</div>
            <h3 className="text-sm font-extrabold truncate">{item.name}</h3>
          </div>
          <button type="button" onClick={onClose} className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_MODIFIER_OPTIONS.map((opt) => {
              const active = selected.includes(opt.label);
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => toggle(opt.label)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold border transition ${
                    active
                      ? 'bg-[#1A3A24] text-white border-[#1A3A24]'
                      : 'bg-white text-[#2E3F30] border-[#DCE3D8] hover:border-[#1A3A24]/40'
                  }`}
                >
                  {opt.label}
                  {opt.priceDelta > 0 ? ` +${opt.priceDelta / 1000}k` : ''}
                </button>
              );
            })}
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#34432D] mb-1">Catatan Khusus Dapur / Bar</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Contoh: tanpa bawang, pisah es, alergi kacang..."
              className="w-full rounded-xl bg-white border border-[#DCE3D8] px-3 py-2 text-xs text-[#16281B] focus:outline-none focus:border-[#1A3A24]"
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-[#DCE3D8]">
            <div className="text-xs text-[#5A6A5C]">
              Tambahan: <b className="text-[#16281B]">{formatIDR(addonTotal)}</b>
            </div>
            <button
              type="button"
              onClick={handleApply}
              className="px-5 py-2.5 rounded-xl bg-[#1A3A24] text-white text-xs font-extrabold hover:opacity-95"
            >
              Terapkan Modifier
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PosSplitBillModal({
  total,
  onClose,
}: {
  total: number;
  onClose: () => void;
}) {
  const [guests, setGuests] = useState(2);
  const perGuest = guests > 0 ? Math.ceil(total / guests) : total;

  return (
    <div className="fixed inset-0 z-[125] bg-black/45 backdrop-blur-xs flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="w-full max-w-sm rounded-3xl bg-[#F6F8F4] border border-white shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-[#16281B] text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#A6B392]" />
            <h3 className="text-sm font-extrabold">Kalkulator Split Bill</h3>
          </div>
          <button type="button" onClick={onClose} className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-center">
          <div className="text-xs text-[#5A6A5C]">Total Tagihan Aktif</div>
          <div className="text-2xl font-black text-[#16281B]">{formatIDR(total)}</div>

          <div className="flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => setGuests((g) => Math.max(2, g - 1))}
              className="w-10 h-10 rounded-full bg-white border border-[#DCE3D8] flex items-center justify-center hover:bg-[#EEF2EC]"
            >
              <Minus className="w-4 h-4" />
            </button>
            <div>
              <div className="text-2xl font-black text-[#1A3A24]">{guests}</div>
              <div className="text-[10px] font-bold text-[#5A6A5C] uppercase">Orang</div>
            </div>
            <button
              type="button"
              onClick={() => setGuests((g) => Math.min(20, g + 1))}
              className="w-10 h-10 rounded-full bg-white border border-[#DCE3D8] flex items-center justify-center hover:bg-[#EEF2EC]"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <div className="rounded-2xl bg-[#1A3A24] text-white p-4">
            <div className="text-[10px] uppercase tracking-wider text-[#A6B392] font-bold">Bayar per Orang</div>
            <div className="text-2xl font-black mt-0.5">{formatIDR(perGuest)}</div>
          </div>

          <div className="flex flex-wrap justify-center gap-1.5">
            {[2, 3, 4, 5, 6].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setGuests(n)}
                className={`px-3 py-1 rounded-full text-xs font-bold border ${
                  guests === n ? 'bg-[#1A3A24] text-white border-[#1A3A24]' : 'bg-white text-[#2E3F30] border-[#DCE3D8]'
                }`}
              >
                {n} org
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function PosShiftDrawerModal({
  shift,
  staffName,
  cashSalesToday,
  onUpdateShift,
  onClose,
}: {
  shift: CashShiftState;
  staffName: string;
  cashSalesToday: number;
  onUpdateShift: (next: CashShiftState) => void;
  onClose: () => void;
}) {
  const [floatInput, setFloatInput] = useState(String(shift.openingFloat || 300000));
  const [mvType, setMvType] = useState<'in' | 'out'>('out');
  const [mvAmount, setMvAmount] = useState('');
  const [mvReason, setMvReason] = useState('');
  const [actualCash, setActualCash] = useState('');

  const cashIn = shift.movements.filter((m) => m.type === 'in').reduce((s, m) => s + m.amount, 0);
  const cashOut = shift.movements.filter((m) => m.type === 'out').reduce((s, m) => s + m.amount, 0);
  const expectedCash = (shift.openedAt ? shift.openingFloat : 0) + cashSalesToday + cashIn - cashOut;
  const variance = actualCash.trim() ? Number(actualCash) - expectedCash : null;

  const handleOpenShift = () => {
    onUpdateShift({
      openedAt: Date.now(),
      openedBy: staffName,
      openingFloat: Math.max(0, Number(floatInput) || 0),
      movements: [],
      closedAt: null,
      closingCount: null,
    });
  };

  const handleAddMovement = () => {
    const amt = Math.max(0, Math.round(Number(mvAmount) || 0));
    if (!amt || !mvReason.trim()) return;
    onUpdateShift({
      ...shift,
      movements: [
        { id: `mv_${Date.now()}`, type: mvType, amount: amt, reason: mvReason.trim(), at: Date.now() },
        ...shift.movements,
      ],
    });
    setMvAmount('');
    setMvReason('');
  };

  const handleCloseShift = () => {
    onUpdateShift({
      ...shift,
      closedAt: Date.now(),
      closingCount: Math.max(0, Math.round(Number(actualCash) || 0)),
    });
  };

  return (
    <div className="fixed inset-0 z-[125] bg-black/45 backdrop-blur-xs flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="w-full max-w-lg rounded-3xl bg-[#F6F8F4] border border-white shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-[#16281B] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Wallet className="w-5 h-5 text-[#A6B392]" />
            <div>
              <h3 className="text-sm font-extrabold">Shift Kasir &amp; Cash Drawer (X / Z-Report)</h3>
              <p className="text-[11px] text-white/70">
                {shift.openedAt && !shift.closedAt
                  ? `Shift Aktif · Dibuka oleh ${shift.openedBy}`
                  : 'Belum ada shift kasir yang sedang dibuka.'}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {!shift.openedAt || shift.closedAt ? (
            <div className="space-y-3">
              {shift.closedAt && (
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
                  <div>
                    <b>Z-Report Tersimpan.</b> Uang fisik akhir: <b>{formatIDR(shift.closingCount || 0)}</b> ·
                    Ekspektasi sistem: <b>{formatIDR(expectedCash)}</b>.
                  </div>
                </div>
              )}
              <label className="block text-xs font-bold text-[#16281B]">Modal Awal Laci Kas (Float)</label>
              <input
                type="number"
                value={floatInput}
                onChange={(e) => setFloatInput(e.target.value)}
                className="w-full rounded-xl bg-white border border-[#DCE3D8] px-3 py-2.5 text-sm font-bold text-[#16281B]"
              />
              <button
                type="button"
                onClick={handleOpenShift}
                className="w-full py-2.5 rounded-xl bg-[#1A3A24] text-white text-xs font-extrabold hover:opacity-95"
              >
                Buka Shift Kasir Baru
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                <div className="rounded-2xl bg-white border border-[#DCE3D8] p-2.5">
                  <div className="text-[10px] font-bold text-[#5A6A5C]">Modal Awal</div>
                  <div className="text-xs font-black text-[#16281B] mt-0.5">{formatIDR(shift.openingFloat)}</div>
                </div>
                <div className="rounded-2xl bg-white border border-[#DCE3D8] p-2.5">
                  <div className="text-[10px] font-bold text-[#5A6A5C]">Sales Tunai</div>
                  <div className="text-xs font-black text-emerald-700 mt-0.5">{formatIDR(cashSalesToday)}</div>
                </div>
                <div className="rounded-2xl bg-white border border-[#DCE3D8] p-2.5">
                  <div className="text-[10px] font-bold text-[#5A6A5C]">Kas Keluar</div>
                  <div className="text-xs font-black text-red-600 mt-0.5">-{formatIDR(cashOut)}</div>
                </div>
                <div className="rounded-2xl bg-[#1A3A24] text-white p-2.5">
                  <div className="text-[10px] font-bold text-[#A6B392]">Ekspektasi</div>
                  <div className="text-xs font-black mt-0.5">{formatIDR(expectedCash)}</div>
                </div>
              </div>

              {/* Petty cash movement */}
              <div className="rounded-2xl bg-white border border-[#DCE3D8] p-3.5 space-y-2.5">
                <div className="text-xs font-extrabold text-[#16281B] flex items-center gap-1.5">
                  <Banknote className="w-4 h-4 text-[#596B42]" />
                  Catat Kas Masuk / Keluar (Petty Cash)
                </div>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={mvType}
                    onChange={(e) => setMvType(e.target.value as 'in' | 'out')}
                    className="rounded-xl bg-[#F6F8F4] border border-[#DCE3D8] px-2.5 py-1.5 text-xs font-bold"
                  >
                    <option value="out">Kas Keluar (-)</option>
                    <option value="in">Kas Masuk (+)</option>
                  </select>
                  <input
                    type="number"
                    placeholder="Nominal (Rp)"
                    value={mvAmount}
                    onChange={(e) => setMvAmount(e.target.value)}
                    className="w-28 rounded-xl bg-[#F6F8F4] border border-[#DCE3D8] px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Keterangan (mis. beli es batu)"
                    value={mvReason}
                    onChange={(e) => setMvReason(e.target.value)}
                    className="flex-1 min-w-[140px] rounded-xl bg-[#F6F8F4] border border-[#DCE3D8] px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddMovement}
                    className="px-3 py-1.5 rounded-xl bg-[#1A3A24] text-white text-xs font-bold"
                  >
                    Catat
                  </button>
                </div>
                {shift.movements.length > 0 && (
                  <div className="space-y-1 max-h-24 overflow-y-auto pt-1">
                    {shift.movements.map((m) => (
                      <div key={m.id} className="flex items-center justify-between text-[11px] text-[#34432D]">
                        <span className="truncate">{m.reason}</span>
                        <span className={`font-bold shrink-0 ${m.type === 'in' ? 'text-emerald-700' : 'text-red-600'}`}>
                          {m.type === 'in' ? '+' : '-'}{formatIDR(m.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Close Shift Z-Report */}
              <div className="rounded-2xl bg-white border border-[#DCE3D8] p-3.5 space-y-2.5">
                <div className="text-xs font-extrabold text-[#16281B] flex items-center gap-1.5">
                  <Calculator className="w-4 h-4 text-[#596B42]" />
                  Tutup Shift (Hitung Uang Fisik &amp; Z-Report)
                </div>
                <input
                  type="number"
                  placeholder="Total uang tunai fisik di laci (Rp)"
                  value={actualCash}
                  onChange={(e) => setActualCash(e.target.value)}
                  className="w-full rounded-xl bg-[#F6F8F4] border border-[#DCE3D8] px-3 py-2 text-xs font-bold"
                />
                {variance !== null && (
                  <div
                    className={`rounded-xl px-3 py-2 text-xs font-bold flex items-center gap-1.5 ${
                      variance === 0
                        ? 'bg-emerald-50 text-emerald-800'
                        : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {variance === 0 ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                    <span>
                      Selisih: {variance === 0 ? 'PAS (Rp 0)' : `${variance > 0 ? '+' : ''}${formatIDR(variance)}`}
                    </span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleCloseShift}
                  disabled={!actualCash.trim()}
                  className="w-full py-2.5 rounded-xl bg-[#16281B] text-white text-xs font-extrabold disabled:opacity-40"
                >
                  Tutup Shift &amp; Simpan Z-Report
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
