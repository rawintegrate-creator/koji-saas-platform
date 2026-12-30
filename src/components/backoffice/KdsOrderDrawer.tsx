import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  ArrowDownToLine,
  Ban,
  CheckCircle2,
  Clock,
  Lock,
  MessageCircle,
  PackageCheck,
  Printer,
  ReceiptText,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  KojiOrder,
  KojiProduct,
  OrderInternalNote,
  OrderStatus,
  PaymentStatus,
  ProductRecipe,
  StaffRole,
  StoreConfig,
  WarehouseItem,
  formatIDR,
  formatKojiDateTime,
  getOrderPaymentExpiresAtMs,
} from '../../data/kojiOpsData';
import { OperationType, db, handleFirestoreError } from '../../firebase';
import { computeOrderCogs } from '../../utils/warehouseInventory';
import {
  loadThermalPaperWidth,
  printKitchenTicket,
  printThermalReceipt,
} from '../../utils/thermalPrint';
import { OrderChatPanel } from './OrderChatPanel';

const CANCEL_PRESETS = [
  'Stok bahan baku habis',
  'Permintaan pembatalan dari pelanggan',
  'QRIS kedaluwarsa / tidak dibayar',
];

export type KdsDrawerTab = 'detail' | 'chat';

interface KdsOrderDrawerProps {
  order: KojiOrder | null;
  initialTab?: KdsDrawerTab;
  kdsDark?: boolean;
  currentUserUid: string;
  staffName: string;
  staffRole: StaffRole;
  recipes: ProductRecipe[];
  warehouseItems: WarehouseItem[];
  products?: KojiProduct[];
  storeConfig?: StoreConfig;
  canDeleteOrder?: boolean;
  useServerOps?: boolean;
  portalToken?: string | null;
  onClose: () => void;
  onUpdateOrder: (
    order: KojiOrder,
    patch: {
      status?: OrderStatus;
      paymentStatus?: PaymentStatus;
      confirmToPos?: boolean;
      cancelReason?: string;
    }
  ) => Promise<void>;
  onDeleteOrder?: (orderId: string) => Promise<void>;
}

export const KdsOrderDrawer: React.FC<KdsOrderDrawerProps> = ({
  order,
  initialTab = 'detail',
  kdsDark = false,
  currentUserUid,
  staffName,
  staffRole,
  recipes,
  warehouseItems,
  products = [],
  storeConfig,
  canDeleteOrder = false,
  useServerOps = false,
  portalToken = null,
  onClose,
  onUpdateOrder,
  onDeleteOrder,
}) => {
  const [activeTab, setActiveTab] = useState<KdsDrawerTab>(initialTab);
  const [busyAction, setBusyAction] = useState(false);
  const [cancelMode, setCancelMode] = useState(false);
  const [cancelReason, setCancelReason] = useState(CANCEL_PRESETS[0]);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Staff-Only Internal Notes state
  const [internalNotes, setInternalNotes] = useState<OrderInternalNote[]>([]);
  const [noteInput, setNoteInput] = useState('');
  const [sendingNote, setSendingNote] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const notesScrollRef = useRef<HTMLDivElement | null>(null);

  // 1-second TTL ticker for pending unpaid orders
  const [nowMs, setNowMs] = useState(() => Date.now());
  const needsTtl =
    Boolean(order) &&
    order?.status === 'pending' &&
    order?.paymentStatus !== 'paid' &&
    !order?.posConfirmed;

  useEffect(() => {
    setActiveTab(initialTab);
    setCancelMode(false);
    setConfirmDelete(false);
    setNoteError(null);
  }, [order?.id, initialTab]);

  useEffect(() => {
    if (!needsTtl) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [needsTtl]);

  // Mark customer chat read whenever staff views Live Chat tab for this order
  useEffect(() => {
    if (!order || activeTab !== 'chat') return;
    try {
      window.localStorage.setItem(`koji_kds_chat_read_${order.id}`, String(Date.now()));
      window.dispatchEvent(
        new CustomEvent('koji-kds-chat-read', { detail: { orderId: order.id } })
      );
    } catch {
      // ignore storage errors
    }
  }, [order, activeTab]);

  // Subscribe to staff-only internalNotes (Server-Ops REST API or legacy Firestore subcollection)
  useEffect(() => {
    if (!order?.id) {
      setInternalNotes([]);
      return;
    }
    if (useServerOps) {
      let cancelled = false;
      const headers: Record<string, string> = {};
      if (portalToken) headers.Authorization = `Bearer ${portalToken}`;
      fetch(`/api/ops/orders/${encodeURIComponent(order.id)}/notes`, {
        credentials: 'include',
        headers,
      })
        .then(async (res) => {
          if (!res.ok) return;
          const data = (await res.json()) as { notes?: OrderInternalNote[] };
          if (!cancelled && Array.isArray(data.notes)) {
            setInternalNotes(data.notes);
          }
        })
        .catch(() => undefined);
      return () => {
        cancelled = true;
      };
    }
    const q = query(
      collection(db, 'orders', order.id, 'internalNotes'),
      orderBy('createdAt', 'asc')
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setInternalNotes(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<OrderInternalNote, 'id'>),
          }))
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `orders/${order.id}/internalNotes`);
      }
    );
    return () => unsub();
  }, [order?.id, order?.updatedAt, useServerOps, portalToken]);

  useEffect(() => {
    if (notesScrollRef.current) {
      notesScrollRef.current.scrollTop = notesScrollRef.current.scrollHeight;
    }
  }, [internalNotes.length]);

  const cogsMetrics = useMemo(() => {
    if (!order) return { cogs: 0, profit: 0, marginPct: 0 };
    const computed =
      typeof order.cogsAmount === 'number' && order.cogsAmount > 0
        ? order.cogsAmount
        : computeOrderCogs(order.items, recipes, warehouseItems);
    const profit = Math.max(0, order.total - computed);
    const marginPct = order.total > 0 ? Number(((profit / order.total) * 100).toFixed(1)) : 0;
    return { cogs: computed, profit, marginPct };
  }, [order, recipes, warehouseItems]);

  if (!order) return null;

  const expiresAtMs = needsTtl ? getOrderPaymentExpiresAtMs(order) : 0;
  const ttlSec = expiresAtMs > 0 ? Math.max(0, Math.floor((expiresAtMs - nowMs) / 1000)) : 0;
  const ttlText =
    expiresAtMs > 0
      ? `${String(Math.floor(ttlSec / 60)).padStart(2, '0')}:${String(ttlSec % 60).padStart(2, '0')}`
      : null;

  const handleStatusAction = async (patch: {
    status?: OrderStatus;
    paymentStatus?: PaymentStatus;
    confirmToPos?: boolean;
    cancelReason?: string;
  }) => {
    if (busyAction) return;
    setBusyAction(true);
    try {
      await onUpdateOrder(order, patch);
      if (patch.status === 'cancelled') {
        setCancelMode(false);
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handleSendInternalNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = noteInput.trim().slice(0, 500);
    if (!clean || sendingNote) return;
    setSendingNote(true);
    setNoteError(null);
    if (useServerOps) {
      try {
        const csrfMatch =
          typeof document !== 'undefined'
            ? document.cookie.match(/(?:^|;\s*)koji_staff_csrf=([^;]+)/)
            : null;
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        };
        if (portalToken) headers.Authorization = `Bearer ${portalToken}`;
        if (csrfMatch?.[1]) headers['X-CSRF-Token'] = decodeURIComponent(csrfMatch[1]);
        const res = await fetch(`/api/ops/orders/${encodeURIComponent(order.id)}/notes`, {
          method: 'POST',
          credentials: 'include',
          headers,
          body: JSON.stringify({ text: clean }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          notes?: OrderInternalNote[];
        };
        if (!res.ok) {
          throw new Error(data.error || 'Gagal menyimpan catatan internal staf.');
        }
        if (Array.isArray(data.notes)) {
          setInternalNotes(data.notes);
        }
        setNoteInput('');
      } catch (err) {
        setNoteError(err instanceof Error ? err.message : 'Gagal menyimpan catatan internal staf.');
      } finally {
        setSendingNote(false);
      }
      return;
    }
    const noteId = `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(db, 'orders', order.id, 'internalNotes', noteId), {
        id: noteId,
        orderId: order.id,
        senderUid: currentUserUid,
        senderName: (staffName || 'Tim Koji').trim().slice(0, 80),
        senderRole: staffRole,
        text: clean,
        createdAt: serverTimestamp(),
      });
      setNoteInput('');
    } catch (err) {
      setNoteError('Gagal menyimpan catatan internal staf.');
      try {
        handleFirestoreError(
          err,
          OperationType.CREATE,
          `orders/${order.id}/internalNotes/${noteId}`
        );
      } catch {
        // surfaced cleanly via noteError
      }
    } finally {
      setSendingNote(false);
    }
  };

  const primaryCta =
    order.status === 'pending' && !order.posConfirmed
      ? {
          label: 'Tarik ke POS & Mulai Buat',
          patch: { status: 'preparing' as const, confirmToPos: true },
          Icon: ArrowDownToLine,
          cls: 'bg-[#E85B19] hover:bg-[#C2410C] text-white',
        }
      : order.status === 'pending'
      ? {
          label: 'Mulai Racik (Brewing)',
          patch: { status: 'preparing' as const, confirmToPos: true },
          Icon: Sparkles,
          cls: 'bg-[#E85B19] hover:bg-[#C2410C] text-white',
        }
      : order.status === 'preparing'
      ? {
          label: 'Pesanan Siap',
          patch: { status: 'ready' as const },
          Icon: Sparkles,
          cls: 'bg-[#181B1D] hover:bg-[#233D2B] text-[#F7F6F2]',
        }
      : order.status === 'ready'
      ? {
          label: 'Selesai / Diambil',
          patch: { status: 'completed' as const },
          Icon: PackageCheck,
          cls: 'bg-emerald-600 hover:bg-emerald-700 text-white',
        }
      : null;

  return (
    <div className={kdsDark ? 'dark' : ''}>
      <div className="fixed inset-0 z-[100] flex justify-end">
        <div
          className="fixed inset-0 bg-black/55 backdrop-blur-[1px]"
          onClick={onClose}
          aria-hidden="true"
        />

        <aside
          className="relative z-10 w-full max-w-lg h-full flex flex-col bg-white dark:bg-[#122117] text-neutral-900 dark:text-[#F7F6F2] border-l border-neutral-200 dark:border-white/10 shadow-2xl"
          role="dialog"
          aria-label={`Detail & Chat ${order.orderNumber}`}
        >
          {/* Drawer Header */}
          <div className="px-5 py-4 border-b border-neutral-200 dark:border-white/10 flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono font-bold text-lg tracking-tight tabular-nums">
                  {order.orderNumber}
                </span>
                <span
                  className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded border ${
                    order.posConfirmed
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                      : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                  }`}
                >
                  {order.posConfirmed ? 'POS Gate Aktif' : 'Menunggu Tarik POS'}
                </span>
              </div>
              <div className="text-xs text-neutral-500 dark:text-[#F7F6F2]/60 mt-0.5 truncate">
                {order.orderChannel || order.orderType} · {formatKojiDateTime(order.createdAt)}
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] rounded-xl border border-neutral-200 dark:border-white/10 hover:bg-neutral-100 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
              aria-label="Tutup panel pesanan"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 2-Tab Bar */}
          <div className="px-5 py-2.5 border-b border-neutral-200 dark:border-white/10 grid grid-cols-2 gap-2 shrink-0 bg-neutral-50 dark:bg-[#122117]">
            <button
              type="button"
              onClick={() => setActiveTab('detail')}
              className={`min-h-[44px] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                activeTab === 'detail'
                  ? 'bg-[#181B1D] text-[#F7F6F2] dark:bg-[#E85B19] dark:text-white'
                  : 'bg-white dark:bg-[#1A2E23] text-neutral-700 dark:text-[#F7F6F2]/75 border border-neutral-200 dark:border-white/10'
              }`}
            >
              <ReceiptText className="w-3.5 h-3.5" />
              Detail Pesanan
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('chat')}
              className={`min-h-[44px] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                activeTab === 'chat'
                  ? 'bg-[#181B1D] text-[#F7F6F2] dark:bg-[#E85B19] dark:text-white'
                  : 'bg-white dark:bg-[#1A2E23] text-neutral-700 dark:text-[#F7F6F2]/75 border border-neutral-200 dark:border-white/10'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Live Chat &amp; Staf
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            {activeTab === 'detail' ? (
              <>
                {ttlText !== null && (
                  <div
                    className={`rounded-xl px-3.5 py-2.5 border text-xs font-mono flex items-center justify-between gap-2 tabular-nums ${
                      ttlSec === 0
                        ? 'bg-red-50 border-red-200 text-red-800 dark:bg-red-950/50 dark:border-red-500/30 dark:text-red-200'
                        : ttlSec <= 180
                        ? 'bg-amber-50 border-amber-300 text-amber-900 dark:bg-amber-950/40 dark:border-amber-500/30 dark:text-amber-200'
                        : 'bg-neutral-50 border-neutral-200 text-neutral-700 dark:bg-white/5 dark:border-white/10 dark:text-[#F7F6F2]/80'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      {ttlSec === 0 ? 'Batas bayar QRIS habis' : 'Batas QRIS otomatis'}
                    </span>
                    <span className="font-bold">{ttlText}</span>
                  </div>
                )}

                {order.status === 'cancelled' && order.cancelReason && (
                  <div className="rounded-xl p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/30 text-xs text-red-800 dark:text-red-200">
                    <span className="font-bold">Alasan Pembatalan:</span> {order.cancelReason}
                  </div>
                )}

                {/* Customer & Location Summary */}
                <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50/70 dark:bg-[#182C21] p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-neutral-500 dark:text-[#F7F6F2]/60">Pelanggan</span>
                    <span className="font-bold text-sm">{order.customerName}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-neutral-500 dark:text-[#F7F6F2]/60">Meja / Alamat</span>
                    <span className="font-semibold text-[#181B1D] dark:text-[#E85B19] text-right">
                      {order.tableOrAddress}
                    </span>
                  </div>
                  {order.customerPhone && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-neutral-500 dark:text-[#F7F6F2]/60">WhatsApp</span>
                      <span className="font-mono">{order.customerPhone}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-neutral-500 dark:text-[#F7F6F2]/60">Pembayaran</span>
                    <span className="font-mono font-semibold">
                      {order.paymentMethod || 'QRIS'} ·{' '}
                      {order.paymentStatus === 'paid'
                        ? 'Lunas'
                        : order.paymentStatus === 'pending_verification'
                        ? 'Verifikasi Kasir'
                        : order.paymentStatus}
                    </span>
                  </div>
                  {order.paymentMethod === 'Tunai' && order.cashTendered !== undefined && (
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-neutral-600 dark:text-[#F7F6F2]/70">
                      <span>Tunai: {formatIDR(order.cashTendered)}</span>
                      <span>Kembali: {formatIDR(order.changeAmount || 0)}</span>
                    </div>
                  )}
                  {order.paymentRef && (
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-neutral-500 dark:text-[#F7F6F2]/60">Ref Gateway</span>
                      <span className="font-mono">{order.paymentRef}</span>
                    </div>
                  )}
                  {order.posConfirmedBy && (
                    <div className="pt-1.5 border-t border-neutral-200 dark:border-white/10 text-[11px] font-mono text-emerald-700 dark:text-emerald-300">
                      Ditarik POS oleh {order.posConfirmedBy} ({formatKojiDateTime(order.posConfirmedAt)})
                    </div>
                  )}
                </div>

                {order.notes && (
                  <div className="rounded-xl p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs">
                    <span className="font-bold">Catatan Pelanggan:</span> {order.notes}
                  </div>
                )}

                {/* Items List */}
                <div className="rounded-xl border border-neutral-200 dark:border-white/10 overflow-hidden">
                  <div className="px-4 py-2.5 bg-neutral-50 dark:bg-[#182C21] border-b border-neutral-200 dark:border-white/10 text-[11px] font-mono uppercase tracking-wider text-neutral-500 dark:text-[#F7F6F2]/60">
                    Daftar Racikan Menu ({order.items.length})
                  </div>
                  <div className="divide-y divide-neutral-200 dark:divide-white/10">
                    {order.items.map((it, idx) => (
                      <div key={idx} className="px-4 py-2.5 flex items-start justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <div className="font-bold">
                            {it.qty}× {it.name}
                          </div>
                          {it.variant && (
                            <div className="text-[11px] font-mono text-[#E85B19] mt-0.5">
                              {it.variant}
                            </div>
                          )}
                        </div>
                        <span className="font-mono tabular-nums shrink-0 font-semibold">
                          {formatIDR(it.price * it.qty)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Financial, Discounts & COGS Margin Breakdown */}
                <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50/70 dark:bg-[#182C21] p-4 space-y-2 text-xs">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 dark:text-[#F7F6F2]/60">
                    Rincian Finansial &amp; Profitabilitas
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-600 dark:text-[#F7F6F2]/70">Subtotal</span>
                    <span className="font-mono tabular-nums">{formatIDR(order.subtotal)}</span>
                  </div>
                  {(order.bundleDiscount || 0) > 0 && (
                    <div className="flex justify-between text-[#E85B19]">
                      <span>Diskon Bundle</span>
                      <span className="font-mono tabular-nums">-{formatIDR(order.bundleDiscount || 0)}</span>
                    </div>
                  )}
                  {(order.tierDiscountApplied || 0) > 0 && (
                    <div className="flex justify-between text-[#E85B19]">
                      <span>Benefit Tier Koji</span>
                      <span className="font-mono tabular-nums">-{formatIDR(order.tierDiscountApplied || 0)}</span>
                    </div>
                  )}
                  {(order.appliedVoucherDiscount || 0) > 0 && (
                    <div className="flex justify-between text-[#E85B19]">
                      <span>Voucher Koji People</span>
                      <span className="font-mono tabular-nums">-{formatIDR(order.appliedVoucherDiscount || 0)}</span>
                    </div>
                  )}
                  {order.discount > 0 &&
                    !(order.bundleDiscount || order.tierDiscountApplied || order.appliedVoucherDiscount) && (
                      <div className="flex justify-between text-[#E85B19]">
                        <span>Diskon / Promo</span>
                        <span className="font-mono tabular-nums">-{formatIDR(order.discount)}</span>
                      </div>
                    )}
                  <div className="flex justify-between pt-2 border-t border-neutral-200 dark:border-white/10 text-sm font-bold">
                    <span>Total Tagihan</span>
                    <span className="font-mono tabular-nums">{formatIDR(order.total)}</span>
                  </div>
                  <div className="pt-2 border-t border-dashed border-neutral-200 dark:border-white/10 space-y-1 text-[11px]">
                    <div className="flex justify-between text-neutral-600 dark:text-[#F7F6F2]/70">
                      <span>Estimasi HPP / COGS Resep</span>
                      <span className="font-mono tabular-nums">{formatIDR(cogsMetrics.cogs)}</span>
                    </div>
                    <div className="flex justify-between font-semibold text-emerald-700 dark:text-emerald-300">
                      <span>Estimasi Gross Margin</span>
                      <span className="font-mono tabular-nums">
                        {formatIDR(cogsMetrics.profit)} ({cogsMetrics.marginPct}%)
                      </span>
                    </div>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="space-y-2.5 pt-1">
                  {storeConfig && (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          printKitchenTicket(order, storeConfig, products, loadThermalPaperWidth(), 'all')
                        }
                        className="min-h-[44px] px-3 rounded-xl border border-[#E85B19]/40 bg-orange-50 dark:bg-orange-950/40 text-[#C2410C] dark:text-orange-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-4 h-4" />
                        Cetak Tiket
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          printThermalReceipt(order, storeConfig, loadThermalPaperWidth(), staffName)
                        }
                        className="min-h-[44px] px-3 rounded-xl border border-[#DFE3DB] bg-[#181B1D] text-white hover:bg-[#E85B19] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Printer className="w-4 h-4" />
                        Cetak Struk
                      </button>
                    </div>
                  )}

                  {order.paymentStatus !== 'paid' && order.status !== 'cancelled' && (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => handleStatusAction({ paymentStatus: 'paid' })}
                      className="w-full min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Tandai Lunas (Verifikasi Pembayaran)
                    </button>
                  )}

                  {primaryCta && (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => handleStatusAction(primaryCta.patch)}
                      className={`w-full min-h-[48px] px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 ${primaryCta.cls}`}
                    >
                      <primaryCta.Icon className="w-4 h-4" />
                      {busyAction ? 'Memproses...' : primaryCta.label}
                    </button>
                  )}

                  {order.status !== 'completed' && order.status !== 'cancelled' && (
                    cancelMode ? (
                      <div className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50/70 dark:bg-red-950/30 p-3.5 space-y-2.5">
                        <div className="text-xs font-bold text-red-800 dark:text-red-200">
                          Konfirmasi Pembatalan Pesanan
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {CANCEL_PRESETS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setCancelReason(preset)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] border cursor-pointer ${
                                cancelReason === preset
                                  ? 'bg-red-700 text-white border-red-700'
                                  : 'bg-white dark:bg-[#1A2E23] text-neutral-700 dark:text-[#F7F6F2] border-neutral-200 dark:border-white/10'
                              }`}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                        <input
                          type="text"
                          maxLength={240}
                          value={cancelReason}
                          onChange={(e) => setCancelReason(e.target.value)}
                          placeholder="Tulis alasan pembatalan..."
                          className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#122117] border border-red-200 dark:border-white/15 text-xs"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setCancelMode(false)}
                            className="flex-1 min-h-[40px] rounded-lg border border-neutral-300 dark:border-white/15 bg-white dark:bg-transparent text-xs font-semibold cursor-pointer"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            disabled={busyAction || !cancelReason.trim()}
                            onClick={() =>
                              handleStatusAction({
                                status: 'cancelled',
                                cancelReason: cancelReason.trim(),
                              })
                            }
                            className="flex-1 min-h-[40px] rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            {busyAction ? 'Membatalkan...' : 'Konfirmasi Batalkan'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setCancelMode(true)}
                        className="w-full min-h-[44px] px-4 rounded-xl border border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        Batalkan Pesanan
                      </button>
                    )
                  )}

                  {canDeleteOrder && onDeleteOrder && (
                    <div className="pt-2 border-t border-neutral-200 dark:border-white/10 flex justify-end">
                      {confirmDelete ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(false)}
                            className="px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-white/15 text-xs cursor-pointer"
                          >
                            Urungkan
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteOrder(order.id)}
                            className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
                          >
                            Hapus Permanen
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(true)}
                          className="text-[11px] text-neutral-500 hover:text-red-600 inline-flex items-center gap-1 cursor-pointer bg-transparent border-0 p-1"
                        >
                          <Trash2 className="w-3 h-3" /> Hapus Record Order
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="space-y-4">
                {/* Mode 1: Real-time Customer Chat */}
                <div className="space-y-2">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 dark:text-[#F7F6F2]/60">
                    Mode 1 · Chat Langsung ke Pelanggan
                  </div>
                  <OrderChatPanel
                    orderId={order.id}
                    orderNumber={order.orderNumber}
                    orderStatus={order.status}
                    currentUserUid={currentUserUid}
                    senderName={staffName}
                    senderRole="staff"
                    darkTheme={kdsDark}
                  />
                </div>

                {/* Mode 2: Staff-Only Internal Coordination Notes */}
                <div className="rounded-xl border border-amber-300/70 dark:border-amber-500/30 bg-amber-50/60 dark:bg-[#1A2E23] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-950 dark:text-amber-200">
                      <ShieldAlert className="w-3.5 h-3.5 text-[#E85B19]" />
                      <span>Mode 2 · Catatan Internal Staf</span>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-200/70 dark:bg-amber-500/20 text-amber-950 dark:text-amber-200 text-[11px] font-mono font-semibold">
                      <Lock className="w-2.5 h-2.5" />
                      Tersembunyi dari Pelanggan
                    </span>
                  </div>

                  <div
                    ref={notesScrollRef}
                    className="max-h-44 overflow-y-auto space-y-2 rounded-lg p-2.5 bg-white/90 dark:bg-black/30 border border-amber-200/70 dark:border-white/10"
                  >
                    {internalNotes.length === 0 ? (
                      <div className="text-[11px] text-neutral-500 dark:text-[#F7F6F2]/60 text-center py-3">
                        Belum ada catatan internal antar Barista, Dapur &amp; Kasir untuk order ini.
                      </div>
                    ) : (
                      internalNotes.map((n) => (
                        <div
                          key={n.id}
                          className="rounded-lg bg-amber-50 dark:bg-white/5 border border-amber-200/70 dark:border-white/10 px-3 py-2 text-xs space-y-0.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-neutral-500 dark:text-[#F7F6F2]/60">
                            <span className="font-bold text-neutral-800 dark:text-[#F7F6F2]">
                              {n.senderName} ({n.senderRole.toUpperCase()})
                            </span>
                            <span>{formatKojiDateTime(n.createdAt)}</span>
                          </div>
                          <div className="text-neutral-900 dark:text-[#F7F6F2] leading-snug">
                            {n.text}
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {noteError && (
                    <div className="text-[11px] text-red-700 dark:text-red-300">{noteError}</div>
                  )}

                  <form onSubmit={handleSendInternalNote} className="flex gap-1.5">
                    <input
                      type="text"
                      maxLength={500}
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="Tulis koordinasi dapur/bar (misal: ganti oat milk)..."
                      className="flex-1 min-h-[42px] px-3 rounded-lg bg-white dark:bg-[#122117] border border-amber-300/70 dark:border-white/15 text-xs focus:outline-none focus:border-[#E85B19]"
                    />
                    <button
                      type="submit"
                      disabled={!noteInput.trim() || sendingNote}
                      className="min-h-[42px] px-3.5 rounded-lg bg-[#181B1D] dark:bg-[#E85B19] text-[#F7F6F2] dark:text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45 shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
