import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  Banknote,
  CheckCircle2,
  Coffee,
  Copy,
  CreditCard,
  Info,
  MessageCircle,
  Minus,
  PauseCircle,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Trash2,
  UserCheck,
  Users,
  Wallet,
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
} from '../../data/kojiOpsData';
import {
  DEFAULT_DAYPART_BUNDLES,
  DEFAULT_GROWTH_CONFIG,
  DEFAULT_HABIT_CAMPAIGNS,
  DaypartBundle,
  GrowthGuardrailConfig,
  HabitPassCampaign,
  HabitVisitRecord,
  ReferralRecord,
} from '../../data/kojiGrowthData';
import { db } from '../../firebase';
import { describeFirestoreFailure } from '../../utils/firestoreFailure';
import {
  evaluateCartGuardrails,
  getActiveDaypartBundles,
  getMemberBalances,
  reversePaidOrderAtomic,
  submitMemberExceptionRequest,
  verifyMemberQrPayload,
} from '../../utils/kojiFlywheelEngine';
import {
  computeOrderCogs,
  computeProductCost,
  confirmOrderAndDeductWarehouse,
  createPosOrderAtomic,
} from '../../utils/warehouseInventory';
import { resolveTablePrefill, tableChoiceValue } from '../../utils/qrTablePayload';
import {
  createServerOpsOrder,
  patchServerOpsOrder,
} from '../../services/opsSyncService';
import { KojiLogoMark } from '../shared/KojiBrand';
import { OrderChatPanel } from './OrderChatPanel';
import {
  loadThermalPaperWidth,
  printKitchenTicket,
  printThermalReceipt,
  saveThermalPaperWidth,
  type ThermalPaperWidth,
} from '../../utils/thermalPrint';
import {
  PosHeldOrdersModal,
  PosModifierModal,
  PosShiftDrawerModal,
  PosSplitBillModal,
  loadCashShift,
  loadHeldOrders,
  saveCashShift,
  saveHeldOrders,
  type CashShiftState,
  type HeldOrder,
} from './PosProTools';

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
  useServerOps?: boolean;
  portalToken?: string | null;
  canRefund?: boolean;
  onServerOrderMutated?: (order?: KojiOrder) => void;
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
  useServerOps = false,
  portalToken = null,
  canRefund = true,
  onServerOrderMutated,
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
  const [splitPayEnabled, setSplitPayEnabled] = useState(false);
  const [splitSecondMethod, setSplitSecondMethod] = useState<PaymentMethod>('QRIS');
  const [splitFirstAmount, setSplitFirstAmount] = useState<number>(0);
  const [heldOrders, setHeldOrders] = useState<HeldOrder[]>(() => loadHeldOrders());
  const [heldModalOpen, setHeldModalOpen] = useState(false);
  const [modifierTarget, setModifierTarget] = useState<OrderItem | null>(null);
  const [splitBillOpen, setSplitBillOpen] = useState(false);
  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [cashShift, setCashShift] = useState<CashShiftState>(() => loadCashShift(staffName));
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

  // Pull Web-to-POS queue state & Ticket/Detail drawers
  const [webQueueOpen, setWebQueueOpen] = useState(false);
  const [ticketDrawerOpen, setTicketDrawerOpen] = useState(false);
  const [detailProduct, setDetailProduct] = useState<KojiProduct | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const posFormRef = useRef<HTMLFormElement | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [openChatOrderId, setOpenChatOrderId] = useState<string | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<KojiOrder | null>(null);
  const [waCopied, setWaCopied] = useState(false);
  const [paperWidth, setPaperWidth] = useState<ThermalPaperWidth>(() => loadThermalPaperWidth());

  const handleSelectPaperWidth = (next: ThermalPaperWidth) => {
    setPaperWidth(next);
    saveThermalPaperWidth(next);
  };

  const handlePrintReceipt = (order: KojiOrder) => {
    const ok = printThermalReceipt(order, storeConfig, paperWidth, staffName);
    if (!ok) onToast('Tidak dapat membuka dialog cetak struk.');
  };

  const handlePrintKitchen = (order: KojiOrder, station: 'all' | 'bar' | 'kitchen' = 'all') => {
    const ok = printKitchenTicket(order, storeConfig, products, paperWidth, station);
    if (ok) {
      onToast(`Mencetak tiket ${station === 'all' ? 'Bar/Dapur' : station} ${order.orderNumber}...`);
    } else {
      onToast('Tidak ada item untuk dicetak pada stasiun ini.');
    }
  };

  const handleCopyWhatsAppReceipt = async (order: KojiOrder) => {
    const lines = [
      `*${storeConfig.storeName || 'KOJI SPACE'}*`,
      `Struk Pesanan: *${order.orderNumber}*`,
      `Waktu: ${formatKojiDateTime(order.createdAt)}`,
      `Pelanggan: ${order.customerName} (${order.orderChannel} · ${order.tableOrAddress})`,
      '-------------------------',
      ...order.items.map((it) => `${it.qty}x ${it.name} — ${formatIDR(it.price * it.qty)}`),
      '-------------------------',
      `Subtotal: ${formatIDR(order.subtotal)}`,
      ...(order.discount > 0 ? [`Diskon: -${formatIDR(order.discount)}`] : []),
      `*TOTAL: ${formatIDR(order.total)}*`,
      `Pembayaran: ${order.paymentMethod} (${order.paymentStatus === 'paid' ? 'LUNAS' : 'PENDING'})`,
      '',
      'Terima kasih telah memesan di KOJI SPACE Malang!',
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setWaCopied(true);
      onToast('Struk siap kirim WhatsApp berhasil disalin.');
      window.setTimeout(() => setWaCopied(false), 2000);
    } catch {
      onToast('Tidak dapat menyalin struk. Coba ulangi.');
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'F4') {
        e.preventDefault();
        setTicketDrawerOpen((open) => !open);
      } else if (e.key === 'F8') {
        e.preventDefault();
        if (!ticketDrawerOpen && posCart.length > 0) {
          setTicketDrawerOpen(true);
          window.setTimeout(() => posFormRef.current?.requestSubmit(), 60);
        } else {
          posFormRef.current?.requestSubmit();
        }
      } else if (e.key === 'Escape') {
        if (detailProduct) setDetailProduct(null);
        else if (ticketDrawerOpen) setTicketDrawerOpen(false);
        else if (webQueueOpen) setWebQueueOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [webQueueOpen, ticketDrawerOpen, detailProduct, posCart.length]);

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
      if (useServerOps) {
        const updated = await patchServerOpsOrder(
          ord.id,
          {
            status: 'preparing',
            paymentStatus: markPaid ? 'paid' : ord.paymentStatus,
            posConfirmed: true,
          },
          portalToken
        );
        onServerOrderMutated?.(updated);
        onToast(`Order ${ord.orderNumber} ditarik ke POS & disinkronkan ke server!`);
        return;
      }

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
      onToast(
        `Gagal menarik order ${ord.orderNumber}: ${
          useServerOps
            ? err instanceof Error
              ? err.message
              : 'Gagal menghubungi server.'
            : describeFirestoreFailure(err).message
        }`
      );
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleAdvanceStatus = async (ord: KojiOrder, targetStatus: OrderStatus, markPaid = false) => {
    if (busyOrderId) return;
    setBusyOrderId(ord.id);
    try {
      if (useServerOps) {
        const updated = await patchServerOpsOrder(
          ord.id,
          {
            status: targetStatus,
            paymentStatus: markPaid ? 'paid' : ord.paymentStatus,
            posConfirmed: true,
          },
          portalToken
        );
        onServerOrderMutated?.(updated);
        onToast(`Order ${ord.orderNumber} diperbarui ke ${targetStatus.toUpperCase()}.`);
        return;
      }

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
          useServerOps
            ? err instanceof Error
              ? err.message
              : 'Gagal menghubungi server.'
            : describeFirestoreFailure(err).message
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

      const effectiveNotes = splitPayEnabled && !isPartnerChannel
        ? `${notes.trim() ? `${notes.trim()} · ` : ''}[Split: ${paymentMethod} ${formatIDR(
            Math.min(finalTotal, Math.max(0, splitFirstAmount))
          )} + ${splitSecondMethod} ${formatIDR(Math.max(0, finalTotal - Math.max(0, splitFirstAmount)))}]`
        : notes.trim();

      if (useServerOps) {
        const orderId = `POS-${Date.now().toString(36).toUpperCase()}`;
        const orderType: KojiOrder['orderType'] =
          channel === 'QR Meja'
            ? 'Dine In'
            : channel === 'Web Delivery' || isPartnerChannel
            ? 'Delivery'
            : 'Takeaway';
        const { order, stockUpdated } = await createServerOpsOrder(
          {
            id: orderId,
            orderNumber: orderId,
            userId: verifiedMember ? verifiedMember.id : userUid || 'pos-staff',
            customerName: customerName.trim() || 'Walk-in Guest',
            customerPhone: customerPhone.trim(),
            orderType,
            orderChannel: channel,
            tableOrAddress: tableOrAddress.trim() || 'Kasir Bar',
            notes: effectiveNotes,
            items: posCart,
            subtotal,
            discount: combinedDiscount,
            total: finalTotal,
            paymentMethod: effectiveMethod,
            paymentStatus: 'paid',
            paymentRef: `${effectiveMethod}-${orderId}`,
            cashTendered: effectiveCash,
            changeDue: effectiveMethod === 'Tunai' ? Math.max(0, effectiveCash - finalTotal) : 0,
            memberId: verifiedMember ? verifiedMember.id : '',
            status: 'preparing',
            posConfirmed: true,
            createdBy: staffEmail,
          },
          portalToken
        );

        setReceiptOrder(order);
        setTicketDrawerOpen(false);
        setPosCart([]);
        setNotes('');
        setDiscountInput(0);
        setCashTendered(0);
        setActiveBundleId('');
        setActiveBundleDiscount(0);
        handleClearVerifiedMember();
        onServerOrderMutated?.(order);
        onToast(
          `Transaksi POS ${order.orderNumber} (${effectiveMethod}) tersimpan di server!${
            stockUpdated ? ' Stok menu otomatis diperbarui.' : ''
          }`
        );
        return;
      }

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
      setTicketDrawerOpen(false);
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
      onToast(
        `Transaksi POS gagal disimpan: ${
          useServerOps
            ? err instanceof Error
              ? err.message
              : 'Gagal menghubungi server.'
            : describeFirestoreFailure(err).message
        }`
      );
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
    if (!canRefund) {
      onToast('Hanya Owner atau Manager yang dapat memproses Refund / Void.');
      return;
    }
    if (refundReason.trim().length < 3) {
      onToast('Alasan Refund / Void wajib diisi.');
      return;
    }
    setRefundBusy(true);
    try {
      if (useServerOps) {
        const updated = await patchServerOpsOrder(
          refundOrder.id,
          {
            status: 'cancelled',
            paymentStatus: 'refunded',
            cancelReason: refundReason.trim(),
          },
          portalToken || undefined
        );
        onServerOrderMutated?.(updated);
        onToast(
          `Order ${refundOrder.orderNumber} di-void/refund di server. Stok & poin member disinkronkan otomatis.`
        );
        setRefundOrder(null);
        setRefundReason('');
        return;
      }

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

  const handleHoldCurrentCart = () => {
    if (posCart.length === 0) {
      onToast('Keranjang masih kosong — tidak ada item untuk ditahan.');
      return;
    }
    const label = `${customerName.trim() || 'Guest'} · ${tableOrAddress.trim() || channel}`;
    const entry: HeldOrder = {
      id: `HOLD-${Date.now().toString(36).toUpperCase()}`,
      label,
      createdAt: Date.now(),
      channel,
      tableOrAddress,
      customerName,
      customerPhone,
      notes,
      cart: posCart,
      discountInput,
      paymentMethod,
    };
    const next = [entry, ...heldOrders];
    setHeldOrders(next);
    saveHeldOrders(next);
    setPosCart([]);
    setNotes('');
    setDiscountInput(0);
    setTicketDrawerOpen(false);
    onToast(`Bill "${label}" disimpan ke Open Bills (${next.length} antrean).`);
  };

  const handleRecallHeldOrder = (entry: HeldOrder) => {
    setChannel(entry.channel);
    setTableOrAddress(entry.tableOrAddress);
    setCustomerName(entry.customerName);
    setCustomerPhone(entry.customerPhone);
    setNotes(entry.notes);
    setPosCart(entry.cart);
    setDiscountInput(entry.discountInput);
    setPaymentMethod(entry.paymentMethod);
    const next = heldOrders.filter((h) => h.id !== entry.id);
    setHeldOrders(next);
    saveHeldOrders(next);
    setHeldModalOpen(false);
    setTicketDrawerOpen(true);
    onToast(`Bill "${entry.label}" dikembalikan ke kasir.`);
  };

  const handleDeleteHeldOrder = (id: string) => {
    const next = heldOrders.filter((h) => h.id !== id);
    setHeldOrders(next);
    saveHeldOrders(next);
  };

  const handleUpdateShift = (next: CashShiftState) => {
    setCashShift(next);
    saveCashShift(next);
  };

  const cashSalesToday = useMemo(() => {
    const todayStr = new Date().toDateString();
    return orders
      .filter((o) => o.paymentMethod === 'Tunai' && o.paymentStatus === 'paid')
      .filter((o) => {
        const ts = typeof o.createdAt === 'number' ? o.createdAt : Date.parse(String(o.createdAt || ''));
        return Number.isFinite(ts) && new Date(ts).toDateString() === todayStr;
      })
      .reduce((s, o) => s + (o.total || 0), 0);
  }, [orders]);

  return (
    <div className="space-y-4 pb-24">
      {/* POS PRO QUICK TOOLBAR (Open Bills · Shift Drawer · Split Bill) */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-white/85 backdrop-blur-md border border-[#14261C]/10 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleHoldCurrentCart}
            disabled={posCart.length === 0}
            className="px-3 py-1.5 rounded-full bg-[#EEF2EC] hover:bg-[#E1E8DD] disabled:opacity-40 text-[#16281B] text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <PauseCircle className="w-3.5 h-3.5 text-[#596B42]" />
            Tahan Bill
          </button>
          <button
            type="button"
            onClick={() => setHeldModalOpen(true)}
            className="px-3 py-1.5 rounded-full bg-[#14261C] text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5 text-[#A6B392]" />
            Open Bills ({heldOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setShiftModalOpen(true)}
            className={`px-3 py-1.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
              cashShift.openedAt && !cashShift.closedAt
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}
          >
            <Wallet className="w-3.5 h-3.5" />
            {cashShift.openedAt && !cashShift.closedAt ? 'Shift Aktif (X/Z)' : 'Buka Shift Kasir'}
          </button>
          <button
            type="button"
            onClick={() => setSplitBillOpen(true)}
            disabled={posCart.length === 0}
            className="px-3 py-1.5 rounded-full bg-white border border-[#14261C]/15 hover:bg-neutral-50 disabled:opacity-40 text-[#16281B] text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Users className="w-3.5 h-3.5 text-[#596B42]" />
            Split Bill
          </button>
        </div>
        <span className="text-[10px] font-mono text-[#5A6A5C] hidden md:inline">
          F2 cari · F8 bayar · Tahan bill cepat
        </span>
      </div>

      {/* 1. NON-BLOCKING WEB-TO-POS QUEUE STRIP (keeps menu grid above the fold) */}
      {webQueuePending.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#14261C] text-[#F7F6F2] border border-[#14261C]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-[#EA580C] text-white inline-flex items-center justify-center shrink-0">
              <ArrowDownToLine className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-bold leading-tight truncate">
                {webQueuePending.length} Order Web / QR Menunggu Ditarik ke POS
              </div>
              <div className="text-xs text-[#F7F6F2]/70 truncate">
                {webQueuePending
                  .slice(0, 2)
                  .map((o) => `${o.orderNumber} (${o.tableOrAddress || o.customerName})`)
                  .join(' · ')}
                {webQueuePending.length > 2 ? ` · +${webQueuePending.length - 2} lainnya` : ''}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setWebQueueOpen(true)}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <ArrowDownToLine className="w-3.5 h-3.5" />
            <span>Tinjau &amp; Tarik ({webQueuePending.length})</span>
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2 px-4 py-2 rounded-xl bg-white border border-[#14261C]/10 text-xs text-[#14261C]/70">
          <span>Antrean order web / QR meja bersih — siap melayani kasir langsung.</span>
          <span className="font-mono text-xs text-[#14261C]/50 hidden sm:inline">F2 cari menu · F8 bayar</span>
        </div>
      )}

      {/* SLIDE-OVER DRAWER: Web-to-POS Queue */}
      {webQueueOpen && (
        <div className="fixed inset-0 z-[95] flex justify-end" role="dialog" aria-modal="true" aria-label="Antrean Order Web / QR">
          <button
            type="button"
            aria-label="Tutup antrean"
            onClick={() => setWebQueueOpen(false)}
            className="fixed inset-0 bg-[#14261C]/40 backdrop-blur-[2px] border-0 p-0 cursor-default"
          />
          <div className="relative w-full max-w-lg bg-[#F7F6F2] h-full border-l border-[#14261C]/15 shadow-2xl flex flex-col">
            <div className="px-5 py-4 bg-[#14261C] text-[#F7F6F2] flex items-center justify-between gap-3">
              <div>
                <h2 className="font-bold text-base m-0 leading-tight">
                  Order Web / QR Masuk ({webQueuePending.length})
                </h2>
                <p className="text-xs text-[#F7F6F2]/70 m-0 mt-0.5">
                  Tarik &amp; konfirmasi untuk memulai racikan dan memotong stok resep.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWebQueueOpen(false)}
                aria-label="Tutup drawer"
                className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {webQueuePending.length === 0 ? (
                <div className="py-12 text-center text-sm text-neutral-500">
                  Semua order web / QR meja sudah ditarik ke POS.
                </div>
              ) : (
                webQueuePending.map((ord) => {
                  const isChatOpen = openChatOrderId === ord.id;
                  const isBusy = busyOrderId === ord.id;
                  return (
                    <div key={ord.id} className="p-4 rounded-xl bg-white border border-[#14261C]/12 space-y-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono font-bold text-sm text-[#14261C]">
                            {ord.orderNumber}
                          </span>
                          <span className="font-mono font-bold text-sm tabular-nums text-[#14261C]">
                            {formatIDR(ord.total)}
                          </span>
                        </div>
                        <div className="text-xs text-[#14261C]/65 flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-[#C2410C]">{ord.orderChannel} · {ord.tableOrAddress}</span>
                          <span>·</span>
                          <span>{ord.paymentMethod} ({ord.paymentStatus === 'paid' ? 'Lunas' : ord.paymentStatus === 'pending_verification' ? 'Verifikasi Kasir' : 'Menunggu QRIS'})</span>
                          <span>·</span>
                          <span className="font-mono">{formatKojiDateTime(ord.createdAt)}</span>
                        </div>
                        <div className="text-sm font-semibold text-[#14261C] pt-1">
                          {ord.customerName}
                          {ord.customerPhone ? ` · ${ord.customerPhone}` : ''}
                        </div>
                        <div className="text-xs text-neutral-700">
                          {ord.items.map((it) => `${it.qty}× ${it.name}`).join(', ')}
                        </div>
                        {ord.notes && (
                          <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-lg">
                            Catatan: {ord.notes}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setOpenChatOrderId(isChatOpen ? null : ord.id)}
                          className="min-h-[40px] px-3 py-2 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-[#EA580C]" />
                          {isChatOpen ? 'Tutup Chat' : 'Chat'}
                        </button>
                        {ord.paymentStatus !== 'paid' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handlePullToPos(ord, true)}
                            className="min-h-[40px] px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Tarik + Lunas
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handlePullToPos(ord, false)}
                          className="flex-1 min-h-[40px] px-3.5 py-2 rounded-lg bg-[#14261C] hover:bg-[#233D2B] text-[#F7F6F2] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Coffee className="w-3.5 h-3.5 text-[#EA580C]" />
                          {ord.paymentStatus === 'paid' ? 'Tarik & Racik' : 'Tarik & Konfirmasi'}
                        </button>
                      </div>

                      {isChatOpen && (
                        <OrderChatPanel
                          orderId={ord.id}
                          orderNumber={ord.orderNumber}
                          orderStatus={ord.status}
                          currentUserUid={userUid}
                          senderName={staffName || 'Kasir Koji'}
                          senderRole="staff"
                          portalToken={portalToken}
                        />
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. INTERACTIVE POS REGISTER (FULL-WIDTH DENSE CATALOG + SLIDE-OVER TICKET DRAWER) */}
      <div className="space-y-4">
        <div className="bg-white border border-[#14261C]/10 rounded-2xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-base m-0 text-[#14261C]">Pilih Menu</h3>
              <p className="text-xs text-neutral-500 m-0">
                Order otomatis memotong stok menu &amp; bahan baku resep.
              </p>
            </div>
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari menu (F2)..."
                className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-lg border border-neutral-200 text-xs focus:outline-none focus:border-[#14261C]"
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
                <span className="font-mono text-[11px] text-neutral-500">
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
                        className={`text-[11px] font-mono px-1.5 py-0.5 rounded ${
                          isActiveWindow
                            ? 'bg-emerald-100 text-emerald-800 font-bold'
                            : 'bg-neutral-200 text-neutral-600'
                        }`}
                      >
                        {isActiveWindow ? 'WIB AKTIF' : `${bundle.startHour}:00-${bundle.endHour}:00`}
                      </span>
                    </div>
                    <div className="text-[11px] text-neutral-600 truncate mt-0.5">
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

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3 pb-2">
            {filteredProducts.map((p) => {
              const inCart = posCart.find((i) => i.productId === p.id);
              const soldOut = !p.available || p.stock <= 0;
              return (
                <div
                  key={p.id}
                  role="button"
                  tabIndex={soldOut ? -1 : 0}
                  aria-disabled={soldOut}
                  onClick={() => {
                    if (!soldOut) addToPosCart(p);
                  }}
                  onKeyDown={(e) => {
                    if (!soldOut && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      addToPosCart(p);
                    }
                  }}
                  className={`group relative aspect-square rounded-2xl overflow-hidden border select-none transition-all ${
                    soldOut
                      ? 'border-neutral-200 opacity-60 cursor-not-allowed'
                      : inCart
                      ? 'border-[#EA580C] ring-2 ring-[#EA580C]/30 cursor-pointer'
                      : 'border-[#14261C]/12 hover:border-[#14261C]/45 cursor-pointer'
                  }`}
                >
                  {/* Full-bleed square product image */}
                  <img
                    src={getProductImageUrl(p)}
                    alt={p.name}
                    className={`absolute inset-0 w-full h-full object-cover transition-transform duration-300 ${
                      soldOut ? 'grayscale' : 'group-hover:scale-105'
                    }`}
                  />

                  {/* Sold-out scrim */}
                  {soldOut && (
                    <div className="absolute inset-0 bg-[#0D1912]/55 flex items-center justify-center z-10 pointer-events-none">
                      <span className="px-2.5 py-1 rounded bg-white text-[#14261C] text-[11px] font-extrabold uppercase tracking-wider">
                        Habis
                      </span>
                    </div>
                  )}

                  {/* Top-left Qty badge OR Stock pill */}
                  <div className="absolute top-2 left-2 z-20 flex items-center gap-1 pointer-events-none">
                    {inCart ? (
                      <span className="px-2 py-0.5 rounded-full bg-[#EA580C] text-white font-mono text-[11px] font-bold shadow-sm tabular-nums">
                        ×{inCart.qty}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-[#0D1912]/75 backdrop-blur-[2px] text-[#F7F6F2] font-mono text-[11px] tabular-nums">
                        Stok {p.stock}
                      </span>
                    )}
                  </div>

                  {/* Top-right Separate Detail / Info button (never triggers add-to-cart) */}
                  <button
                    type="button"
                    aria-label={`Detail produk ${p.name}`}
                    title="Product Knowledge & HPP"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDetailProduct(p);
                    }}
                    className="absolute top-2 right-2 z-20 px-2 py-1 rounded-full bg-white/90 hover:bg-white text-[#14261C] text-[11px] font-bold inline-flex items-center gap-1 shadow-sm cursor-pointer border-0 transition-colors"
                  >
                    <Info className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Detail</span>
                  </button>

                  {/* Bottom gradient scrim with core info only */}
                  <div className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-[#0D1912]/95 via-[#0D1912]/65 to-transparent pt-10 pb-2.5 px-2.5 pointer-events-none">
                    <div className="font-bold text-xs text-white leading-tight line-clamp-2">
                      {p.name}
                    </div>
                    <div className="flex items-center justify-between gap-1 mt-1">
                      <span className="font-mono font-bold text-xs text-[#FDBA74] tabular-nums">
                        {formatIDR(p.price)}
                      </span>
                      {inCart && (
                        <span className="font-mono text-[11px] text-white/75 tabular-nums">
                          Stok {p.stock}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* SLIDE-OVER DRAWER: POS TICKET & PAYMENT */}
      {ticketDrawerOpen && (
        <div
          className="fixed inset-0 z-[105] flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Tiket Transaksi POS"
        >
          <button
            type="button"
            aria-label="Tutup tiket"
            onClick={() => setTicketDrawerOpen(false)}
            className="fixed inset-0 bg-[#0D1912]/55 backdrop-blur-[2px] border-0 p-0 cursor-default"
          />
          <form
            ref={posFormRef}
            id="pos-ticket-panel"
            onSubmit={handleSubmitPos}
            className="relative z-10 w-full max-w-lg h-full bg-white shadow-2xl border-l border-[#14261C]/15 flex flex-col overflow-hidden"
          >
            {/* Drawer Header */}
            <div className="px-4 sm:px-5 py-3.5 bg-[#14261C] text-[#F7F6F2] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <ShoppingBag className="w-4 h-4 text-[#FDBA74] shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-bold text-sm m-0 truncate">Tiket Transaksi POS</h3>
                  <p className="text-[11px] text-[#F7F6F2]/70 m-0 font-mono tabular-nums">
                    {posCart.reduce((s, i) => s + i.qty, 0)} item · {formatIDR(finalTotal)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setTicketDrawerOpen(false)}
                  className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[#F7F6F2] text-[11px] font-bold cursor-pointer border-0"
                >
                  + Tambah Menu
                </button>
                <button
                  type="button"
                  onClick={() => setTicketDrawerOpen(false)}
                  aria-label="Tutup drawer tiket"
                  className="p-1.5 rounded-lg hover:bg-white/15 text-[#F7F6F2] cursor-pointer border-0 bg-transparent"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Drawer Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                  Ringkasan Item
                </span>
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
                      onClick={() => setModifierTarget(it)}
                      className="p-1 text-[#596B42] hover:bg-[#EEF2EC] rounded cursor-pointer"
                      title="Modifier / Catatan Item"
                      aria-label="Modifier item"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                    </button>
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
                <div className="text-[11px] text-neutral-500">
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
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-emerald-700 text-white">
                    {verifiedMember.tier} · {getMemberBalances(verifiedMember).spendablePoints} pt
                  </span>
                </div>

                {/* Member Reward Voucher Picker */}
                <div>
                  <label className="block text-[11px] font-semibold text-emerald-900 mb-1">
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

          {/* Payment Method: QRIS, Tunai, or Split Payment (Multi-Tender) */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <label className="block text-[11px] font-semibold text-neutral-600">
                Metode Pembayaran Kasir
              </label>
              {!isPartnerChannel && (
                <button
                  type="button"
                  onClick={() => {
                    const next = !splitPayEnabled;
                    setSplitPayEnabled(next);
                    if (next && splitFirstAmount === 0) {
                      setSplitFirstAmount(Math.round(finalTotal / 2));
                    }
                  }}
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer ${
                    splitPayEnabled
                      ? 'bg-[#EA580C] text-white border-[#EA580C]'
                      : 'bg-white text-[#14261C] border-neutral-300'
                  }`}
                >
                  {splitPayEnabled ? 'Split Pay ON' : '+ Split Payment'}
                </button>
              )}
            </div>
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

            {/* Split Payment (Multi-Tender) Panel */}
            {!isPartnerChannel && splitPayEnabled && (
              <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-3 space-y-2">
                <div className="text-[11px] font-extrabold text-amber-900">
                  Split Payment (2 Metode Pembayaran)
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-semibold text-amber-900/70 mb-0.5">
                      Nominal {paymentMethod}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={finalTotal}
                      value={splitFirstAmount || ''}
                      onChange={(e) => setSplitFirstAmount(Math.min(finalTotal, Number(e.target.value) || 0))}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-amber-300 text-xs font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-amber-900/70 mb-0.5">
                      Metode ke-2
                    </label>
                    <select
                      value={splitSecondMethod}
                      onChange={(e) => setSplitSecondMethod(e.target.value as PaymentMethod)}
                      className="w-full px-2 py-1.5 rounded-lg bg-white border border-amber-300 text-xs font-bold"
                    >
                      {POS_PAYMENT_METHODS.map((pm) => (
                        <option key={pm} value={pm}>
                          {pm}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] pt-1 border-t border-amber-200">
                  <span className="font-semibold text-amber-900">Sisa ({splitSecondMethod})</span>
                  <span className="font-mono font-black text-amber-950">
                    {formatIDR(Math.max(0, finalTotal - Math.max(0, splitFirstAmount)))}
                  </span>
                </div>
              </div>
            )}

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

            </div>
            <div className="px-4 sm:px-5 py-3 bg-[#F7F6F2] border-t border-[#14261C]/12 shrink-0 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTicketDrawerOpen(false)}
                className="px-3.5 py-3 rounded-xl border border-[#14261C]/20 bg-white hover:bg-neutral-50 text-[#14261C] text-xs font-bold cursor-pointer shrink-0"
              >
                + Menu
              </button>
              <button
                type="submit"
                disabled={posCart.length === 0 || submitting || isCashShort || hasGuardrailBlock}
                className="flex-1 py-3 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold text-sm cursor-pointer disabled:opacity-45"
              >
                {submitting
                  ? 'Memproses Transaksi...'
                  : `Bayar & Proses Bar (${isPartnerChannel ? 'Partner App' : paymentMethod}) · F8`}
              </button>
            </div>
          </form>
        </div>
      )}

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
                      onClick={() => handlePrintKitchen(ord, 'all')}
                      className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-[#EA580C]/40 bg-orange-50 text-[#C2410C] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Printer className="w-3 h-3" /> Tiket
                    </button>
                    <button
                      type="button"
                      onClick={() => setReceiptOrder(ord)}
                      className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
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
                    {canRefund && ord.paymentStatus !== 'refunded' && (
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
                      portalToken={portalToken}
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
                    <span className="px-2 py-0.5 rounded bg-neutral-100 font-mono text-[11px]">
                      {ord.orderChannel}
                    </span>
                    {ord.memberId ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-mono">
                        Member Terhubung ({ord.earnedPoints || 0} pt)
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-mono">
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
                    onClick={() => handlePrintKitchen(ord, 'all')}
                    className="min-h-[36px] px-2.5 py-1 rounded-lg border border-[#EA580C]/40 bg-orange-50 text-[#C2410C] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="w-3 h-3" /> Tiket
                  </button>
                  <button
                    type="button"
                    onClick={() => setReceiptOrder(ord)}
                    className="min-h-[36px] px-2.5 py-1 rounded-lg border border-neutral-300 bg-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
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
                  {canRefund && ord.paymentStatus !== 'refunded' && (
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
            <div className="no-print px-4 py-3 bg-[#F7F6F2] border-b border-neutral-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-xs text-[#14261C]">Preview Struk Thermal</span>
                <div className="flex items-center gap-1.5">
                  <div className="inline-flex rounded-lg border border-neutral-300 bg-white p-0.5 text-[11px] font-mono">
                    {(['58mm', '80mm'] as ThermalPaperWidth[]).map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => handleSelectPaperWidth(w)}
                        className={`px-2 py-1 rounded-md cursor-pointer font-semibold ${
                          paperWidth === w ? 'bg-[#14261C] text-[#F7F6F2]' : 'text-neutral-600'
                        }`}
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setReceiptOrder(null)}
                    aria-label="Tutup preview struk"
                    className="p-1.5 rounded-lg hover:bg-neutral-200 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopyWhatsAppReceipt(receiptOrder)}
                  className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-100 text-[#14261C] text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" /> {waCopied ? 'Tersalin' : 'Salin WA'}
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintKitchen(receiptOrder, 'all')}
                  className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Tiket
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintReceipt(receiptOrder)}
                  className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#14261C] hover:bg-[#233D2B] text-[#F7F6F2] text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Struk
                </button>
              </div>
            </div>

            <div id="koji-print-root" className="p-6 font-mono text-xs text-[#14261C] space-y-3">
              <div className="text-center space-y-1 border-b border-dashed border-neutral-400 pb-3">
                <div className="flex justify-center">
                  <KojiLogoMark className="w-8 h-8" colors={['#14261C', '#EA580C', '#14261C', '#FFB27A']} />
                </div>
                <div className="font-bold text-sm tracking-wider uppercase">{storeConfig.storeName}</div>
                <div className="text-[11px] opacity-75">{storeConfig.address}</div>
                <div className="text-[11px] opacity-75">{storeConfig.phone}</div>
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

              <div className="text-center text-[11px] opacity-75 pt-3 border-t border-dashed border-neutral-400">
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

      {/* PRODUCT KNOWLEDGE MODAL (Cashier Detail / HPP / Tasting Notes / Pairing) */}
      {detailProduct && (() => {
        const estHpp = computeProductCost(detailProduct.id, recipes, warehouseItems);
        const marginPct =
          detailProduct.price > 0 && estHpp > 0
            ? Math.round(((detailProduct.price - estHpp) / detailProduct.price) * 100)
            : 0;
        const soldOut = !detailProduct.available || detailProduct.stock <= 0;
        const pairingItems = (detailProduct.smartPairingIds || [])
          .map((pid) => products.find((p) => p.id === pid))
          .filter((p): p is KojiProduct => Boolean(p));

        return (
          <div
            className="fixed inset-0 z-[125] flex items-center justify-center p-4 bg-[#0D1912]/65 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-label={`Product knowledge ${detailProduct.name}`}
            onClick={() => setDetailProduct(null)}
          >
            <div
              className="w-full max-w-lg rounded-2xl bg-white border border-[#14261C]/15 overflow-hidden shadow-2xl max-h-[90vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="relative h-56 sm:h-64 bg-[#0D1912] shrink-0">
                <img
                  src={getProductImageUrl(detailProduct)}
                  alt={detailProduct.name}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0D1912]/85 via-transparent to-transparent" />
                <button
                  type="button"
                  onClick={() => setDetailProduct(null)}
                  aria-label="Tutup detail produk"
                  className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 hover:bg-white text-[#14261C] flex items-center justify-center cursor-pointer border-0"
                >
                  <X className="w-4 h-4" />
                </button>
                <div className="absolute bottom-3 left-4 right-4 text-white">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[#FDBA74]">
                    {detailProduct.category} {detailProduct.badge ? `· ${detailProduct.badge}` : ''}
                  </div>
                  <h3 className="font-bold text-lg m-0 leading-tight">{detailProduct.name}</h3>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs text-[#14261C]">
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl bg-[#F7F6F2] border border-[#14261C]/10 p-2.5">
                    <div className="text-[11px] text-[#14261C]/60">Harga Jual</div>
                    <div className="font-mono font-bold text-sm tabular-nums mt-0.5">
                      {formatIDR(detailProduct.price)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F7F6F2] border border-[#14261C]/10 p-2.5">
                    <div className="text-[11px] text-[#14261C]/60">HPP Resep</div>
                    <div className="font-mono font-bold text-sm tabular-nums mt-0.5">
                      {estHpp > 0 ? formatIDR(estHpp) : '—'}
                    </div>
                    {marginPct > 0 && (
                      <div className="text-[11px] text-emerald-700 font-mono font-semibold">
                        Margin {marginPct}%
                      </div>
                    )}
                  </div>
                  <div className="rounded-xl bg-[#F7F6F2] border border-[#14261C]/10 p-2.5">
                    <div className="text-[11px] text-[#14261C]/60">Stok</div>
                    <div className="font-mono font-bold text-sm tabular-nums mt-0.5">
                      {soldOut ? 'Habis' : `${detailProduct.stock} porsi`}
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#14261C]/55">
                    Tasting Notes &amp; Deskripsi
                  </div>
                  <p className="m-0 text-xs leading-relaxed text-[#14261C]/85">
                    {detailProduct.description || 'Menu signature KOJI SPACE Malang diracik segar per pesanan.'}
                  </p>
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#14261C]/55">
                    Komposisi, Alergen &amp; Brewing Guide
                  </div>
                  <p className="m-0 text-xs leading-relaxed text-[#14261C]/80 bg-[#F7F6F2] border border-[#14261C]/10 rounded-xl p-3">
                    {detailProduct.ingredients || 'Tanyakan catatan alergen susu/kacang/gluten kepada barista sebelum meracik.'}
                  </p>
                </div>

                {pairingItems.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#14261C]/55">
                      Rekomendasi Pairing
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {pairingItems.map((pair) => (
                        <button
                          key={pair.id}
                          type="button"
                          onClick={() => {
                            addToPosCart(pair);
                            onToast(`${pair.name} ditambahkan sebagai pairing.`);
                          }}
                          className="px-2.5 py-1 rounded-full bg-[#F7F6F2] border border-[#14261C]/15 hover:bg-[#14261C] hover:text-white text-[11px] font-semibold cursor-pointer transition-colors"
                        >
                          + {pair.name} ({formatIDR(pair.price)})
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="px-4 sm:px-5 py-3 bg-[#F7F6F2] border-t border-[#14261C]/12 flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setDetailProduct(null)}
                  className="px-4 py-2.5 rounded-xl border border-[#14261C]/20 bg-white text-[#14261C] text-xs font-bold cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  disabled={soldOut}
                  onClick={() => {
                    addToPosCart(detailProduct);
                    setDetailProduct(null);
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-bold cursor-pointer disabled:opacity-45"
                >
                  {soldOut ? 'Stok Habis' : `Tambah ke Tiket · ${formatIDR(detailProduct.price)}`}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Persistent floating Ticket Drawer Trigger (thumb-friendly full-width bar on mobile) */}
      <div className="fixed bottom-3 inset-x-3 sm:left-auto sm:right-6 sm:bottom-4 z-40 pointer-events-none">
        <button
          type="button"
          onClick={() => setTicketDrawerOpen(true)}
          className={`pointer-events-auto w-full sm:w-auto min-h-[52px] px-5 rounded-full shadow-2xl flex items-center justify-between sm:justify-center gap-3 text-sm font-bold cursor-pointer border transition-all ${
            posCart.length > 0
              ? 'bg-[#14261C] hover:bg-[#1E3A2B] text-[#F7F6F2] border-[#14261C]'
              : 'bg-white hover:bg-[#F7F6F2] text-[#14261C] border-[#14261C]/20'
          }`}
        >
          <span className="inline-flex items-center gap-2 tabular-nums">
            <ShoppingBag className={`w-4 h-4 ${posCart.length > 0 ? 'text-[#FDBA74]' : 'text-[#14261C]'}`} />
            {posCart.reduce((s, it) => s + it.qty, 0)} Item · Lihat Tiket
          </span>
          <span className={`font-mono tabular-nums ${posCart.length > 0 ? 'text-[#FDBA74]' : 'text-[#14261C]/70'}`}>
            {formatIDR(finalTotal)}
          </span>
        </button>
      </div>

      {/* POS PRO MODALS */}
      {heldModalOpen && (
        <PosHeldOrdersModal
          heldOrders={heldOrders}
          onRecall={handleRecallHeldOrder}
          onDelete={handleDeleteHeldOrder}
          onClose={() => setHeldModalOpen(false)}
        />
      )}
      {modifierTarget && (
        <PosModifierModal
          item={modifierTarget}
          onSave={(nextName, nextPrice) => {
            setPosCart((prev) =>
              prev.map((it) =>
                it.productId === modifierTarget.productId
                  ? { ...it, name: nextName, price: nextPrice }
                  : it
              )
            );
            setModifierTarget(null);
            onToast('Modifier item diterapkan.');
          }}
          onClose={() => setModifierTarget(null)}
        />
      )}
      {splitBillOpen && (
        <PosSplitBillModal
          total={finalTotal}
          onClose={() => setSplitBillOpen(false)}
        />
      )}
      {shiftModalOpen && (
        <PosShiftDrawerModal
          shift={cashShift}
          staffName={staffName}
          cashSalesToday={cashSalesToday}
          onUpdateShift={handleUpdateShift}
          onClose={() => setShiftModalOpen(false)}
        />
      )}
    </div>
  );
}
