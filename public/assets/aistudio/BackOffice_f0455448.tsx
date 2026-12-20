import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  ArrowDownToLine,
  ArrowLeft,
  Award,
  Boxes,
  Camera,
  Check,
  CheckCircle2,
  ChevronsLeft,
  Coffee,
  CircleUserRound,
  CreditCard,
  LayoutDashboard,
  Loader2,
  LocateFixed,
  LogOut,
  MapPin,
  MessageCircle,
  MonitorCheck,
  PanelLeft,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
  TrendingUp,
  Upload,
  Users,
  Video,
  Wand2,
  Wifi,
  X,
} from 'lucide-react';
import {
  AdminUser,
  AttendanceRecord,
  DEFAULT_BRANCHES,
  DEFAULT_QR_TABLES,
  DEFAULT_STORE_CONFIG,
  INITIAL_KOJI_PRODUCTS,
  INITIAL_WAREHOUSE_ITEMS,
  InventoryLog,
  KojiMember,
  KojiOrder,
  KojiProduct,
  KojiRedemption,
  ORDER_CHANNELS,
  OrderChannel,
  OrderStatus,
  PRODUCT_CATEGORIES,
  PaymentStatus,
  ProductCategory,
  ProductRecipe,
  QrTable,
  StaffRole,
  StoreConfig,
  WIFI_SECURITY_OPTIONS,
  WarehouseItem,
  WifiSecurityType,
  buildInitialRecipes,
  computeMemberTier,
  formatIDR,
  formatKojiDateTime,
  getFirestoreTimestampMs,
  getOrderPaymentExpiresAtMs,
  getProductImageUrl,
} from '../data/kojiData';
import {
  CrmAutomationRule,
  CrmLogEntry,
  DEFAULT_CRM_AUTOMATIONS,
  DEFAULT_DAYPART_BUNDLES,
  DEFAULT_GROWTH_CONFIG,
  DEFAULT_HABIT_CAMPAIGNS,
  DEFAULT_MARKETING_CAMPAIGNS,
  DEFAULT_QR_ENTRIES,
  DaypartBundle,
  QrEntry,
  FullCircleClaim,
  GrowthAuditLog,
  GrowthGuardrailConfig,
  HabitPassCampaign,
  HabitVisitRecord,
  MarketingCampaign,
  MemberExceptionRequest,
  PointLedgerEntry,
  ReferralRecord,
  TABLE_SERVICE_OPTIONS,
  TableServiceRequest,
} from '../data/kojiGrowthData';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from '../firebase';
import { describeFirestoreFailure } from '../utils/firestoreFailure';
import {
  buildQrTablePayload,
  isValidTableCode,
  normalizeTableCode,
  scopeQrTables,
} from '../utils/qrTablePayload';
import { buildStoreConfigPayload } from '../utils/storeConfigPayload';
import { describeAuthFailure, isPopupDismissal } from '../utils/authFailure';
import {
  QR_ENTRY_DESTINATIONS,
  QR_ENTRY_TYPES,
  normalizeQrEntryDraft,
  validateQrEntryDraft,
  type QrEntryDraft,
} from '../utils/qrEntryPayload';
import { getMemberBalances } from '../utils/kojiFlywheelEngine';
import {
  cancelExpiredOrderAtomic,
  computeOrderCogs,
  confirmOrderAndDeductWarehouse,
} from '../utils/warehouseInventory';
import { AttendanceTab } from './AttendanceTab';
import { GrowthFlywheelTab } from './GrowthFlywheelTab';
import { KdsDrawerTab, KdsOrderDrawer } from './KdsOrderDrawer';
import { KdsOrdersBoard } from './KdsOrdersBoard';
import { KojiLogoMark } from './KojiBrand';
import { PosConsole } from './PosConsole';
import { QrCodeBox } from './QrCodeBox';
import { QrTablePrintModal } from './QrTablePrintModal';
import { WarehouseRecipeTab } from './WarehouseRecipeTab';
import {
  CommandHeader,
  DrillDownPanel,
  FloorMapper,
  NerveDrawer,
  NervePanel,
  OperationsIntelligence,
  RoleLegend,
  ServiceDesk,
  TableDetailDrawer,
  TABLE_STATUS_META,
  type TableStatus,
  buildIntelligence,
  buildLiveTables,
  type DrillKey,
} from './CommandCenter';
import { ordersForTable, useNerveCenter, type NerveEvent } from '../utils/kojiNerveEngine';

interface BackOfficeProps {
  user: User | null;
  isAdmin: boolean;
  staffRole: StaffRole | null;
  products: KojiProduct[];
  qrTables: QrTable[];
  qrEntries: QrEntry[];
  storeConfig: StoreConfig;
  hasFirestoreProducts: boolean;
  hasFirestoreQrTables: boolean;
  onBackToStorefront: () => void;
}

type AdminTab =
  | 'overview'
  | 'nerve'
  | 'floor'
  | 'service'
  | 'growth'
  | 'pos'
  | 'orders'
  | 'products'
  | 'warehouse'
  | 'members'
  | 'channels'
  | 'attendance'
  | 'settings'
  | 'staff';

const ORDER_STATUS_META: Record<OrderStatus, { label: string; badge: string }> = {
  pending: { label: 'Pending', badge: 'bg-amber-100 text-amber-900 border-amber-300' },
  preparing: { label: 'Preparing', badge: 'bg-sky-100 text-sky-900 border-sky-300' },
  ready: { label: 'Ready', badge: 'bg-emerald-100 text-emerald-900 border-emerald-300' },
  completed: { label: 'Completed', badge: 'bg-neutral-200 text-neutral-800 border-neutral-300' },
  cancelled: { label: 'Cancelled', badge: 'bg-red-100 text-red-900 border-red-300' },
};

const PAY_STATUS_META: Record<PaymentStatus, { label: string; cls: string }> = {
  unpaid: { label: 'Unpaid', cls: 'bg-amber-50 text-amber-900 border-amber-200' },
  waiting_payment: { label: 'Waiting Gateway', cls: 'bg-sky-50 text-sky-900 border-sky-200' },
  paid: { label: 'Paid', cls: 'bg-emerald-50 text-emerald-900 border-emerald-200' },
  refunded: { label: 'Refunded', cls: 'bg-neutral-100 text-neutral-700 border-neutral-300' },
};

const ROLE_LABELS: Record<StaffRole, string> = {
  owner: 'Owner (Adhib)',
  manager: 'Store Manager',
  kasir: 'Kasir / Frontliner',
  barista: 'Barista Lapangan',
  runner: 'Runner / Kitchen',
};

/** Sidebar grouping: keeps 12 menu items scannable instead of one long list. */
const NAV_GROUPS: { label: string; ids: AdminTab[] }[] = [
  { label: 'Command Center', ids: ['floor', 'service', 'nerve'] },
  { label: 'Ringkasan', ids: ['overview', 'growth'] },
  { label: 'Operasional', ids: ['pos', 'orders', 'attendance'] },
  { label: 'Toko & Stok', ids: ['products', 'warehouse'] },
  { label: 'Pelanggan', ids: ['members', 'channels'] },
  { label: 'Sistem', ids: ['settings', 'staff'] },
];

const NEXT_STATUS: Partial<Record<OrderStatus, { status: OrderStatus; action: string }>> = {
  pending: { status: 'preparing', action: 'Mulai Racik (Preparing)' },
  preparing: { status: 'ready', action: 'Tandai Ready' },
  ready: { status: 'completed', action: 'Selesaikan' },
};

function slugifyId(name: string): string {
  const cleaned = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s_-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 56);
  return cleaned || `koji-${Date.now().toString(36)}`;
}

function formatTimestamp(ts: KojiOrder['createdAt']): string {
  if (!ts) return 'Baru saja';
  try {
    const date = ts instanceof Date ? ts : new Date(ts.seconds * 1000);
    return date.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export function BackOffice({
  user,
  isAdmin,
  staffRole,
  products,
  qrTables,
  qrEntries,
  storeConfig,
  hasFirestoreProducts,
  hasFirestoreQrTables,
  onBackToStorefront,
}: BackOfficeProps) {
  const effectiveRole: StaffRole =
    user?.email === BOOTSTRAP_ADMIN_EMAIL ? 'owner' : staffRole || 'barista';
  const isOwner = effectiveRole === 'owner';
  const isManagerOrOwner = effectiveRole === 'owner' || effectiveRole === 'manager';

  const [tab, setTab] = useState<AdminTab>(
    effectiveRole === 'owner' || effectiveRole === 'manager' ? 'overview' : 'pos'
  );

  // =========================================================
  // SIDEBAR: collapse (desktop), drawer (mobile), remember state
  // =========================================================
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('koji_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem('koji_sidebar_collapsed', sidebarCollapsed ? '1' : '0');
    } catch {
      // ignore private-mode storage failures
    }
  }, [sidebarCollapsed]);

  useEffect(() => {
    if (!mobileNavOpen) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileNavOpen]);

  useEffect(() => {
    // Close the mobile drawer whenever the tab changes.
    setMobileNavOpen(false);
  }, [tab]);

  // =========================================================
  // AUTO-HIDE SIDEBAR: collapses to the icon rail after 5s idle,
  // expands again on pointer/keyboard activity (desktop only).
  // Manual collapse still wins and persists.
  // =========================================================
  const [autoHidden, setAutoHidden] = useState(false);
  const isRail = sidebarCollapsed || autoHidden;
  const asideRef = useRef<HTMLElement | null>(null);
  const pointerInsideRail = useRef(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        // Never collapse while the cursor is resting on the menu itself.
        if (pointerInsideRail.current) {
          arm();
          return;
        }
        setAutoHidden(true);
      }, 5000);
    };
    const revealAndArm = () => {
      setAutoHidden(false);
      arm();
    };
    const onMove = (e: PointerEvent) => {
      const t = e.target as Node | null;
      pointerInsideRail.current = Boolean(asideRef.current && t && asideRef.current.contains(t));
      // Wake up when the cursor reaches the left edge or lands on the rail.
      if (pointerInsideRail.current || e.clientX <= 16) revealAndArm();
    };
    const onKey = () => revealAndArm();
    arm();
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onMove, { passive: true });
    window.addEventListener('keydown', onKey);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onMove);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const [orders, setOrders] = useState<KojiOrder[]>([]);
  const [tableServiceRequests, setTableServiceRequests] = useState<TableServiceRequest[]>([]);
  const [members, setMembers] = useState<KojiMember[]>([]);
  const [redemptions, setRedemptions] = useState<KojiRedemption[]>([]);
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [warehouseItems, setWarehouseItems] = useState<WarehouseItem[]>([]);
  const [recipes, setRecipes] = useState<ProductRecipe[]>([]);
  const [inventoryLogs, setInventoryLogs] = useState<InventoryLog[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [growthConfig, setGrowthConfig] = useState<GrowthGuardrailConfig>(DEFAULT_GROWTH_CONFIG);
  const [habitCampaigns, setHabitCampaigns] = useState<HabitPassCampaign[]>(DEFAULT_HABIT_CAMPAIGNS);
  const [daypartBundles, setDaypartBundles] = useState<DaypartBundle[]>(DEFAULT_DAYPART_BUNDLES);
  const [hasFirestoreGrowth, setHasFirestoreGrowth] = useState<boolean | null>(null);
  const [habitVisits, setHabitVisits] = useState<HabitVisitRecord[]>([]);
  const [pointLedger, setPointLedger] = useState<PointLedgerEntry[]>([]);
  const [memberExceptions, setMemberExceptions] = useState<MemberExceptionRequest[]>([]);
  const [fullCircleClaims, setFullCircleClaims] = useState<FullCircleClaim[]>([]);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [crmAutomations, setCrmAutomations] = useState<CrmAutomationRule[]>(DEFAULT_CRM_AUTOMATIONS);
  const [crmLogs, setCrmLogs] = useState<CrmLogEntry[]>([]);
  const [auditLogs, setAuditLogs] = useState<GrowthAuditLog[]>([]);
  const [marketingCampaigns, setMarketingCampaigns] = useState<MarketingCampaign[]>(
    DEFAULT_MARKETING_CAMPAIGNS
  );
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Order Management Filters & Detail / KDS Preferences
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | OrderStatus>('all');
  const [orderChannelFilter, setOrderChannelFilter] = useState<'all' | OrderChannel>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<KojiOrder | null>(null);
  const [posPrefillTable, setPosPrefillTable] = useState<string | null>(null);
  const [kdsDrawerTab, setKdsDrawerTab] = useState<KdsDrawerTab>('detail');
  const [kdsDark, setKdsDark] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('koji_kds_dark') === '1';
    } catch {
      return false;
    }
  });

  // Products Filters & Editor
  const [prodSearch, setProdSearch] = useState('');
  const [prodCatFilter, setProdCatFilter] = useState<'all' | ProductCategory>('all');
  const [editingProd, setEditingProd] = useState<KojiProduct | null>(null);
  const [isNewProd, setIsNewProd] = useState(false);
  const [confirmDeleteProdId, setConfirmDeleteProdId] = useState<string | null>(null);
  const [confirmDeleteOrderId, setConfirmDeleteOrderId] = useState<string | null>(null);

  // Full HD Transparent PNG Uploader state
  const [pngProcessing, setPngProcessing] = useState(false);
  const [pngStage, setPngStage] = useState('');
  const [pngTolerance, setPngTolerance] = useState(26);
  const [lastUploadedDataUrl, setLastUploadedDataUrl] = useState<string | null>(null);
  const [pngMeta, setPngMeta] = useState<{
    width: number;
    height: number;
    sizeBytes: number;
  } | null>(null);
  const [pngError, setPngError] = useState<string | null>(null);

  // Koji People Member Form
  const [memberSearch, setMemberSearch] = useState('');
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberPhone, setNewMemberPhone] = useState('');
  const [newMemberEmail, setNewMemberEmail] = useState('');

  // QR Table Form, Edit & Real Printable Modal
  const [newTableCode, setNewTableCode] = useState('');
  const [newTableLabel, setNewTableLabel] = useState('');
  const [newTableArea, setNewTableArea] = useState<QrTable['area']>('Indoor AC');
  const [newTableCapacity, setNewTableCapacity] = useState<number>(2);
  const [editingTable, setEditingTable] = useState<QrTable | null>(null);
  const [confirmDeleteTableId, setConfirmDeleteTableId] = useState<string | null>(null);
  const [printModal, setPrintModal] = useState<{
    open: boolean;
    tableId: string | null;
    entryId?: string | null;
  }>({
    open: false,
    tableId: null,
    entryId: null,
  });

  // QR Venue / Wi-Fi / Campaign entries (collection `qrEntries`)
  const blankQrEntryDraft = (branchId: string): QrEntryDraft => ({
    id: '',
    slug: '',
    qrType: 'public',
    title: '',
    subtitle: '',
    branchId: branchId || DEFAULT_BRANCHES[0].id,
    zone: '',
    tableCode: '',
    campaignId: '',
    source: '',
    destinationTab: 'welcome',
    active: true,
  });
  const [newQrEntry, setNewQrEntry] = useState<QrEntryDraft>(() =>
    blankQrEntryDraft('')
  );
  const [editingQrEntry, setEditingQrEntry] = useState<QrEntryDraft | null>(null);
  const [confirmDeleteEntryId, setConfirmDeleteEntryId] = useState<string | null>(null);

  // =========================================================
  // COMMAND CENTER: floor selection, drawers, drill-down, range
  // =========================================================
  const [floorSelectedCode, setFloorSelectedCode] = useState<string | null>(null);
  const [nerveOpen, setNerveOpen] = useState(false);
  const [focusedServiceId, setFocusedServiceId] = useState<string | null>(null);
  const [drillKey, setDrillKey] = useState<DrillKey | null>(null);
  const [intelRange, setIntelRange] = useState<1 | 7 | 30>(1);
  // Spec §4 operational filters: narrow the table + record metrics without
  // touching the underlying listeners (Date and Branch already come from the
  // range chips and the header branch selector).
  const [intelArea, setIntelArea] = useState<string>('all');
  const [intelStatus, setIntelStatus] = useState<'all' | TableStatus>('all');
  const [activeBranchId, setActiveBranchId] = useState<string>(
    () => storeConfig.defaultBranchId || storeConfig.branches?.[0]?.id || ''
  );

  // Settings Form
  const [cfgForm, setCfgForm] = useState<StoreConfig>(storeConfig);
  const [savingCfg, setSavingCfg] = useState(false);
  const [gpsCapturing, setGpsCapturing] = useState(false);
  const [wifiQrUploading, setWifiQrUploading] = useState(false);

  // RBAC Staff Form
  const [newStaffUid, setNewStaffUid] = useState('');
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffRole, setNewStaffRole] = useState<StaffRole>('barista');
  const [newStaffArea, setNewStaffArea] = useState('Bar Espresso');
  const [authGateError, setAuthGateError] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3400);
  };

  /**
   * Google sign-in used by the auth gate. popup-closed-by-user and
   * cancelled-popup-request are normal user actions, not failures worth
   * shouting about; everything else must be visible on the gate itself,
   * because the toast tray only renders inside the signed-in layout.
   */
  const handleGateSignIn = async () => {
    setAuthGateError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      if (isPopupDismissal(err)) return;
      console.error('google sign-in failed', err);
      setAuthGateError(describeAuthFailure(err));
    }
  };

  useEffect(() => {
    if (!editingProd) {
      setLastUploadedDataUrl(null);
      setPngMeta(null);
      setPngStage('');
      setPngError(null);
    }
  }, [editingProd === null]);

  const blobToDataUrl = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
      reader.readAsDataURL(blob);
    });

  const processMenuPhotoToPng = async (
    sourceDataUrl: string,
    customTolerance?: number,
    skipNeural = false
  ) => {
    if (!editingProd) return;
    const tol = customTolerance ?? pngTolerance;
    setPngProcessing(true);
    setPngError(null);

    try {
      let payloadDataUrl = sourceDataUrl;
      let refineExistingAlpha = false;

      if (!skipNeural) {
        try {
          setPngStage('Mendeteksi subjek & menghapus background (AI Cutout)...');
          const { removeBackground } = await import('@imgly/background-removal');
          const bgRemovedBlob = await Promise.race<Blob>([
            removeBackground(sourceDataUrl, {
              output: { format: 'image/png', quality: 1 },
            }),
            new Promise<Blob>((_, reject) =>
              window.setTimeout(() => reject(new Error('AI cutout timeout')), 18000)
            ),
          ]);
          payloadDataUrl = await blobToDataUrl(bgRemovedBlob);
          refineExistingAlpha = true;
        } catch {
          // Safe fallback to lossless server RGBA matting + border flood-fill
          payloadDataUrl = sourceDataUrl;
          refineExistingAlpha = false;
        }
      }

      if (!user) {
        throw new Error('Sesi admin diperlukan untuk memproses foto menu.');
      }
      const idToken = await user.getIdToken();
      setPngStage('Menyimpan PNG Full HD transparan & merapikan tepi...');
      const resp = await fetch('/api/products/process-png', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          imageDataUrl: payloadDataUrl,
          slug: editingProd.id || slugifyId(editingProd.name || 'menu'),
          tolerance: tol,
          refineExistingAlpha,
        }),
      });

      const data = (await resp.json()) as {
        ok?: boolean;
        imageUrl?: string;
        width?: number;
        height?: number;
        sizeBytes?: number;
        error?: string;
      };

      if (!resp.ok || !data.imageUrl) {
        throw new Error(data.error || 'Gagal memproses PNG transparan.');
      }

      setEditingProd((prev) => (prev ? { ...prev, imageUrl: data.imageUrl } : prev));
      setPngMeta({
        width: data.width || 0,
        height: data.height || 0,
        sizeBytes: data.sizeBytes || 0,
      });
      setPngStage('');
      showToast('Foto menu berhasil dikonversi jadi PNG Full HD tanpa background!');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memproses foto menu.';
      setPngError(msg);
      setPngStage('');
    } finally {
      setPngProcessing(false);
    }
  };

  const handleProductPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setPngError('Pilih file gambar (JPG, PNG, atau WebP).');
      return;
    }
    try {
      const dataUrl = await blobToDataUrl(file);
      setLastUploadedDataUrl(dataUrl);
      await processMenuPhotoToPng(dataUrl, pngTolerance, false);
    } catch (err) {
      setPngError(err instanceof Error ? err.message : 'Gagal membaca file.');
    }
  };

  useEffect(() => {
    setCfgForm(storeConfig);
  }, [storeConfig]);

  useEffect(() => {
    if (effectiveRole === 'owner' || effectiveRole === 'manager') {
      if (tab === 'staff' && effectiveRole !== 'owner') {
        setTab('overview');
      }
      return;
    }
    const roleAllowed: Record<StaffRole, AdminTab[]> = {
      owner: ['overview', 'nerve', 'floor', 'service', 'growth', 'pos', 'orders', 'products', 'warehouse', 'members', 'channels', 'attendance', 'settings', 'staff'],
      manager: ['overview', 'nerve', 'floor', 'service', 'growth', 'pos', 'orders', 'products', 'warehouse', 'members', 'channels', 'attendance', 'settings'],
      kasir: ['floor', 'service', 'nerve', 'pos', 'orders', 'products', 'warehouse', 'members', 'channels', 'attendance'],
      barista: ['floor', 'service', 'pos', 'orders', 'products', 'warehouse', 'attendance'],
      runner: ['service', 'floor', 'pos', 'orders', 'attendance'],
    };
    const allowed = roleAllowed[effectiveRole] || ['pos', 'orders', 'attendance'];
    if (!allowed.includes(tab)) {
      setTab(allowed[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveRole]);

  // Listen to Orders, Koji People, Warehouse, Recipes, Attendance & Admins when authorized staff
  useEffect(() => {
    if (!user || !isAdmin) {
      setOrders([]);
      setTableServiceRequests([]);
      setMembers([]);
      setAdmins([]);
      setWarehouseItems([]);
      setRecipes([]);
      setInventoryLogs([]);
      setAttendanceRecords([]);
      setHabitVisits([]);
      setPointLedger([]);
      setMemberExceptions([]);
      setFullCircleClaims([]);
      setReferrals([]);
      setCrmLogs([]);
      setAuditLogs([]);
      setHasFirestoreGrowth(null);
      return;
    }

    setLoadingOrders(true);
    const ordQ = query(collection(db, 'orders'), orderBy('createdAt', 'desc'));
    const unsubOrders = onSnapshot(
      ordQ,
      (snap) => {
        setOrders(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<KojiOrder, 'id'>),
          }))
        );
        setLoadingOrders(false);
      },
      (err) => {
        setLoadingOrders(false);
        handleFirestoreError(err, OperationType.LIST, 'orders');
      }
    );

    const memQ = query(collection(db, 'kojiPeople'), orderBy('points', 'desc'));
    const unsubMembers = onSnapshot(
      memQ,
      (snap) => {
        setMembers(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<KojiMember, 'id'>),
          }))
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'kojiPeople');
      }
    );

    const unsubAdmins = onSnapshot(
      collection(db, 'admins'),
      (snap) => {
        setAdmins(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AdminUser, 'id'>),
          }))
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'admins');
      }
    );

    const unsubRedemptions = onSnapshot(
      collection(db, 'kojiRedemptions'),
      (snap) => {
        setRedemptions(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<KojiRedemption, 'id'>),
          }))
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'kojiRedemptions');
      }
    );

    const whQ = query(collection(db, 'warehouseItems'), orderBy('name', 'asc'));
    const unsubWarehouse = onSnapshot(
      whQ,
      (snap) => {
        setWarehouseItems(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<WarehouseItem, 'id'>),
          }))
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'warehouseItems');
      }
    );

    const unsubRecipes = onSnapshot(
      collection(db, 'recipes'),
      (snap) => {
        setRecipes(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ProductRecipe, 'id'>),
          }))
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'recipes');
      }
    );

    const logQ = query(collection(db, 'inventoryLogs'), orderBy('createdAt', 'desc'));
    const unsubLogs = onSnapshot(
      logQ,
      (snap) => {
        setInventoryLogs(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<InventoryLog, 'id'>),
          }))
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'inventoryLogs');
      }
    );

    const attQ = query(collection(db, 'attendance'), orderBy('createdAt', 'desc'));
    const unsubAttendance = onSnapshot(
      attQ,
      (snap) => {
        setAttendanceRecords(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AttendanceRecord, 'id'>),
          }))
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'attendance');
      }
    );

    const unsubGrowthCfg = onSnapshot(
      doc(db, 'growthConfig', 'main'),
      (snap) => {
        if (snap.exists()) {
          setGrowthConfig({
            ...DEFAULT_GROWTH_CONFIG,
            ...(snap.data() as Partial<GrowthGuardrailConfig>),
          });
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, 'growthConfig/main');
      }
    );

    const unsubCampaigns = onSnapshot(
      collection(db, 'habitCampaigns'),
      (snap) => {
        if (!snap.empty) {
          setHasFirestoreGrowth(true);
          setHabitCampaigns(
            snap.docs.map((d) => ({
              ...(d.data() as Omit<HabitPassCampaign, 'id'>),
              id: d.id as HabitPassCampaign['id'],
            }))
          );
        } else {
          setHasFirestoreGrowth(false);
          setHabitCampaigns(DEFAULT_HABIT_CAMPAIGNS);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'habitCampaigns');
      }
    );

    const unsubBundles = onSnapshot(
      collection(db, 'daypartBundles'),
      (snap) => {
        if (!snap.empty) {
          setDaypartBundles(
            snap.docs.map((d) => ({
              ...(d.data() as Omit<DaypartBundle, 'id'>),
              id: d.id as DaypartBundle['id'],
            }))
          );
        } else {
          setDaypartBundles(DEFAULT_DAYPART_BUNDLES);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'daypartBundles');
      }
    );

    const unsubMarketingCampaigns = onSnapshot(
      collection(db, 'marketingCampaigns'),
      (snap) => {
        if (!snap.empty) {
          setMarketingCampaigns(
            snap.docs.map((d) => ({
              ...(d.data() as Omit<MarketingCampaign, 'id'>),
              id: d.id,
            }))
          );
        } else {
          setMarketingCampaigns(DEFAULT_MARKETING_CAMPAIGNS);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'marketingCampaigns');
      }
    );

    const hvQ = query(collection(db, 'habitVisits'), orderBy('createdAt', 'desc'));
    const unsubHabitVisits = onSnapshot(
      hvQ,
      (snap) => {
        setHabitVisits(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<HabitVisitRecord, 'id'>),
          }))
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'habitVisits');
      }
    );

    const plQ = query(collection(db, 'pointLedger'), orderBy('createdAt', 'desc'));
    const unsubPointLedger = onSnapshot(
      plQ,
      (snap) => {
        setPointLedger(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PointLedgerEntry, 'id'>),
          }))
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'pointLedger');
      }
    );

    const exQ = query(collection(db, 'memberExceptions'), orderBy('createdAt', 'desc'));
    const unsubExceptions = onSnapshot(
      exQ,
      (snap) => {
        setMemberExceptions(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<MemberExceptionRequest, 'id'>),
          }))
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'memberExceptions');
      }
    );

    const fcQ = query(collection(db, 'fullCircleClaims'), orderBy('createdAt', 'desc'));
    const unsubFullCircle = onSnapshot(
      fcQ,
      (snap) => {
        setFullCircleClaims(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<FullCircleClaim, 'id'>),
          }))
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'fullCircleClaims');
      }
    );

    const refQ = query(collection(db, 'referrals'), orderBy('createdAt', 'desc'));
    const unsubReferrals = onSnapshot(
      refQ,
      (snap) => {
        setReferrals(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ReferralRecord, 'id'>),
          }))
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'referrals');
      }
    );

    const unsubCrmAuto = onSnapshot(
      collection(db, 'crmAutomations'),
      (snap) => {
        if (!snap.empty) {
          setCrmAutomations(
            snap.docs.map((d) => ({
              ...(d.data() as Omit<CrmAutomationRule, 'id'>),
              id: d.id as CrmAutomationRule['id'],
            }))
          );
        } else {
          setCrmAutomations(DEFAULT_CRM_AUTOMATIONS);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'crmAutomations');
      }
    );

    const crmLogQ = query(collection(db, 'crmLogs'), orderBy('createdAt', 'desc'));
    const unsubCrmLogs = onSnapshot(
      crmLogQ,
      (snap) => {
        setCrmLogs(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CrmLogEntry, 'id'>),
          }))
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'crmLogs');
      }
    );

    const auditQ = query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'));
    const unsubAuditLogs = onSnapshot(
      auditQ,
      (snap) => {
        setAuditLogs(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<GrowthAuditLog, 'id'>),
          }))
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'auditLogs');
      }
    );

    // Live Table Service Requests: the guest app writes these; the back office
    // consumes them into the Service Desk and the Floor Mapper.
    const tsrQ = query(collection(db, 'tableServiceRequests'), orderBy('createdAt', 'desc'));
    const unsubServiceRequests = onSnapshot(
      tsrQ,
      (snap) => {
        setTableServiceRequests(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<TableServiceRequest, 'id'>),
          }))
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'tableServiceRequests');
      }
    );

    return () => {
      unsubOrders();
      unsubServiceRequests();
      unsubMembers();
      unsubAdmins();
      unsubRedemptions();
      unsubWarehouse();
      unsubRecipes();
      unsubLogs();
      unsubAttendance();
      unsubGrowthCfg();
      unsubCampaigns();
      unsubBundles();
      unsubMarketingCampaigns();
      unsubHabitVisits();
      unsubPointLedger();
      unsubExceptions();
      unsubFullCircle();
      unsubReferrals();
      unsubCrmAuto();
      unsubCrmLogs();
      unsubAuditLogs();
    };
  }, [user, isAdmin]);

  const ordersRef = useRef<KojiOrder[]>([]);
  ordersRef.current = orders;
  const redemptionsRef = useRef<KojiRedemption[]>([]);
  redemptionsRef.current = redemptions;

  useEffect(() => {
    if (!user || !isAdmin) return;
    let active = true;
    const sweepExpiredOrders = async () => {
      const now = Date.now();
      const expired = ordersRef.current.filter((ord) => {
        if (ord.status !== 'pending' || ord.paymentStatus === 'paid') return false;
        if ((ord.paymentMethod || 'QRIS') !== 'QRIS') return false;
        const expiresAt = getOrderPaymentExpiresAtMs(ord);
        return expiresAt > 0 && now >= expiresAt;
      });
      for (const ord of expired) {
        if (!active) return;
        try {
          await cancelExpiredOrderAtomic({
            order: ord,
            redemptions: redemptionsRef.current,
          });
        } catch {
          // Ignore race conditions if already cancelled or updated
        }
      }
    };
    const timer = window.setInterval(sweepExpiredOrders, 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [user, isAdmin]);

  // Seed default menu, QR tables, warehouse items, recipes & store config into Firestore
  const handleSeedDefaults = async (silent = false) => {
    if (!isManagerOrOwner || seeding) return;
    setSeeding(true);
    try {
      const batch = writeBatch(db);
      for (const item of INITIAL_KOJI_PRODUCTS) {
        const photoUrl = getProductImageUrl(item);
        batch.set(doc(db, 'products', item.id), {
          id: item.id,
          name: item.name,
          category: item.category,
          price: item.price,
          description: item.description,
          ingredients: item.ingredients,
          color: item.color,
          badge: item.badge,
          featured3D: item.featured3D,
          available: item.available,
          stock: item.stock,
          sortOrder: item.sortOrder,
          imageUrl: photoUrl,
          updatedAt: serverTimestamp(),
        });
      }
      for (const tbl of DEFAULT_QR_TABLES) {
        // Full shape `isValidQrTable` allows, so a seeded table is
        // indistinguishable from one added by hand and belongs to its branch.
        batch.set(
          doc(db, 'qrTables', tbl.id),
          buildQrTablePayload(
            {
              id: tbl.id,
              tableCode: tbl.tableCode,
              label: tbl.label,
              area: tbl.area,
              active: tbl.active,
              capacity: tbl.capacity,
              branchId: tbl.branchId,
              updatedAt: serverTimestamp(),
            },
            activeBranchId || DEFAULT_BRANCHES[0].id
          )
        );
      }
      for (const ent of DEFAULT_QR_ENTRIES) {
        // Shape must match isValidQrEntry exactly (every key present, updatedAt
        // must equal request.time) or Firestore rejects the whole batch.
        batch.set(doc(db, 'qrEntries', ent.id), {
          id: ent.id,
          slug: ent.slug,
          qrType: ent.qrType,
          title: ent.title,
          subtitle: ent.subtitle,
          branchId: ent.branchId,
          zone: ent.zone,
          tableCode: ent.tableCode,
          campaignId: ent.campaignId,
          source: ent.source,
          destinationTab: ent.destinationTab,
          active: ent.active,
          updatedAt: serverTimestamp(),
        });
      }
      for (const wh of INITIAL_WAREHOUSE_ITEMS) {
        batch.set(doc(db, 'warehouseItems', wh.id), {
          id: wh.id,
          name: wh.name,
          sku: wh.sku,
          category: wh.category,
          unit: wh.unit,
          currentStock: wh.currentStock,
          minStock: wh.minStock,
          costPerUnit: wh.costPerUnit,
          supplier: wh.supplier || '',
          updatedAt: serverTimestamp(),
        });
      }
      const initialRecipes = buildInitialRecipes(INITIAL_KOJI_PRODUCTS);
      for (const rec of initialRecipes) {
        batch.set(doc(db, 'recipes', rec.id), {
          id: rec.id,
          productName: rec.productName,
          ingredients: rec.ingredients,
          updatedAt: serverTimestamp(),
        });
      }
      // Seed writes the defaults only for keys the live config is missing:
      // the live snapshot wins, so pressing "Sinkronkan Data" never resets
      // the owner's Settings edits.
      batch.set(
        doc(db, 'storeConfig', 'main'),
        buildStoreConfigPayload(DEFAULT_STORE_CONFIG, storeConfig, serverTimestamp())
      );
      await batch.commit();
      await handleSeedGrowthDefaults(true);
      if (!silent) {
        showToast('Menu, Meja QR, Gudang, Resep, Habit Pass & Guardrail Koji People disinkronkan.');
      }
    } catch (err) {
      console.error('seed defaults failed', err);
      showToast(`Gagal menyinkronkan data awal: ${describeFirestoreFailure(err).message}`);
    } finally {
      setSeeding(false);
    }
  };

  const handleSeedGrowthDefaults = async (silent = false) => {
    if (!isManagerOrOwner) return;
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'growthConfig', 'main'), {
        ...DEFAULT_GROWTH_CONFIG,
        updatedAt: serverTimestamp(),
      });
      for (const camp of DEFAULT_HABIT_CAMPAIGNS) {
        batch.set(doc(db, 'habitCampaigns', camp.id), {
          ...camp,
          updatedAt: serverTimestamp(),
        });
      }
      for (const bdl of DEFAULT_DAYPART_BUNDLES) {
        batch.set(doc(db, 'daypartBundles', bdl.id), {
          ...bdl,
          updatedAt: serverTimestamp(),
        });
      }
      for (const rule of DEFAULT_CRM_AUTOMATIONS) {
        batch.set(doc(db, 'crmAutomations', rule.id), {
          ...rule,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      if (!silent) {
        showToast('3 Habit Pass, Daypart Combos, CRM Automations & Profit Guardrail disinkronkan.');
      }
    } catch (err) {
      console.error('growth defaults seed failed', err);
      showToast(`Gagal menyinkronkan Growth Flywheel: ${describeFirestoreFailure(err).message}`);
    }
  };

  useEffect(() => {
    if (isManagerOrOwner && (!hasFirestoreProducts || !hasFirestoreQrTables)) {
      handleSeedDefaults(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isManagerOrOwner, hasFirestoreProducts, hasFirestoreQrTables]);

  useEffect(() => {
    if (isManagerOrOwner && hasFirestoreGrowth === false) {
      handleSeedGrowthDefaults(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isManagerOrOwner, hasFirestoreGrowth]);

  // Computed Comprehensive KPIs (Sales, Payment Split, COGS/Margin, Top Menu, Warehouse & Attendance)
  const metrics = useMemo(() => {
    const validOrders = orders.filter((o) => o.status !== 'cancelled');
    const revenue = validOrders.reduce((s, o) => s + (o.total || 0), 0);

    const now = new Date();
    const startOfTodayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const todayDateKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(now.getDate()).padStart(2, '0')}`;

    const todayOrders = validOrders.filter((o) => {
      const ms = getFirestoreTimestampMs(o.createdAt);
      return ms >= startOfTodayMs;
    });
    const todayRevenue = todayOrders.reduce((s, o) => s + (o.total || 0), 0);
    const aov = validOrders.length > 0 ? Math.round(revenue / validOrders.length) : 0;

    let qrisRevenue = 0;
    let cashRevenue = 0;
    let partnerRevenue = 0;
    let totalCogs = 0;
    const itemMap = new Map<string, { name: string; qty: number; rev: number }>();

    for (const o of validOrders) {
      const pm = o.paymentMethod || 'QRIS';
      if (pm === 'Tunai') cashRevenue += o.total || 0;
      else if (pm === 'Partner App') partnerRevenue += o.total || 0;
      else qrisRevenue += o.total || 0;

      totalCogs += computeOrderCogs(o.items, recipes, warehouseItems);

      for (const it of o.items) {
        const cur = itemMap.get(it.name) || { name: it.name, qty: 0, rev: 0 };
        cur.qty += it.qty;
        cur.rev += it.price * it.qty;
        itemMap.set(it.name, cur);
      }
    }

    const grossProfit = revenue - totalCogs;
    const grossMarginPct = revenue > 0 ? Math.round((grossProfit / revenue) * 100) : 0;
    const topProducts = Array.from(itemMap.values())
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);

    const activeQueue = orders.filter(
      (o) => o.status === 'pending' || o.status === 'preparing' || o.status === 'ready'
    ).length;
    const pendingPosGate = orders.filter(
      (o) => o.status === 'pending' && !o.posConfirmed
    ).length;
    const lowStock = products.filter((p) => p.stock < 15).length;
    const lowStockWarehouse = warehouseItems.filter((w) => w.currentStock <= w.minStock);
    const todayClockIns = attendanceRecords.filter(
      (a) => a.dateKey === todayDateKey && a.type === 'clock_in'
    ).length;

    return {
      revenue,
      validOrderCount: validOrders.length,
      todayRevenue,
      todayOrdersCount: todayOrders.length,
      aov,
      qrisRevenue,
      cashRevenue,
      partnerRevenue,
      totalCogs,
      grossProfit,
      grossMarginPct,
      topProducts,
      totalOrders: orders.length,
      activeQueue,
      pendingPosGate,
      activeProducts: products.filter((p) => p.available).length,
      lowStock,
      lowStockWarehouse,
      memberCount: members.length,
      todayClockIns,
    };
  }, [orders, products, members, recipes, warehouseItems, attendanceRecords]);

  // =========================================================
  // COMMAND CENTER DERIVATIONS (single source: live snapshots)
  // =========================================================
  const [ccNow, setCcNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setCcNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const branchOptions = useMemo(
    () =>
      (storeConfig.branches && storeConfig.branches.length
        ? storeConfig.branches
        : DEFAULT_BRANCHES
      ).map((b) => ({ id: b.id, name: b.name })),
    [storeConfig.branches]
  );

  const scopedQrTables = useMemo(() => {
    const list = qrTables && qrTables.length ? qrTables : DEFAULT_QR_TABLES;
    // Legacy rows written before `branchId` existed stay visible everywhere;
    // branch-tagged rows are strict. See `scopeQrTables`.
    return scopeQrTables(list, activeBranchId);
  }, [qrTables, activeBranchId]);

  const scopedOrders = useMemo(
    () => (!activeBranchId ? orders : orders.filter((o) => !o.branchId || o.branchId === activeBranchId)),
    [orders, activeBranchId]
  );

  const scopedServiceRequests = useMemo(
    () =>
      !activeBranchId
        ? tableServiceRequests
        : tableServiceRequests.filter((r) => !r.branchId || r.branchId === activeBranchId),
    [tableServiceRequests, activeBranchId]
  );

  const liveTables = useMemo(
    () =>
      buildLiveTables({
        qrTables: scopedQrTables,
        orders: scopedOrders,
        serviceRequests: scopedServiceRequests,
        nowMs: ccNow,
      }),
    [scopedQrTables, scopedOrders, scopedServiceRequests, ccNow]
  );

  const nerve = useNerveCenter({
    orders: scopedOrders,
    serviceRequests: scopedServiceRequests,
    warehouseItems,
    attendance: attendanceRecords,
    storeConfig,
    role: effectiveRole,
    enabled: Boolean(user && isAdmin),
  });

  /**
   * Spec §4 filters applied to the dashboard numbers. Date (intelRange) and
   * Branch (activeBranchId) already flow through `intelligence`; Operational
   * Area and Status narrow the table set, and the derived counts, drill-downs
   * and the Floor Mapper all read from the same narrowed set so a filtered
   * number always opens the records that produced it.
   */
  const filteredLiveTables = useMemo(
    () =>
      liveTables.filter(
        (t) =>
          (intelArea === 'all' || t.table.area === intelArea) &&
          (intelStatus === 'all' || t.status === intelStatus)
      ),
    [liveTables, intelArea, intelStatus]
  );

  const intelligence = useMemo(
    () =>
      buildIntelligence({
        orders: scopedOrders,
        products,
        warehouseItems,
        inventoryLogs,
        attendance: attendanceRecords,
        liveTables: filteredLiveTables,
        serviceRequests: scopedServiceRequests,
        nowMs: ccNow,
        rangeDays: intelRange,
      }),
    [scopedOrders, products, warehouseItems, inventoryLogs, attendanceRecords, filteredLiveTables, scopedServiceRequests, ccNow, intelRange]
  );

  const pendingServiceCount = useMemo(
    () =>
      scopedServiceRequests.filter(
        (r) => r.status === 'pending' || r.status === 'acknowledged' || r.status === 'in_progress'
      ).length,
    [scopedServiceRequests]
  );

  const selectedLiveTable = useMemo(
    () => liveTables.find((t) => t.code === floorSelectedCode) || null,
    [liveTables, floorSelectedCode]
  );

  const staffOptions = useMemo(() => {
    const names = new Set<string>();
    for (const rec of attendanceRecords) {
      if (rec.type === 'clock_in' && rec.staffName) names.add(rec.staffName);
    }
    for (const admin of admins) {
      if (admin.name) names.add(admin.name);
    }
    return Array.from(names).slice(0, 30);
  }, [attendanceRecords, admins]);

  const floorAreas = useMemo(() => {
    const areas: string[] = [];
    for (const t of scopedQrTables) if (!areas.includes(t.area)) areas.push(t.area);
    return areas;
  }, [scopedQrTables]);

  /** Drill-down rows for every clickable KPI: real records, same filters as the tile. */
  const drillData = useMemo(() => {
    if (!drillKey) return null;
    const activeOrders = scopedOrders.filter(
      (o) => o.status === 'pending' || o.status === 'preparing' || o.status === 'ready'
    );
    const fmt = formatIDR;
    const tableOf = (o: KojiOrder) => o.tableOrAddress || o.customerName || '—';
    const cfg: Record<
      DrillKey,
      { title: string; subtitle: string; rows: { id: string; primary: string; secondary: string; tertiary?: string; onClick?: () => void }[]; onOpen?: () => void }
    > = {
      activeOrders: {
        title: 'Order Aktif',
        subtitle: `${activeOrders.length} order belum selesai`,
        rows: activeOrders.map((o) => ({
          id: o.id,
          primary: `${o.orderNumber} · ${tableOf(o)}`,
          secondary: `${o.status.toUpperCase()} · ${o.orderChannel}`,
          tertiary: fmt(o.total),
          onClick: () => setSelectedOrder(o),
        })),
        onOpen: () => setTab('orders'),
      },
      pendingPos: {
        title: 'Menunggu Konfirmasi POS',
        subtitle: 'Order pending yang belum masuk kasir',
        rows: scopedOrders
          .filter((o) => o.status === 'pending' && !o.posConfirmed)
          .map((o) => ({
            id: o.id,
            primary: `${o.orderNumber} · ${tableOf(o)}`,
            secondary: o.customerName || 'Tamu',
            tertiary: fmt(o.total),
            onClick: () => setSelectedOrder(o),
          })),
        onOpen: () => setTab('pos'),
      },
      preparing: {
        title: 'Sedang Dirakit (Bar)',
        subtitle: 'Order berstatus preparing',
        rows: scopedOrders
          .filter((o) => o.status === 'preparing')
          .map((o) => ({
            id: o.id,
            primary: `${o.orderNumber} · ${tableOf(o)}`,
            secondary: o.items.map((it) => `${it.qty}× ${it.name}`).join(', ').slice(0, 70),
            tertiary: fmt(o.total),
            onClick: () => setSelectedOrder(o),
          })),
        onOpen: () => setTab('orders'),
      },
      ready: {
        title: 'Siap Diantar',
        subtitle: 'Order berstatus ready',
        rows: scopedOrders
          .filter((o) => o.status === 'ready')
          .map((o) => ({
            id: o.id,
            primary: `${o.orderNumber} · ${tableOf(o)}`,
            secondary: 'Menunggu runner',
            tertiary: fmt(o.total),
            onClick: () => setSelectedOrder(o),
          })),
        onOpen: () => setTab('orders'),
      },
      delayed: {
        title: 'Order Terlambat',
        subtitle: 'Aktif lebih dari 15 menit',
        rows: liveTables
          .filter((t) => t.delayed)
          .flatMap((t) =>
            t.orders
              .filter((o) => o.status !== 'completed' && o.status !== 'cancelled')
              .map((o) => ({
                id: `${t.code}-${o.id}`,
                primary: `${o.orderNumber} · Meja ${t.code}`,
                secondary: `${o.status.toUpperCase()} · ${o.orderChannel}`,
                tertiary: fmt(o.total),
                onClick: () => {
                  setFloorSelectedCode(t.code);
                  setTab('floor');
                },
              }))
          ),
        onOpen: () => setTab('floor'),
      },
      occupied: {
        title: 'Meja Terisi',
        subtitle: `${intelligence.occupiedTables} meja beraktivitas${
          intelArea !== 'all' ? ` · ${intelArea}` : ''
        }`,
        rows: filteredLiveTables
          .filter((t) => t.status !== 'available' && t.status !== 'out_of_service')
          .map((t) => ({
            id: t.code,
            primary: `Meja ${t.code}`,
            secondary: `${TABLE_STATUS_META[t.status].label} · ${t.table.area}`,
            tertiary: fmt(t.value),
            onClick: () => {
              setFloorSelectedCode(t.code);
              setTab('floor');
            },          })),
        onOpen: () => setTab('floor'),
      },
      available: {
        title: 'Meja Tersedia',
        subtitle: `${intelligence.availableTables} meja kosong${
          intelArea !== 'all' ? ` · ${intelArea}` : ''
        }`,
        rows: filteredLiveTables
          .filter((t) => t.status === 'available')
          .map((t) => ({
            id: t.code,
            primary: `Meja ${t.code}`,
            secondary: `${t.table.area} · ${t.table.capacity || 2} kursi`,
            onClick: () => {
              setFloorSelectedCode(t.code);
              setTab('floor');
            },
          })),
        onOpen: () => setTab('floor'),
      },
      requests: {
        title: 'Permintaan Layanan Meja',
        subtitle: `${intelligence.activeRequests} masih berjalan`,
        rows: scopedServiceRequests
          .filter((r) => r.status === 'pending' || r.status === 'acknowledged' || r.status === 'in_progress')
          .map((r) => ({
            id: r.id,
            primary: `${r.label} · Meja ${r.tableCode}`,
            secondary: `${r.status.replace('_', ' ').toUpperCase()}${r.customerName ? ` · ${r.customerName}` : ''}`,
            onClick: () => {
              setFocusedServiceId(r.id);
              setTab('service');
            },
          })),
        onOpen: () => {
          setFocusedServiceId(null);
          setTab('service');
        },
      },
      revenue: {
        title: intelRange === 1 ? 'Omzet Hari Ini' : `Omzet ${intelRange} Hari`,
        subtitle: `${intelligence.todayOrders} transaksi`,
        rows: scopedOrders
          .filter(
            (o) =>
              o.status !== 'cancelled' &&
              getFirestoreTimestampMs(o.createdAt) >=
                new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()).getTime() -
                  (intelRange - 1) * 86400000
          )
          .map((o) => ({
            id: o.id,
            primary: `${o.orderNumber} · ${tableOf(o)}`,
            secondary: `${o.paymentMethod || 'QRIS'} · ${o.paymentStatus}`,
            tertiary: fmt(o.total),
            onClick: () => setSelectedOrder(o),
          })),
        onOpen: () => setTab('orders'),
      },
      lowStock: {
        title: 'Stok di Bawah Minimum',
        subtitle: 'Bahan baku gudang',
        rows: intelligence.lowStock.map((w) => ({
          id: w.id,
          primary: w.name,
          secondary: `${w.currentStock} ${w.unit} · min ${w.minStock}`,
          tertiary: w.supplier || '—',
          onClick: () => setTab('warehouse'),
        })),
        onOpen: () => setTab('warehouse'),
      },
      outOfStock: {
        title: 'Stok Habis',
        subtitle: 'Perlu pembelian segera',
        rows: intelligence.outOfStock.map((w) => ({
          id: w.id,
          primary: w.name,
          secondary: `${w.sku} · ${w.category}`,
          tertiary: w.supplier || '—',
          onClick: () => setTab('warehouse'),
        })),
        onOpen: () => setTab('warehouse'),
      },
      onDuty: {
        title: 'Staf Sedang Bertugas',
        subtitle: 'Clock-in tanpa clock-out hari ini',
        rows: (() => {
          const todayKey = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`;
          const outs = new Set(
            attendanceRecords.filter((a) => a.type === 'clock_out' && a.dateKey === todayKey).map((a) => a.staffEmail)
          );
          return attendanceRecords
            .filter((a) => a.type === 'clock_in' && a.dateKey === todayKey && !outs.has(a.staffEmail))
            .map((a) => ({
              id: a.id,
              primary: a.staffName,
              secondary: `${a.staffRole.toUpperCase()} · ${new Date(getFirestoreTimestampMs(a.createdAt)).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`,
              tertiary: a.withinRadius ? 'Di outlet' : 'Luar radius',
              onClick: () => setTab('attendance'),
            }));
        })(),
        onOpen: () => setTab('attendance'),
      },
    };
    return cfg[drillKey];
  }, [drillKey, scopedOrders, filteredLiveTables, scopedServiceRequests, intelligence, attendanceRecords, intelRange, intelArea]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false;
      if (orderChannelFilter !== 'all' && o.orderChannel !== orderChannelFilter) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.tableOrAddress.toLowerCase().includes(q) ||
        (o.orderChannel || '').toLowerCase().includes(q)
      );
    });
  }, [orders, orderStatusFilter, orderChannelFilter, orderSearch]);

  const filteredProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (prodCatFilter !== 'all' && p.category !== prodCatFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.badge.toLowerCase().includes(q)
      );
    });
  }, [products, prodSearch, prodCatFilter]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.memberCode.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q)
    );
  }, [members, memberSearch]);

  const liveSelectedOrder = useMemo(
    () => (selectedOrder ? orders.find((o) => o.id === selectedOrder.id) || selectedOrder : null),
    [orders, selectedOrder]
  );

  const openOrderDrawer = (ord: KojiOrder, initialTab: KdsDrawerTab = 'detail') => {
    setKdsDrawerTab(initialTab);
    setSelectedOrder(ord);
  };

  const toggleKdsDark = () => {
    setKdsDark((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('koji_kds_dark', next ? '1' : '0');
      } catch {
        // ignore storage error
      }
      return next;
    });
  };

  // Firestore Order Updates + Mandatory POS Pull & Atomic Warehouse Deduction
  const handleUpdateOrder = async (
    ord: KojiOrder,
    patch: {
      status?: OrderStatus;
      paymentStatus?: PaymentStatus;
      confirmToPos?: boolean;
      cancelReason?: string;
    }
  ) => {
    const nextStatus = patch.status ?? ord.status;
    const markPaid = patch.paymentStatus === 'paid' && ord.paymentStatus !== 'paid';
    const confirmPosGate = Boolean(patch.confirmToPos || ord.posConfirmed || nextStatus !== 'pending');
    try {
      const res = await confirmOrderAndDeductWarehouse({
        order: ord,
        products,
        warehouseItems,
        recipes,
        members,
        redemptions,
        staffEmail: user?.email || 'staff@koji.id',
        targetStatus: nextStatus,
        markPaid,
        confirmPosGate,
        cancelReason: patch.cancelReason,
        campaigns: habitCampaigns.length ? habitCampaigns : DEFAULT_HABIT_CAMPAIGNS,
        growthConfig,
        referrals,
      });

      if (selectedOrder?.id === ord.id) {
        setSelectedOrder({
          ...ord,
          status: res.nextStatus,
          paymentStatus: res.nextPayStatus,
          posConfirmed: confirmPosGate ? true : ord.posConfirmed,
          cancelReason: patch.cancelReason ?? ord.cancelReason,
          inventoryDeducted:
            res.deductedIngredientsCount > 0 ? true : ord.inventoryDeducted,
        });
      }

      if (res.deductedIngredientsCount > 0 && res.pointsAwarded > 0) {
        showToast(
          `Order ${ord.orderNumber} ditarik ke POS, stok gudang otomatis dipotong (${res.deductedIngredientsCount} bahan) & +${res.pointsAwarded} pt diberikan!`
        );
      } else if (res.deductedIngredientsCount > 0) {
        showToast(
          `Order ${ord.orderNumber} diproses (${ORDER_STATUS_META[res.nextStatus].label}) & stok gudang otomatis terpotong (${res.deductedIngredientsCount} bahan).`
        );
      } else if (res.pointsAwarded > 0) {
        showToast(
          `Order ${ord.orderNumber} Lunas! +${res.pointsAwarded} poin diberikan ke member.`
        );
      } else {
        showToast(
          `Order ${ord.orderNumber} diperbarui (${ORDER_STATUS_META[res.nextStatus].label}).`
        );
      }
    } catch (err) {
      console.error('order update failed', err);
      showToast(`Gagal memperbarui ${ord.orderNumber}: ${describeFirestoreFailure(err).message}`);
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    try {
      await deleteDoc(doc(db, 'orders', orderId));
      setConfirmDeleteOrderId(null);
      if (selectedOrder?.id === orderId) setSelectedOrder(null);
      showToast('Pesanan dihapus.');
    } catch (err) {
      console.error('order delete failed', err);
      showToast(`Gagal menghapus pesanan: ${describeFirestoreFailure(err).message}`);
    }
  };

  // Product Actions
  const saveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProd) return;
    const cleanId = isNewProd
      ? slugifyId(editingProd.id || editingProd.name)
      : editingProd.id;
    const cleanColor = /^#[0-9a-fA-F]{6}$/.test(editingProd.color)
      ? editingProd.color
      : '#14261C';

    const cleanImageUrl = (editingProd.imageUrl || '').trim().slice(0, 500);
    const payload = {
      id: cleanId.slice(0, 64),
      name: editingProd.name.trim().slice(0, 60),
      category: editingProd.category,
      price: Math.max(0, Math.min(10000000, Math.round(Number(editingProd.price) || 0))),
      description: editingProd.description.trim().slice(0, 300),
      ingredients: editingProd.ingredients.trim().slice(0, 240),
      color: cleanColor,
      badge: editingProd.badge.trim().slice(0, 32),
      featured3D: Boolean(editingProd.featured3D),
      available: Boolean(editingProd.available),
      stock: Math.max(0, Math.min(100000, Math.round(Number(editingProd.stock) || 0))),
      sortOrder: Math.max(0, Math.min(1000, Math.round(Number(editingProd.sortOrder) || 0))),
      ...(cleanImageUrl ? { imageUrl: cleanImageUrl } : {}),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'products', payload.id), payload);
      setEditingProd(null);
      showToast(`${payload.name} tersimpan ke katalog.`);
    } catch (err) {
      console.error('product save failed', err);
      showToast(`Gagal menyimpan ${payload.name || 'produk'}: ${describeFirestoreFailure(err).message}`);
    }
  };

  const quickUpdateProduct = async (p: KojiProduct, patch: Partial<KojiProduct>) => {
    const merged = { ...p, ...patch };
    const cleanImageUrl = (merged.imageUrl || '').trim().slice(0, 500);
    try {
      await setDoc(doc(db, 'products', p.id), {
        id: p.id,
        name: merged.name,
        category: merged.category,
        price: merged.price,
        description: merged.description,
        ingredients: merged.ingredients,
        color: merged.color,
        badge: merged.badge,
        featured3D: merged.featured3D,
        available: merged.available,
        stock: Math.max(0, merged.stock),
        sortOrder: merged.sortOrder,
        ...(cleanImageUrl ? { imageUrl: cleanImageUrl } : {}),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.error('product update failed', err);
      showToast(`Gagal memperbarui ${p.name}: ${describeFirestoreFailure(err).message}`);
    }
  };

  const deleteProduct = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'products', id));
      setConfirmDeleteProdId(null);
      showToast('Produk dihapus dari katalog.');
    } catch (err) {
      console.error('product delete failed', err);
      showToast(`Gagal menghapus produk: ${describeFirestoreFailure(err).message}`);
    }
  };

  // Koji People Member Actions
  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = `kp-${Date.now().toString(36)}`;
    const memberCode = `KP-${Math.floor(10000 + Math.random() * 90000)}`;
    const cleanName = newMemberName.trim().slice(0, 80);
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'kojiPeople', id), {
        id,
        userId: id,
        memberCode,
        name: cleanName,
        phone: newMemberPhone.trim().slice(0, 30),
        email: newMemberEmail.trim().slice(0, 120),
        points: 10,
        spendablePoints: 10,
        pendingPoints: 0,
        reservedPoints: 0,
        lifetimeTierPoints: 10,
        tier: 'Seed' as const,
        totalOrders: 0,
        totalSpent: 0,
        qrNonce: 'koji-v1',
        marketingConsent: true,
        optedOut: false,
        referralQualified: false,
        fullCircleCompletedCount: 0,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'referralCodes', memberCode), {
        id: memberCode,
        memberId: id,
        memberCode,
        ownerUid: user?.uid || id,
        displayName: cleanName || memberCode,
        referralCount: 0,
        active: true,
        createdAt: serverTimestamp(),
      });
      const ledgerId = `ldg-init-${id}`;
      batch.set(doc(db, 'pointLedger', ledgerId), {
        id: ledgerId,
        idempotencyKey: `admin_create:${id}`,
        memberId: id,
        userId: id,
        orderId: '',
        orderNumber: '',
        type: 'admin_adjust',
        pointsDelta: 10,
        lifetimeTierDelta: 10,
        reservedDelta: 0,
        pendingDelta: 0,
        note: `Registrasi manual kasir (+10 welcome points)`,
        actorEmail: user?.email || 'staff@koji.id',
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      setNewMemberName('');
      setNewMemberPhone('');
      setNewMemberEmail('');
      showToast(`Member Koji People (${memberCode}) berhasil didaftarkan.`);
    } catch (err) {
      console.error('member create failed', err);
      showToast(`Gagal mendaftarkan member: ${describeFirestoreFailure(err).message}`);
    }
  };

  const handleAdjustMemberPoints = async (mem: KojiMember, delta: number) => {
    const bal = getMemberBalances(mem);
    const nextSpendable = Math.max(0, bal.spendablePoints + delta);
    const actualDelta = nextSpendable - bal.spendablePoints;
    const nextLifetime = Math.max(0, bal.lifetimeTierPoints + (actualDelta > 0 ? actualDelta : 0));
    const nextTier = computeMemberTier(nextLifetime);
    const ledgerId = `ldg-adj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'kojiPeople', mem.id), {
        points: nextSpendable,
        spendablePoints: nextSpendable,
        lifetimeTierPoints: nextLifetime,
        tier: nextTier,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'pointLedger', ledgerId), {
        id: ledgerId,
        idempotencyKey: `admin_adjust:${mem.id}:${Date.now()}`,
        memberId: mem.id,
        userId: mem.userId || mem.id,
        orderId: '',
        orderNumber: '',
        type: 'admin_adjust',
        pointsDelta: actualDelta,
        lifetimeTierDelta: actualDelta > 0 ? actualDelta : 0,
        reservedDelta: 0,
        pendingDelta: 0,
        note: `Penyesuaian poin admin (${actualDelta >= 0 ? `+${actualDelta}` : actualDelta} pt)`,
        actorEmail: user?.email || 'staff@koji.id',
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      showToast(`Poin ${mem.name} diperbarui menjadi ${nextSpendable} pt (${nextTier}).`);
    } catch (err) {
      console.error('member points adjust failed', err);
      showToast(`Gagal menyesuaikan poin ${mem.name}: ${describeFirestoreFailure(err).message}`);
    }
  };

  // QR Table Actions
  const handleAddQrTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isManagerOrOwner) {
      showToast('Hanya owner / manager yang boleh menambah meja QR.');
      return;
    }
    const code = normalizeTableCode(newTableCode);
    const id = slugifyId(`meja-${code}`);
    if (!code) {
      showToast('Kode meja wajib diisi (contoh: 07 atau OUT-03).');
      return;
    }
    if (!isValidTableCode(code)) {
      showToast('Kode meja hanya boleh huruf, angka, minus, dan garis bawah (maks. 20 karakter).');
      return;
    }
    const exists = qrTables.some(
      (t) => t.tableCode.toUpperCase() === code && t.id !== id
    );
    if (exists) {
      showToast(`Kode meja ${code} sudah dipakai meja lain.`);
      return;
    }
    try {
      await setDoc(
        doc(db, 'qrTables', id),
        buildQrTablePayload(
          {
            id,
            tableCode: code,
            label: newTableLabel,
            area: newTableArea,
            active: true,
            capacity: newTableCapacity,
            branchId: activeBranchId,
            updatedAt: serverTimestamp(),
          },
          DEFAULT_BRANCHES[0].id
        )
      );
      setNewTableCode('');
      setNewTableLabel('');
      setNewTableCapacity(2);
      showToast(`QR Meja ${code} ditambahkan.`);
    } catch (err) {
      showToast(`Gagal menambah meja ${code}: ${describeFirestoreFailure(err).message}`);
    }
  };

  const toggleQrTable = async (tbl: QrTable) => {
    if (!isManagerOrOwner) {
      showToast('Hanya owner / manager yang boleh mengubah status meja.');
      return;
    }
    try {
      await setDoc(
        doc(db, 'qrTables', tbl.id),
        buildQrTablePayload(
          {
            id: tbl.id,
            tableCode: tbl.tableCode,
            label: tbl.label,
            area: tbl.area,
            active: !tbl.active,
            capacity: tbl.capacity,
            branchId: tbl.branchId || activeBranchId,
            updatedAt: serverTimestamp(),
          },
          DEFAULT_BRANCHES[0].id
        )
      );
      showToast(`Meja ${tbl.tableCode} ${tbl.active ? 'dinonaktifkan' : 'diaktifkan'}.`);
    } catch (err) {
      showToast(`Gagal mengubah status meja ${tbl.tableCode}: ${describeFirestoreFailure(err).message}`);
    }
  };

  const handleSaveEditedTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTable) return;
    if (!isManagerOrOwner) {
      showToast('Hanya owner / manager yang boleh mengedit meja.');
      return;
    }
    const code = normalizeTableCode(editingTable.tableCode);
    if (!code) {
      showToast('Kode meja tidak boleh kosong.');
      return;
    }
    if (!isValidTableCode(code)) {
      showToast('Kode meja hanya boleh huruf, angka, minus, dan garis bawah (maks. 20 karakter).');
      return;
    }
    const clash = qrTables.some(
      (t) => t.tableCode.toUpperCase() === code && t.id !== editingTable.id
    );
    if (clash) {
      showToast(`Kode meja ${code} sudah dipakai meja lain.`);
      return;
    }
    try {
      await setDoc(
        doc(db, 'qrTables', editingTable.id),
        buildQrTablePayload(
          {
            id: editingTable.id,
            tableCode: code,
            label: editingTable.label,
            area: editingTable.area,
            active: editingTable.active,
            capacity: editingTable.capacity,
            branchId: editingTable.branchId || activeBranchId,
            updatedAt: serverTimestamp(),
          },
          DEFAULT_BRANCHES[0].id
        )
      );
      setEditingTable(null);
      showToast(`Meja ${code} diperbarui.`);
    } catch (err) {
      showToast(`Gagal menyimpan meja ${code}: ${describeFirestoreFailure(err).message}`);
    }
  };

  const handleDeleteQrTable = async (tableId: string) => {
    if (!isManagerOrOwner) {
      showToast('Hanya owner / manager yang boleh menghapus meja.');
      return;
    }
    const target = qrTables.find((t) => t.id === tableId);
    try {
      await deleteDoc(doc(db, 'qrTables', tableId));
      setConfirmDeleteTableId(null);
      showToast(`Meja ${target?.tableCode || tableId} dihapus.`);
    } catch (err) {
      showToast(`Gagal menghapus meja ${target?.tableCode || tableId}: ${describeFirestoreFailure(err).message}`);
    }
  };

  // =========================================================
  // QR VENUE / WI-FI / CAMPAIGN ENTRIES (collection `qrEntries`)
  // =========================================================
  // Firestore rejects the write unless every key in isValidQrEntry is present
  // with a valid value, so the draft is normalised into the exact shape in
  // `utils/qrEntryPayload.ts` and `updatedAt` (must equal request.time) is
  // added here where the serverTimestamp sentinel exists.
  const buildQrEntryPayload = (draft: QrEntryDraft) => ({
    ...normalizeQrEntryDraft(draft, DEFAULT_BRANCHES[0].id),
    updatedAt: serverTimestamp(),
  });

  const handleAddQrEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isManagerOrOwner) {
      showToast('Hanya owner / manager yang boleh menambah QR venue.');
      return;
    }
    const slug = newQrEntry.slug.trim().toLowerCase();
    const id = slugifyId(`qr-${slug}`);
    const clash =
      qrEntries.some((ent) => ent.id === id) ||
      qrEntries.some((ent) => ent.slug.toLowerCase() === slug);
    if (clash) {
      showToast(`QR dengan slug "${slug}" sudah ada. Pakai slug lain.`);
      return;
    }
    const draftError = validateQrEntryDraft({ ...newQrEntry, id });
    if (draftError) {
      showToast(draftError);
      return;
    }
    try {
      await setDoc(doc(db, 'qrEntries', id), buildQrEntryPayload({ ...newQrEntry, id }));
      setNewQrEntry(blankQrEntryDraft(newQrEntry.branchId));
      showToast(`QR venue "${slug}" ditambahkan dan siap dicetak.`);
    } catch (err) {
      showToast(`Gagal menambah QR venue: ${describeFirestoreFailure(err).message}`);
    }
  };

  const handleSaveEditedQrEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingQrEntry) return;
    if (!isManagerOrOwner) {
      showToast('Hanya owner / manager yang boleh mengedit QR venue.');
      return;
    }
    const slug = editingQrEntry.slug.trim().toLowerCase();
    const clash = qrEntries.some(
      (ent) => ent.slug.toLowerCase() === slug && ent.id !== editingQrEntry.id
    );
    if (clash) {
      showToast(`Slug "${slug}" sudah dipakai QR lain.`);
      return;
    }
    const draftError = validateQrEntryDraft(editingQrEntry);
    if (draftError) {
      showToast(draftError);
      return;
    }
    try {
      await setDoc(
        doc(db, 'qrEntries', editingQrEntry.id),
        buildQrEntryPayload(editingQrEntry)
      );
      setEditingQrEntry(null);
      showToast(`QR venue "${slug}" diperbarui.`);
    } catch (err) {
      showToast(`Gagal menyimpan QR venue: ${describeFirestoreFailure(err).message}`);
    }
  };

  const handleDeleteQrEntry = async (entryId: string) => {
    if (!isManagerOrOwner) {
      showToast('Hanya owner / manager yang boleh menghapus QR venue.');
      return;
    }
    const target = qrEntries.find((ent) => ent.id === entryId);
    try {
      await deleteDoc(doc(db, 'qrEntries', entryId));
      setConfirmDeleteEntryId(null);
      showToast(`QR venue "${target?.slug || entryId}" dihapus.`);
    } catch (err) {
      showToast(`Gagal menghapus QR venue: ${describeFirestoreFailure(err).message}`);
    }
  };

  // =========================================================
  // COMMAND CENTER WRITES (real documents, no decorative toasts)
  // =========================================================
  const handleServiceRequestStatus = async (
    req: TableServiceRequest,
    next: TableServiceRequest['status'],
    cancelReason?: string
  ) => {
    try {
      const patch: Record<string, unknown> = {
        status: next,
        handledByEmail: (user?.email || 'staff@koji.id').slice(0, 120),
        handledByUid: user?.uid || '',
        updatedAt: serverTimestamp(),
      };
      if (cancelReason) patch.cancelReason = cancelReason.slice(0, 200);
      await updateDoc(doc(db, 'tableServiceRequests', req.id), patch);
      showToast(
        next === 'cancelled'
          ? `Permintaan meja ${req.tableCode} dibatalkan.`
          : `Permintaan meja ${req.tableCode} → ${next.replace('_', ' ')}.`
      );
    } catch (err) {
      console.error('service request update failed', err);
      showToast(`Gagal memperbarui permintaan meja ${req.tableCode}: ${describeFirestoreFailure(err).message}`);
    }
  };

  const handleCancelServiceRequest = (req: TableServiceRequest) => {
    const reason =
      typeof window !== 'undefined'
        ? window.prompt('Alasan pembatalan (terlihat di riwayat meja):', 'Tamu sudah dilayani langsung')
        : null;
    if (reason === null) return;
    void handleServiceRequestStatus(req, 'cancelled', reason || 'Dibatalkan staf');
  };

  /**
   * Staff-raised hospitality request. This is the same collection the guest app
   * writes, so the item lands in the Service Desk queue and on the floor map.
   */
  const raiseStaffServiceRequest = async (
    table: QrTable,
    requestType: TableServiceRequest['requestType'],
    note: string
  ) => {
    const id = `tsr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const option = TABLE_SERVICE_OPTIONS.find((o) => o.type === requestType);
    try {
      await setDoc(doc(db, 'tableServiceRequests', id), {
        id,
        userId: user?.uid || '',
        visitorId: 'staff',
        customerName: user?.displayName || 'Tim Koji Space',
        branchId: activeBranchId || DEFAULT_BRANCHES[0].id,
        tableCode: table.tableCode.slice(0, 20),
        orderId: '',
        orderNumber: '',
        requestType,
        label: option?.label || requestType,
        note: note.slice(0, 200),
        status: 'pending',
        handledByEmail: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return true;
    } catch (err) {
      // No throw here: the caller shows the failure as a toast. Throwing left
      // the request button dead with zero feedback.
      console.error('staff service request failed', err);
      showToast(`Gagal mengirim permintaan meja ${table.tableCode}: ${describeFirestoreFailure(err).message}`);
      return false;
    }
  };

  const handleRequestCleaning = async (table: QrTable) => {
    const ok = await raiseStaffServiceRequest(table, 'cleaning', 'Cleaning meja setelah tamu selesai');
    if (ok) showToast(`Permintaan cleaning Meja ${table.tableCode} dikirim ke Service Desk.`);
  };

  const handleMarkAvailable = async (table: QrTable) => {
    const openRequests = scopedServiceRequests.filter(
      (r) =>
        r.tableCode === table.tableCode &&
        (r.status === 'pending' || r.status === 'acknowledged' || r.status === 'in_progress')
    );
    try {
      for (const req of openRequests) {
        await updateDoc(doc(db, 'tableServiceRequests', req.id), {
          status: 'completed',
          handledByEmail: (user?.email || 'staff@koji.id').slice(0, 120),
          handledByUid: user?.uid || '',
          updatedAt: serverTimestamp(),
        });
      }
      showToast(
        openRequests.length > 0
          ? `Meja ${table.tableCode} ditandai tersedia, ${openRequests.length} permintaan ditutup.`
          : `Meja ${table.tableCode} ditandai tersedia.`
      );
      setFloorSelectedCode(null);
    } catch (err) {
      console.error('table close failed', err);
      showToast(`Gagal menutup permintaan meja ${table.tableCode}: ${describeFirestoreFailure(err).message}`);
    }
  };

  /**
   * Table movement: re-points every non-terminal order and every open service
   * request, then appends an audit document. All or nothing in one batch.
   */
  const handleMoveTable = async (from: QrTable) => {
    const candidates = scopedQrTables.filter((t) => t.active && t.tableCode !== from.tableCode);
    if (candidates.length === 0) {
      showToast('Tidak ada meja lain yang aktif untuk tujuan pemindahan.');
      return;
    }
    const list = candidates.map((t) => `${t.tableCode} (${t.area})`).join(', ');
    const answer =
      typeof window !== 'undefined'
        ? window.prompt(`Pindahkan Meja ${from.tableCode} ke meja tujuan?\nTersedia: ${list}`, candidates[0].tableCode)
        : null;
    if (!answer) return;
    const target = candidates.find((t) => t.tableCode.toUpperCase() === answer.trim().toUpperCase());
    if (!target) {
      showToast(`Meja "${answer}" tidak ditemukan.`);
      return;
    }
    if (!user) return;

    const movingOrders = ordersForTable(scopedOrders, from.tableCode);
    const movingRequests = scopedServiceRequests.filter(
      (r) =>
        r.tableCode === from.tableCode &&
        (r.status === 'pending' || r.status === 'acknowledged' || r.status === 'in_progress')
    );

    try {
      const moveId = `move-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      const batch = writeBatch(db);
      for (const ord of movingOrders) {
        batch.update(doc(db, 'orders', ord.id), {
          tableOrAddress: target.tableCode,
          updatedAt: serverTimestamp(),
        });
      }
      for (const req of movingRequests) {
        batch.update(doc(db, 'tableServiceRequests', req.id), {
          tableCode: target.tableCode.slice(0, 20),
          updatedAt: serverTimestamp(),
        });
      }
      batch.set(doc(db, 'tableMoves', moveId), {
        id: moveId,
        fromCode: from.tableCode.slice(0, 20),
        toCode: target.tableCode.slice(0, 20),
        area: target.area.slice(0, 40),
        orderIds: movingOrders.map((o) => o.id).slice(0, 50),
        requestIds: movingRequests.map((r) => r.id).slice(0, 50),
        movedByEmail: (user.email || 'staff@koji.id').slice(0, 120),
        movedByUid: user.uid,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      setFloorSelectedCode(target.tableCode);
      showToast(
        `Meja ${from.tableCode} → ${target.tableCode}. ${movingOrders.length} order & ${movingRequests.length} permintaan ikut pindah.`
      );
    } catch (err) {
      console.error('table move failed', err);
      showToast(`Gagal memindahkan Meja ${from.tableCode}: ${describeFirestoreFailure(err).message}`);
    }
  };

  const handleAssignStaff = async (table: QrTable) => {
    if (staffOptions.length === 0) {
      showToast('Belum ada staf clock-in hari ini untuk ditugaskan.');
      return;
    }
    const answer =
      typeof window !== 'undefined'
        ? window.prompt(`Tugaskan staf ke Meja ${table.tableCode}:\n${staffOptions.join(', ')}`, staffOptions[0])
        : null;
    if (!answer) return;
    const match = staffOptions.find((n) => n.toLowerCase() === answer.trim().toLowerCase());
    if (!match) {
      showToast(`Staf "${answer}" tidak ada di daftar clock-in.`);
      return;
    }
    const ok = await raiseStaffServiceRequest(table, 'assistance', `Tugaskan ${match} sebagai server meja ini`);
    if (ok) showToast(`${match} ditugaskan ke Meja ${table.tableCode}.`);
  };

  /** Routes a Nerve Center event to the module that owns the record. */
  const handleNerveAction = (event: NerveEvent) => {
    nerve.markRead(event.id);
    setNerveOpen(false);
    switch (event.actionKind) {
      case 'order': {
        const target = event.orderId
          ? scopedOrders.find((o) => o.id === event.orderId)
          : event.tableCode
          ? ordersForTable(scopedOrders, event.tableCode)[0] || null
          : null;
        if (target) {
          setSelectedOrder(target);
          setKdsDrawerTab('detail');
        }
        setTab('orders');
        break;
      }
      case 'service':
        setFocusedServiceId(event.requestId || null);
        setTab('service');
        break;
      case 'table':
        setFloorSelectedCode(event.tableCode || null);
        setTab('floor');
        break;
      case 'stock':
        setTab('warehouse');
        break;
      default:
        if (event.category === 'staff') setTab('attendance');
        else if (event.category === 'finance') setTab('overview');
        else setTab('nerve');
        break;
    }
  };

  // Store Settings Save
  const saveStoreConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCfg(true);
    try {
      // setDoc replaces the whole document, so the payload is built from the
      // live config plus the form fields: branch list, review/Instagram links
      // and facilities survive instead of being deleted by this save.
      await setDoc(
        doc(db, 'storeConfig', 'main'),
        buildStoreConfigPayload(storeConfig, cfgForm, serverTimestamp())
      );
      showToast('Pengaturan toko, GPS radius absensi & payment gateway diperbarui.');
    } catch (err) {
      console.error('storeConfig save failed', err);
      showToast(`Gagal menyimpan pengaturan: ${describeFirestoreFailure(err).message}`);
    } finally {
      setSavingCfg(false);
    }
  };

  const quickToggleOpen = async () => {
    const next = !storeConfig.isOpen;
    try {
      // The old write dropped `grabFoodUrl`, a required key, so the rules
      // rejected it and the button appeared dead. The payload now always
      // carries every required key plus the untouched edge-integration fields.
      await setDoc(
        doc(db, 'storeConfig', 'main'),
        buildStoreConfigPayload(storeConfig, { isOpen: next }, serverTimestamp())
      );
      showToast(next ? 'Koji Space sekarang BUKA.' : 'Koji Space ditandai TUTUP.');
    } catch (err) {
      console.error('storeConfig toggle failed', err);
      showToast(`Gagal mengubah status toko: ${describeFirestoreFailure(err).message}`);
    }
  };

  // Wi-Fi QR image upload: sent to the server, normalized to a 720x720 PNG,
  // stored under /uploads, then pinned to cfgForm until Settings is saved.
  const uploadWifiQr = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      showToast('File QR harus berupa gambar (PNG, JPG, atau WEBP).');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      showToast('Ukuran gambar QR maksimal 8 MB.');
      return;
    }
    if (!user) {
      showToast('Sesi admin diperlukan untuk mengunggah QR Wi-Fi.');
      return;
    }
    setWifiQrUploading(true);
    try {
      const dataUrl = await blobToDataUrl(file);
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/settings/wifi-qr', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ imageDataUrl: dataUrl }),
      });
      const data = (await resp.json()) as { ok?: boolean; imageUrl?: string; error?: string };
      if (!resp.ok || !data.imageUrl) {
        throw new Error(data.error || 'Gagal mengunggah QR Wi-Fi.');
      }
      setCfgForm((prev) => ({ ...prev, wifiQrImageUrl: data.imageUrl }));
      showToast('QR Wi-Fi diunggah. Klik Simpan Pengaturan untuk menerapkan.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengunggah QR Wi-Fi.');
    } finally {
      setWifiQrUploading(false);
    }
  };

  const handleCaptureStoreGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showToast('Browser tidak mendukung GPS geolocation.');
      return;
    }
    setGpsCapturing(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCfgForm((prev) => ({
          ...prev,
          storeLat: Number(pos.coords.latitude.toFixed(6)),
          storeLng: Number(pos.coords.longitude.toFixed(6)),
        }));
        setGpsCapturing(false);
        showToast('Koordinat GPS outlet berhasil diambil. Klik Simpan Pengaturan untuk menerapkan.');
      },
      () => {
        setGpsCapturing(false);
        showToast('Gagal mengakses GPS. Pastikan izin lokasi diaktifkan.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // RBAC Staff Actions
  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    const uid = newStaffUid.trim();
    if (!/^[a-zA-Z0-9_-]{4,128}$/.test(uid)) {
      showToast('Firebase UID staff minimal 4 karakter alfanumerik.');
      return;
    }
    try {
      await setDoc(doc(db, 'admins', uid), {
        email: newStaffEmail.trim().slice(0, 120),
        name: newStaffName.trim().slice(0, 80),
        role: newStaffRole,
        area: newStaffArea.trim().slice(0, 60) || 'Bar Espresso',
        active: true,
        createdAt: serverTimestamp(),
      });
      setNewStaffUid('');
      setNewStaffEmail('');
      setNewStaffName('');
      showToast(`Tim Lapangan (${newStaffRole}) ditambahkan.`);
    } catch (err) {
      console.error('staff add failed', err);
      showToast(`Gagal menambahkan staff: ${describeFirestoreFailure(err).message}`);
    }
  };

  const handleToggleStaffActive = async (adm: AdminUser) => {
    try {
      await updateDoc(doc(db, 'admins', adm.id), {
        active: !adm.active,
      });
      showToast(`${adm.name} sekarang ${!adm.active ? 'Aktif' : 'Dinonaktifkan'}.`);
    } catch (err) {
      console.error('staff toggle failed', err);
      showToast(`Gagal mengubah status ${adm.name}: ${describeFirestoreFailure(err).message}`);
    }
  };

  const handleDeleteStaff = async (uid: string) => {
    if (uid === user?.uid) return;
    try {
      await deleteDoc(doc(db, 'admins', uid));
      showToast('Akses tim lapangan dicabut.');
    } catch (err) {
      console.error('staff delete failed', err);
      showToast(`Gagal mencabut akses staff: ${describeFirestoreFailure(err).message}`);
    }
  };

  // =========================================================
  // AUTH GATE
  // =========================================================
  if (!user || !isAdmin) {
    return (
      <div className="min-h-screen bg-[#14261C] text-[#F7F6F2] flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-md bg-[#F7F6F2] text-[#14261C] rounded-2xl border border-[#14261C]/15 p-8 space-y-6 shadow-2xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <KojiLogoMark className="w-10 h-10" />
              <div>
                <div className="koji-cond text-2xl leading-none tracking-wide uppercase">
                  KOJI BACK OFFICE
                </div>
                <div className="text-xs font-mono opacity-65 mt-1">
                  RBAC Owner Adhib & Tim Lapangan
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onBackToStorefront}
              className="text-xs font-semibold px-3 py-1.5 rounded-full border border-[#14261C]/20 hover:bg-[#14261C]/5 cursor-pointer inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Storefront
            </button>
          </div>

          {!user ? (
            <div className="space-y-4">
              <p className="text-sm leading-relaxed opacity-80 m-0">
                Masuk dengan akun Google Owner (<span className="font-mono font-semibold">{BOOTSTRAP_ADMIN_EMAIL}</span>) atau akun Tim Lapangan (Manager, Kasir, Barista, Runner) untuk mengakses Order Management dan Back Office.
              </p>
              <button
                type="button"
                onClick={handleGateSignIn}
                className="w-full py-3 rounded-full bg-[#14261C] hover:bg-[#233D2B] text-[#F7F6F2] font-semibold text-sm transition-colors cursor-pointer"
              >
                Masuk dengan Google
              </button>
              {authGateError && (
                <p className="text-xs leading-relaxed text-red-800 bg-red-50 border border-red-200 rounded-lg px-3 py-2 m-0">
                  {authGateError}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm space-y-1">
                <div className="font-bold">Akses Terbatas (RBAC)</div>
                <p className="text-xs m-0 leading-relaxed">
                  Akun <span className="font-mono font-semibold">{user.email}</span> (UID: <span className="font-mono">{user.uid}</span>) belum aktif di daftar Owner atau Tim Lapangan Koji Space.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => signOut(auth)}
                  className="flex-1 py-2.5 rounded-full border border-[#14261C]/25 font-semibold text-xs hover:bg-[#14261C]/5 cursor-pointer"
                >
                  Ganti Akun Google
                </button>
                <button
                  type="button"
                  onClick={onBackToStorefront}
                  className="flex-1 py-2.5 rounded-full bg-[#14261C] text-[#F7F6F2] font-semibold text-xs cursor-pointer"
                >
                  Kembali ke Menu
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // RBAC Navigation Filtering
  const pendingExceptionsCount = memberExceptions.filter((ex) => ex.status === 'pending').length;

  const allNavItems: {
    id: AdminTab;
    label: string;
    icon: React.ReactNode;
    count?: number;
    roles: StaffRole[];
  }[] = [
    {
      id: 'floor',
      label: 'Floor Mapper',
      icon: <MapPin className="w-4 h-4" />,
      count:
        liveTables.filter((t) => t.status !== 'available' && t.status !== 'out_of_service').length ||
        undefined,
      roles: ['owner', 'manager', 'kasir', 'barista', 'runner'],
    },
    {
      id: 'service',
      label: 'Service Desk',
      icon: <MessageCircle className="w-4 h-4" />,
      count: pendingServiceCount > 0 ? pendingServiceCount : undefined,
      roles: ['owner', 'manager', 'kasir', 'barista', 'runner'],
    },
    {
      id: 'nerve',
      label: 'Nerve Center',
      icon: <ShieldCheck className="w-4 h-4" />,
      count: nerve.unreadCount > 0 ? nerve.unreadCount : undefined,
      roles: ['owner', 'manager', 'kasir'],
    },
    {
      id: 'overview',
      label: 'KPI & Ringkasan',
      icon: <LayoutDashboard className="w-4 h-4" />,
      roles: ['owner', 'manager'],
    },
    {
      id: 'growth',
      label: 'Growth & Loyalty',
      icon: <TrendingUp className="w-4 h-4" />,
      count: pendingExceptionsCount > 0 ? pendingExceptionsCount : undefined,
      roles: ['owner', 'manager'],
    },
    {
      id: 'pos',
      label: 'POS Kasir & Tarik Web',
      icon: <MonitorCheck className="w-4 h-4" />,
      count: metrics.pendingPosGate > 0 ? metrics.pendingPosGate : undefined,
      roles: ['owner', 'manager', 'kasir', 'barista', 'runner'],
    },
    {
      id: 'orders',
      label: 'Order & Live Chat',
      icon: <ShoppingBag className="w-4 h-4" />,
      count: metrics.activeQueue,
      roles: ['owner', 'manager', 'kasir', 'barista', 'runner'],
    },
    {
      id: 'products',
      label: 'Katalog Produk',
      icon: <Coffee className="w-4 h-4" />,
      count: products.length,
      roles: ['owner', 'manager', 'kasir', 'barista'],
    },
    {
      id: 'warehouse',
      label: 'Gudang & Resep BOM',
      icon: <Boxes className="w-4 h-4" />,
      count: metrics.lowStockWarehouse.length > 0 ? metrics.lowStockWarehouse.length : undefined,
      roles: ['owner', 'manager', 'kasir', 'barista'],
    },
    {
      id: 'members',
      label: 'Koji People',
      icon: <Award className="w-4 h-4" />,
      count: members.length,
      roles: ['owner', 'manager', 'kasir'],
    },
    {
      id: 'channels',
      label: 'QR Meja & Cetak',
      icon: <QrCode className="w-4 h-4" />,
      count: qrTables.length,
      roles: ['owner', 'manager', 'kasir'],
    },
    {
      id: 'attendance',
      label: 'Absensi Foto & Radius',
      icon: <Camera className="w-4 h-4" />,
      count: metrics.todayClockIns > 0 ? metrics.todayClockIns : undefined,
      roles: ['owner', 'manager', 'kasir', 'barista', 'runner'],
    },
    {
      id: 'settings',
      label: 'Pengaturan & GPS',
      icon: <Settings className="w-4 h-4" />,
      roles: ['owner', 'manager'],
    },
    {
      id: 'staff',
      label: 'RBAC & Tim Lapangan',
      icon: <ShieldCheck className="w-4 h-4" />,
      count: admins.length + 1,
      roles: ['owner'],
    },
  ];

  const navItems = allNavItems.filter((n) => n.roles.includes(effectiveRole));

  return (
    <div className="cc-root min-h-screen bg-[#F7F6F2] text-[#14261C] flex flex-col md:flex-row">
      {/* ================= MOBILE DRAWER BACKDROP ================= */}
      {mobileNavOpen && (
        <button
          type="button"
          aria-label="Tutup menu"
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-40 bg-[#14261C]/50 backdrop-blur-[2px] md:hidden cursor-default"
        />
      )}

      {/* ================= SIDEBAR ================= */}
      <aside
        ref={asideRef}
        aria-label="Navigasi Back Office"
        className={[
          'bg-[#14261C] text-[#F7F6F2] flex flex-col',
          'fixed inset-y-0 left-0 z-50 w-[284px] shadow-2xl',
          'transition-transform duration-300 ease-out',
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full',
          'md:sticky md:top-0 md:h-screen md:z-30 md:translate-x-0 md:shadow-none',
          'md:border-r md:border-[#14261C]/15 md:shrink-0',
          'md:transition-[width] md:duration-300 md:ease-out',
          isRail ? 'md:w-[76px]' : 'md:w-[270px]',
        ].join(' ')}
      >
        {/* Brand + collapse toggle */}
        <div
          className={[
            'border-b border-white/10 flex items-center p-4 md:p-5',
            isRail ? 'md:justify-center md:px-2' : '',
          ].join(' ')}
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <KojiLogoMark
              className="w-9 h-9 shrink-0"
              colors={['#F7F6F2', '#EA580C', '#F7F6F2', '#FFB27A']}
            />
            <div className={`min-w-0 ${isRail ? 'md:hidden' : ''}`}>
              <div className="koji-cond text-xl tracking-wide leading-none truncate">
                KOJI SPACE
              </div>
              <div className="text-[11px] font-mono text-[#EA580C] mt-0.5 truncate">
                {ROLE_LABELS[effectiveRole]}
              </div>
            </div>
          </div>

          {/* Desktop collapse */}
          <button
            type="button"
            onClick={() => setSidebarCollapsed(true)}
            title="Sembunyikan menu"
            aria-label="Sembunyikan menu"
            className={`hidden md:inline-flex shrink-0 items-center justify-center w-8 h-8 rounded-lg text-[#F7F6F2]/60 hover:text-[#F7F6F2] hover:bg-white/10 transition-colors cursor-pointer ${
              isRail ? 'md:hidden' : ''
            }`}
          >
            <ChevronsLeft className="w-4 h-4" />
          </button>

          {/* Mobile close */}
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Tutup menu"
            className="md:hidden inline-flex shrink-0 items-center justify-center w-8 h-8 rounded-lg text-[#F7F6F2]/70 hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Expand button when auto-collapsed (desktop only) */}
        {isRail && (
          <button
            type="button"
            onClick={() => {
              setAutoHidden(false);
              setSidebarCollapsed(false);
            }}
            title="Lebarkan menu"
            aria-label="Lebarkan menu"
            className="hidden md:inline-flex mx-auto mt-3 w-9 h-9 items-center justify-center rounded-lg text-[#F7F6F2]/60 hover:text-[#F7F6F2] hover:bg-white/10 transition-colors cursor-pointer"
          >
            <ChevronsLeft className="w-4 h-4 rotate-180" />
          </button>
        )}

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-4">
          {NAV_GROUPS.map((group) => {
            const groupItems = group.ids
              .map((id) => navItems.find((n) => n.id === id))
              .filter((n): n is NonNullable<typeof n> => Boolean(n));
            if (groupItems.length === 0) return null;
            return (
              <div key={group.label} className="space-y-1">
                <div
                  className={`px-3 pb-1 text-[10px] font-mono uppercase tracking-[0.14em] text-[#F7F6F2]/40 ${
                    isRail ? 'md:hidden' : ''
                  }`}
                >
                  {group.label}
                </div>
                {groupItems.map((item) => {
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      title={item.label}
                      aria-current={active ? 'page' : undefined}
                      className={[
                        'group relative flex w-full items-center rounded-lg text-sm font-medium transition-colors cursor-pointer',
                        isRail
                          ? 'md:justify-center md:px-0 justify-between px-3.5 gap-3'
                          : 'justify-between px-3.5 gap-3',
                        'py-2.5',
                        active
                          ? 'bg-[#F7F6F2] text-[#14261C] font-semibold'
                          : 'text-[#F7F6F2]/80 hover:bg-white/8 hover:text-[#F7F6F2]',
                      ].join(' ')}
                    >
                      <span
                        className={`flex items-center gap-2.5 min-w-0 ${
                          isRail ? 'md:gap-0' : ''
                        }`}
                      >
                        <span className="shrink-0">{item.icon}</span>
                        <span className={`truncate ${isRail ? 'md:hidden' : ''}`}>
                          {item.label}
                        </span>
                      </span>

                      {item.count !== undefined && (
                        <span
                          className={[
                            'font-mono text-xs tabular-nums px-1.5 py-0.5 rounded shrink-0',
                            isRail ? 'md:hidden' : '',
                            active ? 'bg-[#14261C]/12 text-[#14261C]' : 'bg-white/10 text-[#F7F6F2]',
                          ].join(' ')}
                        >
                          {item.count}
                        </span>
                      )}

                      {/* collapsed dot for pending counts */}
                      {item.count !== undefined && isRail && (
                        <span className="hidden md:block absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#EA580C]" />
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {/* Signed-in identity + actions */}
        <div className="border-t border-white/10 p-3 md:p-4 space-y-3">
          <div
            className={`flex items-center gap-3 min-w-0 ${
              isRail ? 'md:justify-center' : ''
            }`}
          >
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Foto profil'}
                referrerPolicy="no-referrer"
                loading="lazy"
                className="w-9 h-9 rounded-full object-cover ring-2 ring-[#EA580C]/60 shrink-0"
              />
            ) : (
              <span className="w-9 h-9 rounded-full bg-white/15 ring-2 ring-[#EA580C]/60 inline-flex items-center justify-center shrink-0">
                <CircleUserRound className="w-5 h-5 text-[#F7F6F2]/80" />
              </span>
            )}
            <div className={`min-w-0 ${isRail ? 'md:hidden' : ''}`}>
              <div className="text-xs font-semibold truncate">
                {user.displayName || 'Tim Koji Space'}
              </div>
              <div className="font-mono text-[11px] opacity-65 truncate">{user.email}</div>
              <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#EA580C]/20 text-[#EA580C]">
                <ShieldCheck className="w-3 h-3" />
                {ROLE_LABELS[effectiveRole]}
              </div>
            </div>
          </div>

          <div className={`flex gap-2 ${isRail ? 'md:flex-col' : ''}`}>
            <button
              type="button"
              onClick={onBackToStorefront}
              title="Buka Storefront"
              className="flex-1 py-2 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Store className="w-3.5 h-3.5 shrink-0" />
              <span className={isRail ? 'md:hidden' : ''}>Storefront</span>
            </button>
            <button
              type="button"
              onClick={() => signOut(auth)}
              title="Keluar"
              aria-label="Keluar"
              className="py-2 px-2.5 rounded-lg bg-white/10 hover:bg-red-500/30 text-xs inline-flex items-center justify-center cursor-pointer transition-colors"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 flex flex-col">
        <CommandHeader
          branches={branchOptions}
          branchId={activeBranchId}
          onBranch={setActiveBranchId}
          live={Boolean(user && isAdmin)}
          unreadCount={nerve.unreadCount}
          muted={nerve.muted}
          onToggleMute={() => nerve.setMuted(!nerve.muted)}
          volume={nerve.volume}
          onVolume={nerve.setVolume}
          desktopEnabled={nerve.desktopEnabled}
          desktopPermission={nerve.desktopPermission}
          onToggleDesktop={nerve.toggleDesktop}
          soundPreset={nerve.soundPreset}
          onSoundPreset={nerve.setSoundPreset}
          onTestSound={nerve.soundTest}
          onOpenNerve={() => setNerveOpen(true)}
          userName={user?.displayName || 'Tim Koji Space'}
          userEmail={user?.email || ''}
          photoUrl={user?.photoURL || null}
          roleLabel={ROLE_LABELS[effectiveRole]}
          subtitle={storeConfig.storeName}
          leading={
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Buka menu"
              title="Buka menu"
              className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-neutral-200 bg-white text-[#14261C] hover:bg-neutral-50 cursor-pointer shrink-0"
            >
              <PanelLeft className="w-4 h-4" />
            </button>
          }
        >
          {isManagerOrOwner && (
            <>
              <button
                type="button"
                onClick={quickToggleOpen}
                className={`px-3 md:px-3.5 py-2 rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  storeConfig.isOpen
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                <span className="hidden sm:inline">Status Toko: </span>
                {storeConfig.isOpen ? 'BUKA' : 'TUTUP'}
              </button>
              <button
                type="button"
                onClick={() => handleSeedDefaults(false)}
                disabled={seeding}
                title="Sinkronkan Data"
                className="px-3 md:px-3.5 py-2 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${seeding ? 'animate-spin' : ''}`} />
                <span className="hidden lg:inline">Sinkronkan Data</span>
              </button>
            </>
          )}
        </CommandHeader>

        {toast && (
          <div className="mx-6 mt-4 px-4 py-2.5 rounded-lg bg-[#14261C] text-[#F7F6F2] text-xs font-medium flex items-center justify-between">
            <span>{toast}</span>
            <button type="button" onClick={() => setToast(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="p-6 space-y-6 flex-1 overflow-y-auto">
          {/* ================= KOJI FLOOR MAPPER TAB ================= */}
          {tab === 'floor' && (
            <div className="cc-grid-floor">
              <FloorMapper
                liveTables={liveTables}
                areas={floorAreas}
                selectedCode={floorSelectedCode}
                onSelect={(code) => setFloorSelectedCode(code)}
                onOpenTableAdmin={() => setTab('channels')}
              />
              <NervePanel
                events={nerve.events}
                unreadCount={nerve.unreadCount}
                isRead={nerve.isRead}
                onMarkRead={nerve.markRead}
                onMarkAllRead={nerve.markAllRead}
                onAction={handleNerveAction}
                compact
              />
            </div>
          )}

          {/* ================= KOJI SERVICE DESK TAB ================= */}
          {tab === 'service' && (
            <div className="space-y-5">
              <ServiceDesk
                requests={scopedServiceRequests}
                focusedId={focusedServiceId}
                onAdvance={handleServiceRequestStatus}
                onCancel={handleCancelServiceRequest}
                onOpenTable={(code) => {
                  setFloorSelectedCode(code);
                  setTab('floor');
                }}
              />
            </div>
          )}

          {/* ================= KOJI NERVE CENTER TAB ================= */}
          {tab === 'nerve' && (
            <div className="cc-grid-nerve">
              <NervePanel
                events={nerve.events}
                unreadCount={nerve.unreadCount}
                isRead={nerve.isRead}
                onMarkRead={nerve.markRead}
                onMarkAllRead={nerve.markAllRead}
                onAction={handleNerveAction}
              />
              <div className="space-y-5">
                <OperationsIntelligence
                  data={intelligence}
                  onDrill={(key) => setDrillKey(key)}
                  rangeDays={intelRange}
                  onRange={setIntelRange}
                  areas={floorAreas}
                  area={intelArea}
                  onArea={setIntelArea}
                  status={intelStatus}
                  onStatus={setIntelStatus}
                  branchLabel={
                    branchOptions.find((b) => b.id === activeBranchId)?.name || 'Semua cabang'
                  }
                />
                <RoleLegend role={effectiveRole} />
              </div>
            </div>
          )}

          {/* ================= OVERVIEW KPI DASHBOARD TAB ================= */}
          {tab === 'overview' && isManagerOrOwner && (
            <>
              {/* KPI Top Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-1">
                  <div className="text-[11px] font-mono uppercase text-neutral-500">
                    Omzet Hari Ini · All-Time
                  </div>
                  <div className="text-2xl font-bold tabular-nums text-[#14261C]">
                    {formatIDR(metrics.todayRevenue)}
                  </div>
                  <div className="text-xs text-neutral-600 flex items-center justify-between">
                    <span>{metrics.todayOrdersCount} order hari ini</span>
                    <span className="font-mono font-semibold text-neutral-500">
                      Total: {formatIDR(metrics.revenue)}
                    </span>
                  </div>
                </div>

                <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-1">
                  <div className="text-[11px] font-mono uppercase text-neutral-500">
                    Avg Order Value &amp; Gross Margin
                  </div>
                  <div className="text-2xl font-bold tabular-nums text-[#14261C]">
                    {formatIDR(metrics.aov)}
                  </div>
                  <div className="text-xs text-neutral-600 flex items-center justify-between">
                    <span>Est. Modal: {formatIDR(metrics.totalCogs)}</span>
                    <span className="font-mono font-bold text-emerald-700">
                      Margin {metrics.grossMarginPct}%
                    </span>
                  </div>
                </div>

                <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-1">
                  <div className="text-[11px] font-mono uppercase text-neutral-500">
                    Split Pembayaran (QRIS vs Tunai)
                  </div>
                  <div className="text-lg font-bold tabular-nums text-[#EA580C]">
                    QRIS {formatIDR(metrics.qrisRevenue)}
                  </div>
                  <div className="text-xs text-neutral-600 flex items-center justify-between">
                    <span>Tunai POS: {formatIDR(metrics.cashRevenue)}</span>
                    <span>Partner: {formatIDR(metrics.partnerRevenue)}</span>
                  </div>
                </div>

                <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-1">
                  <div className="text-[11px] font-mono uppercase text-neutral-500">
                    Web-to-POS Gate &amp; Absensi
                  </div>
                  <div className="flex items-baseline gap-3">
                    <div className="text-2xl font-bold tabular-nums text-[#DC2626]">
                      {metrics.pendingPosGate}
                    </div>
                    <span className="text-xs text-neutral-600">menunggu ditarik ke POS</span>
                  </div>
                  <div className="text-xs text-neutral-600 flex items-center justify-between pt-0.5">
                    <span>Clock-in hari ini: {metrics.todayClockIns} staf</span>
                    <button
                      type="button"
                      onClick={() => setTab('pos')}
                      className="text-[11px] font-bold text-[#14261C] underline cursor-pointer bg-transparent border-0 p-0"
                    >
                      Buka POS Kasir →
                    </button>
                  </div>
                </div>
              </div>

              {/* KPI Analytics Middle Row: Top 5 Menu + Low-Stock Warehouse */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-bold text-sm m-0">Top 5 Menu Terlaris (Qty &amp; Omzet)</h2>
                    <span className="text-[11px] font-mono text-neutral-500">
                      {metrics.validOrderCount} order valid
                    </span>
                  </div>
                  {metrics.topProducts.length === 0 ? (
                    <div className="text-xs text-neutral-500 py-4">
                      Belum ada transaksi tercatat.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {metrics.topProducts.map((tp, idx) => {
                        const maxQty = metrics.topProducts[0]?.qty || 1;
                        const widthPct = Math.max(12, Math.round((tp.qty / maxQty) * 100));
                        return (
                          <div key={tp.name} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-[#14261C]">
                                {idx + 1}. {tp.name}
                              </span>
                              <span className="font-mono text-neutral-600 tabular-nums">
                                {tp.qty} cup · {formatIDR(tp.rev)}
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-neutral-100 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#14261C]"
                                style={{ width: `${widthPct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-bold text-sm m-0">Peringatan Stok Gudang &amp; Member</h2>
                    <button
                      type="button"
                      onClick={() => setTab('warehouse')}
                      className="text-xs font-semibold text-[#14261C] underline cursor-pointer bg-transparent border-0 p-0"
                    >
                      Kelola Gudang →
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-2.5 rounded-lg bg-[#F7F6F2] border border-neutral-200">
                      <div className="text-lg font-bold tabular-nums text-[#14261C]">
                        {warehouseItems.length}
                      </div>
                      <div className="text-[11px] text-neutral-500">Bahan Gudang</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#F7F6F2] border border-neutral-200">
                      <div className="text-lg font-bold tabular-nums text-[#EA580C]">
                        {metrics.memberCount}
                      </div>
                      <div className="text-[11px] text-neutral-500">Koji People</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#F7F6F2] border border-neutral-200">
                      <div className="text-lg font-bold tabular-nums">
                        {metrics.activeProducts}/{products.length}
                      </div>
                      <div className="text-[11px] text-neutral-500">Menu Aktif</div>
                    </div>
                  </div>
                  {metrics.lowStockWarehouse.length === 0 ? (
                    <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                      Semua stok bahan baku gudang dalam batas aman.
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-36 overflow-y-auto">
                      {metrics.lowStockWarehouse.map((w) => (
                        <div
                          key={w.id}
                          className="flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-red-900"
                        >
                          <span className="font-semibold">{w.name}</span>
                          <span className="font-mono font-bold tabular-nums">
                            {w.currentStock} / min {w.minStock} {w.unit}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-bold text-base m-0">Antrean Order Live (Web-to-POS Gate &amp; Bar)</h2>
                    <p className="text-xs text-neutral-500 m-0 mt-0.5">
                      Order Web/QR wajib ditarik &amp; dikonfirmasi via POS terlebih dahulu sebelum diracik Barista.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('pos')}
                    className="px-3.5 py-2 rounded-lg bg-[#14261C] text-[#F7F6F2] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <MonitorCheck className="w-3.5 h-3.5" /> Buka POS Kasir
                  </button>
                </div>

                {loadingOrders ? (
                  <div className="p-8 text-center text-sm text-neutral-500">
                    Memuat pesanan real-time...
                  </div>
                ) : orders.filter((o) => o.status !== 'completed' && o.status !== 'cancelled').length === 0 ? (
                  <div className="p-10 text-center text-sm text-neutral-500">
                    Tidak ada antrean aktif saat ini.
                  </div>
                ) : (
                  <div className="divide-y divide-neutral-200">
                    {orders
                      .filter((o) => o.status !== 'completed' && o.status !== 'cancelled')
                      .map((ord) => {
                        const st = ORDER_STATUS_META[ord.status];
                        const next = NEXT_STATUS[ord.status];
                        const needsPosPull = ord.status === 'pending' && !ord.posConfirmed;
                        return (
                          <div
                            key={ord.id}
                            className="px-5 py-4 flex flex-wrap items-center justify-between gap-4"
                          >
                            <div className="space-y-1 min-w-[220px]">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono font-bold text-sm">{ord.orderNumber}</span>
                                <span
                                  className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${st.badge}`}
                                >
                                  {st.label}
                                </span>
                                {needsPosPull ? (
                                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 font-bold">
                                    Perlu Tarik POS
                                  </span>
                                ) : (
                                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                                    POS Terkonfirmasi
                                  </span>
                                )}
                                <span className="text-xs font-semibold text-[#14261C]">
                                  {ord.orderChannel || ord.orderType}
                                </span>
                                <span className="text-xs text-neutral-500">· {ord.tableOrAddress}</span>
                              </div>
                              <div className="text-sm font-medium">{ord.customerName}</div>
                              <div className="text-xs text-neutral-600">
                                {ord.items.map((it) => `${it.qty}Ã— ${it.name}`).join(', ')}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <div className="font-mono font-bold text-sm tabular-nums mr-1">
                                {formatIDR(ord.total)}
                              </div>
                              {ord.paymentStatus !== 'paid' && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateOrder(ord, { paymentStatus: 'paid' })}
                                  className="px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                                >
                                  Konfirmasi Lunas
                                </button>
                              )}
                              {needsPosPull ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateOrder(ord, { status: 'preparing', confirmToPos: true })
                                  }
                                  className="px-3.5 py-2 rounded-lg bg-[#EA580C] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <ArrowDownToLine className="w-3.5 h-3.5" />
                                  Tarik ke POS &amp; Racik
                                </button>
                              ) : (
                                next && (
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateOrder(ord, { status: next.status })}
                                    className="px-3.5 py-2 rounded-lg bg-[#14261C] text-[#F7F6F2] text-xs font-semibold hover:bg-[#233D2B] cursor-pointer"
                                  >
                                    {next.action}
                                  </button>
                                )
                              )}
                              <button
                                type="button"
                                onClick={() => setSelectedOrder(ord)}
                                className="px-3 py-2 rounded-lg border border-neutral-200 text-xs font-semibold inline-flex items-center gap-1 hover:bg-neutral-50 cursor-pointer"
                              >
                                <MessageCircle className="w-3.5 h-3.5" /> Chat
                              </button>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            </>
          )}

          {/* ================= GROWTH FLYWHEEL & LOYALTY TAB ================= */}
          {tab === 'growth' && isManagerOrOwner && (
            <GrowthFlywheelTab
              staffEmail={user.email || 'owner@koji.id'}
              orders={orders}
              members={members}
              redemptions={redemptions}
              products={products}
              recipes={recipes}
              warehouseItems={warehouseItems}
              growthConfig={growthConfig}
              campaigns={habitCampaigns}
              daypartBundles={daypartBundles}
              habitVisits={habitVisits}
              pointLedger={pointLedger}
              memberExceptions={memberExceptions}
              fullCircleClaims={fullCircleClaims}
              referrals={referrals}
              crmAutomations={crmAutomations}
              crmLogs={crmLogs}
              auditLogs={auditLogs}
              marketingCampaigns={marketingCampaigns}
              onSeedGrowthDefaults={() => handleSeedGrowthDefaults(false)}
              onToast={showToast}
            />
          )}

          {/* ================= POS KASIR CONSOLE TAB ================= */}
          {tab === 'pos' && (
            <PosConsole
              userUid={user.uid}
              staffEmail={user.email || 'staff@koji.id'}
              staffName={user.displayName || 'Kasir Koji'}
              orders={orders}
              products={products}
              warehouseItems={warehouseItems}
              recipes={recipes}
              members={members}
              redemptions={redemptions}
              qrTables={scopedQrTables}
              storeConfig={storeConfig}
              initialTableCode={posPrefillTable}
              onTableConsumed={() => setPosPrefillTable(null)}
              campaigns={habitCampaigns}
              daypartBundles={daypartBundles}
              growthConfig={growthConfig}
              habitVisits={habitVisits}
              referrals={referrals}
              onToast={showToast}
            />
          )}

          {/* ================= ORDER MANAGEMENT TAB (KDS PIPELINE + TABLE VIEW) ================= */}
          {tab === 'orders' && (
            <KdsOrdersBoard
              orders={orders}
              products={products}
              storeConfig={storeConfig}
              loadingOrders={loadingOrders}
              kdsDark={kdsDark}
              onToggleKdsDark={toggleKdsDark}
              channelFilter={orderChannelFilter}
              onChannelFilterChange={setOrderChannelFilter}
              searchQuery={orderSearch}
              onSearchQueryChange={setOrderSearch}
              onOpenPos={() => setTab('pos')}
              onOpenOrder={openOrderDrawer}
              onUpdateOrder={handleUpdateOrder}
              tableContent={
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(['all', 'pending', 'preparing', 'ready', 'completed', 'cancelled'] as const).map(
                        (st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setOrderStatusFilter(st)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                              orderStatusFilter === st
                                ? 'bg-[#14261C] text-[#F7F6F2] border-[#14261C]'
                                : 'bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-50'
                            }`}
                          >
                            {st === 'all' ? 'Semua Status' : ORDER_STATUS_META[st].label}
                          </button>
                        )
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={orderChannelFilter}
                        onChange={(e) => setOrderChannelFilter(e.target.value as 'all' | OrderChannel)}
                        className="px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-medium"
                      >
                        <option value="all">Semua Channel</option>
                        {ORDER_CHANNELS.map((ch) => (
                          <option key={ch} value={ch}>
                            {ch}
                          </option>
                        ))}
                      </select>
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={orderSearch}
                          onChange={(e) => setOrderSearch(e.target.value)}
                          placeholder="Cari order / pelanggan / meja..."
                          className="pl-8 pr-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs w-52 focus:outline-none focus:border-[#14261C]"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="bg-white border border-neutral-200 rounded-xl overflow-x-auto">
                    <table className="w-full min-w-[840px] text-left text-sm border-collapse">
                      <thead>
                        <tr className="border-b border-neutral-200 bg-neutral-50 text-xs font-mono uppercase text-neutral-500">
                          <th className="py-3 px-4">Order & Channel</th>
                          <th className="py-3 px-4">Pelanggan & Meja/Alamat</th>
                          <th className="py-3 px-4">Menu Item</th>
                          <th className="py-3 px-4">Payment Gateway</th>
                          <th className="py-3 px-4">Status & Gate POS</th>
                          <th className="py-3 px-4 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200">
                        {loadingOrders ? (
                          <tr>
                            <td colSpan={6} className="py-10 text-center text-neutral-500 text-sm">
                              Menghubungkan ke Firestore real-time...
                            </td>
                          </tr>
                        ) : filteredOrders.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-10 text-center text-neutral-500 text-sm">
                              Belum ada data pesanan yang cocok.
                            </td>
                          </tr>
                        ) : (
                          filteredOrders.map((ord) => {
                            const st = ORDER_STATUS_META[ord.status];
                            const paySt =
                              PAY_STATUS_META[ord.paymentStatus || 'unpaid'] || PAY_STATUS_META.unpaid;
                            const needsPosPull = ord.status === 'pending' && !ord.posConfirmed;
                            return (
                              <tr key={ord.id} className="hover:bg-neutral-50/70">
                                <td className="py-3 px-4 align-top">
                                  <div className="font-mono font-bold text-xs">{ord.orderNumber}</div>
                                  <div className="text-[11px] font-semibold text-[#14261C] mt-0.5">
                                    {ord.orderChannel || ord.orderType}
                                  </div>
                                  <div className="text-[11px] text-neutral-500">
                                    {formatTimestamp(ord.createdAt)}
                                  </div>
                                </td>
                                <td className="py-3 px-4 align-top">
                                  <div className="font-semibold text-xs">{ord.customerName}</div>
                                  <div className="text-[11px] text-neutral-600">
                                    {ord.tableOrAddress}
                                  </div>
                                  {ord.customerPhone && (
                                    <div className="text-[11px] font-mono text-neutral-500">
                                      {ord.customerPhone}
                                    </div>
                                  )}
                                </td>
                                <td className="py-3 px-4 align-top max-w-xs">
                                  <div className="text-xs text-neutral-800">
                                    {ord.items
                                      .map((it) => `${it.qty}Ã— ${it.name}${it.variant ? ` (${it.variant})` : ''}`)
                                      .join(', ')}
                                  </div>
                                  {ord.notes && (
                                    <div className="text-[11px] text-amber-800 mt-0.5">
                                      Catatan: {ord.notes}
                                    </div>
                                  )}
                                </td>
                                <td className="py-3 px-4 align-top">
                                  <div className="font-mono font-bold text-xs tabular-nums">
                                    {formatIDR(ord.total)}
                                  </div>
                                  <div className="flex items-center gap-1.5 mt-1">
                                    <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${paySt.cls}`}>
                                      {ord.paymentMethod || 'QRIS'} · {paySt.label}
                                    </span>
                                  </div>
                                  {ord.paymentStatus !== 'paid' && (
                                    <button
                                      type="button"
                                      onClick={() => handleUpdateOrder(ord, { paymentStatus: 'paid' })}
                                      className="mt-1.5 text-[11px] font-semibold text-emerald-700 underline cursor-pointer bg-transparent border-0 p-0"
                                    >
                                      Tandai Lunas
                                    </button>
                                  )}
                                </td>
                                <td className="py-3 px-4 align-top space-y-1.5">
                                  {needsPosPull ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdateOrder(ord, { status: 'preparing', confirmToPos: true })
                                      }
                                      className="px-2.5 py-1.5 rounded-lg bg-[#EA580C] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <ArrowDownToLine className="w-3 h-3" />
                                      Tarik ke POS
                                    </button>
                                  ) : (
                                    <select
                                      value={ord.status}
                                      onChange={(e) =>
                                        handleUpdateOrder(ord, { status: e.target.value as OrderStatus })
                                      }
                                      className={`text-xs font-semibold px-2 py-1 rounded border cursor-pointer ${st.badge}`}
                                    >
                                      {Object.entries(ORDER_STATUS_META).map(([val, meta]) => (
                                        <option key={val} value={val}>
                                          {meta.label}
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                  <div className="text-[10px] font-mono text-neutral-500">
                                    {ord.posConfirmed ? '✓ POS Gate Confirmed' : 'Menunggu POS'}
                                  </div>
                                </td>
                                <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => openOrderDrawer(ord, 'detail')}
                                      className="px-2.5 py-1 rounded border border-neutral-200 text-xs font-medium hover:bg-neutral-100 inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <MessageCircle className="w-3 h-3" />
                                      Detail &amp; Chat
                                    </button>
                                    {isManagerOrOwner &&
                                      (confirmDeleteOrderId === ord.id ? (
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteOrder(ord.id)}
                                          className="px-2.5 py-1 rounded bg-red-600 text-white text-xs font-semibold cursor-pointer"
                                        >
                                          Yakin?
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteOrderId(ord.id)}
                                          className="p-1.5 rounded text-red-700 hover:bg-red-50 cursor-pointer"
                                          aria-label="Hapus order"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      ))}
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              }
            />
          )}

          {/* ================= PRODUCTS TAB ================= */}
          {tab === 'products' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={prodSearch}
                      onChange={(e) => setProdSearch(e.target.value)}
                      placeholder="Cari menu atau biji kopi..."
                      className="pl-8 pr-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs w-56 focus:outline-none focus:border-[#14261C]"
                    />
                  </div>
                  <select
                    value={prodCatFilter}
                    onChange={(e) => setProdCatFilter(e.target.value as 'all' | ProductCategory)}
                    className="px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-medium"
                  >
                    <option value="all">Semua Kategori</option>
                    {PRODUCT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                {isManagerOrOwner && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsNewProd(true);
                      setEditingProd({
                        id: '',
                        name: '',
                        category: 'Signature',
                        price: 25000,
                        description: '',
                        ingredients: '',
                        color: '#14261C',
                        badge: 'New',
                        featured3D: false,
                        available: true,
                        stock: 30,
                        sortOrder: products.length + 1,
                      });
                    }}
                    className="px-4 py-2 rounded-lg bg-[#14261C] text-[#F7F6F2] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Tambah Menu Baru
                  </button>
                )}
              </div>

              <div className="bg-white border border-neutral-200 rounded-xl overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-neutral-200 bg-neutral-50 text-xs font-mono uppercase text-neutral-500">
                      <th className="py-3 px-4">Produk</th>
                      <th className="py-3 px-4">Kategori</th>
                      <th className="py-3 px-4">Harga</th>
                      <th className="py-3 px-4">Stok</th>
                      <th className="py-3 px-4">Hero 3D</th>
                      <th className="py-3 px-4">Status</th>
                      {isManagerOrOwner && <th className="py-3 px-4 text-right">Aksi</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200">
                    {filteredProducts.map((p) => (
                      <tr key={p.id} className="hover:bg-neutral-50/70">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <img
                              src={getProductImageUrl(p)}
                              alt={p.name}
                              className="w-10 h-10 rounded-lg object-contain p-0.5 shrink-0 bg-neutral-100"
                            />
                            <div>
                              <div className="font-semibold text-xs">{p.name}</div>
                              <div className="text-[11px] font-mono text-neutral-500 flex items-center gap-1.5">
                                <span
                                  className="inline-block w-2.5 h-2.5 rounded-full border border-black/10"
                                  style={{ background: p.color }}
                                />
                                #{p.sortOrder} · {p.badge || '—'}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs">{p.category}</td>
                        <td className="py-3 px-4 font-mono font-semibold text-xs tabular-nums">
                          {formatIDR(p.price)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => quickUpdateProduct(p, { stock: Math.max(0, p.stock - 1) })}
                              className="w-6 h-6 rounded border border-neutral-200 text-xs hover:bg-neutral-100 cursor-pointer"
                            >
                              -
                            </button>
                            <span
                              className={`font-mono text-xs w-8 text-center tabular-nums font-semibold ${
                                p.stock < 15 ? 'text-[#DC2626]' : ''
                              }`}
                            >
                              {p.stock}
                            </span>
                            <button
                              type="button"
                              onClick={() => quickUpdateProduct(p, { stock: p.stock + 1 })}
                              className="w-6 h-6 rounded border border-neutral-200 text-xs hover:bg-neutral-100 cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            disabled={!isManagerOrOwner}
                            onClick={() => quickUpdateProduct(p, { featured3D: !p.featured3D })}
                            className={`px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer inline-flex items-center gap-1 disabled:opacity-60 ${
                              p.featured3D
                                ? 'bg-amber-50 border-amber-300 text-amber-900'
                                : 'bg-white border-neutral-200 text-neutral-500'
                            }`}
                          >
                            <Sparkles className="w-3 h-3" />
                            {p.featured3D ? '3D Aktif' : 'Standar'}
                          </button>
                        </td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => quickUpdateProduct(p, { available: !p.available })}
                            className={`px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                              p.available
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : 'bg-neutral-100 border-neutral-300 text-neutral-600'
                            }`}
                          >
                            {p.available ? 'Tersedia' : 'Habis'}
                          </button>
                        </td>
                        {isManagerOrOwner && (
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setIsNewProd(false);
                                  setEditingProd({ ...p });
                                }}
                                className="px-2.5 py-1 rounded border border-neutral-200 text-xs font-medium hover:bg-neutral-100 cursor-pointer"
                              >
                                Edit
                              </button>
                              {confirmDeleteProdId === p.id ? (
                                <button
                                  type="button"
                                  onClick={() => deleteProduct(p.id)}
                                  className="px-2.5 py-1 rounded bg-red-600 text-white text-xs font-semibold cursor-pointer"
                                >
                                  Hapus!
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteProdId(p.id)}
                                  className="p-1.5 rounded text-red-700 hover:bg-red-50 cursor-pointer"
                                  aria-label="Hapus produk"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= WAREHOUSE & RECIPE BOM TAB ================= */}
          {tab === 'warehouse' && (
            <WarehouseRecipeTab
              staffEmail={user.email || 'staff@koji.id'}
              isManagerOrOwner={isManagerOrOwner}
              products={products}
              warehouseItems={warehouseItems}
              recipes={recipes}
              inventoryLogs={inventoryLogs}
              onToast={showToast}
            />
          )}

          {/* ================= KOJI PEOPLE MEMBERS TAB ================= */}
          {tab === 'members' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 bg-white border border-neutral-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-bold text-base m-0">Direktori Member Koji People</h2>
                    <p className="text-xs text-neutral-500 m-0 mt-0.5">
                      Seed (0–49 pt) · Brew (50–149 pt) · Roast (150–299 pt) · Reserve (300+ pt)
                    </p>
                  </div>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      placeholder="Cari member / kode KP..."
                      className="pl-8 pr-3 py-2 rounded-lg border border-neutral-200 text-xs w-52"
                    />
                  </div>
                </div>

                <div className="divide-y divide-neutral-200">
                  {filteredMembers.length === 0 ? (
                    <div className="p-10 text-center text-sm text-neutral-500">
                      Belum ada member Koji People terdaftar.
                    </div>
                  ) : (
                    filteredMembers.map((m) => (
                      <div
                        key={m.id}
                        className="px-5 py-4 flex flex-wrap items-center justify-between gap-4"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm">{m.name}</span>
                            <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#14261C] text-[#F7F6F2]">
                              {m.memberCode}
                            </span>
                            <span className="text-xs font-semibold text-[#EA580C]">
                              {m.tier}
                            </span>
                          </div>
                          <div className="text-xs text-neutral-500 mt-0.5">
                            {m.phone || '—'} · {m.email || 'Walk-in Member'} · {m.totalOrders} order ({formatIDR(m.totalSpent)})
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-sm tabular-nums mr-2">
                            {m.points} pts
                          </span>
                          <button
                            type="button"
                            onClick={() => handleAdjustMemberPoints(m, -10)}
                            className="px-2.5 py-1 rounded border border-neutral-200 text-xs hover:bg-neutral-100 cursor-pointer"
                          >
                            -10
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAdjustMemberPoints(m, 10)}
                            className="px-2.5 py-1 rounded bg-[#14261C] text-[#F7F6F2] text-xs font-semibold cursor-pointer"
                          >
                            +10
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <form
                onSubmit={handleAddMember}
                className="bg-white border border-neutral-200 rounded-xl p-6 space-y-4 h-fit"
              >
                <h2 className="font-bold text-base m-0">Daftarkan Member Kasir</h2>
                <p className="text-xs text-neutral-500 m-0">
                  Member baru langsung mendapat 10 poin sambutan Koji People.
                </p>
                <div>
                  <label className="block text-xs font-semibold mb-1">Nama Lengkap *</label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={newMemberName}
                    onChange={(e) => setNewMemberName(e.target.value)}
                    placeholder="Contoh: Raka Pratama"
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">No. WhatsApp</label>
                  <input
                    type="tel"
                    maxLength={30}
                    value={newMemberPhone}
                    onChange={(e) => setNewMemberPhone(e.target.value)}
                    placeholder="0856..."
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Email (Opsional)</label>
                  <input
                    type="email"
                    maxLength={120}
                    value={newMemberEmail}
                    onChange={(e) => setNewMemberEmail(e.target.value)}
                    placeholder="member@gmail.com"
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-[#14261C] text-[#F7F6F2] text-sm font-semibold cursor-pointer"
                >
                  Buat Kartu Koji People
                </button>
              </form>
            </div>
          )}

          {/* ================= QR MEJA & CHANNELS TAB ================= */}
          {tab === 'channels' && (
            <div className="space-y-6">
              {/* Omnichannel & Payment Gateway Summary */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-1">
                  <div className="text-xs font-mono text-emerald-700 font-bold">GRABFOOD</div>
                  <div className="text-xs text-neutral-600 truncate">{storeConfig.grabFoodUrl}</div>
                  <div className="text-[11px] font-mono text-neutral-500 pt-1">
                    {orders.filter((o) => o.orderChannel === 'GrabFood').length} order tercatat
                  </div>
                </div>
                <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-1">
                  <div className="text-xs font-mono text-orange-600 font-bold">SHOPEEFOOD</div>
                  <div className="text-xs text-neutral-600 truncate">{storeConfig.shopeeFoodUrl}</div>
                  <div className="text-[11px] font-mono text-neutral-500 pt-1">
                    {orders.filter((o) => o.orderChannel === 'ShopeeFood').length} order tercatat
                  </div>
                </div>
                <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-1">
                  <div className="text-xs font-mono text-red-600 font-bold">GOFOOD (GOJEK)</div>
                  <div className="text-xs text-neutral-600 truncate">{storeConfig.goFoodUrl}</div>
                  <div className="text-[11px] font-mono text-neutral-500 pt-1">
                    {orders.filter((o) => o.orderChannel === 'GoFood').length} order tercatat
                  </div>
                </div>
                <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-1">
                  <div className="text-xs font-mono text-[#14261C] font-bold flex items-center gap-1">
                    <CreditCard className="w-3.5 h-3.5" /> PAYMENT GATEWAY
                  </div>
                  <div className="text-xs text-neutral-800 font-semibold truncate">
                    {storeConfig.paymentGatewayName}
                  </div>
                  <div className="text-[11px] font-mono text-neutral-500 truncate">
                    {storeConfig.qrisMerchantId}
                  </div>
                </div>
              </div>

              {/* QR Print Action Bar */}
              <div className="bg-white border border-neutral-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-bold text-sm m-0">
                    Generator QR Meja &amp; Preview Cetak A4/A6 Asli
                  </h2>
                  <p className="text-xs text-neutral-500 m-0 mt-0.5">
                    QR meja mengarah ke <span className="font-mono">/?meja=KODE</span> — auto-deteksi member ke My Koji atau tampilkan menu untuk tamu baru.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPrintModal({ open: true, tableId: null })}
                  className="px-4 py-2 rounded-lg bg-[#14261C] text-[#F7F6F2] text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  Preview &amp; Cetak Semua QR Aktif
                </button>
              </div>

              {/* QR Meja Grid + Add/Edit Form */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {scopedQrTables.map((tbl) => {
                    const tableUrl = `${window.location.origin}/?meja=${encodeURIComponent(tbl.tableCode)}`;
                    return (
                      <div
                        key={tbl.id}
                        className="bg-white border border-neutral-200 rounded-xl p-4 flex items-start gap-4"
                      >
                        <QrCodeBox value={tableUrl} size={92} />
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="font-bold text-sm truncate">{tbl.label}</div>
                          <div className="text-xs text-neutral-500">
                            Kode: <span className="font-mono font-semibold">{tbl.tableCode}</span> · {tbl.area}
                          </div>
                          <div className="text-[10px] font-mono text-neutral-400 truncate">
                            /?meja={tbl.tableCode}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <button
                              type="button"
                              onClick={() => setPrintModal({ open: true, tableId: tbl.id })}
                              className="px-2.5 py-1 rounded bg-[#14261C] text-[#F7F6F2] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Printer className="w-3 h-3" /> Cetak QR
                            </button>
                            {isManagerOrOwner && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => toggleQrTable(tbl)}
                                  className={`px-2 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                                    tbl.active
                                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                      : 'bg-neutral-100 border-neutral-300 text-neutral-600'
                                  }`}
                                >
                                  {tbl.active ? 'Aktif' : 'Nonaktif'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingTable({ ...tbl })}
                                  className="px-2 py-1 rounded border border-neutral-200 text-[11px] font-semibold hover:bg-neutral-100 cursor-pointer"
                                >
                                  Edit
                                </button>
                                {confirmDeleteTableId === tbl.id ? (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteQrTable(tbl.id)}
                                    className="px-2 py-1 rounded bg-red-600 text-white text-[11px] font-bold cursor-pointer"
                                  >
                                    Yakin?
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteTableId(tbl.id)}
                                    className="p-1 rounded text-red-700 hover:bg-red-50 cursor-pointer"
                                    aria-label={`Hapus ${tbl.label}`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {isManagerOrOwner && (
                  <div className="space-y-4 h-fit">
                    {editingTable && (
                      <form
                        onSubmit={handleSaveEditedTable}
                        className="bg-[#F7F6F2] border-2 border-[#EA580C] rounded-xl p-5 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <h2 className="font-bold text-sm m-0 text-[#14261C]">
                            Edit Meja ({editingTable.tableCode})
                          </h2>
                          <button
                            type="button"
                            onClick={() => setEditingTable(null)}
                            className="p-1 rounded hover:bg-white cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1">Kode Meja</label>
                          <input
                            type="text"
                            required
                            maxLength={20}
                            value={editingTable.tableCode}
                            onChange={(e) =>
                              setEditingTable({ ...editingTable, tableCode: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-sm font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1">Label Meja</label>
                          <input
                            type="text"
                            required
                            maxLength={40}
                            value={editingTable.label}
                            onChange={(e) =>
                              setEditingTable({ ...editingTable, label: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1">Area Ruang</label>
                          <select
                            value={editingTable.area}
                            onChange={(e) =>
                              setEditingTable({
                                ...editingTable,
                                area: e.target.value as QrTable['area'],
                              })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-sm"
                          >
                            <option value="Indoor AC">Indoor AC</option>
                            <option value="Outdoor Taman">Outdoor Taman</option>
                            <option value="Co-Working Bar">Co-Working Bar</option>
                            <option value="VIP Corner">VIP Corner</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1">
                            Kapasitas Kursi (1–20)
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={20}
                            value={editingTable.capacity || 2}
                            onChange={(e) =>
                              setEditingTable({
                                ...editingTable,
                                capacity: Math.min(20, Math.max(1, Number(e.target.value) || 2)),
                              })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-sm"
                          />
                          <p className="text-[11px] text-neutral-500 mt-1 m-0">
                            Dipakai Floor Mapper untuk menentukan bentuk meja.
                          </p>
                        </div>
                        <button
                          type="submit"
                          className="w-full py-2 rounded-lg bg-[#EA580C] text-white text-xs font-bold cursor-pointer"
                        >
                          Simpan Perubahan Meja
                        </button>
                      </form>
                    )}

                    <form
                      onSubmit={handleAddQrTable}
                      className="bg-white border border-neutral-200 rounded-xl p-6 space-y-4"
                    >
                      <h2 className="font-bold text-base m-0">Tambah Meja Scan QR</h2>
                      <p className="text-xs text-neutral-500 m-0">
                        Generate QR meja dinamis dan cetak langsung dalam ukuran Kartu Meja A6 atau Stiker A4.
                      </p>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Kode Meja *</label>
                        <input
                          type="text"
                          required
                          maxLength={20}
                          value={newTableCode}
                          onChange={(e) => setNewTableCode(e.target.value)}
                          placeholder="Contoh: 07 atau OUT-03"
                          className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Label Meja</label>
                        <input
                          type="text"
                          maxLength={40}
                          value={newTableLabel}
                          onChange={(e) => setNewTableLabel(e.target.value)}
                          placeholder="Meja 07 (Samping Bar)"
                          className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Area Ruang</label>
                        <select
                          value={newTableArea}
                          onChange={(e) => setNewTableArea(e.target.value as QrTable['area'])}
                          className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                        >
                          <option value="Indoor AC">Indoor AC</option>
                          <option value="Outdoor Taman">Outdoor Taman</option>
                          <option value="Co-Working Bar">Co-Working Bar</option>
                          <option value="VIP Corner">VIP Corner</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">
                          Kapasitas Kursi (1–20)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={newTableCapacity}
                          onChange={(e) =>
                            setNewTableCapacity(Math.min(20, Math.max(1, Number(e.target.value) || 2)))
                          }
                          className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                        />
                      </div>
                      <button
                        type="submit"
                        className="w-full py-2.5 rounded-lg bg-[#14261C] text-[#F7F6F2] text-sm font-semibold cursor-pointer"
                      >
                        Generate QR Meja
                      </button>
                    </form>
                  </div>
                )}
              </div>

              {!isManagerOrOwner && (
                <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 text-xs text-amber-900">
                  <strong>Mode lihat saja.</strong> Akun Anda berperan{' '}
                  <span className="font-mono font-semibold">{effectiveRole}</span>. Menambah,
                  mengedit, menghapus, atau menonaktifkan meja QR hanya bisa dilakukan oleh{' '}
                  <strong>owner</strong> atau <strong>manager</strong>. Minta owner mengubah peran
                  Anda di tab Tim jika tombolnya tidak muncul.
                </div>
              )}

              {/* ================= QR VENUE / WI-FI / CAMPAIGN ENTRIES ================= */}
              <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-1">
                <h2 className="font-bold text-sm m-0">QR Venue, Wi-Fi &amp; Campaign</h2>
                <p className="text-xs text-neutral-500 m-0">
                  Kartu QR ini mengarah ke resolver{' '}
                  <span className="font-mono">/?qr=slug</span>,{' '}
                  <span className="font-mono">/?qr=wifi</span>, atau{' '}
                  <span className="font-mono">/?qr=campaign&amp;campaign=ID</span>. Semua data di
                  bawah dibaca langsung dari collection{' '}
                  <span className="font-mono">qrEntries</span>.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {qrEntries.length === 0 && (
                    <div className="bg-white border border-dashed border-neutral-300 rounded-xl p-6 text-sm text-neutral-500 sm:col-span-2">
                      Belum ada QR venue. {isManagerOrOwner
                        ? 'Tambahkan lewat formulir di samping, atau jalankan Seed Data Default.'
                        : 'Minta owner / manager menambahkan QR venue.'}
                    </div>
                  )}
                  {qrEntries.map((ent) => {
                    const params = new URLSearchParams();
                    if (ent.qrType === 'table' && ent.tableCode) {
                      params.set('meja', ent.tableCode);
                    } else if (ent.qrType === 'wifi') {
                      params.set('qr', 'wifi');
                    } else if (ent.qrType === 'campaign') {
                      params.set('qr', 'campaign');
                      if (ent.campaignId) params.set('campaign', ent.campaignId);
                    } else {
                      params.set('qr', ent.slug || 'public');
                    }
                    if (ent.branchId) params.set('branch', ent.branchId);
                    if (ent.source) params.set('source', ent.source);
                    const entryUrl = `${window.location.origin}/?${params.toString()}`;
                    return (
                      <div
                        key={ent.id}
                        className="bg-white border border-neutral-200 rounded-xl p-4 flex items-start gap-4"
                      >
                        <QrCodeBox value={entryUrl} size={92} />
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="font-bold text-sm truncate">{ent.title}</div>
                          <div className="text-xs text-neutral-500">
                            <span className="font-mono font-semibold">{ent.slug}</span> ·{' '}
                            {ent.qrType.toUpperCase()} · {ent.zone || ent.branchId}
                          </div>
                          <div className="text-[10px] font-mono text-neutral-400 truncate">
                            /?{params.toString()}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <button
                              type="button"
                              onClick={() =>
                                setPrintModal({ open: true, tableId: null, entryId: ent.id })
                              }
                              className="px-2.5 py-1 rounded bg-[#14261C] text-[#F7F6F2] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Printer className="w-3 h-3" /> Cetak QR
                            </button>
                            {isManagerOrOwner && (
                              <>
                                <span
                                  className={`px-2 py-1 rounded text-[11px] font-semibold border ${
                                    ent.active
                                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                      : 'bg-neutral-100 border-neutral-300 text-neutral-600'
                                  }`}
                                >
                                  {ent.active ? 'Aktif' : 'Nonaktif'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setEditingQrEntry({ ...ent })}
                                  className="px-2 py-1 rounded border border-neutral-200 text-[11px] font-semibold hover:bg-neutral-100 cursor-pointer"
                                >
                                  Edit
                                </button>
                                {confirmDeleteEntryId === ent.id ? (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteQrEntry(ent.id)}
                                    className="px-2 py-1 rounded bg-red-600 text-white text-[11px] font-bold cursor-pointer"
                                  >
                                    Yakin?
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteEntryId(ent.id)}
                                    className="p-1 rounded text-red-700 hover:bg-red-50 cursor-pointer"
                                    aria-label={`Hapus ${ent.title}`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {isManagerOrOwner && (
                  <div className="space-y-4 h-fit">
                    {editingQrEntry && (
                      <form
                        onSubmit={handleSaveEditedQrEntry}
                        className="bg-[#F7F6F2] border-2 border-[#EA580C] rounded-xl p-5 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <h2 className="font-bold text-sm m-0 text-[#14261C]">
                            Edit QR Venue ({editingQrEntry.slug})
                          </h2>
                          <button
                            type="button"
                            onClick={() => setEditingQrEntry(null)}
                            className="p-1 rounded hover:bg-white cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1">Slug</label>
                          <input
                            type="text"
                            required
                            maxLength={64}
                            value={editingQrEntry.slug}
                            onChange={(e) =>
                              setEditingQrEntry({ ...editingQrEntry, slug: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-sm font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1">Judul</label>
                          <input
                            type="text"
                            required
                            maxLength={80}
                            value={editingQrEntry.title}
                            onChange={(e) =>
                              setEditingQrEntry({ ...editingQrEntry, title: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1">Tipe QR</label>
                          <select
                            value={editingQrEntry.qrType}
                            onChange={(e) =>
                              setEditingQrEntry({
                                ...editingQrEntry,
                                qrType: e.target.value as QrEntry['qrType'],
                              })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-sm"
                          >
                            {QR_ENTRY_TYPES.map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-xs font-semibold mb-1">Campaign ID</label>
                            <input
                              type="text"
                              maxLength={64}
                              value={editingQrEntry.campaignId}
                              onChange={(e) =>
                                setEditingQrEntry({
                                  ...editingQrEntry,
                                  campaignId: e.target.value,
                                })
                              }
                              className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold mb-1">Kode Meja</label>
                            <input
                              type="text"
                              maxLength={20}
                              value={editingQrEntry.tableCode}
                              onChange={(e) =>
                                setEditingQrEntry({
                                  ...editingQrEntry,
                                  tableCode: e.target.value,
                                })
                              }
                              className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1">Subjudul</label>
                          <input
                            type="text"
                            maxLength={160}
                            value={editingQrEntry.subtitle}
                            onChange={(e) =>
                              setEditingQrEntry({ ...editingQrEntry, subtitle: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-sm"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-xs font-semibold mb-1">Zona</label>
                            <input
                              type="text"
                              maxLength={64}
                              value={editingQrEntry.zone}
                              onChange={(e) =>
                                setEditingQrEntry({ ...editingQrEntry, zone: e.target.value })
                              }
                              className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold mb-1">Source</label>
                            <input
                              type="text"
                              maxLength={64}
                              value={editingQrEntry.source}
                              onChange={(e) =>
                                setEditingQrEntry({ ...editingQrEntry, source: e.target.value })
                              }
                              className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1">Branch ID</label>
                          <input
                            type="text"
                            required
                            maxLength={64}
                            value={editingQrEntry.branchId}
                            onChange={(e) =>
                              setEditingQrEntry({ ...editingQrEntry, branchId: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1">
                            Tab Tujuan Setelah Scan
                          </label>
                          <select
                            value={editingQrEntry.destinationTab}
                            onChange={(e) =>
                              setEditingQrEntry({
                                ...editingQrEntry,
                                destinationTab: e.target.value as QrEntry['destinationTab'],
                              })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-sm"
                          >
                            {QR_ENTRY_DESTINATIONS.map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                        </div>
                        <label className="flex items-center gap-2 text-xs font-semibold">
                          <input
                            type="checkbox"
                            checked={editingQrEntry.active}
                            onChange={(e) =>
                              setEditingQrEntry({ ...editingQrEntry, active: e.target.checked })
                            }
                          />
                          Aktif (bisa dipakai &amp; dicetak)
                        </label>
                        <button
                          type="submit"
                          className="w-full py-2 rounded-lg bg-[#EA580C] text-white text-xs font-bold cursor-pointer"
                        >
                          Simpan Perubahan QR
                        </button>
                      </form>
                    )}

                    <form
                      onSubmit={handleAddQrEntry}
                      className="bg-white border border-neutral-200 rounded-xl p-6 space-y-4"
                    >
                      <h2 className="font-bold text-base m-0">Tambah QR Venue / Wi-Fi / Promo</h2>
                      <p className="text-xs text-neutral-500 m-0">
                        Slug menjadi alamat scan: <span className="font-mono">/?qr=slug</span>.
                        Setelah tersimpan, kartunya langsung bisa dicetak dari daftar di samping.
                      </p>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Slug *</label>
                        <input
                          type="text"
                          required
                          maxLength={64}
                          value={newQrEntry.slug}
                          onChange={(e) => setNewQrEntry({ ...newQrEntry, slug: e.target.value })}
                          placeholder="wifi-lantai-2"
                          className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Judul *</label>
                        <input
                          type="text"
                          required
                          maxLength={80}
                          value={newQrEntry.title}
                          onChange={(e) => setNewQrEntry({ ...newQrEntry, title: e.target.value })}
                          placeholder="QR Wi-Fi Lantai 2"
                          className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Tipe QR</label>
                        <select
                          value={newQrEntry.qrType}
                          onChange={(e) =>
                            setNewQrEntry({
                              ...newQrEntry,
                              qrType: e.target.value as QrEntry['qrType'],
                            })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                        >
                          {QR_ENTRY_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                      {newQrEntry.qrType === 'campaign' && (
                        <div>
                          <label className="block text-xs font-semibold mb-1">Campaign ID *</label>
                          <input
                            type="text"
                            maxLength={64}
                            value={newQrEntry.campaignId}
                            onChange={(e) =>
                              setNewQrEntry({ ...newQrEntry, campaignId: e.target.value })
                            }
                            placeholder="cmp-morning-booster"
                            className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm font-mono"
                          />
                        </div>
                      )}
                      {newQrEntry.qrType === 'table' && (
                        <div>
                          <label className="block text-xs font-semibold mb-1">Kode Meja *</label>
                          <input
                            type="text"
                            maxLength={20}
                            value={newQrEntry.tableCode}
                            onChange={(e) =>
                              setNewQrEntry({ ...newQrEntry, tableCode: e.target.value })
                            }
                            placeholder="07"
                            className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm font-mono"
                          />
                        </div>
                      )}
                      <div>
                        <label className="block text-xs font-semibold mb-1">Subjudul</label>
                        <input
                          type="text"
                          maxLength={160}
                          value={newQrEntry.subtitle}
                          onChange={(e) =>
                            setNewQrEntry({ ...newQrEntry, subtitle: e.target.value })
                          }
                          placeholder="Akses informasi Wi-Fi tamu & menu Koji"
                          className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-xs font-semibold mb-1">Zona</label>
                          <input
                            type="text"
                            maxLength={64}
                            value={newQrEntry.zone}
                            onChange={(e) => setNewQrEntry({ ...newQrEntry, zone: e.target.value })}
                            placeholder="Guest Wi-Fi Zone"
                            className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1">Source</label>
                          <input
                            type="text"
                            maxLength={64}
                            value={newQrEntry.source}
                            onChange={(e) =>
                              setNewQrEntry({ ...newQrEntry, source: e.target.value })
                            }
                            placeholder="wifi_tent"
                            className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Branch ID *</label>
                        <select
                          value={newQrEntry.branchId}
                          onChange={(e) =>
                            setNewQrEntry({ ...newQrEntry, branchId: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                        >
                          {(storeConfig.branches && storeConfig.branches.length > 0
                            ? storeConfig.branches
                            : DEFAULT_BRANCHES
                          ).map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name} ({b.id})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">
                          Tab Tujuan Setelah Scan
                        </label>
                        <select
                          value={newQrEntry.destinationTab}
                          onChange={(e) =>
                            setNewQrEntry({
                              ...newQrEntry,
                              destinationTab: e.target.value as QrEntry['destinationTab'],
                            })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                        >
                          {QR_ENTRY_DESTINATIONS.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="submit"
                        className="w-full py-2.5 rounded-lg bg-[#14261C] text-[#F7F6F2] text-sm font-semibold cursor-pointer"
                      >
                        Generate QR Venue
                      </button>
                    </form>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= ATTENDANCE PHOTO + RADIUS TAB ================= */}
          {tab === 'attendance' && (
            <AttendanceTab
              userUid={user.uid}
              staffEmail={user.email || 'staff@koji.id'}
              staffName={user.displayName || 'Tim Koji'}
              staffRole={effectiveRole}
              isManagerOrOwner={isManagerOrOwner}
              storeConfig={storeConfig}
              attendanceRecords={attendanceRecords}
              onToast={showToast}
            />
          )}

          {/* ================= SETTINGS TAB ================= */}
          {tab === 'settings' && isManagerOrOwner && (
            <form
              onSubmit={saveStoreConfig}
              className="max-w-3xl bg-white border border-neutral-200 rounded-xl p-6 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
                <div>
                  <h2 className="font-bold text-base m-0">Identitas Toko, Partner Delivery & Payment Gateway</h2>
                  <p className="text-xs text-neutral-500 m-0 mt-0.5">
                    Semua perubahan otomatis aktif di storefront Koji Space & checkout gateway.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cfgForm.isOpen}
                    onChange={(e) => setCfgForm({ ...cfgForm, isOpen: e.target.checked })}
                    className="w-4 h-4 accent-[#14261C]"
                  />
                  Toko Buka
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Nama Toko</label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={cfgForm.storeName}
                    onChange={(e) => setCfgForm({ ...cfgForm, storeName: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Tagline</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={cfgForm.tagline}
                    onChange={(e) => setCfgForm({ ...cfgForm, tagline: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Telepon / WhatsApp</label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={cfgForm.phone}
                    onChange={(e) => setCfgForm({ ...cfgForm, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Email</label>
                  <input
                    type="email"
                    required
                    maxLength={80}
                    value={cfgForm.email}
                    onChange={(e) => setCfgForm({ ...cfgForm, email: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Jam Operasional</label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={cfgForm.openHours}
                    onChange={(e) => setCfgForm({ ...cfgForm, openHours: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Diskon 3-Pack Bundle (IDR)</label>
                  <input
                    type="number"
                    min={0}
                    max={1000000}
                    value={cfgForm.bundleDiscount}
                    onChange={(e) =>
                      setCfgForm({ ...cfgForm, bundleDiscount: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Link Koji di GrabFood</label>
                  <input
                    type="text"
                    maxLength={240}
                    value={cfgForm.grabFoodUrl}
                    onChange={(e) => setCfgForm({ ...cfgForm, grabFoodUrl: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Link Koji di ShopeeFood</label>
                  <input
                    type="text"
                    maxLength={240}
                    value={cfgForm.shopeeFoodUrl}
                    onChange={(e) => setCfgForm({ ...cfgForm, shopeeFoodUrl: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Link Koji di GoFood</label>
                  <input
                    type="text"
                    maxLength={240}
                    value={cfgForm.goFoodUrl}
                    onChange={(e) => setCfgForm({ ...cfgForm, goFoodUrl: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Payment Gateway Label</label>
                  <input
                    type="text"
                    maxLength={60}
                    value={cfgForm.paymentGatewayName}
                    onChange={(e) => setCfgForm({ ...cfgForm, paymentGatewayName: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">NMID / QRIS Merchant ID</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={cfgForm.qrisMerchantId}
                    onChange={(e) => setCfgForm({ ...cfgForm, qrisMerchantId: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Alamat Outlet</label>
                  <input
                    type="text"
                    required
                    maxLength={200}
                    value={cfgForm.address}
                    onChange={(e) => setCfgForm({ ...cfgForm, address: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Banner Promo Bundle</label>
                <input
                  type="text"
                  maxLength={160}
                  value={cfgForm.promoBanner}
                  onChange={(e) => setCfgForm({ ...cfgForm, promoBanner: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Catatan KojiListen™ Live</label>
                <input
                  type="text"
                  maxLength={180}
                  value={cfgForm.kojiListenNote}
                  onChange={(e) => setCfgForm({ ...cfgForm, kojiListenNote: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                />
              </div>

              {/* Hero Video URLs (My Koji + Landing) */}
              <div className="p-4 rounded-xl bg-[#F7F6F2] border border-neutral-200 space-y-3">
                <div className="text-xs font-bold text-[#14261C] flex items-center gap-1.5">
                  <Video className="w-3.5 h-3.5 text-[#EA580C]" />
                  Video Hero (Landing &amp; My Koji)
                </div>
                <p className="text-[11px] text-neutral-500 m-0">
                  URL .mp4 untuk clip hero. Kosongkan untuk memakai video default bawaan.
                </p>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Video Hero My Koji</label>
                  <input
                    type="url"
                    maxLength={300}
                    placeholder="https://…/hero-mykoji.mp4"
                    value={cfgForm.heroVideoUrlMyKoji || ''}
                    onChange={(e) => setCfgForm({ ...cfgForm, heroVideoUrlMyKoji: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Video Hero Landing</label>
                  <input
                    type="url"
                    maxLength={300}
                    placeholder="https://…/hero-landing.mp4"
                    value={cfgForm.heroVideoUrlLanding || ''}
                    onChange={(e) => setCfgForm({ ...cfgForm, heroVideoUrlLanding: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
                  />
                </div>
              </div>

              {/* Wi-Fi Tamu & QR (popup QR Growth) */}
              <div className="p-4 rounded-xl bg-[#F7F6F2] border border-neutral-200 space-y-3">
                <div className="text-xs font-bold text-[#14261C] flex items-center gap-1.5">
                  <Wifi className="w-3.5 h-3.5 text-[#EA580C]" />
                  Wi-Fi Tamu &amp; QR (Popup QR)
                </div>
                <p className="text-[11px] text-neutral-500 m-0">
                  Data ini muncul di popup Wi-Fi tamu (landing, My Koji, dan QR). Unggah gambar QR
                  untuk ditampilkan di popup; kosongkan agar QR dibuat otomatis dari SSID &amp; sandi.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">SSID Wi-Fi</label>
                    <input
                      type="text"
                      maxLength={64}
                      placeholder="KojiSpace_Guest"
                      value={cfgForm.wifiSsid || ''}
                      onChange={(e) => setCfgForm({ ...cfgForm, wifiSsid: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">Password Wi-Fi</label>
                    <input
                      type="text"
                      maxLength={64}
                      placeholder="Kosongkan jika Wi-Fi terbuka"
                      value={cfgForm.wifiPassword || ''}
                      onChange={(e) => setCfgForm({ ...cfgForm, wifiPassword: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">Keamanan</label>
                    <select
                      value={cfgForm.wifiSecurity || 'WPA2'}
                      onChange={(e) =>
                        setCfgForm({
                          ...cfgForm,
                          wifiSecurity: e.target.value as WifiSecurityType,
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs"
                    >
                      {WIFI_SECURITY_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    Catatan Wi-Fi (untuk tamu)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={240}
                    value={cfgForm.wifiNote || ''}
                    onChange={(e) => setCfgForm({ ...cfgForm, wifiNote: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs"
                  />
                </div>
                <div className="flex flex-wrap items-start gap-4">
                  <div className="w-[120px] h-[120px] rounded-xl bg-white border border-neutral-300 flex items-center justify-center overflow-hidden shrink-0">
                    {cfgForm.wifiQrImageUrl ? (
                      <img
                        src={cfgForm.wifiQrImageUrl}
                        alt="QR Wi-Fi"
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-1 text-neutral-400">
                        <QrCode className="w-8 h-8" />
                        <span className="text-[10px] font-semibold">QR Otomatis</span>
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-[220px] space-y-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#14261C] text-[#F7F6F2] text-xs font-semibold cursor-pointer disabled:opacity-50">
                      {wifiQrUploading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      {wifiQrUploading ? 'Mengunggah...' : 'Unggah Gambar QR'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        disabled={wifiQrUploading}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (file) void uploadWifiQr(file);
                        }}
                      />
                    </label>
                    {cfgForm.wifiQrImageUrl && (
                      <button
                        type="button"
                        onClick={() => setCfgForm({ ...cfgForm, wifiQrImageUrl: '' })}
                        className="ml-2 text-xs font-semibold text-red-600 hover:text-red-700 cursor-pointer"
                      >
                        Hapus QR (kembali ke otomatis)
                      </button>
                    )}
                    <p className="text-[11px] text-neutral-500 m-0">
                      PNG/JPG/WEBP, maksimal 8 MB. Otomatis dinormalisasi jadi PNG persegi 720px.
                      Perubahan baru aktif setelah klik Simpan Pengaturan.
                    </p>
                  </div>
                </div>
              </div>

              {/* Outlet GPS & Geofence Attendance Settings */}
              <div className="p-4 rounded-xl bg-[#F7F6F2] border border-neutral-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-[#14261C] flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#EA580C]" />
                      Koordinat GPS Outlet &amp; Radius Absensi Foto Staff
                    </div>
                    <p className="text-[11px] text-neutral-500 m-0 mt-0.5">
                      Staff yang melakukan absensi foto di luar radius akan ditandai otomatis.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={gpsCapturing}
                    onClick={handleCaptureStoreGps}
                    className="px-3 py-1.5 rounded-lg bg-[#14261C] text-[#F7F6F2] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <LocateFixed className="w-3.5 h-3.5" />
                    {gpsCapturing ? 'Mengambil GPS...' : 'Ambil Lokasi GPS Toko Saat Ini'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">Latitude Outlet</label>
                    <input
                      type="number"
                      step="any"
                      value={cfgForm.storeLat ?? -7.9438}
                      onChange={(e) =>
                        setCfgForm({ ...cfgForm, storeLat: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">Longitude Outlet</label>
                    <input
                      type="number"
                      step="any"
                      value={cfgForm.storeLng ?? 112.6169}
                      onChange={(e) =>
                        setCfgForm({ ...cfgForm, storeLng: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">Radius Absensi (meter)</label>
                    <input
                      type="number"
                      min={20}
                      max={5000}
                      value={cfgForm.attendanceRadiusMeters ?? 150}
                      onChange={(e) =>
                        setCfgForm({
                          ...cfgForm,
                          attendanceRadiusMeters: Number(e.target.value) || 150,
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={savingCfg}
                className="px-5 py-2.5 rounded-lg bg-[#14261C] text-[#F7F6F2] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                {savingCfg ? 'Menyimpan...' : 'Simpan Pengaturan'}
              </button>
            </form>
          )}

          {/* ================= RBAC & TIM LAPANGAN TAB (OWNER ONLY) ================= */}
          {tab === 'staff' && isOwner && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-neutral-200 rounded-xl p-6 space-y-4">
                <h2 className="font-bold text-base m-0">RBAC: Owner Adhib & Tim Lapangan</h2>
                <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs space-y-1">
                  <div className="font-bold text-emerald-950 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" /> Owner Utama (Super Admin RBAC)
                  </div>
                  <div className="font-mono text-emerald-900">{BOOTSTRAP_ADMIN_EMAIL}</div>
                  <div className="text-emerald-800">
                    Akses penuh: RBAC Tim, Keuangan, Katalog, Order Management, QR Meja & Koji People.
                  </div>
                </div>

                <div className="divide-y divide-neutral-200">
                  {admins.length === 0 ? (
                    <div className="py-6 text-xs text-neutral-500">
                      Belum ada tim lapangan tambahan yang didaftarkan.
                    </div>
                  ) : (
                    admins.map((adm) => (
                      <div key={adm.id} className="py-3.5 flex items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm">{adm.name}</span>
                            <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#14261C]/10 text-[#14261C] font-bold">
                              {adm.role}
                            </span>
                            <span className="text-[11px] text-neutral-500">{adm.area || 'Lapangan'}</span>
                          </div>
                          <div className="text-xs font-mono text-neutral-500">{adm.email}</div>
                          <div className="text-[11px] font-mono text-neutral-400">UID: {adm.id}</div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleToggleStaffActive(adm)}
                            className={`px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                              adm.active
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : 'bg-neutral-100 border-neutral-300 text-neutral-600'
                            }`}
                          >
                            {adm.active ? 'Aktif' : 'Nonaktif'}
                          </button>
                          {adm.id !== user.uid && (
                            <button
                              type="button"
                              onClick={() => handleDeleteStaff(adm.id)}
                              className="p-2 rounded text-red-700 hover:bg-red-50 cursor-pointer"
                              aria-label="Hapus staff"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <form
                onSubmit={handleAddStaff}
                className="bg-white border border-neutral-200 rounded-xl p-6 space-y-4 h-fit"
              >
                <h2 className="font-bold text-base m-0">Tambah Tim Lapangan</h2>
                <p className="text-xs text-neutral-500 m-0 leading-relaxed">
                  <strong>Matriks RBAC:</strong><br />
                  • <strong>Manager</strong>: Order, Katalog, Koji People, QR Meja, Pengaturan<br />
                  • <strong>Kasir</strong>: Order Management, Pembayaran, Koji People, QR Meja<br />
                  • <strong>Barista / Runner</strong>: Order Management (Preparing/Ready) & Stok Menu
                </p>
                <div>
                  <label className="block text-xs font-semibold mb-1">Firebase UID Staff *</label>
                  <input
                    type="text"
                    required
                    value={newStaffUid}
                    onChange={(e) => setNewStaffUid(e.target.value)}
                    placeholder="Masukkan UID dari halaman login staff..."
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm font-mono"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Nama *</label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={newStaffName}
                      onChange={(e) => setNewStaffName(e.target.value)}
                      placeholder="Bima (Barista)"
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Area Tugas</label>
                    <input
                      type="text"
                      maxLength={60}
                      value={newStaffArea}
                      onChange={(e) => setNewStaffArea(e.target.value)}
                      placeholder="Bar Espresso / Kasir"
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Email Google *</label>
                    <input
                      type="email"
                      required
                      maxLength={120}
                      value={newStaffEmail}
                      onChange={(e) => setNewStaffEmail(e.target.value)}
                      placeholder="tim@gmail.com"
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Role RBAC</label>
                    <select
                      value={newStaffRole}
                      onChange={(e) => setNewStaffRole(e.target.value as StaffRole)}
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                    >
                      <option value="barista">Barista Lapangan</option>
                      <option value="kasir">Kasir / Frontliner</option>
                      <option value="runner">Runner / Kitchen</option>
                      <option value="manager">Store Manager</option>
                      <option value="owner">Co-Owner</option>
                    </select>
                  </div>
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg bg-[#14261C] text-[#F7F6F2] text-sm font-semibold cursor-pointer"
                >
                  Simpan Akses RBAC
                </button>
              </form>
            </div>
          )}
        </div>
      </main>

      {/* ================= PRODUCT MODAL ================= */}
      {editingProd && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50">
          <form
            onSubmit={saveProduct}
            className="bg-white rounded-2xl border border-neutral-200 w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
              <h3 className="font-bold text-base m-0">
                {isNewProd ? 'Tambah Produk Baru' : `Edit: ${editingProd.name}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingProd(null)}
                className="p-1.5 rounded-lg hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Nama Produk *</label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={editingProd.name}
                  onChange={(e) => setEditingProd({ ...editingProd, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Kategori *</label>
                <select
                  value={editingProd.category}
                  onChange={(e) =>
                    setEditingProd({ ...editingProd, category: e.target.value as ProductCategory })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                >
                  {PRODUCT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Harga (IDR) *</label>
                <input
                  type="number"
                  required
                  min={0}
                  max={10000000}
                  value={editingProd.price}
                  onChange={(e) =>
                    setEditingProd({ ...editingProd, price: Number(e.target.value) || 0 })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Stok *</label>
                <input
                  type="number"
                  required
                  min={0}
                  max={100000}
                  value={editingProd.stock}
                  onChange={(e) =>
                    setEditingProd({ ...editingProd, stock: Number(e.target.value) || 0 })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Warna Tema (Hex)</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={
                      /^#[0-9a-fA-F]{6}$/.test(editingProd.color) ? editingProd.color : '#14261C'
                    }
                    onChange={(e) => setEditingProd({ ...editingProd, color: e.target.value })}
                    className="w-10 h-9 rounded border border-neutral-200 cursor-pointer"
                  />
                  <input
                    type="text"
                    maxLength={7}
                    value={editingProd.color}
                    onChange={(e) => setEditingProd({ ...editingProd, color: e.target.value })}
                    className="flex-1 px-3 py-2 rounded-lg border border-neutral-200 text-sm font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Badge & Urutan</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={32}
                    placeholder="Signature / Hot"
                    value={editingProd.badge}
                    onChange={(e) => setEditingProd({ ...editingProd, badge: e.target.value })}
                    className="flex-1 px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                  />
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={editingProd.sortOrder}
                    onChange={(e) =>
                      setEditingProd({ ...editingProd, sortOrder: Number(e.target.value) || 0 })
                    }
                    className="w-16 px-2 py-2 rounded-lg border border-neutral-200 text-sm font-mono"
                    title="Sort order"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-neutral-200 bg-neutral-50/80 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <label className="block text-xs font-bold text-[#14261C]">
                    Foto Menu PNG Transparan (Full HD Auto-Cutout)
                  </label>
                  <p className="text-[11px] text-neutral-500 m-0">
                    Upload foto menu biasa — sistem otomatis menghapus background menjadi PNG Full HD tanpa kotak.
                  </p>
                </div>
                <label className="px-3 py-2 rounded-lg bg-[#14261C] hover:bg-[#233D2B] text-[#F7F6F2] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                  {pngProcessing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>{pngProcessing ? 'Memproses...' : 'Upload Foto'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={pngProcessing}
                    onChange={handleProductPhotoUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex items-start gap-3">
                <div
                  className="w-24 h-24 rounded-xl border border-neutral-200 shrink-0 flex items-center justify-center p-1.5 overflow-hidden relative"
                  style={{
                    backgroundColor: '#F7F6F2',
                    backgroundImage:
                      'linear-gradient(45deg, #E7E0D4 25%, transparent 25%), linear-gradient(-45deg, #E7E0D4 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #E7E0D4 75%), linear-gradient(-45deg, transparent 75%, #E7E0D4 75%)',
                    backgroundSize: '12px 12px',
                    backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0px',
                  }}
                >
                  <img
                    src={getProductImageUrl(editingProd)}
                    alt="Preview PNG Transparan"
                    className="max-w-full max-h-full object-contain"
                  />
                </div>

                <div className="flex-1 min-w-0 space-y-2">
                  {pngStage && (
                    <div className="text-[11px] font-medium text-[#14261C] flex items-center gap-1.5">
                      <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                      <span>{pngStage}</span>
                    </div>
                  )}

                  {pngError && (
                    <div className="text-[11px] text-red-600 font-medium">{pngError}</div>
                  )}

                  {pngMeta && !pngProcessing && (
                    <div className="text-[11px] font-mono text-emerald-700">
                      Full HD PNG · {pngMeta.width}×{pngMeta.height}px ·{' '}
                      {Math.round(pngMeta.sizeBytes / 1024)} KB
                    </div>
                  )}

                  {lastUploadedDataUrl && (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <label className="text-[11px] text-neutral-600 flex items-center gap-1.5">
                        <span>Toleransi Tepi ({pngTolerance}):</span>
                        <input
                          type="range"
                          min={10}
                          max={60}
                          value={pngTolerance}
                          onChange={(e) => setPngTolerance(Number(e.target.value))}
                          className="w-24 accent-[#14261C]"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={pngProcessing}
                        onClick={() => processMenuPhotoToPng(lastUploadedDataUrl, pngTolerance, false)}
                        className="px-2.5 py-1 rounded-md border border-neutral-300 bg-white hover:bg-neutral-100 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Wand2 className="w-3 h-3 text-[#EA580C]" /> Proses Ulang
                      </button>
                    </div>
                  )}

                  <div>
                    <input
                      type="text"
                      maxLength={500}
                      value={editingProd.imageUrl || ''}
                      onChange={(e) => setEditingProd({ ...editingProd, imageUrl: e.target.value })}
                      placeholder="/uploads/...png atau /assets/products/...png"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-neutral-200 text-[11px] font-mono"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Komposisi / Ingredients</label>
              <input
                type="text"
                maxLength={240}
                value={editingProd.ingredients}
                onChange={(e) => setEditingProd({ ...editingProd, ingredients: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Deskripsi Menu</label>
              <textarea
                rows={3}
                maxLength={300}
                value={editingProd.description}
                onChange={(e) => setEditingProd({ ...editingProd, description: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
              />
            </div>

            <div className="flex items-center gap-6 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingProd.available}
                  onChange={(e) => setEditingProd({ ...editingProd, available: e.target.checked })}
                  className="w-4 h-4 accent-[#14261C]"
                />
                Tersedia untuk Dipesan
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingProd.featured3D}
                  onChange={(e) => setEditingProd({ ...editingProd, featured3D: e.target.checked })}
                  className="w-4 h-4 accent-[#EA580C]"
                />
                Tampilkan di 3D Hero Carousel
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-neutral-200">
              <button
                type="button"
                onClick={() => setEditingProd(null)}
                className="px-4 py-2 rounded-lg border border-neutral-200 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[#14261C] text-[#F7F6F2] text-xs font-semibold cursor-pointer"
              >
                Simpan Produk
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= KDS ORDER DETAIL, LIVE CHAT & INTERNAL NOTES DRAWER ================= */}
      <KdsOrderDrawer
        order={liveSelectedOrder}
        initialTab={kdsDrawerTab}
        kdsDark={kdsDark}
        currentUserUid={user.uid}
        staffName={user.displayName || user.email || 'Tim Koji Space'}
        staffRole={effectiveRole}
        recipes={recipes}
        warehouseItems={warehouseItems}
        canDeleteOrder={isManagerOrOwner}
        onClose={() => setSelectedOrder(null)}
        onUpdateOrder={handleUpdateOrder}
        onDeleteOrder={handleDeleteOrder}
      />

      {/* ================= REAL PRINTABLE QR TABLE PREVIEW MODAL ================= */}
      <QrTablePrintModal
        key={`${printModal.open}-${printModal.tableId || printModal.entryId || 'all'}`}
        open={printModal.open}
        onClose={() => setPrintModal({ open: false, tableId: null, entryId: null })}
        tables={scopedQrTables}
        qrEntries={qrEntries}
        initialTableId={printModal.tableId}
        initialEntryId={printModal.entryId || null}
        storeConfig={storeConfig}
      />

      {/* ================= COMMAND CENTER: TABLE DETAIL DRAWER ================= */}
      <TableDetailDrawer
        live={selectedLiveTable}
        onClose={() => setFloorSelectedCode(null)}
        onViewOrder={(order) => {
          setSelectedOrder(order);
          setKdsDrawerTab('detail');
        }}
        onRequestCleaning={handleRequestCleaning}
        onMarkAvailable={handleMarkAvailable}
        onMoveTable={handleMoveTable}
        onAssignStaff={handleAssignStaff}
        onAddOrder={(table) => {
          setPosPrefillTable(table.tableCode);
          setFloorSelectedCode(null);
          setTab('pos');
        }}
        onOpenServiceDesk={(requestId) => {
          setFocusedServiceId(requestId);
          setFloorSelectedCode(null);
          setTab('service');
        }}
        canMove={isManagerOrOwner || effectiveRole === 'kasir'}
        staffOptions={staffOptions}
      />

      {/* ================= COMMAND CENTER: NERVE DRAWER ================= */}
      <NerveDrawer open={nerveOpen} onClose={() => setNerveOpen(false)}>
        <NervePanel
          events={nerve.events}
          unreadCount={nerve.unreadCount}
          isRead={nerve.isRead}
          onMarkRead={nerve.markRead}
          onMarkAllRead={nerve.markAllRead}
          onAction={handleNerveAction}
        />
      </NerveDrawer>

      {/* ================= COMMAND CENTER: KPI DRILL-DOWN ================= */}
      {drillData && drillKey ? (
        <DrillDownPanel
          title={drillData.title}
          subtitle={drillData.subtitle}
          rows={drillData.rows}
          onClose={() => setDrillKey(null)}
          onOpen={drillData.onOpen}
        />
      ) : null}
    </div>
  );
}
