import { IMAGES, PRODUCTS, STORE_INFO } from './kojiData';
import type { MembershipTier } from '../types/koji';

export type StaffRole = 'owner' | 'manager' | 'admin' | 'warehouse' | 'barista' | 'kasir' | 'runner';

export type OrderStatus = 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled';
export type PaymentStatus =
  | 'unpaid'
  | 'waiting_payment'
  | 'pending_verification'
  | 'paid'
  | 'refunded';

/** Mode pembayaran yang dikonfigurasi dari Back Office. */
export type PaymentMode = 'static_qris' | 'midtrans';

export type OrderChannel =
  | 'Dine In QR'
  | 'QR Meja'
  | 'POS Kasir'
  | 'Takeaway'
  | 'Takeaway Self'
  | 'Delivery'
  | 'Web Delivery'
  | 'GoFood'
  | 'GrabFood'
  | 'ShopeeFood';

export const ORDER_CHANNELS: OrderChannel[] = [
  'POS Kasir',
  'Dine In QR',
  'QR Meja',
  'Takeaway',
  'Takeaway Self',
  'Delivery',
  'Web Delivery',
  'GoFood',
  'GrabFood',
  'ShopeeFood',
];

export type PaymentMethod = 'Cash' | 'Tunai' | 'QRIS' | 'Debit' | 'Transfer' | 'Partner App';
export const POS_PAYMENT_METHODS: PaymentMethod[] = ['Tunai', 'Cash', 'QRIS', 'Debit', 'Transfer'];

export type ProductCategory =
  | 'Signature'
  | 'Espresso'
  | 'Kopi Susu'
  | 'Manual Brew'
  | 'Non-Coffee'
  | 'Tea'
  | 'Mocktails'
  | 'Single Origin'
  | 'Food'
  | 'Snack'
  | 'Main Course'
  | 'Beans 250g';

export const PRODUCT_CATEGORIES: ProductCategory[] = [
  'Signature',
  'Kopi Susu',
  'Espresso',
  'Manual Brew',
  'Non-Coffee',
  'Tea',
  'Mocktails',
  'Single Origin',
  'Food',
  'Snack',
  'Main Course',
  'Beans 250g',
];

export type TableArea = 'Indoor AC' | 'Outdoor Garden' | 'Semi-Outdoor' | 'Bar Corner' | 'VIP Room';
export const TABLE_AREAS: TableArea[] = [
  'Indoor AC',
  'Outdoor Garden',
  'Semi-Outdoor',
  'Bar Corner',
  'VIP Room',
];

export type WifiSecurityType = 'WPA2' | 'WPA' | 'WEP' | 'nopass' | 'Open' | 'Captive Portal';
export const WIFI_SECURITY_OPTIONS: WifiSecurityType[] = ['WPA2', 'WPA', 'WEP', 'nopass', 'Open', 'Captive Portal'];

export type WarehouseCategory =
  | 'Biji Kopi'
  | 'Coffee Beans'
  | 'Dairy & Susu'
  | 'Sirup & Sauce'
  | 'Bubuk & Teh'
  | 'Bahan Makanan'
  | 'Packaging'
  | 'Lainnya';

export const WAREHOUSE_CATEGORIES: WarehouseCategory[] = [
  'Biji Kopi',
  'Coffee Beans',
  'Dairy & Susu',
  'Sirup & Sauce',
  'Bubuk & Teh',
  'Bahan Makanan',
  'Packaging',
  'Lainnya',
];

export type WarehouseUnit = 'gram' | 'gr' | 'ml' | 'pcs' | 'pack' | 'kg' | 'liter';
export type InventoryLogType = 'in' | 'out' | 'adjustment' | 'order_deduct' | 'waste';
export type AttendanceType = 'clock_in' | 'clock_out';

export interface StoreFacility {
  id: string;
  label: string;
  icon?: string;
  detail?: string;
  available?: boolean;
}

export interface BranchConfig {
  id: string;
  name: string;
  code: string;
  address: string;
  phone: string;
  lat: number;
  lng: number;
  attendanceRadiusMeters: number;
  openHours: string;
  active: boolean;
  wifiSsid?: string;
  wifiPassword?: string;
  wifiSecurity?: WifiSecurityType;
  wifiNote?: string;
  wifiQrImageUrl?: string;
  googleReviewUrl?: string;
  instagramHandle?: string;
  instagramUrl?: string;
  facilities?: string[];
}

export const DEFAULT_BRANCHES: BranchConfig[] = [
  {
    id: 'koji-malang-griya',
    name: 'KOJI SPACE Griya Shanta',
    code: 'MLG-GS',
    address: STORE_INFO.address,
    phone: STORE_INFO.phone,
    lat: STORE_INFO.lat,
    lng: STORE_INFO.lng,
    attendanceRadiusMeters: 150,
    openHours: STORE_INFO.openingHours,
    active: true,
    wifiSsid: STORE_INFO.wifiSsid,
    wifiPassword: '',
    wifiSecurity: 'WPA2',
    wifiNote: 'Gratis untuk seluruh pengunjung KOJI SPACE Griya Shanta.',
    googleReviewUrl: STORE_INFO.googleReviewUrl,
    instagramHandle: STORE_INFO.instagram,
    instagramUrl: 'https://instagram.com/kojispace.mlg',
    facilities: ['Wi-Fi Cepat', 'Stopkontak Tiap Meja', 'Indoor AC Sejuk', 'Outdoor Garden'],
  },
];

export interface StoreConfig {
  storeName: string;
  tagline: string;
  address: string;
  phone: string;
  email: string;
  openHours: string;
  isOpen: boolean;
  bundleDiscount: number;
  promoBanner: string;
  kojiListenNote: string;
  grabFoodUrl: string;
  shopeeFoodUrl: string;
  goFoodUrl: string;
  paymentGatewayName: string;
  qrisMerchantId: string;
  paymentMode: PaymentMode;
  qrisStaticImageUrl: string;
  /** Midtrans-ready (diisi nanti saat aktifkan gateway; clientKey aman untuk storefront). */
  midtransClientKey: string;
  midtransMerchantId: string;
  midtransIsProduction: boolean;
  /** Server key Midtrans: ops-only, otomatis diblokir dari endpoint publik. */
  midtransServerKey: string;
  storeLat: number;
  storeLng: number;
  attendanceRadiusMeters: number;
  defaultBranchId: string;
  branches: BranchConfig[];
  wifiSsid: string;
  wifiPassword: string;
  wifiSecurity: WifiSecurityType;
  wifiNote: string;
  wifiQrImageUrl?: string;
  googleReviewUrl: string;
  instagramHandle: string;
  instagramUrl: string;
  facilities: string[];
  heroVideoUrlMyKoji: string;
  heroVideoUrlLanding: string;
  updatedAt?: unknown;
}

export const DEFAULT_STORE_CONFIG: StoreConfig = {
  storeName: STORE_INFO.name,
  tagline: STORE_INFO.tagline,
  address: STORE_INFO.address,
  phone: STORE_INFO.phone,
  email: STORE_INFO.email,
  openHours: STORE_INFO.openingHours,
  isOpen: true,
  bundleDiscount: 10000,
  promoBanner: 'Paket Bertiga Hemat 15% — Pesan langsung dari meja!',
  kojiListenNote: 'Now Playing: Cozy Lo-Fi & Indie Acoustic Curated by KOJI',
  grabFoodUrl: '',
  shopeeFoodUrl: '',
  goFoodUrl: '',
  paymentGatewayName: 'QRIS Koji Space',
  qrisMerchantId: '',
  paymentMode: 'static_qris',
  qrisStaticImageUrl: '',
  midtransClientKey: '',
  midtransMerchantId: '',
  midtransIsProduction: false,
  midtransServerKey: '',
  storeLat: STORE_INFO.lat,
  storeLng: STORE_INFO.lng,
  attendanceRadiusMeters: 150,
  defaultBranchId: 'koji-malang-griya',
  branches: DEFAULT_BRANCHES,
  wifiSsid: STORE_INFO.wifiSsid,
  wifiPassword: '',
  wifiSecurity: 'WPA2',
  wifiNote: 'Gratis untuk seluruh pengunjung KOJI SPACE Griya Shanta.',
  wifiQrImageUrl: '',
  googleReviewUrl: STORE_INFO.googleReviewUrl,
  instagramHandle: STORE_INFO.instagram,
  instagramUrl: 'https://instagram.com/kojispace.mlg',
  facilities: [
    'Wi-Fi Cepat',
    'Stopkontak Tiap Meja',
    'Indoor AC Sejuk',
    'Outdoor Garden',
    'Area Parkir Luas',
    'Mushola Bersih',
  ],
  heroVideoUrlMyKoji: '',
  heroVideoUrlLanding: '',
};

export interface AdminUser {
  id: string;
  uid?: string;
  name: string;
  email: string;
  phone?: string;
  role: StaffRole;
  active: boolean;
  area?: string;
  branchId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type CleaningAreaId =
  | 'bar'
  | 'outdoor'
  | 'indoor'
  | 'kasir'
  | 'toilet_mushola'
  | 'kitchen';

export type CleaningSession = 'masuk' | 'pulang';

export interface CleaningAreaMeta {
  id: CleaningAreaId;
  label: string;
  hint: string;
  requiredOpening: boolean;
  requiredClosing: boolean;
}

export const CLEANING_AREAS: CleaningAreaMeta[] = [
  { id: 'bar', label: 'Bar Espresso', hint: 'Mesin, grinder, meja bar, sink & cup station', requiredOpening: true, requiredClosing: true },
  { id: 'outdoor', label: 'Halaman & Outdoor', hint: 'Teras depan, taman, kursi & meja luar', requiredOpening: true, requiredClosing: true },
  { id: 'indoor', label: 'Indoor & Meja Tamu', hint: 'Lantai, meja, kursi, kaca & area colokan', requiredOpening: false, requiredClosing: false },
  { id: 'kasir', label: 'Area Kasir & POS', hint: 'Meja kasir, layar POS, printer & QR meja', requiredOpening: false, requiredClosing: false },
  { id: 'toilet_mushola', label: 'Toilet & Mushola', hint: 'Kebersihan lantai, wastafel, sabun & tisu', requiredOpening: false, requiredClosing: false },
  { id: 'kitchen', label: 'Kitchen / Prep', hint: 'Area racik, chiller, rak bahan & tempat sampah', requiredOpening: false, requiredClosing: false },
];

export interface AttendanceCleaningPhoto {
  areaId: CleaningAreaId | string;
  areaLabel: string;
  session?: CleaningSession;
  photoUrl: string;
  note?: string;
  capturedAt?: number;
}

export type VerificationStatus = 'pending' | 'verified' | 'redo';

export interface AttendanceRecord {
  id: string;
  staffId?: string;
  staffUid: string;
  staffName: string;
  staffEmail: string;
  staffRole: StaffRole;
  role?: StaffRole;
  type: AttendanceType;
  lat: number;
  lng: number;
  distanceMeters: number;
  inRadius?: boolean;
  withinRadius: boolean;
  dateKey: string;
  branchId?: string;
  note?: string;
  notes?: string;
  handoverNote?: string;
  photoUrl?: string;
  cleaningPhotos?: AttendanceCleaningPhoto[];
  verificationStatus?: VerificationStatus;
  verificationNote?: string;
  verifiedBy?: string;
  verifiedAt?: number;
  createdAt: unknown;
}

export type JobdeskShiftType = 'opening' | 'mid' | 'closing';

export interface JobdeskTaskTemplate {
  id: string;
  role: StaffRole;
  shiftType: JobdeskShiftType;
  areaId: CleaningAreaId | string;
  title: string;
  requiresPhoto?: boolean;
  required?: boolean;
  active?: boolean;
  sortOrder?: number;
}

export interface JobdeskSubmissionItem {
  templateId: string;
  title: string;
  areaId: CleaningAreaId | string;
  checked: boolean;
  note?: string;
  photoUrl?: string;
}

export interface JobdeskSubmission {
  id: string;
  dateKey: string;
  shiftType: JobdeskShiftType;
  targetRole: StaffRole | string;
  staffUid: string;
  staffName: string;
  staffRole: StaffRole;
  items: JobdeskSubmissionItem[];
  checkedCount: number;
  totalCount: number;
  completionRate: number;
  notes?: string;
  verificationStatus?: VerificationStatus;
  verificationNote?: string;
  verifiedBy?: string;
  verifiedAt?: number;
  createdAt: number;
}

export type OutletIssueSeverity = 'low' | 'medium' | 'high';
export type OutletIssueStatus = 'open' | 'in_progress' | 'resolved';

export interface OutletIssue {
  id: string;
  title: string;
  areaId: CleaningAreaId | string;
  severity: OutletIssueSeverity;
  description?: string;
  photoUrl?: string;
  status: OutletIssueStatus;
  reportedBy: string;
  reportedRole?: StaffRole;
  resolutionNote?: string;
  resolvedBy?: string;
  resolvedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface QrTable {
  id: string;
  tableCode: string;
  label: string;
  area: TableArea;
  branchId?: string;
  capacity?: number;
  active: boolean;
  updatedAt?: unknown;
}

export const DEFAULT_QR_TABLES: QrTable[] = [
  { id: 'tbl-a01', tableCode: 'A01', label: 'Meja A01', area: 'Indoor AC', branchId: 'koji-malang-griya', capacity: 4, active: true },
  { id: 'tbl-a02', tableCode: 'A02', label: 'Meja A02', area: 'Indoor AC', branchId: 'koji-malang-griya', capacity: 4, active: true },
  { id: 'tbl-a03', tableCode: 'A03', label: 'Meja A03', area: 'Indoor AC', branchId: 'koji-malang-griya', capacity: 6, active: true },
  { id: 'tbl-b01', tableCode: 'B01', label: 'Garden B01', area: 'Outdoor Garden', branchId: 'koji-malang-griya', capacity: 4, active: true },
  { id: 'tbl-b02', tableCode: 'B02', label: 'Garden B02', area: 'Outdoor Garden', branchId: 'koji-malang-griya', capacity: 2, active: true },
  { id: 'tbl-c01', tableCode: 'C01', label: 'Bar C01', area: 'Bar Corner', branchId: 'koji-malang-griya', capacity: 2, active: true },
];

export interface KojiProduct {
  id: string;
  name: string;
  category: ProductCategory;
  price: number;
  costPrice?: number;
  description: string;
  badge: string;
  sortOrder: number;
  image?: string;
  imageUrl?: string;
  color: string;
  available: boolean;
  featured?: boolean;
  featured3D?: boolean;
  stock: number;
  ingredients: string;
  smartPairingIds?: string[];
  isBeverage?: boolean;
  requiresModifiers?: boolean;
  optionGroupIds?: string[];
  updatedAt?: unknown;
}

export const INITIAL_KOJI_PRODUCTS: KojiProduct[] = PRODUCTS.map((p, idx) => ({
  id: p.id,
  name: p.name,
  category: p.category as ProductCategory,
  price: p.price,
  costPrice: Math.round(p.price * 0.35),
  description: p.description,
  badge: p.isBestSeller ? 'Best Seller' : p.isNewEssential ? 'New' : '',
  sortOrder: idx + 1,
  image: p.image,
  imageUrl: p.image,
  color: p.cupTint,
  available: p.available !== false,
  featured: Boolean(p.isBestSeller),
  featured3D: false,
  stock: p.stock ?? 50,
  ingredients: '',
  smartPairingIds: [],
  isBeverage: p.isBeverage,
  requiresModifiers: p.isBeverage,
  optionGroupIds: p.optionGroupIds,
}));

export interface OrderItem {
  productId: string;
  name: string;
  price: number;
  qty: number;
  variant?: string;
  note?: string;
  color?: string;
  ice?: string;
  sugar?: string;
  toppings?: Array<string | { name: string; price?: number }>;
  image?: string;
}

export interface OrderInternalNote {
  id: string;
  author?: string;
  senderName: string;
  senderRole: StaffRole;
  role?: StaffRole;
  text: string;
  createdAt: number;
}

export interface KojiOrder {
  id: string;
  orderNumber: string;
  userId?: string;
  customerName: string;
  customerPhone: string;
  orderType: 'Dine In' | 'Takeaway' | 'Delivery';
  orderChannel: OrderChannel;
  tableOrAddress: string;
  tableCode?: string;
  notes?: string;
  internalNotes?: OrderInternalNote[];
  items: OrderItem[];
  subtotal: number;
  discount: number;
  bundleDiscount?: number;
  bundleId?: string;
  tierDiscountApplied?: number;
  deliveryFee?: number;
  total: number;
  paymentMethod: PaymentMethod | string;
  paymentStatus: PaymentStatus;
  paymentRef?: string;
  paymentExpiresAt?: unknown;
  memberId?: string;
  memberCode?: string;
  memberQrVerified?: boolean;
  status: OrderStatus;
  posConfirmed?: boolean;
  posConfirmedBy?: string;
  posConfirmedAt?: number;
  cashTendered?: number;
  changeAmount?: number;
  earnedPoints?: number;
  pointsAwarded?: number;
  voucherUsed?: string;
  appliedVoucherId?: string;
  appliedVoucherDiscount?: number;
  cancelReason?: string;
  pickupTime?: string;
  queueNumber?: string;
  branchId?: string;
  promoKind?: 'tier-perk' | 'redemption' | 'bundle' | 'none';
  promoLabel?: string;
  redemptionId?: string;
  cogsTotal?: number;
  cogsAmount?: number;
  rewardCostIdr?: number;
  campaignCostIdr?: number;
  inventoryDeducted?: boolean;
  loyaltySettled?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface HabitPassProgress {
  visits: number;
  currentVisits?: number;
  completedCycles: number;
  rewardUnlockedCount: number;
  campaignVersion?: number;
  lastVisitAt?: unknown;
  lastVisitAtMs?: number;
}

export interface KojiMember {
  id: string;
  memberCode: string;
  userId?: string;
  name: string;
  phone: string;
  email: string;
  tier: MembershipTier;
  points: number;
  spendablePoints?: number;
  reservedPoints?: number;
  pendingPoints?: number;
  lifetimeTierPoints?: number;
  totalSpend?: number;
  totalSpent: number;
  totalOrders: number;
  referralCode?: string;
  referredByCode?: string;
  referralCount?: number;
  referralQualified?: boolean;
  qrNonce?: string;
  marketingConsent?: boolean;
  optedOut?: boolean;
  lastCrmSentAtMs?: number;
  digitalAchievements?: string[];
  habitProgress?: Record<string, HabitPassProgress>;
  fullCircleCompletedCount?: number;
  joinedAt?: unknown;
  lastPurchaseAt?: unknown;
  updatedAt?: unknown;
  notes?: string;
  authMethod?: string;
  googleVerified?: boolean;
  hasPendingGoogleLink?: boolean;
  pendingGoogleLinkEmail?: string;
}

export interface KojiRewardDefinition {
  id: string;
  title: string;
  subtitle?: string;
  description: string;
  pointsCost: number;
  discountAmount: number;
  minOrder: number;
  category: 'discount' | 'free_item' | 'merch';
  active: boolean;
}

export const KOJI_REWARD_CATALOG: KojiRewardDefinition[] = [
  {
    id: 'rw-5k',
    title: 'Voucher Rp 5.000',
    subtitle: 'Min. order Rp 20.000',
    description: 'Potongan langsung Rp 5.000 untuk semua menu.',
    pointsCost: 10,
    discountAmount: 5000,
    minOrder: 20000,
    category: 'discount',
    active: true,
  },
  {
    id: 'rw-15k',
    title: 'Voucher Rp 15.000',
    subtitle: 'Min. order Rp 45.000',
    description: 'Potongan langsung Rp 15.000 minimal belanja Rp 45.000.',
    pointsCost: 25,
    discountAmount: 15000,
    minOrder: 45000,
    category: 'discount',
    active: true,
  },
  {
    id: 'rw-free-kopi',
    title: 'Gratis 1 Orochi / Kopi Susu',
    subtitle: 'Signature drink',
    description: 'Tukar poin untuk 1 gelas kopi susu signature.',
    pointsCost: 40,
    discountAmount: 24000,
    minOrder: 0,
    category: 'free_item',
    active: true,
  },
];

export interface KojiRedemption {
  id: string;
  memberId: string;
  memberCode?: string;
  memberName?: string;
  rewardId: string;
  rewardTitle: string;
  pointsSpent: number;
  pointsCost: number;
  discountAmount: number;
  minOrder?: number;
  code: string;
  sourceType?: string;
  status: 'available' | 'active' | 'reserved' | 'applied' | 'settled' | 'used' | 'cancelled' | 'expired';
  orderId?: string;
  orderNumber?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  usedAt?: unknown;
  expiresAt?: unknown;
}

export interface WarehouseItem {
  id: string;
  sku: string;
  name: string;
  category: WarehouseCategory;
  unit: WarehouseUnit;
  currentStock: number;
  minStock: number;
  unitCost?: number;
  costPerUnit: number;
  supplier: string;
  updatedAt?: unknown;
}

export const INITIAL_WAREHOUSE_ITEMS: WarehouseItem[] = [
  { id: 'wh-beans', sku: 'BJ-001', name: 'House Blend Espresso Beans', category: 'Biji Kopi', unit: 'gram', currentStock: 5000, minStock: 1000, unitCost: 280, costPerUnit: 280, supplier: 'Roastery Malang' },
  { id: 'wh-milk', sku: 'DR-001', name: 'Fresh Milk Full Cream', category: 'Dairy & Susu', unit: 'ml', currentStock: 12000, minStock: 3000, unitCost: 22, costPerUnit: 22, supplier: 'Dairy Nusantara' },
  { id: 'wh-aren', sku: 'SY-001', name: 'Sirup Gula Aren Organik', category: 'Sirup & Sauce', unit: 'ml', currentStock: 4000, minStock: 800, unitCost: 45, costPerUnit: 45, supplier: 'Lokal Malang' },
  { id: 'wh-matcha', sku: 'BT-001', name: 'Ceremonial Matcha Powder', category: 'Bubuk & Teh', unit: 'gram', currentStock: 1000, minStock: 250, unitCost: 900, costPerUnit: 900, supplier: 'Uji Import' },
  { id: 'wh-choco', sku: 'BT-002', name: 'Dark Chocolate Powder', category: 'Bubuk & Teh', unit: 'gram', currentStock: 1500, minStock: 300, unitCost: 220, costPerUnit: 220, supplier: 'Kakao Lokal' },
  { id: 'wh-cup', sku: 'PK-001', name: 'Cup Dingin 16oz + Lid', category: 'Packaging', unit: 'pcs', currentStock: 500, minStock: 100, unitCost: 1100, costPerUnit: 1100, supplier: 'PackPro ID' },
];

export interface RecipeIngredient {
  warehouseItemId: string;
  itemName?: string;
  qty: number;
  unit: WarehouseUnit;
}

export interface ProductRecipe {
  id: string;
  productId: string;
  productName: string;
  ingredients: RecipeIngredient[];
  updatedAt?: unknown;
}

export function buildInitialRecipes(_items?: KojiProduct[] | WarehouseItem[]): ProductRecipe[] {
  return [
    {
      id: 'rcp-prod-orochi',
      productId: 'prod-orochi',
      productName: 'Orochi Iced Coffee',
      ingredients: [
        { warehouseItemId: 'wh-beans', itemName: 'House Blend Espresso Beans', qty: 18, unit: 'gram' },
        { warehouseItemId: 'wh-milk', itemName: 'Fresh Milk Full Cream', qty: 150, unit: 'ml' },
        { warehouseItemId: 'wh-aren', itemName: 'Sirup Gula Aren Organik', qty: 25, unit: 'ml' },
        { warehouseItemId: 'wh-cup', itemName: 'Cup Dingin 16oz + Lid', qty: 1, unit: 'pcs' },
      ],
    },
    {
      id: 'rcp-prod-matcha-miracle',
      productId: 'prod-matcha-miracle',
      productName: 'Matcha Miracle',
      ingredients: [
        { warehouseItemId: 'wh-matcha', itemName: 'Ceremonial Matcha Powder', qty: 6, unit: 'gram' },
        { warehouseItemId: 'wh-milk', itemName: 'Fresh Milk Full Cream', qty: 160, unit: 'ml' },
        { warehouseItemId: 'wh-cup', itemName: 'Cup Dingin 16oz + Lid', qty: 1, unit: 'pcs' },
      ],
    },
  ];
}

export interface InventoryLog {
  id: string;
  warehouseItemId: string;
  itemName: string;
  type: InventoryLogType;
  unit?: WarehouseUnit;
  qtyDelta: number;
  beforeStock: number;
  afterStock: number;
  newStock?: number;
  note?: string;
  orderId?: string;
  actorName?: string;
  staffEmail?: string;
  createdAt: unknown;
}

export const TIER_PERK_CONFIG: Record<
  MembershipTier,
  {
    label: string;
    title: string;
    minLifetimePoints: number;
    minOrder: number;
    percentOff: number;
    flatOff: number;
    maxDiscount: number;
    description: string;
  }
> = {
  Seed: {
    label: 'Seed',
    title: 'Seed Member',
    minLifetimePoints: 0,
    minOrder: 40000,
    percentOff: 0,
    flatOff: 3000,
    maxDiscount: 3000,
    description: 'Potongan Rp 3.000 min. order Rp 40.000',
  },
  Brew: {
    label: 'Brew',
    title: 'Brew Member',
    minLifetimePoints: 100,
    minOrder: 35000,
    percentOff: 5,
    flatOff: 0,
    maxDiscount: 10000,
    description: 'Diskon 5% (maks. Rp 10.000)',
  },
  Roast: {
    label: 'Roast',
    title: 'Roast Member',
    minLifetimePoints: 300,
    minOrder: 30000,
    percentOff: 10,
    flatOff: 0,
    maxDiscount: 20000,
    description: 'Diskon 10% (maks. Rp 20.000)',
  },
  Reserve: {
    label: 'Reserve',
    title: 'Reserve Member',
    minLifetimePoints: 600,
    minOrder: 0,
    percentOff: 15,
    flatOff: 0,
    maxDiscount: 35000,
    description: 'Diskon 15% (maks. Rp 35.000)',
  },
};

export function computeMemberTier(lifetimePoints: number): MembershipTier {
  const pts = Math.max(0, Number(lifetimePoints) || 0);
  if (pts >= 600) return 'Reserve';
  if (pts >= 300) return 'Roast';
  if (pts >= 100) return 'Brew';
  return 'Seed';
}

export function computeTierPerkDiscount(tier: MembershipTier, subtotal: number): number {
  const cfg = TIER_PERK_CONFIG[tier] || TIER_PERK_CONFIG.Seed;
  const sub = Math.max(0, Number(subtotal) || 0);
  if (sub < cfg.minOrder) return 0;
  if (cfg.percentOff > 0) {
    return Math.min(cfg.maxDiscount, Math.round((sub * cfg.percentOff) / 100));
  }
  return Math.min(cfg.flatOff, sub);
}

export function formatIDR(amount: number): string {
  const n = Math.round(Number(amount) || 0);
  return `Rp ${n.toLocaleString('id-ID')}`;
}

export function getFirestoreTimestampMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'object') {
    const v = value as { toMillis?: () => number; seconds?: number; _seconds?: number };
    if (typeof v.toMillis === 'function') {
      try {
        return v.toMillis();
      } catch {
        return 0;
      }
    }
    if (typeof v.seconds === 'number') return v.seconds * 1000;
    if (typeof v._seconds === 'number') return v._seconds * 1000;
  }
  return 0;
}

export function formatKojiDateTime(value: unknown): string {
  const ms = getFirestoreTimestampMs(value);
  if (!ms) return '-';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString('id-ID');
  }
}

export function getOrderPaymentExpiresAtMs(order: Pick<KojiOrder, 'paymentExpiresAt' | 'createdAt'>): number {
  const explicit = getFirestoreTimestampMs(order.paymentExpiresAt);
  if (explicit > 0) return explicit;
  const created = getFirestoreTimestampMs(order.createdAt);
  return created > 0 ? created + 15 * 60 * 1000 : 0;
}

export function getProductImageUrl(product: Pick<KojiProduct, 'image' | 'imageUrl'>): string {
  return product.imageUrl || product.image || IMAGES.heroCombo;
}

export function requiresProductModifiers(
  product: Partial<KojiProduct> | string | null | undefined
): boolean {
  if (!product) return false;
  if (typeof product === 'string') {
    const cat = product.toLowerCase();
    return !cat.includes('food') && !cat.includes('snack') && !cat.includes('main course');
  }
  if (typeof product.requiresModifiers === 'boolean') return product.requiresModifiers;
  if (typeof product.isBeverage === 'boolean') return product.isBeverage;
  const cat = String(product.category || '').toLowerCase();
  return !cat.includes('food') && !cat.includes('snack') && !cat.includes('main course');
}

export function calculateDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}
