import React, { useEffect, useMemo, useState } from 'react';
import { getRedirectResult, onAuthStateChanged, signInWithPopup, signInWithRedirect, User } from 'firebase/auth';
import { collection, doc, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Crop,
  Eye,
  Home,
  Image as ImageIcon,
  Layers,
  Loader2,
  MapPin,
  Palette,
  Plus,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
} from 'lucide-react';
import { useKoji } from '../../context/KojiContext';
import { usePortalSession } from '../../context/PortalSessionContext';
import {
  GOOGLE_FONT_OPTIONS,
  IMAGES,
  OFFICIAL_ASSETS,
  WHITE_LABEL_THEME_PRESETS,
  WhiteLabelThemePreset,
} from '../../data/kojiData';
import {
  AdminUser,
  DEFAULT_QR_TABLES,
  DEFAULT_STORE_CONFIG,
  INITIAL_KOJI_PRODUCTS,
  KojiOrder,
  KojiProduct,
  QrTable,
  StaffRole,
  StoreConfig,
} from '../../data/kojiOpsData';
import { DEFAULT_QR_ENTRIES, QrEntry } from '../../data/kojiGrowthData';
import {
  auth,
  db,
  googleProvider,
  isBootstrapOwnerEmail,
} from '../../firebase';
import { describeAuthFailure, isPopupDismissal, shouldFallbackToRedirect } from '../../utils/authFailure';
import { KojiThemeService } from '../../services/kojiThemeService';
import { ThemeConfigService } from '../../services/themeConfigService';
import { HomeSlideConfig, Product, SiteConfig } from '../../types/koji';
import { resolveProductOptionGroups } from '../../utils/menuOptions';
import { mapStorefrontOrderToOps } from '../../utils/orderStatusSync';
import {
  CoffeeBreakWordmark,
  KojiLogoMark,
  KojiLogoVariant,
  KojiPillarIcon,
  KojiTakeBreakPill,
} from '../shared/KojiBrand';
import { AspectRatioOption, AssetLibrary } from '../shared/AssetLibrary';
import { AssetLibraryView } from './AssetLibraryView';
import { BackOffice } from '../backoffice/BackOffice';
import { ErrorBoundary } from '../backoffice/ErrorBoundary';
import {
  StaffPortalAuthGate,
  type PortalAuthMode,
} from '../backoffice/StaffPortalAuthGate';
import {
  claimOwnerPortalPassword,
  fetchPortalAuthStatus,
  loginWithStaffEmail,
  logoutStaffPortal,
  registerStaffRequest,
  restoreStaffPortalSession,
  type PortalAuthSession,
  type PortalStaffAccount,
} from '../../services/staffPortalAuthService';

type BackOfficeWorkspace = 'ops' | 'cms';
type BackOfficeTab = 'branding' | 'photos' | 'home' | 'about' | 'storeInfo' | 'assets';

const OFFICIAL_PILLAR_PHOTOS: Record<string, string> = {
  coffeetalk: OFFICIAL_ASSETS.pillarCoffeeTalk,
  connect: OFFICIAL_ASSETS.pillarConnect,
  fams: OFFICIAL_ASSETS.pillarFams,
  kojilisten: OFFICIAL_ASSETS.pillarListen,
};

const LOGO_VARIANTS: { id: KojiLogoVariant; label: string; desc: string }[] = [
  { id: 'tri-color', label: 'Tri-Color Official', desc: 'Forest + Leaf + Vermilion' },
  { id: 'amber', label: 'Koji Amber', desc: 'Hangat & Ikonik' },
  { id: 'forest', label: 'Deep Forest', desc: 'Industrial Minimal' },
  { id: 'vermilion', label: 'Vermilion Accent', desc: 'Playground Energetic' },
  { id: 'amber-tile', label: 'Amber Tile', desc: 'Dark Framed App Tile' },
  { id: 'cream', label: 'Warm Cream', desc: 'Light Monochrome' },
];

const PHOTO_PRESETS: { label: string; url: string }[] = [
  { label: 'Outdoor Garden', url: IMAGES.gardenOutdoor },
  { label: 'Cover Everyday Brew', url: OFFICIAL_ASSETS.coverArtwork },
  { label: 'Poster Menu 2026', url: OFFICIAL_ASSETS.menu2026 },
  { label: 'Biji Kopi', url: IMAGES.roastedCoffeeBeans },
  { label: 'Orochi Iced', url: IMAGES.orochiIced },
  { label: 'Dawn Whisper', url: IMAGES.dawnWhisper },
  { label: 'Matcha Miracle', url: IMAGES.matchaMiracle },
  { label: 'Choco Berry', url: IMAGES.chocoBerry },
  { label: 'Batu & Lumut', url: IMAGES.heroStoneBackground },
  { label: 'Daun Tropis', url: IMAGES.botanicalLeaves },
  { label: 'Kopag Card', url: OFFICIAL_ASSETS.kopagCover },
  { label: 'Daylight Card', url: OFFICIAL_ASSETS.daylightCover },
  { label: 'After Dark Card', url: OFFICIAL_ASSETS.afterdarkCover },
];

const PHOTO_SLOTS: {
  key: keyof Omit<SiteConfig['photos'], 'scrimStrength'>;
  label: string;
  usage: string;
  aspect: AspectRatioOption;
  previewAspectClass: string;
}[] = [
  {
    key: 'heroCombo',
    label: 'Hero Utama (Home & Cerita Koji)',
    usage: 'Banner utama Mode Tamu & halaman Cerita Koji',
    aspect: '16:9',
    previewAspectClass: 'aspect-video',
  },
  {
    key: 'authBackground',
    label: 'Background Halaman Masuk / Daftar',
    usage: 'Foto latar layar login di balik panel kaca hitam',
    aspect: '4:5',
    previewAspectClass: 'aspect-[4/3]',
  },
  {
    key: 'spaceInterior',
    label: 'Ruang Indoor Koji Space',
    usage: 'Galeri Cerita Koji & banner Dine In Indoor',
    aspect: '4:3',
    previewAspectClass: 'aspect-[4/3]',
  },
  {
    key: 'gardenOutdoor',
    label: 'Garden & Outdoor Space',
    usage: 'Galeri Cerita Koji & banner Dine In Outdoor',
    aspect: '4:3',
    previewAspectClass: 'aspect-[4/3]',
  },
  {
    key: 'catalogBanner',
    label: 'Banner Promo Katalog',
    usage: 'Banner promo hitam di atas daftar menu',
    aspect: '16:9',
    previewAspectClass: 'aspect-video',
  },
  {
    key: 'bundleBanner',
    label: 'Banner Promo Bundle Hemat',
    usage: 'Header promo Paket Hemat & kartu Home',
    aspect: '16:9',
    previewAspectClass: 'aspect-video',
  },
  {
    key: 'memberBanner',
    label: 'Banner Member & Header Menu Drawer',
    usage: 'Header panel samping member & kartu My Koji',
    aspect: '16:10',
    previewAspectClass: 'aspect-[16/10]',
  },
  {
    key: 'coffeeBeans',
    label: 'Single Origin Beans Poster',
    usage: 'Visual kartu Single-Origin di Cerita Koji',
    aspect: '4:3',
    previewAspectClass: 'aspect-[4/3]',
  },
  {
    key: 'botanicalLeaves',
    label: 'Daun Tropis & Visual Story',
    usage: 'Galeri atmosfer & aksen alam Green Cozy',
    aspect: '4:3',
    previewAspectClass: 'aspect-[4/3]',
  },
];

type CropModalTarget =
  | {
      kind: 'photoSlot';
      key: keyof Omit<SiteConfig['photos'], 'scrimStrength'>;
      title: string;
      initialUrl: string;
      aspect: AspectRatioOption;
      lockAspect: boolean;
      showScrim: boolean;
    }
  | {
      kind: 'slide';
      index: number;
      title: string;
      initialUrl: string;
      aspect: AspectRatioOption;
      lockAspect: boolean;
      showScrim: boolean;
    }
  | {
      kind: 'pillar';
      pillarId: string;
      title: string;
      initialUrl: string;
      aspect: AspectRatioOption;
      lockAspect: boolean;
      showScrim: boolean;
    }
  | {
      kind: 'customLogo' | 'darkLogo';
      title: string;
      initialUrl: string;
      aspect: AspectRatioOption;
      lockAspect: boolean;
      showScrim: boolean;
    };

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5 px-3.5 rounded-2xl bg-koji-canvas border border-koji-border">
      <div className="min-w-0">
        <p className="text-xs sm:text-sm font-semibold text-koji-forest">{label}</p>
        {hint && <p className="text-[11px] text-koji-ink/60 leading-snug">{hint}</p>}
      </div>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        aria-pressed={checked}
        className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 flex items-center ${
          checked ? 'bg-koji-green justify-end' : 'bg-koji-border-muted justify-start'
        }`}
      >
        <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
      </button>
    </div>
  );
}

export function BackOfficeView() {
  const {
    siteConfig,
    siteConfigSaving,
    updateSiteConfig,
    resetSiteConfig,
    navigate,
    showToast,
    orders,
    customer,
    optionGroups,
    saveOptionGroup,
    deleteOptionGroup,
    setProductOptionGroups,
    upsertStorefrontProduct,
    deleteStorefrontProduct,
    registerSiteConfigAuthTokenGetter,
  } = useKoji();

  const [workspace, setWorkspace] = useState<BackOfficeWorkspace>('ops');
  const [activeTab, setActiveTab] = useState<BackOfficeTab>('branding');
  const [draft, setDraft] = useState<SiteConfig>(siteConfig);
  const [confirmReset, setConfirmReset] = useState(false);
  const [cropModal, setCropModal] = useState<CropModalTarget | null>(null);

  // Firebase Auth, Email/Password Portal Session & Operational Back Office Live State
  const [authReady, setAuthReady] = useState(false);
  const [portalSessionChecked, setPortalSessionChecked] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authPendingNotice, setAuthPendingNotice] = useState<{
    name?: string;
    role?: string;
    message: string;
  } | null>(null);
  const [portalSession, setPortalSession] = useState<PortalAuthSession | null>(null);
  const [hasUnclaimedOwner, setHasUnclaimedOwner] = useState(false);
  const [portalAuthMode, setPortalAuthMode] = useState<PortalAuthMode>('login');
  const [prefilledLoginEmail, setPrefilledLoginEmail] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [opsUser, setOpsUser] = useState<User | null>(auth.currentUser);
  const [isOpsAdmin, setIsOpsAdmin] = useState(false);
  const [opsStaffRole, setOpsStaffRole] = useState<StaffRole | null>(null);
  const { activeTenantId } = usePortalSession();
  const activeTenantSlug = (activeTenantId || 'workspace').replace(/^tenant-/, '');

  const isCleanSaaSMode =
    typeof window !== 'undefined' &&
    (window.location.hostname.toLowerCase() === 'usekoji.rawdigital.tech' || import.meta.env.PROD);

  const [opsProducts, setOpsProducts] = useState<KojiProduct[]>(isCleanSaaSMode ? [] : INITIAL_KOJI_PRODUCTS);
  const [hasFirestoreProducts, setHasFirestoreProducts] = useState(false);
  const [qrTables, setQrTables] = useState<QrTable[]>(isCleanSaaSMode ? [] : DEFAULT_QR_TABLES);
  const [hasFirestoreQrTables, setHasFirestoreQrTables] = useState(false);
  const [qrEntries, setQrEntries] = useState<QrEntry[]>(isCleanSaaSMode ? [] : DEFAULT_QR_ENTRIES);
  const [firestoreStoreConfig, setFirestoreStoreConfig] = useState<StoreConfig | null>(null);

  useEffect(() => {
    setDraft(siteConfig);
  }, [siteConfig]);

  // Real-time preview of --koji-primary, --koji-accent, and font family CSS variables while editing
  useEffect(() => {
    ThemeConfigService.applyTheme(draft);
    return () => {
      ThemeConfigService.applyTheme(siteConfig);
    };
  }, [draft, siteConfig]);

  useEffect(() => {
    let unsubAdminDoc: (() => void) | null = null;
    const unsubAuth = onAuthStateChanged(auth, (u) => {
      setOpsUser(u);
      setAuthError(null);
      if (unsubAdminDoc) {
        unsubAdminDoc();
        unsubAdminDoc = null;
      }
      if (!u) {
        setIsOpsAdmin(false);
        setOpsStaffRole(null);
        setAuthReady(true);
        return;
      }
      const isBootstrapOwner = isBootstrapOwnerEmail(u.email);
      if (isBootstrapOwner) {
        setIsOpsAdmin(true);
        setOpsStaffRole('owner');
        setAuthReady(true);
      }
      unsubAdminDoc = onSnapshot(
        doc(db, 'admins', u.uid),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as AdminUser;
            const active = data.active !== false;
            setIsOpsAdmin(active || isBootstrapOwner);
            setOpsStaffRole(isBootstrapOwner ? 'owner' : data.role || 'barista');
          } else {
            setIsOpsAdmin(isBootstrapOwner);
            setOpsStaffRole(isBootstrapOwner ? 'owner' : null);
          }
          setAuthReady(true);
        },
        () => {
          setIsOpsAdmin(isBootstrapOwner);
          setOpsStaffRole(isBootstrapOwner ? 'owner' : null);
          setAuthReady(true);
        }
      );
    });
    return () => {
      unsubAuth();
      if (unsubAdminDoc) unsubAdminDoc();
    };
  }, []);

  // Resume login Google setelah fallback full-page redirect kembali ke portal.
  useEffect(() => {
    let cancelled = false;
    getRedirectResult(auth)
      .then((cred) => {
        if (!cancelled && cred?.user) {
          showToast('Login Google berhasil. Selamat datang di portal!');
        }
      })
      .catch((err) => {
        if (!cancelled) setAuthError(describeAuthFailure(err));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void fetchPortalAuthStatus()
      .then((res) => {
        if (active) setHasUnclaimedOwner(res.hasUnclaimedOwner);
      })
      .catch(() => undefined);

    void restoreStaffPortalSession()
      .then((staff) => {
        if (active && staff) {
          setPortalSession({ token: '', staff });
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setPortalSessionChecked(true);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    registerSiteConfigAuthTokenGetter(async () => {
      if (portalSession?.token) return portalSession.token;
      if (opsUser) {
        try {
          return await opsUser.getIdToken();
        } catch {
          return null;
        }
      }
      return null;
    });
    return () => registerSiteConfigAuthTokenGetter(null);
  }, [opsUser, portalSession?.token, registerSiteConfigAuthTokenGetter]);

  const handlePortalSignIn = async () => {
    setAuthError(null);
    setAuthPendingNotice(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      if (isPopupDismissal(err)) return;
      if (shouldFallbackToRedirect(err)) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return; // full-page Google — dilanjutkan getRedirectResult
        } catch (redirectErr) {
          setAuthError(describeAuthFailure(redirectErr));
          return;
        }
      }
      setAuthError(describeAuthFailure(err));
    }
  };

  const handleEmailLogin = async (email: string, password: string) => {
    setAuthError(null);
    setAuthPendingNotice(null);
    setAuthSubmitting(true);
    try {
      const result = await loginWithStaffEmail(email, password);
      if (result.ok) {
        setPortalSession(result.session);
        return;
      }
      if (result.data.code === 'PENDING_APPROVAL') {
        setAuthPendingNotice({
          name: result.data.staffName,
          role: result.data.requestedRole,
          message:
            result.data.error ||
            'Pengajuan akun tim kamu masih menunggu persetujuan Owner / Manager.',
        });
        return;
      }
      if (result.data.code === 'OWNER_UNCLAIMED') {
        setHasUnclaimedOwner(true);
        setPrefilledLoginEmail(email.toLowerCase());
      }
      setAuthError(result.data.error || 'Email atau password tidak sesuai.');
    } catch {
      setAuthError('Gagal terhubung ke server otentikasi staf.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleRegisterRequest = async (payload: {
    name: string;
    phone: string;
    email: string;
    password: string;
    requestedRole: Exclude<StaffRole, 'owner'>;
    requestedArea: string;
    authMethod: 'email' | 'gmail';
    firebaseUid?: string;
  }): Promise<PortalStaffAccount | null> => {
    setAuthSubmitting(true);
    try {
      const res = await registerStaffRequest(payload);
      if (!res.ok) {
        setAuthError(res.error);
        return null;
      }
      return res.staff;
    } catch {
      setAuthError('Gagal mengirim permintaan akses tim.');
      return null;
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handlePrefillFromGoogle = async (): Promise<{
    email?: string;
    name?: string;
    uid?: string;
  } | null> => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      showToast('Data Gmail berhasil diisi. Lengkapi nomor HP & password lalu kirim request.');
      return {
        email: cred.user.email || undefined,
        name: cred.user.displayName || undefined,
        uid: cred.user.uid,
      };
    } catch (err) {
      if (isPopupDismissal(err)) return null;
      if (shouldFallbackToRedirect(err)) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return null; // full-page Google; hasilnya dilanjutkan getRedirectResult
        } catch (redirectErr) {
          setAuthError(describeAuthFailure(redirectErr));
          return null;
        }
      }
      setAuthError(describeAuthFailure(err));
      return null;
    }
  };

  const handleClaimOwner = async (payload: {
    email: string;
    password: string;
    name: string;
  }) => {
    setAuthSubmitting(true);
    try {
      const res = await claimOwnerPortalPassword(payload);
      if (!res.ok) {
        setAuthError(res.error);
        return;
      }
      setPortalSession(res.session);
      setHasUnclaimedOwner(false);
      showToast('Password Owner berhasil diaktivasi. Selamat datang!');
    } catch {
      setAuthError('Gagal mengaktivasi password Owner.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handlePortalSignOut = async () => {
    await logoutStaffPortal();
    setPortalSession(null);
  };

  useEffect(() => {
    const unsubProds = onSnapshot(
      query(collection(db, 'products'), orderBy('sortOrder', 'asc')),
      (snap) => {
        if (!snap.empty) {
          setHasFirestoreProducts(true);
          setOpsProducts(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<KojiProduct, 'id'>),
            }))
          );
        } else {
          setHasFirestoreProducts(false);
          setOpsProducts(isCleanSaaSMode ? [] : INITIAL_KOJI_PRODUCTS);
        }
      },
      () => {
        setHasFirestoreProducts(false);
        setOpsProducts(isCleanSaaSMode ? [] : INITIAL_KOJI_PRODUCTS);
      }
    );

    const unsubTables = onSnapshot(
      query(collection(db, 'qrTables'), orderBy('tableCode', 'asc')),
      (snap) => {
        if (!snap.empty) {
          setHasFirestoreQrTables(true);
          setQrTables(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<QrTable, 'id'>),
            }))
          );
        } else {
          setHasFirestoreQrTables(false);
          setQrTables(isCleanSaaSMode ? [] : DEFAULT_QR_TABLES);
        }
      },
      () => {
        setHasFirestoreQrTables(false);
        setQrTables(isCleanSaaSMode ? [] : DEFAULT_QR_TABLES);
      }
    );

    const unsubEntries = onSnapshot(
      collection(db, 'qrEntries'),
      (snap) => {
        if (!snap.empty) {
          setQrEntries(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<QrEntry, 'id'>),
            }))
          );
        } else {
          setQrEntries(isCleanSaaSMode ? [] : DEFAULT_QR_ENTRIES);
        }
      },
      () => {
        setQrEntries(isCleanSaaSMode ? [] : DEFAULT_QR_ENTRIES);
      }
    );

    const unsubCfg = onSnapshot(
      doc(db, 'storeConfig', 'main'),
      (snap) => {
        if (snap.exists()) {
          setFirestoreStoreConfig({
            ...DEFAULT_STORE_CONFIG,
            ...(snap.data() as Partial<StoreConfig>),
          });
        }
      },
      () => {
        // Offline / preview fallback uses storefront storeInfo
      }
    );

    return () => {
      unsubProds();
      unsubTables();
      unsubEntries();
      unsubCfg();
    };
  }, []);

  const mergedOpsStoreConfig: StoreConfig = useMemo(() => {
    const cleanBase: StoreConfig = {
      ...DEFAULT_STORE_CONFIG,
      storeName: 'KOJI Workspace',
      tagline: 'F&B & Hospitality Operations',
      address: '',
      phone: '',
      email: '',
      paymentGatewayName: 'QRIS',
      wifiSsid: '',
      wifiNote: '',
      instagramHandle: '',
      instagramUrl: '',
      googleReviewUrl: '',
      promoBanner: '',
    };
    const base = firestoreStoreConfig || (isCleanSaaSMode ? cleanBase : DEFAULT_STORE_CONFIG);
    return {
      ...base,
      storeName: firestoreStoreConfig?.storeName || siteConfig.storeInfo.name || base.storeName,
      tagline: firestoreStoreConfig?.tagline || siteConfig.storeInfo.tagline || base.tagline,
      address: firestoreStoreConfig?.address || siteConfig.storeInfo.address || base.address,
      phone: firestoreStoreConfig?.phone || siteConfig.storeInfo.phone || base.phone,
      email: firestoreStoreConfig?.email || siteConfig.storeInfo.email || base.email,
      openHours: firestoreStoreConfig?.openHours || siteConfig.storeInfo.openingHours || base.openHours,
      wifiSsid: firestoreStoreConfig?.wifiSsid || siteConfig.storeInfo.wifiSsid || base.wifiSsid,
      googleReviewUrl:
        firestoreStoreConfig?.googleReviewUrl || siteConfig.storeInfo.googleReviewUrl || base.googleReviewUrl,
      paymentMode:
        firestoreStoreConfig?.paymentMode || siteConfig.storeInfo.paymentMode || base.paymentMode,
      qrisStaticImageUrl:
        firestoreStoreConfig?.qrisStaticImageUrl ||
        siteConfig.storeInfo.qrisStaticImageUrl ||
        base.qrisStaticImageUrl ||
        '',
      paymentGatewayName:
        firestoreStoreConfig?.paymentGatewayName ||
        siteConfig.storeInfo.paymentGatewayName ||
        base.paymentGatewayName,
      midtransClientKey:
        firestoreStoreConfig?.midtransClientKey ||
        siteConfig.storeInfo.midtransClientKey ||
        base.midtransClientKey ||
        '',
      midtransMerchantId:
        firestoreStoreConfig?.midtransMerchantId ||
        siteConfig.storeInfo.midtransMerchantId ||
        base.midtransMerchantId ||
        '',
      midtransIsProduction:
        firestoreStoreConfig?.midtransIsProduction ??
        siteConfig.storeInfo.midtransIsProduction ??
        base.midtransIsProduction,
    };
  }, [firestoreStoreConfig, siteConfig.storeInfo]);

  const mapStorefrontCategoryToOps = (
    cat: Product['category']
  ): KojiProduct['category'] => {
    if (cat === 'Food') return 'Main Course';
    if (cat === 'Single Origin') return 'Beans 250g';
    return cat as KojiProduct['category'];
  };

  const mapOpsCategoryToStorefront = (
    cat: KojiProduct['category']
  ): Product['category'] => {
    if (cat === 'Main Course') return 'Food';
    if (cat === 'Beans 250g') return 'Single Origin';
    return cat as Product['category'];
  };

  const mergedOpsProducts: KojiProduct[] = useMemo(() => {
    const byId = new Map<string, KojiProduct>();
    siteConfig.catalog.products.forEach((sp, idx) => {
      byId.set(sp.id, {
        id: sp.id,
        name: sp.name,
        category: mapStorefrontCategoryToOps(sp.category),
        price: sp.price,
        description: sp.description,
        ingredients: '',
        color: sp.cupTint || '#14261C',
        badge: sp.isBestSeller ? 'Best Seller' : sp.isNewEssential ? 'New Essential' : '',
        featured3D: Boolean(sp.isBestSeller),
        available: sp.available !== false,
        stock: typeof sp.stock === 'number' ? sp.stock : 30,
        sortOrder: idx + 1,
        imageUrl: sp.image,
      });
    });

    opsProducts.forEach((fp) => {
      const existing = byId.get(fp.id);
      if (existing) {
        byId.set(fp.id, {
          ...existing,
          ...fp,
          imageUrl: fp.imageUrl || existing.imageUrl,
          description: fp.description || existing.description,
        });
      } else {
        byId.set(fp.id, fp);
      }
    });

    return Array.from(byId.values()).sort((a, b) => a.sortOrder - b.sortOrder);
  }, [siteConfig.catalog.products, opsProducts]);

  const productOptionGroupMap = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const p of siteConfig.catalog.products) {
      map[p.id] = resolveProductOptionGroups(p, optionGroups).map((g) => g.id);
    }
    return map;
  }, [siteConfig.catalog.products, optionGroups]);

  const handleSyncStorefrontProduct = async (kp: KojiProduct, optionGroupIds?: string[]) => {
    const existing = siteConfig.catalog.products.find((p) => p.id === kp.id);
    const sfCategory = mapOpsCategoryToStorefront(kp.category);
    const isNonDrink = ['Food', 'Snack', 'Single Origin'].includes(sfCategory);
    const nextProduct: Product = {
      id: kp.id,
      name: kp.name,
      category: sfCategory,
      price: kp.price,
      priceLabel:
        existing?.priceLabel ??
        (kp.price >= 1000 ? `${Math.round(kp.price / 1000)}K` : undefined),
      description: kp.description || existing?.description || kp.name,
      image: kp.imageUrl || existing?.image,
      cupTint: kp.color || existing?.cupTint || '#14261C',
      cupSwirl: existing?.cupSwirl,
      isBeverage: existing ? existing.isBeverage : !isNonDrink,
      isBestSeller: existing?.isBestSeller ?? kp.badge.toLowerCase().includes('best'),
      isNewEssential: existing?.isNewEssential ?? kp.badge.toLowerCase().includes('new'),
      bundleEligible: existing?.bundleEligible ?? !isNonDrink,
      available: kp.available,
      stock: kp.stock,
      optionGroupIds:
        optionGroupIds !== undefined
          ? optionGroupIds
          : existing?.optionGroupIds ?? [],
    };
    await upsertStorefrontProduct(nextProduct);
  };

  const initialPreviewOrders = useMemo<KojiOrder[]>(
    () => orders.map((o) => mapStorefrontOrderToOps(o, customer.name, customer.phone, customer.memberId)),
    [orders, customer.name, customer.phone, customer.memberId]
  );

  const isDirty = JSON.stringify(draft) !== JSON.stringify(siteConfig);

  const handleSave = async () => {
    await updateSiteConfig(draft);
  };

  const handleReset = async () => {
    await resetSiteConfig();
    setConfirmReset(false);
  };

  const applyThemePreset = (preset: WhiteLabelThemePreset) => {
    setDraft((prev) => ({
      ...prev,
      theme: {
        ...prev.theme,
        presetId: preset.id,
        primaryDarkHex: preset.primaryDarkHex,
        botanicalGreenHex: preset.botanicalGreenHex,
        amberAccentHex: preset.amberAccentHex,
        orangeCtaHex: preset.orangeCtaHex,
        warmBgHex: preset.warmBgHex,
        oatCreamHex: preset.oatCreamHex,
        cardSurfaceHex: preset.cardSurfaceHex,
        textPrimaryHex: preset.textPrimaryHex,
      },
    }));
  };

  const handleCropApplied = (dataUrl: string) => {
    if (!cropModal) return;
    if (cropModal.kind === 'customLogo') {
      setDraft((prev) => ({
        ...prev,
        branding: { ...prev.branding, customLogoUrl: dataUrl },
      }));
      showToast('Logo custom dicrop & siap disimpan');
    } else if (cropModal.kind === 'darkLogo') {
      setDraft((prev) => ({
        ...prev,
        branding: { ...prev.branding, darkLogoUrl: dataUrl },
      }));
      showToast('Logo mode gelap dicrop & siap disimpan');
    } else if (cropModal.kind === 'photoSlot') {
      setDraft((prev) => ({
        ...prev,
        photos: { ...prev.photos, [cropModal.key]: dataUrl },
      }));
      showToast(`${cropModal.title} berhasil disesuaikan & masuk draft`);
    } else if (cropModal.kind === 'slide') {
      updateSlide(cropModal.index, { image: dataUrl });
      showToast('Foto slide carousel berhasil dicrop & diterapkan');
    } else if (cropModal.kind === 'pillar') {
      setDraft((prev) => ({
        ...prev,
        about: {
          ...prev.about,
          pillars: prev.about.pillars.map((p) =>
            p.id === cropModal.pillarId ? { ...p, imageUrl: dataUrl } : p
          ),
        },
      }));
      showToast('Foto Highlight Cover (1:1) berhasil dicrop & diterapkan');
    }
    setCropModal(null);
  };

  const updateSlide = (idx: number, patch: Partial<HomeSlideConfig>) => {
    setDraft((prev) => ({
      ...prev,
      home: {
        ...prev.home,
        slides: prev.home.slides.map((s, i) => (i === idx ? { ...s, ...patch } : s)),
      },
    }));
  };

  const addSlide = () => {
    const newSlide: HomeSlideConfig = {
      id: `slide-${Date.now()}`,
      kicker: 'PROMO SPESIAL KOJI',
      titleTop: 'Nikmati Hari',
      titleAccent: 'Lebih Fokus.',
      desc: 'Racikan minuman dan camilan segar siap menemani sesi nongkrong atau nugasmu.',
      cta: 'Lihat Menu',
      to: 'catalog',
      image: draft.photos.heroCombo,
    };
    setDraft((prev) => ({
      ...prev,
      home: { ...prev.home, slides: [...prev.home.slides, newSlide] },
    }));
  };

  const removeSlide = (idx: number) => {
    if (draft.home.slides.length <= 1) {
      showToast('Minimal harus ada 1 slide utama', 'info');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      home: { ...prev.home, slides: prev.home.slides.filter((_, i) => i !== idx) },
    }));
  };

  const previewScrimStyle = KojiThemeService.buildScrimStyle(draft.theme);

  const tabs: { id: BackOfficeTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'branding', label: 'Logo & Ikon', icon: Sparkles },
    { id: 'photos', label: 'Foto & Overlay', icon: ImageIcon },
    { id: 'home', label: 'Mode Home', icon: Home },
    { id: 'about', label: 'Cerita Koji', icon: BookOpen },
    { id: 'storeInfo', label: 'Info & Kontak', icon: MapPin },
    { id: 'assets', label: 'Asset Library Visual', icon: Layers },
  ];

  const activePortalRole: StaffRole | null =
    opsUser && isOpsAdmin
      ? opsStaffRole
      : portalSession?.staff.role ?? null;
  const isOwnerOnly = activePortalRole === 'owner';
  const hasPortalAccess = Boolean((opsUser && isOpsAdmin) || portalSession);

  // Full-Page Strict Role-Gated Internal Portal Auth Gate
  if (!authReady || !portalSessionChecked) {
    return (
      <div className="min-h-[100dvh] w-full bg-[#14261C] text-[#F7F6F2] flex flex-col items-center justify-center p-6 gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-[#EA580C]" />
        <p className="text-xs font-mono tracking-wider uppercase text-white/75">
          Memeriksa sesi staf &amp; admin KOJI SPACE...
        </p>
      </div>
    );
  }

  if (!hasPortalAccess) {
    return (
      <StaffPortalAuthGate
        heroPhoto={siteConfig.photos.gardenOutdoor || IMAGES.gardenOutdoor}
        opsUser={opsUser}
        portalAuthMode={portalAuthMode}
        setPortalAuthMode={setPortalAuthMode}
        hasUnclaimedOwner={hasUnclaimedOwner}
        authSubmitting={authSubmitting}
        authError={authError}
        setAuthError={setAuthError}
        authPendingNotice={authPendingNotice}
        setAuthPendingNotice={setAuthPendingNotice}
        onBackToStorefront={() => window.open(`/s/${activeTenantSlug}`, '_blank', 'noopener,noreferrer')}
        onGoogleSignIn={() => void handlePortalSignIn()}
        onEmailLogin={handleEmailLogin}
        onRegisterRequest={handleRegisterRequest}
        onPrefillFromGoogle={handlePrefillFromGoogle}
        onClaimOwner={handleClaimOwner}
        prefilledLoginEmail={prefilledLoginEmail}
      />
    );
  }

  const cmsContentNode = (
    <div className="max-w-7xl mx-auto w-full space-y-5 font-sans">
      {/* Top Action Header — Unified KOJI Clean Orange CMS */}
      <div className="bg-white border border-[#E3E5E8] rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => navigate('home')}
            aria-label="Preview Storefront"
            title="Preview Storefront"
            className="w-10 h-10 rounded-xl bg-[#F5F6F8] border border-[#E3E5E8] hover:border-[#E85B19] flex items-center justify-center text-[#181B1D] shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFF1E8] text-[#CE480F] text-[10px] font-bold uppercase tracking-wider">
                <SlidersHorizontal className="w-3 h-3 text-[#E85B19]" />
                KOJI Storefront CMS
              </span>
              {isDirty && (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[#A96500] text-[10px] font-bold">
                  Unsaved Changes
                </span>
              )}
            </div>
            <h1 className="font-display font-extrabold text-xl sm:text-2xl text-[#181B1D] mt-1">
              Storefront Identity &amp; Content Studio
            </h1>
            <p className="text-xs text-[#64676D] mt-0.5">
              Configure tenant brand logo, photography, home slides, brand story, and outlet information live.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="px-3.5 h-9 rounded-xl bg-[#F5F6F8] border border-[#E3E5E8] text-xs font-semibold text-[#181B1D] inline-flex items-center gap-1.5 hover:border-[#E85B19] cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            Preview Home
          </button>
          <button
            type="button"
            onClick={() => navigate('landing')}
            className="px-3.5 h-9 rounded-xl bg-[#F5F6F8] border border-[#E3E5E8] text-xs font-semibold text-[#181B1D] inline-flex items-center gap-1.5 hover:border-[#E85B19] cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            Brand Story
          </button>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="px-3.5 h-9 rounded-xl bg-white border border-red-200 text-xs font-semibold text-[#C73535] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Default
            </button>
          ) : (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-red-50 border border-red-200">
              <span className="text-[11px] font-semibold text-[#C73535]">Reset all?</span>
              <button
                type="button"
                onClick={handleReset}
                disabled={siteConfigSaving}
                className="px-2.5 py-1 rounded-lg bg-[#C73535] text-white text-[11px] font-bold cursor-pointer"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-1 rounded-lg bg-white text-[11px] font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleSave}
            disabled={siteConfigSaving}
            className="px-5 h-10 rounded-xl bg-[#E85B19] hover:bg-[#CE480F] disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {siteConfigSaving ? 'Saving...' : 'Save & Publish'}
          </button>
        </div>
      </div>

      {/* Section Tabs — Unified KOJI Clean Orange Segmented Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-[#ECEDE9] border border-[#DFE3DB]">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#E85B19] text-white shadow-xs'
                  : 'text-[#52585D] hover:text-[#181B1D] hover:bg-white/60'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: LOGO & IKON DEPAN */}
      {activeTab === 'branding' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Live Brand & Icon Preview Card */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-[24px] overflow-hidden bg-black text-white p-5 sm:p-6 space-y-5 relative">
              <img
                src={draft.photos.heroCombo}
                alt="Preview Branding"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover object-center opacity-50"
              />
              <div className="absolute inset-0" style={previewScrimStyle} />

              <div className="relative z-10 space-y-4">
                <p className="text-[10px] font-bold uppercase tracking-widest text-koji-amber">
                  LIVE PREVIEW BRAND & IKON
                </p>

                <div className="glassmorphism bg-black/45 flex items-center justify-between gap-3 p-3.5 rounded-2xl">
                  <div className="flex items-center gap-2.5">
                    <KojiLogoMark
                      variant={draft.branding.logoVariant}
                      customLogoUrl={draft.branding.customLogoUrl}
                      darkLogoUrl={draft.branding.darkLogoUrl}
                      darkMode
                      heightPx={draft.branding.desktopLogoHeightPx}
                      className="w-9 h-9"
                    />
                    <div className="text-base leading-none text-white">
                      <span className="font-normal">{draft.branding.brandPrefix}</span>
                      <span className="block font-extrabold">{draft.branding.brandBold}</span>
                    </div>
                  </div>
                  {draft.branding.showCoffeeBreakBadge && (
                    <CoffeeBreakWordmark
                      tone="light"
                      leftLabel={draft.branding.coffeeBreakLeft}
                      rightLabel={draft.branding.coffeeBreakRight}
                      className="text-sm sm:text-base"
                    />
                  )}
                </div>

                {draft.branding.showTakeBreakPill && (
                  <div className="glassmorphism bg-black/45 p-3.5 rounded-2xl flex items-center justify-between">
                    <KojiTakeBreakPill
                      topText={draft.branding.takeBreakTop}
                      bottomText={draft.branding.takeBreakBottom}
                      topBgHex={draft.branding.pillTopBgHex}
                      bottomBgHex={draft.branding.pillBottomBgHex}
                    />
                    <span className="text-[11px] text-koji-cream/75">Ribbon Pill Header</span>
                  </div>
                )}

                <div className="glassmorphism bg-black/45 p-3.5 rounded-2xl space-y-2.5">
                  <p className="text-[10px] uppercase tracking-wider text-koji-cream/70 font-semibold">
                    Highlight Cover Ikon (Cerita Koji)
                  </p>
                  <div className="grid grid-cols-4 gap-2 text-center">
                    {draft.about.pillars.map((p) => (
                      <div key={p.id} className="flex flex-col items-center gap-1">
                        <KojiPillarIcon
                          id={p.id}
                          imageUrl={p.imageUrl}
                          circleBgHex={p.circleBgHex}
                          ringHex={p.ringHex}
                          className="w-11 h-11"
                        />
                        <span className="text-[10px] text-koji-cream font-medium truncate w-full">
                          {p.title}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Branding Form Controls */}
          <div className="lg:col-span-7 space-y-4">
            <div className="koji-card p-5 space-y-4">
              <h2 className="font-display font-bold text-base text-koji-forest">
                Nama Brand & Logo Utama
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Kata Depan Logo</label>
                  <input
                    type="text"
                    value={draft.branding.brandPrefix}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        branding: { ...prev.branding, brandPrefix: e.target.value },
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-koji-canvas border border-koji-border-strong text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Kata Tebal Logo</label>
                  <input
                    type="text"
                    value={draft.branding.brandBold}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        branding: { ...prev.branding, brandBold: e.target.value },
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-koji-canvas border border-koji-border-strong text-sm"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-[11px] font-semibold">Varian Warna Logo 4-Kuadran</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {LOGO_VARIANTS.map((v) => {
                    const active = draft.branding.logoVariant === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            branding: { ...prev.branding, logoVariant: v.id },
                          }))
                        }
                        className={`p-3 rounded-2xl border text-left flex items-center gap-2.5 transition-colors ${
                          active
                            ? 'bg-koji-sage border-koji-green ring-1 ring-koji-green'
                            : 'bg-koji-canvas border-koji-border'
                        }`}
                      >
                        <KojiLogoMark variant={v.id} className="w-8 h-8 shrink-0" />
                        <div className="min-w-0">
                          <p className="font-bold text-xs text-koji-forest truncate">{v.label}</p>
                          <p className="text-[10px] text-koji-ink/60 truncate">{v.desc}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-koji-border">
                <label className="block text-[11px] font-semibold">
                  Upload / URL Logo Custom (Opsional — menggantikan ikon 4-kuadran)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={draft.branding.customLogoUrl}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        branding: { ...prev.branding, customLogoUrl: e.target.value },
                      }))
                    }
                    placeholder="Kosongkan untuk pakai logo resmi KOJI..."
                    className="flex-1 min-w-[200px] px-3.5 py-2.5 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setCropModal({
                        kind: 'customLogo',
                        title: 'Upload & Crop Logo Custom',
                        initialUrl: draft.branding.customLogoUrl || OFFICIAL_ASSETS.logoMark,
                        aspect: '1:1',
                        lockAspect: false,
                        showScrim: false,
                      })
                    }
                    className="px-4 py-2.5 rounded-full bg-koji-forest hover:bg-koji-leaf text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Crop className="w-3.5 h-3.5" />
                    Crop &amp; Upload Logo
                  </button>
                  {draft.branding.customLogoUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          branding: { ...prev.branding, customLogoUrl: '' },
                        }))
                      }
                      className="px-3 py-2.5 rounded-full bg-koji-vermilion/10 text-koji-vermilion text-xs font-bold"
                    >
                      Pakai Logo Bawaan
                    </button>
                  )}
                </div>
              </div>
              <div className="space-y-3 pt-2 border-t border-koji-border">
                <label className="block text-[11px] font-semibold">
                  Upload / URL Logo Mode Gelap (Login, Drawer &amp; Card Dark)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={draft.branding.darkLogoUrl}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        branding: { ...prev.branding, darkLogoUrl: e.target.value },
                      }))
                    }
                    placeholder="Kosongkan untuk pakai ikon SVG bawaan..."
                    className="flex-1 min-w-[200px] px-3.5 py-2.5 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setCropModal({
                        kind: 'darkLogo',
                        title: 'Upload & Crop Logo Mode Gelap',
                        initialUrl: draft.branding.darkLogoUrl || OFFICIAL_ASSETS.logoMark,
                        aspect: '1:1',
                        lockAspect: false,
                        showScrim: false,
                      })
                    }
                    className="px-4 py-2.5 rounded-full bg-koji-forest hover:bg-koji-leaf text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Crop className="w-3.5 h-3.5" />
                    Crop Dark Logo
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        branding: { ...prev.branding, darkLogoUrl: OFFICIAL_ASSETS.logoMark },
                      }))
                    }
                    className="px-3 py-2.5 rounded-full bg-koji-sage text-koji-green text-xs font-bold"
                  >
                    Pakai Logo Resmi KOJI
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                  {(
                    [
                      ['desktopLogoHeightPx', 'Logo Desktop'],
                      ['mobileLogoHeightPx', 'Logo Mobile'],
                      ['authLogoHeightPx', 'Logo Login'],
                      ['drawerLogoHeightPx', 'Logo Drawer'],
                    ] as const
                  ).map(([field, label]) => (
                    <div key={field} className="p-2.5 rounded-xl bg-koji-canvas border border-koji-border space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-semibold">
                        <span>{label}</span>
                        <span className="font-mono text-koji-amber tabular-nums">
                          {draft.branding[field]}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={22}
                        max={56}
                        value={draft.branding[field]}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            branding: { ...prev.branding, [field]: Number(e.target.value) },
                          }))
                        }
                        className="w-full accent-koji-forest"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* White-Label Theme Color Presets & Pickers */}
            <div className="koji-card p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Palette className="w-4 h-4 text-koji-amber" />
                  <h2 className="font-display font-bold text-base text-koji-forest">
                    Palet Warna White-Label & Radius
                  </h2>
                </div>
                <span className="text-[11px] font-semibold text-koji-ink/60">
                  Preset: {draft.theme.presetId}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {WHITE_LABEL_THEME_PRESETS.map((preset) => {
                  const active = draft.theme.presetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyThemePreset(preset)}
                      className={`p-2.5 rounded-2xl border text-left space-y-1.5 transition-colors ${
                        active
                          ? 'bg-koji-sage border-koji-green ring-1 ring-koji-green'
                          : 'bg-koji-canvas border-koji-border'
                      }`}
                    >
                      <div className="flex items-center gap-1">
                        {[
                          preset.primaryDarkHex,
                          preset.botanicalGreenHex,
                          preset.amberAccentHex,
                          preset.oatCreamHex,
                        ].map((hex) => (
                          <span
                            key={hex}
                            className="w-3.5 h-3.5 rounded-full border border-black/10"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                      <p className="text-xs font-bold text-koji-forest truncate">{preset.name}</p>
                      <p className="text-[10px] text-koji-ink/60 line-clamp-1">{preset.desc}</p>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {(
                  [
                    ['primaryDarkHex', 'Primary Dark'],
                    ['botanicalGreenHex', 'Botanical Green'],
                    ['amberAccentHex', 'Amber Accent'],
                    ['orangeCtaHex', 'Tombol CTA'],
                    ['warmBgHex', 'Latar Belakang'],
                    ['oatCreamHex', 'Cream Sekunder'],
                    ['cardSurfaceHex', 'Permukaan Kartu'],
                    ['textPrimaryHex', 'Teks Utama'],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="p-2.5 rounded-xl bg-koji-canvas border border-koji-border flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <span className="block text-[10px] font-bold text-koji-forest truncate">
                        {label}
                      </span>
                      <span className="font-mono text-[10px] text-koji-ink/65 uppercase">
                        {draft.theme[key]}
                      </span>
                    </div>
                    <input
                      type="color"
                      value={draft.theme[key]}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          theme: {
                            ...prev.theme,
                            presetId: 'custom',
                            [key]: e.target.value,
                          },
                        }))
                      }
                      className="w-7 h-7 rounded-lg border-0 bg-transparent cursor-pointer shrink-0"
                    />
                  </label>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-xs font-semibold text-koji-forest">Kelengkungan Kartu (Radius)</span>
                <div className="flex items-center gap-1.5">
                  {(['sharp', 'rounded', 'pill'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          theme: { ...prev.theme, borderRadiusScale: r },
                        }))
                      }
                      className={`px-3 py-1 rounded-full text-xs font-bold capitalize ${
                        draft.theme.borderRadiusScale === r
                          ? 'bg-koji-forest text-white'
                          : 'bg-koji-canvas border border-koji-border text-koji-ink/70'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* White-Label Typography & Font Scaling */}
            <div className="koji-card p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Type className="w-4 h-4 text-koji-amber" />
                <h2 className="font-display font-bold text-base text-koji-forest">
                  Tipografi White-Label & Skala Ukuran Font
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(
                  [
                    ['displayFont', 'Font Judul (Display)', 'display'],
                    ['bodyFont', 'Font Paragraf & UI (Body)', 'body'],
                    ['serifFont', 'Font Aksen Miring (Serif)', 'serif'],
                    ['condensedFont', 'Font Poster Ribbon (Condensed)', 'condensed'],
                  ] as const
                ).map(([key, label, cat]) => (
                  <div key={key}>
                    <label className="block text-[11px] font-semibold mb-1">{label}</label>
                    <select
                      value={draft.typography[key]}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          typography: { ...prev.typography, [key]: e.target.value },
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs font-semibold"
                    >
                      {GOOGLE_FONT_OPTIONS.filter((f) => f.category === cat).map((font) => (
                        <option key={font.family} value={font.family}>
                          {font.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-koji-canvas border border-koji-border space-y-1">
                  <div className="flex justify-between text-[11px] font-semibold">
                    <span>Skala Teks Global</span>
                    <span className="font-mono text-koji-amber tabular-nums">
                      {Math.round(draft.typography.baseFontScale * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.88}
                    max={1.14}
                    step={0.02}
                    value={draft.typography.baseFontScale}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        typography: {
                          ...prev.typography,
                          baseFontScale: Number(e.target.value),
                        },
                      }))
                    }
                    className="w-full accent-koji-forest"
                  />
                </div>
                <div className="p-3 rounded-xl bg-koji-canvas border border-koji-border space-y-1">
                  <div className="flex justify-between text-[11px] font-semibold">
                    <span>Skala Judul Hero</span>
                    <span className="font-mono text-koji-amber tabular-nums">
                      {Math.round(draft.typography.heroTitleScale * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.85}
                    max={1.2}
                    step={0.05}
                    value={draft.typography.heroTitleScale}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        typography: {
                          ...prev.typography,
                          heroTitleScale: Number(e.target.value),
                        },
                      }))
                    }
                    className="w-full accent-koji-forest"
                  />
                </div>
                <div className="p-3 rounded-xl bg-koji-canvas border border-koji-border space-y-1">
                  <label className="block text-[11px] font-semibold">Ketebalan Heading</label>
                  <select
                    value={draft.typography.headingWeight}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        typography: {
                          ...prev.typography,
                          headingWeight: e.target.value as '600' | '700' | '800',
                        },
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-koji-border-strong text-xs font-semibold"
                  >
                    <option value="600">SemiBold (600)</option>
                    <option value="700">Bold (700)</option>
                    <option value="800">ExtraBold (800)</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="koji-card p-5 space-y-4">
              <h2 className="font-display font-bold text-base text-koji-forest">
                Ikon Coffee Break & Lencana Ribbon Depan
              </h2>

              <ToggleRow
                label="Tampilkan Ikon & Teks Coffee (☺)(☺) Break"
                hint="Muncul di halaman Login, Home Tamu, dan Cerita Koji"
                checked={draft.branding.showCoffeeBreakBadge}
                onChange={(val) =>
                  setDraft((prev) => ({
                    ...prev,
                    branding: { ...prev.branding, showCoffeeBreakBadge: val },
                  }))
                }
              />

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Teks Kiri Smiley</label>
                  <input
                    type="text"
                    value={draft.branding.coffeeBreakLeft}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        branding: { ...prev.branding, coffeeBreakLeft: e.target.value },
                      }))
                    }
                    className="w-full px-3.5 py-2 rounded-xl bg-koji-canvas border border-koji-border-strong text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Teks Kanan Smiley</label>
                  <input
                    type="text"
                    value={draft.branding.coffeeBreakRight}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        branding: { ...prev.branding, coffeeBreakRight: e.target.value },
                      }))
                    }
                    className="w-full px-3.5 py-2 rounded-xl bg-koji-canvas border border-koji-border-strong text-sm"
                  />
                </div>
              </div>

              <ToggleRow
                label='Tampilkan Ribbon KOJI "BREAK" / TAKE "SPACE"'
                hint="Lencana dua warna di atas judul utama layar depan"
                checked={draft.branding.showTakeBreakPill}
                onChange={(val) =>
                  setDraft((prev) => ({
                    ...prev,
                    branding: { ...prev.branding, showTakeBreakPill: val },
                  }))
                }
              />

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Teks Ribbon Atas</label>
                  <input
                    type="text"
                    value={draft.branding.takeBreakTop}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        branding: { ...prev.branding, takeBreakTop: e.target.value },
                      }))
                    }
                    className="w-full px-3.5 py-2 rounded-xl bg-koji-canvas border border-koji-border-strong text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Teks Ribbon Bawah</label>
                  <input
                    type="text"
                    value={draft.branding.takeBreakBottom}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        branding: { ...prev.branding, takeBreakBottom: e.target.value },
                      }))
                    }
                    className="w-full px-3.5 py-2 rounded-xl bg-koji-canvas border border-koji-border-strong text-sm"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: FOTO & BLACK OVERLAY SCRIM */}
      {activeTab === 'photos' && (
        <div className="space-y-5">
          <div className="koji-card p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-base text-koji-forest">
                  Intensitas & Arah Layer Hitam Transparan (Seamless Black Scrim)
                </h2>
                <p className="text-xs text-koji-ink/65">
                  Seluruh foto banner & hero memakai layer gradasi hitam mulus tanpa garis potong dan tanpa kabut putih.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {(['soft', 'balanced', 'deep'] as const).map((level) => {
                  const active = draft.photos.scrimStrength === level;
                  const presetOpacity = level === 'soft' ? 0.58 : level === 'deep' ? 0.88 : 0.74;
                  return (
                    <button
                      key={level}
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          photos: { ...prev.photos, scrimStrength: level },
                          theme: { ...prev.theme, scrimOpacity: presetOpacity },
                        }))
                      }
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold capitalize transition-colors ${
                        active
                          ? 'bg-koji-forest text-white'
                          : 'bg-koji-canvas border border-koji-border text-koji-ink/70'
                      }`}
                    >
                      {level === 'soft' ? 'Lembut' : level === 'balanced' ? 'Seimbang' : 'Pekat'}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-koji-border">
              <div className="p-3 rounded-xl bg-koji-canvas border border-koji-border space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-koji-forest">
                  <span>Kepekatan Layer Hitam (Opacity)</span>
                  <span className="font-mono text-koji-amber tabular-nums">
                    {Math.round(draft.theme.scrimOpacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.35}
                  max={0.92}
                  step={0.02}
                  value={draft.theme.scrimOpacity}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      theme: { ...prev.theme, scrimOpacity: Number(e.target.value) },
                    }))
                  }
                  className="w-full accent-koji-forest"
                />
              </div>

              <div className="p-3 rounded-xl bg-koji-canvas border border-koji-border space-y-1.5">
                <span className="block text-xs font-semibold text-koji-forest">
                  Arah Gradasi Hitam Scrim
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['left', 'Kiri → Kanan'],
                      ['bottom', 'Bawah → Atas'],
                      ['radial', 'Radial'],
                    ] as const
                  ).map(([dir, label]) => (
                    <button
                      key={dir}
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          theme: { ...prev.theme, scrimDirection: dir },
                        }))
                      }
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-bold ${
                        draft.theme.scrimDirection === dir
                          ? 'bg-koji-forest text-white'
                          : 'bg-white border border-koji-border-strong text-koji-ink/75'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {PHOTO_SLOTS.map((slot) => {
              const currentUrl = draft.photos[slot.key];
              return (
                <div key={slot.key} className="koji-card p-4 space-y-3">
                  <div className={`relative w-full ${slot.previewAspectClass} rounded-2xl overflow-hidden bg-koji-obsidian`}>
                    <img
                      src={currentUrl}
                      alt={slot.label}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center"
                    />
                    <div className="absolute inset-0" style={previewScrimStyle} />
                    <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-koji-obsidian/80 text-koji-cream text-[10px] font-mono font-bold border border-white/15">
                      {slot.aspect}
                    </span>
                    <div className="absolute bottom-3 left-3.5 right-3.5 text-white">
                      <p className="font-display font-bold text-sm leading-tight">{slot.label}</p>
                      <p className="text-[11px] text-koji-cream/80">{slot.usage}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={currentUrl}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          photos: { ...prev.photos, [slot.key]: e.target.value },
                        }))
                      }
                      placeholder="URL gambar..."
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setCropModal({
                          kind: 'photoSlot',
                          key: slot.key,
                          title: slot.label,
                          initialUrl: currentUrl,
                          aspect: slot.aspect,
                          lockAspect: false,
                          showScrim: true,
                        })
                      }
                      className="px-3.5 py-2 rounded-full bg-koji-forest hover:bg-koji-leaf text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors"
                    >
                      <Crop className="w-3.5 h-3.5" />
                      Crop &amp; Ganti
                    </button>
                  </div>

                  <div className="space-y-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-koji-ink/55">
                      Pilih Cepat dari Galeri Koji:
                    </p>
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                      {PHOTO_PRESETS.map((preset) => {
                        const selected = currentUrl === preset.url;
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() =>
                              setDraft((prev) => ({
                                ...prev,
                                photos: { ...prev.photos, [slot.key]: preset.url },
                              }))
                            }
                            className={`px-2.5 py-1 rounded-full text-[10px] font-semibold whitespace-nowrap shrink-0 border transition-colors inline-flex items-center gap-1 ${
                              selected
                                ? 'bg-koji-amber text-white border-koji-amber'
                                : 'bg-koji-canvas text-koji-forest border-koji-border'
                            }`}
                          >
                            {selected && <Check className="w-2.5 h-2.5" />}
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: MODE HOME */}
      {activeTab === 'home' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            {/* Guest Home Config */}
            <div className="koji-card p-5 space-y-3.5">
              <h2 className="font-display font-bold text-base text-koji-forest">
                Mode Tamu (Guest Home)
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Label Notice Atas</label>
                  <input
                    type="text"
                    value={draft.home.guestNoticeBadge}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        home: { ...prev.home, guestNoticeBadge: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Kicker Hero Tamu</label>
                  <input
                    type="text"
                    value={draft.home.guestHeroKicker}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        home: { ...prev.home, guestHeroKicker: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold mb-1">Teks Info Mode Tamu</label>
                <input
                  type="text"
                  value={draft.home.guestNoticeText}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      home: { ...prev.home, guestNoticeText: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Judul Awal</label>
                  <input
                    type="text"
                    value={draft.home.guestHeroTitleTop}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        home: { ...prev.home, guestHeroTitleTop: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Kata Aksen Oranye</label>
                  <input
                    type="text"
                    value={draft.home.guestHeroAccent}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        home: { ...prev.home, guestHeroAccent: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Judul Akhir</label>
                  <input
                    type="text"
                    value={draft.home.guestHeroEnd}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        home: { ...prev.home, guestHeroEnd: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold mb-1">Subjudul Hero</label>
                <textarea
                  rows={2}
                  value={draft.home.guestHeroSubline}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      home: { ...prev.home, guestHeroSubline: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs"
                />
              </div>

              <div className="space-y-2 pt-1">
                <ToggleRow
                  label="Tampilkan Highlight Menu di Mode Tamu"
                  checked={draft.home.showGuestHighlights}
                  onChange={(val) =>
                    setDraft((prev) => ({
                      ...prev,
                      home: { ...prev.home, showGuestHighlights: val },
                    }))
                  }
                />
                <ToggleRow
                  label="Tampilkan Daftar Benefit My Koji di Mode Tamu"
                  checked={draft.home.showGuestBenefits}
                  onChange={(val) =>
                    setDraft((prev) => ({
                      ...prev,
                      home: { ...prev.home, showGuestBenefits: val },
                    }))
                  }
                />
              </div>
            </div>

            {/* Member Home Toggles */}
            <div className="koji-card p-5 space-y-3.5">
              <h2 className="font-display font-bold text-base text-koji-forest">
                Visibilitas Bagian Mode Member Home
              </h2>
              <p className="text-xs text-koji-ink/65">
                Aktifkan atau sembunyikan blok fitur di halaman beranda member tanpa ubah kode.
              </p>

              <div className="space-y-2.5">
                <ToggleRow
                  label="Sapaan Persona Hangat (Kopi / Cuaca / Kampus)"
                  hint="Kartu sapaan hangat personal berdasarkan waktu hari"
                  checked={draft.home.showPersonaBanner}
                  onChange={(val) =>
                    setDraft((prev) => ({
                      ...prev,
                      home: { ...prev.home, showPersonaBanner: val },
                    }))
                  }
                />
                <ToggleRow
                  label="Kartu Paket Hemat / Habit Pass"
                  hint="Kartu samping carousel pada tampilan desktop"
                  checked={draft.home.showPaketHemat}
                  onChange={(val) =>
                    setDraft((prev) => ({
                      ...prev,
                      home: { ...prev.home, showPaketHemat: val },
                    }))
                  }
                />
                <ToggleRow
                  label="Streak Mingguan (Check-in Hari Aktif)"
                  hint="Kartu target check-in ngopi mingguan berhadiah poin"
                  checked={draft.home.showWeeklyStreak}
                  onChange={(val) =>
                    setDraft((prev) => ({
                      ...prev,
                      home: { ...prev.home, showWeeklyStreak: val },
                    }))
                  }
                />
              </div>
            </div>
          </div>

          {/* Hero Carousel Slides Editor */}
          <div className="koji-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-base text-koji-forest">
                  Slide Banner Utama (Member Home)
                </h2>
                <p className="text-xs text-koji-ink/65">
                  Setiap slide menggunakan foto full-bleed dengan layer gradasi hitam otomatis.
                </p>
              </div>
              <button
                type="button"
                onClick={addSlide}
                className="px-4 py-2 rounded-full bg-koji-forest text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Slide
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {draft.home.slides.map((slide, idx) => (
                <div
                  key={slide.id}
                  className="rounded-2xl border border-koji-border bg-koji-canvas p-3.5 space-y-3"
                >
                  <div className="relative h-28 rounded-xl overflow-hidden bg-black">
                    <img
                      src={slide.image}
                      alt={slide.titleTop}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center"
                    />
                    <div className="absolute inset-0" style={previewScrimStyle} />
                    <div className="absolute bottom-2 left-3 right-3 text-white">
                      <p className="text-[9px] font-bold uppercase text-koji-amber">{slide.kicker}</p>
                      <p className="font-display font-bold text-sm leading-tight">
                        {slide.titleTop} <span className="italic text-koji-amber">{slide.titleAccent}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeSlide(idx)}
                      aria-label="Hapus Slide"
                      className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/65 text-white flex items-center justify-center hover:bg-koji-vermilion"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="space-y-2">
                    <input
                      type="text"
                      value={slide.kicker}
                      onChange={(e) => updateSlide(idx, { kicker: e.target.value })}
                      placeholder="Kicker"
                      className="w-full px-3 py-1.5 rounded-lg bg-white border border-koji-border-strong text-xs"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={slide.titleTop}
                        onChange={(e) => updateSlide(idx, { titleTop: e.target.value })}
                        placeholder="Judul Utama"
                        className="px-3 py-1.5 rounded-lg bg-white border border-koji-border-strong text-xs"
                      />
                      <input
                        type="text"
                        value={slide.titleAccent}
                        onChange={(e) => updateSlide(idx, { titleAccent: e.target.value })}
                        placeholder="Aksen Oranye"
                        className="px-3 py-1.5 rounded-lg bg-white border border-koji-border-strong text-xs"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={slide.desc}
                      onChange={(e) => updateSlide(idx, { desc: e.target.value })}
                      placeholder="Deskripsi singkat"
                      className="w-full px-3 py-1.5 rounded-lg bg-white border border-koji-border-strong text-xs"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={slide.cta}
                        onChange={(e) => updateSlide(idx, { cta: e.target.value })}
                        placeholder="Teks Tombol"
                        className="px-3 py-1.5 rounded-lg bg-white border border-koji-border-strong text-xs"
                      />
                      <select
                        value={slide.to}
                        onChange={(e) =>
                          updateSlide(idx, {
                            to: e.target.value as HomeSlideConfig['to'],
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-koji-border-strong text-xs"
                      >
                        <option value="bundle">Ke Bundle</option>
                        <option value="catalog">Ke Menu</option>
                        <option value="dine_in">Ke Dine In</option>
                        <option value="loyalty">Ke Misi & Poin</option>
                      </select>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={slide.image}
                        onChange={(e) => updateSlide(idx, { image: e.target.value })}
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white border border-koji-border-strong text-xs"
                      >
                        {!PHOTO_PRESETS.some((p) => p.url === slide.image) && (
                          <option value={slide.image}>Foto Custom / Crop Tersimpan</option>
                        )}
                        {PHOTO_PRESETS.map((p) => (
                          <option key={p.url} value={p.url}>
                            Foto: {p.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          setCropModal({
                            kind: 'slide',
                            index: idx,
                            title: `Slide Banner #${idx + 1}`,
                            initialUrl: slide.image,
                            aspect: '16:9',
                            lockAspect: true,
                            showScrim: true,
                          })
                        }
                        className="px-3 py-1.5 rounded-full bg-koji-forest hover:bg-koji-leaf text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0 transition-colors"
                      >
                        <Crop className="w-3 h-3" />
                        Crop
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: ABOUT / CERITA KOJI */}
      {activeTab === 'about' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            <div className="koji-card p-5 space-y-3.5">
              <h2 className="font-display font-bold text-base text-koji-forest">
                Narasi About & Cerita Koji Space
              </h2>

              <div>
                <label className="block text-[11px] font-semibold mb-1">Hero Konsep Badge</label>
                <input
                  type="text"
                  value={draft.about.heroBadge}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      about: { ...prev.about, heroBadge: e.target.value },
                    }))
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold mb-1">Hero Subline</label>
                <textarea
                  rows={2}
                  value={draft.about.heroSubline}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      about: { ...prev.about, heroSubline: e.target.value },
                    }))
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs sm:text-sm"
                />
              </div>

              <div className="pt-2 border-t border-koji-border space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Kicker Cerita</label>
                  <input
                    type="text"
                    value={draft.about.storyKicker}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        about: { ...prev.about, storyKicker: e.target.value },
                      }))
                    }
                    className="w-full px-3.5 py-2 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={draft.about.storyTitle}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        about: { ...prev.about, storyTitle: e.target.value },
                      }))
                    }
                    placeholder="Judul Awal"
                    className="px-3 py-2 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs"
                  />
                  <input
                    type="text"
                    value={draft.about.storyAccent}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        about: { ...prev.about, storyAccent: e.target.value },
                      }))
                    }
                    placeholder="Kata Aksen"
                    className="px-3 py-2 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs"
                  />
                  <input
                    type="text"
                    value={draft.about.storyTitleEnd}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        about: { ...prev.about, storyTitleEnd: e.target.value },
                      }))
                    }
                    placeholder="Judul Akhir"
                    className="px-3 py-2 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Paragraf Cerita Koji</label>
                  <textarea
                    rows={3}
                    value={draft.about.storyBody}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        about: { ...prev.about, storyBody: e.target.value },
                      }))
                    }
                    className="w-full px-3.5 py-2 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs sm:text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="koji-card p-5 space-y-3">
              <h2 className="font-display font-bold text-base text-koji-forest">
                Kontrol Bagian Halaman About / Cerita Koji
              </h2>
              <ToggleRow
                label="Tampilkan Menu & Kombo 3 Waktu (Kopag, Daylight, After Dark)"
                checked={draft.about.showDaypartCombos}
                onChange={(val) =>
                  setDraft((prev) => ({
                    ...prev,
                    about: { ...prev.about, showDaypartCombos: val },
                  }))
                }
              />
              <ToggleRow
                label="Tampilkan 4 Pilar Highlight Komunitas Koji"
                checked={draft.about.showPillars}
                onChange={(val) =>
                  setDraft((prev) => ({
                    ...prev,
                    about: { ...prev.about, showPillars: val },
                  }))
                }
              />
              <ToggleRow
                label="Tampilkan Koleksi Single-Origin 250g"
                checked={draft.about.showSingleOrigins}
                onChange={(val) =>
                  setDraft((prev) => ({
                    ...prev,
                    about: { ...prev.about, showSingleOrigins: val },
                  }))
                }
              />
              <ToggleRow
                label="Tampilkan Footer Kontak & Alamat Outlet"
                checked={draft.about.showFooterContact}
                onChange={(val) =>
                  setDraft((prev) => ({
                    ...prev,
                    about: { ...prev.about, showFooterContact: val },
                  }))
                }
              />
            </div>
          </div>

          {/* 4 Pillars Editor */}
          <div className="koji-card p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-koji-amber" />
              <h2 className="font-display font-bold text-base text-koji-forest">
                4 Pilar Highlight Cover (Coffe_Talk, ©Connect, Fams, KojiListen™)
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {draft.about.pillars.map((pillar, idx) => (
                <div
                  key={pillar.id}
                  className="p-4 rounded-2xl bg-koji-canvas border border-koji-border space-y-3"
                >
                  <div className="flex items-center gap-3">
                    <KojiPillarIcon
                      id={pillar.id}
                      imageUrl={pillar.imageUrl}
                      circleBgHex={pillar.circleBgHex}
                      ringHex={pillar.ringHex}
                      className="w-12 h-12 shrink-0"
                    />
                    <div className="flex-1 grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-koji-ink/60 mb-0.5">
                          Judul Ikon
                        </label>
                        <input
                          type="text"
                          value={pillar.title}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              about: {
                                ...prev.about,
                                pillars: prev.about.pillars.map((p, i) =>
                                  i === idx ? { ...p, title: e.target.value } : p
                                ),
                              },
                            }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-koji-border-strong text-xs font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-koji-ink/60 mb-0.5">
                          Sub-Label
                        </label>
                        <input
                          type="text"
                          value={pillar.kicker}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              about: {
                                ...prev.about,
                                pillars: prev.about.pillars.map((p, i) =>
                                  i === idx ? { ...p, kicker: e.target.value } : p
                                ),
                              },
                            }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-koji-border-strong text-xs"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Highlight Cover Photo Upload + URL + Colors */}
                  <div className="p-3 rounded-xl bg-white border border-koji-border-strong space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase text-koji-green">
                        Foto Highlight Cover
                      </span>
                      <div className="flex items-center gap-1.5">
                        {OFFICIAL_PILLAR_PHOTOS[pillar.id] && (
                          <button
                            type="button"
                            onClick={() =>
                              setDraft((prev) => ({
                                ...prev,
                                about: {
                                  ...prev.about,
                                  pillars: prev.about.pillars.map((p, i) =>
                                    i === idx
                                      ? { ...p, imageUrl: OFFICIAL_PILLAR_PHOTOS[pillar.id] }
                                      : p
                                  ),
                                },
                              }))
                            }
                            className="px-2 py-1 rounded-full bg-koji-sage text-koji-green text-[10px] font-bold"
                          >
                            Foto Resmi
                          </button>
                        )}
                        {pillar.imageUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setDraft((prev) => ({
                                ...prev,
                                about: {
                                  ...prev.about,
                                  pillars: prev.about.pillars.map((p, i) =>
                                    i === idx ? { ...p, imageUrl: '' } : p
                                  ),
                                },
                              }))
                            }
                            className="px-2 py-1 rounded-full bg-koji-canvas border border-koji-border-strong text-koji-ink/70 text-[10px] font-semibold"
                          >
                            Pakai Vektor
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={pillar.imageUrl || ''}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            about: {
                              ...prev.about,
                              pillars: prev.about.pillars.map((p, i) =>
                                i === idx ? { ...p, imageUrl: e.target.value } : p
                              ),
                            },
                          }))
                        }
                        placeholder="URL foto bulat..."
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-koji-canvas border border-koji-border-strong text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setCropModal({
                            kind: 'pillar',
                            pillarId: pillar.id,
                            title: `Highlight Cover: ${pillar.title}`,
                            initialUrl: pillar.imageUrl || OFFICIAL_PILLAR_PHOTOS[pillar.id] || draft.photos.heroCombo,
                            aspect: '1:1',
                            lockAspect: true,
                            showScrim: false,
                          })
                        }
                        className="px-3 py-1.5 rounded-full bg-koji-forest hover:bg-koji-leaf text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0 transition-colors"
                      >
                        <Crop className="w-3 h-3" />
                        Crop 1:1
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-0.5">
                      <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-koji-canvas border border-koji-border-strong text-[10px] font-semibold cursor-pointer">
                        <span>Warna Latar</span>
                        <input
                          type="color"
                          value={pillar.circleBgHex || draft.theme.amberAccentHex}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              about: {
                                ...prev.about,
                                pillars: prev.about.pillars.map((p, i) =>
                                  i === idx ? { ...p, circleBgHex: e.target.value } : p
                                ),
                              },
                            }))
                          }
                          className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
                        />
                      </label>
                      <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-koji-canvas border border-koji-border-strong text-[10px] font-semibold cursor-pointer">
                        <span>Warna Bingkai</span>
                        <input
                          type="color"
                          value={pillar.ringHex || draft.theme.botanicalGreenHex}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              about: {
                                ...prev.about,
                                pillars: prev.about.pillars.map((p, i) =>
                                  i === idx ? { ...p, ringHex: e.target.value } : p
                                ),
                              },
                            }))
                          }
                          className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
                        />
                      </label>
                    </div>
                  </div>

                  <input
                    type="text"
                    value={pillar.summary}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        about: {
                          ...prev.about,
                          pillars: prev.about.pillars.map((p, i) =>
                            i === idx ? { ...p, summary: e.target.value } : p
                          ),
                        },
                      }))
                    }
                    placeholder="Ringkasan"
                    className="w-full px-3 py-1.5 rounded-lg bg-white border border-koji-border-strong text-xs"
                  />

                  <textarea
                    rows={2}
                    value={pillar.detail}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        about: {
                          ...prev.about,
                          pillars: prev.about.pillars.map((p, i) =>
                            i === idx ? { ...p, detail: e.target.value } : p
                          ),
                        },
                      }))
                    }
                    placeholder="Detail program"
                    className="w-full px-3 py-1.5 rounded-lg bg-white border border-koji-border-strong text-xs"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: INFO & KONTAK */}
      {activeTab === 'storeInfo' && (
        <div className="koji-card p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="font-display font-bold text-base text-koji-forest">
              Update Info Outlet, Jam Operasional, Wi-Fi & Kontak Resmi
            </h2>
            <p className="text-xs text-koji-ink/65">
              Perubahan info ini langsung tersinkron ke Footer Cerita Koji, Header Drawer, Struk Koji, dan halaman Wi-Fi.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {(
              [
                ['name', 'Nama Outlet'],
                ['tagline', 'Tagline Brand'],
                ['concept', 'Konsep Outlet'],
                ['address', 'Alamat Lengkap'],
                ['shortAddress', 'Alamat Singkat'],
                ['openingHours', 'Jam Operasional'],
                ['phone', 'Nomor Telepon / WhatsApp'],
                ['email', 'Email Resmi'],
                ['instagram', 'Instagram Handle'],
                ['wifiSsid', 'Nama Jaringan Wi-Fi (SSID)'],
                ['googleReviewUrl', 'Link Google Maps / Review'],
                ['creativeCredit', 'Kredit Desain / Studio'],
                ['copyright', 'Teks Hak Cipta'],
              ] as const
            ).map(([field, label]) => (
              <div key={field}>
                <label className="block text-[11px] font-semibold mb-1">{label}</label>
                <input
                  type="text"
                  value={draft.storeInfo[field]}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      storeInfo: { ...prev.storeInfo, [field]: e.target.value },
                    }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-koji-canvas border border-koji-border-strong text-xs sm:text-sm"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'assets' && (
        <div className="koji-card p-3 sm:p-5">
          <AssetLibraryView embeddedInBackOffice />
        </div>
      )}

      {/* AssetLibrary Crop & Scrim Modal */}
      {cropModal && (
        <AssetLibrary
          open={Boolean(cropModal)}
          title={cropModal.title}
          initialImageUrl={cropModal.initialUrl}
          recommendedAspect={cropModal.aspect}
          lockAspect={cropModal.lockAspect}
          showScrimPreviewDefault={cropModal.showScrim}
          maxOutputDimension={
            cropModal.kind === 'customLogo' || cropModal.kind === 'darkLogo' || cropModal.kind === 'pillar'
              ? 512
              : 1440
          }
          theme={draft.theme}
          onClose={() => setCropModal(null)}
          onApply={(result) => handleCropApplied(result.dataUrl)}
        />
      )}
    </div>
  );

  return (
    <div className="min-h-[100dvh] w-full overflow-x-hidden bg-koji-canvas text-koji-ink">
      <ErrorBoundary>
        <BackOffice
          user={opsUser}
          isAdmin={isOpsAdmin}
          staffRole={activePortalRole}
          portalStaff={portalSession?.staff ?? null}
          portalToken={portalSession?.token ?? null}
          onPortalSignOut={() => void handlePortalSignOut()}
          products={mergedOpsProducts}
          optionGroups={optionGroups}
          productOptionGroupMap={productOptionGroupMap}
          onSaveOptionGroup={saveOptionGroup}
          onDeleteOptionGroup={deleteOptionGroup}
          onAssignProductOptionGroups={setProductOptionGroups}
          onSyncStorefrontProduct={handleSyncStorefrontProduct}
          onDeleteStorefrontProduct={deleteStorefrontProduct}
          qrTables={qrTables}
          qrEntries={qrEntries}
          storeConfig={mergedOpsStoreConfig}
          hasFirestoreProducts={hasFirestoreProducts}
          hasFirestoreQrTables={hasFirestoreQrTables}
          initialPreviewOrders={initialPreviewOrders}
          defaultPreviewMode={false}
          workspace={isOwnerOnly ? workspace : 'ops'}
          onChangeWorkspace={isOwnerOnly ? setWorkspace : undefined}
          canAccessCms={isOwnerOnly}
          cmsContent={isOwnerOnly ? cmsContentNode : undefined}
          onBackToStorefront={() => window.open(`/s/${activeTenantSlug}`, '_blank', 'noopener,noreferrer')}
        />
      </ErrorBoundary>
    </div>
  );
}
