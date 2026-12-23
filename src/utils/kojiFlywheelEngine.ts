import { doc, runTransaction, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import {
  computeMemberTier,
  computeTierPerkDiscount,
  getFirestoreTimestampMs,
  type KojiMember,
  type KojiOrder,
  type KojiProduct,
  type KojiRedemption,
  type OrderItem,
  type ProductRecipe,
  type WarehouseItem,
} from '../data/kojiOpsData';
import {
  DEFAULT_DAYPART_BUNDLES,
  DEFAULT_GROWTH_CONFIG,
  DEFAULT_HABIT_CAMPAIGNS,
  type CrmAutomationRule,
  type CrmLogEntry,
  type CrmSegmentId,
  type DaypartBundle,
  type FullCircleClaim,
  type GrowthGuardrailConfig,
  type HabitPassCampaign,
  type HabitPassId,
  type HabitVisitRecord,
  type MemberExceptionRequest,
  type ReferralRecord,
} from '../data/kojiGrowthData';
import { computeOrderCogs } from './warehouseInventory';

export function getMemberBalances(member: Partial<KojiMember> | null | undefined) {
  const total = Math.max(0, Number(member?.points ?? 0));
  const spendablePoints = Math.max(0, Number(member?.spendablePoints ?? total));
  const reservedPoints = Math.max(0, Number(member?.reservedPoints ?? 0));
  const pendingPoints = Math.max(0, Number(member?.pendingPoints ?? 0));
  const lifetimeTierPoints = Math.max(total, Number(member?.lifetimeTierPoints ?? total));
  return {
    spendablePoints,
    reservedPoints,
    pendingPoints,
    lifetimeTierPoints,
  };
}

export function calculatePointsFromNetSpend(
  netSpendIdr: number,
  config: GrowthGuardrailConfig = DEFAULT_GROWTH_CONFIG
): number {
  if (!Number.isFinite(netSpendIdr) || netSpendIdr <= 0) return 0;
  return Math.max(
    config.minPointsPositiveTx || 0,
    Math.floor(netSpendIdr / Math.max(1000, config.pointsPerSpendIdr || 5000))
  );
}

export function checkFullCircleCompletion(
  member: KojiMember | null | undefined,
  campaigns: HabitPassCampaign[] = DEFAULT_HABIT_CAMPAIGNS
) {
  const passIds: HabitPassId[] =
    campaigns.length > 0
      ? campaigns.map((c) => c.id)
      : ['kopag-pass', 'daylight-pass', 'afterdark-pass'];
  if (!member?.habitProgress) {
    return {
      eligible: false,
      completedPasses: 0,
      completedPassCount: 0,
      totalPasses: passIds.length,
      canClaimCycleNumber: null as number | null,
    };
  }
  const claimedCycles = member.fullCircleCompletedCount || 0;
  const minCycles = Math.min(
    ...passIds.map((id) => member.habitProgress?.[id]?.completedCycles || 0)
  );
  const completedPasses = passIds.filter(
    (id) => (member.habitProgress?.[id]?.completedCycles || 0) > claimedCycles
  ).length;
  const eligible = minCycles > claimedCycles;
  return {
    eligible,
    completedPasses,
    completedPassCount: completedPasses,
    totalPasses: passIds.length,
    canClaimCycleNumber: eligible ? claimedCycles + 1 : null,
  };
}

export function generateMemberQrPayload(member: KojiMember): string {
  const nonce = member.qrNonce || 'koji';
  return `KOJI-MBR:${member.memberCode}:${member.id}:${nonce}`;
}

export function verifyMemberQrPayload(
  rawInput: string,
  members: KojiMember[]
): { valid: boolean; member: KojiMember | null; reason?: string } {
  const q = String(rawInput || '').trim();
  if (!q) {
    return { valid: false, member: null, reason: 'Kode Member / QR masih kosong.' };
  }

  let lookupCode = q;
  if (q.toUpperCase().startsWith('KOJI-MBR:')) {
    const parts = q.split(':');
    lookupCode = parts[1] || parts[2] || q;
  }

  const normalized = lookupCode.trim().toLowerCase();
  const found = members.find(
    (m) =>
      m.memberCode.toLowerCase() === normalized ||
      m.id.toLowerCase() === normalized ||
      m.phone.replace(/\D/g, '') === normalized.replace(/\D/g, '')
  );

  if (!found) {
    return { valid: false, member: null, reason: `Member "${q}" tidak ditemukan di Koji People.` };
  }
  return { valid: true, member: found };
}

export function getActiveDaypartBundles(
  bundles: DaypartBundle[] = DEFAULT_DAYPART_BUNDLES,
  channel?: string
): Array<{ bundle: DaypartBundle; isActiveWindow: boolean }> {
  let hour = new Date().getHours();
  try {
    const str = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      hour12: false,
    }).format(new Date());
    const h = parseInt(str, 10);
    if (Number.isFinite(h)) hour = h % 24;
  } catch {
    // fallback local hour
  }

  return bundles
    .filter((b) => b.active && (!channel || !b.channels.length || b.channels.includes(channel as never)))
    .map((bundle) => {
      const isActiveWindow =
        bundle.startHour <= bundle.endHour
          ? hour >= bundle.startHour && hour < bundle.endHour
          : hour >= bundle.startHour || hour < bundle.endHour;
      return { bundle, isActiveWindow };
    });
}

export function evaluateCartGuardrails(params: {
  items: OrderItem[];
  bundleDiscount?: number;
  promo?: {
    kind: 'tier-perk' | 'redemption' | 'none';
    label: string;
    discountAmount: number;
    minOrder: number;
    redemptionId?: string;
  } | null;
  member?: KojiMember | null;
  redemptions?: KojiRedemption[];
  recipes?: ProductRecipe[];
  warehouseItems?: WarehouseItem[];
  config?: GrowthGuardrailConfig;
}): {
  allowed: boolean;
  totalDiscount: number;
  loyaltyDiscount: number;
  estimatedPoints: number;
  violations: string[];
  warnings: string[];
} {
  const {
    items,
    bundleDiscount = 0,
    promo = null,
    member = null,
    recipes = [],
    warehouseItems = [],
    config = DEFAULT_GROWTH_CONFIG,
  } = params;

  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
  const violations: string[] = [];
  const warnings: string[] = [];

  let loyaltyDiscount = 0;
  if (promo && promo.discountAmount > 0 && subtotal >= (promo.minOrder || 0)) {
    loyaltyDiscount = promo.discountAmount;
  } else if (!promo && member && !bundleDiscount) {
    loyaltyDiscount = computeTierPerkDiscount(member.tier, subtotal);
  }

  if (!config.allowDiscountStacking && bundleDiscount > 0 && loyaltyDiscount > 0) {
    violations.push('Stacking diskon bundle dan voucher/tier tidak diizinkan oleh guardrail.');
  }

  const totalDiscount = Math.min(subtotal, Math.max(0, bundleDiscount) + loyaltyDiscount);
  const netTotal = Math.max(0, subtotal - totalDiscount);

  if (subtotal > 0) {
    const discPct = (totalDiscount / subtotal) * 100;
    if (discPct > config.maxDiscountPctOfGross) {
      violations.push(
        `Diskon (${discPct.toFixed(1)}%) melampaui batas maksimal ${config.maxDiscountPctOfGross}%.`
      );
    }
  }

  const cogs = computeOrderCogs(items, recipes, warehouseItems);
  if (netTotal > 0 && cogs > 0) {
    const marginPct = ((netTotal - cogs) / netTotal) * 100;
    if (marginPct < config.minMarginPct) {
      warnings.push(
        `Estimasi margin (${marginPct.toFixed(1)}%) berada di bawah target ${config.minMarginPct}%.`
      );
    }
  }

  const excluded = new Set(config.excludedProductIds || []);
  const eligibleGross = items
    .filter((i) => !excluded.has(i.productId))
    .reduce((s, i) => s + i.price * i.qty, 0);
  const eligibleNet = Math.max(0, eligibleGross - totalDiscount);
  const estimatedPoints = member ? calculatePointsFromNetSpend(eligibleNet, config) : 0;

  return {
    allowed: violations.length === 0,
    totalDiscount,
    loyaltyDiscount,
    estimatedPoints,
    violations,
    warnings,
  };
}

export async function submitMemberExceptionRequest(params: {
  order: KojiOrder;
  member: KojiMember;
  staffUid: string;
  staffEmail: string;
  reason: string;
}): Promise<void> {
  const id = `exc-${params.order.id}-${Date.now().toString(36)}`.slice(0, 64);
  await setDoc(doc(db, 'memberExceptions', id), {
    id,
    orderId: params.order.id,
    orderNumber: params.order.orderNumber,
    memberId: params.member.id,
    memberCode: params.member.memberCode,
    memberName: params.member.name,
    orderTotal: params.order.total,
    orderChannel: params.order.orderChannel,
    requestedByUid: params.staffUid,
    requestedByEmail: params.staffEmail.slice(0, 120),
    reason: params.reason.trim().slice(0, 240),
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function resolveMemberExceptionAtomic(params: {
  exceptionReq: MemberExceptionRequest;
  approve: boolean;
  reviewerEmail: string;
  reviewNote: string;
  order?: KojiOrder;
  member?: KojiMember;
  campaigns?: HabitPassCampaign[];
  config?: GrowthGuardrailConfig;
}): Promise<void> {
  const { exceptionReq, approve, reviewerEmail, reviewNote, order, member, config = DEFAULT_GROWTH_CONFIG } = params;
  const batch = writeBatch(db);

  batch.update(doc(db, 'memberExceptions', exceptionReq.id), {
    status: approve ? 'approved' : 'rejected',
    reviewedByEmail: reviewerEmail.slice(0, 120),
    reviewNote: reviewNote.slice(0, 220),
    updatedAt: serverTimestamp(),
  });

  if (approve && order && member) {
    const pts = calculatePointsFromNetSpend(order.total, config);
    const nextPts = (member.points || 0) + pts;
    const nextLifetime = (member.lifetimeTierPoints ?? member.points ?? 0) + pts;
    batch.update(doc(db, 'kojiPeople', member.id), {
      points: nextPts,
      spendablePoints: nextPts,
      lifetimeTierPoints: nextLifetime,
      tier: computeMemberTier(nextLifetime),
      updatedAt: serverTimestamp(),
    });
    const ldgId = `ldg-exc-${exceptionReq.id}`.slice(0, 64);
    batch.set(doc(db, 'pointLedger', ldgId), {
      id: ldgId,
      idempotencyKey: `exc-${exceptionReq.id}`,
      memberId: member.id,
      userId: member.userId || member.id,
      orderId: order.id,
      orderNumber: order.orderNumber,
      type: 'exception_credit',
      pointsDelta: pts,
      lifetimeTierDelta: pts,
      reservedDelta: 0,
      pendingDelta: 0,
      note: `Exception disetujui: ${reviewNote}`.slice(0, 240),
      actorEmail: reviewerEmail.slice(0, 120),
      createdAt: serverTimestamp(),
    });
  }

  const audId = `aud-exc-${Date.now().toString(36)}`;
  batch.set(doc(db, 'auditLogs', audId), {
    id: audId,
    action: approve ? 'exception_approved' : 'exception_rejected',
    severity: 'info',
    actorEmail: reviewerEmail.slice(0, 120),
    targetId: exceptionReq.id,
    summary: `${approve ? 'Disetujui' : 'Ditolak'} exception ${exceptionReq.orderNumber} (${exceptionReq.memberCode})`,
    createdAt: serverTimestamp(),
  });

  await batch.commit();
}

export async function reversePaidOrderAtomic(params: {
  order: KojiOrder;
  products: KojiProduct[];
  warehouseItems: WarehouseItem[];
  recipes: ProductRecipe[];
  member: KojiMember | null;
  redemptions: KojiRedemption[];
  habitVisits: HabitVisitRecord[];
  referrals: ReferralRecord[];
  staffEmail: string;
  reason: string;
  restoreStock: boolean;
}): Promise<{ reversedPoints: number; reversedVisitsCount: number }> {
  const { order, products, member, redemptions, habitVisits, staffEmail, reason, restoreStock, recipes, warehouseItems } = params;
  let reversedPoints = 0;
  let reversedVisitsCount = 0;

  await runTransaction(db, async (tx) => {
    const orderRef = doc(db, 'orders', order.id);
    const orderSnap = await tx.get(orderRef);
    const liveOrder = orderSnap.exists() ? (orderSnap.data() as KojiOrder) : order;
    if (liveOrder.paymentStatus === 'refunded') {
      return;
    }

    const whDeltas = new Map<string, number>();
    if (restoreStock && liveOrder.inventoryDeducted) {
      for (const item of liveOrder.items) {
        const rec = recipes.find((r) => r.id === item.productId);
        if (!rec) continue;
        for (const ing of rec.ingredients) {
          whDeltas.set(ing.warehouseItemId, (whDeltas.get(ing.warehouseItemId) || 0) + ing.qty * item.qty);
        }
      }
    }

    const liveWhMap = new Map<string, WarehouseItem>();
    const liveProdMap = new Map<string, KojiProduct>();
    if (restoreStock && liveOrder.inventoryDeducted) {
      for (const whId of whDeltas.keys()) {
        const whSnap = await tx.get(doc(db, 'warehouseItems', whId));
        if (whSnap.exists()) {
          liveWhMap.set(whId, whSnap.data() as WarehouseItem);
        } else {
          const fallback = warehouseItems.find((w) => w.id === whId);
          if (fallback) liveWhMap.set(whId, fallback);
        }
      }
      const uniqueProdIds = Array.from(new Set(liveOrder.items.map((i) => i.productId)));
      for (const pid of uniqueProdIds) {
        const prodSnap = await tx.get(doc(db, 'products', pid));
        if (prodSnap.exists()) {
          liveProdMap.set(pid, prodSnap.data() as KojiProduct);
        } else {
          const fallback = products.find((p) => p.id === pid);
          if (fallback) liveProdMap.set(pid, fallback);
        }
      }
    }

    const targetMemberId = member?.id || liveOrder.memberId || '';
    let liveMember: KojiMember | null = null;
    if (targetMemberId && liveOrder.loyaltySettled && (liveOrder.earnedPoints || 0) > 0) {
      const memSnap = await tx.get(doc(db, 'kojiPeople', targetMemberId));
      if (memSnap.exists()) {
        liveMember = { ...(memSnap.data() as KojiMember), id: targetMemberId };
      } else if (member) {
        liveMember = member;
      }
    }

    // All reads complete — execute writes
    tx.update(orderRef, {
      status: 'cancelled',
      paymentStatus: 'refunded',
      refundReason: reason.trim().slice(0, 240),
      refundedBy: staffEmail.slice(0, 120),
      refundedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (restoreStock && liveOrder.inventoryDeducted) {
      for (const [whId, delta] of whDeltas.entries()) {
        const wh = liveWhMap.get(whId);
        if (!wh) continue;
        const prevStock = Number(wh.currentStock || 0);
        const nextStock = prevStock + delta;
        tx.update(doc(db, 'warehouseItems', whId), {
          currentStock: nextStock,
          updatedAt: serverTimestamp(),
        });
        const logId = `inv-rev-${Date.now().toString(36)}-${whId.slice(0, 6)}-${Math.random().toString(36).slice(2, 5)}`;
        tx.set(doc(db, 'inventoryLogs', logId), {
          id: logId,
          warehouseItemId: whId,
          itemName: (wh.name || whId).slice(0, 80),
          type: 'order_restore',
          qtyDelta: delta,
          previousStock: prevStock,
          newStock: nextStock,
          unit: wh.unit,
          note: `Void order ${liveOrder.orderNumber}: ${reason}`.slice(0, 200),
          orderId: liveOrder.id,
          staffEmail: staffEmail.slice(0, 120),
          createdAt: serverTimestamp(),
        });
      }

      for (const item of liveOrder.items) {
        const prod = liveProdMap.get(item.productId);
        if (prod) {
          tx.update(doc(db, 'products', item.productId), {
            stock: Math.max(0, Number(prod.stock || 0)) + item.qty,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    if (liveMember && liveOrder.loyaltySettled && (liveOrder.earnedPoints || 0) > 0) {
      reversedPoints = liveOrder.earnedPoints || 0;
      const nextPts = Math.max(0, (liveMember.points || 0) - reversedPoints);
      const nextLife = Math.max(
        0,
        (liveMember.lifetimeTierPoints ?? liveMember.points ?? 0) - reversedPoints
      );
      tx.update(doc(db, 'kojiPeople', liveMember.id), {
        points: nextPts,
        spendablePoints: nextPts,
        lifetimeTierPoints: nextLife,
        tier: computeMemberTier(nextLife),
        totalOrders: Math.max(0, (liveMember.totalOrders || 0) - 1),
        totalSpent: Math.max(0, (liveMember.totalSpent || 0) - (liveOrder.total || 0)),
        updatedAt: serverTimestamp(),
      });
      const ldgId = `ldg-rev-${liveOrder.id}`.slice(0, 64);
      tx.set(doc(db, 'pointLedger', ldgId), {
        id: ldgId,
        idempotencyKey: `rev-${liveOrder.id}`,
        memberId: liveMember.id,
        userId: liveMember.userId || liveMember.id,
        orderId: liveOrder.id,
        orderNumber: liveOrder.orderNumber,
        type: 'reversal',
        pointsDelta: -reversedPoints,
        lifetimeTierDelta: -reversedPoints,
        reservedDelta: 0,
        pendingDelta: 0,
        note: `Reversal void ${liveOrder.orderNumber}: ${reason}`.slice(0, 240),
        actorEmail: staffEmail.slice(0, 120),
        createdAt: serverTimestamp(),
      });
    }

    const orderVisits = habitVisits.filter(
      (v) => v.orderId === liveOrder.id && v.status === 'qualified'
    );
    reversedVisitsCount = orderVisits.length;
    for (const v of orderVisits) {
      tx.update(doc(db, 'habitVisits', v.id), {
        status: 'reversed',
        reversedAt: serverTimestamp(),
      });
    }

    if (liveOrder.appliedVoucherId) {
      const voucher = redemptions.find((r) => r.id === liveOrder.appliedVoucherId);
      if (voucher) {
        tx.update(doc(db, 'kojiRedemptions', voucher.id), {
          status: 'available',
          orderId: '',
          orderNumber: '',
          updatedAt: serverTimestamp(),
        });
      }
    }

    const audId = `aud-void-${Date.now().toString(36)}`;
    tx.set(doc(db, 'auditLogs', audId), {
      id: audId,
      action: 'order_refund_void',
      severity: 'warning',
      actorEmail: staffEmail.slice(0, 120),
      targetId: liveOrder.id,
      summary: `Void order ${liveOrder.orderNumber} (${reason.slice(0, 120)})`,
      createdAt: serverTimestamp(),
    });
  });

  return { reversedPoints, reversedVisitsCount };
}

export function computeGrowthDashboardMetrics(params: {
  orders: KojiOrder[];
  members: KojiMember[];
  redemptions: KojiRedemption[];
  habitVisits: HabitVisitRecord[];
  campaigns: HabitPassCampaign[];
  fullCircleClaims: FullCircleClaim[];
  referrals: ReferralRecord[];
  products: KojiProduct[];
  recipes: ProductRecipe[];
  warehouseItems: WarehouseItem[];
  config: GrowthGuardrailConfig;
}) {
  const {
    orders,
    members,
    redemptions,
    habitVisits,
    campaigns,
    fullCircleClaims,
    referrals,
    products,
    recipes,
    warehouseItems,
    config,
  } = params;

  const paidOrders = orders.filter(
    (o) => o.paymentStatus === 'paid' && o.status !== 'cancelled'
  );
  const grossSales = paidOrders.reduce((s, o) => s + (o.subtotal || 0), 0);
  const totalDiscounts = paidOrders.reduce((s, o) => s + (o.discount || 0), 0);
  const netSales = paidOrders.reduce((s, o) => s + (o.total || 0), 0);
  const cogs = paidOrders.reduce(
    (s, o) => s + (o.cogsAmount ?? computeOrderCogs(o.items, recipes, warehouseItems)),
    0
  );
  const grossProfit = netSales - cogs;
  const marginPct = netSales > 0 ? Number(((grossProfit / netSales) * 100).toFixed(1)) : 0;

  const pointLiabilityPoints = members.reduce(
    (s, m) => s + getMemberBalances(m).spendablePoints,
    0
  );
  const pointLiabilityIdr = pointLiabilityPoints * (config.pointLiabilityUnitCostIdr || 180);
  const loyaltyPointCosts = paidOrders.reduce(
    (s, o) => s + (o.earnedPoints || 0) * (config.pointLiabilityUnitCostIdr || 180),
    0
  );
  const rewardCosts = paidOrders.reduce((s, o) => s + (o.rewardCostIdr || 0), 0);
  const campaignCosts = paidOrders.reduce((s, o) => s + (o.campaignCostIdr || 0), 0);
  const contributionAfterLoyaltyAndMarketing =
    grossProfit - loyaltyPointCosts - rewardCosts - campaignCosts;

  const nowMs = Date.now();
  const thirtyDaysAgo = nowMs - 30 * 86400000;
  const newMembers30d = members.filter(
    (m) => getFirestoreTimestampMs(m.joinedAt) >= thirtyDaysAgo
  ).length;
  const memberOrders = paidOrders.filter((o) => Boolean(o.memberId));
  const memberConversionPct =
    paidOrders.length > 0 ? Math.round((memberOrders.length / paidOrders.length) * 100) : 0;

  const repeatVisitMembers = members.filter((m) => (m.totalOrders || 0) >= 2).length;
  const repeatVisitPct =
    members.length > 0 ? Math.round((repeatVisitMembers / members.length) * 100) : 0;
  const avgCustomerFrequency =
    members.length > 0
      ? Number(
          (members.reduce((s, m) => s + (m.totalOrders || 0), 0) / members.length).toFixed(1)
        )
      : 0;

  const memberAov =
    memberOrders.length > 0
      ? Math.round(memberOrders.reduce((s, o) => s + o.total, 0) / memberOrders.length)
      : 0;
  const overallAov =
    paidOrders.length > 0 ? Math.round(netSales / paidOrders.length) : 0;

  const foodProductIds = new Set(
    products
      .filter((p) => p.category === 'Snack' || p.category === 'Main Course')
      .map((p) => p.id)
  );
  const foodAttachOrders = paidOrders.filter((o) =>
    o.items.some((i) => foodProductIds.has(i.productId))
  ).length;
  const foodAttachRatePct =
    paidOrders.length > 0 ? Math.round((foodAttachOrders / paidOrders.length) * 100) : 0;

  const referralQualifiedCount = referrals.filter((r) => r.status === 'qualified').length;
  const referralAttributedCount = referrals.length;
  const referralConversionPct =
    referralAttributedCount > 0
      ? Math.round((referralQualifiedCount / referralAttributedCount) * 100)
      : 0;

  const activeCampaigns = campaigns.length > 0 ? campaigns : DEFAULT_HABIT_CAMPAIGNS;
  const passSummary = activeCampaigns.map((c) => {
    const visitsCount = habitVisits.filter(
      (v) => v.campaignId === c.id && v.status === 'qualified'
    ).length;
    const completionsCount = members.reduce(
      (s, m) => s + (m.habitProgress?.[c.id]?.completedCycles || 0),
      0
    );
    const completionRatePct =
      members.length > 0 ? Math.min(100, Math.round((completionsCount / members.length) * 100)) : 0;
    return {
      id: c.id,
      name: c.name,
      visitsCount,
      completionsCount,
      completionRatePct,
      budgetUsedIdr: c.spentBudgetIdr || 0,
      budgetCapIdr: c.budgetIdr || 0,
    };
  });

  const daypartSales = {
    morning: { label: 'Morning (07-11 WIB)', orders: 0, sales: 0 },
    daylight: { label: 'Daylight (11-17 WIB)', orders: 0, sales: 0 },
    afterdark: { label: 'Afterdark (17-23 WIB)', orders: 0, sales: 0 },
  };
  for (const o of paidOrders) {
    const ms = getFirestoreTimestampMs(o.createdAt);
    const h = ms ? new Date(ms).getHours() : 12;
    if (h >= 7 && h < 11) {
      daypartSales.morning.orders++;
      daypartSales.morning.sales += o.total;
    } else if (h >= 11 && h < 17) {
      daypartSales.daylight.orders++;
      daypartSales.daylight.sales += o.total;
    } else {
      daypartSales.afterdark.orders++;
      daypartSales.afterdark.sales += o.total;
    }
  }

  const vouchersIssued = redemptions.length;
  const vouchersSettled = redemptions.filter((r) => r.status === 'settled').length;
  const voucherRedemptionRatePct =
    vouchersIssued > 0 ? Math.round((vouchersSettled / vouchersIssued) * 100) : 0;

  const bundleOrders = paidOrders.filter((o) => Boolean(o.bundleId));
  const bundleOrdersCount = bundleOrders.length;
  const bundleRevenue = bundleOrders.reduce((s, o) => s + o.total, 0);

  return {
    grossSales,
    totalDiscounts,
    netSales,
    cogs,
    grossProfit,
    marginPct,
    loyaltyPointCosts,
    rewardCosts,
    campaignCosts,
    contributionAfterLoyaltyAndMarketing,
    totalMembers: members.length,
    newMembers30d,
    memberConversionPct,
    repeatVisitMembers,
    repeatVisitPct,
    avgCustomerFrequency,
    memberAov,
    overallAov,
    foodAttachRatePct,
    fullCircleCompletions: fullCircleClaims.length,
    referralQualifiedCount,
    referralAttributedCount,
    referralConversionPct,
    passSummary,
    daypartSales,
    pointLiabilityPoints,
    pointLiabilityIdr,
    vouchersIssued,
    vouchersSettled,
    voucherRedemptionRatePct,
    bundleOrdersCount,
    bundleRevenue,
  };
}

export function computeCrmSegments(
  members: KojiMember[],
  _orders: KojiOrder[],
  _redemptions: KojiRedemption[],
  _referrals: ReferralRecord[]
) {
  const nowMs = Date.now();
  const bySegment: Record<CrmSegmentId, KojiMember[]> = {
    all_active: [],
    new_members: [],
    habit_in_progress: [],
    almost_reward: [],
    full_circle_ready: [],
    dormant_14d: [],
  };

  for (const m of members) {
    if (!m.optedOut) bySegment.all_active.push(m);
    if ((m.totalOrders || 0) <= 1) bySegment.new_members.push(m);
    const hasProgress = Object.values(m.habitProgress || {}).some(
      (hp) => (hp.visits || hp.currentVisits || 0) > 0
    );
    if (hasProgress) bySegment.habit_in_progress.push(m);
    const almostHabit = Object.values(m.habitProgress || {}).some(
      (hp) => (hp.visits || hp.currentVisits || 0) >= 3
    );
    if (almostHabit || getMemberBalances(m).spendablePoints >= 20) {
      bySegment.almost_reward.push(m);
    }
    if (checkFullCircleCompletion(m).eligible) bySegment.full_circle_ready.push(m);
    const lastMs = getFirestoreTimestampMs(m.lastPurchaseAt || m.joinedAt);
    if (lastMs > 0 && nowMs - lastMs > 14 * 86400000) {
      bySegment.dormant_14d.push(m);
    }
  }

  return { bySegment };
}

export function evaluateCrmDispatchEligibility(
  member: KojiMember,
  rule: CrmAutomationRule,
  crmLogs: CrmLogEntry[],
  nowMs = Date.now()
): { eligible: boolean; status: CrmLogEntry['status'] } {
  if (rule.suppressIfOptedOut && member.optedOut) {
    return { eligible: false, status: 'suppressed_opt_out' };
  }
  if (rule.requireMarketingConsent && member.marketingConsent === false) {
    return { eligible: false, status: 'suppressed_no_consent' };
  }
  const capMs = Math.max(1, rule.frequencyCapDays || 1) * 86400000;
  const recent = crmLogs.find(
    (l) =>
      l.memberId === member.id &&
      l.trigger === rule.id &&
      l.status === 'dispatched' &&
      nowMs - getFirestoreTimestampMs(l.createdAt) < capMs
  );
  if (recent || (member.lastCrmSentAtMs && nowMs - member.lastCrmSentAtMs < capMs)) {
    return { eligible: false, status: 'suppressed_freq_cap' };
  }
  return { eligible: true, status: 'dispatched' };
}
