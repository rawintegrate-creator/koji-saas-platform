import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppRoute,
  BundleOption,
  CartItem,
  ChatMessage,
  CustomerProfile,
  DeliveryAddress,
  FulfillmentMethod,
  HabitPass,
  MenuOptionGroup,
  Order,
  OrderStatus,
  PaymentStatus,
  PointTransaction,
  Product,
  SelectedCartOption,
  SiteConfig,
  TableInfo,
  TakeawayDetails,
  Voucher,
} from '../types/koji';
import {
  DEFAULT_SITE_CONFIG,
  INITIAL_ADDRESSES,
  INITIAL_CUSTOMER,
  INITIAL_HABIT_PASSES,
  INITIAL_ORDERS,
  INITIAL_POINT_TRANSACTIONS,
  STORE_INFO,
  TABLES,
} from '../data/kojiData';
import { ThemeConfigService } from '../services/themeConfigService';
import {
  buildDefaultSelectedOptions,
  calculateSelectedOptionsDelta,
  extractLegacyIceSugar,
  formatSelectedOptionsSummary,
  mergeCatalogOptionGroups,
  migrateProductOptionGroupIds,
  resolveProductOptionGroups,
  serializeSelectedOptionsKey,
} from '../utils/menuOptions';
import {
  type RenderedNotificationEvent,
  getUserNotifMuted,
  playNotificationSound,
  triggerBrowserPush,
} from '../services/notificationService';
import {
  createServerOpsOrder,
  fetchTrackedOrderStatuses,
  patchServerOpsOrder,
  subscribeLiveEvents,
} from '../services/opsSyncService';
import {
  mapOpsPaymentToStorefront,
  mapOpsStatusToStorefront,
  mapStorefrontOrderToOps,
} from '../utils/orderStatusSync';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase';
import {
  logoutMemberSession,
  restoreMemberSession,
  updateOwnMemberProfile,
  type ServerMemberProfile,
} from '../services/memberService';

export interface LoginPayload {
  name: string;
  phone?: string;
  email?: string;
  memberId?: string;
  points?: number;
  lifetimePoints?: number;
  tier?: CustomerProfile['tier'];
  isGuest?: boolean;
  skipNavigate?: boolean;
  silentToast?: boolean;
}

export interface OnboardingPrefill {
  name?: string;
  phone?: string;
  email?: string;
  googleIdToken?: string;
  googleVerified?: boolean;
  legacyMemberCode?: string;
}

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'info' | 'error';
}

interface ActiveQrisPayment {
  orderId: string;
  amount: number;
  qrPayload: string;
  status: PaymentStatus;
  expiresAt: number;
  paymentRef?: string;
}

const GUEST_ALLOWED_ROUTES: AppRoute[] = ['auth', 'home', 'landing', 'wifi', 'back_office'];

const FEATURE_LABELS: Partial<Record<AppRoute, string>> = {
  catalog: 'Pemesanan & Menu Member',
  bundle: 'Paket Hemat & Habit Pass',
  order_mode: 'Pemilihan Metode Pesanan',
  dine_in: 'Pemesanan Dine-In & Pilih Meja',
  takeaway: 'Takeaway Self Service',
  shipping: 'Layanan Pengiriman Koji',
  cart: 'Keranjang Belanja',
  checkout: 'Checkout Pesanan',
  qris_payment: 'Pembayaran QRIS',
  track: 'Pelacakan Pesanan',
  order_detail: 'Detail Pesanan',
  my_koji: 'Profil & QR Member',
  loyalty: 'Dompet Poin, Tier & Voucher',
  member_guide: 'Panduan Lengkap Member',
  chat: 'Chat Customer Service',
  settings: 'Pengaturan Akun',
};

function detectInternalPortalEntry(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.toLowerCase().replace(/\/+$/, '');
  if (
    path === '/staff' ||
    path === '/admin' ||
    path === '/super-admin' ||
    path === '/backoffice' ||
    path === '/back-office' ||
    path === '/login' ||
    path === '/app'
  ) {
    return true;
  }
  const params = new URLSearchParams(window.location.search);
  const portal = (params.get('portal') || '').toLowerCase();
  const tab = (params.get('tab') || '').toLowerCase();
  return portal === 'staff' || portal === 'admin' || tab === 'back_office' || tab === 'backoffice';
}

const SITE_CONFIG_STORAGE_KEY = 'koji_site_config_v3';
const TRACKED_ORDERS_STORAGE_KEY = 'koji_tracked_orders_v1';

function mergeSiteConfig(partial?: Partial<SiteConfig> | null): SiteConfig {
  if (!partial) return DEFAULT_SITE_CONFIG;
  const mergedPillars =
    Array.isArray(partial.about?.pillars) && partial.about.pillars.length > 0
      ? partial.about.pillars.map((p) => {
          const def = DEFAULT_SITE_CONFIG.about.pillars.find((dp) => dp.id === p.id);
          return def
            ? {
                ...def,
                ...p,
                imageUrl: p.imageUrl !== undefined ? p.imageUrl : def.imageUrl,
                circleBgHex: p.circleBgHex || def.circleBgHex,
                ringHex: p.ringHex || def.ringHex,
              }
            : p;
        })
      : DEFAULT_SITE_CONFIG.about.pillars;

  const rawBranding = { ...DEFAULT_SITE_CONFIG.branding, ...(partial.branding || {}) };
  const sanitizeLogoUrl = (url?: string) =>
    url && url.includes('LOGO_a00b6c53') ? '' : url || '';

  return {
    branding: {
      ...rawBranding,
      customLogoUrl: sanitizeLogoUrl(rawBranding.customLogoUrl),
      darkLogoUrl: sanitizeLogoUrl(rawBranding.darkLogoUrl),
    },
    theme: { ...DEFAULT_SITE_CONFIG.theme, ...(partial.theme || {}) },
    typography: { ...DEFAULT_SITE_CONFIG.typography, ...(partial.typography || {}) },
    photos: { ...DEFAULT_SITE_CONFIG.photos, ...(partial.photos || {}) },
    home: {
      ...DEFAULT_SITE_CONFIG.home,
      ...(partial.home || {}),
      slides:
        Array.isArray(partial.home?.slides) && partial.home.slides.length > 0
          ? partial.home.slides
          : DEFAULT_SITE_CONFIG.home.slides,
    },
    about: {
      ...DEFAULT_SITE_CONFIG.about,
      ...(partial.about || {}),
      pillars: mergedPillars,
    },
    storeInfo: (() => {
      const mergedStore = { ...DEFAULT_SITE_CONFIG.storeInfo, ...(partial.storeInfo || {}) };
      const isStaleCoords =
        mergedStore.lat === -7.9435 ||
        mergedStore.lat === -7.9437 ||
        mergedStore.lat === -7.9438 ||
        mergedStore.lng === 112.6168 ||
        mergedStore.lng === 112.6152 ||
        mergedStore.lng === 112.6169;
      const isStaleAddress =
        !mergedStore.address ||
        mergedStore.address.includes('Griya shanta') ||
        mergedStore.address.includes('Jl. Soekarno-Hatta');
      const isStaleReviewUrl =
        !mergedStore.googleReviewUrl ||
        mergedStore.googleReviewUrl.includes('maps.google.com/?q=Koji+Space+Griya+Shanta');
      return {
        ...mergedStore,
        address: isStaleAddress ? STORE_INFO.address : mergedStore.address,
        shortAddress: isStaleAddress ? STORE_INFO.shortAddress : mergedStore.shortAddress,
        lat: isStaleCoords ? STORE_INFO.lat : mergedStore.lat,
        lng: isStaleCoords ? STORE_INFO.lng : mergedStore.lng,
        googleReviewUrl: isStaleReviewUrl ? STORE_INFO.googleReviewUrl : mergedStore.googleReviewUrl,
        paymentMode: mergedStore.paymentMode === 'midtrans' ? 'midtrans' : 'static_qris',
        qrisStaticImageUrl: String(mergedStore.qrisStaticImageUrl || ''),
        paymentGatewayName: String(mergedStore.paymentGatewayName || 'QRIS'),
        midtransClientKey: String(mergedStore.midtransClientKey || ''),
        midtransMerchantId: String(mergedStore.midtransMerchantId || ''),
        midtransIsProduction: Boolean(mergedStore.midtransIsProduction),
      };
    })(),
    legal: { ...DEFAULT_SITE_CONFIG.legal, ...(partial.legal || {}) },
    catalog: {
      products:
        Array.isArray(partial.catalog?.products) && partial.catalog.products.length > 0
          ? partial.catalog.products.map(migrateProductOptionGroupIds)
          : DEFAULT_SITE_CONFIG.catalog.products,
      optionGroups: mergeCatalogOptionGroups(partial.catalog?.optionGroups),
      bundles:
        Array.isArray(partial.catalog?.bundles) && partial.catalog.bundles.length > 0
          ? partial.catalog.bundles
          : DEFAULT_SITE_CONFIG.catalog.bundles,
    },
    loyalty: {
      ...DEFAULT_SITE_CONFIG.loyalty,
      ...(partial.loyalty || {}),
      vouchers:
        Array.isArray(partial.loyalty?.vouchers) && partial.loyalty.vouchers.length > 0
          ? partial.loyalty.vouchers
          : DEFAULT_SITE_CONFIG.loyalty.vouchers,
      tierNames: {
        ...DEFAULT_SITE_CONFIG.loyalty.tierNames,
        ...(partial.loyalty?.tierNames || {}),
      },
    },
    security: {
      ...DEFAULT_SITE_CONFIG.security,
      ...(partial.security || {}),
    },
  };
}


interface KojiContextValue {
  route: AppRoute;
  navigate: (to: AppRoute) => void;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  qrScannerOpen: boolean;
  setQrScannerOpen: (open: boolean) => void;
  guestGateFeature: string | null;
  closeGuestGate: () => void;
  openGuestGate: (featureLabel: string) => void;
  onboardingOpen: boolean;
  onboardingPrefill: OnboardingPrefill | null;
  openOnboarding: (prefill?: OnboardingPrefill | null) => void;
  closeOnboarding: () => void;
  customer: CustomerProfile;
  login: (payload: LoginPayload) => void;
  logout: () => void;
  updateCustomer: (patch: Partial<CustomerProfile>) => void;
  toggleFavorite: (productId: string) => void;

  // Dynamic white-label menu, option groups & bundles
  products: Product[];
  optionGroups: MenuOptionGroup[];
  bundles: BundleOption[];

  // Fulfillment state
  fulfillmentMethod: FulfillmentMethod;
  setFulfillmentMethod: (method: FulfillmentMethod) => void;
  tables: TableInfo[];
  selectedTable: TableInfo;
  selectTable: (table: TableInfo) => void;
  takeawayDetails: TakeawayDetails;
  setTakeawayDetails: (details: TakeawayDetails) => void;
  addresses: DeliveryAddress[];
  selectedAddress: DeliveryAddress;
  selectAddress: (addr: DeliveryAddress) => void;
  addOrUpdateAddress: (addr: DeliveryAddress) => void;

  // Catalog & Cart
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  cart: CartItem[];
  addToCart: (item: Omit<CartItem, 'id'>) => void;
  updateCartItem: (
    id: string,
    patch: {
      quantity: number;
      unitPrice: number;
      selectedOptions: SelectedCartOption[];
      iceLevel?: CartItem['iceLevel'];
      sugarLevel?: CartItem['sugarLevel'];
      notes?: string;
    }
  ) => void;
  updateCartQty: (id: string, delta: number) => void;
  removeFromCart: (id: string) => void;
  clearCart: () => void;
  cartCount: number;
  cartSubtotal: number;

  // Back Office Option Group & Menu CRUD Sync
  saveOptionGroup: (group: MenuOptionGroup, linkedProductIds?: string[]) => Promise<void>;
  deleteOptionGroup: (groupId: string) => Promise<void>;
  setProductOptionGroups: (productId: string, optionGroupIds: string[]) => Promise<void>;
  upsertStorefrontProduct: (product: Product) => Promise<void>;
  deleteStorefrontProduct: (productId: string) => Promise<void>;

  // Vouchers & Points
  vouchers: Voucher[];
  selectedVoucherId: string | null;
  setSelectedVoucherId: (id: string | null) => void;
  redeemPointsForVoucher: (voucherId: string) => void;
  habitPasses: HabitPass[];
  pointTransactions: PointTransaction[];
  linkReferralCode: (code: string) => void;

  // Orders & QRIS
  orders: Order[];
  activeOrder: Order | null;
  selectedOrderId: string;
  setSelectedOrderId: (id: string) => void;
  activeQrisPayment: ActiveQrisPayment | null;
  initiateQrisCheckout: () => void;
  confirmQrisPaid: () => void;
  verifyQrisPayment: (outcome: 'Paid' | 'Failed' | 'Expired') => void;
  advanceOrderStatus: (orderId: string) => void;
  reorderOrder: (order: Order) => void;

  // Weekly Streak
  checkInWeeklyStreak: () => void;
  claimWeeklyStreakReward: () => void;

  // Support & Service
  chatMessages: ChatMessage[];
  attachedOrderContext: string | null;
  openSupportWithOrder: (orderId?: string) => void;
  sendChatMessage: (text: string) => void;
  requestTableService: (serviceType: string) => void;

  // Back Office White-Label CMS Site Config
  siteConfig: SiteConfig;
  siteConfigSaving: boolean;
  updateSiteConfig: (next: SiteConfig) => Promise<void>;
  resetSiteConfig: () => Promise<void>;
  registerSiteConfigAuthTokenGetter: (fn: (() => Promise<string | null>) | null) => void;

  // Toast
  toasts: ToastState[];
  showToast: (message: string, tone?: 'success' | 'info' | 'error') => void;
  dismissToast: (id: number) => void;
}

const KojiContext = createContext<KojiContextValue | null>(null);

export function KojiProvider({ children }: { children: React.ReactNode }) {
  const [siteConfig, setSiteConfig] = useState<SiteConfig>(() => {
    if (typeof window === 'undefined') return DEFAULT_SITE_CONFIG;
    try {
      const cached = window.localStorage.getItem(SITE_CONFIG_STORAGE_KEY);
      return cached ? mergeSiteConfig(JSON.parse(cached)) : DEFAULT_SITE_CONFIG;
    } catch {
      return DEFAULT_SITE_CONFIG;
    }
  });
  const [siteConfigSaving, setSiteConfigSaving] = useState(false);

  const [route, setRoute] = useState<AppRoute>(() =>
    detectInternalPortalEntry() ? 'back_office' : 'auth'
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const [guestGateFeature, setGuestGateFeature] = useState<string | null>(null);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [onboardingPrefill, setOnboardingPrefill] = useState<OnboardingPrefill | null>(null);
  const [customer, setCustomer] = useState<CustomerProfile>({
    ...INITIAL_CUSTOMER,
    isAuthenticated: false,
    isGuest: false,
    weeklyStreak: {
      ...INITIAL_CUSTOMER.weeklyStreak,
      targetDaysPerWeek: siteConfig.loyalty.streakTargetDays,
      rewardPoints: siteConfig.loyalty.streakRewardPoints,
    },
  });

  const [fulfillmentMethod, setFulfillmentMethod] = useState<FulfillmentMethod>('dine_in');
  const [tables] = useState<TableInfo[]>(TABLES);
  const [selectedTable, setSelectedTable] = useState<TableInfo>(TABLES[0]);

  const [takeawayDetails, setTakeawayDetails] = useState<TakeawayDetails>({
    pickupMethod: 'Self Service',
    customerName: INITIAL_CUSTOMER.name,
    phone: INITIAL_CUSTOMER.phone,
    pickupTime: 'Secepatnya (10–15 mnt)',
    specialInstructions: '',
  });

  const [addresses, setAddresses] = useState<DeliveryAddress[]>(INITIAL_ADDRESSES);
  const [selectedAddress, setSelectedAddress] = useState<DeliveryAddress>(
    INITIAL_ADDRESSES[0] || {
      id: '',
      label: '',
      recipientName: '',
      phone: '',
      street: '',
      houseNumber: '',
      directions: '',
      courierNotes: '',
      lat: 0,
      lng: 0,
      distanceKm: 0,
      fee: 0,
      etaMinutes: 0,
    }
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);

  const [vouchers, setVouchers] = useState<Voucher[]>(siteConfig.loyalty.vouchers);
  const [selectedVoucherId, setSelectedVoucherId] = useState<string | null>(null);
  const [habitPasses, setHabitPasses] = useState<HabitPass[]>(INITIAL_HABIT_PASSES);
  const [pointTransactions, setPointTransactions] = useState<PointTransaction[]>(
    INITIAL_POINT_TRANSACTIONS
  );

  const [orders, setOrders] = useState<Order[]>(() => {
    if (typeof window === 'undefined') return INITIAL_ORDERS;
    try {
      const saved = window.localStorage.getItem(TRACKED_ORDERS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Order[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return INITIAL_ORDERS;
  });
  const [selectedOrderId, setSelectedOrderId] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem(TRACKED_ORDERS_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as Order[];
          if (Array.isArray(parsed) && parsed[0]?.id) return parsed[0].id;
        }
      } catch {
        // ignore
      }
    }
    return 'KJ-2534';
  });
  const [activeQrisPayment, setActiveQrisPayment] = useState<ActiveQrisPayment | null>(null);
  const siteConfigAuthGetterRef = useRef<(() => Promise<string | null>) | null>(null);
  const ordersRef = useRef<Order[]>(orders);
  ordersRef.current = orders;

  const registerSiteConfigAuthTokenGetter = useCallback(
    (fn: (() => Promise<string | null>) | null) => {
      siteConfigAuthGetterRef.current = fn;
    },
    []
  );

  const [attachedOrderContext, setAttachedOrderContext] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      id: 'm-1',
      sender: 'support',
      text: `Halo, selamat datang di ${siteConfig.storeInfo.name}! Ada yang bisa kami bantu hari ini?`,
      timestamp: '09.41',
    },
    {
      id: 'm-2',
      sender: 'customer',
      text: 'Bagaimana cara menukarkan poin?',
      timestamp: '09.43',
    },
    {
      id: 'm-3',
      sender: 'support',
      text: 'Untuk menukarkan poin, kamu bisa masuk ke menu "Misi & Voucher" lalu pilih reward yang tersedia.',
      timestamp: '09.44',
      actionCard: {
        title: 'Tukar Poin Sekarang',
        subtitle: `Dapatkan berbagai voucher menarik dari ${siteConfig.storeInfo.name}.`,
        targetRoute: 'loyalty',
      },
    },
  ]);

  const [pendingShortcut, setPendingShortcut] = useState<string | null>(null);

  const [toasts, setToasts] = useState<ToastState[]>([]);

  const products = siteConfig.catalog.products;
  const optionGroups = siteConfig.catalog.optionGroups;
  const bundles = siteConfig.catalog.bundles;

  // Live White-Label CSS Tokens + Google Fonts + Head Metadata Injection
  useEffect(() => {
    ThemeConfigService.applyTheme(siteConfig);
  }, [siteConfig]);

  // Persist customer tracked orders locally so refreshes keep active tracking visible
  useEffect(() => {
    try {
      window.localStorage.setItem(TRACKED_ORDERS_STORAGE_KEY, JSON.stringify(orders.slice(0, 40)));
    } catch {
      // ignore storage quota errors
    }
  }, [orders]);

  const pullLatestSiteConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/site-config', { credentials: 'include' });
      if (!res.ok) return;
      const data = (await res.json()) as { config?: Partial<SiteConfig> | null };
      if (!data?.config) return;
      const merged = mergeSiteConfig(data.config);
      setSiteConfig(merged);
      setVouchers((prev) =>
        merged.loyalty.vouchers.map((nv) => {
          const existing = prev.find((ov) => ov.id === nv.id);
          return existing ? { ...nv, claimed: existing.claimed, used: existing.used } : nv;
        })
      );
      setCustomer((prev) => ({
        ...prev,
        weeklyStreak: {
          ...prev.weeklyStreak,
          targetDaysPerWeek: merged.loyalty.streakTargetDays,
          rewardPoints: merged.loyalty.streakRewardPoints,
        },
      }));
      try {
        window.localStorage.setItem(SITE_CONFIG_STORAGE_KEY, JSON.stringify(merged));
      } catch {
        // ignore quota error
      }
    } catch {
      // offline / unreachable fallback
    }
  }, []);

  const syncTrackedOrdersFromServer = useCallback(async () => {
    const ids = ordersRef.current.map((o) => o.id).filter(Boolean);
    if (ids.length === 0) return;
    const remoteList = await fetchTrackedOrderStatuses(ids).catch(() => []);
    if (remoteList.length === 0) return;
    const byId = new Map(remoteList.map((r) => [r.id, r]));
    setOrders((prev) => {
      let changed = false;
      const next = prev.map((localOrder) => {
        const remote = byId.get(localOrder.id);
        if (!remote) return localOrder;
        const mappedStatus = mapOpsStatusToStorefront(remote.status, localOrder.fulfillmentMethod);
        const mappedPay = mapOpsPaymentToStorefront(remote.paymentStatus);
        if (mappedStatus !== localOrder.status || mappedPay !== localOrder.paymentStatus) {
          changed = true;
          return {
            ...localOrder,
            status: mappedStatus,
            paymentStatus: mappedPay,
          };
        }
        return localOrder;
      });
      return changed ? next : prev;
    });
  }, []);

  const syncMemberFromServer = useCallback(async (redirectIfAuth = false) => {
    const serverMember: ServerMemberProfile | null = await restoreMemberSession();
    if (!serverMember) {
      setCustomer((prev) =>
        prev.isAuthenticated ? { ...prev, isAuthenticated: false, isGuest: false } : prev
      );
      return;
    }
    setCustomer((prev) => ({
      ...prev,
      isAuthenticated: true,
      isGuest: false,
      memberId: serverMember.memberCode,
      name: serverMember.name,
      phone: serverMember.phone,
      email: serverMember.email || prev.email,
      tier: serverMember.tier,
      availablePoints: serverMember.points,
      lifetimePoints: serverMember.lifetimePoints,
    }));
    if (redirectIfAuth) {
      setRoute((cur) => (cur === 'auth' ? 'home' : cur));
    }
  }, []);

  // Initial server hydration + real-time SSE updates for menu, stock, option groups, order status, and member points
  useEffect(() => {
    void pullLatestSiteConfig();
    void syncTrackedOrdersFromServer();
    if (!detectInternalPortalEntry()) {
      void syncMemberFromServer(true);
    }
    const unsubscribe = subscribeLiveEvents(
      {
        'site-config:updated': () => {
          void pullLatestSiteConfig();
        },
        'orders:updated': () => {
          void syncTrackedOrdersFromServer();
        },
        'members:updated': () => {
          void syncMemberFromServer(false);
        },
        'notifications:event': (payload) => {
          const ev = payload.event as RenderedNotificationEvent | undefined;
          if (!ev || !ev.targetRoles?.includes('customer')) return;
          if (ev.channels?.toast) {
            showToast(`${ev.title}: ${ev.body}`, ev.priority === 'urgent' ? 'error' : 'info');
          }
          if (!getUserNotifMuted('member')) {
            playNotificationSound(ev.soundPreset, ev.volume);
          }
          if (ev.channels?.browserPush) {
            void triggerBrowserPush(ev.title, ev.body);
          }
        },
      },
      {
        onReconnect: () => {
          void pullLatestSiteConfig();
          void syncTrackedOrdersFromServer();
          if (!detectInternalPortalEntry()) {
            void syncMemberFromServer(false);
          }
        },
      }
    );
    return () => {
      unsubscribe();
    };
  }, [pullLatestSiteConfig, syncTrackedOrdersFromServer, syncMemberFromServer]);

  const dismissToast = (id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const showToast = (message: string, tone: 'success' | 'info' | 'error' = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  };

  const updateSiteConfig = async (next: SiteConfig) => {
    const merged = mergeSiteConfig(next);
    setSiteConfig(merged);
    // Keep active vouchers and streak settings synced with white-label Back Office changes
    setVouchers((prev) =>
      merged.loyalty.vouchers.map((nv) => {
        const existing = prev.find((ov) => ov.id === nv.id);
        return existing ? { ...nv, claimed: existing.claimed, used: existing.used } : nv;
      })
    );
    setCustomer((prev) => ({
      ...prev,
      weeklyStreak: {
        ...prev.weeklyStreak,
        targetDaysPerWeek: merged.loyalty.streakTargetDays,
        rewardPoints: merged.loyalty.streakRewardPoints,
      },
    }));

    try {
      window.localStorage.setItem(SITE_CONFIG_STORAGE_KEY, JSON.stringify(merged));
    } catch {
      // ignore storage quota errors for large local images
    }
    setSiteConfigSaving(true);
    try {
      const bearer = siteConfigAuthGetterRef.current
        ? await siteConfigAuthGetterRef.current().catch(() => null)
        : null;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (bearer) {
        headers.Authorization = `Bearer ${bearer}`;
      }
      const res = await fetch('/api/site-config', {
        method: 'PUT',
        credentials: 'include',
        headers,
        body: JSON.stringify({ config: merged }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as { error?: string } | null;
        showToast(err?.error || 'Tersimpan lokal, server gagal sinkron', 'info');
      } else {
        showToast('Pengaturan Back Office disimpan & tersinkronisasi live ke storefront!');
      }
    } catch {
      showToast('Pengaturan diterapkan lokal', 'info');
    } finally {
      setSiteConfigSaving(false);
    }
  };

  const resetSiteConfig = async () => {
    setSiteConfig(DEFAULT_SITE_CONFIG);
    setVouchers(DEFAULT_SITE_CONFIG.loyalty.vouchers);
    setCustomer((prev) => ({
      ...prev,
      weeklyStreak: {
        ...prev.weeklyStreak,
        targetDaysPerWeek: DEFAULT_SITE_CONFIG.loyalty.streakTargetDays,
        rewardPoints: DEFAULT_SITE_CONFIG.loyalty.streakRewardPoints,
      },
    }));
    try {
      window.localStorage.removeItem(SITE_CONFIG_STORAGE_KEY);
    } catch {
      // ignore
    }
    setSiteConfigSaving(true);
    try {
      const bearer = siteConfigAuthGetterRef.current
        ? await siteConfigAuthGetterRef.current().catch(() => null)
        : null;
      const headers: Record<string, string> = {
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (bearer) {
        headers.Authorization = `Bearer ${bearer}`;
      }
      const res = await fetch('/api/site-config/reset', {
        method: 'POST',
        credentials: 'include',
        headers,
      });
      if (!res.ok) {
        showToast('Dikembalikan lokal, login Owner/Manager diperlukan untuk reset server', 'info');
      } else {
        showToast('Seluruh tampilan & brand dikembalikan ke pengaturan default KOJI SPACE');
      }
    } catch {
      showToast('Dikembalikan ke default KOJI SPACE', 'info');
    } finally {
      setSiteConfigSaving(false);
    }
  };

  const closeGuestGate = () => setGuestGateFeature(null);
  const openGuestGate = (featureLabel: string) => setGuestGateFeature(featureLabel);
  const openOnboarding = (prefill?: OnboardingPrefill | null) => {
    setGuestGateFeature(null);
    setOnboardingPrefill(prefill || null);
    setOnboardingOpen(true);
  };
  const closeOnboarding = () => {
    setOnboardingOpen(false);
    setOnboardingPrefill(null);
  };

  const navigate = (to: AppRoute) => {
    if (route === 'back_office' && to !== 'back_office' && typeof window !== 'undefined') {
      const path = window.location.pathname.toLowerCase().replace(/\/+$/, '');
      if (['/staff', '/admin', '/backoffice', '/back-office'].includes(path)) {
        window.history.replaceState({}, '', '/');
      }
    }
    const isRestrictedVisitor = customer.isGuest || !customer.isAuthenticated;
    if (isRestrictedVisitor && !GUEST_ALLOWED_ROUTES.includes(to)) {
      setDrawerOpen(false);
      setGuestGateFeature(FEATURE_LABELS[to] || 'Fitur Khusus Member');
      showToast(`Masuk atau daftar akun ${siteConfig.branding.memberAppName} untuk mengakses fitur ini`, 'info');
      return;
    }
    setRoute(to);
    setDrawerOpen(false);
    setGuestGateFeature(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const login = (payload: LoginPayload) => {
    const isGuest = Boolean(payload.isGuest);
    const resolvedName = isGuest ? `Tamu ${siteConfig.branding.brandPrefix}` : payload.name || INITIAL_CUSTOMER.name;
    const resolvedPoints = isGuest
      ? 0
      : typeof payload.points === 'number'
      ? payload.points
      : INITIAL_CUSTOMER.availablePoints;
    const resolvedLifetime = isGuest
      ? 0
      : typeof payload.lifetimePoints === 'number'
      ? payload.lifetimePoints
      : resolvedPoints;
    setCustomer((prev) => ({
      ...prev,
      isAuthenticated: !isGuest,
      isGuest,
      memberId: isGuest ? prev.memberId : payload.memberId || prev.memberId,
      name: resolvedName,
      phone: isGuest ? '' : payload.phone !== undefined ? payload.phone : prev.phone,
      email: isGuest ? '' : payload.email !== undefined ? payload.email : prev.email,
      tier: isGuest ? 'Seed' : payload.tier || prev.tier,
      availablePoints: resolvedPoints,
      lifetimePoints: resolvedLifetime,
    }));
    if (isGuest) {
      setCart([]);
      setSelectedVoucherId(null);
    }
    setGuestGateFeature(null);
    if (!payload.silentToast) {
      const firstName = resolvedName.split(' ')[0];
      showToast(
        isGuest
          ? 'Masuk ke Mode Tamu (Eksplorasi Publik)'
          : `Halo ${firstName}! Selamat datang di ${siteConfig.branding.memberAppName}.`
      );
    }
    if (!payload.skipNavigate) {
      if (isGuest && pendingShortcut === 'wifi') {
        setRoute('wifi');
        setPendingShortcut(null);
      } else {
        setRoute('home');
      }
      setDrawerOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const logout = () => {
    void logoutMemberSession();
    void signOut(auth).catch(() => undefined);
    setCustomer((prev) => ({
      ...prev,
      isAuthenticated: false,
      isGuest: false,
    }));
    setCart([]);
    setGuestGateFeature(null);
    showToast('Anda telah keluar dari akun', 'info');
    setRoute('auth');
    setDrawerOpen(false);
  };

  const updateCustomer = (patch: Partial<CustomerProfile>) => {
    if (customer.isGuest || !customer.isAuthenticated) {
      openGuestGate('Pengaturan Profil Member');
      return;
    }
    setCustomer((prev) => ({ ...prev, ...patch }));
    if (customer.memberId && (patch.name !== undefined || patch.phone !== undefined)) {
      void updateOwnMemberProfile(customer.memberId, {
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.phone !== undefined ? { phone: patch.phone } : {}),
      }).catch(() => undefined);
    }
    showToast('Profil berhasil diperbarui');
  };

  const toggleFavorite = (productId: string) => {
    if (customer.isGuest || !customer.isAuthenticated) {
      openGuestGate('Simpan Menu Favorit');
      return;
    }
    setCustomer((prev) => {
      const exists = prev.favorites.includes(productId);
      const next = exists
        ? prev.favorites.filter((id) => id !== productId)
        : [...prev.favorites, productId];
      showToast(exists ? 'Dihapus dari favorit' : 'Ditambahkan ke favorit', 'info');
      return { ...prev, favorites: next };
    });
  };

  const selectTable = (table: TableInfo) => {
    if (!table.available) {
      showToast(`Meja ${table.number} sedang terisi`, 'error');
      return;
    }
    setSelectedTable(table);
    setFulfillmentMethod('dine_in');
  };

  const selectAddress = (addr: DeliveryAddress) => {
    setSelectedAddress(addr);
    setFulfillmentMethod('shipping');
  };

  const addOrUpdateAddress = (addr: DeliveryAddress) => {
    setAddresses((prev) => {
      const exists = prev.some((a) => a.id === addr.id);
      return exists ? prev.map((a) => (a.id === addr.id ? addr : a)) : [addr, ...prev];
    });
    setSelectedAddress(addr);
    setFulfillmentMethod('shipping');
    showToast('Alamat pengiriman disimpan');
  };

  const addToCart = (item: Omit<CartItem, 'id'>) => {
    if (customer.isGuest || !customer.isAuthenticated) {
      openGuestGate('Pemesanan & Keranjang Belanja');
      return;
    }
    const matchedProd = products.find((p) => p.id === item.productId);
    if (matchedProd && (matchedProd.available === false || matchedProd.stock === 0)) {
      showToast(`Maaf, ${item.name} sedang habis.`, 'error');
      return;
    }
    const incomingOptKey = serializeSelectedOptionsKey(item.selectedOptions);
    const incomingNotes = (item.notes || '').trim();
    setCart((prev) => {
      const match = prev.find(
        (c) =>
          c.productId === item.productId &&
          serializeSelectedOptionsKey(c.selectedOptions) === incomingOptKey &&
          c.iceLevel === item.iceLevel &&
          c.sugarLevel === item.sugarLevel &&
          (c.notes || '').trim() === incomingNotes &&
          JSON.stringify(c.bundleItems) === JSON.stringify(item.bundleItems)
      );
      if (match) {
        return prev.map((c) =>
          c.id === match.id ? { ...c, quantity: c.quantity + item.quantity } : c
        );
      }
      return [...prev, { ...item, id: `ci-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` }];
    });
    showToast(`Sip! ${item.name} masuk keranjang.`);
  };

  const updateCartItem = (
    id: string,
    patch: {
      quantity: number;
      unitPrice: number;
      selectedOptions: SelectedCartOption[];
      iceLevel?: CartItem['iceLevel'];
      sugarLevel?: CartItem['sugarLevel'];
      notes?: string;
    }
  ) => {
    if (patch.quantity <= 0) {
      setCart((prev) => prev.filter((c) => c.id !== id));
      showToast('Item dihapus dari keranjang', 'info');
      return;
    }
    setCart((prev) =>
      prev.map((c) =>
        c.id === id
          ? {
              ...c,
              quantity: patch.quantity,
              unitPrice: patch.unitPrice,
              selectedOptions: patch.selectedOptions.length > 0 ? patch.selectedOptions : undefined,
              iceLevel: patch.iceLevel,
              sugarLevel: patch.sugarLevel,
              notes: patch.notes,
            }
          : c
      )
    );
    showToast('Pesanan di keranjang diperbarui');
  };

  const updateCartQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.id === id ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  };

  const removeFromCart = (id: string) => {
    setCart((prev) => prev.filter((c) => c.id !== id));
    showToast('Item dihapus dari keranjang', 'info');
  };

  const saveOptionGroup = async (group: MenuOptionGroup, linkedProductIds?: string[]) => {
    const cleanOptions = group.options
      .filter((o) => o.label.trim().length > 0)
      .map((o, idx) => ({
        id: o.id || `${group.id}-opt-${Date.now()}-${idx}`,
        label: o.label.trim(),
        priceDelta: Number.isFinite(Number(o.priceDelta)) ? Math.round(Number(o.priceDelta)) : 0,
      }));
    const cleanGroup: MenuOptionGroup = {
      ...group,
      name: group.name.trim(),
      options: cleanOptions,
    };
    const exists = siteConfig.catalog.optionGroups.some((g) => g.id === cleanGroup.id);
    const nextGroups = exists
      ? siteConfig.catalog.optionGroups.map((g) => (g.id === cleanGroup.id ? cleanGroup : g))
      : [...siteConfig.catalog.optionGroups, cleanGroup];

    const nextProducts =
      linkedProductIds !== undefined
        ? siteConfig.catalog.products.map((p) => {
            const currentIds = Array.isArray(p.optionGroupIds) ? p.optionGroupIds : [];
            const shouldAttach = linkedProductIds.includes(p.id);
            if (shouldAttach) {
              return currentIds.includes(cleanGroup.id)
                ? p
                : { ...p, optionGroupIds: [...currentIds, cleanGroup.id] };
            }
            return currentIds.includes(cleanGroup.id)
              ? { ...p, optionGroupIds: currentIds.filter((id) => id !== cleanGroup.id) }
              : p;
          })
        : siteConfig.catalog.products;

    await updateSiteConfig({
      ...siteConfig,
      catalog: {
        ...siteConfig.catalog,
        optionGroups: nextGroups,
        products: nextProducts,
      },
    });
  };

  const deleteOptionGroup = async (groupId: string) => {
    const nextGroups = siteConfig.catalog.optionGroups.filter((g) => g.id !== groupId);
    const nextProducts = siteConfig.catalog.products.map((p) => ({
      ...p,
      optionGroupIds: (p.optionGroupIds || []).filter((id) => id !== groupId),
    }));
    await updateSiteConfig({
      ...siteConfig,
      catalog: {
        ...siteConfig.catalog,
        optionGroups: nextGroups,
        products: nextProducts,
      },
    });
  };

  const setProductOptionGroups = async (productId: string, optionGroupIds: string[]) => {
    const validIds = optionGroupIds.filter((id) =>
      siteConfig.catalog.optionGroups.some((g) => g.id === id)
    );
    const nextProducts = siteConfig.catalog.products.map((p) =>
      p.id === productId ? { ...p, optionGroupIds: validIds } : p
    );
    await updateSiteConfig({
      ...siteConfig,
      catalog: {
        ...siteConfig.catalog,
        products: nextProducts,
      },
    });
  };

  const upsertStorefrontProduct = async (product: Product) => {
    const exists = siteConfig.catalog.products.some((p) => p.id === product.id);
    const nextProducts = exists
      ? siteConfig.catalog.products.map((p) => (p.id === product.id ? product : p))
      : [...siteConfig.catalog.products, product];
    await updateSiteConfig({
      ...siteConfig,
      catalog: {
        ...siteConfig.catalog,
        products: nextProducts,
      },
    });
  };

  const deleteStorefrontProduct = async (productId: string) => {
    const nextProducts = siteConfig.catalog.products.filter((p) => p.id !== productId);
    await updateSiteConfig({
      ...siteConfig,
      catalog: {
        ...siteConfig.catalog,
        products: nextProducts,
      },
    });
  };

  const clearCart = () => {
    setCart([]);
    setSelectedVoucherId(null);
  };

  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.quantity, 0), [cart]);
  const cartSubtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [cart]
  );

  const redeemPointsForVoucher = (voucherId: string) => {
    const voucher = vouchers.find((v) => v.id === voucherId);
    if (!voucher || voucher.claimed) return;
    if (customer.availablePoints < voucher.pointsCost) {
      showToast(`${siteConfig.branding.pointsCurrencyName} belum mencukupi untuk voucher ini`, 'error');
      return;
    }
    setCustomer((prev) => ({
      ...prev,
      availablePoints: prev.availablePoints - voucher.pointsCost,
    }));
    setVouchers((prev) => prev.map((v) => (v.id === voucherId ? { ...v, claimed: true } : v)));
    setPointTransactions((prev) => [
      {
        id: `pt-${Date.now()}`,
        title: `Tukar voucher ${voucher.title}`,
        dateLabel: 'Baru saja',
        points: -voucher.pointsCost,
        type: 'redeemed',
      },
      ...prev,
    ]);
    showToast(`${voucher.title} berhasil diklaim! Tier tidak berkurang.`);
  };

  const linkReferralCode = (code: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) {
      showToast('Masukkan kode referral terlebih dahulu', 'error');
      return;
    }
    if (clean === customer.referralCode) {
      showToast('Tidak dapat menautkan kode referral milik sendiri', 'error');
      return;
    }
    setCustomer((prev) => ({
      ...prev,
      linkedReferralCode: clean,
      qualifiedReferrals: prev.qualifiedReferrals + 1,
    }));
    showToast(`Kode referral ${clean} berhasil ditautkan`);
  };

  const initiateQrisCheckout = () => {
    if (cart.length === 0) {
      showToast('Keranjang masih kosong', 'error');
      return;
    }
    const activeVoucher = vouchers.find((v) => v.id === selectedVoucherId && v.claimed && !v.used);
    const discount =
      activeVoucher && cartSubtotal >= activeVoucher.minSpend ? activeVoucher.discountAmount : 0;
    const deliveryFee = fulfillmentMethod === 'shipping' ? selectedAddress.fee : 0;
    const total = Math.max(0, cartSubtotal - discount + deliveryFee);

    const prefix = (siteConfig.branding.idPrefix || 'KJ').trim().toUpperCase();
    const newOrderId = `${prefix}-${Math.floor(2610 + Math.random() * 890)}`;
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}.${String(now.getMinutes()).padStart(2, '0')}`;

    const newOrder: Order = {
      id: newOrderId,
      dateLabel: `Hari Ini, ${timeStr}`,
      createdAt: Date.now(),
      status: fulfillmentMethod === 'shipping' ? 'Order Confirmed' : 'Pending',
      fulfillmentMethod,
      tableNumber: fulfillmentMethod === 'dine_in' ? selectedTable.number : undefined,
      tableArea: fulfillmentMethod === 'dine_in' ? selectedTable.area : undefined,
      pickupMethod: fulfillmentMethod === 'takeaway' ? takeawayDetails.pickupMethod : undefined,
      pickupTime: fulfillmentMethod === 'takeaway' ? takeawayDetails.pickupTime : undefined,
      queueNumber:
        fulfillmentMethod === 'takeaway'
          ? `A-${Math.floor(19 + Math.random() * 40)}`
          : undefined,
      deliveryAddress: fulfillmentMethod === 'shipping' ? selectedAddress.street : undefined,
      deliveryDistanceKm: fulfillmentMethod === 'shipping' ? selectedAddress.distanceKm : undefined,
      deliveryFee: fulfillmentMethod === 'shipping' ? selectedAddress.fee : undefined,
      courierNotes: fulfillmentMethod === 'shipping' ? selectedAddress.courierNotes : undefined,
      paymentMethod: 'QRIS',
      paymentStatus: 'Pending',
      items: cart.map((item) => ({
        name: item.name,
        quantity: item.quantity,
        price: item.unitPrice * item.quantity,
        variantLabel: formatSelectedOptionsSummary(item),
        isBundle: item.isBundle,
      })),
      subtotal: cartSubtotal,
      discount,
      total,
      voucherUsed: discount > 0 ? activeVoucher?.title : undefined,
    };

    setOrders((prev) => [newOrder, ...prev]);
    setSelectedOrderId(newOrderId);
    setActiveQrisPayment({
      orderId: newOrderId,
      amount: total,
      qrPayload: '',
      status: 'Pending',
      expiresAt: Date.now() + 15 * 60 * 1000,
    });

    // Sync new storefront order immediately to Back Office server JSON store + SSE broadcast
    const opsOrderPayload = mapStorefrontOrderToOps(
      newOrder,
      customer.name,
      customer.phone,
      customer.memberId
    );
    void createServerOpsOrder({
      ...opsOrderPayload,
      items: cart.map((c) => ({
        productId: c.productId,
        name: c.name,
        price: c.unitPrice,
        qty: c.quantity,
        variant: formatSelectedOptionsSummary(c),
        note: c.notes || undefined,
      })),
      deliveryFee,
      pickupTime: newOrder.pickupTime,
      queueNumber: newOrder.queueNumber,
      voucherUsed: newOrder.voucherUsed,
      createdAt: newOrder.createdAt,
    })
      .then((res) => {
        if (res.order.paymentRef) {
          setActiveQrisPayment((prev) =>
            prev && prev.orderId === newOrderId ? { ...prev, paymentRef: res.order.paymentRef } : prev
          );
        }
      })
      .catch(() => undefined);

    navigate('qris_payment');
  };

  /**
   * Alur QRIS statis: pelanggan scan QR toko, bayar via app bank/e-wallet,
   * lalu menekan "Saya Sudah Bayar" -> order masuk status Menunggu Verifikasi Kasir.
   * Kasir memverifikasi lewat Back Office ("Tandai Lunas") -> status paid.
   */
  const confirmQrisPaid = () => {
    if (!activeQrisPayment) return;
    const { orderId, paymentRef } = activeQrisPayment;
    setActiveQrisPayment((prev) =>
      prev ? { ...prev, status: 'AwaitingVerification' } : prev
    );
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId ? { ...o, paymentStatus: 'AwaitingVerification' } : o
      )
    );
    void patchServerOpsOrder(orderId, {
      paymentRef: paymentRef || `QRIS-${orderId}`,
      paymentStatus: 'pending_verification',
    }).catch(() => undefined);
    showToast('Pembayaran dikirim ke kasir untuk diverifikasi. Mohon menunggu sebentar.', 'info');
  };

  const verifyQrisPayment = (outcome: 'Paid' | 'Failed' | 'Expired') => {
    if (!activeQrisPayment) return;
    const { orderId, amount, paymentRef } = activeQrisPayment;
    const existingOrder = orders.find((o) => o.id === orderId);
    if (outcome === 'Paid' && (activeQrisPayment.status === 'Paid' || existingOrder?.paymentStatus === 'Paid')) {
      showToast('Pembayaran pesanan ini sudah tercatat lunas.', 'info');
      return;
    }
    setActiveQrisPayment((prev) => (prev ? { ...prev, status: outcome } : null));

    if (outcome === 'Paid') {
      const eligibleNet = existingOrder
        ? Math.max(0, existingOrder.subtotal - existingOrder.discount)
        : Math.max(0, amount);
      const earnedPoints = Math.floor(eligibleNet / 5000);
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                paymentStatus: 'Paid',
                status: o.fulfillmentMethod === 'shipping' ? 'Preparing' : 'Brewing',
                pointsAwarded: earnedPoints,
              }
            : o
        )
      );

      if (selectedVoucherId) {
        setVouchers((prev) =>
          prev.map((v) => (v.id === selectedVoucherId ? { ...v, used: true } : v))
        );
      }

      if (earnedPoints > 0) {
        setCustomer((prev) => ({
          ...prev,
          availablePoints: prev.availablePoints + earnedPoints,
          lifetimePoints: prev.lifetimePoints + earnedPoints,
        }));
        setPointTransactions((prev) => [
          {
            id: `pt-${Date.now()}`,
            title: `Belanja bersih Rp ${amount.toLocaleString('id-ID')} (${orderId})`,
            orderId,
            dateLabel: 'Baru saja',
            points: earnedPoints,
            type: 'earned',
          },
          ...prev,
        ]);
      }

      const hour = new Date().getHours();
      setHabitPasses((prev) =>
        prev.map((hp) => {
          const inWindow =
            (hp.id === 'kopag' && hour >= 7 && hour < 12) ||
            (hp.id === 'daylight' && hour >= 12 && hour < 17) ||
            (hp.id === 'after-dark' && hour >= 17 && hour <= 22);
          if (inWindow && amount >= hp.minSpend && hp.visits < hp.targetVisits) {
            return { ...hp, visits: hp.visits + 1 };
          }
          return hp;
        })
      );

      const todayIdx = (new Date().getDay() + 6) % 7;
      setCustomer((prev) => {
        const ws = prev.weeklyStreak;
        if (ws.daysActiveThisWeek[todayIdx]) return prev;
        const nextDays = ws.daysActiveThisWeek.map((d, i) => (i === todayIdx ? true : d));
        const activeCount = nextDays.filter(Boolean).length;
        const prevCount = ws.daysActiveThisWeek.filter(Boolean).length;
        const crossedTarget = prevCount < ws.targetDaysPerWeek && activeCount >= ws.targetDaysPerWeek;
        const nextWeeks = crossedTarget ? ws.currentWeeks + 1 : ws.currentWeeks;
        return {
          ...prev,
          weeklyStreak: {
            ...ws,
            daysActiveThisWeek: nextDays,
            currentWeeks: nextWeeks,
            bestWeeks: Math.max(ws.bestWeeks, nextWeeks),
          },
        };
      });

      clearCart();
      void patchServerOpsOrder(orderId, {
        paymentRef: paymentRef || `QRIS-${orderId}`,
        paymentStatus: 'paid',
        status: 'preparing',
        earnedPoints,
      }).catch(() => undefined);
      showToast(
        `Pembayaran QRIS lunas! +${earnedPoints} ${siteConfig.branding.pointsCurrencyName} & cap streak tercatat.`
      );
    } else if (outcome === 'Failed') {
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, paymentStatus: 'Failed' } : o))
      );
      void patchServerOpsOrder(orderId, {
        paymentRef: paymentRef || `QRIS-${orderId}`,
        paymentStatus: 'unpaid',
      }).catch(() => undefined);
      showToast('Verifikasi pembayaran gagal. Silakan coba ulang.', 'error');
    } else {
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, paymentStatus: 'Expired', status: 'Cancelled' } : o))
      );
      void patchServerOpsOrder(orderId, {
        paymentRef: paymentRef || `QRIS-${orderId}`,
        paymentStatus: 'unpaid',
        status: 'cancelled',
      }).catch(() => undefined);
      showToast('Batas waktu pembayaran QRIS telah berakhir.', 'error');
    }
  };

  const advanceOrderStatus = (orderId: string) => {
    const dineSequence: OrderStatus[] = ['Pending', 'Brewing', 'Ready', 'Served'];
    const shipSequence: OrderStatus[] = [
      'Order Confirmed',
      'Preparing',
      'Ready for Dispatch',
      'On the Way',
      'Delivered',
    ];
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        const seq = o.fulfillmentMethod === 'shipping' ? shipSequence : dineSequence;
        const idx = seq.indexOf(o.status);
        if (idx >= 0 && idx < seq.length - 1) {
          const nextStatus = seq[idx + 1];
          showToast(`Status pesanan ${o.id}: ${nextStatus}`, 'info');
          return { ...o, status: nextStatus };
        }
        return o;
      })
    );
  };

  const reorderOrder = (order: Order) => {
    order.items.forEach((item) => {
      const foundProduct =
        products.find((p) => item.name.toLowerCase().includes(p.name.toLowerCase())) || products[0];
      if (!foundProduct) return;
      const itemGroups = resolveProductOptionGroups(foundProduct, optionGroups);
      const defaultSelected = buildDefaultSelectedOptions(itemGroups);
      const legacy = extractLegacyIceSugar(defaultSelected);
      addToCart({
        productId: foundProduct.id,
        name: item.name,
        image: foundProduct.image,
        cupTint: foundProduct.cupTint,
        unitPrice: Math.round(item.price / item.quantity),
        quantity: item.quantity,
        selectedOptions: defaultSelected.length > 0 ? defaultSelected : undefined,
        iceLevel: legacy.iceLevel,
        sugarLevel: legacy.sugarLevel,
      });
    });
    navigate('cart');
  };

  const openSupportWithOrder = (orderId?: string) => {
    setAttachedOrderContext(orderId || null);
    if (orderId) {
      setChatMessages((prev) => {
        const alreadyHas = prev.some((m) => m.orderContext === orderId);
        if (alreadyHas) return prev;
        return [
          ...prev,
          {
            id: `m-ctx-${Date.now()}`,
            sender: 'support',
            text: `Konteks pesanan ${orderId} telah terhubung otomatis. Apa yang ingin Anda tanyakan mengenai pesanan ini?`,
            timestamp: 'Sekarang',
            orderContext: orderId,
          },
        ];
      });
    }
    navigate('chat');
  };

  const sendChatMessage = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const now = new Date();
    const ts = `${String(now.getHours()).padStart(2, '0')}.${String(now.getMinutes()).padStart(2, '0')}`;
    const userMsg: ChatMessage = {
      id: `m-u-${Date.now()}`,
      sender: 'customer',
      text: clean,
      timestamp: ts,
      orderContext: attachedOrderContext || undefined,
    };
    setChatMessages((prev) => [...prev, userMsg]);

    window.setTimeout(() => {
      let replyText = `Terima kasih telah menghubungi ${siteConfig.storeInfo.name} Support. Tim barista & layanan pelanggan kami siap membantu Anda.`;
      let actionCard: ChatMessage['actionCard'] | undefined;

      const lower = clean.toLowerCase();
      if (lower.includes('pesanan') || lower.includes('kj-')) {
        replyText = `Pesanan ${attachedOrderContext || 'terbaru Anda'} dapat dipantau secara langsung di halaman Tracking Pesanan.`;
        actionCard = {
          title: 'Pantau Status Pesanan',
          subtitle: 'Lihat progres bar & estimasi penyajian.',
          targetRoute: 'track',
        };
      } else if (lower.includes('poin') || lower.includes('voucher')) {
        replyText =
          'Anda memperoleh 1 poin per Rp 10.000 belanja bersih lunas. Tukarkan poin Anda kapan saja di menu Misi & Voucher.';
        actionCard = {
          title: 'Buka Misi & Voucher',
          subtitle: 'Lihat saldo poin & katalog voucher.',
          targetRoute: 'loyalty',
        };
      } else if (lower.includes('wifi')) {
        replyText = `Anda bisa terhubung ke jaringan ${siteConfig.storeInfo.wifiSsid} dengan memindai QR Wi-Fi di menu akses cepat.`;
        actionCard = {
          title: 'Buka QR Wi-Fi',
          subtitle: 'Lihat instruksi koneksi Wi-Fi.',
          targetRoute: 'wifi',
        };
      } else if (lower.includes('meja') || lower.includes('barista') || lower.includes('tisu') || lower.includes('air')) {
        replyText = `Permintaan Layanan Meja untuk ${
          fulfillmentMethod === 'dine_in' ? `Meja ${selectedTable.number} (${selectedTable.area})` : 'pesanan Anda'
        } sudah diteruskan ke bar ${siteConfig.storeInfo.name}.`;
      } else if (lower.includes('pembayaran') || lower.includes('qris')) {
        replyText =
          'Pembayaran QRIS diverifikasi langsung oleh gateway pembayaran kami. Pastikan status di aplikasi berubah menjadi Lunas sebelum meninggalkan halaman.';
      }

      setChatMessages((prev) => [
        ...prev,
        {
          id: `m-s-${Date.now()}`,
          sender: 'support',
          text: replyText,
          timestamp: ts,
          actionCard,
        },
      ]);
    }, 380);
  };

  const requestTableService = (serviceType: string) => {
    const tableInfo =
      fulfillmentMethod === 'dine_in'
        ? `Meja ${selectedTable.number} (${selectedTable.area})`
        : 'Area Dine In';
    sendChatMessage(`Layanan Meja (${tableInfo}): ${serviceType}`);
    showToast(`Permintaan "${serviceType}" dikirim ke barista`);
  };

  const activeOrder = useMemo(() => {
    if (customer.isGuest || !customer.isAuthenticated) return null;
    return (
      orders.find(
        (o) =>
          o.status !== 'Served' && o.status !== 'Delivered' && o.status !== 'Cancelled'
      ) || null
    );
  }, [orders, customer.isGuest, customer.isAuthenticated]);

  const checkInWeeklyStreak = () => {
    if (customer.isGuest || !customer.isAuthenticated) {
      openGuestGate(`Streak Mingguan ${siteConfig.branding.brandPrefix}`);
      return;
    }
    const todayIdx = (new Date().getDay() + 6) % 7;
    if (customer.weeklyStreak.daysActiveThisWeek[todayIdx]) {
      showToast('Check-in streak hari ini sudah tercatat ya!', 'info');
      return;
    }
    let reachedTarget = false;
    setCustomer((prev) => {
      const ws = prev.weeklyStreak;
      const nextDays = ws.daysActiveThisWeek.map((d, i) => (i === todayIdx ? true : d));
      const activeCount = nextDays.filter(Boolean).length;
      const prevCount = ws.daysActiveThisWeek.filter(Boolean).length;
      const crossedTarget = prevCount < ws.targetDaysPerWeek && activeCount >= ws.targetDaysPerWeek;
      reachedTarget = crossedTarget;
      const nextWeeks = crossedTarget ? ws.currentWeeks + 1 : ws.currentWeeks;
      return {
        ...prev,
        weeklyStreak: {
          ...ws,
          daysActiveThisWeek: nextDays,
          currentWeeks: nextWeeks,
          bestWeeks: Math.max(ws.bestWeeks, nextWeeks),
        },
      };
    });
    showToast(
      reachedTarget
        ? 'Mantap! Target streak minggu ini genap, langsung klaim bonus poinmu!'
        : 'Streak hari ini nyala! Semangat nugas atau ngampusnya ya.'
    );
  };

  const claimWeeklyStreakReward = () => {
    if (customer.isGuest || !customer.isAuthenticated) {
      openGuestGate('Klaim Bonus Streak Mingguan');
      return;
    }
    const ws = customer.weeklyStreak;
    const activeCount = ws.daysActiveThisWeek.filter(Boolean).length;
    if (activeCount < ws.targetDaysPerWeek) {
      showToast(
        `Butuh ${ws.targetDaysPerWeek - activeCount} hari aktif lagi minggu ini buat buka bonus!`,
        'info'
      );
      return;
    }
    if (ws.bonusClaimedThisWeek) {
      showToast('Bonus Streak Mingguan untuk pekan ini sudah kamu klaim.', 'info');
      return;
    }
    setCustomer((prev) => ({
      ...prev,
      availablePoints: prev.availablePoints + ws.rewardPoints,
      lifetimePoints: prev.lifetimePoints + ws.rewardPoints,
      weeklyStreak: {
        ...prev.weeklyStreak,
        bonusClaimedThisWeek: true,
      },
    }));
    setPointTransactions((prev) => [
      {
        id: `pt-streak-${Date.now()}`,
        title: `Bonus Streak Mingguan (${ws.currentWeeks} Minggu)`,
        dateLabel: 'Baru saja',
        points: ws.rewardPoints,
        type: 'earned',
      },
      ...prev,
    ]);
    showToast(
      `Yeay! +${ws.rewardPoints} ${siteConfig.branding.pointsCurrencyName} dari Streak Mingguan masuk dompetmu!`
    );
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (detectInternalPortalEntry()) {
      setRoute('back_office');
      const params = new URLSearchParams(window.location.search);
      if (params.has('portal') || params.has('tab')) {
        window.history.replaceState({}, '', window.location.pathname);
      }
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const shortcut = params.get('shortcut');
    const mejaParam = params.get('meja');
    const qrParam = params.get('qr');
    const tabParam = params.get('tab');

    if (mejaParam) {
      const normalized = mejaParam.trim().toUpperCase();
      const matched = TABLES.find(
        (t) =>
          t.number.toUpperCase() === normalized ||
          t.id.toUpperCase() === normalized
      );
      if (matched) {
        setSelectedTable(matched);
        setFulfillmentMethod('dine_in');
        setPendingShortcut('catalog');
        showToast(`Meja ${matched.number} terpilih via QR`, 'info');
      }
    }

    if (qrParam) {
      const normalizedQr = qrParam.trim().toLowerCase();
      if (normalizedQr === 'wifi') {
        setPendingShortcut('wifi');
        setRoute('wifi');
      } else if (normalizedQr === 'bundle') {
        setPendingShortcut('bundle');
      } else if (normalizedQr === 'catalog' || normalizedQr === 'menu') {
        setPendingShortcut('catalog');
      } else if (tabParam) {
        setPendingShortcut(tabParam.toLowerCase());
      }
    } else if (tabParam) {
      setPendingShortcut(tabParam.toLowerCase());
    }

    if (shortcut) {
      setPendingShortcut(shortcut);
      if (shortcut === 'wifi') {
        setRoute('wifi');
      }
    }
    if (shortcut || mejaParam || qrParam || tabParam || params.has('branch') || params.has('source')) {
      const cleanUrl = window.location.pathname;
      window.history.replaceState({}, '', cleanUrl);
    }
  }, []);

  useEffect(() => {
    if (!customer.isAuthenticated || customer.isGuest) return;
    if (pendingShortcut) {
      const target = pendingShortcut;
      setPendingShortcut(null);
      if (['catalog', 'loyalty', 'wifi', 'order_mode', 'bundle'].includes(target)) {
        setRoute(target as AppRoute);
      }
    }
  }, [customer.isAuthenticated, customer.isGuest, pendingShortcut]);

  useEffect(() => {
    setTakeawayDetails((prev) => ({
      ...prev,
      customerName: customer.name,
      phone: customer.phone,
    }));
  }, [customer.name, customer.phone]);

  return (
    <KojiContext.Provider
      value={{
        route,
        navigate,
        drawerOpen,
        setDrawerOpen,
        qrScannerOpen,
        setQrScannerOpen,
        guestGateFeature,
        closeGuestGate,
        openGuestGate,
        onboardingOpen,
        onboardingPrefill,
        openOnboarding,
        closeOnboarding,
        customer,
        login,
        logout,
        updateCustomer,
        toggleFavorite,
        products,
        optionGroups,
        bundles,
        fulfillmentMethod,
        setFulfillmentMethod,
        tables,
        selectedTable,
        selectTable,
        takeawayDetails,
        setTakeawayDetails,
        addresses,
        selectedAddress,
        selectAddress,
        addOrUpdateAddress,
        searchQuery,
        setSearchQuery,
        cart,
        addToCart,
        updateCartItem,
        updateCartQty,
        removeFromCart,
        clearCart,
        cartCount,
        cartSubtotal,
        saveOptionGroup,
        deleteOptionGroup,
        setProductOptionGroups,
        upsertStorefrontProduct,
        deleteStorefrontProduct,
        vouchers,
        selectedVoucherId,
        setSelectedVoucherId,
        redeemPointsForVoucher,
        habitPasses,
        pointTransactions,
        linkReferralCode,
        orders,
        activeOrder,
        selectedOrderId,
        setSelectedOrderId,
        activeQrisPayment,
        initiateQrisCheckout,
        confirmQrisPaid,
        verifyQrisPayment,
        advanceOrderStatus,
        reorderOrder,
        checkInWeeklyStreak,
        claimWeeklyStreakReward,
        chatMessages,
        attachedOrderContext,
        openSupportWithOrder,
        sendChatMessage,
        requestTableService,
        siteConfig,
        siteConfigSaving,
        updateSiteConfig,
        resetSiteConfig,
        registerSiteConfigAuthTokenGetter,
        toasts,
        showToast,
        dismissToast,
      }}
    >
      {children}
    </KojiContext.Provider>
  );
}

export function useKoji() {
  const ctx = useContext(KojiContext);
  if (!ctx) throw new Error('useKoji must be used within KojiProvider');
  return ctx;
}
