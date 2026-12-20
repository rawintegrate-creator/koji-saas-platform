import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Award,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  Coffee,
  Copy,
  Edit3,
  Gift,
  Lock,
  MessageCircle,
  Minus,
  Plus,
  QrCode,
  Radio,
  Share2,
  ShieldCheck,
  Sparkles,
  Tag,
  Ticket,
  Trash2,
  Trophy,
  Users,
  Utensils,
  XCircle,
} from 'lucide-react';
import {
  BranchConfig,
  DEFAULT_BRANCHES,
  KOJI_REWARD_CATALOG,
  KojiMember,
  KojiOrder,
  KojiProduct,
  KojiRedemption,
  KojiRewardDefinition,
  OrderItem,
  OrderStatus,
  TIER_PERK_CONFIG,
  computeTierPerkDiscount,
  formatIDR,
  formatKojiDateTime,
  getFirestoreTimestampMs,
  getOrderPaymentExpiresAtMs,
  requiresProductModifiers,
} from '../../data/kojiOpsData';
import {
  DEFAULT_GROWTH_CONFIG,
  DEFAULT_HABIT_CAMPAIGNS,
  FullCircleClaim,
  GrowthGuardrailConfig,
  HABIT_PASS_ASSETS,
  HabitPassCampaign,
  HabitVisitRecord,
  PointLedgerEntry,
  ReferralRecord,
} from '../../data/kojiGrowthData';
import {
  calculatePointsFromNetSpend,
  checkFullCircleCompletion,
  generateMemberQrPayload,
  getMemberBalances,
} from '../../utils/kojiFlywheelEngine';
import { ResolvedQrContext } from '../../utils/qrGrowthService';
import { OrderChatPanel } from './OrderChatPanel';
import { QrCodeBox } from './QrCodeBox';
import { VoluntaryGoogleReviewCard } from './QrWelcomeExperience';

export interface ActiveLoyaltyPromo {
  kind: 'tier-perk' | 'redemption';
  label: string;
  discountAmount: number;
  minOrder: number;
  redemptionId?: string;
  pointsCost?: number;
}

const TRACK_STAGES: {
  key: Exclude<OrderStatus, 'cancelled'>;
  label: string;
  sublabel: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: 'pending', label: 'Pending', sublabel: 'Menunggu POS', Icon: Clock },
  { key: 'preparing', label: 'Brewing', sublabel: 'Sedang diracik', Icon: Coffee },
  { key: 'ready', label: 'Ready', sublabel: 'Siap diambil', Icon: Sparkles },
  { key: 'completed', label: 'Served', sublabel: 'Disajikan', Icon: Utensils },
];

const PAY_STATUS_LABEL: Record<string, { label: string; cls: string }> = {
  unpaid: { label: 'Belum Dibayar', cls: 'text-amber-800 bg-amber-50 border-amber-200' },
  waiting_payment: { label: 'Menunggu QRIS', cls: 'text-sky-800 bg-sky-50 border-sky-200' },
  pending_verification: {
    label: 'Menunggu Verifikasi',
    cls: 'text-violet-800 bg-violet-50 border-violet-200',
  },
  paid: { label: 'Lunas', cls: 'text-emerald-800 bg-emerald-50 border-emerald-200' },
  refunded: { label: 'Refund', cls: 'text-neutral-700 bg-neutral-100 border-neutral-300' },
};

function getStageIndex(status: OrderStatus): number {
  if (status === 'pending') return 0;
  if (status === 'preparing') return 1;
  if (status === 'ready') return 2;
  if (status === 'completed') return 3;
  return -1;
}

export function OrderProgressStepper({
  status,
  cancelReason,
}: {
  status: OrderStatus;
  cancelReason?: string;
}) {
  if (status === 'cancelled') {
    return (
      <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2.5 flex items-start gap-2 text-xs text-red-800">
        <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <div className="font-semibold">Pesanan ini dibatalkan.</div>
          {cancelReason ? (
            <div className="text-[11px] opacity-85">{cancelReason}</div>
          ) : (
            <div className="text-[11px] opacity-85">Silakan hubungi barista/kasir jika ada kendala.</div>
          )}
        </div>
      </div>
    );
  }

  const currentIdx = getStageIndex(status);
  const fillPct = Math.round((Math.max(0, currentIdx) / (TRACK_STAGES.length - 1)) * 100);

  return (
    <div className="pt-1 pb-0.5">
      <div className="relative flex items-start justify-between">
        {/* Background track */}
        <div className="absolute top-3.5 left-5 right-5 h-0.5 bg-[#14261C]/12" aria-hidden="true" />
        {/* Active progress fill */}
        <div
          className="absolute top-3.5 left-5 h-0.5 bg-[#14261C] transition-all duration-500"
          style={{ width: `calc((100% - 2.5rem) * ${fillPct / 100})` }}
          aria-hidden="true"
        />

        {TRACK_STAGES.map((stage, idx) => {
          const Icon = stage.Icon;
          const isReached = idx <= currentIdx;
          const isCurrent = idx === currentIdx;
          const isActivePulse = isCurrent && status !== 'completed';
          return (
            <div
              key={stage.key}
              className="relative z-10 flex flex-col items-center text-center w-1/4"
            >
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center border transition-all duration-300 ${
                  isCurrent
                    ? status === 'completed'
                      ? 'bg-[#14261C] text-[#F7F6F2] border-[#14261C] shadow-sm'
                      : 'bg-[#EA580C] text-white border-[#EA580C] shadow-md ring-4 ring-[#EA580C]/20'
                    : isReached
                    ? 'bg-[#14261C] text-[#F7F6F2] border-[#14261C]'
                    : 'bg-[#14261C]/6 text-[#14261C]/40 border-[#14261C]/20'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActivePulse ? 'animate-pulse' : ''}`} />
              </div>
              <span
                className={`mt-1.5 text-[11px] font-bold leading-tight ${
                  isCurrent
                    ? 'text-[#14261C]'
                    : isReached
                    ? 'text-[#14261C]'
                    : 'text-[#14261C]/45'
                }`}
              >
                {stage.label}
              </span>
              <span className="text-[11px] font-mono opacity-60 leading-tight mt-0.5">
                {stage.sublabel}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface TrackOrderCardProps {
  order: KojiOrder;
  compact?: boolean;
  products?: KojiProduct[];
  member?: KojiMember | null;
  redemptions?: KojiRedemption[];
  currentUserUid?: string;
  senderName?: string;
  branch?: BranchConfig;
  qrContext?: ResolvedQrContext | null;
  onShowQr?: (orderId: string) => void;
  onEditOrder?: (
    orderId: string,
    patch: { items: OrderItem[]; tableOrAddress: string; notes: string }
  ) => Promise<void>;
  onCancelOrder?: (orderId: string) => Promise<void>;
  onOpenTableService?: (order: KojiOrder) => void;
  onOpenShareMoment?: (order: KojiOrder) => void;
}

export function TrackOrderCard({
  order,
  compact = false,
  products = [],
  member = null,
  redemptions = [],
  currentUserUid,
  senderName,
  branch,
  qrContext,
  onShowQr,
  onEditOrder,
  onCancelOrder,
  onOpenTableService,
  onOpenShareMoment,
}: TrackOrderCardProps) {
  const [editing, setEditing] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [draftItems, setDraftItems] = useState<OrderItem[]>(order.items);
  const [draftTable, setDraftTable] = useState(order.tableOrAddress);
  const [draftNotes, setDraftNotes] = useState(order.notes || '');
  const [addProdId, setAddProdId] = useState('');
  const [addTemp, setAddTemp] = useState<'Iced' | 'Hot' | null>(null);
  const [addSugar, setAddSugar] = useState<'Normal Sugar' | 'Less Sugar' | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const needsPaymentTtl =
    order.status === 'pending' && order.paymentStatus !== 'paid' && !order.posConfirmed;

  useEffect(() => {
    if (!needsPaymentTtl) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [needsPaymentTtl]);

  const expiresAtMs = needsPaymentTtl ? getOrderPaymentExpiresAtMs(order) : 0;
  const remainingSec = expiresAtMs > 0 ? Math.max(0, Math.floor((expiresAtMs - nowMs) / 1000)) : 0;
  const countdownText =
    expiresAtMs > 0
      ? `${String(Math.floor(remainingSec / 60)).padStart(2, '0')}:${String(remainingSec % 60).padStart(2, '0')}`
      : null;

  const paySt = PAY_STATUS_LABEL[order.paymentStatus] || PAY_STATUS_LABEL.waiting_payment;
  const canShowQr = order.paymentStatus !== 'paid' && order.status !== 'cancelled';
  const isLive = order.status === 'pending' || order.status === 'preparing' || order.status === 'ready';
  const canEditBeforePay =
    order.status === 'pending' && order.paymentStatus !== 'paid' && !order.posConfirmed;

  const draftSubtotal = draftItems.reduce((s, it) => s + it.price * it.qty, 0);
  const previewBundleDisc = Math.min(draftSubtotal, Math.max(0, order.bundleDiscount || 0));
  const previewAfterBundle = Math.max(0, draftSubtotal - previewBundleDisc);
  const previewLoyaltyDisc =
    order.promoKind === 'tier-perk' && member
      ? computeTierPerkDiscount(member.tier, previewAfterBundle)
      : order.promoKind === 'redemption'
      ? Math.min(order.appliedVoucherDiscount || order.discount || 0, previewAfterBundle)
      : 0;
  const previewDiscount =
    order.promoKind === 'tier-perk' || order.promoKind === 'redemption'
      ? previewBundleDisc + previewLoyaltyDisc
      : Math.min(draftSubtotal, order.discount || 0);
  const draftTotal = Math.max(0, draftSubtotal - previewDiscount);

  const selectedAddProd = products.find((p) => p.id === addProdId) || null;
  const addRequiresModifiers = selectedAddProd
    ? requiresProductModifiers(selectedAddProd.category)
    : false;

  const startEditing = () => {
    setDraftItems(order.items.map((it) => ({ ...it })));
    setDraftTable(order.tableOrAddress);
    setDraftNotes(order.notes || '');
    const firstProd = products.find((p) => p.available && p.stock > 0);
    setAddProdId(firstProd?.id || '');
    setAddTemp(null);
    setAddSugar(null);
    setEditError(null);
    setEditing(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onEditOrder || savingEdit) return;
    if (draftItems.length === 0) {
      setEditError('Order harus memiliki minimal 1 item menu.');
      return;
    }
    if (order.promoKind === 'redemption' && order.appliedVoucherId) {
      const voucher = redemptions.find((r) => r.id === order.appliedVoucherId);
      const spec = voucher
        ? KOJI_REWARD_CATALOG.find((rw) => rw.id === voucher.rewardId)
        : undefined;
      const minOrder = spec?.minOrder ?? voucher?.discountAmount ?? order.appliedVoucherDiscount ?? 0;
      if (previewAfterBundle < minOrder) {
        setEditError(
          `Subtotal minimal ${formatIDR(minOrder)} karena ada voucher "${voucher?.rewardTitle || 'Koji'}" terpasang.`
        );
        return;
      }
    } else if (order.promoKind === 'tier-perk' && member) {
      const tierMin = TIER_PERK_CONFIG[member.tier].minOrder;
      if (previewAfterBundle < tierMin) {
        setEditError(
          `Subtotal minimal ${formatIDR(tierMin)} untuk Benefit Tier ${member.tier}.`
        );
        return;
      }
    } else if (draftSubtotal < previewDiscount) {
      setEditError(
        `Subtotal minimal ${formatIDR(previewDiscount)} karena ada diskon terpasang.`
      );
      return;
    }
    setSavingEdit(true);
    setEditError(null);
    try {
      await onEditOrder(order.id, {
        items: draftItems,
        tableOrAddress: draftTable.trim() || order.tableOrAddress,
        notes: draftNotes.trim(),
      });
      setEditing(false);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Gagal memperbarui order.');
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="bg-white/85 border border-[#14261C]/12 rounded-2xl p-4 space-y-3 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <span className="font-mono font-bold text-sm text-[#14261C]">{order.orderNumber}</span>
          {isLive && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EA580C]/15 text-[#C2410C] text-[11px] font-bold">
              <Radio className="w-2.5 h-2.5 animate-pulse" />
              LIVE
            </span>
          )}
          {order.status !== 'cancelled' && order.status !== 'completed' && (
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold ${
                order.posConfirmed
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {order.posConfirmed ? 'Dikonfirmasi POS · Diproses' : 'Menunggu Konfirmasi POS'}
            </span>
          )}
          {order.status === 'completed' && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
              <CheckCircle2 className="w-2.5 h-2.5" />
              Served
            </span>
          )}
        </div>
        <span className="text-[11px] font-mono opacity-60 shrink-0">
          {formatKojiDateTime(order.updatedAt || order.createdAt)}
        </span>
      </div>

      <OrderProgressStepper status={order.status} cancelReason={order.cancelReason} />

      <div className="text-xs opacity-80 flex flex-wrap items-center gap-1.5 pt-1">
        <span className="font-semibold text-[#14261C]">{order.orderChannel}</span>
        <span>·</span>
        <span>{order.tableOrAddress}</span>
        <span>·</span>
        <span className={`px-1.5 py-0.5 rounded border text-[11px] font-semibold ${paySt.cls}`}>
          {order.paymentMethod} ({paySt.label})
        </span>
      </div>

      {countdownText !== null && (
        <div
          className={`flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border text-[11px] font-mono tabular-nums ${
            remainingSec === 0
              ? 'bg-red-50 border-red-200 text-red-800'
              : remainingSec <= 180
              ? 'bg-amber-50 border-amber-300 text-amber-900 font-semibold'
              : 'bg-[#14261C]/5 border-[#14261C]/15 text-[#14261C]'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            {remainingSec === 0
              ? 'Batas pembayaran QRIS habis — pesanan segera dibatalkan otomatis.'
              : 'Selesaikan pembayaran QRIS sebelum:'}
          </span>
          <span className="font-bold">{countdownText}</span>
        </div>
      )}

      {/* Inline Pre-Payment Order Editor */}
      {editing && canEditBeforePay && (
        <form
          onSubmit={handleSaveEdit}
          className="rounded-xl bg-[#14261C]/5 border border-[#14261C]/20 p-3 space-y-2.5"
        >
          <div className="text-[11px] font-bold text-[#14261C]">
            Edit Pesanan (Tersedia Sebelum QRIS Lunas)
          </div>

          <div className="space-y-1.5">
            {draftItems.map((it, idx) => (
              <div
                key={`${it.productId}-${it.variant || 'std'}-${idx}`}
                className="flex items-center justify-between gap-2 bg-white/90 rounded-lg px-2.5 py-1.5 text-xs"
              >
                <div className="truncate flex-1">
                  <span className="font-medium">{it.name}</span>
                  {it.variant && (
                    <span className="text-[11px] text-[#14261C]/70 ml-1">({it.variant})</span>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setDraftItems((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, qty: Math.max(1, x.qty - 1) } : x
                        )
                      )
                    }
                    className="w-6 h-6 rounded border border-[#14261C]/15 flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="font-mono font-bold w-5 text-center tabular-nums">{it.qty}</span>
                  <button
                    type="button"
                    onClick={() => {
                      const prod = products.find((p) => p.id === it.productId);
                      const usedTotal = draftItems
                        .filter((d) => d.productId === it.productId)
                        .reduce((s, d) => s + d.qty, 0);
                      if (prod && usedTotal + 1 > prod.stock) {
                        setEditError(`Stok "${prod.name}" tersisa ${prod.stock}.`);
                        return;
                      }
                      setEditError(null);
                      setDraftItems((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, qty: x.qty + 1 } : x))
                      );
                    }}
                    className="w-6 h-6 rounded border border-[#14261C]/15 flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                  {draftItems.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraftItems((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-1 text-red-700 hover:bg-red-50 rounded cursor-pointer"
                      aria-label="Hapus item"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {products.length > 0 && (
            <div className="space-y-2">
              <div className="flex gap-1.5">
                <select
                  value={addProdId}
                  onChange={(e) => {
                    setAddProdId(e.target.value);
                    setAddTemp(null);
                    setAddSugar(null);
                    setEditError(null);
                  }}
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#14261C]/15 text-xs"
                >
                  {products
                    .filter((p) => p.available && p.stock > 0)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        + {p.name} ({formatIDR(p.price)})
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const p = products.find((x) => x.id === addProdId);
                    if (!p) return;
                    if (requiresProductModifiers(p.category) && (!addTemp || !addSugar)) {
                      setEditError('Pilih sajian suhu dan tingkat manis sebelum menambah minuman.');
                      return;
                    }
                    const usedTotal = draftItems
                      .filter((d) => d.productId === p.id)
                      .reduce((s, d) => s + d.qty, 0);
                    if (usedTotal + 1 > p.stock) {
                      setEditError(`Stok "${p.name}" tersisa ${p.stock}.`);
                      return;
                    }
                    const variant = requiresProductModifiers(p.category)
                      ? `${addTemp} · ${addSugar}`
                      : undefined;
                    setEditError(null);
                    setDraftItems((prev) => {
                      const idx = prev.findIndex(
                        (i) => i.productId === p.id && (i.variant || '') === (variant || '')
                      );
                      if (idx >= 0) {
                        return prev.map((i, k) => (k === idx ? { ...i, qty: i.qty + 1 } : i));
                      }
                      return [
                        ...prev,
                        {
                          productId: p.id,
                          name: p.name,
                          price: p.price,
                          qty: 1,
                          color: p.color,
                          ...(variant ? { variant } : {}),
                        },
                      ];
                    });
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#EA580C] text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  Tambah
                </button>
              </div>

              {addRequiresModifiers && (
                <div className="grid grid-cols-2 gap-1.5 bg-white/80 rounded-lg p-2 border border-[#14261C]/10">
                  <div className="flex gap-1">
                    {(['Iced', 'Hot'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setAddTemp(t)}
                        className={`flex-1 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                          addTemp === t
                            ? 'bg-[#14261C] text-[#F7F6F2] border-[#14261C]'
                            : 'bg-white text-[#14261C] border-[#14261C]/15'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-1">
                    {(['Normal Sugar', 'Less Sugar'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setAddSugar(s)}
                        className={`flex-1 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                          addSugar === s
                            ? 'bg-[#14261C] text-[#F7F6F2] border-[#14261C]'
                            : 'bg-white text-[#14261C] border-[#14261C]/15'
                        }`}
                      >
                        {s === 'Normal Sugar' ? 'Normal' : 'Less'}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              maxLength={180}
              value={draftTable}
              onChange={(e) => setDraftTable(e.target.value)}
              placeholder="Meja / Alamat"
              className="px-2.5 py-1.5 rounded-lg bg-white border border-[#14261C]/15 text-xs"
            />
            <input
              type="text"
              maxLength={250}
              value={draftNotes}
              onChange={(e) => setDraftNotes(e.target.value)}
              placeholder="Catatan Barista"
              className="px-2.5 py-1.5 rounded-lg bg-white border border-[#14261C]/15 text-xs"
            />
          </div>

          {editError && (
            <div className="text-[11px] text-red-700 bg-red-50 border border-red-200 px-2.5 py-1.5 rounded">
              {editError}
            </div>
          )}

          <div className="flex items-center justify-between pt-1">
            <span className="font-mono text-xs font-bold text-[#14261C] tabular-nums">
              Total Baru: {formatIDR(draftTotal)}
            </span>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="px-3 py-1.5 rounded-full border border-[#14261C]/20 text-[11px] font-semibold cursor-pointer bg-white"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-3.5 py-1.5 rounded-full bg-[#14261C] text-[#F7F6F2] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Check className="w-3 h-3" />
                {savingEdit ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </div>
        </form>
      )}

      {!editing && !compact && (
        <div className="border-t border-[#14261C]/10 pt-2 space-y-1.5">
          {order.items.map((it, idx) => (
            <div key={idx} className="flex justify-between text-xs gap-2">
              <div className="min-w-0">
                <span>
                  {it.qty}× {it.name}
                  {it.variant && (
                    <span className="text-[11px] opacity-65 ml-1">({it.variant})</span>
                  )}
                </span>
                {it.toppings && it.toppings.length > 0 && (
                  <div className="text-[11px] text-[#14261C]/65">
                    + {it.toppings.map((tp) => (typeof tp === 'string' ? tp : tp.name)).join(', ')}
                  </div>
                )}
              </div>
              <span className="font-mono tabular-nums shrink-0">{formatIDR(it.price * it.qty)}</span>
            </div>
          ))}
          {order.discount > 0 && (
            <div className="flex justify-between text-xs text-[#EA580C] font-medium">
              <span>Diskon / Reward</span>
              <span className="font-mono tabular-nums">-{formatIDR(order.discount)}</span>
            </div>
          )}
        </div>
      )}

      {!editing && !compact && order.notes && (
        <div className="text-[11px] opacity-75 bg-[#14261C]/6 px-2.5 py-1.5 rounded-lg">
          Catatan: {order.notes}
        </div>
      )}

      <div className="border-t border-[#14261C]/10 pt-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[11px] font-mono opacity-60">TOTAL</div>
          <div className="font-mono font-bold text-sm text-[#14261C]">{formatIDR(order.total)}</div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {canEditBeforePay && onEditOrder && !editing && (
            <button
              type="button"
              onClick={startEditing}
              className="px-2.5 py-1.5 rounded-full border border-[#14261C]/25 bg-white text-[#14261C] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer hover:bg-[#14261C]/5"
            >
              <Edit3 className="w-3 h-3" /> Edit Order
            </button>
          )}

          {canEditBeforePay && onCancelOrder && !editing && (
            confirmCancel ? (
              <button
                type="button"
                onClick={async () => {
                  await onCancelOrder(order.id);
                  setConfirmCancel(false);
                }}
                className="px-2.5 py-1.5 rounded-full bg-red-600 text-white text-[11px] font-bold cursor-pointer"
              >
                Yakin Batal?
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmCancel(true)}
                className="px-2.5 py-1.5 rounded-full border border-red-200 text-red-700 text-[11px] font-semibold cursor-pointer hover:bg-red-50"
              >
                Batalkan
              </button>
            )
          )}

          {onOpenTableService && (isLive || order.orderChannel === 'QR Meja') && order.status !== 'cancelled' && (
            <button
              type="button"
              onClick={() => onOpenTableService(order)}
              className="min-h-[34px] px-2.5 py-1.5 rounded-full border border-[#14261C]/20 bg-[#F7F6F2] text-[#14261C] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer hover:bg-[#14261C]/5"
            >
              <BellRing className="w-3 h-3 text-[#EA580C]" /> Layanan Meja
            </button>
          )}

          {currentUserUid && (isLive || chatOpen) && (
            <button
              type="button"
              onClick={() => setChatOpen((v) => !v)}
              className={`min-h-[34px] px-2.5 py-1.5 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                chatOpen
                  ? 'bg-[#EA580C] text-white border-[#EA580C]'
                  : 'bg-white border-[#14261C]/20 text-[#14261C] hover:bg-black/5'
              }`}
            >
              <MessageCircle className="w-3 h-3" />
              {chatOpen ? 'Tutup Chat' : 'Chat Barista'}
            </button>
          )}

          {canShowQr && onShowQr && (
            <button
              type="button"
              onClick={() => onShowQr(order.id)}
              className="min-h-[34px] px-3 py-1.5 rounded-full bg-[#14261C] text-[#F7F6F2] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer hover:bg-[#233D2B]"
            >
              <QrCode className="w-3 h-3" /> Kode Bayar
            </button>
          )}
        </div>
      </div>

      {!canEditBeforePay && order.status !== 'cancelled' && order.status !== 'completed' && (
        <div className="text-[11px] font-mono opacity-60">
          {order.paymentStatus === 'paid'
            ? 'Pesanan sudah dibayar lunas dan dikunci dari perubahan menu.'
            : order.posConfirmed
            ? 'Pesanan sudah dikonfirmasi POS dan dikunci dari perubahan menu.'
            : 'Barista sudah mulai mengerjakan pesanan ini. Perubahan menu tidak tersedia, pakai Chat Barista bila perlu.'}
        </div>
      )}

      {order.status === 'completed' && !compact && (
        <VoluntaryGoogleReviewCard
          branch={branch || DEFAULT_BRANCHES[0]}
          order={order}
          qrContext={qrContext}
          onOpenShareMoment={onOpenShareMoment ? () => onOpenShareMoment(order) : undefined}
        />
      )}

      {chatOpen && currentUserUid && (
        <OrderChatPanel
          orderId={order.id}
          orderNumber={order.orderNumber}
          orderStatus={order.status}
          currentUserUid={currentUserUid}
          senderName={senderName || order.customerName}
          senderRole="customer"
        />
      )}
    </div>
  );
}

interface PointsHistoryEntry {
  id: string;
  title: string;
  subtitle: string;
  pointsDelta: number;
  pending?: boolean;
  timestampMs: number;
  dateLabel: string;
}

interface MyKojiDashboardProps {
  member: KojiMember;
  orders: KojiOrder[];
  redemptions: KojiRedemption[];
  activePromo: ActiveLoyaltyPromo | null;
  cartSubtotal: number;
  campaigns?: HabitPassCampaign[];
  habitVisits?: HabitVisitRecord[];
  pointLedger?: PointLedgerEntry[];
  fullCircleClaims?: FullCircleClaim[];
  referrals?: ReferralRecord[];
  growthConfig?: GrowthGuardrailConfig;
  initialReferralCode?: string;
  onClaimReward: (reward: KojiRewardDefinition) => Promise<void>;
  onApplyPromoToCart: (promo: ActiveLoyaltyPromo) => void;
  onClearPromo: () => void;
  onUpdateProfile: (name: string, phone: string) => Promise<void>;
  onGoToCart: () => void;
  onClaimFullCircle?: () => Promise<void>;
  onAttributeReferral?: (code: string) => Promise<{ ok: boolean; message: string }>;
  onToggleMarketingConsent?: (consent: boolean) => Promise<void>;
}

export function MyKojiDashboard({
  member,
  orders,
  redemptions,
  activePromo,
  cartSubtotal,
  campaigns = DEFAULT_HABIT_CAMPAIGNS,
  habitVisits = [],
  pointLedger = [],
  fullCircleClaims = [],
  referrals = [],
  growthConfig = DEFAULT_GROWTH_CONFIG,
  initialReferralCode = '',
  onClaimReward,
  onApplyPromoToCart,
  onClearPromo,
  onUpdateProfile,
  onGoToCart,
  onClaimFullCircle,
  onAttributeReferral,
  onToggleMarketingConsent,
}: MyKojiDashboardProps) {
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [claimFeedback, setClaimFeedback] = useState<string | null>(null);
  const [claimingFullCircle, setClaimingFullCircle] = useState(false);
  const [fullCircleFeedback, setFullCircleFeedback] = useState<string | null>(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const [editMemberName, setEditMemberName] = useState(member.name || '');
  const [editMemberPhone, setEditMemberPhone] = useState(member.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [memberNotice, setMemberNotice] = useState<string | null>(null);
  const [historyFilter, setHistoryFilter] = useState<'all' | 'earned' | 'redeemed'>('all');
  const [refInput, setRefInput] = useState(initialReferralCode);
  const [refBusy, setRefBusy] = useState(false);
  const [refNotice, setRefNotice] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [consentBusy, setConsentBusy] = useState(false);

  const balances = useMemo(() => getMemberBalances(member), [member]);

  const pendingOrderPts = useMemo(() => {
    return orders
      .filter(
        (o) =>
          o.status !== 'cancelled' &&
          (o.paymentStatus === 'unpaid' ||
            o.paymentStatus === 'waiting_payment' ||
            o.paymentStatus === 'pending_verification')
      )
      .reduce((sum, o) => sum + calculatePointsFromNetSpend(o.total, growthConfig), 0);
  }, [orders, growthConfig]);

  const effectivePendingPoints = balances.pendingPoints + pendingOrderPts;
  const spendablePoints = balances.spendablePoints;
  const reservedPoints = balances.reservedPoints;
  const lifetimeTierPoints = balances.lifetimeTierPoints;

  const availableVouchers = useMemo(
    () =>
      redemptions.filter(
        (r) => r.status === 'available' || r.status === 'reserved'
      ),
    [redemptions]
  );

  const signedMemberQr = useMemo(() => generateMemberQrPayload(member), [member]);
  const fullCircleStatus = useMemo(
    () => checkFullCircleCompletion(member, campaigns),
    [member, campaigns]
  );

  const tierPerk = TIER_PERK_CONFIG[member.tier];
  const tierDiscountPreview =
    cartSubtotal >= tierPerk.minOrder
      ? tierPerk.percentOff > 0
        ? Math.min(tierPerk.maxDiscount, Math.round((cartSubtotal * tierPerk.percentOff) / 100))
        : Math.min(tierPerk.flatOff, cartSubtotal)
      : tierPerk.flatOff || tierPerk.maxDiscount;

  const isTierPerkActive = activePromo?.kind === 'tier-perk';

  const pointsHistory = useMemo<PointsHistoryEntry[]>(() => {
    const entries: PointsHistoryEntry[] = [];

    if (pointLedger.length > 0) {
      for (const ldg of pointLedger) {
        const ts = ldg.createdAt;
        const delta =
          ldg.pointsDelta !== 0
            ? ldg.pointsDelta
            : ldg.reservedDelta !== 0
            ? ldg.reservedDelta
            : 0;
        entries.push({
          id: ldg.id,
          title:
            ldg.type === 'earn'
              ? `Poin Masuk · ${ldg.orderNumber || 'Order'}`
              : ldg.type === 'reserve'
              ? 'Tukar Voucher (Poin Ditahan)'
              : ldg.type === 'settle'
              ? `Voucher Terpakai · ${ldg.orderNumber}`
              : ldg.type === 'reversal'
              ? `Reversal Void/Refund · ${ldg.orderNumber}`
              : ldg.type === 'referral_bonus'
              ? 'Bonus Referral Koji People'
              : ldg.type === 'exception_credit'
              ? `Exception Disetujui · ${ldg.orderNumber}`
              : 'Penyesuaian Poin',
          subtitle: ldg.note,
          pointsDelta: delta,
          pending: ldg.type === 'reserve',
          timestampMs: getFirestoreTimestampMs(ts),
          dateLabel: formatKojiDateTime(ts),
        });
      }
    } else {
      for (const ord of orders) {
        if (ord.status === 'cancelled') continue;
        if (ord.paymentStatus === 'paid') {
          const pts = ord.earnedPoints ?? calculatePointsFromNetSpend(ord.total, growthConfig);
          const ts = ord.createdAt || ord.updatedAt;
          entries.push({
            id: `earn-${ord.id}`,
            title: `Order ${ord.orderNumber} (${ord.orderChannel})`,
            subtitle: `Transaksi Lunas · ${formatIDR(ord.total)}`,
            pointsDelta: pts,
            pending: false,
            timestampMs: getFirestoreTimestampMs(ts),
            dateLabel: formatKojiDateTime(ts),
          });
        }
      }
      for (const red of redemptions) {
        if (red.status === 'cancelled' || red.pointsCost <= 0) continue;
        const ts = red.updatedAt || red.createdAt;
        entries.push({
          id: `redeem-${red.id}`,
          title: `Tukar: ${red.rewardTitle}`,
          subtitle:
            red.status === 'settled'
              ? `Voucher dipakai di ${red.orderNumber || 'Koji'}`
              : 'Voucher siap dipakai / ditahan di keranjang',
          pointsDelta: -red.pointsCost,
          pending: red.status !== 'settled',
          timestampMs: getFirestoreTimestampMs(ts),
          dateLabel: formatKojiDateTime(ts),
        });
      }
    }

    for (const ord of orders) {
      if (
        ord.status !== 'cancelled' &&
        (ord.paymentStatus === 'unpaid' ||
          ord.paymentStatus === 'waiting_payment' ||
          ord.paymentStatus === 'pending_verification')
      ) {
        const pts = calculatePointsFromNetSpend(ord.total, growthConfig);
        const ts = ord.createdAt || ord.updatedAt;
        entries.push({
          id: `pending-${ord.id}`,
          title: `Order ${ord.orderNumber} (Pending Lunas)`,
          subtitle: `Estimasi poin masuk setelah QRIS terverifikasi · ${formatIDR(ord.total)}`,
          pointsDelta: pts,
          pending: true,
          timestampMs: getFirestoreTimestampMs(ts),
          dateLabel: formatKojiDateTime(ts),
        });
      }
    }

    return entries.sort((a, b) => b.timestampMs - a.timestampMs);
  }, [pointLedger, orders, redemptions, growthConfig]);

  const filteredHistory = useMemo(() => {
    if (historyFilter === 'earned') return pointsHistory.filter((e) => e.pointsDelta > 0);
    if (historyFilter === 'redeemed') return pointsHistory.filter((e) => e.pointsDelta < 0);
    return pointsHistory;
  }, [pointsHistory, historyFilter]);

  const nextTarget =
    lifetimeTierPoints < 50 ? 50 : lifetimeTierPoints < 150 ? 150 : 300;
  const nextTierLabel =
    lifetimeTierPoints < 50
      ? 'Brew (50 pt)'
      : lifetimeTierPoints < 150
      ? 'Roast (150 pt)'
      : lifetimeTierPoints < 300
      ? 'Reserve (300 pt)'
      : 'Reserve Elite ✓';
  const tierPct = Math.min(100, Math.round((lifetimeTierPoints / nextTarget) * 100));

  const qualifiedRefCount = useMemo(() => {
    const cnt = referrals.filter(
      (r) => r.referrerMemberId === member.id && r.status === 'qualified'
    ).length;
    return Math.max(cnt, member.referralCount || 0);
  }, [referrals, member.id, member.referralCount]);

  const shareReferralUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?ref=${encodeURIComponent(member.memberCode)}`
      : `/?ref=${member.memberCode}`;

  const copyValue = async (key: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // fallback ignored
    }
  };

  const handleClaimClick = async (reward: KojiRewardDefinition) => {
    if (claimingId || spendablePoints < reward.pointsCost) return;
    setClaimingId(reward.id);
    setClaimFeedback(null);
    try {
      await onClaimReward(reward);
      setClaimFeedback(
        `Berhasil menukar ${reward.pointsCost} pts untuk "${reward.title}"! Tier Lifetime tetap aman dan voucher siap dipakai.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setClaimFeedback(msg || 'Gagal menukar poin. Coba lagi sebentar lagi.');
    } finally {
      setClaimingId(null);
    }
  };

  const handleFullCircleClaimClick = async () => {
    if (!onClaimFullCircle || claimingFullCircle || fullCircleStatus.canClaimCycleNumber === null) {
      return;
    }
    setClaimingFullCircle(true);
    setFullCircleFeedback(null);
    try {
      await onClaimFullCircle();
      setFullCircleFeedback(
        `Selamat! Koji Full Circle Siklus #${fullCircleStatus.canClaimCycleNumber} diklaim: Voucher Menu Gratis + Merch (${growthConfig.fullCircleMerchName}) + Pencapaian Full Circle aktif!`
      );
    } catch (err) {
      setFullCircleFeedback(
        err instanceof Error ? err.message : 'Gagal mengklaim Koji Full Circle.'
      );
    } finally {
      setClaimingFullCircle(false);
    }
  };

  const handleReferralSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAttributeReferral || refBusy || !refInput.trim()) return;
    setRefBusy(true);
    setRefNotice(null);
    try {
      const res = await onAttributeReferral(refInput.trim());
      setRefNotice(res.message);
      if (res.ok) setRefInput('');
    } catch (err) {
      setRefNotice(err instanceof Error ? err.message : 'Gagal memproses kode referral.');
    } finally {
      setRefBusy(false);
    }
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProfile) return;
    setSavingProfile(true);
    setMemberNotice(null);
    try {
      await onUpdateProfile(editMemberName.trim() || member.name, editMemberPhone.trim());
      setEditingProfile(false);
      setMemberNotice('Profil Koji People berhasil diperbarui.');
    } catch (err) {
      setMemberNotice(
        err instanceof Error && err.message
          ? `Gagal menyimpan profil: ${err.message}`
          : 'Gagal menyimpan profil.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleConsentToggle = async () => {
    if (!onToggleMarketingConsent || consentBusy) return;
    setConsentBusy(true);
    try {
      const currentlyOptedIn = member.marketingConsent !== false && !member.optedOut;
      await onToggleMarketingConsent(!currentlyOptedIn);
      setMemberNotice(
        !currentlyOptedIn
          ? 'Preferensi CRM aktif: Kamu akan menerima pengingat Habit Progress & voucher.'
          : 'Kamu berhenti berlangganan pesan promosi CRM (Opt-Out aktif).'
      );
    } catch (err) {
      setMemberNotice(
        err instanceof Error && err.message
          ? `Gagal mengubah preferensi CRM: ${err.message}`
          : 'Gagal mengubah preferensi CRM.'
      );
    } finally {
      setConsentBusy(false);
    }
  };

  const marketingActive = member.marketingConsent !== false && !member.optedOut;

  return (
    <div className="space-y-4">
      {/* 1. My Koji Membership Hero Card with Separated Balances */}
      <div className="rounded-2xl bg-[#14261C] text-[#F7F6F2] p-5 space-y-4 shadow-lg">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-widest text-[#EA580C] flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5" />
              KOJI PEOPLE · MY KOJI
            </div>
            <div className="koji-cond text-3xl tracking-wide mt-1 leading-none">{member.name}</div>
            <div className="text-[11px] font-mono opacity-65 mt-1">{member.memberCode}</div>
          </div>
          <div className="text-right">
            <div className="text-[11px] font-mono opacity-70">TIER LIFETIME</div>
            <div className="font-bold text-sm text-[#EA580C]">{member.tier}</div>
          </div>
        </div>

        {/* Lifetime Tier Progress Bar (Separate from Spendable Points!) */}
        <div className="space-y-1.5">
          <div className="flex justify-between text-[11px] font-mono opacity-85">
            <span>Progress Tier ke {nextTierLabel}</span>
            <span>
              {lifetimeTierPoints}/{nextTarget} lifetime pt
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full bg-[#EA580C] rounded-full transition-all duration-500"
              style={{ width: `${tierPct}%` }}
            />
          </div>
          <div className="text-[11px] opacity-65">
            Tukar voucher tidak mengurangi Lifetime Tier Points · 1 pt / Rp {(growthConfig.pointsPerSpendIdr || 10000).toLocaleString('id-ID')} belanja bersih
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2.5 border-t border-white/15">
          <div className="rounded-xl bg-white/8 px-2.5 py-2">
            <div className="text-[11px] font-mono opacity-65">SIAP PAKAI</div>
            <div className="font-mono font-bold text-lg tabular-nums text-[#EA580C]">
              {spendablePoints}
            </div>
          </div>
          <div className="rounded-xl bg-white/8 px-2.5 py-2">
            <div className="text-[11px] font-mono opacity-65">PENDING</div>
            <div className="font-mono font-bold text-lg tabular-nums text-amber-300">
              {effectivePendingPoints}
            </div>
          </div>
          <div className="rounded-xl bg-white/8 px-2.5 py-2">
            <div className="text-[11px] font-mono opacity-65">RESERVED</div>
            <div className="font-mono font-bold text-lg tabular-nums text-sky-300">
              {reservedPoints}
            </div>
          </div>
          <div className="rounded-xl bg-white/8 px-2.5 py-2">
            <div className="text-[11px] font-mono opacity-65">LIFETIME TIER</div>
            <div className="font-mono font-bold text-lg tabular-nums text-emerald-300">
              {lifetimeTierPoints}
            </div>
          </div>
        </div>
      </div>

      {/* 2. Three Automated Habit Pass Campaigns (Habit Progress / Qualifying Visits) */}
      <div className="bg-white/85 border border-[#14261C]/12 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wider text-[#EA580C] font-bold">
              KOJI HABIT PROGRESS
            </div>
            <h3 className="text-sm font-bold text-[#14261C] m-0">
              3 Habit Pass Otomatis (5 Qualifying Visits)
            </h3>
          </div>
          <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-[#14261C]/10 text-[#14261C] font-semibold">
            Auto-Verified Paid Orders
          </span>
        </div>

        <div className="space-y-2.5">
          {campaigns.map((camp) => {
            const assets = HABIT_PASS_ASSETS[camp.id];
            const prog = member.habitProgress?.[camp.id] || {
              visits: 0,
              completedCycles: 0,
              rewardUnlockedCount: 0,
            };
            const pct = Math.min(
              100,
              Math.round((prog.visits / Math.max(1, camp.requiredVisits)) * 100)
            );
            const visitsForPass = habitVisits.filter(
              (v) => v.campaignId === camp.id && v.status === 'qualified'
            ).length;

            return (
              <div
                key={camp.id}
                className="rounded-xl overflow-hidden border border-[#14261C]/12 bg-[#14261C] text-[#F7F6F2]"
              >
                <div className="flex items-start gap-3 p-3">
                  <img
                    src={assets.cardArt}
                    alt={camp.name}
                    className="h-11 w-16 shrink-0 rounded-lg object-cover"
                    loading="lazy"
                  />
                  <div className="flex-1 space-y-2 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold leading-tight">{camp.name}</div>
                        <div className="mt-0.5 text-[11px] font-mono text-[#F7F6F2]/75">
                          {camp.scheduleLabel} · Min. {formatIDR(camp.minSpendIdr)} net
                        </div>
                      </div>
                      <span
                        className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full shrink-0"
                        style={{
                          background: 'rgba(255,255,255,0.1)',
                          color: assets.accent,
                        }}
                      >
                        {prog.visits}/{camp.requiredVisits} Visits
                      </span>
                    </div>

                    <div className="space-y-1">
                      <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${pct}%`, background: assets.accent }}
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-mono text-[#F7F6F2]/70">
                        <span>
                          Reward: {camp.rewardTitle}
                        </span>
                        <span>
                          Siklus selesai: {prog.completedCycles}
                          {visitsForPass > 0 ? ` (${visitsForPass} terverifikasi)` : ''}
                        </span>
                      </div>
                      {camp.paused && (
                        <div className="text-[11px] text-[#F7F6F2]/70 font-mono">
                          Campaign sementara dijeda oleh manajemen.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Koji Full Circle 3/3 Milestone */}
      <div className="rounded-2xl bg-gradient-to-br from-[#14261C] to-[#1d3527] text-[#F7F6F2] p-4 space-y-3 shadow-md border border-[#EA580C]/30">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wider text-[#EA580C] inline-flex items-center gap-1">
              <Trophy className="w-3.5 h-3.5" /> KOJI FULL CIRCLE MILESTONE
            </div>
            <h3 className="text-sm font-bold m-0 mt-0.5">
              Tuntaskan Semua 3 Habit Pass ({fullCircleStatus.completedPassCount}/
              {fullCircleStatus.totalPasses})
            </h3>
          </div>
          <span className="font-mono text-xs px-2.5 py-1 rounded-full bg-white/12 text-[#EA580C] font-bold">
            {member.fullCircleCompletedCount || 0}× Diklaim
          </span>
        </div>

        <p className="text-xs text-[#F7F6F2]/80 m-0 leading-relaxed">
          Hadiah Full Circle: <strong>{growthConfig.fullCircleMenuRewardTitle}</strong> +{' '}
          <strong>{growthConfig.fullCircleMerchName}</strong> (sisa stok merch:{' '}
          <span className="font-mono text-[#EA580C]">{growthConfig.fullCircleMerchStock}</span>) +
          Pencapaian Full Circle.
        </p>

        {member.digitalAchievements && member.digitalAchievements.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {member.digitalAchievements.map((ach) => (
              <span
                key={ach}
                className="px-2.5 py-1 rounded-full bg-[#EA580C]/20 border border-[#EA580C]/40 text-[11px] font-bold text-[#F7F6F2]"
              >
                ★ {ach}
              </span>
            ))}
          </div>
        )}

        {fullCircleFeedback && (
          <div className="p-2.5 rounded-xl bg-emerald-950/80 border border-emerald-400/35 text-emerald-200 text-[11px]">
            {fullCircleFeedback}
          </div>
        )}

        {onClaimFullCircle && (
          <button
            type="button"
            disabled={fullCircleStatus.canClaimCycleNumber === null || claimingFullCircle}
            onClick={handleFullCircleClaimClick}
            className={`w-full py-2.5 rounded-full text-xs font-bold transition-colors ${
              fullCircleStatus.canClaimCycleNumber !== null
                ? 'bg-[#EA580C] hover:bg-[#C2410C] text-white cursor-pointer'
                : 'bg-white/10 text-[#F7F6F2]/50 cursor-not-allowed'
            }`}
          >
            {claimingFullCircle
              ? 'Memproses Full Circle...'
              : fullCircleStatus.canClaimCycleNumber !== null
              ? `Klaim Koji Full Circle Siklus #${fullCircleStatus.canClaimCycleNumber}`
              : `Selesaikan Kopag + Daylight + After Dark untuk Klaim`}
          </button>
        )}

        {fullCircleClaims.length > 0 && (
          <div className="text-[11px] font-mono text-[#F7F6F2]/70 pt-1 border-t border-white/12">
            Riwayat Klaim: {fullCircleClaims.map((c) => `#${c.cycleNumber} (${c.merchFulfilled ? 'Merch Diambil' : 'Merch Siap Ambil'})`).join(' · ')}
          </div>
        )}
      </div>

      {/* 4. Available Loyalty Rewards & Discounts */}
      <div className="bg-white/80 border border-[#14261C]/12 rounded-2xl p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Gift className="w-4 h-4 text-[#EA580C]" />
            <h3 className="text-sm font-bold text-[#14261C] m-0">
              Hadiah & Diskon Loyalty Tersedia
            </h3>
          </div>
          <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-[#14261C]/10 text-[#14261C] font-semibold">
            {spendablePoints} pts siap pakai
          </span>
        </div>

        {/* Tier Automatic Perk */}
        <div className="rounded-xl bg-[#14261C]/6 border border-[#14261C]/15 p-3 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-1 text-[11px] font-mono uppercase tracking-wider text-[#14261C] font-bold">
                <Tag className="w-3 h-3 text-[#EA580C]" /> Benefit Tier {member.tier} (Tanpa Potong Poin)
              </div>
              <div className="font-bold text-xs mt-0.5">{tierPerk.title}</div>
              <p className="text-[11px] opacity-75 m-0 mt-0.5">{tierPerk.description}</p>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[11px] font-mono text-[#14261C] font-semibold">
              Hemat hingga {formatIDR(tierDiscountPreview)}
            </span>
            {isTierPerkActive ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onGoToCart}
                  className="px-3 py-1 rounded-full bg-[#14261C] text-[#F7F6F2] text-[11px] font-semibold cursor-pointer"
                >
                  Aktif di Keranjang ✓
                </button>
                <button
                  type="button"
                  onClick={onClearPromo}
                  className="px-2 py-1 rounded-full border border-[#14261C]/20 text-[11px] cursor-pointer"
                >
                  Lepas
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onApplyPromoToCart({
                    kind: 'tier-perk',
                    label: tierPerk.title,
                    discountAmount: tierDiscountPreview,
                    minOrder: tierPerk.minOrder,
                  });
                  onGoToCart();
                }}
                className="px-3 py-1 rounded-full bg-[#14261C] hover:bg-[#1D3527] text-[#F7F6F2] text-[11px] font-semibold cursor-pointer transition-colors"
              >
                Pakai di Keranjang
              </button>
            )}
          </div>
        </div>

        {/* Claimed / Unlocked Vouchers Ready to Use */}
        {availableVouchers.length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-wider text-[#C2410C] font-bold">
              Voucher Aktif Kamu ({availableVouchers.length})
            </div>
            {availableVouchers.map((v) => {
              const isAppliedNow = activePromo?.redemptionId === v.id;
              const voucherMinOrder =
                KOJI_REWARD_CATALOG.find((r) => r.id === v.rewardId)?.minOrder ?? v.discountAmount;
              return (
                <div
                  key={v.id}
                  className="rounded-xl bg-[#EA580C]/10 border border-[#EA580C]/35 p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-[#14261C] flex items-center gap-1.5">
                      <Ticket className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />
                      <span className="truncate">{v.rewardTitle}</span>
                    </div>
                    <div className="text-[11px] font-mono text-[#C2410C] mt-0.5">
                      Diskon {formatIDR(v.discountAmount)} · Min. {formatIDR(voucherMinOrder)} ·{' '}
                      {v.sourceType === 'habit-pass'
                        ? 'Reward Habit Pass'
                        : v.sourceType === 'full-circle'
                        ? 'Reward Full Circle'
                        : `${v.pointsCost} pts`}
                      {v.status === 'reserved' ? ' · Reserved' : ''}
                    </div>
                  </div>
                  {isAppliedNow ? (
                    <button
                      type="button"
                      onClick={onGoToCart}
                      className="px-3 py-1.5 rounded-full bg-[#14261C] text-[#F7F6F2] text-[11px] font-bold shrink-0 cursor-pointer"
                    >
                      Terpasang ✓
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onApplyPromoToCart({
                          kind: 'redemption',
                          label: v.rewardTitle,
                          discountAmount: v.discountAmount,
                          minOrder: voucherMinOrder,
                          redemptionId: v.id,
                          pointsCost: v.pointsCost,
                        });
                        onGoToCart();
                      }}
                      className="px-3 py-1.5 rounded-full bg-[#EA580C] hover:bg-[#C2410C] text-white text-[11px] font-bold shrink-0 cursor-pointer"
                    >
                      Pakai Voucher
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Redeemable Reward Catalog */}
        <div className="space-y-2">
          <div className="text-[11px] font-mono uppercase tracking-wider opacity-65">
            Tukar Poin Jadi Voucher Diskon
          </div>
          {claimFeedback && (
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px]">
              {claimFeedback}
            </div>
          )}
          <div className="grid grid-cols-1 gap-2">
            {KOJI_REWARD_CATALOG.map((rw) => {
              const canRedeem = spendablePoints >= rw.pointsCost;
              const shortage = Math.max(0, rw.pointsCost - spendablePoints);
              const isBusy = claimingId === rw.id;
              return (
                <div
                  key={rw.id}
                  className="rounded-xl border border-[#14261C]/12 bg-[#14261C]/5 p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-[#14261C]">{rw.title}</div>
                    <div className="text-[11px] opacity-70 leading-snug mt-0.5">{rw.subtitle}</div>
                    <div className="text-[11px] font-mono opacity-65 mt-1">
                      Min. order {formatIDR(rw.minOrder)} · Hemat {formatIDR(rw.discountAmount)}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!canRedeem || isBusy}
                    onClick={() => handleClaimClick(rw)}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors ${
                      canRedeem
                        ? 'bg-[#14261C] text-[#F7F6F2] hover:bg-[#1D3527] cursor-pointer'
                        : 'bg-[#14261C]/10 text-[#14261C]/50 cursor-not-allowed'
                    }`}
                  >
                    {isBusy
                      ? 'Menukar...'
                      : canRedeem
                      ? `Tukar ${rw.pointsCost} pts`
                      : `Kurang ${shortage} pt`}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 5. Collected Points History (Immutable Ledger) */}
      <div className="bg-white/80 border border-[#14261C]/12 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#14261C] m-0">Riwayat & Ledger Poin Koji</h3>
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'all', label: 'Semua' },
                { id: 'earned', label: 'Masuk' },
                { id: 'redeemed', label: 'Tukar' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setHistoryFilter(f.id)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                  historyFilter === f.id
                    ? 'bg-[#14261C] text-[#F7F6F2]'
                    : 'bg-[#14261C]/8 text-[#14261C] hover:bg-[#14261C]/14'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filteredHistory.length === 0 ? (
          <div className="py-6 text-center text-xs opacity-65">
            Belum ada riwayat ledger poin. Pesan menu Koji Space untuk kumpulkan 1 poin tiap Rp 10.000!
          </div>
        ) : (
          <div className="divide-y divide-[#14261C]/10 max-h-64 overflow-y-auto pr-1">
            {filteredHistory.map((item) => {
              const isGain = item.pointsDelta > 0;
              return (
                <div key={item.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                        item.pending
                          ? 'bg-amber-100 text-amber-800'
                          : isGain
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-[#EA580C]/15 text-[#C2410C]'
                      }`}
                    >
                      {isGain ? (
                        <ArrowDownLeft className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#14261C] truncate">{item.title}</div>
                      <div className="text-[11px] opacity-70 leading-snug">{item.subtitle}</div>
                      <div className="text-[11px] font-mono opacity-55 mt-0.5">{item.dateLabel}</div>
                    </div>
                  </div>
                  <span
                    className={`font-mono text-xs font-bold whitespace-nowrap px-2 py-0.5 rounded-full ${
                      item.pending
                        ? 'bg-amber-50 text-amber-800 border border-amber-200'
                        : isGain
                        ? 'bg-emerald-50 text-emerald-800'
                        : 'bg-orange-50 text-[#C2410C]'
                    }`}
                  >
                    {isGain ? `+${item.pointsDelta}` : item.pointsDelta} pt
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 6. Signed Member QR (KP1) */}
      <div className="bg-white/80 border border-[#14261C]/12 rounded-2xl p-4 space-y-3">
        <div className="flex items-center gap-4">
          <QrCodeBox value={signedMemberQr} size={90} />
          <div className="text-xs space-y-1.5 min-w-0 flex-1">
            <div className="font-bold text-sm flex items-center gap-1.5 text-[#14261C]">
              <ShieldCheck className="w-4 h-4 text-[#EA580C] shrink-0" />
              Signed Member QR · {member.memberCode}
            </div>
            <p className="opacity-75 m-0 leading-relaxed">
              Tunjukkan QR bertanda tangan ini di POS Kasir. Validasi dilakukan oleh sistem backend Koji People (QR statis tidak sah untuk klaim reward).
            </p>
            <button
              type="button"
              onClick={() => copyValue('qr', signedMemberQr)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#14261C]/10 text-[#14261C] text-[11px] font-mono font-bold cursor-pointer"
            >
              <Copy className="w-3 h-3" />
              {copiedKey === 'qr' ? 'Payload QR Tersalin ✓' : 'Salin Payload QR (KP1)'}
            </button>
          </div>
        </div>
      </div>

      {/* 7. Koji People Referral Program */}
      <div className="bg-white/80 border border-[#14261C]/12 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#EA580C]" />
            <h3 className="text-sm font-bold text-[#14261C] m-0">Referral Koji People</h3>
          </div>
          <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-[#14261C]/10 text-[#14261C] font-bold">
            {qualifiedRefCount} teman qualified
          </span>
        </div>

        <p className="text-[11px] opacity-75 m-0 leading-relaxed">
          Bagikan kodemu (<strong>{member.memberCode}</strong>). Bonus{' '}
          <strong>+{growthConfig.referralReferrerPoints} pts</strong> untukmu &{' '}
          <strong>+{growthConfig.referralRefereePoints} pts</strong> untuk teman cair otomatis{' '}
          <strong>setelah transaksi berbayar pertama temanmu lunas</strong> (0 poin saat daftar).
        </p>

        <div className="flex items-center gap-2 bg-[#14261C]/6 border border-[#14261C]/12 rounded-xl px-3 py-2">
          <span className="text-[11px] font-mono truncate flex-1 text-[#14261C]">
            {shareReferralUrl}
          </span>
          <button
            type="button"
            onClick={() => copyValue('ref-link', shareReferralUrl)}
            className="px-2.5 py-1 rounded-full bg-[#14261C] text-[#F7F6F2] text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <Share2 className="w-3 h-3" />
            {copiedKey === 'ref-link' ? 'Tersalin ✓' : 'Salin Link'}
          </button>
        </div>

        {member.referredByCode ? (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] text-emerald-900">
            Terhubung dari referral <strong>{member.referredByCode}</strong> · Status:{' '}
            <strong>
              {member.referralQualified ? 'Qualified (Bonus Cair ✓)' : 'Menunggu Order Berbayar Pertama'}
            </strong>
          </div>
        ) : (
          onAttributeReferral && (
            <form onSubmit={handleReferralSubmit} className="flex gap-2">
              <input
                type="text"
                maxLength={24}
                value={refInput}
                onChange={(e) => setRefInput(e.target.value)}
                placeholder="Punya kode referral teman? (mis. KP-12345)"
                className="flex-1 px-3 py-1.5 rounded-lg bg-white border border-[#14261C]/15 text-xs font-mono"
              />
              <button
                type="submit"
                disabled={refBusy || !refInput.trim()}
                className="px-3 py-1.5 rounded-lg bg-[#EA580C] text-white text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
              >
                {refBusy ? '...' : 'Klaim Kode'}
              </button>
            </form>
          )
        )}

        {refNotice && (
          <div className="text-[11px] bg-[#14261C]/8 border border-[#14261C]/15 text-[#14261C] rounded-lg px-3 py-2">
            {refNotice}
          </div>
        )}
      </div>

      {/* 8. Profile Editor & Marketing Consent / Opt-Out */}
      <div className="bg-white/75 border border-[#14261C]/10 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="text-xs font-bold text-[#14261C]">Profil & Preferensi CRM</div>
          <button
            type="button"
            onClick={() => {
              setEditMemberName(member.name || '');
              setEditMemberPhone(member.phone || '');
              setEditingProfile((v) => !v);
            }}
            className="text-[11px] font-semibold text-[#14261C] inline-flex items-center gap-1 cursor-pointer bg-transparent border-0 p-0"
          >
            <Edit3 className="w-3 h-3" /> {editingProfile ? 'Batal' : 'Ubah Data'}
          </button>
        </div>

        {editingProfile ? (
          <form onSubmit={handleProfileSubmit} className="space-y-2.5">
            <input
              type="text"
              required
              maxLength={80}
              value={editMemberName}
              onChange={(e) => setEditMemberName(e.target.value)}
              placeholder="Nama lengkap"
              className="w-full px-3 py-2 rounded-lg bg-white border border-[#14261C]/15 text-xs"
            />
            <input
              type="tel"
              maxLength={30}
              value={editMemberPhone}
              onChange={(e) => setEditMemberPhone(e.target.value)}
              placeholder="No. WhatsApp"
              className="w-full px-3 py-2 rounded-lg bg-white border border-[#14261C]/15 text-xs"
            />
            <button
              type="submit"
              disabled={savingProfile}
              className="w-full py-2 rounded-full bg-[#14261C] text-[#F7F6F2] text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {savingProfile ? 'Menyimpan...' : 'Simpan Profil'}
            </button>
          </form>
        ) : (
          <div className="text-xs space-y-1 opacity-80">
            <div>
              <span className="opacity-65">Nama:</span> <strong>{member.name}</strong>
            </div>
            <div>
              <span className="opacity-65">WhatsApp:</span>{' '}
              <span className="font-mono">{member.phone || 'Belum diisi'}</span>
            </div>
            <div>
              <span className="opacity-65">Email:</span>{' '}
              <span className="font-mono">{member.email || '—'}</span>
            </div>
          </div>
        )}

        {onToggleMarketingConsent && (
          <div className="pt-2.5 border-t border-[#14261C]/10 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-[#14261C] flex items-center gap-1">
                <Lock className="w-3 h-3 text-[#EA580C]" /> Notifikasi Habit & Promo CRM
              </div>
              <div className="text-[11px] opacity-65">
                {marketingActive
                  ? 'Aktif (mengikuti batas frekuensi pesan)'
                  : 'Opt-Out aktif — pesan promo dihentikan'}
              </div>
            </div>
            <button
              type="button"
              disabled={consentBusy}
              onClick={handleConsentToggle}
              className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer shrink-0 ${
                marketingActive
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                  : 'bg-neutral-200 text-neutral-700 border border-neutral-300'
              }`}
            >
              {consentBusy ? '...' : marketingActive ? 'Aktif (Klik Opt-Out)' : 'Opt-Out (Aktifkan)'}
            </button>
          </div>
        )}

        {memberNotice && (
          <div className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
            {memberNotice}
          </div>
        )}
      </div>
    </div>
  );
}
