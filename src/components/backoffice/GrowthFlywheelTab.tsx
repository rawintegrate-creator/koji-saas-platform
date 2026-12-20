import React, { useEffect, useMemo, useState } from 'react';
import { doc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import {
  Activity,
  Award,
  BarChart3,
  CheckCircle2,
  Gift,
  Layers,
  Megaphone,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
  XCircle,
} from 'lucide-react';
import {
  KojiMember,
  KojiOrder,
  KojiProduct,
  KojiRedemption,
  ProductRecipe,
  WarehouseItem,
  formatIDR,
  formatKojiDateTime,
} from '../../data/kojiOpsData';
import {
  CRM_SEGMENT_DEFINITIONS,
  CrmAutomationRule,
  CrmLogEntry,
  CrmSegmentId,
  DEFAULT_CRM_AUTOMATIONS,
  DEFAULT_DAYPART_BUNDLES,
  DEFAULT_GROWTH_CONFIG,
  DEFAULT_HABIT_CAMPAIGNS,
  DaypartBundle,
  FullCircleClaim,
  GrowthAuditLog,
  GrowthGuardrailConfig,
  HABIT_PASS_ASSETS,
  HabitPassCampaign,
  HabitVisitRecord,
  MarketingCampaign,
  MemberExceptionRequest,
  PointLedgerEntry,
  ReferralRecord,
} from '../../data/kojiGrowthData';
import { db } from '../../firebase';
import { describeFirestoreFailure } from '../../utils/firestoreFailure';

/** ms epoch → value untuk <input type="datetime-local"> (zona lokal browser). */
function toDatetimeLocal(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '';
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** value <input type="datetime-local"> → ms epoch; kosong/invalid → fallback. */
function fromDatetimeLocal(value: string, fallbackMs: number): number {
  if (!value) return fallbackMs;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) && ms > 0 ? ms : fallbackMs;
}
import {
  computeCrmSegments,
  computeGrowthDashboardMetrics,
  evaluateCrmDispatchEligibility,
  getMemberBalances,
  resolveMemberExceptionAtomic,
} from '../../utils/kojiFlywheelEngine';

interface GrowthFlywheelTabProps {
  staffEmail: string;
  orders: KojiOrder[];
  members: KojiMember[];
  redemptions: KojiRedemption[];
  products: KojiProduct[];
  recipes: ProductRecipe[];
  warehouseItems: WarehouseItem[];
  growthConfig: GrowthGuardrailConfig;
  campaigns: HabitPassCampaign[];
  daypartBundles: DaypartBundle[];
  habitVisits: HabitVisitRecord[];
  pointLedger: PointLedgerEntry[];
  memberExceptions: MemberExceptionRequest[];
  fullCircleClaims: FullCircleClaim[];
  referrals: ReferralRecord[];
  crmAutomations: CrmAutomationRule[];
  crmLogs: CrmLogEntry[];
  auditLogs: GrowthAuditLog[];
  marketingCampaigns: MarketingCampaign[];
  onSeedGrowthDefaults: () => Promise<void>;
  onToast: (msg: string) => void;
}

type SubTab = 'kpi' | 'campaigns' | 'marketing' | 'crm' | 'ledger';

export function GrowthFlywheelTab({
  staffEmail,
  orders,
  members,
  redemptions,
  products,
  recipes,
  warehouseItems,
  growthConfig,
  campaigns,
  daypartBundles,
  habitVisits,
  pointLedger,
  memberExceptions,
  fullCircleClaims,
  referrals,
  crmAutomations,
  crmLogs,
  auditLogs,
  marketingCampaigns,
  onSeedGrowthDefaults,
  onToast,
}: GrowthFlywheelTabProps) {
  const [subTab, setSubTab] = useState<SubTab>('kpi');
  const [seeding, setSeeding] = useState(false);

  // Marketing campaigns (customer-facing promo cards) state
  const [mktDrafts, setMktDrafts] = useState<MarketingCampaign[]>(marketingCampaigns);
  const [savingMktId, setSavingMktId] = useState<string | null>(null);

  useEffect(() => {
    setMktDrafts(marketingCampaigns);
  }, [marketingCampaigns]);

  // Campaign, Bundle & Guardrail drafts
  const [campDrafts, setCampDrafts] = useState<HabitPassCampaign[]>(campaigns);
  const [bundleDrafts, setBundleDrafts] = useState<DaypartBundle[]>(daypartBundles);
  const [cfgDraft, setCfgDraft] = useState<GrowthGuardrailConfig>(growthConfig);
  const [savingCampId, setSavingCampId] = useState<string | null>(null);
  const [savingBundleId, setSavingBundleId] = useState<string | null>(null);
  const [savingCfg, setSavingCfg] = useState(false);

  useEffect(() => {
    setCampDrafts(campaigns);
  }, [campaigns]);

  useEffect(() => {
    setBundleDrafts(daypartBundles);
  }, [daypartBundles]);

  useEffect(() => {
    setCfgDraft(growthConfig);
  }, [growthConfig]);

  // CRM state
  const [selectedSegment, setSelectedSegment] = useState<CrmSegmentId>('almost_reward');
  const [crmDispatchRuleId, setCrmDispatchRuleId] = useState<CrmAutomationRule['id']>('habit_progress');
  const [dispatchingCrm, setDispatchingCrm] = useState(false);

  // Ledger & Exceptions state
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [busyExceptionId, setBusyExceptionId] = useState<string | null>(null);
  const [busyClaimId, setBusyClaimId] = useState<string | null>(null);

  const metrics = useMemo(
    () =>
      computeGrowthDashboardMetrics({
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
        config: growthConfig,
      }),
    [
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
      growthConfig,
    ]
  );

  const segmentMap = useMemo(
    () => computeCrmSegments(members, orders, redemptions, referrals),
    [members, orders, redemptions, referrals]
  );

  const pendingExceptions = useMemo(
    () => memberExceptions.filter((e) => e.status === 'pending'),
    [memberExceptions]
  );

  const filteredLedger = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    if (!q) return pointLedger.slice(0, 60);
    return pointLedger
      .filter(
        (l) =>
          l.orderNumber.toLowerCase().includes(q) ||
          l.memberId.toLowerCase().includes(q) ||
          l.type.toLowerCase().includes(q) ||
          l.note.toLowerCase().includes(q)
      )
      .slice(0, 60);
  }, [pointLedger, ledgerSearch]);

  const handleSeedClick = async () => {
    setSeeding(true);
    try {
      await onSeedGrowthDefaults();
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveCampaign = async (camp: HabitPassCampaign) => {
    setSavingCampId(camp.id);
    try {
      const batch = writeBatch(db);
      const scheduleLabel = `${String(camp.startHour).padStart(2, '0')}.00–${String(camp.endHour).padStart(2, '0')}.00 WIB`;
      batch.set(doc(db, 'habitCampaigns', camp.id), {
        id: camp.id,
        name: camp.name.trim().slice(0, 60),
        tagline: camp.tagline.trim().slice(0, 100),
        startHour: Math.max(0, Math.min(23, Math.round(camp.startHour))),
        endHour: Math.max(1, Math.min(24, Math.round(camp.endHour))),
        scheduleLabel,
        minSpendIdr: Math.max(0, Math.round(camp.minSpendIdr)),
        requiredVisits: Math.max(1, Math.min(30, Math.round(camp.requiredVisits))),
        rewardId: camp.rewardId,
        rewardTitle: camp.rewardTitle.trim().slice(0, 100),
        rewardProductIds: camp.rewardProductIds,
        rewardMaxDiscountIdr: Math.max(0, Math.round(camp.rewardMaxDiscountIdr)),
        rewardCostIdr: Math.max(0, Math.round(camp.rewardCostIdr)),
        budgetIdr: Math.max(0, Math.round(camp.budgetIdr)),
        spentBudgetIdr: Math.max(0, Math.round(camp.spentBudgetIdr || 0)),
        excludedProductIds: camp.excludedProductIds,
        eligibleChannels: camp.eligibleChannels,
        active: Boolean(camp.active),
        paused: Boolean(camp.paused),
        version: (camp.version || 1) + 1,
        updatedAt: serverTimestamp(),
      });
      const audId = `aud-cmp-${Date.now().toString(36)}`;
      batch.set(doc(db, 'auditLogs', audId), {
        id: audId,
        action: 'campaign_updated',
        severity: 'info',
        actorEmail: staffEmail.slice(0, 120),
        targetId: camp.id,
        summary: `Campaign ${camp.name} diupdate (${scheduleLabel}, min Rp ${camp.minSpendIdr.toLocaleString('id-ID')}, paused=${camp.paused})`,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      onToast(`${camp.name} disimpan & versi campaign diperbarui.`);
    } catch (err) {
      console.error('growth write failed', err);
      onToast(`Gagal menyimpan ${camp.name}: ${describeFirestoreFailure(err).message}`);
    } finally {
      setSavingCampId(null);
    }
  };

  const handleSaveBundle = async (bundle: DaypartBundle) => {
    setSavingBundleId(bundle.id);
    try {
      const batch = writeBatch(db);
      const discountCap = Math.max(0, Math.round(bundle.regularPrice - bundle.bundlePrice));
      batch.set(doc(db, 'daypartBundles', bundle.id), {
        id: bundle.id,
        name: bundle.name.trim().slice(0, 60),
        daypartLabel: bundle.daypartLabel.trim().slice(0, 80),
        description: bundle.description.trim().slice(0, 200),
        campaignId: bundle.campaignId,
        productIds: bundle.productIds,
        regularPrice: Math.max(0, Math.round(bundle.regularPrice)),
        bundlePrice: Math.max(0, Math.round(bundle.bundlePrice)),
        discountCap,
        startHour: Math.max(0, Math.min(23, Math.round(bundle.startHour))),
        endHour: Math.max(1, Math.min(24, Math.round(bundle.endHour))),
        channels: bundle.channels,
        minMarginPct: Math.max(0, Math.min(100, Number(bundle.minMarginPct))),
        active: Boolean(bundle.active),
        version: (bundle.version || 1) + 1,
        updatedAt: serverTimestamp(),
      });
      const audId = `aud-bnd-${Date.now().toString(36)}`;
      batch.set(doc(db, 'auditLogs', audId), {
        id: audId,
        action: 'bundle_updated',
        severity: 'info',
        actorEmail: staffEmail.slice(0, 120),
        targetId: bundle.id,
        summary: `Bundle ${bundle.name} diperbarui: harga ${formatIDR(bundle.bundlePrice)} (aktif=${bundle.active})`,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      onToast(`Daypart Combo ${bundle.name} disimpan.`);
    } catch (err) {
      console.error('growth write failed', err);
      onToast(`Gagal menyimpan Daypart Combo: ${describeFirestoreFailure(err).message}`);
    } finally {
      setSavingBundleId(null);
    }
  };

  const handleSaveGuardrailConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCfg(true);
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'growthConfig', 'main'), {
        id: 'main',
        pointsPerSpendIdr: Math.max(1000, Math.round(cfgDraft.pointsPerSpendIdr)),
        minPointsPositiveTx: Math.max(0, Math.min(100, Math.round(cfgDraft.minPointsPositiveTx))),
        pointLiabilityUnitCostIdr: Math.max(0, Math.round(cfgDraft.pointLiabilityUnitCostIdr)),
        fullCircleMenuRewardTitle: cfgDraft.fullCircleMenuRewardTitle.trim().slice(0, 100),
        fullCircleMenuRewardProductIds: cfgDraft.fullCircleMenuRewardProductIds,
        fullCircleMenuDiscountIdr: Math.max(0, Math.round(cfgDraft.fullCircleMenuDiscountIdr)),
        fullCircleMenuCostIdr: Math.max(0, Math.round(cfgDraft.fullCircleMenuCostIdr)),
        fullCircleMerchName: cfgDraft.fullCircleMerchName.trim().slice(0, 100),
        fullCircleMerchStock: Math.max(0, Math.round(cfgDraft.fullCircleMerchStock)),
        fullCircleMerchCostIdr: Math.max(0, Math.round(cfgDraft.fullCircleMerchCostIdr)),
        fullCircleMerchBudgetIdr: Math.max(0, Math.round(cfgDraft.fullCircleMerchBudgetIdr)),
        fullCircleMerchSpentIdr: Math.max(0, Math.round(cfgDraft.fullCircleMerchSpentIdr || 0)),
        fullCircleExpiryDays: Math.max(1, Math.min(365, Math.round(cfgDraft.fullCircleExpiryDays))),
        referralAttributionWindowDays: Math.max(1, Math.min(365, Math.round(cfgDraft.referralAttributionWindowDays))),
        referralReferrerPoints: Math.max(0, Math.min(1000, Math.round(cfgDraft.referralReferrerPoints))),
        referralRefereePoints: Math.max(0, Math.min(1000, Math.round(cfgDraft.referralRefereePoints))),
        referralMaxPerMember: Math.max(1, Math.min(1000, Math.round(cfgDraft.referralMaxPerMember))),
        referralBudgetIdr: Math.max(0, Math.round(cfgDraft.referralBudgetIdr)),
        referralSpentIdr: Math.max(0, Math.round(cfgDraft.referralSpentIdr || 0)),
        minMarginPct: Math.max(0, Math.min(100, Number(cfgDraft.minMarginPct))),
        maxDiscountPctOfGross: Math.max(0, Math.min(100, Number(cfgDraft.maxDiscountPctOfGross))),
        allowDiscountStacking: Boolean(cfgDraft.allowDiscountStacking),
        monthlyLoyaltyBudgetIdr: Math.max(0, Math.round(cfgDraft.monthlyLoyaltyBudgetIdr)),
        excludedProductIds: cfgDraft.excludedProductIds,
        updatedAt: serverTimestamp(),
      });
      const audId = `aud-grd-${Date.now().toString(36)}`;
      batch.set(doc(db, 'auditLogs', audId), {
        id: audId,
        action: 'guardrail_updated',
        severity: 'warning',
        actorEmail: staffEmail.slice(0, 120),
        targetId: 'main',
        summary: `Profit Guardrails diupdate: MinMargin=${cfgDraft.minMarginPct}%, MaxDisc=${cfgDraft.maxDiscountPctOfGross}%, Stacking=${cfgDraft.allowDiscountStacking}`,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      onToast('Konfigurasi Profit Guardrail, Full Circle & Referral disimpan.');
    } catch (err) {
      console.error('growth write failed', err);
      onToast(`Gagal menyimpan guardrail: ${describeFirestoreFailure(err).message}`);
    } finally {
      setSavingCfg(false);
    }
  };

  const handleToggleCrmRule = async (rule: CrmAutomationRule) => {
    try {
      await setDoc(doc(db, 'crmAutomations', rule.id), {
        ...rule,
        enabled: !rule.enabled,
        updatedAt: serverTimestamp(),
      });
      onToast(`Aturan CRM "${rule.name}" ${!rule.enabled ? 'diaktifkan' : 'dinonaktifkan'}.`);
    } catch (err) {
      console.error('growth write failed', err);
      onToast(`Gagal mengubah aturan CRM: ${describeFirestoreFailure(err).message}`);
    }
  };

  const handleRunCrmBatch = async () => {
    const activeRules = crmAutomations.length > 0 ? crmAutomations : DEFAULT_CRM_AUTOMATIONS;
    const rule = activeRules.find((r) => r.id === crmDispatchRuleId);
    if (!rule) return;
    if (!rule.enabled) {
      onToast(`Aturan "${rule.name}" sedang nonaktif. Aktifkan terlebih dahulu.`);
      return;
    }
    const targetMembers = segmentMap.bySegment[selectedSegment] || [];
    if (targetMembers.length === 0) {
      onToast('Tidak ada member pada segmen ini untuk diproses.');
      return;
    }
    setDispatchingCrm(true);
    try {
      const batch = writeBatch(db);
      let dispatched = 0;
      let suppressed = 0;
      const nowMs = Date.now();
      for (const m of targetMembers.slice(0, 40)) {
        const evalRes = evaluateCrmDispatchEligibility(m, rule, crmLogs, nowMs);
        const logId = `crm-${nowMs.toString(36)}-${m.id.slice(0, 8)}-${Math.random().toString(36).slice(2, 5)}`;
        const msgPreview = rule.messageTemplate
          .replace('{name}', m.name)
          .replace('{code}', m.memberCode)
          .replace('{campaign}', 'Habit Pass')
          .replace('{visits}', '3')
          .slice(0, 440);
        batch.set(doc(db, 'crmLogs', logId), {
          id: logId,
          trigger: rule.id,
          memberId: m.id,
          memberName: m.name.slice(0, 80),
          segment: selectedSegment,
          status: evalRes.status,
          messagePreview: msgPreview,
          actorEmail: staffEmail.slice(0, 120),
          createdAt: serverTimestamp(),
        });
        if (evalRes.eligible) {
          dispatched++;
          batch.update(doc(db, 'kojiPeople', m.id), {
            lastCrmSentAtMs: nowMs,
            updatedAt: serverTimestamp(),
          });
        } else {
          suppressed++;
        }
      }
      await batch.commit();
      onToast(
        `CRM Dispatch selesai: ${dispatched} terkirim · ${suppressed} ditahan (Opt-Out / No-Consent / Freq Cap).`
      );
    } catch (err) {
      console.error('growth write failed', err);
      onToast(`CRM Dispatch gagal: ${describeFirestoreFailure(err).message}`);
    } finally {
      setDispatchingCrm(false);
    }
  };

  const handleResolveException = async (exc: MemberExceptionRequest, approve: boolean) => {
    setBusyExceptionId(exc.id);
    try {
      const targetOrder = orders.find((o) => o.id === exc.orderId);
      const targetMember = members.find((m) => m.id === exc.memberId);
      if (approve && (!targetOrder || !targetMember)) {
        onToast('Data order atau member untuk exception ini tidak ditemukan.');
        return;
      }
      await resolveMemberExceptionAtomic({
        exceptionReq: exc,
        approve,
        reviewerEmail: staffEmail,
        reviewNote: reviewNotes[exc.id] || (approve ? 'Disetujui Manager/Owner' : 'Ditolak Manager/Owner'),
        order: targetOrder,
        member: targetMember,
        campaigns,
        config: growthConfig,
      });
      onToast(
        approve
          ? `Exception ${exc.orderNumber} disetujui! Poin & Habit Visit dikreditkan ke ${exc.memberCode}.`
          : `Exception ${exc.orderNumber} ditolak.`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memproses exception.');
    } finally {
      setBusyExceptionId(null);
    }
  };

  const handleMarkMerchFulfilled = async (claim: FullCircleClaim) => {
    setBusyClaimId(claim.id);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'fullCircleClaims', claim.id), {
        merchFulfilled: true,
        status: 'fulfilled' as const,
        updatedAt: serverTimestamp(),
      });
      const audId = `aud-mch-${Date.now().toString(36)}`;
      batch.set(doc(db, 'auditLogs', audId), {
        id: audId,
        action: 'full_circle_merch_fulfilled',
        severity: 'info',
        actorEmail: staffEmail.slice(0, 120),
        targetId: claim.id,
        summary: `Merch Full Circle (${claim.merchName}) diserahkan ke ${claim.memberName} (${claim.memberCode})`,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      onToast(`Merch Full Circle untuk ${claim.memberName} ditandai diserahkan!`);
    } catch (err) {
      console.error('growth write failed', err);
      onToast(`Gagal menandai Full Circle: ${describeFirestoreFailure(err).message}`);
    } finally {
      setBusyClaimId(null);
    }
  };

  // ===== Marketing Campaigns (customer-facing promo cards) =====

  const updateMktDraft = (id: string, patch: Partial<MarketingCampaign>) => {
    setMktDrafts((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const handleSaveMarketingCampaign = async (camp: MarketingCampaign) => {
    setSavingMktId(camp.id);
    try {
      const payload = {
        id: camp.id,
        name: camp.name.trim().slice(0, 80),
        badge: camp.badge.trim().slice(0, 40),
        headline: camp.headline.trim().slice(0, 140),
        subheadline: camp.subheadline.trim().slice(0, 200),
        offerText: camp.offerText.trim().slice(0, 200),
        startAtMs: Math.max(0, Math.round(camp.startAtMs) || 0),
        endAtMs: Math.max(0, Math.round(camp.endAtMs) || 0),
        targetAudience: camp.targetAudience,
        daypartTag: camp.daypartTag,
        recommendedProductIds: camp.recommendedProductIds.slice(0, 30),
        smartPairingProductIds: camp.smartPairingProductIds.slice(0, 30),
        bundleId: camp.bundleId.trim().slice(0, 64),
        qrSlug: camp.qrSlug.trim().slice(0, 64),
        source: camp.source.trim().slice(0, 64),
        branchId: camp.branchId.trim().slice(0, 64),
        active: Boolean(camp.active),
        updatedAt: serverTimestamp(),
      };
      if (payload.endAtMs < payload.startAtMs) {
        onToast('Tanggal selesai tidak boleh sebelum tanggal mulai.');
        setSavingMktId(null);
        return;
      }
      await setDoc(doc(db, 'marketingCampaigns', camp.id), payload);
      const audId = `aud-mkt-${Date.now().toString(36)}`;
      await setDoc(doc(db, 'auditLogs', audId), {
        id: audId,
        action: 'marketing_campaign_updated',
        severity: 'info',
        actorEmail: staffEmail.slice(0, 120),
        targetId: camp.id,
        summary: `Marketing campaign ${camp.name} disimpan (active=${camp.active}, audience=${camp.targetAudience}, daypart=${camp.daypartTag})`,
        createdAt: serverTimestamp(),
      });
      onToast(`Campaign "${camp.name}" disimpan & tampil di app pelanggan.`);
    } catch (err) {
      console.error('growth write failed', err);
      onToast(`Gagal menyimpan campaign ${camp.name}: ${describeFirestoreFailure(err).message}`);
    } finally {
      setSavingMktId(null);
    }
  };

  const handleToggleMarketingCampaign = async (camp: MarketingCampaign) => {
    updateMktDraft(camp.id, { active: !camp.active });
    await handleSaveMarketingCampaign({ ...camp, active: !camp.active });
  };

  const handleDeleteMarketingCampaign = async (camp: MarketingCampaign) => {
    setSavingMktId(camp.id);
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'marketingCampaigns', camp.id));
      const audId = `aud-mkt-${Date.now().toString(36)}`;
      batch.set(doc(db, 'auditLogs', audId), {
        id: audId,
        action: 'marketing_campaign_deleted',
        severity: 'warning',
        actorEmail: staffEmail.slice(0, 120),
        targetId: camp.id,
        summary: `Marketing campaign ${camp.name} dihapus`,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      setMktDrafts((prev) => prev.filter((c) => c.id !== camp.id));
      onToast(`Campaign "${camp.name}" dihapus.`);
    } catch (err) {
      console.error('growth write failed', err);
      onToast(`Gagal menghapus campaign ${camp.name}: ${describeFirestoreFailure(err).message}`);
    } finally {
      setSavingMktId(null);
    }
  };

  const handleAddMarketingCampaign = () => {
    const nowMs = Date.now();
    const newCamp: MarketingCampaign = {
      id: `cmp-custom-${nowMs.toString(36)}`,
      name: 'Campaign Baru',
      badge: 'Baru',
      headline: 'Tulis headline promo di sini',
      subheadline: 'Subheadline singkat yang menjelaskan penawaran.',
      offerText: 'Contoh: Beli 2 hemat Rp 10.000',
      startAtMs: nowMs,
      endAtMs: nowMs + 30 * 24 * 60 * 60 * 1000,
      targetAudience: 'all',
      daypartTag: 'all',
      recommendedProductIds: [],
      smartPairingProductIds: [],
      bundleId: '',
      qrSlug: '',
      source: 'backoffice',
      branchId: 'malang-griya-shanta',
      active: false,
    };
    setMktDrafts((prev) => [newCamp, ...prev]);
  };

  return (
    <div className="space-y-6">
      {/* Top Sub-Navigation & Sync Button */}
      <div className="bg-white border border-neutral-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'kpi' as const, label: 'Financial Waterfall & KPI', icon: <BarChart3 className="w-3.5 h-3.5" /> },
            { id: 'campaigns' as const, label: 'Habit Pass, Bundle & Guardrails', icon: <Sliders className="w-3.5 h-3.5" /> },
            { id: 'marketing' as const, label: 'Marketing Campaigns', icon: <Megaphone className="w-3.5 h-3.5" /> },
            { id: 'crm' as const, label: 'CRM 11 Segmen & Automasi', icon: <Users className="w-3.5 h-3.5" /> },
            {
              id: 'ledger' as const,
              label: `Exceptions (${pendingExceptions.length}), Ledger & Audit`,
              icon: <ShieldCheck className="w-3.5 h-3.5" />,
            },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                subTab === t.id
                  ? 'bg-[#14261C] text-[#F7F6F2]'
                  : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleSeedClick}
          disabled={seeding}
          className="px-3.5 py-2 rounded-xl border border-[#14261C]/25 bg-[#F7F6F2] hover:bg-[#F7F6F2] text-[#14261C] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${seeding ? 'animate-spin' : ''}`} />
          Sinkronkan Default Growth
        </button>
      </div>

      {/* =================================================================== */}
      {/* SUB-TAB 1: FINANCIAL WATERFALL & SECTION 8/11 KPI                   */}
      {/* =================================================================== */}
      {subTab === 'kpi' && (
        <div className="space-y-6">
          {/* Section 8 Waterfall Card */}
          <div className="bg-[#14261C] text-[#F7F6F2] rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-widest text-[#EA580C]">
                  Profit-Guardrail Financial Waterfall (Section 8)
                </div>
                <h2 className="font-bold text-lg m-0 mt-0.5">
                  Margin &amp; Kontribusi Bersih Setelah Biaya Loyalty &amp; Marketing
                </h2>
              </div>
              <div className="text-right">
                <div className="text-[11px] font-mono opacity-75">Net Contribution Margin</div>
                <div
                  className={`text-2xl font-bold font-mono ${
                    metrics.marginPct >= growthConfig.minMarginPct ? 'text-emerald-300' : 'text-amber-300'
                  }`}
                >
                  {metrics.marginPct}%
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 text-xs">
              <div className="rounded-xl bg-white/8 border border-white/10 p-3">
                <div className="text-[11px] opacity-65">Gross Sales</div>
                <div className="font-mono font-bold text-sm mt-1">{formatIDR(metrics.grossSales)}</div>
              </div>
              <div className="rounded-xl bg-white/8 border border-white/10 p-3">
                <div className="text-[11px] text-amber-300">− Total Discounts</div>
                <div className="font-mono font-bold text-sm mt-1 text-amber-300">
                  -{formatIDR(metrics.totalDiscounts)}
                </div>
              </div>
              <div className="rounded-xl bg-white/10 border border-white/15 p-3">
                <div className="text-[11px] opacity-80">= Net Sales</div>
                <div className="font-mono font-bold text-sm mt-1">{formatIDR(metrics.netSales)}</div>
              </div>
              <div className="rounded-xl bg-white/8 border border-white/10 p-3">
                <div className="text-[11px] text-amber-300">− COGS Resep</div>
                <div className="font-mono font-bold text-sm mt-1 text-amber-300">
                  -{formatIDR(metrics.cogs)}
                </div>
              </div>
              <div className="rounded-xl bg-white/10 border border-white/15 p-3">
                <div className="text-[11px] opacity-80">= Gross Profit</div>
                <div className="font-mono font-bold text-sm mt-1 text-emerald-300">
                  {formatIDR(metrics.grossProfit)}
                </div>
              </div>
              <div className="rounded-xl bg-white/8 border border-white/10 p-3">
                <div className="text-[11px] text-rose-300">− Point Liability</div>
                <div className="font-mono font-bold text-sm mt-1 text-rose-300">
                  -{formatIDR(metrics.loyaltyPointCosts)}
                </div>
              </div>
              <div className="rounded-xl bg-white/8 border border-white/10 p-3">
                <div className="text-[11px] text-rose-300">− Reward &amp; Merch</div>
                <div className="font-mono font-bold text-sm mt-1 text-rose-300">
                  -{formatIDR(metrics.rewardCosts + metrics.campaignCosts)}
                </div>
              </div>
              <div className="rounded-xl bg-[#EA580C] text-white p-3">
                <div className="text-[11px] font-semibold">Net Contribution</div>
                <div className="font-mono font-bold text-sm mt-1">
                  {formatIDR(metrics.contributionAfterLoyaltyAndMarketing)}
                </div>
              </div>
            </div>
          </div>

          {/* Section 11 KPI Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-1">
              <div className="text-[11px] font-mono uppercase text-neutral-500 flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-[#EA580C]" /> Koji People &amp; Konversi
              </div>
              <div className="text-2xl font-bold text-[#14261C]">
                {metrics.totalMembers} <span className="text-xs font-normal text-neutral-500">member</span>
              </div>
              <div className="text-xs text-neutral-600 flex justify-between">
                <span>Baru 30h: {metrics.newMembers30d}</span>
                <span className="font-mono font-semibold text-emerald-700">
                  Share Order: {metrics.memberConversionPct}%
                </span>
              </div>
            </div>

            <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-1">
              <div className="text-[11px] font-mono uppercase text-neutral-500 flex items-center gap-1">
                <TrendingUp className="w-3.5 h-3.5 text-[#EA580C]" /> Repeat &amp; Frekuensi
              </div>
              <div className="text-2xl font-bold text-[#14261C]">{metrics.repeatVisitPct}%</div>
              <div className="text-xs text-neutral-600 flex justify-between">
                <span>{metrics.repeatVisitMembers} repeat member</span>
                <span className="font-mono font-semibold">Avg {metrics.avgCustomerFrequency}×</span>
              </div>
            </div>

            <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-1">
              <div className="text-[11px] font-mono uppercase text-neutral-500 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-[#EA580C]" /> Member AOV vs Overall
              </div>
              <div className="text-2xl font-bold text-[#14261C]">{formatIDR(metrics.memberAov)}</div>
              <div className="text-xs text-neutral-600 flex justify-between">
                <span>All AOV: {formatIDR(metrics.overallAov)}</span>
                <span className="font-mono">Food Attach: {metrics.foodAttachRatePct}%</span>
              </div>
            </div>

            <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-1">
              <div className="text-[11px] font-mono uppercase text-neutral-500 flex items-center gap-1">
                <Award className="w-3.5 h-3.5 text-[#EA580C]" /> Full Circle &amp; Referral
              </div>
              <div className="text-2xl font-bold text-[#14261C]">
                {metrics.fullCircleCompletions}{' '}
                <span className="text-xs font-normal text-neutral-500">Full Circle</span>
              </div>
              <div className="text-xs text-neutral-600 flex justify-between">
                <span>Ref Qualified: {metrics.referralQualifiedCount}/{metrics.referralAttributedCount}</span>
                <span className="font-mono font-semibold text-emerald-700">
                  {metrics.referralConversionPct}%
                </span>
              </div>
            </div>
          </div>

          {/* Pass Performance + Daypart Sales + Point Liability */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
              <h3 className="font-bold text-sm m-0 text-[#14261C]">
                Performa 3 Habit Pass &amp; Utilisasi Budget
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {metrics.passSummary.map((ps) => {
                  const asset = HABIT_PASS_ASSETS[ps.id];
                  const pct = ps.budgetCapIdr > 0 ? Math.min(100, Math.round((ps.budgetUsedIdr / ps.budgetCapIdr) * 100)) : 0;
                  return (
                    <div key={ps.id} className="rounded-xl border border-neutral-200 p-3.5 space-y-2">
                      <img src={asset.logoLockup} alt={ps.name} className="h-6 object-contain" />
                      <div className="grid grid-cols-2 gap-1 text-xs">
                        <div>
                          <div className="text-[11px] text-neutral-500">Qualifying Visits</div>
                          <div className="font-mono font-bold text-base">{ps.visitsCount}</div>
                        </div>
                        <div>
                          <div className="text-[11px] text-neutral-500">Siklus Selesai</div>
                          <div className="font-mono font-bold text-base text-emerald-700">
                            {ps.completionsCount} ({ps.completionRatePct}%)
                          </div>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] font-mono text-neutral-500">
                          <span>Budget Terpakai</span>
                          <span>{pct}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-neutral-100 overflow-hidden">
                          <div className="h-full bg-[#EA580C]" style={{ width: `${pct}%` }} />
                        </div>
                        <div className="text-[11px] font-mono text-neutral-500">
                          {formatIDR(ps.budgetUsedIdr)} / {formatIDR(ps.budgetCapIdr)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
              <h3 className="font-bold text-sm m-0 text-[#14261C]">
                Daypart Sales &amp; Point Liability
              </h3>
              <div className="space-y-2 text-xs">
                {Object.values(metrics.daypartSales).map((dp) => (
                  <div key={dp.label} className="flex items-center justify-between py-1 border-b border-neutral-100">
                    <span className="text-neutral-700">{dp.label}</span>
                    <span className="font-mono font-semibold">
                      {dp.orders}× · {formatIDR(dp.sales)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="rounded-xl bg-[#F7F6F2] border border-neutral-200 p-3 space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-neutral-600">Outstanding Point Liability</span>
                  <span className="font-mono font-bold text-[#14261C]">
                    {metrics.pointLiabilityPoints} pt ({formatIDR(metrics.pointLiabilityIdr)})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-600">Voucher Redemption Rate</span>
                  <span className="font-mono font-bold text-emerald-700">
                    {metrics.vouchersSettled}/{metrics.vouchersIssued} ({metrics.voucherRedemptionRatePct}%)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-600">Daypart Bundle Orders</span>
                  <span className="font-mono font-semibold">
                    {metrics.bundleOrdersCount}× ({formatIDR(metrics.bundleRevenue)})
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 2: HABIT PASSES, DAYPART BUNDLES & PROFIT GUARDRAILS        */}
      {/* =================================================================== */}
      {subTab === 'campaigns' && (
        <div className="space-y-6">
          {/* 3 Habit Pass Campaigns */}
          <div className="space-y-3">
            <h2 className="font-bold text-base m-0 text-[#14261C]">
              Konfigurasi 3 Automated Habit Pass Campaigns
            </h2>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {(campDrafts.length > 0 ? campDrafts : DEFAULT_HABIT_CAMPAIGNS).map((camp, idx) => (
                <div key={camp.id} className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-[#14261C]">{camp.name}</div>
                      <div className="text-[11px] text-neutral-500">v{camp.version} · {camp.scheduleLabel}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setCampDrafts((prev) =>
                          prev.map((c, i) => (i === idx ? { ...c, paused: !c.paused } : c))
                        )
                      }
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                        camp.paused
                          ? 'bg-amber-100 text-amber-900 border border-amber-300'
                          : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                      }`}
                    >
                      {camp.paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                      {camp.paused ? 'Paused' : 'Aktif'}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-500 mb-0.5">
                        Jam Mulai (WIB)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={23}
                        value={camp.startHour}
                        onChange={(e) =>
                          setCampDrafts((prev) =>
                            prev.map((c, i) =>
                              i === idx ? { ...c, startHour: Number(e.target.value) || 0 } : c
                            )
                          )
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-500 mb-0.5">
                        Jam Selesai (WIB)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={24}
                        value={camp.endHour}
                        onChange={(e) =>
                          setCampDrafts((prev) =>
                            prev.map((c, i) =>
                              i === idx ? { ...c, endHour: Number(e.target.value) || 1 } : c
                            )
                          )
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-500 mb-0.5">
                        Min Spend Bersih (IDR)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={camp.minSpendIdr}
                        onChange={(e) =>
                          setCampDrafts((prev) =>
                            prev.map((c, i) =>
                              i === idx ? { ...c, minSpendIdr: Number(e.target.value) || 0 } : c
                            )
                          )
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-500 mb-0.5">
                        Qualifying Visits
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={camp.requiredVisits}
                        onChange={(e) =>
                          setCampDrafts((prev) =>
                            prev.map((c, i) =>
                              i === idx ? { ...c, requiredVisits: Number(e.target.value) || 5 } : c
                            )
                          )
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-500 mb-0.5">
                        Reward Cost (COGS)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={camp.rewardCostIdr}
                        onChange={(e) =>
                          setCampDrafts((prev) =>
                            prev.map((c, i) =>
                              i === idx ? { ...c, rewardCostIdr: Number(e.target.value) || 0 } : c
                            )
                          )
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-500 mb-0.5">
                        Budget Cap (IDR)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={camp.budgetIdr}
                        onChange={(e) =>
                          setCampDrafts((prev) =>
                            prev.map((c, i) =>
                              i === idx ? { ...c, budgetIdr: Number(e.target.value) || 0 } : c
                            )
                          )
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 font-mono"
                      />
                    </div>
                  </div>

                  <div className="text-xs">
                    <label className="block text-[11px] font-semibold text-neutral-500 mb-0.5">
                      Judul Reward
                    </label>
                    <input
                      type="text"
                      value={camp.rewardTitle}
                      onChange={(e) =>
                        setCampDrafts((prev) =>
                          prev.map((c, i) => (i === idx ? { ...c, rewardTitle: e.target.value } : c))
                        )
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={savingCampId === camp.id}
                    onClick={() => handleSaveCampaign(camp)}
                    className="w-full py-2 rounded-lg bg-[#14261C] text-[#F7F6F2] text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {savingCampId === camp.id ? 'Menyimpan...' : `Simpan ${camp.name}`}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* 3 Daypart Combo Bundles */}
          <div className="space-y-3">
            <h2 className="font-bold text-base m-0 text-[#14261C]">
              Daypart Combos (KOPAG, DAYLIGHT &amp; AFTER DARK COMBO)
            </h2>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {(bundleDrafts.length > 0 ? bundleDrafts : DEFAULT_DAYPART_BUNDLES).map((bnd, idx) => (
                <div key={bnd.id} className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-[#14261C]">{bnd.name}</span>
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={bnd.active}
                        onChange={(e) =>
                          setBundleDrafts((prev) =>
                            prev.map((b, i) => (i === idx ? { ...b, active: e.target.checked } : b))
                          )
                        }
                        className="accent-[#14261C]"
                      />
                      Aktif
                    </label>
                  </div>
                  <div className="text-[11px] text-neutral-500">{bnd.daypartLabel}</div>
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-500 mb-0.5">
                        Harga Normal
                      </label>
                      <input
                        type="number"
                        value={bnd.regularPrice}
                        onChange={(e) =>
                          setBundleDrafts((prev) =>
                            prev.map((b, i) =>
                              i === idx ? { ...b, regularPrice: Number(e.target.value) || 0 } : b
                            )
                          )
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-500 mb-0.5">
                        Harga Combo
                      </label>
                      <input
                        type="number"
                        value={bnd.bundlePrice}
                        onChange={(e) =>
                          setBundleDrafts((prev) =>
                            prev.map((b, i) =>
                              i === idx ? { ...b, bundlePrice: Number(e.target.value) || 0 } : b
                            )
                          )
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 font-mono"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={savingBundleId === bnd.id}
                    onClick={() => handleSaveBundle(bnd)}
                    className="w-full py-2 rounded-lg bg-[#EA580C] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {savingBundleId === bnd.id ? 'Menyimpan...' : `Simpan ${bnd.name}`}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Profit Guardrail, Full Circle & Referral Config */}
          <form
            onSubmit={handleSaveGuardrailConfig}
            className="bg-white border border-neutral-200 rounded-xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
              <div>
                <h2 className="font-bold text-base m-0 text-[#14261C]">
                  Profit Guardrails, Koji Full Circle Merch &amp; Referral Control
                </h2>
                <p className="text-xs text-neutral-500 m-0 mt-0.5">
                  Melindungi gross margin, membatasi diskon maksimal, dan mengontrol inventaris merch Full Circle.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfgDraft.allowDiscountStacking}
                  onChange={(e) =>
                    setCfgDraft({ ...cfgDraft, allowDiscountStacking: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#DC2626]"
                />
                Izinkan Stacking Promo (Nonaktif = Aman)
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-4 text-xs">
              <div>
                <label className="block text-[11px] font-semibold mb-1">Min Margin Guardrail (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={cfgDraft.minMarginPct}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, minMarginPct: Number(e.target.value) || 0 })}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Max Discount / Gross (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={cfgDraft.maxDiscountPctOfGross}
                  onChange={(e) =>
                    setCfgDraft({ ...cfgDraft, maxDiscountPctOfGross: Number(e.target.value) || 0 })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Belanja per 1 Poin (IDR)</label>
                <input
                  type="number"
                  min={1000}
                  value={cfgDraft.pointsPerSpendIdr}
                  onChange={(e) =>
                    setCfgDraft({ ...cfgDraft, pointsPerSpendIdr: Number(e.target.value) || 10000 })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Unit Cost / Poin (IDR)</label>
                <input
                  type="number"
                  min={0}
                  value={cfgDraft.pointLiabilityUnitCostIdr}
                  onChange={(e) =>
                    setCfgDraft({
                      ...cfgDraft,
                      pointLiabilityUnitCostIdr: Number(e.target.value) || 0,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold mb-1">Nama Full Circle Merch</label>
                <input
                  type="text"
                  value={cfgDraft.fullCircleMerchName}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, fullCircleMerchName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Stok Merch Tersedia</label>
                <input
                  type="number"
                  min={0}
                  value={cfgDraft.fullCircleMerchStock}
                  onChange={(e) =>
                    setCfgDraft({ ...cfgDraft, fullCircleMerchStock: Number(e.target.value) || 0 })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Cost / Merch (IDR)</label>
                <input
                  type="number"
                  min={0}
                  value={cfgDraft.fullCircleMerchCostIdr}
                  onChange={(e) =>
                    setCfgDraft({ ...cfgDraft, fullCircleMerchCostIdr: Number(e.target.value) || 0 })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Budget Merch (IDR)</label>
                <input
                  type="number"
                  min={0}
                  value={cfgDraft.fullCircleMerchBudgetIdr}
                  onChange={(e) =>
                    setCfgDraft({
                      ...cfgDraft,
                      fullCircleMerchBudgetIdr: Number(e.target.value) || 0,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold mb-1">Poin Pengajak (Referrer)</label>
                <input
                  type="number"
                  min={0}
                  value={cfgDraft.referralReferrerPoints}
                  onChange={(e) =>
                    setCfgDraft({ ...cfgDraft, referralReferrerPoints: Number(e.target.value) || 0 })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Poin Teman Baru (Referee)</label>
                <input
                  type="number"
                  min={0}
                  value={cfgDraft.referralRefereePoints}
                  onChange={(e) =>
                    setCfgDraft({ ...cfgDraft, referralRefereePoints: Number(e.target.value) || 0 })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Jendela Atribusi (Hari)</label>
                <input
                  type="number"
                  min={1}
                  value={cfgDraft.referralAttributionWindowDays}
                  onChange={(e) =>
                    setCfgDraft({
                      ...cfgDraft,
                      referralAttributionWindowDays: Number(e.target.value) || 14,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Budget Referral (IDR)</label>
                <input
                  type="number"
                  min={0}
                  value={cfgDraft.referralBudgetIdr}
                  onChange={(e) =>
                    setCfgDraft({ ...cfgDraft, referralBudgetIdr: Number(e.target.value) || 0 })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 font-mono"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-neutral-200">
              <button
                type="submit"
                disabled={savingCfg}
                className="px-5 py-2.5 rounded-xl bg-[#14261C] text-[#F7F6F2] text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {savingCfg ? 'Menyimpan...' : 'Simpan Guardrails & Budget'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 3: MARKETING CAMPAIGNS (customer-facing promo cards)        */}
      {/* =================================================================== */}
      {subTab === 'marketing' && (
        <div className="space-y-4">
          <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-bold text-base m-0 text-[#14261C] flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-[#EA580C]" />
                  Marketing Campaigns Pelanggan
                </h2>
                <p className="text-[11px] text-neutral-500 m-0 mt-1">
                  Kartu promo yang tampil di My Koji, QR welcome, cart & smart pairing. Campaign aktif
                  dengan jadwal &amp; daypart yang cocok otomatis tampil ke pelanggan.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddMarketingCampaign}
                className="px-3.5 py-2 rounded-xl bg-[#EA580C] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#c2410c]"
              >
                <Plus className="w-3.5 h-3.5" />
                Campaign Baru
              </button>
            </div>
          </div>

          {mktDrafts.length === 0 && (
            <div className="bg-white border border-dashed border-neutral-300 rounded-xl p-8 text-center text-xs text-neutral-500">
              Belum ada campaign. Klik "Campaign Baru" untuk membuat promo pertama.
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {mktDrafts.map((camp) => (
              <div key={camp.id} className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <input
                      type="text"
                      maxLength={80}
                      value={camp.name}
                      onChange={(e) => updateMktDraft(camp.id, { name: e.target.value })}
                      className="w-full font-bold text-sm text-[#14261C] bg-transparent border-0 p-0 focus:outline-none focus:ring-0 border-b border-transparent focus:border-[#EA580C]"
                    />
                    <div className="text-[11px] text-neutral-500 font-mono mt-1">{camp.id}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleMarketingCampaign(camp)}
                    disabled={savingMktId === camp.id}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0 ${
                      camp.active
                        ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                        : 'bg-neutral-100 text-neutral-600 border border-neutral-300'
                    }`}
                  >
                    {camp.active ? <CheckCircle2 className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                    {camp.active ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div>
                    <label className="block text-[11px] font-semibold text-neutral-500 mb-0.5">Badge</label>
                    <input
                      type="text"
                      maxLength={40}
                      value={camp.badge}
                      onChange={(e) => updateMktDraft(camp.id, { badge: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-neutral-500 mb-0.5">Bundle ID (opsional)</label>
                    <input
                      type="text"
                      maxLength={64}
                      value={camp.bundleId}
                      onChange={(e) => updateMktDraft(camp.id, { bundleId: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-500 mb-0.5">Headline</label>
                  <input
                    type="text"
                    maxLength={140}
                    value={camp.headline}
                    onChange={(e) => updateMktDraft(camp.id, { headline: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-500 mb-0.5">Subheadline</label>
                  <textarea
                    maxLength={200}
                    rows={2}
                    value={camp.subheadline}
                    onChange={(e) => updateMktDraft(camp.id, { subheadline: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs resize-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-500 mb-0.5">Offer Text</label>
                  <input
                    type="text"
                    maxLength={200}
                    value={camp.offerText}
                    onChange={(e) => updateMktDraft(camp.id, { offerText: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div>
                    <label className="block text-[11px] font-semibold text-neutral-500 mb-0.5">Mulai</label>
                    <input
                      type="datetime-local"
                      value={toDatetimeLocal(camp.startAtMs)}
                      onChange={(e) =>
                        updateMktDraft(camp.id, { startAtMs: fromDatetimeLocal(e.target.value, camp.startAtMs) })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-neutral-500 mb-0.5">Selesai</label>
                    <input
                      type="datetime-local"
                      value={toDatetimeLocal(camp.endAtMs)}
                      onChange={(e) =>
                        updateMktDraft(camp.id, { endAtMs: fromDatetimeLocal(e.target.value, camp.endAtMs) })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div>
                    <label className="block text-[11px] font-semibold text-neutral-500 mb-0.5">Target Audiens</label>
                    <select
                      value={camp.targetAudience}
                      onChange={(e) =>
                        updateMktDraft(camp.id, { targetAudience: e.target.value as MarketingCampaign['targetAudience'] })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200"
                    >
                      <option value="all">Semua</option>
                      <option value="guest">Guest</option>
                      <option value="member">Member</option>
                      <option value="morning">Morning</option>
                      <option value="daylight">Daylight</option>
                      <option value="afterdark">After Dark</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-neutral-500 mb-0.5">Daypart</label>
                    <select
                      value={camp.daypartTag}
                      onChange={(e) =>
                        updateMktDraft(camp.id, { daypartTag: e.target.value as MarketingCampaign['daypartTag'] })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200"
                    >
                      <option value="all">Semua hari</option>
                      <option value="morning">Morning (07-12)</option>
                      <option value="daylight">Daylight (12-17)</option>
                      <option value="afterdark">After Dark (17-22)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-500 mb-0.5">
                    Produk Rekomendasi (dipisah koma, max 30)
                  </label>
                  <input
                    type="text"
                    value={camp.recommendedProductIds.join(', ')}
                    onChange={(e) =>
                      updateMktDraft(camp.id, {
                        recommendedProductIds: e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    placeholder="ice-kopi-susu-koji, matcha-latte"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 font-mono text-[11px]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-500 mb-0.5">
                    Produk Smart Pairing (dipisah koma, max 30)
                  </label>
                  <input
                    type="text"
                    value={camp.smartPairingProductIds.join(', ')}
                    onChange={(e) =>
                      updateMktDraft(camp.id, {
                        smartPairingProductIds: e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    placeholder="choco-roll, donat"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 font-mono text-[11px]"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-200">
                  <button
                    type="button"
                    onClick={() => handleDeleteMarketingCampaign(camp)}
                    disabled={savingMktId === camp.id}
                    className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer hover:bg-rose-50 disabled:opacity-50"
                  >
                    <Trash2 className="w-3 h-3" />
                    Hapus
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveMarketingCampaign(camp)}
                    disabled={savingMktId === camp.id}
                    className="px-4 py-1.5 rounded-lg bg-[#14261C] text-[#F7F6F2] text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {savingMktId === camp.id ? (
                      <RefreshCw className="w-3 h-3 animate-spin" />
                    ) : (
                      <Send className="w-3 h-3" />
                    )}
                    {savingMktId === camp.id ? 'Menyimpan...' : 'Simpan Campaign'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 4: CRM 11 SEGMENTS & 8 AUTOMATION RULES                     */}
      {/* =================================================================== */}
      {subTab === 'crm' && (
        <div className="space-y-6">
          {/* 11 Segments Selector */}
          <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-bold text-base m-0 text-[#14261C]">
                  11 Segmen Perilaku Member Koji People
                </h2>
                <p className="text-xs text-neutral-500 m-0">
                  Klik segmen untuk melihat daftar member dan menjalankan dispatch CRM yang menghormati opt-out, consent &amp; frequency cap.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
              {CRM_SEGMENT_DEFINITIONS.map((seg) => {
                const count = segmentMap.bySegment[seg.id]?.length || 0;
                const active = selectedSegment === seg.id;
                return (
                  <button
                    key={seg.id}
                    type="button"
                    onClick={() => setSelectedSegment(seg.id)}
                    className={`text-left rounded-xl border p-3 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#14261C] text-[#F7F6F2] border-[#14261C]'
                        : 'bg-[#F7F6F2] border-neutral-200 hover:border-[#14261C]/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-bold text-xs truncate">{seg.label}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-mono text-[11px] font-bold ${
                          active ? 'bg-[#EA580C] text-white' : 'bg-white text-[#14261C]'
                        }`}
                      >
                        {count}
                      </span>
                    </div>
                    <div className={`text-[11px] mt-1 line-clamp-2 ${active ? 'text-[#F7F6F2]/75' : 'text-neutral-600'}`}>
                      {seg.description}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Segment Drilldown + Batch Dispatch */}
            <div className="rounded-xl border border-neutral-200 p-4 space-y-3 bg-neutral-50/70">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs font-bold text-[#14261C]">
                  Member di Segmen:{' '}
                  <span className="text-[#EA580C]">
                    {CRM_SEGMENT_DEFINITIONS.find((s) => s.id === selectedSegment)?.label}
                  </span>{' '}
                  ({segmentMap.bySegment[selectedSegment]?.length || 0})
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={crmDispatchRuleId}
                    onChange={(e) =>
                      setCrmDispatchRuleId(e.target.value as CrmAutomationRule['id'])
                    }
                    className="px-3 py-1.5 rounded-lg border border-neutral-300 bg-white text-xs"
                  >
                    {(crmAutomations.length > 0 ? crmAutomations : DEFAULT_CRM_AUTOMATIONS).map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} (Cap {r.frequencyCapDays}h)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={dispatchingCrm}
                    onClick={handleRunCrmBatch}
                    className="px-3.5 py-1.5 rounded-lg bg-[#EA580C] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {dispatchingCrm ? 'Mengirim...' : 'Jalankan Dispatch Batch CRM'}
                  </button>
                </div>
              </div>

              {(segmentMap.bySegment[selectedSegment]?.length || 0) === 0 ? (
                <div className="text-xs text-neutral-500 py-3">
                  Belum ada member yang masuk kriteria segmen ini.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {segmentMap.bySegment[selectedSegment].slice(0, 12).map((m) => {
                    const bal = getMemberBalances(m);
                    return (
                      <div key={m.id} className="bg-white border border-neutral-200 rounded-lg p-2.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold truncate">{m.name}</span>
                          <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[#14261C] text-[#F7F6F2]">
                            {m.memberCode}
                          </span>
                        </div>
                        <div className="text-[11px] text-neutral-500 mt-1 flex items-center justify-between">
                          <span>{bal.spendablePoints} pt · {m.tier}</span>
                          <span>
                            {m.optedOut
                              ? 'Opt-Out ✕'
                              : m.marketingConsent === false
                              ? 'No Consent'
                              : 'Consent OK ✓'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* 8 Automation Rules & Recent CRM Dispatch Logs */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
              <h3 className="font-bold text-sm m-0 text-[#14261C]">
                8 Aturan Automasi Lifecycle CRM
              </h3>
              <div className="divide-y divide-neutral-200">
                {(crmAutomations.length > 0 ? crmAutomations : DEFAULT_CRM_AUTOMATIONS).map((rule) => (
                  <div key={rule.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                    <div className="space-y-0.5">
                      <div className="font-bold text-[#14261C]">{rule.name}</div>
                      <div className="text-[11px] text-neutral-500">{rule.triggerLabel}</div>
                      <div className="text-[11px] font-mono text-neutral-400">
                        Frequency Cap: {rule.frequencyCapDays} hari · Suppress Opt-Out &amp; No-Consent
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleCrmRule(rule)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer shrink-0 ${
                        rule.enabled
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-neutral-100 text-neutral-600 border border-neutral-200'
                      }`}
                    >
                      {rule.enabled ? 'Aktif' : 'Nonaktif'}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
              <h3 className="font-bold text-sm m-0 text-[#14261C]">
                Log Dispatch &amp; Suppression CRM ({crmLogs.length})
              </h3>
              {crmLogs.length === 0 ? (
                <div className="text-xs text-neutral-500 py-6 text-center">
                  Belum ada log pengiriman CRM.
                </div>
              ) : (
                <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                  {crmLogs.slice(0, 30).map((log) => (
                    <div key={log.id} className="rounded-lg border border-neutral-200 p-2.5 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold">{log.memberName}</span>
                        <span
                          className={`text-[11px] font-mono px-2 py-0.5 rounded ${
                            log.status === 'dispatched'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {log.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-neutral-600">{log.messagePreview}</div>
                      <div className="text-[11px] font-mono text-neutral-400">
                        {log.trigger} · {log.segment} · {formatKojiDateTime(log.createdAt)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 4: EXCEPTIONS QUEUE, FULL CIRCLE MERCH, LEDGER & AUDIT      */}
      {/* =================================================================== */}
      {subTab === 'ledger' && (
        <div className="space-y-6">
          {/* Controlled Exceptions Queue */}
          <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-bold text-base m-0 text-[#14261C] flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-[#EA580C]" />
                  Antrean Persetujuan Controlled Exception ("Lupa Scan QR")
                </h2>
                <p className="text-xs text-neutral-500 m-0">
                  Kasir mengajukan exception untuk order tamu yang lupa scan QR; hanya Owner/Manager yang dapat menyetujui dan mengkreditkan poin + Habit Visit.
                </p>
              </div>
            </div>

            {memberExceptions.length === 0 ? (
              <div className="text-xs text-neutral-500 py-4">
                Tidak ada pengajuan exception saat ini.
              </div>
            ) : (
              <div className="divide-y divide-neutral-200">
                {memberExceptions.map((exc) => (
                  <div key={exc.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="space-y-1 min-w-[240px]">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold">{exc.orderNumber}</span>
                        <span>→</span>
                        <span className="font-bold text-[#14261C]">
                          {exc.memberName} ({exc.memberCode})
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold uppercase ${
                            exc.status === 'pending'
                              ? 'bg-amber-100 text-amber-900'
                              : exc.status === 'approved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {exc.status}
                        </span>
                      </div>
                      <div className="text-neutral-600">
                        {formatIDR(exc.orderTotal)} ({exc.orderChannel}) · Diajukan: {exc.requestedByEmail}
                      </div>
                      <div className="text-[11px] text-neutral-500">Alasan: {exc.reason}</div>
                    </div>

                    {exc.status === 'pending' ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={reviewNotes[exc.id] || ''}
                          onChange={(e) =>
                            setReviewNotes((prev) => ({ ...prev, [exc.id]: e.target.value }))
                          }
                          placeholder="Catatan persetujuan..."
                          className="px-2.5 py-1.5 rounded-lg border border-neutral-300 text-xs w-44"
                        />
                        <button
                          type="button"
                          disabled={busyExceptionId === exc.id}
                          onClick={() => handleResolveException(exc, true)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Setujui
                        </button>
                        <button
                          type="button"
                          disabled={busyExceptionId === exc.id}
                          onClick={() => handleResolveException(exc, false)}
                          className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Tolak
                        </button>
                      </div>
                    ) : (
                      <div className="text-[11px] font-mono text-neutral-500">
                        Oleh {exc.reviewedByEmail} · {exc.reviewNote}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Full Circle Merch Fulfillment */}
          <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-base m-0 text-[#14261C] flex items-center gap-2">
                <Gift className="w-4 h-4 text-[#EA580C]" />
                Klaim Koji Full Circle &amp; Penyerahan Merchandise ({fullCircleClaims.length})
              </h2>
              <span className="text-xs font-mono text-neutral-600">
                Stok Merch: {growthConfig.fullCircleMerchStock} pcs
              </span>
            </div>
            {fullCircleClaims.length === 0 ? (
              <div className="text-xs text-neutral-500 py-3">Belum ada klaim Full Circle.</div>
            ) : (
              <div className="divide-y divide-neutral-200">
                {fullCircleClaims.map((cl) => (
                  <div key={cl.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-bold">
                        {cl.memberName} ({cl.memberCode}) · Siklus #{cl.cycleNumber}
                      </div>
                      <div className="text-neutral-500">
                        Merch: {cl.merchName} · Biaya Reward: {formatIDR(cl.totalRewardCostIdr)}
                      </div>
                    </div>
                    {cl.merchFulfilled ? (
                      <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                        Merch Diserahkan ✓
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={busyClaimId === cl.id}
                        onClick={() => handleMarkMerchFulfilled(cl)}
                        className="px-3 py-1.5 rounded-lg bg-[#14261C] text-[#F7F6F2] font-bold text-[11px] cursor-pointer disabled:opacity-50"
                      >
                        Tandai Merch Diserahkan
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Point Ledger & Audit Logs */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-sm m-0 text-[#14261C] flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-[#EA580C]" />
                  Immutable Point Ledger ({pointLedger.length})
                </h3>
                <input
                  type="text"
                  value={ledgerSearch}
                  onChange={(e) => setLedgerSearch(e.target.value)}
                  placeholder="Cari order / tipe..."
                  className="px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs w-40"
                />
              </div>
              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {filteredLedger.map((entry) => (
                  <div key={entry.id} className="rounded-lg border border-neutral-200 p-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold uppercase text-[11px]">{entry.type}</span>
                      <span
                        className={`font-mono font-bold ${
                          entry.pointsDelta >= 0 ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {entry.pointsDelta >= 0 ? `+${entry.pointsDelta}` : entry.pointsDelta} pt
                        {entry.reservedDelta !== 0 ? ` (Res ${entry.reservedDelta > 0 ? `+${entry.reservedDelta}` : entry.reservedDelta})` : ''}
                      </span>
                    </div>
                    <div className="text-[11px] text-neutral-700 mt-0.5">{entry.note}</div>
                    <div className="text-[11px] font-mono text-neutral-400 mt-0.5">
                      {entry.orderNumber || entry.memberId} · {entry.actorEmail} ·{' '}
                      {formatKojiDateTime(entry.createdAt)}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
              <h3 className="font-bold text-sm m-0 text-[#14261C] flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-[#EA580C]" />
                Immutable Security &amp; Guardrail Audit Log ({auditLogs.length})
              </h3>
              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {auditLogs.slice(0, 50).map((log) => (
                  <div key={log.id} className="rounded-lg border border-neutral-200 p-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-[11px]">{log.action}</span>
                      <span
                        className={`text-[11px] font-mono px-2 py-0.5 rounded uppercase ${
                          log.severity === 'alert'
                            ? 'bg-red-100 text-red-800'
                            : log.severity === 'warning'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-sky-100 text-sky-900'
                        }`}
                      >
                        {log.severity}
                      </span>
                    </div>
                    <div className="text-[11px] text-neutral-700 mt-0.5">{log.summary}</div>
                    <div className="text-[11px] font-mono text-neutral-400 mt-0.5">
                      {log.actorEmail} · {formatKojiDateTime(log.createdAt)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
