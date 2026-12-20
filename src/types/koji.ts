export type AppRoute =
  | 'landing'
  | 'auth'
  | 'home'
  | 'catalog'
  | 'bundle'
  | 'order_mode'
  | 'dine_in'
  | 'takeaway'
  | 'shipping'
  | 'cart'
  | 'checkout'
  | 'qris_payment'
  | 'track'
  | 'order_detail'
  | 'my_koji'
  | 'loyalty'
  | 'member_guide'
  | 'chat'
  | 'wifi'
  | 'settings'
  | 'asset_library'
  | 'back_office';

export type BrandAssetCategory =
  | 'Semua'
  | 'Brand Guidelines'
  | 'Official Stickers & Cards'
  | 'Volcanic Rocks'
  | 'Signature Drinks'
  | 'Botanical Elements'
  | 'Coffee Elements'
  | 'Koji Environment';

export interface BrandAssetItem {
  id: string;
  fileName: string;
  title: string;
  category: Exclude<BrandAssetCategory, 'Semua'>;
  aspect: string;
  usage: string;
  src: string;
}

export interface SingleOriginBean {
  id: string;
  origin: string;
  species: 'Arabika' | 'Robusta';
  elevation: string;
  roastLevel: string;
  weight: string;
  notes: string;
  accentHex: string;
}

export interface KojiCommunityPillar {
  id: string;
  title: string;
  kicker: string;
  summary: string;
  detail: string;
  imageUrl?: string;
  circleBgHex?: string;
  ringHex?: string;
}

export type MembershipTier = 'Seed' | 'Brew' | 'Roast' | 'Reserve';

export type ProductCategory =
  | 'Semua'
  | 'Terlaris'
  | 'Signature'
  | 'Espresso'
  | 'Kopi Susu'
  | 'Manual Brew'
  | 'Non-Coffee'
  | 'Tea'
  | 'Mocktails'
  | 'Single Origin'
  | 'Food'
  | 'Snack';

export type FulfillmentMethod = 'dine_in' | 'takeaway' | 'shipping';

export type OrderStatus =
  | 'Pending'
  | 'Brewing'
  | 'Ready'
  | 'Served'
  | 'Order Confirmed'
  | 'Preparing'
  | 'Ready for Dispatch'
  | 'On the Way'
  | 'Delivered'
  | 'Cancelled';

export type PaymentStatus = 'Unpaid' | 'Pending' | 'AwaitingVerification' | 'Paid' | 'Failed' | 'Expired';

export type OptionSelectionType = 'single' | 'multiple';

export interface MenuOptionItem {
  id: string;
  label: string;
  priceDelta: number;
}

export interface MenuOptionGroup {
  id: string;
  name: string;
  selectionType: OptionSelectionType;
  required: boolean;
  options: MenuOptionItem[];
}

export interface SelectedCartOption {
  groupId: string;
  groupName: string;
  optionIds: string[];
  labels: string[];
  priceDelta: number;
}

export interface Product {
  id: string;
  name: string;
  category: Exclude<ProductCategory, 'Semua' | 'Terlaris'>;
  isBestSeller?: boolean;
  isNewEssential?: boolean;
  price: number;
  priceLabel?: string;
  variantOptions?: { label: string; priceDelta?: number }[];
  optionGroupIds?: string[];
  description: string;
  image?: string;
  cupTint: string;
  cupSwirl?: string;
  isBeverage: boolean;
  bundleEligible?: boolean;
  available?: boolean;
  stock?: number;
}

export interface DaypartCombo {
  id: string;
  name: string;
  window: string;
  description: string;
  price: number;
  originalPrice?: number;
  savingsLabel?: string;
  eligibility: string;
}

export interface BundleOption {
  id: '3-pack' | '5-pack' | 'mix';
  label: string;
  title: string;
  slots: number;
  bundlePrice: number;
  originalPrice: number;
  discountPercent: number;
  description: string;
}

export interface CartItem {
  id: string;
  productId: string;
  name: string;
  image?: string;
  cupTint: string;
  unitPrice: number;
  quantity: number;
  selectedOptions?: SelectedCartOption[];
  iceLevel?: 'Normal Ice' | 'Less Ice' | 'No Ice' | 'Hot';
  sugarLevel?: 'Normal Sugar' | 'Less Sugar' | 'No Sugar';
  notes?: string;
  isBundle?: boolean;
  bundleItems?: string[];
}

export interface TableInfo {
  id: string;
  number: string;
  area: 'Indoor' | 'Outdoor';
  seatingType: string;
  available: boolean;
}

export interface DeliveryAddress {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  street: string;
  houseNumber: string;
  directions: string;
  courierNotes: string;
  lat: number;
  lng: number;
  distanceKm: number;
  fee: number;
  etaMinutes: number;
}

export interface TakeawayDetails {
  pickupMethod: 'Pick Up at Bar' | 'Self Service';
  customerName: string;
  phone: string;
  pickupTime: string;
  specialInstructions: string;
}

export interface OrderItem {
  name: string;
  quantity: number;
  price: number;
  variantLabel?: string;
  isBundle?: boolean;
}

export interface Order {
  id: string;
  dateLabel: string;
  createdAt: number;
  status: OrderStatus;
  fulfillmentMethod: FulfillmentMethod;
  tableNumber?: string;
  tableArea?: 'Indoor' | 'Outdoor';
  pickupMethod?: 'Pick Up at Bar' | 'Self Service';
  pickupTime?: string;
  queueNumber?: string;
  deliveryAddress?: string;
  deliveryDistanceKm?: number;
  deliveryFee?: number;
  courierNotes?: string;
  paymentMethod: 'QRIS';
  paymentStatus: PaymentStatus;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  total: number;
  voucherUsed?: string;
  pointsAwarded?: number;
}

export interface HabitPass {
  id: string;
  name: string;
  shortName: string;
  window: string;
  visits: number;
  targetVisits: number;
  minSpend: number;
  rewardText: string;
  theme: 'dark' | 'daylight' | 'kopag';
  image: string;
  coverImage: string;
  stampCardImage: string;
}

export interface Voucher {
  id: string;
  title: string;
  discountAmount: number;
  minSpend: number;
  pointsCost: number;
  claimed: boolean;
  used: boolean;
  description: string;
}

export interface PointTransaction {
  id: string;
  title: string;
  orderId?: string;
  dateLabel: string;
  points: number;
  type: 'earned' | 'redeemed';
}

export interface ChatMessage {
  id: string;
  sender: 'customer' | 'support';
  text: string;
  timestamp: string;
  orderContext?: string;
  actionCard?: {
    title: string;
    subtitle: string;
    targetRoute: AppRoute;
  };
}

export interface WeeklyStreak {
  currentWeeks: number;
  bestWeeks: number;
  daysActiveThisWeek: boolean[];
  targetDaysPerWeek: number;
  bonusClaimedThisWeek: boolean;
  rewardPoints: number;
}

export interface CustomerProfile {
  isAuthenticated: boolean;
  isGuest: boolean;
  name: string;
  memberId: string;
  phone: string;
  email: string;
  tier: MembershipTier;
  availablePoints: number;
  lifetimePoints: number;
  referralCode: string;
  linkedReferralCode?: string;
  qualifiedReferrals: number;
  crmNotificationActive: boolean;
  favorites: string[];
  notificationsEnabled: boolean;
  language: 'ID' | 'EN';
  weeklyStreak: WeeklyStreak;
}

export interface HomeSlideConfig {
  id: string;
  kicker: string;
  titleTop: string;
  titleAccent: string;
  desc: string;
  cta: string;
  to: 'bundle' | 'catalog' | 'dine_in' | 'loyalty';
  image: string;
}

export interface SiteConfig {
  branding: {
    brandPrefix: string;
    brandBold: string;
    memberAppName: string;
    pointsCurrencyName: string;
    idPrefix: string;
    logoVariant: 'tri-color' | 'amber' | 'forest' | 'cream' | 'vermilion' | 'amber-tile';
    customLogoUrl: string;
    darkLogoUrl: string;
    faviconUrl: string;
    desktopLogoHeightPx: number;
    mobileLogoHeightPx: number;
    authLogoHeightPx: number;
    drawerLogoHeightPx: number;
    showCoffeeBreakBadge: boolean;
    coffeeBreakLeft: string;
    coffeeBreakRight: string;
    showTakeBreakPill: boolean;
    takeBreakTop: string;
    takeBreakBottom: string;
    pillTopBgHex: string;
    pillBottomBgHex: string;
  };
  theme: {
    presetId: string;
    primaryDarkHex: string;
    botanicalGreenHex: string;
    amberAccentHex: string;
    orangeCtaHex: string;
    warmBgHex: string;
    oatCreamHex: string;
    cardSurfaceHex: string;
    textPrimaryHex: string;
    borderRadiusScale: 'sharp' | 'rounded' | 'pill';
    scrimDirection: 'left' | 'bottom' | 'radial';
    scrimOpacity: number;
    glassBlurPx: number;
  };
  typography: {
    displayFont: string;
    bodyFont: string;
    serifFont: string;
    condensedFont: string;
    baseFontScale: number;
    heroTitleScale: number;
    headingWeight: '600' | '700' | '800';
    uppercaseKickers: boolean;
    italicAccent: boolean;
  };
  photos: {
    heroCombo: string;
    authBackground: string;
    spaceInterior: string;
    gardenOutdoor: string;
    catalogBanner: string;
    bundleBanner: string;
    memberBanner: string;
    coffeeBeans: string;
    botanicalLeaves: string;
    scrimStrength: 'soft' | 'balanced' | 'deep';
  };
  home: {
    guestNoticeBadge: string;
    guestNoticeText: string;
    guestHeroKicker: string;
    guestHeroTitleTop: string;
    guestHeroAccent: string;
    guestHeroEnd: string;
    guestHeroSubline: string;
    showGuestHighlights: boolean;
    showGuestBenefits: boolean;
    showPersonaBanner: boolean;
    showWeeklyStreak: boolean;
    showPaketHemat: boolean;
    slides: HomeSlideConfig[];
  };
  about: {
    heroBadge: string;
    heroSubline: string;
    storyKicker: string;
    storyTitle: string;
    storyAccent: string;
    storyTitleEnd: string;
    storyBody: string;
    showDaypartCombos: boolean;
    showPillars: boolean;
    pillars: KojiCommunityPillar[];
    showSingleOrigins: boolean;
    showFooterContact: boolean;
  };
  storeInfo: {
    name: string;
    tagline: string;
    concept: string;
    creativeCredit: string;
    copyright: string;
    address: string;
    shortAddress: string;
    phone: string;
    email: string;
    instagram: string;
    openingHours: string;
    wifiSsid: string;
    googleReviewUrl: string;
    lat: number;
    lng: number;
    deliveryBaseFee: number;
    deliveryPerKmFee: number;
    deliveryMaxKm: number;
    /** Mode pembayaran aktif: QRIS statis (default) atau gateway Midtrans. */
    paymentMode: 'static_qris' | 'midtrans';
    /** Gambar QRIS statis yang diunggah dari Back Office. */
    qrisStaticImageUrl: string;
    /** Label metode pembayaran yang tampil di checkout. */
    paymentGatewayName: string;
    /** Midtrans-ready: client key publik (aman ditampilkan; server key tidak pernah masuk sini). */
    midtransClientKey: string;
    midtransMerchantId: string;
    midtransIsProduction: boolean;
  };
  legal: {
    termsTitle: string;
    termsBody: string;
    privacyTitle: string;
    privacyBody: string;
  };
  catalog: {
    products: Product[];
    optionGroups: MenuOptionGroup[];
    bundles: BundleOption[];
  };
  loyalty: {
    vouchers: Voucher[];
    streakTargetDays: number;
    streakRewardPoints: number;
    tierNames: Record<MembershipTier, string>;
  };
  security: {
    adminPinEnabled: boolean;
    adminPin: string;
  };
}
