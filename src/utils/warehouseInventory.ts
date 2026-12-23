import {
  collection,
  doc,
  runTransaction,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  computeMemberTier,
  type KojiMember,
  type KojiOrder,
  type KojiProduct,
  type KojiRedemption,
  type OrderChannel,
  type OrderItem,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
  type ProductRecipe,
  type WarehouseItem,
} from '../data/kojiOpsData';
import {
  DEFAULT_GROWTH_CONFIG,
  DEFAULT_HABIT_CAMPAIGNS,
  type GrowthGuardrailConfig,
  type HabitPassCampaign,
  type ReferralRecord,
} from '../data/kojiGrowthData';

export function computeProductCost(
  productId: string,
  recipes: ProductRecipe[],
  warehouseItems: WarehouseItem[]
): number {
  const recipe = recipes.find((r) => r.id === productId);
  if (!recipe || !recipe.ingredients.length) return 0;
  let sum = 0;
  for (const ing of recipe.ingredients) {
    const wh = warehouseItems.find((w) => w.id === ing.warehouseItemId);
    if (wh) {
      sum += wh.costPerUnit * ing.qty;
    }
  }
  return Math.round(sum);
}

export function computeOrderCogs(
  items: OrderItem[],
  recipes: ProductRecipe[],
  warehouseItems: WarehouseItem[]
): number {
  let total = 0;
  for (const item of items) {
    total += computeProductCost(item.productId, recipes, warehouseItems) * item.qty;
  }
  return Math.round(total);
}

function getCurrentWibHour(): number {
  try {
    const str = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      hour12: false,
    }).format(new Date());
    const n = parseInt(str, 10);
    return Number.isFinite(n) ? n % 24 : new Date().getHours();
  } catch {
    return new Date().getHours();
  }
}

function findMatchingHabitCampaign(
  campaigns: HabitPassCampaign[],
  channel: OrderChannel,
  eligibleNet: number,
  hourWib: number
): HabitPassCampaign | null {
  for (const c of campaigns) {
    if (!c.active || c.paused) continue;
    if (c.budgetIdr > 0 && c.spentBudgetIdr >= c.budgetIdr) continue;
    if (c.eligibleChannels.length && !c.eligibleChannels.includes(channel)) continue;
    const inHour =
      c.startHour <= c.endHour
        ? hourWib >= c.startHour && hourWib < c.endHour
        : hourWib >= c.startHour || hourWib < c.endHour;
    if (!inHour) continue;
    if (eligibleNet >= c.minSpendIdr) return c;
  }
  return null;
}

export async function cancelExpiredOrderAtomic(params: {
  order: KojiOrder;
  redemptions?: KojiRedemption[];
  reason?: string;
}): Promise<void> {
  const { order, redemptions = [], reason = 'Batas waktu pembayaran QRIS berakhir' } = params;
  const batch = writeBatch(db);
  batch.update(doc(db, 'orders', order.id), {
    status: 'cancelled',
    cancelReason: reason.slice(0, 240),
    updatedAt: serverTimestamp(),
  });
  if (order.appliedVoucherId) {
    const voucher = redemptions.find((r) => r.id === order.appliedVoucherId);
    if (voucher && voucher.status === 'applied') {
      batch.update(doc(db, 'kojiRedemptions', voucher.id), {
        status: 'available',
        orderId: '',
        orderNumber: '',
        updatedAt: serverTimestamp(),
      });
    }
  }
  await batch.commit();
}

export async function confirmOrderAndDeductWarehouse(params: {
  order: KojiOrder;
  products: KojiProduct[];
  warehouseItems: WarehouseItem[];
  recipes: ProductRecipe[];
  members: KojiMember[];
  redemptions: KojiRedemption[];
  staffEmail: string;
  targetStatus: OrderStatus;
  markPaid?: boolean;
  confirmPosGate?: boolean;
  cancelReason?: string;
  campaigns?: HabitPassCampaign[];
  growthConfig?: GrowthGuardrailConfig;
  referrals?: ReferralRecord[];
}): Promise<{
  nextStatus: OrderStatus;
  nextPayStatus: PaymentStatus;
  deductedIngredientsCount: number;
  pointsAwarded: number;
  qualifiedCampaignName: string | null;
}> {
  const {
    order,
    products,
    warehouseItems,
    recipes,
    members,
    redemptions,
    staffEmail,
    targetStatus,
    markPaid = false,
    confirmPosGate = true,
    cancelReason,
    campaigns = DEFAULT_HABIT_CAMPAIGNS,
    growthConfig = DEFAULT_GROWTH_CONFIG,
  } = params;

  const nextPayStatus: PaymentStatus = markPaid ? 'paid' : order.paymentStatus;
  const shouldDeduct =
    !order.inventoryDeducted &&
    targetStatus !== 'cancelled' &&
    (targetStatus !== 'pending' || markPaid || confirmPosGate);

  const ingredientDeltas = new Map<string, number>();
  if (shouldDeduct) {
    for (const item of order.items) {
      const rec = recipes.find((r) => r.id === item.productId);
      if (!rec) continue;
      for (const ing of rec.ingredients) {
        ingredientDeltas.set(
          ing.warehouseItemId,
          (ingredientDeltas.get(ing.warehouseItemId) || 0) + ing.qty * item.qty
        );
      }
    }
  }

  let pointsAwarded = 0;
  let qualifiedCampaignName: string | null = null;

  await runTransaction(db, async (tx) => {
    const orderRef = doc(db, 'orders', order.id);
    const snap = await tx.get(orderRef);
    const liveOrder = snap.exists() ? (snap.data() as KojiOrder) : order;

    const liveWhSnaps = new Map<string, WarehouseItem>();
    const liveProdSnaps = new Map<string, KojiProduct>();
    let liveMember: KojiMember | null = null;

    if (shouldDeduct && !liveOrder.inventoryDeducted) {
      for (const whId of ingredientDeltas.keys()) {
        const whSnap = await tx.get(doc(db, 'warehouseItems', whId));
        if (whSnap.exists()) {
          liveWhSnaps.set(whId, whSnap.data() as WarehouseItem);
        } else {
          const fallbackWh = warehouseItems.find((w) => w.id === whId);
          if (fallbackWh) liveWhSnaps.set(whId, fallbackWh);
        }
      }
      const uniqueProdIds = Array.from(new Set(liveOrder.items.map((i) => i.productId)));
      for (const pid of uniqueProdIds) {
        const prodSnap = await tx.get(doc(db, 'products', pid));
        if (prodSnap.exists()) {
          liveProdSnaps.set(pid, prodSnap.data() as KojiProduct);
        } else {
          const fallbackProd = products.find((p) => p.id === pid);
          if (fallbackProd) liveProdSnaps.set(pid, fallbackProd);
        }
      }
    }

    const willSettleLoyalty =
      nextPayStatus === 'paid' && !liveOrder.loyaltySettled && Boolean(liveOrder.memberId);
    if (willSettleLoyalty && liveOrder.memberId) {
      const memSnap = await tx.get(doc(db, 'kojiPeople', liveOrder.memberId));
      if (memSnap.exists()) {
        liveMember = { ...(memSnap.data() as KojiMember), id: liveOrder.memberId };
      } else {
        liveMember = members.find((m) => m.id === liveOrder.memberId) || null;
      }
    }

    const cogsAmount =
      liveOrder.cogsAmount ?? computeOrderCogs(liveOrder.items, recipes, warehouseItems);

    if (shouldDeduct && !liveOrder.inventoryDeducted) {
      for (const [whId, qtyNeed] of ingredientDeltas.entries()) {
        const wh = liveWhSnaps.get(whId);
        if (!wh) continue;
        const prevStock = Number(wh.currentStock || 0);
        const newStock = Math.max(0, prevStock - qtyNeed);
        tx.update(doc(db, 'warehouseItems', whId), {
          currentStock: newStock,
          updatedAt: serverTimestamp(),
        });
        const logId = `inv-${Date.now().toString(36)}-${whId.slice(0, 8)}-${Math.random().toString(36).slice(2, 5)}`;
        tx.set(doc(db, 'inventoryLogs', logId), {
          id: logId,
          warehouseItemId: whId,
          itemName: (wh.name || whId).slice(0, 80),
          type: 'order_deduct',
          qtyDelta: -qtyNeed,
          previousStock: prevStock,
          newStock,
          unit: wh.unit,
          note: `Auto-deduct order ${liveOrder.orderNumber}`.slice(0, 200),
          orderId: liveOrder.id,
          staffEmail: staffEmail.slice(0, 120),
          createdAt: serverTimestamp(),
        });
      }

      for (const item of liveOrder.items) {
        const prod = liveProdSnaps.get(item.productId);
        if (prod && prod.stock > 0) {
          tx.update(doc(db, 'products', item.productId), {
            stock: Math.max(0, prod.stock - item.qty),
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    const orderPatch: Record<string, unknown> = {
      status: targetStatus,
      paymentStatus: nextPayStatus,
      cogsAmount,
      updatedAt: serverTimestamp(),
    };

    if (confirmPosGate && !liveOrder.posConfirmed) {
      orderPatch.posConfirmed = true;
      orderPatch.posConfirmedBy = staffEmail.slice(0, 120);
      orderPatch.posConfirmedAt = serverTimestamp();
    }
    if (shouldDeduct && !liveOrder.inventoryDeducted) {
      orderPatch.inventoryDeducted = true;
    }
    if (cancelReason !== undefined) {
      orderPatch.cancelReason = cancelReason.slice(0, 240);
    }

    if (willSettleLoyalty && liveMember) {
      const member = liveMember;
      const excluded = new Set(growthConfig.excludedProductIds || []);
      const grossEligible = liveOrder.items
        .filter((i) => !excluded.has(i.productId))
        .reduce((s, i) => s + i.price * i.qty, 0);
      const eligibleNet = Math.max(0, grossEligible - (liveOrder.discount || 0));
      pointsAwarded =
        eligibleNet > 0
          ? Math.max(
              growthConfig.minPointsPositiveTx || 0,
              Math.floor(eligibleNet / Math.max(1000, growthConfig.pointsPerSpendIdr || 5000))
            )
          : 0;

      const hourWib = getCurrentWibHour();
      const camp = findMatchingHabitCampaign(
        campaigns,
        liveOrder.orderChannel,
        eligibleNet,
        hourWib
      );
      const nextHabitProgress = { ...(member.habitProgress || {}) };

      if (camp) {
        qualifiedCampaignName = camp.name;
        const prev = nextHabitProgress[camp.id] || {
          visits: 0,
          completedCycles: 0,
          rewardUnlockedCount: 0,
        };
        const nextVisits = (prev.visits || prev.currentVisits || 0) + 1;
        const completed = nextVisits >= camp.requiredVisits;
        nextHabitProgress[camp.id] = {
          visits: completed ? 0 : nextVisits,
          currentVisits: completed ? 0 : nextVisits,
          completedCycles: (prev.completedCycles || 0) + (completed ? 1 : 0),
          rewardUnlockedCount: (prev.rewardUnlockedCount || 0) + (completed ? 1 : 0),
          lastVisitAtMs: Date.now(),
          campaignVersion: camp.version || 1,
        };

        const visitId = `hv-${liveOrder.id}-${camp.id}`;
        tx.set(doc(db, 'habitVisits', visitId), {
          id: visitId,
          memberId: member.id,
          userId: member.userId || member.id,
          orderId: liveOrder.id,
          orderNumber: liveOrder.orderNumber,
          campaignId: camp.id,
          campaignVersion: camp.version || 1,
          cycleNumber: (prev.completedCycles || 0) + 1,
          visitIndexInCycle: Math.min(camp.requiredVisits, nextVisits),
          qualifyingNetAmount: eligibleNet,
          hourWib,
          source: liveOrder.orderChannel === 'POS Kasir' ? 'auto_pos' : 'auto_web',
          status: 'qualified',
          createdAt: serverTimestamp(),
        });
        orderPatch.habitCampaignId = camp.id;
      }

      const newLifetime = (member.lifetimeTierPoints ?? member.points ?? 0) + pointsAwarded;
      const newPoints = (member.points || 0) + pointsAwarded;

      tx.update(doc(db, 'kojiPeople', member.id), {
        points: newPoints,
        spendablePoints: newPoints,
        lifetimeTierPoints: newLifetime,
        tier: computeMemberTier(newLifetime),
        totalOrders: (member.totalOrders || 0) + 1,
        totalSpent: (member.totalSpent || 0) + (liveOrder.total || 0),
        habitProgress: nextHabitProgress,
        lastPurchaseAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (pointsAwarded > 0) {
        const ldgId = `ldg-earn-${liveOrder.id}`;
        tx.set(doc(db, 'pointLedger', ldgId), {
          id: ldgId,
          idempotencyKey: `earn-${liveOrder.id}`,
          memberId: member.id,
          userId: member.userId || member.id,
          orderId: liveOrder.id,
          orderNumber: liveOrder.orderNumber,
          type: 'earn',
          pointsDelta: pointsAwarded,
          lifetimeTierDelta: pointsAwarded,
          reservedDelta: 0,
          pendingDelta: 0,
          note: `Order ${liveOrder.orderNumber} lunas`,
          actorEmail: staffEmail.slice(0, 120),
          createdAt: serverTimestamp(),
        });
      }

      orderPatch.earnedPoints = pointsAwarded;
      orderPatch.eligibleNetAmount = eligibleNet;
      orderPatch.loyaltySettled = true;
    }

    if (nextPayStatus === 'paid' && liveOrder.appliedVoucherId) {
      const voucher = redemptions.find((r) => r.id === liveOrder.appliedVoucherId);
      if (voucher && voucher.status !== 'settled') {
        tx.update(doc(db, 'kojiRedemptions', voucher.id), {
          status: 'settled',
          updatedAt: serverTimestamp(),
        });
      }
    }

    tx.update(orderRef, orderPatch);
  });

  return {
    nextStatus: targetStatus,
    nextPayStatus,
    deductedIngredientsCount: ingredientDeltas.size,
    pointsAwarded,
    qualifiedCampaignName,
  };
}

export async function createPosOrderAtomic(params: {
  staffUid: string;
  staffEmail: string;
  customerName: string;
  customerPhone: string;
  orderChannel: OrderChannel;
  tableOrAddress: string;
  notes: string;
  items: Array<OrderItem & { color?: string }>;
  discount: number;
  paymentMethod: PaymentMethod;
  cashTendered: number;
  memberId: string;
  products: KojiProduct[];
  warehouseItems: WarehouseItem[];
  recipes: ProductRecipe[];
  members: KojiMember[];
  appliedRedemption?: KojiRedemption | null;
  bundleId?: string;
  bundleDiscount?: number;
  memberQrVerified?: boolean;
  campaigns?: HabitPassCampaign[];
  growthConfig?: GrowthGuardrailConfig;
  referrals?: ReferralRecord[];
}): Promise<{
  order: KojiOrder;
  deductedIngredientsCount: number;
  pointsAwarded: number;
  qualifiedCampaignName: string | null;
  unlockedPassVoucher: boolean;
}> {
  const cleanItems: OrderItem[] = params.items.map((it) => ({
    productId: it.productId,
    name: it.name,
    price: it.price,
    qty: it.qty,
    ...(it.ice ? { ice: it.ice } : {}),
    ...(it.sugar ? { sugar: it.sugar } : {}),
    ...(it.note ? { note: it.note } : {}),
  }));

  const subtotal = cleanItems.reduce((s, it) => s + it.price * it.qty, 0);
  const discount = Math.max(0, Math.min(subtotal, Math.round(params.discount || 0)));
  const total = Math.max(0, subtotal - discount);
  const cogsAmount = computeOrderCogs(cleanItems, params.recipes, params.warehouseItems);
  const orderId = `pos-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const orderNumber = `KJ-${Math.floor(1000 + Math.random() * 9000)}`;
  const orderType: KojiOrder['orderType'] =
    params.orderChannel === 'QR Meja' || params.tableOrAddress
      ? 'Dine In'
      : params.orderChannel === 'Takeaway Self' || params.orderChannel === 'POS Kasir'
      ? 'Takeaway'
      : 'Delivery';

  const orderDoc: KojiOrder = {
    id: orderId,
    orderNumber,
    userId: params.staffUid,
    customerName: (params.customerName || 'Walk-in Guest').trim().slice(0, 80),
    customerPhone: (params.customerPhone || '').trim().slice(0, 30),
    orderType,
    orderChannel: params.orderChannel,
    tableOrAddress: (params.tableOrAddress || 'POS Counter').trim().slice(0, 180),
    notes: (params.notes || '').trim().slice(0, 250),
    items: cleanItems,
    subtotal,
    discount,
    total,
    paymentMethod: params.paymentMethod,
    paymentStatus: 'paid',
    paymentRef: `POS-${orderNumber}`,
    memberId: params.memberId || '',
    status: 'preparing',
    posConfirmed: true,
    posConfirmedBy: params.staffEmail.slice(0, 120),
    cashTendered: params.paymentMethod === 'Tunai' ? params.cashTendered : 0,
    changeAmount:
      params.paymentMethod === 'Tunai' ? Math.max(0, (params.cashTendered || 0) - total) : 0,
    inventoryDeducted: false,
    promoKind: params.appliedRedemption
      ? 'redemption'
      : params.bundleId
      ? 'bundle'
      : 'none',
    ...(params.appliedRedemption ? { appliedVoucherId: params.appliedRedemption.id, appliedVoucherDiscount: params.appliedRedemption.discountAmount } : {}),
    ...(params.bundleId ? { bundleId: params.bundleId, bundleDiscount: params.bundleDiscount || 0 } : {}),
    memberQrVerified: Boolean(params.memberQrVerified),
    cogsAmount,
    loyaltySettled: false,
    branchId: 'koji-malang-griya',
  };

  await runTransaction(db, async (tx) => {
    tx.set(doc(collection(db, 'orders'), orderId), {
      ...orderDoc,
      posConfirmedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  const deducted = await confirmOrderAndDeductWarehouse({
    order: orderDoc,
    products: params.products,
    warehouseItems: params.warehouseItems,
    recipes: params.recipes,
    members: params.members,
    redemptions: params.appliedRedemption ? [params.appliedRedemption] : [],
    staffEmail: params.staffEmail,
    targetStatus: 'preparing',
    markPaid: true,
    confirmPosGate: true,
    campaigns: params.campaigns,
    growthConfig: params.growthConfig,
    referrals: params.referrals,
  });

  return {
    order: {
      ...orderDoc,
      earnedPoints: deducted.pointsAwarded,
      inventoryDeducted: true,
      loyaltySettled: Boolean(params.memberId),
    },
    deductedIngredientsCount: deducted.deductedIngredientsCount,
    pointsAwarded: deducted.pointsAwarded,
    qualifiedCampaignName: deducted.qualifiedCampaignName,
    unlockedPassVoucher: false,
  };
}
