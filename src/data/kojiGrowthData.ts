import { OFFICIAL_ASSETS } from './kojiData';
import type { OrderChannel } from './kojiOpsData';

export type QrEntryType = 'public' | 'wifi' | 'table' | 'campaign';
export type QrEntryDestination = 'welcome' | 'catalog' | 'bundle' | 'wifi' | 'member' | 'menu3d';

export interface QrEntry {
  id: string;
  slug: string;
  qrType: QrEntryType;
  title: string;
  subtitle: string;
  branchId: string;
  zone: string;
  tableCode: string;
  campaignId: string;
  source: string;
  destinationTab: QrEntryDestination;
  active: boolean;
  updatedAt?: unknown;
}

export const DEFAULT_QR_ENTRIES: QrEntry[] = [
  {
    id: 'qr-main-welcome',
    slug: 'welcome',
    qrType: 'public',
    title: 'Welcome Gate KOJI',
    subtitle: 'Menu digital, Wi-Fi & My Koji rewards',
    branchId: 'koji-malang-griya',
    zone: 'Entrance',
    tableCode: '',
    campaignId: '',
    source: 'gate',
    destinationTab: 'welcome',
    active: true,
  },
  {
    id: 'qr-wifi-card',
    slug: 'wifi',
    qrType: 'wifi',
    title: 'Wi-Fi Tent Card',
    subtitle: 'Hubungkan Wi-Fi & pesan langsung dari meja',
    branchId: 'koji-malang-griya',
    zone: 'Indoor AC',
    tableCode: '',
    campaignId: '',
    source: 'wifi_tent',
    destinationTab: 'wifi',
    active: true,
  },
];

export type GrowthEventType =
  | 'qr_scan'
  | 'menu_view'
  | 'product_view'
  | 'add_to_cart'
  | 'checkout_start'
  | 'order_created'
  | 'order_paid'
  | 'member_signup'
  | 'wifi_connect'
  | 'wifi_access'
  | 'service_request'
  | 'review_click'
  | 'campaign_click'
  | 'share_ugc';

export type TableServiceRequestType =
  | 'water'
  | 'tissue'
  | 'sugar'
  | 'cutlery'
  | 'barista'
  | 'bill'
  | 'cleaning'
  | 'assistance'
  | 'facility';

export interface TableServiceOption {
  type: TableServiceRequestType;
  label: string;
  description: string;
}

export const TABLE_SERVICE_OPTIONS: TableServiceOption[] = [
  { type: 'water', label: 'Air Minum', description: 'Minta air dingin atau hangat ke meja.' },
  { type: 'tissue', label: 'Tisu', description: 'Tambahan tisu kering atau tisu basah.' },
  { type: 'sugar', label: 'Gula / Sedotan', description: 'Sachet gula cair, sedotan, atau pengaduk.' },
  { type: 'cutlery', label: 'Alat Makan', description: 'Sendok, garpu, atau piring kecil tambahan.' },
  { type: 'barista', label: 'Panggil Barista', description: 'Konsultasi menu, beans, atau rekomendasi.' },
  { type: 'bill', label: 'Minta Bill', description: 'Siapkan struk atau QRIS di meja.' },
  { type: 'cleaning', label: 'Bersihkan Meja', description: 'Angkat gelas kosong atau rapikan meja.' },
  { type: 'assistance', label: 'Bantuan Umum', description: 'Ada kebutuhan lain di mejamu.' },
  { type: 'facility', label: 'Lapor Fasilitas', description: 'Stopkontak, AC, atau kendala Wi-Fi.' },
];

export interface TableServiceRequest {
  id: string;
  branchId: string;
  tableCode: string;
  tableLabel?: string;
  tableArea?: string;
  requestType: TableServiceRequestType;
  label: string;
  note?: string;
  customerName?: string;
  status: 'pending' | 'acknowledged' | 'in_progress' | 'completed' | 'cancelled';
  handledBy?: string;
  handledByEmail?: string;
  cancelReason?: string;
  createdAt: unknown;
  updatedAt?: unknown;
}

export interface MarketingCampaign {
  id: string;
  name: string;
  title?: string;
  headline: string;
  subheadline: string;
  subtitle?: string;
  badge: string;
  ctaLabel?: string;
  offerText: string;
  daypartTag?: string;
  targetAudience?: string;
  targetTab?: QrEntryDestination;
  branchId: string;
  bundleId: string;
  qrSlug: string;
  source: string;
  recommendedProductIds: string[];
  smartPairingProductIds: string[];
  active: boolean;
  startAt?: unknown;
  endAt?: unknown;
  startAtMs: number;
  endAtMs: number;
}

export const DEFAULT_MARKETING_CAMPAIGNS: MarketingCampaign[] = [
  {
    id: 'camp-kopag',
    name: 'Kopag Morning Break',
    title: 'Kopag Morning Break',
    headline: 'Kopag Morning Break',
    subheadline: 'Mulai hari dari Rp 25.000 pukul 07.00–12.00',
    subtitle: 'Mulai hari dari Rp 25.000 pukul 07.00–12.00',
    badge: 'Pagi',
    ctaLabel: 'Lihat Paket',
    offerText: 'Hemat hingga 20%',
    daypartTag: 'kopag',
    targetTab: 'bundle',
    branchId: 'koji-malang-griya',
    bundleId: 'bundle-kopag',
    qrSlug: 'welcome',
    source: 'campaign_kopag',
    recommendedProductIds: ['prod-orochi', 'prod-americano'],
    smartPairingProductIds: ['prod-chicken-katsu'],
    active: true,
    startAtMs: 0,
    endAtMs: 0,
  },
  {
    id: 'camp-daylight',
    name: 'Daylight Focus Combo',
    title: 'Daylight Focus Combo',
    headline: 'Daylight Focus Combo',
    subheadline: 'Teman nugas siang lebih hemat di Griya Shanta',
    subtitle: 'Teman nugas siang lebih hemat di Griya Shanta',
    badge: 'Daylight',
    ctaLabel: 'Pesan Sekarang',
    offerText: 'Combo siang mulai Rp 52.000',
    daypartTag: 'daylight',
    targetTab: 'catalog',
    branchId: 'koji-malang-griya',
    bundleId: 'bundle-daylight',
    qrSlug: 'welcome',
    source: 'campaign_daylight',
    recommendedProductIds: ['prod-dawn-whisper', 'prod-matcha-miracle'],
    smartPairingProductIds: ['prod-chicken-katsu'],
    active: true,
    startAtMs: 0,
    endAtMs: 0,
  },
];

export type HabitPassId = 'kopag-pass' | 'daylight-pass' | 'afterdark-pass';

export interface HabitPassAsset {
  id: HabitPassId;
  coverImage: string;
  stampCardImage: string;
  cardArt: string;
  logoLockup: string;
  accent: string;
  accentHex: string;
}

export const HABIT_PASS_ASSETS: Record<HabitPassId, HabitPassAsset> = {
  'kopag-pass': {
    id: 'kopag-pass',
    coverImage: OFFICIAL_ASSETS.kopagCover,
    stampCardImage: OFFICIAL_ASSETS.kopagCover,
    cardArt: OFFICIAL_ASSETS.kopagCover,
    logoLockup: OFFICIAL_ASSETS.kopagCover,
    accent: '#E8751A',
    accentHex: '#E8751A',
  },
  'daylight-pass': {
    id: 'daylight-pass',
    coverImage: OFFICIAL_ASSETS.daylightCover,
    stampCardImage: OFFICIAL_ASSETS.daylightCover,
    cardArt: OFFICIAL_ASSETS.daylightCover,
    logoLockup: OFFICIAL_ASSETS.daylightCover,
    accent: '#2E6F40',
    accentHex: '#2E6F40',
  },
  'afterdark-pass': {
    id: 'afterdark-pass',
    coverImage: OFFICIAL_ASSETS.afterdarkCover,
    stampCardImage: OFFICIAL_ASSETS.afterdarkCover,
    cardArt: OFFICIAL_ASSETS.afterdarkCover,
    logoLockup: OFFICIAL_ASSETS.afterdarkCover,
    accent: '#132217',
    accentHex: '#132217',
  },
};

export interface HabitPassCampaign {
  id: HabitPassId;
  name: string;
  tagline: string;
  windowLabel: string;
  scheduleLabel?: string;
  startHour: number;
  endHour: number;
  requiredVisits: number;
  minSpendIdr: number;
  rewardId?: string;
  rewardTitle: string;
  rewardValueIdr: number;
  rewardCostIdr: number;
  rewardMaxDiscountIdr: number;
  rewardProductIds?: string[];
  excludedProductIds?: string[];
  eligibleChannels: OrderChannel[];
  budgetCapIdr: number;
  budgetIdr: number;
  spentBudgetIdr: number;
  version: number;
  paused?: boolean;
  active: boolean;
}

export const DEFAULT_HABIT_CAMPAIGNS: HabitPassCampaign[] = [
  {
    id: 'kopag-pass',
    name: 'Kopag Pass',
    tagline: 'Awali pagi dengan seduhan hangat',
    windowLabel: '07.00 – 12.00',
    scheduleLabel: '07.00 – 12.00 WIB',
    startHour: 7,
    endHour: 12,
    requiredVisits: 5,
    minSpendIdr: 25000,
    rewardId: 'rw-kopag-free',
    rewardTitle: 'Gratis 1 Kopi Susu Signature',
    rewardValueIdr: 24000,
    rewardCostIdr: 9500,
    rewardMaxDiscountIdr: 26000,
    rewardProductIds: ['prod-orochi', 'prod-dawn-whisper'],
    excludedProductIds: [],
    eligibleChannels: ['Dine In QR', 'POS Kasir', 'Takeaway'],
    budgetCapIdr: 1500000,
    budgetIdr: 1500000,
    spentBudgetIdr: 0,
    version: 1,
    paused: false,
    active: true,
  },
  {
    id: 'daylight-pass',
    name: 'Daylight Pass',
    tagline: 'Teman produktif siang hingga sore',
    windowLabel: '12.00 – 17.00',
    scheduleLabel: '12.00 – 17.00 WIB',
    startHour: 12,
    endHour: 17,
    requiredVisits: 5,
    minSpendIdr: 30000,
    rewardId: 'rw-daylight-free',
    rewardTitle: 'Gratis 1 Non-Coffee / Tea',
    rewardValueIdr: 26000,
    rewardCostIdr: 10500,
    rewardMaxDiscountIdr: 28000,
    rewardProductIds: ['prod-matcha-miracle', 'prod-choco-berry'],
    excludedProductIds: [],
    eligibleChannels: ['Dine In QR', 'POS Kasir', 'Takeaway'],
    budgetCapIdr: 1500000,
    budgetIdr: 1500000,
    spentBudgetIdr: 0,
    version: 1,
    paused: false,
    active: true,
  },
  {
    id: 'afterdark-pass',
    name: 'After Dark Pass',
    tagline: 'Sesi santai malam hari di KOJI',
    windowLabel: '17.00 – 22.00',
    scheduleLabel: '17.00 – 22.00 WIB',
    startHour: 17,
    endHour: 22,
    requiredVisits: 5,
    minSpendIdr: 30000,
    rewardId: 'rw-afterdark-25k',
    rewardTitle: 'Voucher Rp 25.000 Dine In',
    rewardValueIdr: 25000,
    rewardCostIdr: 10000,
    rewardMaxDiscountIdr: 25000,
    rewardProductIds: [],
    excludedProductIds: [],
    eligibleChannels: ['Dine In QR', 'POS Kasir'],
    budgetCapIdr: 1500000,
    budgetIdr: 1500000,
    spentBudgetIdr: 0,
    version: 1,
    paused: false,
    active: true,
  },
];

export interface DaypartBundle {
  id: string;
  name: string;
  description: string;
  daypartLabel: string;
  campaignId?: string;
  startHour: number;
  endHour: number;
  bundlePriceIdr: number;
  bundlePrice: number;
  normalPriceIdr: number;
  regularPrice: number;
  discountCap: number;
  minMarginPct: number;
  version: number;
  channels: OrderChannel[];
  productIds: string[];
  active: boolean;
}

export const DEFAULT_DAYPART_BUNDLES: DaypartBundle[] = [
  {
    id: 'bundle-kopag',
    name: 'Kopag Morning Duo',
    description: '2 kopi pagi hemat sebelum jam 12.00.',
    daypartLabel: '07.00 – 12.00 WIB',
    campaignId: 'camp-kopag',
    startHour: 7,
    endHour: 12,
    bundlePriceIdr: 40000,
    bundlePrice: 40000,
    normalPriceIdr: 50000,
    regularPrice: 50000,
    discountCap: 15000,
    minMarginPct: 25,
    version: 1,
    channels: ['Dine In QR', 'POS Kasir', 'Takeaway'],
    productIds: ['prod-orochi', 'prod-americano'],
    active: true,
  },
  {
    id: 'bundle-daylight',
    name: 'Daylight Focus Pack',
    description: 'Minuman dingin + Chicken Katsu Bowl untuk sesi siang.',
    daypartLabel: '12.00 – 17.00 WIB',
    campaignId: 'camp-daylight',
    startHour: 12,
    endHour: 17,
    bundlePriceIdr: 52000,
    bundlePrice: 52000,
    normalPriceIdr: 61000,
    regularPrice: 61000,
    discountCap: 18000,
    minMarginPct: 25,
    version: 1,
    channels: ['Dine In QR', 'POS Kasir', 'Takeaway'],
    productIds: ['prod-dawn-whisper', 'prod-chicken-katsu'],
    active: true,
  },
];

export interface GrowthGuardrailConfig {
  pointsPerSpendIdr: number;
  minPointsPositiveTx: number;
  pointLiabilityUnitCostIdr: number;
  maxDiscountPercent: number;
  maxDiscountPctOfGross: number;
  minMarginPct: number;
  maxDailyHabitStampsPerMember: number;
  referralBonusInviterPoints: number;
  referralBonusInviteePoints: number;
  referralReferrerPoints: number;
  referralRefereePoints: number;
  referralMinSpendIdr: number;
  referralMaxPerMember: number;
  referralAttributionWindowDays: number;
  referralBudgetIdr: number;
  referralSpentIdr: number;
  fullCircleBonusPoints: number;
  fullCircleExpiryDays: number;
  fullCircleMenuRewardTitle: string;
  fullCircleMenuRewardProductIds: string[];
  fullCircleMenuDiscountIdr: number;
  fullCircleMenuCostIdr: number;
  fullCircleMerchName: string;
  fullCircleMerchStock: number;
  fullCircleMerchCostIdr: number;
  fullCircleMerchBudgetIdr: number;
  fullCircleMerchSpentIdr: number;
  monthlyPromoBudgetCapIdr: number;
  monthlyLoyaltyBudgetIdr: number;
  excludedProductIds?: string[];
  allowStackingBundleAndTier: boolean;
  allowDiscountStacking: boolean;
}

export const DEFAULT_GROWTH_CONFIG: GrowthGuardrailConfig = {
  pointsPerSpendIdr: 5000,
  minPointsPositiveTx: 1,
  pointLiabilityUnitCostIdr: 250,
  maxDiscountPercent: 35,
  maxDiscountPctOfGross: 35,
  minMarginPct: 20,
  maxDailyHabitStampsPerMember: 1,
  referralBonusInviterPoints: 15,
  referralBonusInviteePoints: 10,
  referralReferrerPoints: 15,
  referralRefereePoints: 10,
  referralMinSpendIdr: 25000,
  referralMaxPerMember: 20,
  referralAttributionWindowDays: 14,
  referralBudgetIdr: 1000000,
  referralSpentIdr: 0,
  fullCircleBonusPoints: 50,
  fullCircleExpiryDays: 30,
  fullCircleMenuRewardTitle: 'Gratis 1 Menu Signature KOJI',
  fullCircleMenuRewardProductIds: ['prod-orochi', 'prod-matcha-miracle'],
  fullCircleMenuDiscountIdr: 28000,
  fullCircleMenuCostIdr: 11000,
  fullCircleMerchName: 'KOJI Limited Tumbler',
  fullCircleMerchStock: 25,
  fullCircleMerchCostIdr: 45000,
  fullCircleMerchBudgetIdr: 1125000,
  fullCircleMerchSpentIdr: 0,
  monthlyPromoBudgetCapIdr: 5000000,
  monthlyLoyaltyBudgetIdr: 5000000,
  excludedProductIds: [],
  allowStackingBundleAndTier: false,
  allowDiscountStacking: false,
};

export type CrmSegmentId =
  | 'all_active'
  | 'new_members'
  | 'habit_in_progress'
  | 'almost_reward'
  | 'full_circle_ready'
  | 'dormant_14d';

export const CRM_SEGMENT_DEFINITIONS: Array<{
  id: CrmSegmentId;
  label: string;
  description: string;
}> = [
  { id: 'all_active', label: 'Semua Aktif', description: 'Member aktif yang belum opt-out.' },
  { id: 'new_members', label: 'Member Baru', description: 'Member dengan 0–1 transaksi.' },
  { id: 'habit_in_progress', label: 'Habit Berjalan', description: 'Sedang mengumpulkan stamp pass.' },
  { id: 'almost_reward', label: 'Hampir Reward', description: 'Dekat dengan batas tukar poin atau stamp.' },
  { id: 'full_circle_ready', label: 'Full Circle Ready', description: 'Berhak klaim hadiah Full Circle.' },
  { id: 'dormant_14d', label: 'Dormant 14 Hari', description: 'Tidak bertransaksi >14 hari.' },
];

export interface CrmAutomationRule {
  id: string;
  name: string;
  segmentId: CrmSegmentId;
  triggerLabel?: string;
  channel: 'whatsapp' | 'in_app' | 'email';
  messageTemplate: string;
  frequencyCapDays: number;
  suppressIfOptedOut: boolean;
  requireMarketingConsent: boolean;
  enabled?: boolean;
  active: boolean;
}

export const DEFAULT_CRM_AUTOMATIONS: CrmAutomationRule[] = [
  {
    id: 'crm-almost-reward',
    name: 'Pengingat Hampir Reward',
    segmentId: 'almost_reward',
    triggerLabel: 'Saldo >= 20 poin atau 3 stamp',
    channel: 'in_app',
    messageTemplate: 'Halo {name}, sedikit lagi poin/stamp kamu cukup untuk reward KOJI!',
    frequencyCapDays: 7,
    suppressIfOptedOut: true,
    requireMarketingConsent: false,
    enabled: true,
    active: true,
  },
  {
    id: 'crm-winback-14d',
    name: 'Winback 14 Hari',
    segmentId: 'dormant_14d',
    triggerLabel: 'Tidak ada transaksi > 14 hari',
    channel: 'whatsapp',
    messageTemplate: 'Kangen seduhan Griya Shanta? Yuk mampir lagi minggu ini, {name}!',
    frequencyCapDays: 14,
    suppressIfOptedOut: true,
    requireMarketingConsent: true,
    enabled: false,
    active: false,
  },
];

export interface CrmLogEntry {
  id: string;
  ruleId: string;
  trigger?: string;
  segment?: CrmSegmentId | string;
  memberId: string;
  memberName?: string;
  channel: string;
  messagePreview?: string;
  status:
    | 'sent'
    | 'dispatched'
    | 'simulated'
    | 'suppressed_opt_out'
    | 'suppressed_no_consent'
    | 'suppressed_cap'
    | 'suppressed_freq_cap';
  createdAt: unknown;
}

export interface HabitVisitRecord {
  id: string;
  memberId: string;
  memberName?: string;
  passId: HabitPassId;
  campaignId?: HabitPassId | string;
  orderId: string;
  amountIdr: number;
  dateKey: string;
  status?: 'qualified' | 'counted' | 'voided' | 'pending';
  createdAt: unknown;
}

export interface FullCircleClaim {
  id: string;
  memberId: string;
  memberCode?: string;
  memberName?: string;
  cycleNumber: number;
  rewardSummary: string;
  merchName?: string;
  merchFulfilled?: boolean;
  totalRewardCostIdr: number;
  status: 'pending' | 'approved' | 'fulfilled';
  createdAt: unknown;
  fulfilledAt?: unknown;
}

export interface ReferralRecord {
  id: string;
  inviterMemberId: string;
  referrerMemberId?: string;
  inviterCode: string;
  inviteeMemberId: string;
  inviteeName?: string;
  qualifyingOrderId?: string;
  status: 'pending' | 'qualified' | 'rewarded' | 'rejected';
  bonusPoints?: number;
  createdAt: unknown;
}

export interface PointLedgerEntry {
  id: string;
  memberId: string;
  type:
    | 'earn'
    | 'settle'
    | 'reversal'
    | 'redeem'
    | 'reserve'
    | 'release'
    | 'adjust'
    | 'referral'
    | 'referral_bonus'
    | 'exception_credit'
    | 'bonus';
  pointsDelta: number;
  reservedDelta: number;
  balanceAfter: number;
  orderId?: string;
  orderNumber: string;
  note: string;
  actorEmail?: string;
  createdAt: unknown;
}

export interface MemberExceptionRequest {
  id: string;
  memberId: string;
  memberCode?: string;
  memberName?: string;
  orderId?: string;
  orderNumber?: string;
  orderChannel?: OrderChannel | string;
  orderTotal: number;
  type: 'missing_points' | 'missing_stamp' | 'refund_adjustment' | 'other';
  reason?: string;
  note: string;
  requestedPoints?: number;
  requestedByEmail?: string;
  reviewedByEmail?: string;
  reviewNote?: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  createdAt: unknown;
  updatedAt?: unknown;
}

export interface GrowthAuditLog {
  id: string;
  actor: string;
  actorEmail?: string;
  action: string;
  summary?: string;
  severity?: 'info' | 'warning' | 'alert' | 'critical';
  targetType?: string;
  targetId?: string;
  detail?: string;
  createdAt: unknown;
}
