import {
  DEFAULT_BRANCHES,
  DEFAULT_STORE_CONFIG,
  WIFI_SECURITY_OPTIONS,
  type PaymentMode,
  type StoreConfig,
} from '../data/kojiOpsData';

export function buildStoreConfigPayload(
  baseConfig: StoreConfig,
  draftOrUpdatedAt: Partial<StoreConfig> | unknown,
  maybeUpdatedAt?: unknown
): Record<string, unknown> {
  const isThreeArg = maybeUpdatedAt !== undefined;
  const draft: StoreConfig = isThreeArg
    ? { ...baseConfig, ...(draftOrUpdatedAt as Partial<StoreConfig>) }
    : baseConfig;
  const updatedAt = isThreeArg ? maybeUpdatedAt : draftOrUpdatedAt;

  const wifiSecurity =
    draft.wifiSecurity && WIFI_SECURITY_OPTIONS.includes(draft.wifiSecurity)
      ? draft.wifiSecurity
      : 'WPA2';

  const branches =
    Array.isArray(draft.branches) && draft.branches.length > 0
      ? draft.branches.slice(0, 20)
      : DEFAULT_BRANCHES;

  const facilities =
    Array.isArray(draft.facilities) && draft.facilities.length > 0
      ? draft.facilities.slice(0, 20)
      : DEFAULT_STORE_CONFIG.facilities || [];

  const paymentMode: PaymentMode = draft.paymentMode === 'midtrans' ? 'midtrans' : 'static_qris';

  return {
    storeName: String(draft.storeName || DEFAULT_STORE_CONFIG.storeName).trim().slice(0, 60) || 'KOJI SPACE',
    tagline: String(draft.tagline || DEFAULT_STORE_CONFIG.tagline).trim().slice(0, 120) || DEFAULT_STORE_CONFIG.tagline,
    address: String(draft.address || DEFAULT_STORE_CONFIG.address).trim().slice(0, 200) || DEFAULT_STORE_CONFIG.address,
    phone: String(draft.phone || DEFAULT_STORE_CONFIG.phone).trim().slice(0, 40) || DEFAULT_STORE_CONFIG.phone,
    email: String(draft.email || DEFAULT_STORE_CONFIG.email).trim().slice(0, 80) || DEFAULT_STORE_CONFIG.email,
    openHours: String(draft.openHours || DEFAULT_STORE_CONFIG.openHours).trim().slice(0, 80) || DEFAULT_STORE_CONFIG.openHours,
    isOpen: Boolean(draft.isOpen),
    bundleDiscount: Math.max(0, Math.min(1000000, Math.round(Number(draft.bundleDiscount || 0)))),
    promoBanner: String(draft.promoBanner || '').trim().slice(0, 160),
    kojiListenNote: String(draft.kojiListenNote || '').trim().slice(0, 180),
    grabFoodUrl: String(draft.grabFoodUrl || '').trim().slice(0, 240),
    shopeeFoodUrl: String(draft.shopeeFoodUrl || '').trim().slice(0, 240),
    goFoodUrl: String(draft.goFoodUrl || '').trim().slice(0, 240),
    paymentGatewayName: String(draft.paymentGatewayName || 'QRIS Koji Space').trim().slice(0, 60),
    qrisMerchantId: String(draft.qrisMerchantId || '').trim().slice(0, 80),
    paymentMode,
    qrisStaticImageUrl: String(draft.qrisStaticImageUrl || '').trim().slice(0, 300),
    midtransClientKey: String(draft.midtransClientKey || '').trim().slice(0, 120),
    midtransMerchantId: String(draft.midtransMerchantId || '').trim().slice(0, 80),
    midtransIsProduction: Boolean(draft.midtransIsProduction),
    midtransServerKey: String(draft.midtransServerKey || '').trim().slice(0, 200),
    storeLat: Number.isFinite(Number(draft.storeLat)) ? Number(draft.storeLat) : DEFAULT_STORE_CONFIG.storeLat,
    storeLng: Number.isFinite(Number(draft.storeLng)) ? Number(draft.storeLng) : DEFAULT_STORE_CONFIG.storeLng,
    attendanceRadiusMeters: Math.max(
      10,
      Math.min(5000, Math.round(Number(draft.attendanceRadiusMeters || 150)))
    ),
    defaultBranchId: String(draft.defaultBranchId || 'koji-malang-griya').trim().slice(0, 64),
    branches,
    wifiSsid: String(draft.wifiSsid || '').trim().slice(0, 64),
    wifiPassword: String(draft.wifiPassword || '').trim().slice(0, 64),
    wifiSecurity,
    wifiNote: String(draft.wifiNote || '').trim().slice(0, 240),
    wifiQrImageUrl: String(draft.wifiQrImageUrl || '').trim().slice(0, 300),
    googleReviewUrl: String(draft.googleReviewUrl || '').trim().slice(0, 300),
    instagramHandle: String(draft.instagramHandle || '').trim().slice(0, 60),
    instagramUrl: String(draft.instagramUrl || '').trim().slice(0, 300),
    facilities,
    heroVideoUrlMyKoji: String(draft.heroVideoUrlMyKoji || '').trim().slice(0, 300),
    heroVideoUrlLanding: String(draft.heroVideoUrlLanding || '').trim().slice(0, 300),
    updatedAt,
  };
}
