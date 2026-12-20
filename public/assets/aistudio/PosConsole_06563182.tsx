import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  Banknote,
  CheckCircle2,
  Coffee,
  CreditCard,
  MessageCircle,
  Minus,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Tag,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  KojiMember,
  KojiOrder,
  KojiProduct,
  KojiRedemption,
  ORDER_CHANNELS,
  OrderChannel,
  OrderItem,
  OrderStatus,
  POS_PAYMENT_METHODS,
  PRODUCT_CATEGORIES,
  PaymentMethod,
  ProductCategory,
  ProductRecipe,
  QrTable,
  StoreConfig,
  WarehouseItem,
  formatIDR,
  formatKojiDateTime,
  getProductImageUrl,
} from '../data/kojiData';
import {
  DEFAULT_DAYPART_BUNDLES,
  DEFAULT_GROWTH_CONFIG,
  DEFAULT_HABIT_CAMPAIGNS,
  DaypartBundle,
  GrowthGuardrailConfig,
  HabitPassCampaign,
  HabitVisitRecord,
  ReferralRecord,
} from '../data/kojiGrowthData';
import { db } from '../firebase';
import { describeFirestoreFailure } from '../utils/firestoreFailure';
import {
  evaluateCartGuardrails,
  getActiveDaypartBundles,
  getMemberBalances,
  reversePaidOrderAtomic,
  submitMemberExceptionRequest,
  verifyMemberQrPayload,
} from '../utils/kojiFlywheelEngine';
import {
  computeOrderCogs,
  computeProductCost,
  confirmOrderAndDeductWarehouse,
  createPosOrderAtomic,
} from '../utils/warehouseInventory';
import { resolveTablePrefill, tableChoiceValue } from '../utils/qrTablePayload';
import { KojiLogoMark } from './KojiBrand';
import { OrderChatPanel } from './OrderChatPanel';

/**
 * Value written into `orders.tableOrAddress` for a QR-table sale. It must start
 * with the bare tableCode because `orderTableCode()` / `ordersForTable()` in the
 * Nerve engine and Floor Mapper parse the first token. Writing only
 * "Meja 07 (Indoor AC)" left the Floor Mapper unable to find the order.
 * The builder lives in `qrTablePayload` so preflight exercises the same code.
 */

interface PosConsoleProps {
  userUid: string;
  staffEmail: string;
  staffName: string;
  orders: KojiOrder[];
  products: KojiProduct[];
  warehouseItems: WarehouseItem[];
  recipes: ProductRecipe[];
  members: KojiMember[];
  redemptions: KojiRedemption[];
  qrTables: QrTable[];
  storeConfig: StoreConfig;
  /** Set by "Tambah Order" on the Floor Mapper; null means a fresh walk-in sale. */
  initialTableCode?: string | null;
  /** Called once the prefilled table has been applied, so the parent can clear it. */
  onTableConsumed?: () => void;
  campaigns?: HabitPassCampaign[];
  daypartBundles?: DaypartBundle[];
  growthConfig?: GrowthGuardrailConfig;
  habitVisits?: HabitVisitRecord[];
  referrals?: ReferralRecord[];
  onToast: (msg: string) => void;
}

export function PosConsole({
  userUid,
  staffEmail,
  staffName,
  orders,
  products,
  warehouseItems,
  recipes,
  members,
  redemptions,
  qrTables,
  storeConfig,
  initialTableCode = null,
  onTableConsumed,
  campaigns = DEFAULT_HABIT_CAMPAIGNS,
  daypartBundles = DEFAULT_DAYPART_BUNDLES,
  growthConfig = DEFAULT_GROWTH_CONFIG,
  habitVisits = [],
  referrals = [],
  onToast,
}: PosConsoleProps) {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | ProductCategory>('all');
  const [posCart, setPosCart] = useState<OrderItem[]>([]);
  const [channel, setChannel] = useState<OrderChannel>('POS Kasir');
  const [tableOrAddress, setTableOrAddress] = useState('Kasir Bar');
  const [customerName, setCustomerName] = useState('Walk-in Guest');
  const [customerPhone, setCustomerPhone] = useState('');
  const [memberId, setMemberId] = useState('');
  const [memberQrVerified, setMemberQrVerified] = useState(false);
  const [qrScanInput, setQrScanInput] = useState('');
  const [qrVerifyError, setQrVerifyError] = useState<string | null>(null);
  const [selectedVoucherId, setSelectedVoucherId] = useState('');
  const [activeBundleId, setActiveBundleId] = useState('');
  const [activeBundleDiscount, setActiveBundleDiscount] = useState(0);
  const [notes, setNotes] = useState('');
  const [discountInput, setDiscountInput] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('QRIS');
  const [cashTendered, setCashTendered] = useState<number>(0);
  const [submitting, setSubmitting] = useState(false);

  // "Tambah Order" on the Floor Mapper opens this console with the table already
  // chosen. The stored string starts with the tableCode so `orderTableCode()` and
  // `ordersForTable()` resolve it; the label after it stays readable for staff.
  useEffect(() => {
    const res = resolveTablePrefill(qrTables, initialTableCode);
    if (res.kind === 'none') return;
    if (res.kind === 'missing') {
      // The prefill must be consumed even when the table is gone: leaving it
      // pending makes the next "Tambah Order" a silent no-op, because the
      // effect never re-runs for the same tableCode.
      onToast(
        `Meja "${res.tableCode}" tidak ada di daftar QR Meja cabang ini. Pilih meja manual di kolom kanal, lalu coba lagi.`
      );
      onTableConsumed?.();
      return;
    }
    setChannel('QR Meja');
    setTableOrAddress(res.choice);
    onTableConsumed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTableCode]);

  // Pull Web-to-POS queue state
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [openChatOrderId, setOpenChatOrderId] = useState<string | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<KojiOrder | null>(null);

  // Controlled Exception & Refund/Void Modals
  const [exceptionOrder, setExceptionOrder] = useState<KojiOrder | null>(null);
  const [exceptionMemberQuery, setExceptionMemberQuery] = useState('');
  const [exceptionTargetMemberId, setExceptionTargetMemberId] = useState('');
  const [exceptionReason, setExceptionReason] = useState('Member lupa scan QR saat transaksi');
  const [exceptionBusy, setExceptionBusy] = useState(false);

  const [refundOrder, setRefundOrder] = useState<KojiOrder | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [refundRestoreStock, setRefundRestoreStock] = useState(true);
  const [refundBusy, setRefundBusy] = useState(false);

  const webQueuePending = useMemo(
    () => orders.filter((o) => o.status === 'pending' && !o.posConfirmed),
    [orders]
  );

  const activeBarOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          (o.status === 'preparing' || o.status === 'ready') ||
          (o.status === 'pending' && o.posConfirmed)
      ),
    [orders]
  );

  const recentSettledOrders = useMemo(
    () =>
      orders
        .filter((o) => o.status === 'completed' || (o.paymentStatus === 'paid' && o.status !== 'cancelled'))
        .slice(0, 8),
    [orders]
  );

  const verifiedMember = useMemo(
    () => (memberId && memberQrVerified ? members.find((m) => m.id === memberId) || null : null),
    [memberId, memberQrVerified, members]
  );

  const memberAvailableVouchers = useMemo(() => {
    if (!verifiedMember) return [];
    return redemptions.filter(
      (r) =>
        r.memberId === verifiedMember.id &&
        (r.status === 'available' || r.status === 'reserved')
    );
  }, [verifiedMember, redemptions]);

  const selectedVoucher = useMemo(
    () => memberAvailableVouchers.find((v) => v.id === selectedVoucherId) || null,
    [memberAvailableVouchers, selectedVoucherId]
  );

  const activeDaypartChoices = useMemo(
    () => getActiveDaypartBundles(daypartBundles, channel),
    [daypartBundles, channel]
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (catFilter !== 'all' && p.category !== catFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.badge.toLowerCase().includes(q)
      );
    });
  }, [products, search, catFilter]);

  const subtotal = useMemo(
    () => posCart.reduce((sum, it) => sum + it.price * it.qty, 0),
    [posCart]
  );

  const guardrailEval = useMemo(
    () =>
      evaluateCartGuardrails({
        items: posCart,
        bundleDiscount: activeBundleDiscount,
        promo: selectedVoucher
          ? {
              kind: 'redemption',
              label: selectedVoucher.rewardTitle,
              discountAmount: selectedVoucher.discountAmount,
              minOrder: 0,
              redemptionId: selectedVoucher.id,
            }
          : null,
        member: verifiedMember,
        redemptions: memberAvailableVouchers,
        recipes,
        warehouseItems,
        config: growthConfig,
      }),
    [
      posCart,
      activeBundleDiscount,
      selectedVoucher,
      verifiedMember,
      memberAvailableVouchers,
      recipes,
      warehouseItems,
      growthConfig,
    ]
  );

  const manualDiscount = Math.max(0, Math.round(discountInput || 0));
  const combinedDiscount = Math.min(subtotal, guardrailEval.totalDiscount + manualDiscount);
  const combinedDiscPct =
    subtotal > 0 ? Number(((combinedDiscount / subtotal) * 100).toFixed(1)) : 0;
  const maxDiscViolation =
    subtotal > 0 && combinedDiscPct > growthConfig.maxDiscountPctOfGross
      ? `Total diskon (${combinedDiscPct}%) melebihi batas maksimal guardrail ${growthConfig.maxDiscountPctOfGross}%.`
      : null;

  const finalTotal = Math.max(0, subtotal - combinedDiscount);
  const estCogs = useMemo(
    () => computeOrderCogs(posCart, recipes, warehouseItems),
    [posCart, recipes, warehouseItems]
  );
  const effectiveMarginPct =
    finalTotal > 0 ? Number((((finalTotal - estCogs) / finalTotal) * 100).toFixed(1)) : 0;
  const marginWarning =
    finalTotal > 0 && estCogs > 0 && effectiveMarginPct < growthConfig.minMarginPct
      ? `Estimasi margin transaksi (${effectiveMarginPct}%) di bawah batas minimum ${growthConfig.minMarginPct}%.`
      : null;

  const hasGuardrailBlock = !guardrailEval.allowed || Boolean(maxDiscViolation);

  const changeAmount =
    paymentMethod === 'Tunai' ? Math.max(0, (cashTendered || 0) - finalTotal) : 0;
  const isCashShort = paymentMethod === 'Tunai' && cashTendered > 0 && cashTendered < finalTotal;

  const isPartnerChannel =
    channel === 'GrabFood' || channel === 'ShopeeFood' || channel === 'GoFood';

  const handleVerifyMemberQr = async () => {
    const res = verifyMemberQrPayload(qrScanInput, members);
    if (!res.valid || !res.member) {
      const reason = res.reason || 'Member QR tidak valid.';
      setQrVerifyError(reason);
      setMemberId('');
      setMemberQrVerified(false);
      setSelectedVoucherId('');
      const auditId = `aud-qr-${Date.now().toString(36)}`;
      try {
        await setDoc(doc(db, 'auditLogs', auditId), {
          id: auditId,
          action: 'qr_validation_failed',
          severity: 'warning',
          actorEmail: staffEmail.slice(0, 120),
          targetId: (qrScanInput.trim() || 'empty').slice(0, 80),
          summary: `Gagal verifikasi Member QR di POS: ${reason.slice(0, 180)}`,
          createdAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking audit log fallback
      }
      return;
    }

    setQrVerifyError(null);
    setMemberId(res.member.id);
    setMemberQrVerified(true);
    setCustomerName(res.member.name);
    setCustomerPhone(res.member.phone || '');
    onToast(`Member QR terverifikasi: ${res.member.name} (${res.member.memberCode}).`);
  };

  const handleClearVerifiedMember = () => {
    setMemberId('');
    setMemberQrVerified(false);
    setQrScanInput('');
    setQrVerifyError(null);
    setSelectedVoucherId('');
    setCustomerName('Walk-in Guest');
    setCustomerPhone('');
  };

  const addToPosCart = (p: KojiProduct) => {
    if (!p.available || p.stock <= 0) {
      onToast(`Stok ${p.name} sedang habis.`);
      return;
    }
    setPosCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === p.id);
      if (idx >= 0) {
        const nextQty = Math.min(p.stock, prev[idx].qty + 1);
        const copy = [...prev];
        copy[idx] = { ...copy[idx], qty: nextQty };
        return copy;
      }
      return [
        ...prev,
        {
          productId: p.id,
          name: p.name,
          price: p.price,
          qty: 1,
          color: p.color,
        },
      ];
    });
  };

  const handleAddPosDaypartBundle = (bundle: DaypartBundle) => {
    const chosen: KojiProduct[] = [];
    for (const pid of bundle.productIds) {
      const p = products.find((x) => x.id === pid);
      if (!p || !p.available || p.stock <= 0) {
        onToast(`Menu bundle ${pid} sedang tidak tersedia / stok habis.`);
        return;
      }
      chosen.push(p);
    }
    setPosCart((prev) => {
      const next = [...prev];
      for (const p of chosen) {
        const idx = next.findIndex((i) => i.productId === p.id);
        if (idx >= 0) {
          next[idx] = { ...next[idx], qty: Math.min(p.stock, next[idx].qty + 1) };
        } else {
          next.push({
            productId: p.id,
            name: p.name,
            price: p.price,
            qty: 1,
            color: p.color,
          });
        }
      }
      return next;
    });
    const bundleDisc = Math.max(0, bundle.regularPrice - bundle.bundlePrice);
    setActiveBundleId(bundle.id);
    setActiveBundleDiscount((prev) => Math.min(bundle.discountCap, prev + bundleDisc));
    onToast(`${bundle.name} ditambahkan ke tiket POS (-${formatIDR(bundleDisc)}).`);
  };

  const updatePosQty = (productId: string, delta: number) => {
    setPosCart((prev) => {
      const next = prev
        .map((it) => (it.productId === productId ? { ...it, qty: it.qty + delta } : it))
        .filter((it) => it.qty > 0);
      if (next.length === 0) {
        setActiveBundleId('');
        setActiveBundleDiscount(0);
      }
      return next;
    });
  };

  const handlePullToPos = async (ord: KojiOrder, markPaid: boolean) => {
    if (busyOrderId) return;
    setBusyOrderId(ord.id);
    try {
      const res = await confirmOrderAndDeductWarehouse({
        order: ord,
        products,
        warehouseItems,
        recipes,
        members,
        redemptions,
        staffEmail,
        targetStatus: 'preparing',
        markPaid,
        confirmPosGate: true,
        campaigns,
        growthConfig,
        referrals,
      });
      onToast(
        `Order ${ord.orderNumber} ditarik ke POS! ${
          res.deductedIngredientsCount > 0
            ? `${res.deductedIngredientsCount} bahan gudang dipotong otomatis`
            : 'Stok menu diperbarui'
        }${res.pointsAwarded > 0 ? ` · +${res.pointsAwarded} pt member` : ''}${
          res.qualifiedCampaignName ? ` · +1 ${res.qualifiedCampaignName}` : ''
        }.`
      );
    } catch (err) {
      onToast(`Gagal menarik order ${ord.orderNumber}: ${describeFirestoreFailure(err).message}`);
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleAdvanceStatus = async (ord: KojiOrder, targetStatus: OrderStatus, markPaid = false) => {
    if (busyOrderId) return;
    setBusyOrderId(ord.id);
    try {
      const res = await confirmOrderAndDeductWarehouse({
        order: ord,
        products,
        warehouseItems,
        recipes,
        members,
        redemptions,
        staffEmail,
        targetStatus,
        markPaid,
        confirmPosGate: true,
        campaigns,
        growthConfig,
        referrals,
      });
      onToast(
        `Order ${ord.orderNumber} diperbarui ke ${targetStatus.toUpperCase()}${
          res.qualifiedCampaignName ? ` · +1 ${res.qualifiedCampaignName}` : ''
        }.`
      );
    } catch (err) {
      onToast(
        `Gagal memperbarui order ${ord.orderNumber} ke ${targetStatus.toUpperCase()}: ${
          describeFirestoreFailure(err).message
        }`
      );
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleSubmitPos = async (e: React.FormEvent) => {
    e.preventDefault();
    if (posCart.length === 0 || submitting) return;
    if (hasGuardrailBlock) {
      onToast(guardrailEval.violations[0] || maxDiscViolation || 'Transaksi ditahan oleh Profit Guardrail.');
      return;
    }
    if (isCashShort) {
      onToast('Nominal uang tunai kurang dari total pembayaran.');
      return;
    }

    setSubmitting(true);
    try {
      const effectiveMethod: PaymentMethod = isPartnerChannel ? 'Partner App' : paymentMethod;
      const effectiveCash =
        effectiveMethod === 'Tunai'
          ? cashTendered >= finalTotal
            ? cashTendered
            : finalTotal
          : 0;

      const {
        order,
        deductedIngredientsCount,
        pointsAwarded,
        qualifiedCampaignName,
        unlockedPassVoucher,
      } = await createPosOrderAtomic({
        staffUid: userUid,
        staffEmail,
        customerName,
        customerPhone,
        orderChannel: channel,
        tableOrAddress,
        notes,
        items: posCart,
        discount: combinedDiscount,
        paymentMethod: effectiveMethod,
        cashTendered: effectiveCash,
        memberId: verifiedMember ? verifiedMember.id : '',
        products,
        warehouseItems,
        recipes,
        members,
        appliedRedemption: selectedVoucher,
        bundleId: activeBundleId,
        bundleDiscount: activeBundleDiscount,
        memberQrVerified: Boolean(verifiedMember && memberQrVerified),
        campaigns,
        growthConfig,
        referrals,
      });

      setReceiptOrder(order);
      setPosCart([]);
      setNotes('');
      setDiscountInput(0);
      setCashTendered(0);
      setActiveBundleId('');
      setActiveBundleDiscount(0);
      handleClearVerifiedMember();
      onToast(
        `Transaksi POS ${order.orderNumber} (${effectiveMethod}) berhasil! ${
          deductedIngredientsCount > 0 ? `${deductedIngredientsCount} bahan gudang otomatis berkurang` : ''
        }${pointsAwarded > 0 ? ` · +${pointsAwarded} pt member` : ''}${
          qualifiedCampaignName ? ` · +1 ${qualifiedCampaignName}` : ''
        }${unlockedPassVoucher ? ' · Reward Pass Terbuka!' : ''}.`
      );
    } catch (err) {
      // The transaction failed, so the cart is intact and no receipt is shown.
      onToast(`Transaksi POS gagal disimpan: ${describeFirestoreFailure(err).message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitException = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exceptionOrder || !exceptionTargetMemberId || exceptionBusy) return;
    const targetMem = members.find((m) => m.id === exceptionTargetMemberId);
    if (!targetMem) {
      onToast('Pilih member Koji People yang valid.');
      return;
    }
    if (exceptionReason.trim().length < 3) {
      onToast('Alasan exception minimal 3 karakter.');
      return;
    }
    setExceptionBusy(true);
    try {
      await submitMemberExceptionRequest({
        order: exceptionOrder,
        member: targetMem,
        staffUid: userUid,
        staffEmail,
        reason: exceptionReason,
      });
      onToast(
        `Pengajuan Exception untuk ${exceptionOrder.orderNumber} → ${targetMem.memberCode} dikirim ke antrean persetujuan Manager/Owner.`
      );
      setExceptionOrder(null);
      setExceptionTargetMemberId('');
      setExceptionMemberQuery('');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengirim pengajuan exception.');
    } finally {
      setExceptionBusy(false);
    }
  };

  const handleConfirmRefundVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundOrder || refundBusy) return;
    if (refundReason.trim().length < 3) {
      onToast('Alasan Refund / Void wajib diisi.');
      return;
    }
    setRefundBusy(true);
    try {
      const mem = refundOrder.memberId
        ? members.find((m) => m.id === refundOrder.memberId) || null
        : null;
      const res = await reversePaidOrderAtomic({
        order: refundOrder,
        products,
        warehouseItems,
        recipes,
        member: mem,
        redemptions,
        habitVisits,
        referrals,
        staffEmail,
        reason: refundReason,
        restoreStock: refundRestoreStock,
      });
      onToast(
        `Order ${refundOrder.orderNumber} di-void/refund. ${
          res.reversedPoints > 0 ? `-${res.reversedPoints} pt dikembalikan` : ''
        }${res.reversedVisitsCount > 0 ? ` · ${res.reversedVisitsCount} habit visit dibatalkan` : ''}.`
      );
      setRefundOrder(null);
      setRefundReason('');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memproses refund/void.');
    } finally {
      setRefundBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. MANDATORY WEB-TO-POS PULL QUEUE */}
      <div className="bg-white border-2 border-[#EA580C]/40 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 bg-[#14261C] text-[#F7F6F2] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ArrowDownToLine className="w-4 h-4 text-[#EA580C]" />
            <div>
              <h2 className="font-bold text-sm m-0 leading-tight">
                Antrean Order Web / QR Masuk (Wajib Tarik &amp; Konfirmasi POS)
              </h2>
              <p className="text-[11px] text-[#F7F6F2]/70 m-0">
                Order pelanggan dari web/QR meja baru mulai diracik &amp; mengurangi stok gudang setelah ditarik ke POS.
              </p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-full bg-[#EA580C] text-white font-mono text-xs font-bold">
            {webQueuePending.length} Menunggu Konfirmasi
          </span>
        </div>

        {webQueuePending.length === 0 ? (
          <div className="px-5 py-5 text-xs text-neutral-500 flex items-center justify-between">
            <span>Semua order web / QR meja sudah ditarik ke POS &amp; diproses Barista.</span>
            <span className="font-mono text-[11px] text-emerald-700 font-semibold">Antrean Bersih ✓</span>
          </div>
        ) : (
          <div className="divide-y divide-neutral-200">
            {webQueuePending.map((ord) => {
              const isChatOpen = openChatOrderId === ord.id;
              const isBusy = busyOrderId === ord.id;
              return (
                <div key={ord.id} className="p-4 space-y-3 bg-amber-50/40">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1 min-w-[230px]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-sm text-[#14261C]">
                          {ord.orderNumber}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-[#EA580C]/15 text-[#C2410C] text-[10px] font-bold">
                          {ord.orderChannel} · {ord.tableOrAddress}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${
                            ord.paymentStatus === 'paid'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-sky-50 text-sky-800 border-sky-200'
                          }`}
                        >
                          {ord.paymentMethod} ({ord.paymentStatus === 'paid' ? 'Lunas' : 'Waiting QRIS'})
                        </span>
                        <span className="text-[11px] text-neutral-500 font-mono">
                          {formatKojiDateTime(ord.createdAt)}
                        </span>
                      </div>

                      <div className="text-xs font-semibold text-neutral-900">
                        {ord.customerName}
                        {ord.customerPhone ? ` · ${ord.customerPhone}` : ''}
                      </div>
                      <div className="text-xs text-neutral-700">
                        {ord.items.map((it) => `${it.qty}× ${it.name}`).join(', ')}
                      </div>
                      {ord.notes && (
                        <div className="text-[11px] text-amber-900 bg-amber-100/70 px-2.5 py-1 rounded">
                          Catatan: {ord.notes}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="font-mono font-bold text-sm text-[#14261C] mr-2">
                        {formatIDR(ord.total)}
                      </div>

                      <button
                        type="button"
                        onClick={() => setOpenChatOrderId(isChatOpen ? null : ord.id)}
                        className="px-3 py-2 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-100 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5 text-[#EA580C]" />
                        {isChatOpen ? 'Tutup Chat' : 'Chat'}
                      </button>

                      {ord.paymentStatus !== 'paid' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handlePullToPos(ord, true)}
                          className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Tarik POS + Lunas QRIS
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handlePullToPos(ord, false)}
                        className="px-3.5 py-2 rounded-lg bg-[#14261C] hover:bg-[#233D2B] text-[#F7F6F2] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Coffee className="w-3.5 h-3.5 text-[#EA580C]" />
                        {ord.paymentStatus === 'paid' ? 'Tarik ke POS & Mulai Racik' : 'Tarik & Konfirmasi'}
                      </button>
                    </div>
                  </div>

                  {isChatOpen && (
                    <OrderChatPanel
                      orderId={ord.id}
                      orderNumber={ord.orderNumber}
                      orderStatus={ord.status}
                      currentUserUid={userUid}
                      senderName={staffName || 'Kasir Koji'}
                      senderRole="staff"
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. INTERACTIVE POS REGISTER + CART SIDEBAR */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Menu Selector Grid */}
        <div className="xl:col-span-7 bg-white border border-neutral-200 rounded-2xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-sm m-0 text-[#14261C]">Kasir POS · Pilih Menu</h3>
              <p className="text-[11px] text-neutral-500 m-0">
                Setiap order POS langsung memotong stok menu &amp; bahan baku gudang sesuai resep.
              </p>
            </div>
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari menu POS..."
                className="w-full pl-8 pr-3 py-2 rounded-lg border border-neutral-200 text-xs focus:outline-none focus:border-[#14261C]"
              />
            </div>
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setCatFilter('all')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer ${
                catFilter === 'all'
                  ? 'bg-[#14261C] text-[#F7F6F2]'
                  : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
              }`}
            >
              Semua ({products.length})
            </button>
            {PRODUCT_CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCatFilter(c)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  catFilter === c
                    ? 'bg-[#14261C] text-[#F7F6F2]'
                    : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          {/* Daypart Combos Quick-Add Strip */}
          {activeDaypartChoices.length > 0 && (
            <div className="rounded-xl bg-[#F7F6F2] border border-neutral-200 p-3 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#14261C]">
                <span className="inline-flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-[#EA580C]" />
                  Daypart Combos (Habit Pass Boost)
                </span>
                <span className="font-mono text-[10px] text-neutral-500">
                  Anti-stacking dengan Voucher Poin
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {activeDaypartChoices.map(({ bundle, isActiveWindow }) => (
                  <button
                    key={bundle.id}
                    type="button"
                    onClick={() => handleAddPosDaypartBundle(bundle)}
                    className={`text-left rounded-lg border p-2.5 cursor-pointer transition-colors ${
                      isActiveWindow
                        ? 'bg-white border-[#EA580C]/60 hover:border-[#EA580C]'
                        : 'bg-neutral-100/70 border-neutral-200 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-bold text-[#14261C] truncate">
                        {bundle.name}
                      </span>
                      <span
                        className={`text-[9px] font-mono px-1.5 py-0.5 rounded ${
                          isActiveWindow
                            ? 'bg-emerald-100 text-emerald-800 font-bold'
                            : 'bg-neutral-200 text-neutral-600'
                        }`}
                      >
                        {isActiveWindow ? 'WIB AKTIF' : `${bundle.startHour}:00-${bundle.endHour}:00`}
                      </span>
                    </div>
                    <div className="text-[10px] text-neutral-600 truncate mt-0.5">
                      {bundle.description}
                    </div>
                    <div className="flex items-center justify-between mt-1.5 font-mono text-[11px]">
                      <span className="line-through text-neutral-400">
                        {formatIDR(bundle.regularPrice)}
                      </span>
                      <span className="font-bold text-[#DC2626]">
                        {formatIDR(bundle.bundlePrice)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[540px] overflow-y-auto pr-1">
            {filteredProducts.map((p) => {
              const inCart = posCart.find((i) => i.productId === p.id);
              const soldOut = !p.available || p.stock <= 0;
              const estHpp = computeProductCost(p.id, recipes, warehouseItems);
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={soldOut}
                  onClick={() => addToPosCart(p)}
                  className={`text-left rounded-xl border p-3 flex flex-col justify-between gap-2 transition-colors ${
                    soldOut
                      ? 'bg-neutral-100 border-neutral-200 opacity-50 cursor-not-allowed'
                      : inCart
                      ? 'bg-[#14261C]/6 border-[#14261C] cursor-pointer'
                      : 'bg-white border-neutral-200 hover:border-[#14261C]/40 cursor-pointer'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <img
                      src={getProductImageUrl(p)}
                      alt={p.name}
                      className="w-11 h-11 object-contain rounded-lg bg-[#F7F6F2]/60 p-1 shrink-0"
                    />
                    {inCart ? (
                      <span className="px-2 py-0.5 rounded-full bg-[#EA580C] text-white font-mono text-[11px] font-bold">
                        ×{inCart.qty}
                      </span>
                    ) : (
                      <span className="text-[10px] font-mono text-neutral-400">Stok {p.stock}</span>
                    )}
                  </div>
                  <div>
                    <div className="font-bold text-xs text-[#14261C] line-clamp-1">{p.name}</div>
                    <div className="text-[10px] text-neutral-500">{p.category}</div>
                  </div>
                  <div className="flex items-center justify-between gap-1 pt-1 border-t border-neutral-100">
                    <span className="font-mono font-bold text-xs text-[#14261C]">
                      {formatIDR(p.price)}
                    </span>
                    {estHpp > 0 && (
                      <span className="text-[9px] font-mono text-neutral-400">
                        HPP {formatIDR(estHpp)}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: POS Ticket & Payment */}
        <form
          onSubmit={handleSubmitPos}
          className="xl:col-span-5 bg-white border border-neutral-200 rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-[#DC2626]" />
              <h3 className="font-bold text-sm m-0">Tiket Transaksi POS</h3>
            </div>
            {posCart.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setPosCart([]);
                  setActiveBundleId('');
                  setActiveBundleDiscount(0);
                }}
                className="text-[11px] text-red-700 font-semibold hover:underline bg-transparent border-0 cursor-pointer"
              >
                Kosongkan
              </button>
            )}
          </div>

          {/* Cart Items */}
          <div className="border border-neutral-200 rounded-xl divide-y divide-neutral-200 max-h-48 overflow-y-auto">
            {posCart.length === 0 ? (
              <div className="py-7 text-center text-xs text-neutral-400">
                Ketuk kartu menu di kiri untuk mulai membuat pesanan POS.
              </div>
            ) : (
              posCart.map((it) => (
                <div key={it.productId} className="px-3 py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{it.name}</div>
                    <div className="text-[11px] font-mono text-neutral-500">
                      {formatIDR(it.price)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => updatePosQty(it.productId, -1)}
                      className="w-6 h-6 rounded border border-neutral-200 flex items-center justify-center hover:bg-neutral-100 cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="font-mono text-xs w-5 text-center font-bold">{it.qty}</span>
                    <button
                      type="button"
                      onClick={() => updatePosQty(it.productId, 1)}
                      className="w-6 h-6 rounded border border-neutral-200 flex items-center justify-center hover:bg-neutral-100 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updatePosQty(it.productId, -it.qty)}
                      className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                      aria-label="Hapus item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Channel & Table / Customer */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold mb-1 text-neutral-600">
                Channel Order
              </label>
              <select
                value={channel}
                onChange={(e) => {
                  const ch = e.target.value as OrderChannel;
                  setChannel(ch);
                  if (ch === 'GrabFood') setTableOrAddress('Driver GrabFood');
                  else if (ch === 'ShopeeFood') setTableOrAddress('Driver ShopeeFood');
                  else if (ch === 'GoFood') setTableOrAddress('Driver GoFood');
                  else if (ch === 'QR Meja')
                    setTableOrAddress(qrTables[0] ? tableChoiceValue(qrTables[0]) : 'Meja 01');
                  else if (ch === 'Takeaway Self') setTableOrAddress('Takeaway Self');
                  else setTableOrAddress('Kasir Bar');
                }}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs"
              >
                {ORDER_CHANNELS.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1 text-neutral-600">
                Meja / Keterangan Driver
              </label>
              {channel === 'QR Meja' ? (
                <select
                  value={tableOrAddress}
                  onChange={(e) => setTableOrAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs"
                >
                  {qrTables.map((t) => (
                    <option key={t.id} value={tableChoiceValue(t)}>
                      {t.label} ({t.area}) · kode {t.tableCode}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={tableOrAddress}
                  onChange={(e) => setTableOrAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs"
                />
              )}
            </div>
          </div>

          {/* Signed Member QR Verifier (Replaces arbitrary cashier dropdown) */}
          <div className="rounded-xl border border-neutral-200 bg-[#F7F6F2] p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[#14261C] inline-flex items-center gap-1.5">
                <QrCode className="w-3.5 h-3.5 text-[#EA580C]" />
                Scan Member QR Koji People (KP1|...)
              </span>
              {verifiedMember && (
                <button
                  type="button"
                  onClick={handleClearVerifiedMember}
                  className="text-[11px] font-semibold text-red-700 hover:underline bg-transparent border-0 cursor-pointer"
                >
                  Lepas Member
                </button>
              )}
            </div>

            {!verifiedMember ? (
              <div className="space-y-1.5">
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={qrScanInput}
                    onChange={(e) => setQrScanInput(e.target.value)}
                    placeholder="Tempel / scan KP1|uid|KP-xxxxx|SIG..."
                    className="flex-1 px-2.5 py-2 rounded-lg border border-neutral-300 bg-white text-[11px] font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleVerifyMemberQr}
                    className="px-3 py-2 rounded-lg bg-[#14261C] text-[#F7F6F2] text-[11px] font-bold whitespace-nowrap cursor-pointer"
                  >
                    Verifikasi QR
                  </button>
                </div>
                {qrVerifyError && (
                  <div className="text-[11px] text-red-800 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5 flex items-start gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{qrVerifyError}</span>
                  </div>
                )}
                <div className="text-[10px] text-neutral-500">
                  Kasir tidak dapat memilih member manual. Jika pelanggan lupa membawa QR, proses order sebagai Guest lalu ajukan Controlled Exception pada order tersebut.
                </div>
              </div>
            ) : (
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                    <ShieldCheck className="w-4 h-4 text-emerald-700" />
                    {verifiedMember.name} · {verifiedMember.memberCode}
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-700 text-white">
                    {verifiedMember.tier} · {getMemberBalances(verifiedMember).spendablePoints} pt
                  </span>
                </div>

                {/* Member Reward Voucher Picker */}
                <div>
                  <label className="block text-[10px] font-semibold text-emerald-900 mb-1">
                    Terapkan Voucher Member ({memberAvailableVouchers.length} tersedia)
                  </label>
                  <select
                    value={selectedVoucherId}
                    onChange={(e) => setSelectedVoucherId(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-white text-[11px]"
                  >
                    <option value="">Tanpa Voucher</option>
                    {memberAvailableVouchers.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.rewardTitle} (-{formatIDR(v.discountAmount)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-semibold mb-1 text-neutral-600">
              Nama Pelanggan *
            </label>
            <input
              type="text"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold mb-1 text-neutral-600">
                Diskon Manual POS (IDR)
              </label>
              <input
                type="number"
                min={0}
                max={subtotal}
                value={discountInput || ''}
                onChange={(e) => setDiscountInput(Number(e.target.value) || 0)}
                placeholder="0"
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1 text-neutral-600">
                Catatan Barista
              </label>
              <input
                type="text"
                maxLength={250}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Less ice / PIN driver..."
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs"
              />
            </div>
          </div>

          {/* Payment Method: QRIS or Tunai */}
          <div className="space-y-2 pt-1">
            <label className="block text-[11px] font-semibold text-neutral-600">
              Metode Pembayaran Kasir
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(isPartnerChannel ? (['Partner App'] as PaymentMethod[]) : POS_PAYMENT_METHODS).map(
                (pm) => (
                  <button
                    key={pm}
                    type="button"
                    onClick={() => setPaymentMethod(pm)}
                    className={`py-2 px-2 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      (isPartnerChannel ? 'Partner App' : paymentMethod) === pm
                        ? 'bg-[#14261C] text-[#F7F6F2] border-[#14261C]'
                        : 'bg-neutral-50 text-neutral-700 border-neutral-200'
                    }`}
                  >
                    {pm === 'Tunai' ? (
                      <Banknote className="w-3.5 h-3.5 text-[#EA580C]" />
                    ) : pm === 'QRIS' ? (
                      <QrCode className="w-3.5 h-3.5 text-[#EA580C]" />
                    ) : (
                      <CreditCard className="w-3.5 h-3.5" />
                    )}
                    {pm}
                  </button>
                )
              )}
            </div>

            {/* Live Cash & Change Calculator */}
            {!isPartnerChannel && paymentMethod === 'Tunai' && (
              <div className="rounded-xl bg-[#F7F6F2] border border-neutral-200 p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-neutral-700">Uang Tunai Diterima</span>
                  <span className="font-mono text-[11px] text-neutral-500">
                    Tagihan: {formatIDR(finalTotal)}
                  </span>
                </div>
                <input
                  type="number"
                  min={0}
                  value={cashTendered || ''}
                  onChange={(e) => setCashTendered(Number(e.target.value) || 0)}
                  placeholder={`Minimal ${finalTotal}`}
                  className="w-full px-3 py-2 rounded-lg bg-white border border-neutral-300 text-sm font-mono font-bold"
                />
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCashTendered(finalTotal)}
                    className="px-2.5 py-1 rounded bg-white border border-neutral-300 text-[11px] font-semibold cursor-pointer"
                  >
                    Uang Pas
                  </button>
                  {[20000, 50000, 100000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setCashTendered(amt)}
                      className="px-2.5 py-1 rounded bg-white border border-neutral-300 text-[11px] font-mono font-semibold cursor-pointer"
                    >
                      {formatIDR(amt)}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between text-xs pt-1 border-t border-neutral-200">
                  <span className="font-semibold">Kembalian</span>
                  <span
                    className={`font-mono font-bold text-sm ${
                      isCashShort ? 'text-red-600' : 'text-emerald-700'
                    }`}
                  >
                    {isCashShort
                      ? `Kurang ${formatIDR(finalTotal - cashTendered)}`
                      : formatIDR(changeAmount)}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Guardrail Alerts */}
          {(guardrailEval.violations.length > 0 || maxDiscViolation) && (
            <div className="rounded-xl bg-red-50 border border-red-300 p-3 space-y-1 text-[11px] text-red-900">
              <div className="font-bold flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                Profit Guardrail Menahan Checkout
              </div>
              {guardrailEval.violations.map((v, i) => (
                <div key={i}>• {v}</div>
              ))}
              {maxDiscViolation && <div>• {maxDiscViolation}</div>}
            </div>
          )}

          {(guardrailEval.warnings.length > 0 || marginWarning) && (
            <div className="rounded-xl bg-amber-50 border border-amber-300 p-2.5 space-y-1 text-[11px] text-amber-900">
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                Peringatan Profit Guardrail
              </div>
              {marginWarning && <div>• {marginWarning}</div>}
              {guardrailEval.warnings
                .filter((w) => !w.includes('margin'))
                .map((w, i) => (
                  <div key={i}>• {w}</div>
                ))}
            </div>
          )}

          {/* Summary Box */}
          <div className="rounded-xl bg-[#14261C] text-[#F7F6F2] p-4 space-y-1.5 text-xs">
            <div className="flex justify-between opacity-75">
              <span>Subtotal ({posCart.reduce((s, i) => s + i.qty, 0)} item)</span>
              <span className="font-mono">{formatIDR(subtotal)}</span>
            </div>
            {activeBundleDiscount > 0 && (
              <div className="flex justify-between text-[#EA580C]">
                <span>Daypart Combo ({activeBundleId})</span>
                <span className="font-mono">-{formatIDR(activeBundleDiscount)}</span>
              </div>
            )}
            {guardrailEval.loyaltyDiscount > 0 && (
              <div className="flex justify-between text-emerald-300">
                <span>Voucher ({selectedVoucher?.rewardTitle})</span>
                <span className="font-mono">-{formatIDR(guardrailEval.loyaltyDiscount)}</span>
              </div>
            )}
            {manualDiscount > 0 && (
              <div className="flex justify-between text-[#EA580C]">
                <span>Diskon Manual POS</span>
                <span className="font-mono">-{formatIDR(manualDiscount)}</span>
              </div>
            )}
            <div className="flex justify-between text-[11px] opacity-70">
              <span>Est. HPP Resep · Margin {effectiveMarginPct}%</span>
              <span className="font-mono">{formatIDR(estCogs)}</span>
            </div>
            {verifiedMember && (
              <div className="flex justify-between text-[11px] text-emerald-300">
                <span>Est. Perolehan Poin Member</span>
                <span className="font-mono font-bold">+{guardrailEval.estimatedPoints} pt</span>
              </div>
            )}
            <div className="border-t border-white/15 pt-2 flex justify-between font-bold text-base">
              <span>Total Tagihan</span>
              <span className="font-mono">{formatIDR(finalTotal)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={posCart.length === 0 || submitting || isCashShort || hasGuardrailBlock}
            className="w-full py-3 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-bold text-sm cursor-pointer disabled:opacity-45"
          >
            {submitting
              ? 'Memproses Transaksi & Potong Gudang...'
              : `Bayar & Proses Bar (${isPartnerChannel ? 'Partner App' : paymentMethod})`}
          </button>
        </form>
      </div>

      {/* 3. ACTIVE BAR BOARD (Preparing / Ready + Exception / Refund / Live Chat) */}
      {activeBarOrders.length > 0 && (
        <div className="bg-white border border-neutral-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm m-0 flex items-center gap-2 text-[#14261C]">
              <Sparkles className="w-4 h-4 text-[#EA580C]" />
              Antrean Sedang Diracik &amp; Siap Saji ({activeBarOrders.length})
            </h3>
            <span className="text-[11px] text-neutral-500">
              Update status, ajukan exception lupa QR, atau void/refund teraudit
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeBarOrders.map((ord) => {
              const isChatOpen = openChatOrderId === ord.id;
              return (
                <div
                  key={ord.id}
                  className="rounded-xl border border-neutral-200 p-3.5 space-y-2.5 bg-neutral-50/70"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-bold text-sm">{ord.orderNumber}</span>
                      <span className="text-xs text-neutral-500 ml-2">
                        {ord.orderChannel} · {ord.tableOrAddress}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-[#14261C] text-[#F7F6F2]">
                      {ord.status}
                    </span>
                  </div>
                  <div className="text-xs font-medium text-neutral-800">
                    {ord.customerName} — {ord.items.map((it) => `${it.qty}× ${it.name}`).join(', ')}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setReceiptOrder(ord)}
                      className="px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Printer className="w-3 h-3" /> Struk
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpenChatOrderId(isChatOpen ? null : ord.id)}
                      className="px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <MessageCircle className="w-3 h-3 text-[#EA580C]" />
                      {isChatOpen ? 'Tutup Chat' : 'Chat'}
                    </button>
                    {!ord.memberId && (
                      <button
                        type="button"
                        onClick={() => {
                          setExceptionOrder(ord);
                          setExceptionTargetMemberId('');
                          setExceptionReason('Member lupa scan QR saat pembayaran di kasir');
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ShieldAlert className="w-3 h-3" /> Lupa QR
                      </button>
                    )}
                    {ord.paymentStatus !== 'refunded' && (
                      <button
                        type="button"
                        onClick={() => {
                          setRefundOrder(ord);
                          setRefundReason('');
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" /> Void
                      </button>
                    )}
                    {ord.status === 'preparing' && (
                      <button
                        type="button"
                        disabled={busyOrderId === ord.id}
                        onClick={() => handleAdvanceStatus(ord, 'ready')}
                        className="px-3 py-1.5 rounded-lg bg-[#EA580C] text-white text-[11px] font-bold cursor-pointer ml-auto"
                      >
                        Tandai Ready
                      </button>
                    )}
                    {ord.status === 'ready' && (
                      <button
                        type="button"
                        disabled={busyOrderId === ord.id}
                        onClick={() => handleAdvanceStatus(ord, 'completed', ord.paymentStatus !== 'paid')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ml-auto"
                      >
                        <UserCheck className="w-3 h-3" /> Served / Selesai
                      </button>
                    )}
                  </div>
                  {isChatOpen && (
                    <OrderChatPanel
                      orderId={ord.id}
                      orderNumber={ord.orderNumber}
                      orderStatus={ord.status}
                      currentUserUid={userUid}
                      senderName={staffName || 'Barista Koji'}
                      senderRole="staff"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3B. RECENT SETTLED POS ORDERS (Controlled Exception & Refund/Void Desk) */}
      {recentSettledOrders.length > 0 && (
        <div className="bg-white border border-neutral-200 rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-sm m-0 text-[#14261C]">
                Transaksi Selesai / Lunas Terbaru (Controlled Exception &amp; Refund/Void)
              </h3>
              <p className="text-[11px] text-neutral-500 m-0">
                Ajukan exception jika member lupa scan QR (wajib disetujui Manager/Owner) atau lakukan Refund/Void untuk mengembalikan poin, habit visit &amp; stok.
              </p>
            </div>
          </div>
          <div className="divide-y divide-neutral-200">
            {recentSettledOrders.map((ord) => (
              <div key={ord.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="min-w-[200px]">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[#14261C]">{ord.orderNumber}</span>
                    <span className="text-neutral-500">{ord.customerName}</span>
                    <span className="px-2 py-0.5 rounded bg-neutral-100 font-mono text-[10px]">
                      {ord.orderChannel}
                    </span>
                    {ord.memberId ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-mono">
                        Member Terhubung ({ord.earnedPoints || 0} pt)
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-mono">
                        Non-Member / Belum Scan
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-neutral-500 mt-0.5">
                    {formatIDR(ord.total)} · {ord.paymentMethod} ({ord.paymentStatus}) · {formatKojiDateTime(ord.createdAt)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setReceiptOrder(ord)}
                    className="px-2.5 py-1 rounded-lg border border-neutral-300 bg-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="w-3 h-3" /> Struk
                  </button>
                  {!ord.memberId && ord.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() => {
                        setExceptionOrder(ord);
                        setExceptionTargetMemberId('');
                        setExceptionReason('Member lupa scan QR saat transaksi di kasir');
                      }}
                      className="px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ShieldAlert className="w-3 h-3" /> Exception Lupa QR
                    </button>
                  )}
                  {ord.paymentStatus !== 'refunded' && (
                    <button
                      type="button"
                      onClick={() => {
                        setRefundOrder(ord);
                        setRefundReason('');
                      }}
                      className="px-2.5 py-1 rounded-lg border border-red-200 bg-red-50 text-red-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" /> Refund / Void
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. PRINTABLE THERMAL / A5 POS RECEIPT MODAL */}
      {receiptOrder && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-neutral-200 w-full max-w-sm overflow-hidden shadow-2xl">
            <div className="no-print px-5 py-3 bg-[#F7F6F2] border-b border-neutral-200 flex items-center justify-between">
              <span className="font-bold text-xs text-[#14261C]">Preview Struk POS</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-lg bg-[#14261C] text-[#F7F6F2] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Cetak Struk
                </button>
                <button
                  type="button"
                  onClick={() => setReceiptOrder(null)}
                  className="p-1.5 rounded-lg hover:bg-neutral-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div id="koji-print-root" className="p-6 font-mono text-xs text-[#14261C] space-y-3">
              <div className="text-center space-y-1 border-b border-dashed border-neutral-400 pb-3">
                <div className="flex justify-center">
                  <KojiLogoMark className="w-8 h-8" colors={['#14261C', '#EA580C', '#14261C', '#FFB27A']} />
                </div>
                <div className="font-bold text-sm tracking-wider uppercase">{storeConfig.storeName}</div>
                <div className="text-[10px] opacity-75">{storeConfig.address}</div>
                <div className="text-[10px] opacity-75">{storeConfig.phone}</div>
              </div>

              <div className="space-y-0.5 text-[11px] border-b border-dashed border-neutral-400 pb-2.5">
                <div className="flex justify-between">
                  <span>No. Order:</span>
                  <strong>{receiptOrder.orderNumber}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Waktu:</span>
                  <span>{formatKojiDateTime(receiptOrder.createdAt)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Pelanggan:</span>
                  <span>{receiptOrder.customerName}</span>
                </div>
                <div className="flex justify-between">
                  <span>Channel:</span>
                  <span>
                    {receiptOrder.orderChannel} · {receiptOrder.tableOrAddress}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5 border-b border-dashed border-neutral-400 pb-2.5">
                {receiptOrder.items.map((it, i) => (
                  <div key={i} className="flex justify-between gap-2">
                    <span>
                      {it.qty}× {it.name}
                    </span>
                    <span>{formatIDR(it.price * it.qty)}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-1">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{formatIDR(receiptOrder.subtotal)}</span>
                </div>
                {receiptOrder.discount > 0 && (
                  <div className="flex justify-between">
                    <span>Diskon</span>
                    <span>-{formatIDR(receiptOrder.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-sm pt-1 border-t border-neutral-300">
                  <span>TOTAL</span>
                  <span>{formatIDR(receiptOrder.total)}</span>
                </div>
                <div className="flex justify-between text-[11px] pt-1">
                  <span>Metode ({receiptOrder.paymentMethod})</span>
                  <span>{receiptOrder.paymentStatus === 'paid' ? 'LUNAS' : 'PENDING'}</span>
                </div>
                {receiptOrder.paymentMethod === 'Tunai' && receiptOrder.cashTendered !== undefined && (
                  <>
                    <div className="flex justify-between text-[11px]">
                      <span>Tunai Diterima</span>
                      <span>{formatIDR(receiptOrder.cashTendered)}</span>
                    </div>
                    <div className="flex justify-between text-[11px] font-bold">
                      <span>Kembalian</span>
                      <span>{formatIDR(receiptOrder.changeAmount || 0)}</span>
                    </div>
                  </>
                )}
              </div>

              <div className="text-center text-[10px] opacity-75 pt-3 border-t border-dashed border-neutral-400">
                Terima kasih telah berkunjung ke Koji Space Malang!
                <br />
                {storeConfig.tagline}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. CONTROLLED EXCEPTION REQUEST MODAL ("LUPA SCAN QR") */}
      {exceptionOrder && (
        <div className="fixed inset-0 z-[125] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <form
            onSubmit={handleSubmitException}
            className="bg-white rounded-2xl border border-neutral-200 w-full max-w-md p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
              <div>
                <h3 className="font-bold text-sm m-0 text-[#14261C]">
                  Ajukan Controlled Exception · {exceptionOrder.orderNumber}
                </h3>
                <p className="text-[11px] text-neutral-500 m-0">
                  Klaim tertunda membutuhkan persetujuan Manager/Owner dan masuk audit log.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExceptionOrder(null)}
                className="p-1.5 rounded-lg hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
              Order: <strong>{exceptionOrder.orderNumber}</strong> ·{' '}
              {formatIDR(exceptionOrder.total)} ({exceptionOrder.orderChannel})
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Cari Member Koji People</label>
              <input
                type="text"
                value={exceptionMemberQuery}
                onChange={(e) => setExceptionMemberQuery(e.target.value)}
                placeholder="Ketik nama atau kode KP-xxxxx..."
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs mb-2"
              />
              <select
                required
                value={exceptionTargetMemberId}
                onChange={(e) => setExceptionTargetMemberId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs"
              >
                <option value="">-- Pilih Member Tujuan --</option>
                {members
                  .filter((m) => {
                    const q = exceptionMemberQuery.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      m.name.toLowerCase().includes(q) ||
                      m.memberCode.toLowerCase().includes(q) ||
                      m.email.toLowerCase().includes(q)
                    );
                  })
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.memberCode} · {m.name} ({m.email})
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Alasan Exception *</label>
              <textarea
                rows={2}
                required
                maxLength={220}
                value={exceptionReason}
                onChange={(e) => setExceptionReason(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-neutral-200">
              <button
                type="button"
                onClick={() => setExceptionOrder(null)}
                className="px-4 py-2 rounded-lg border border-neutral-200 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={exceptionBusy}
                className="px-4 py-2 rounded-lg bg-[#EA580C] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {exceptionBusy ? 'Mengirim...' : 'Kirim ke Antrean Approval'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 6. REFUND / VOID REVERSAL MODAL */}
      {refundOrder && (
        <div className="fixed inset-0 z-[125] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <form
            onSubmit={handleConfirmRefundVoid}
            className="bg-white rounded-2xl border border-neutral-200 w-full max-w-md p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
              <div>
                <h3 className="font-bold text-sm m-0 text-red-800">
                  Refund / Void Reversal · {refundOrder.orderNumber}
                </h3>
                <p className="text-[11px] text-neutral-500 m-0">
                  Mengembalikan poin member, membatalkan Habit Visit, dan mencatat Audit Log.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRefundOrder(null)}
                className="p-1.5 rounded-lg hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-900 space-y-1">
              <div>
                Total Refund: <strong>{formatIDR(refundOrder.total)}</strong>
              </div>
              {refundOrder.memberId && (
                <div>
                  Poin terhubung ({refundOrder.earnedPoints || 0} pt) &amp; Habit Visit pada order ini akan dibatalkan otomatis.
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Alasan Refund / Void *</label>
              <input
                type="text"
                required
                maxLength={200}
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="Misal: Salah input menu / Pelanggan batal..."
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={refundRestoreStock}
                onChange={(e) => setRefundRestoreStock(e.target.checked)}
                className="w-4 h-4 accent-[#14261C]"
              />
              Kembalikan stok produk &amp; bahan baku gudang
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-neutral-200">
              <button
                type="button"
                onClick={() => setRefundOrder(null)}
                className="px-4 py-2 rounded-lg border border-neutral-200 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={refundBusy}
                className="px-4 py-2 rounded-lg bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {refundBusy ? 'Memproses Void...' : 'Konfirmasi Refund / Void'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
