import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  BarChart3,
  Bell,
  BookOpen,
  Boxes,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  ChevronsLeft,
  ClipboardCheck,
  Coffee,
  CircleUserRound,
  CreditCard,
  EyeOff,
  FileWarning,
  Landmark,
  LayoutDashboard,
  LayoutGrid,
  Layers,
  Loader2,
  LocateFixed,
  Lock,
  LogOut,
  MapPin,
  Maximize2,
  MessageCircle,
  Minimize2,
  MonitorCheck,
  PanelLeft,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Scale,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Store,
  Trash2,
  TrendingUp,
  Truck,
  Upload,
  UserCog,
  Users,
  Video,
  Wallet,
  Wand2,
  Warehouse,
  Wifi,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AdminUser,
  AttendanceRecord,
  CLEANING_AREAS,
  DEFAULT_BRANCHES,
  DEFAULT_QR_TABLES,
  DEFAULT_STORE_CONFIG,
  INITIAL_KOJI_PRODUCTS,
  INITIAL_WAREHOUSE_ITEMS,
  InventoryLog,
  JobdeskSubmission,
  JobdeskTaskTemplate,
  KojiMember,
  KojiOrder,
  KojiProduct,
  KojiRedemption,
  OutletIssue,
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
} from '../../data/kojiOpsData';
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
} from '../../data/kojiGrowthData';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isBootstrapOwnerEmail,
} from '../../firebase';
import { describeFirestoreFailure } from '../../utils/firestoreFailure';
import {
  buildQrTablePayload,
  isValidTableCode,
  normalizeTableCode,
  scopeQrTables,
} from '../../utils/qrTablePayload';
import { buildStoreConfigPayload } from '../../utils/storeConfigPayload';
import { describeAuthFailure, isPopupDismissal } from '../../utils/authFailure';
import {
  QR_ENTRY_DESTINATIONS,
  QR_ENTRY_TYPES,
  normalizeQrEntryDraft,
  validateQrEntryDraft,
  type QrEntryDraft,
} from '../../utils/qrEntryPayload';
import { getMemberBalances } from '../../utils/kojiFlywheelEngine';
import {
  cancelExpiredOrderAtomic,
  computeOrderCogs,
  confirmOrderAndDeductWarehouse,
} from '../../utils/warehouseInventory';
const AttendanceTab = React.lazy(() => import('./AttendanceTab').then((m) => ({ default: m.AttendanceTab })));
const ChecklistJobdeskTab = React.lazy(() => import('./ChecklistJobdeskTab').then((m) => ({ default: m.ChecklistJobdeskTab })));
const DisciplineScoreTab = React.lazy(() => import('./HrSuiteTabs').then((m) => ({ default: m.DisciplineScoreTab })));
const PayrollTab = React.lazy(() => import('./HrSuiteTabs').then((m) => ({ default: m.PayrollTab })));
const ShiftScheduleTab = React.lazy(() => import('./HrSuiteTabs').then((m) => ({ default: m.ShiftScheduleTab })));
const WarningLettersTab = React.lazy(() => import('./WarningLettersTab').then((m) => ({ default: m.WarningLettersTab })));
const EmployeeProfilesPanel = React.lazy(() => import('./EmployeeProfilesPanel').then((m) => ({ default: m.EmployeeProfilesPanel })));
const CentralWarehouseTab = React.lazy(() => import('./StockProcurementTabs').then((m) => ({ default: m.CentralWarehouseTab })));
const DailyStockCheckTab = React.lazy(() => import('./StockProcurementTabs').then((m) => ({ default: m.DailyStockCheckTab })));
const ManagementAuditTab = React.lazy(() => import('./StockProcurementTabs').then((m) => ({ default: m.ManagementAuditTab })));
const PurchaseOrderTab = React.lazy(() => import('./StockProcurementTabs').then((m) => ({ default: m.PurchaseOrderTab })));
const SuppliersTab = React.lazy(() => import('./StockProcurementTabs').then((m) => ({ default: m.SuppliersTab })));
const AutomationTab = React.lazy(() => import('./FinanceAutomationTabs').then((m) => ({ default: m.AutomationTab })));
const CashbookTab = React.lazy(() => import('./FinanceAutomationTabs').then((m) => ({ default: m.CashbookTab })));
const ReportsTab = React.lazy(() => import('./FinanceAutomationTabs').then((m) => ({ default: m.ReportsTab })));
import { erpApi, type ClientErpState } from '../../services/erpService';
const GrowthFlywheelTab = React.lazy(() => import('./GrowthFlywheelTab').then((m) => ({ default: m.GrowthFlywheelTab })));
import { KdsDrawerTab, KdsOrderDrawer } from './KdsOrderDrawer';
const KdsOrdersBoard = React.lazy(() => import('./KdsOrdersBoard').then((m) => ({ default: m.KdsOrdersBoard })));
const KnowledgeBaseTab = React.lazy(() => import('./KnowledgeBaseTab').then((m) => ({ default: m.KnowledgeBaseTab })));
const PlatformControlTab = React.lazy(() => import('./PlatformControlTab').then((m) => ({ default: m.PlatformControlTab })));
const KojiRndStudioTab = React.lazy(() => import('./KojiRndStudioTab').then((m) => ({ default: m.KojiRndStudioTab })));
const DynamicBuildersTab = React.lazy(() => import('./DynamicBuildersTab').then((m) => ({ default: m.DynamicBuildersTab })));
import { KojiLogoMark } from '../shared/KojiBrand';
const NotificationSettingsPanel = React.lazy(() => import('./NotificationSettingsPanel').then((m) => ({ default: m.NotificationSettingsPanel })));
const PosConsole = React.lazy(() => import('./PosConsole').then((m) => ({ default: m.PosConsole })));
import { QrCodeBox } from './QrCodeBox';
import { QrTablePrintModal } from './QrTablePrintModal';
const ShiftRegisterPanel = React.lazy(() => import('./ShiftRegisterPanel').then((m) => ({ default: m.ShiftRegisterPanel })));
const ShiftReportPanel = React.lazy(() => import('./ShiftReportPanel').then((m) => ({ default: m.ShiftReportPanel })));
const StaffManagementTab = React.lazy(() => import('./StaffManagementTab').then((m) => ({ default: m.StaffManagementTab })));
import { OnboardingDemoCard } from './OnboardingDemoCard';
import { StoreReadinessModal, type ReadinessCheckItem } from './StoreReadinessModal';
const WarehouseRecipeTab = React.lazy(() => import('./WarehouseRecipeTab').then((m) => ({ default: m.WarehouseRecipeTab })));
import {
  exportServerBackup,
  fetchBackofficeState,
  fetchShiftStatus,
  restoreServerBackup,
  saveBackofficeCollection,
  type ServerBackupPayload,
} from '../../services/backofficeStoreService';
import {
  type RenderedNotificationEvent,
  getUserNotifMuted,
  playNotificationSound,
  triggerBrowserPush,
} from '../../services/notificationService';
import {
  deleteServerOpsOrder,
  fetchServerOpsOrders,
  patchServerOpsOrder,
  subscribeLiveEvents,
} from '../../services/opsSyncService';
import {
  adjustServerMemberPoints,
  approveLegacyAccountLink,
  createServerMemberByStaff,
  fetchServerMembers,
  rejectLegacyAccountLink,
  type ServerMemberProfile,
} from '../../services/memberService';
import {
  adminResetStaffPassword,
  approveStaffRequest,
  changeStaffPortalPassword,
  deletePortalStaffAccount,
  listStaffAccounts,
  listStaffDirectory,
  rejectStaffRequest,
  togglePortalStaffActive,
  updatePortalStaffRole,
  type PortalStaffAccount,
} from '../../services/staffPortalAuthService';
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
import { ordersForTable, useNerveCenter, type NerveEvent } from '../../utils/kojiNerveEngine';
import { DEFAULT_OPTION_GROUPS, STORE_INFO } from '../../data/kojiData';
import type { MenuOptionGroup, MenuOptionItem, OptionSelectionType } from '../../types/koji';
import { CommandPalette } from './CommandPalette';

function mapServerMemberToKojiMember(sm: ServerMemberProfile): KojiMember {
  return {
    id: sm.id,
    userId: sm.id,
    memberCode: sm.memberCode,
    name: sm.name,
    phone: sm.phone || '',
    email: sm.email || '',
    points: sm.points,
    spendablePoints: sm.points,
    pendingPoints: 0,
    reservedPoints: 0,
    lifetimeTierPoints: sm.lifetimePoints,
    tier: sm.tier,
    totalOrders: sm.totalOrders || 0,
    totalSpent: sm.totalSpent || 0,
    qrNonce: 'koji-v1',
    marketingConsent: sm.marketingConsent,
    optedOut: false,
    referralQualified: false,
    fullCircleCompletedCount: 0,
    joinedAt: sm.createdAt,
    updatedAt: sm.updatedAt,
    authMethod: sm.authMethod,
    googleVerified: sm.googleVerified,
    hasPendingGoogleLink: sm.hasPendingGoogleLink,
    pendingGoogleLinkEmail: sm.pendingGoogleLinkEmail,
  };
}

interface BackOfficeProps {
  user: User | null;
  isAdmin: boolean;
  staffRole: StaffRole | null;
  portalStaff?: PortalStaffAccount | null;
  portalToken?: string | null;
  onPortalSignOut?: () => void;
  products: KojiProduct[];
  optionGroups?: MenuOptionGroup[];
  productOptionGroupMap?: Record<string, string[]>;
  onSaveOptionGroup?: (group: MenuOptionGroup, linkedProductIds?: string[]) => Promise<void>;
  onDeleteOptionGroup?: (groupId: string) => Promise<void>;
  onAssignProductOptionGroups?: (productId: string, optionGroupIds: string[]) => Promise<void>;
  onSyncStorefrontProduct?: (product: KojiProduct, optionGroupIds?: string[]) => Promise<void>;
  onDeleteStorefrontProduct?: (productId: string) => Promise<void>;
  qrTables: QrTable[];
  qrEntries: QrEntry[];
  storeConfig: StoreConfig;
  hasFirestoreProducts: boolean;
  hasFirestoreQrTables: boolean;
  initialPreviewOrders?: KojiOrder[];
  defaultPreviewMode?: boolean;
  workspace?: 'ops' | 'cms';
  onChangeWorkspace?: (next: 'ops' | 'cms') => void;
  canAccessCms?: boolean;
  cmsContent?: React.ReactNode;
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
  | 'shifts'
  | 'discipline'
  | 'warning_letters'
  | 'payroll'
  | 'checklists'
  | 'stock_check'
  | 'stock_audit'
  | 'central_warehouse'
  | 'suppliers'
  | 'procurement'
  | 'cashbook'
  | 'reports'
  | 'automation'
  | 'knowledge'
  | 'platform'
  | 'rnd'
  | 'builders'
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
  pending_verification: {
    label: 'Verifikasi Kasir',
    cls: 'bg-violet-50 text-violet-900 border-violet-200',
  },
  paid: { label: 'Paid', cls: 'bg-emerald-50 text-emerald-900 border-emerald-200' },
  refunded: { label: 'Refunded', cls: 'bg-neutral-100 text-neutral-700 border-neutral-300' },
};

const ROLE_LABELS: Record<StaffRole, string> = {
  owner: 'Owner',
  manager: 'Store Manager',
  admin: 'Admin / Finance',
  warehouse: 'Warehouse',
  kasir: 'Kasir',
  barista: 'Barista',
  runner: 'Runner / Dapur',
};

/** Clean compact Koji Space navigation (5 operational groups + pinned Pengaturan for Owner). */
const NAV_GROUPS: { label: string; ids: AdminTab[] }[] = [
  { label: 'Ringkasan', ids: ['overview', 'reports'] },
  { label: 'Operasional (POS)', ids: ['pos', 'orders', 'floor', 'products'] },
  { label: 'Tim & HR', ids: ['attendance', 'checklists', 'payroll'] },
  { label: 'Inventori & Kas', ids: ['warehouse', 'procurement', 'cashbook'] },
  { label: 'Pelanggan (CRM)', ids: ['members'] },
];

type SettingsSubTab = 'general' | 'users' | 'payment' | 'automation' | 'cms' | 'backup';

const LEGACY_TAB_MAP: Record<string, { tab: AdminTab; sub?: string }> = {
  service: { tab: 'floor', sub: 'service' },
  shifts: { tab: 'attendance', sub: 'shifts' },
  discipline: { tab: 'checklists', sub: 'discipline' },
  stock_check: { tab: 'warehouse', sub: 'stock_check' },
  stock_audit: { tab: 'warehouse', sub: 'stock_audit' },
  central_warehouse: { tab: 'warehouse', sub: 'central_warehouse' },
  suppliers: { tab: 'procurement', sub: 'suppliers' },
  growth: { tab: 'members', sub: 'growth' },
  channels: { tab: 'members', sub: 'channels' },
  staff: { tab: 'settings', sub: 'users' },
  automation: { tab: 'settings', sub: 'automation' },
  cms: { tab: 'settings', sub: 'cms' },
  backup: { tab: 'settings', sub: 'backup' },
  payment: { tab: 'settings', sub: 'payment' },
};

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
    const ms = getFirestoreTimestampMs(ts);
    if (!ms) return 'Baru saja';
    return new Date(ms).toLocaleString('id-ID', {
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
  portalStaff = null,
  portalToken = null,
  onPortalSignOut,
  products,
  optionGroups,
  productOptionGroupMap,
  onSaveOptionGroup,
  onDeleteOptionGroup,
  onSyncStorefrontProduct,
  onDeleteStorefrontProduct,
  qrTables: propQrTables,
  qrEntries: propQrEntries,
  storeConfig: propStoreConfig,
  hasFirestoreProducts,
  hasFirestoreQrTables,
  initialPreviewOrders = [],
  workspace = 'ops',
  onChangeWorkspace,
  canAccessCms = false,
  cmsContent,
  onBackToStorefront,
}: BackOfficeProps) {
  const hasFirebaseStaffSession = Boolean(user && isAdmin);
  const [serverStoreConfig, setServerStoreConfig] = useState<StoreConfig | null>(null);
  const [serverQrTables, setServerQrTables] = useState<QrTable[] | null>(null);
  const [serverQrEntries, setServerQrEntries] = useState<QrEntry[] | null>(null);
  const storeConfig = !hasFirebaseStaffSession && serverStoreConfig ? serverStoreConfig : propStoreConfig;
  const qrTables = !hasFirebaseStaffSession && serverQrTables ? serverQrTables : propQrTables;
  const qrEntries = !hasFirebaseStaffSession && serverQrEntries ? serverQrEntries : propQrEntries;
  const hasAnyStaffSession = hasFirebaseStaffSession || Boolean(portalStaff);
  const resolvedEmail = user?.email || portalStaff?.email || null;
  const effectiveRole: StaffRole = isBootstrapOwnerEmail(resolvedEmail)
    ? 'owner'
    : (hasFirebaseStaffSession ? staffRole : portalStaff?.role) || 'barista';
  const activeStaffUid = user?.uid || portalStaff?.id || 'staff-session';
  const activeStaffEmail = resolvedEmail || BOOTSTRAP_ADMIN_EMAIL;
  const activeStaffName = user?.displayName || portalStaff?.name || 'Tim Koji Space';
  const isOwner = effectiveRole === 'owner';
  const isManagerOrOwner = effectiveRole === 'owner' || effectiveRole === 'manager';

  const [tab, setTab] = useState<AdminTab>(() => {
    try {
      const q = new URLSearchParams(window.location.search).get('tab')?.toLowerCase() || '';
      if (q && LEGACY_TAB_MAP[q]) return LEGACY_TAB_MAP[q].tab;
      if (q && ['overview', 'nerve', 'reports', 'pos', 'orders', 'floor', 'products', 'attendance', 'checklists', 'payroll', 'warehouse', 'procurement', 'cashbook', 'members', 'knowledge', 'settings'].includes(q)) {
        return q as AdminTab;
      }
    } catch {
      // ignore URL parsing errors
    }
    return effectiveRole === 'owner' || effectiveRole === 'manager' || effectiveRole === 'admin'
      ? 'overview'
      : 'pos';
  });
  const [settingsSubTab, setSettingsSubTab] = useState<SettingsSubTab>(() => {
    try {
      const q = new URLSearchParams(window.location.search).get('tab')?.toLowerCase() || '';
      if (q && LEGACY_TAB_MAP[q]?.tab === 'settings' && LEGACY_TAB_MAP[q].sub) {
        return LEGACY_TAB_MAP[q].sub as SettingsSubTab;
      }
    } catch {
      // ignore
    }
    return 'general';
  });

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
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);

  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (e.key === 'Escape' && focusMode && !paletteOpen) {
        setFocusMode(false);
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [focusMode, paletteOpen]);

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
  const [jobdeskTemplates, setJobdeskTemplates] = useState<JobdeskTaskTemplate[]>([]);
  const [jobdeskSubmissions, setJobdeskSubmissions] = useState<JobdeskSubmission[]>([]);
  const [outletIssues, setOutletIssues] = useState<OutletIssue[]>([]);
  const [erpState, setErpState] = useState<ClientErpState | null>(null);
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
  const [readinessMode, setReadinessMode] = useState<'open' | 'close' | null>(null);
  const [readinessBusy, setReadinessBusy] = useState(false);
  const [readinessShiftOpen, setReadinessShiftOpen] = useState<boolean | null>(null);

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

  // Analytics & Products Filters / Real-Time Stock Controls
  const [analyticsDays, setAnalyticsDays] = useState<7 | 14 | 30>(7);
  const [topProdMetric, setTopProdMetric] = useState<'qty' | 'rev'>('qty');
  const [productsSubTab, setProductsSubTab] = useState<'menu' | 'options'>('menu');
  const [prodSearch, setProdSearch] = useState('');
  const [prodCatFilter, setProdCatFilter] = useState<'all' | ProductCategory>('all');
  const [prodStockFilter, setProdStockFilter] = useState<'all' | 'available' | 'low' | 'out'>('all');
  const [stockDrafts, setStockDrafts] = useState<Record<string, string>>({});
  const [editingProd, setEditingProd] = useState<KojiProduct | null>(null);
  const [editingProdGroupIds, setEditingProdGroupIds] = useState<string[]>([]);
  const [isNewProd, setIsNewProd] = useState(false);
  const [confirmDeleteProdId, setConfirmDeleteProdId] = useState<string | null>(null);
  const [confirmDeleteOrderId, setConfirmDeleteOrderId] = useState<string | null>(null);

  // Dynamic Option Groups CRUD State
  const [localOptionGroups, setLocalOptionGroups] = useState<MenuOptionGroup[]>(
    () => optionGroups ?? DEFAULT_OPTION_GROUPS
  );
  const [localProductGroupMap, setLocalProductGroupMap] = useState<Record<string, string[]>>(
    () => productOptionGroupMap ?? {}
  );
  useEffect(() => {
    if (optionGroups) setLocalOptionGroups(optionGroups);
  }, [optionGroups]);
  useEffect(() => {
    if (productOptionGroupMap) setLocalProductGroupMap(productOptionGroupMap);
  }, [productOptionGroupMap]);

  const activeOptionGroups = optionGroups ?? localOptionGroups;
  const activeProductGroupMap = productOptionGroupMap ?? localProductGroupMap;

  const [optionGroupSearch, setOptionGroupSearch] = useState('');
  const [editingOptionGroup, setEditingOptionGroup] = useState<MenuOptionGroup | null>(null);
  const [editingOptionGroupLinkedProductIds, setEditingOptionGroupLinkedProductIds] = useState<string[]>([]);
  const [optionGroupMenuFilter, setOptionGroupMenuFilter] = useState('');
  const [isNewOptionGroup, setIsNewOptionGroup] = useState(false);
  const [confirmDeleteOptionGroupId, setConfirmDeleteOptionGroupId] = useState<string | null>(null);
  const [savingOptionGroup, setSavingOptionGroup] = useState(false);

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
  const [qrisUploading, setQrisUploading] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);

  // RBAC Staff Form & Portal Approval Queue
  const [newStaffUid, setNewStaffUid] = useState('');
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffRole, setNewStaffRole] = useState<StaffRole>('barista');
  const [newStaffArea, setNewStaffArea] = useState('Bar Espresso');
  const [portalAccounts, setPortalAccounts] = useState<PortalStaffAccount[]>([]);
  const [staffDirectory, setStaffDirectory] = useState<{ id: string; name: string; role: StaffRole; area: string }[]>([]);
  const [loadingPortalAccounts, setLoadingPortalAccounts] = useState(false);
  const [portalActionBusyId, setPortalActionBusyId] = useState<string | null>(null);
  const [serverSummaryKey, setServerSummaryKey] = useState(0);
  const [approvalDrafts, setApprovalDrafts] = useState<Record<string, { role: StaffRole; area: string }>>({});
  const [rejectingStaffId, setRejectingStaffId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [authGateError, setAuthGateError] = useState<string | null>(null);
  const [inlinePrompt, setInlinePrompt] = useState<{
    title: string;
    subtitle: string;
    value: string;
    choices?: string[];
    onConfirm: (val: string) => void;
  } | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3400);
  };

  const resolvePortalBearer = useCallback(async (): Promise<string | null> => {
    if (portalToken) return portalToken;
    if (user) {
      try {
        return await user.getIdToken();
      } catch {
        return null;
      }
    }
    return null;
  }, [portalToken, user]);

  const refreshErpState = useCallback(async () => {
    try {
      const bearer = await resolvePortalBearer();
      const { state } = await erpApi.getState(bearer);
      setErpState(state);
    } catch {
      // keep previous ERP state if refresh fails transiently
    }
  }, [resolvePortalBearer]);

  const refreshPortalAccounts = useCallback(
    async (silent = true) => {
      if (!hasAnyStaffSession) return;
      const bearer = await resolvePortalBearer();
      if (isOwner) {
        if (!silent) setLoadingPortalAccounts(true);
        try {
          const list = await listStaffAccounts(bearer);
          setPortalAccounts(list);
          setStaffDirectory(
            list
              .filter((a) => a.status === 'approved' && a.active)
              .map((a) => ({ id: a.id, name: a.name, role: a.role, area: a.area }))
          );
          setApprovalDrafts((prev) => {
            const next = { ...prev };
            for (const acc of list) {
              if (!next[acc.id]) {
                next[acc.id] = { role: acc.requestedRole || acc.role, area: acc.area || 'Bar Espresso' };
              }
            }
            return next;
          });
        } catch (err) {
          if (!silent) {
            showToast(err instanceof Error ? err.message : 'Gagal memuat antrean persetujuan tim.');
          }
        } finally {
          if (!silent) setLoadingPortalAccounts(false);
        }
      } else if (effectiveRole === 'manager' || effectiveRole === 'admin') {
        try {
          const dir = await listStaffDirectory(bearer);
          setStaffDirectory(dir);
        } catch {
          // keep current directory
        }
      }
    },
    [effectiveRole, hasAnyStaffSession, isOwner, resolvePortalBearer]
  );

  const navigateTab = useCallback(
    (rawTarget: string) => {
      const target = rawTarget.trim().toLowerCase();
      if (target === 'cms') {
        if (!isOwner || !canAccessCms) {
          showToast('Akses CMS & Aset khusus Owner.');
          return;
        }
        onChangeWorkspace?.('ops');
        setTab('settings');
        setSettingsSubTab('cms');
        return;
      }
      if (target === 'settings' || target === 'staff' || target === 'automation') {
        if (!isOwner) {
          showToast('Menu Pengaturan & User Management khusus Owner.');
          return;
        }
        onChangeWorkspace?.('ops');
        setTab('settings');
        if (target === 'staff') setSettingsSubTab('users');
        else if (target === 'automation') setSettingsSubTab('automation');
        return;
      }
      if (LEGACY_TAB_MAP[target]) {
        const mapped = LEGACY_TAB_MAP[target];
        if (mapped.tab === 'settings' && !isOwner) {
          showToast('Menu Pengaturan khusus Owner.');
          return;
        }
        onChangeWorkspace?.('ops');
        setTab(mapped.tab);
        if (mapped.tab === 'settings' && mapped.sub) {
          setSettingsSubTab(mapped.sub as SettingsSubTab);
        } else if (mapped.sub) {
          setTab(target as AdminTab);
        }
        return;
      }
      onChangeWorkspace?.('ops');
      setTab(target as AdminTab);
    },
    [canAccessCms, isOwner, onChangeWorkspace]
  );

  const handlePortalLogout = async () => {
    onPortalSignOut?.();
    if (auth.currentUser) {
      await signOut(auth).catch(() => undefined);
    }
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
      const payloadDataUrl = sourceDataUrl;
      const refineExistingAlpha = skipNeural && sourceDataUrl.startsWith('data:image/png');
      const bearer = await resolvePortalBearer();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (bearer) {
        headers.Authorization = `Bearer ${bearer}`;
      }
      setPngStage('Memproses PNG Full HD transparan & merapikan tepi di server...');
      const resp = await fetch('/api/products/process-png', {
        method: 'POST',
        headers,
        credentials: 'include',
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
    // Hard RBAC guard: non-Owner cannot stay on Owner-only configuration tabs
    if (!isOwner && (tab === 'settings' || tab === 'staff' || tab === 'automation')) {
      setTab(effectiveRole === 'manager' || effectiveRole === 'admin' ? 'overview' : 'pos');
      return;
    }
    if (effectiveRole === 'owner') {
      if (tab === 'staff') {
        setTab('settings');
        setSettingsSubTab('users');
      } else if (tab === 'automation') {
        setTab('settings');
        setSettingsSubTab('automation');
      }
      return;
    }
    const roleAllowed: Record<StaffRole, AdminTab[]> = {
      owner: ['overview', 'nerve', 'reports', 'pos', 'orders', 'floor', 'service', 'products', 'staff', 'attendance', 'shifts', 'checklists', 'discipline', 'warning_letters', 'payroll', 'warehouse', 'stock_check', 'stock_audit', 'central_warehouse', 'suppliers', 'procurement', 'cashbook', 'members', 'growth', 'channels', 'automation', 'knowledge', 'platform', 'rnd', 'builders', 'settings'],
      manager: ['overview', 'nerve', 'reports', 'pos', 'orders', 'floor', 'service', 'products', 'attendance', 'shifts', 'checklists', 'discipline', 'warning_letters', 'payroll', 'warehouse', 'stock_check', 'stock_audit', 'central_warehouse', 'suppliers', 'procurement', 'cashbook', 'members', 'growth', 'channels', 'knowledge', 'rnd', 'builders'],
      admin: ['overview', 'reports', 'attendance', 'shifts', 'discipline', 'warning_letters', 'payroll', 'suppliers', 'procurement', 'cashbook', 'central_warehouse', 'knowledge'],
      warehouse: ['attendance', 'shifts', 'checklists', 'warehouse', 'stock_check', 'central_warehouse', 'suppliers', 'procurement', 'knowledge'],
      kasir: ['pos', 'orders', 'floor', 'service', 'attendance', 'shifts', 'checklists', 'stock_check', 'knowledge'],
      barista: ['pos', 'orders', 'attendance', 'shifts', 'checklists', 'stock_check', 'knowledge'],
      runner: ['pos', 'orders', 'floor', 'service', 'attendance', 'shifts', 'checklists', 'stock_check', 'knowledge'],
    };
    const allowed = roleAllowed[effectiveRole] || ['pos', 'orders', 'attendance', 'checklists'];
    if (!allowed.includes(tab)) {
      setTab(allowed[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveRole, isOwner, tab]);

  useEffect(() => {
    if (workspace === 'cms') {
      if (isOwner && canAccessCms) {
        setTab('settings');
        setSettingsSubTab('cms');
      }
      onChangeWorkspace?.('ops');
    }
  }, [workspace, isOwner, canAccessCms, onChangeWorkspace]);

  useEffect(() => {
    if (hasAnyStaffSession && isManagerOrOwner) {
      void refreshPortalAccounts(true);
    } else {
      setPortalAccounts([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasAnyStaffSession, isManagerOrOwner, portalToken, user?.uid, tab]);

  // Listen to Orders, Koji People, Warehouse, Recipes, Attendance & Admins
  useEffect(() => {
    if (!hasFirebaseStaffSession) {
      let active = true;
      setTableServiceRequests([]);
      setMembers([]);
      setAdmins([]);
      setWarehouseItems(INITIAL_WAREHOUSE_ITEMS);
      setRecipes(buildInitialRecipes(products));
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

      const loadServerOrders = async (showLoader = false) => {
        if (showLoader && active) setLoadingOrders(true);
        try {
          const bearer = await resolvePortalBearer();
          const serverOrders = await fetchServerOpsOrders(bearer);
          if (!active) return;
          if (serverOrders.length > 0) {
            setOrders(serverOrders);
          } else {
            setOrders(initialPreviewOrders);
          }
        } catch {
          if (active) setOrders(initialPreviewOrders);
        } finally {
          if (active) setLoadingOrders(false);
        }
      };

      const loadServerMembers = async () => {
        try {
          const bearer = await resolvePortalBearer();
          const list = await fetchServerMembers(bearer);
          if (!active) return;
          setMembers(list.map(mapServerMemberToKojiMember));
        } catch {
          // keep current list if unreachable
        }
      };

      const loadServerBackoffice = async () => {
        try {
          const bearer = await resolvePortalBearer();
          const { state } = await fetchBackofficeState(bearer);
          if (!active) return;
          if (state.warehouseItems.length > 0) {
            setWarehouseItems(state.warehouseItems as unknown as WarehouseItem[]);
          }
          if (state.recipes.length > 0) {
            setRecipes(state.recipes as unknown as ProductRecipe[]);
          }
          if (state.inventoryLogs.length > 0) {
            setInventoryLogs(state.inventoryLogs as unknown as InventoryLog[]);
          }
          if (state.attendanceRecords.length > 0) {
            setAttendanceRecords(state.attendanceRecords as unknown as AttendanceRecord[]);
          }
          if (Array.isArray(state.jobdeskTemplates)) {
            setJobdeskTemplates(state.jobdeskTemplates as unknown as JobdeskTaskTemplate[]);
          }
          if (Array.isArray(state.jobdeskSubmissions)) {
            setJobdeskSubmissions(state.jobdeskSubmissions as unknown as JobdeskSubmission[]);
          }
          if (Array.isArray(state.outletIssues)) {
            setOutletIssues(state.outletIssues as unknown as OutletIssue[]);
          }
          if (state.serviceRequests.length > 0) {
            setTableServiceRequests(state.serviceRequests as unknown as TableServiceRequest[]);
          }
          if (state.qrTables.length > 0) {
            setServerQrTables(state.qrTables as unknown as QrTable[]);
          }
          if (state.qrEntries.length > 0) {
            setServerQrEntries(state.qrEntries as unknown as QrEntry[]);
          }
          if (state.storeConfig && typeof state.storeConfig === 'object') {
            const merged = { ...propStoreConfig, ...(state.storeConfig as Partial<StoreConfig>) };
            setServerStoreConfig(merged);
            setCfgForm(merged);
          }
        } catch {
          // keep defaults if server state endpoint is unavailable
        }
      };

      const loadErp = async () => {
        try {
          const bearer = await resolvePortalBearer();
          const { state } = await erpApi.getState(bearer);
          if (active) setErpState(state);
        } catch {
          // keep previous state if unavailable
        }
      };

      void loadServerOrders(true);
      void loadServerMembers();
      void loadServerBackoffice();
      void loadErp();

      const unsubLive = subscribeLiveEvents(
        {
          'orders:updated': () => {
            void loadServerOrders(false);
            if (active) setServerSummaryKey((k) => k + 1);
          },
          'members:updated': () => {
            void loadServerMembers();
          },
          'backoffice:updated': () => {
            void loadServerBackoffice();
            void loadErp();
          },
          'shifts:updated': () => {
            if (active) setServerSummaryKey((k) => k + 1);
          },
          'notifications:event': (payload) => {
            const ev = payload.event as RenderedNotificationEvent | undefined;
            if (!ev || !ev.targetRoles?.includes(effectiveRole)) return;
            if (ev.channels?.toast) {
              showToast(`${ev.title} — ${ev.body}`);
            }
            if (!getUserNotifMuted('staff')) {
              playNotificationSound(ev.soundPreset, ev.volume);
            }
            if (ev.channels?.browserPush) {
              void triggerBrowserPush(ev.title, ev.body);
            }
          },
          'staff:updated': () => {
            if (isManagerOrOwner) {
              void refreshPortalAccounts(true);
            }
          },
        },
        {
          onReconnect: () => {
            void loadServerOrders(false);
            void loadServerMembers();
            void loadServerBackoffice();
          },
        }
      );

      return () => {
        active = false;
        unsubLive();
      };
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
  }, [hasFirebaseStaffSession, initialPreviewOrders, isManagerOrOwner, refreshPortalAccounts, resolvePortalBearer]);

  const ordersRef = useRef<KojiOrder[]>([]);
  ordersRef.current = orders;
  const redemptionsRef = useRef<KojiRedemption[]>([]);
  redemptionsRef.current = redemptions;

  useEffect(() => {
    if (!hasFirebaseStaffSession) return;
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
    if (!hasFirebaseStaffSession) {
      if (!silent) {
        showToast('Data katalog & operasional sudah aktif melalui penyimpanan server.');
      }
      return;
    }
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
    if (!hasFirebaseStaffSession) {
      if (!silent) {
        showToast('Konfigurasi Growth Flywheel aktif dalam mode pratinjau lokal.');
      }
      return;
    }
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
    if (hasFirebaseStaffSession && isManagerOrOwner && (!hasFirestoreProducts || !hasFirestoreQrTables)) {
      handleSeedDefaults(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasFirebaseStaffSession, isManagerOrOwner, hasFirestoreProducts, hasFirestoreQrTables]);

  useEffect(() => {
    if (hasFirebaseStaffSession && isManagerOrOwner && hasFirestoreGrowth === false) {
      handleSeedGrowthDefaults(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasFirebaseStaffSession, isManagerOrOwner, hasFirestoreGrowth]);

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

  // Recharts Series: Daily Revenue Trend & Top-Selling Products
  const dailyRevenueChart = useMemo(() => {
    const validOrders = orders.filter((o) => o.status !== 'cancelled');
    const buckets = new Map<
      string,
      { dateKey: string; label: string; fullDate: string; revenue: number; orders: number }
    >();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (let i = analyticsDays - 1; i >= 0; i--) {
      const d = new Date(today.getTime() - i * 86400000);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      buckets.set(key, {
        dateKey: key,
        label: d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }),
        fullDate: d.toLocaleDateString('id-ID', {
          weekday: 'short',
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }),
        revenue: 0,
        orders: 0,
      });
    }

    for (const o of validOrders) {
      const ms = getFirestoreTimestampMs(o.createdAt);
      if (!ms) continue;
      const d = new Date(ms);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      const bucket = buckets.get(key);
      if (bucket) {
        bucket.revenue += o.total || 0;
        bucket.orders += 1;
      }
    }

    return Array.from(buckets.values());
  }, [orders, analyticsDays]);

  const topProductsChart = useMemo(() => {
    const validOrders = orders.filter((o) => o.status !== 'cancelled');
    const itemMap = new Map<string, { name: string; qty: number; rev: number }>();
    for (const o of validOrders) {
      for (const it of o.items) {
        const cur = itemMap.get(it.name) || { name: it.name, qty: 0, rev: 0 };
        cur.qty += it.qty;
        cur.rev += it.price * it.qty;
        itemMap.set(it.name, cur);
      }
    }
    return Array.from(itemMap.values())
      .sort((a, b) => (topProdMetric === 'qty' ? b.qty - a.qty : b.rev - a.rev))
      .slice(0, 6)
      .map((item) => ({
        ...item,
        shortName: item.name.length > 16 ? `${item.name.slice(0, 15)}…` : item.name,
      }));
  }, [orders, topProdMetric]);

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
      if (prodStockFilter === 'available' && (!p.available || p.stock <= 0)) return false;
      if (prodStockFilter === 'low' && (p.stock <= 0 || p.stock >= 15)) return false;
      if (prodStockFilter === 'out' && p.available && p.stock > 0) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.badge.toLowerCase().includes(q)
      );
    });
  }, [products, prodSearch, prodCatFilter, prodStockFilter]);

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

  // Firestore or Server-Backed Order Updates + Mandatory POS Pull & Atomic Warehouse Deduction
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

    if (!hasFirebaseStaffSession) {
      try {
        const bearer = await resolvePortalBearer();
        const updated = await patchServerOpsOrder(
          ord.id,
          {
            status: nextStatus,
            paymentStatus: markPaid ? 'paid' : patch.paymentStatus ?? ord.paymentStatus,
            posConfirmed: confirmPosGate ? true : ord.posConfirmed,
            cancelReason: patch.cancelReason,
          },
          bearer
        );
        setOrders((prev) => {
          const exists = prev.some((item) => item.id === updated.id);
          return exists
            ? prev.map((item) => (item.id === updated.id ? updated : item))
            : [updated, ...prev];
        });
        if (selectedOrder?.id === ord.id) {
          setSelectedOrder(updated);
        }
        setServerSummaryKey((k) => k + 1);
        showToast(
          `Order ${ord.orderNumber} diperbarui (${ORDER_STATUS_META[updated.status].label}).`
        );
      } catch (err) {
        showToast(
          `Gagal memperbarui ${ord.orderNumber}: ${
            err instanceof Error ? err.message : 'Gagal menghubungi server.'
          }`
        );
      }
      return;
    }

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
    if (!hasFirebaseStaffSession) {
      try {
        const bearer = await resolvePortalBearer();
        await deleteServerOpsOrder(orderId, bearer);
        setOrders((prev) => prev.filter((item) => item.id !== orderId));
        setConfirmDeleteOrderId(null);
        if (selectedOrder?.id === orderId) setSelectedOrder(null);
        setServerSummaryKey((k) => k + 1);
        showToast('Pesanan dihapus dari server.');
      } catch (err) {
        showToast(
          `Gagal menghapus pesanan: ${
            err instanceof Error ? err.message : 'Gagal menghubungi server.'
          }`
        );
      }
      return;
    }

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
      : '#181B1D';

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
      if (hasFirebaseStaffSession) {
        await setDoc(doc(db, 'products', payload.id), payload);
      }
      if (onSyncStorefrontProduct) {
        await onSyncStorefrontProduct({ ...editingProd, ...payload }, editingProdGroupIds);
      } else {
        setLocalProductGroupMap((prev) => ({ ...prev, [payload.id]: editingProdGroupIds }));
      }
      setEditingProd(null);
      showToast(`${payload.name} tersimpan ke katalog & grup opsi diperbarui.`);
    } catch (err) {
      console.error('product save failed', err);
      showToast(`Gagal menyimpan ${payload.name || 'produk'}: ${describeFirestoreFailure(err).message}`);
    }
  };

  const quickUpdateProduct = async (
    p: KojiProduct,
    patch: Partial<KojiProduct>,
    toastMessage?: string
  ) => {
    const merged = { ...p, ...patch };
    const nextStock = Math.max(0, Math.min(100000, Math.round(Number(merged.stock) || 0)));
    const cleanImageUrl = (merged.imageUrl || '').trim().slice(0, 500);
    try {
      if (hasFirebaseStaffSession) {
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
          stock: nextStock,
          sortOrder: merged.sortOrder,
          ...(cleanImageUrl ? { imageUrl: cleanImageUrl } : {}),
          updatedAt: serverTimestamp(),
        });
      }
      if (onSyncStorefrontProduct) {
        await onSyncStorefrontProduct({ ...merged, stock: nextStock });
      }
      if (toastMessage) showToast(toastMessage);
    } catch (err) {
      console.error('product update failed', err);
      showToast(`Gagal memperbarui ${p.name}: ${describeFirestoreFailure(err).message}`);
    }
  };

  const deleteProduct = async (id: string) => {
    try {
      if (hasFirebaseStaffSession) {
        await deleteDoc(doc(db, 'products', id));
      }
      if (onDeleteStorefrontProduct) {
        await onDeleteStorefrontProduct(id);
      }
      setConfirmDeleteProdId(null);
      showToast('Produk dihapus dari katalog.');
    } catch (err) {
      console.error('product delete failed', err);
      showToast(`Gagal menghapus produk: ${describeFirestoreFailure(err).message}`);
    }
  };

  // Option Group CRUD Handlers
  const openCreateOptionGroupModal = () => {
    setIsNewOptionGroup(true);
    setEditingOptionGroup({
      id: `og-${Date.now().toString(36)}`,
      name: '',
      selectionType: 'single',
      required: false,
      options: [{ id: `opt-${Date.now().toString(36)}-1`, label: '', priceDelta: 0 }],
    });
    setEditingOptionGroupLinkedProductIds([]);
    setOptionGroupMenuFilter('');
  };

  const openEditOptionGroupModal = (group: MenuOptionGroup) => {
    setIsNewOptionGroup(false);
    setEditingOptionGroup({
      ...group,
      options: group.options.map((o) => ({ ...o })),
    });
    const linked = products
      .filter((p) => (activeProductGroupMap[p.id] || []).includes(group.id))
      .map((p) => p.id);
    setEditingOptionGroupLinkedProductIds(linked);
    setOptionGroupMenuFilter('');
  };

  const handleSaveOptionGroupModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOptionGroup) return;
    const cleanName = editingOptionGroup.name.trim();
    if (!cleanName) {
      showToast('Nama grup opsi wajib diisi.');
      return;
    }
    const cleanOptions: MenuOptionItem[] = editingOptionGroup.options
      .filter((o) => o.label.trim().length > 0)
      .map((o, idx) => ({
        id: o.id || `${editingOptionGroup.id}-opt-${Date.now()}-${idx}`,
        label: o.label.trim(),
        priceDelta: Number.isFinite(Number(o.priceDelta)) ? Math.round(Number(o.priceDelta)) : 0,
      }));
    if (cleanOptions.length === 0) {
      showToast('Tambahkan minimal 1 pilihan di dalam grup opsi.');
      return;
    }

    const cleanGroup: MenuOptionGroup = {
      ...editingOptionGroup,
      name: cleanName,
      options: cleanOptions,
    };

    setSavingOptionGroup(true);
    try {
      if (onSaveOptionGroup) {
        await onSaveOptionGroup(cleanGroup, editingOptionGroupLinkedProductIds);
      } else {
        setLocalOptionGroups((prev) => {
          const exists = prev.some((g) => g.id === cleanGroup.id);
          return exists ? prev.map((g) => (g.id === cleanGroup.id ? cleanGroup : g)) : [...prev, cleanGroup];
        });
        setLocalProductGroupMap((prev) => {
          const next = { ...prev };
          for (const p of products) {
            const cur = next[p.id] || [];
            if (editingOptionGroupLinkedProductIds.includes(p.id)) {
              if (!cur.includes(cleanGroup.id)) next[p.id] = [...cur, cleanGroup.id];
            } else {
              next[p.id] = cur.filter((id) => id !== cleanGroup.id);
            }
          }
          return next;
        });
      }
      setEditingOptionGroup(null);
      showToast(`Grup opsi "${cleanGroup.name}" disimpan & disinkronkan ke menu.`);
    } catch (err) {
      console.error('save option group failed', err);
      showToast('Gagal menyimpan grup opsi.');
    } finally {
      setSavingOptionGroup(false);
    }
  };

  const handleDeleteOptionGroupConfirm = async (groupId: string) => {
    try {
      if (onDeleteOptionGroup) {
        await onDeleteOptionGroup(groupId);
      } else {
        setLocalOptionGroups((prev) => prev.filter((g) => g.id !== groupId));
        setLocalProductGroupMap((prev) => {
          const next: Record<string, string[]> = {};
          for (const [pid, gids] of Object.entries(prev)) {
            next[pid] = gids.filter((id) => id !== groupId);
          }
          return next;
        });
      }
      setConfirmDeleteOptionGroupId(null);
      showToast('Grup opsi dihapus & dilepas dari semua menu.');
    } catch (err) {
      console.error('delete option group failed', err);
      showToast('Gagal menghapus grup opsi.');
    }
  };

  // Koji People Member Actions
  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newMemberName.trim().slice(0, 80);
    const cleanPhone = newMemberPhone.trim().slice(0, 30);
    const cleanEmail = newMemberEmail.trim().slice(0, 120);

    if (!hasFirebaseStaffSession) {
      try {
        const bearer = await resolvePortalBearer();
        const created = await createServerMemberByStaff(
          {
            name: cleanName,
            phone: cleanPhone || undefined,
            email: cleanEmail || undefined,
          },
          bearer
        );
        const mapped = mapServerMemberToKojiMember(created);
        setMembers((prev) => [mapped, ...prev.filter((m) => m.id !== mapped.id)]);
        setNewMemberName('');
        setNewMemberPhone('');
        setNewMemberEmail('');
        showToast(`Member Koji People (${created.memberCode}) berhasil didaftarkan (+10 pt).`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal mendaftarkan member.');
      }
      return;
    }

    const id = `kp-${Date.now().toString(36)}`;
    const memberCode = `KP-${Math.floor(10000 + Math.random() * 90000)}`;
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'kojiPeople', id), {
        id,
        userId: id,
        memberCode,
        name: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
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
    if (!hasFirebaseStaffSession) {
      try {
        const bearer = await resolvePortalBearer();
        const updated = await adjustServerMemberPoints(mem.id, delta, bearer);
        const mapped = mapServerMemberToKojiMember(updated);
        setMembers((prev) => prev.map((m) => (m.id === mapped.id ? mapped : m)));
        showToast(`Poin ${updated.name} diperbarui menjadi ${updated.points} pt (${updated.tier}).`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : `Gagal menyesuaikan poin ${mem.name}.`);
      }
      return;
    }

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

  const handleApproveMemberLink = async (mem: KojiMember) => {
    if (!isManagerOrOwner) {
      showToast('Hanya Owner atau Manager yang dapat menyetujui penautan Akun Google.');
      return;
    }
    try {
      const bearer = await resolvePortalBearer();
      const updated = await approveLegacyAccountLink(mem.id, bearer);
      const mapped = mapServerMemberToKojiMember(updated);
      setMembers((prev) => prev.map((m) => (m.id === mapped.id ? mapped : m)));
      showToast(
        `Akun ${updated.memberCode} berhasil ditautkan ke ${updated.email}. Poin (${updated.points} pt) & riwayat tetap aman.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyetujui penautan Akun Google.');
    }
  };

  const handleRejectMemberLink = async (mem: KojiMember) => {
    if (!isManagerOrOwner) {
      showToast('Hanya Owner atau Manager yang dapat menolak penautan Akun Google.');
      return;
    }
    try {
      const bearer = await resolvePortalBearer();
      const updated = await rejectLegacyAccountLink(mem.id, bearer);
      const mapped = mapServerMemberToKojiMember(updated);
      setMembers((prev) => prev.map((m) => (m.id === mapped.id ? mapped : m)));
      showToast(`Permintaan penautan Akun Google untuk ${updated.memberCode} ditolak.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menolak penautan Akun Google.');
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
      if (!hasFirebaseStaffSession) {
        const nextTbl: QrTable = {
          id,
          tableCode: code,
          label: newTableLabel,
          area: newTableArea,
          active: true,
          capacity: newTableCapacity,
          branchId: activeBranchId,
        };
        const nextList = [...qrTables, nextTbl];
        const bearer = await resolvePortalBearer();
        await saveBackofficeCollection('qrTables', nextList, bearer);
        setServerQrTables(nextList);
      } else {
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
      }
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
      if (!hasFirebaseStaffSession) {
        const nextList = qrTables.map((item) =>
          item.id === tbl.id ? { ...item, active: !item.active } : item
        );
        const bearer = await resolvePortalBearer();
        await saveBackofficeCollection('qrTables', nextList, bearer);
        setServerQrTables(nextList);
      } else {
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
      }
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
      if (!hasFirebaseStaffSession) {
        const nextList = qrTables.map((item) =>
          item.id === editingTable.id ? { ...editingTable, tableCode: code } : item
        );
        const bearer = await resolvePortalBearer();
        await saveBackofficeCollection('qrTables', nextList, bearer);
        setServerQrTables(nextList);
      } else {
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
      }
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
      if (!hasFirebaseStaffSession) {
        const nextList = qrTables.filter((item) => item.id !== tableId);
        const bearer = await resolvePortalBearer();
        await saveBackofficeCollection('qrTables', nextList, bearer);
        setServerQrTables(nextList);
      } else {
        await deleteDoc(doc(db, 'qrTables', tableId));
      }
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
      if (!hasFirebaseStaffSession) {
        const entry = normalizeQrEntryDraft({ ...newQrEntry, id }, DEFAULT_BRANCHES[0].id) as unknown as QrEntry;
        const nextList = [...qrEntries, entry];
        const bearer = await resolvePortalBearer();
        await saveBackofficeCollection('qrEntries', nextList, bearer);
        setServerQrEntries(nextList);
      } else {
        await setDoc(doc(db, 'qrEntries', id), buildQrEntryPayload({ ...newQrEntry, id }));
      }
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
      if (!hasFirebaseStaffSession) {
        const updated = normalizeQrEntryDraft(editingQrEntry, DEFAULT_BRANCHES[0].id) as unknown as QrEntry;
        const nextList = qrEntries.map((item) => (item.id === editingQrEntry.id ? updated : item));
        const bearer = await resolvePortalBearer();
        await saveBackofficeCollection('qrEntries', nextList, bearer);
        setServerQrEntries(nextList);
      } else {
        await setDoc(
          doc(db, 'qrEntries', editingQrEntry.id),
          buildQrEntryPayload(editingQrEntry)
        );
      }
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
      if (!hasFirebaseStaffSession) {
        const nextList = qrEntries.filter((item) => item.id !== entryId);
        const bearer = await resolvePortalBearer();
        await saveBackofficeCollection('qrEntries', nextList, bearer);
        setServerQrEntries(nextList);
      } else {
        await deleteDoc(doc(db, 'qrEntries', entryId));
      }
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
    setInlinePrompt({
      title: `Batalkan Layanan Meja ${req.tableCode}`,
      subtitle: 'Masukkan alasan pembatalan (terlihat di riwayat meja):',
      value: 'Tamu sudah dilayani langsung',
      onConfirm: (reason) => {
        void handleServiceRequestStatus(req, 'cancelled', reason.trim() || 'Dibatalkan staf');
      },
    });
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
  const executeMoveTable = async (from: QrTable, targetCode: string) => {
    const candidates = scopedQrTables.filter((t) => t.active && t.tableCode !== from.tableCode);
    const target = candidates.find((t) => t.tableCode.toUpperCase() === targetCode.trim().toUpperCase());
    if (!target) {
      showToast(`Meja "${targetCode}" tidak ditemukan.`);
      return;
    }
    if (!user) {
      showToast('Pindah meja butuh login. Masuk dengan akun Google / portal tim dulu.');
      return;
    }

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
        movedByEmail: activeStaffEmail.slice(0, 120),
        movedByUid: activeStaffUid,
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

  const handleMoveTable = (from: QrTable) => {
    const candidates = scopedQrTables.filter((t) => t.active && t.tableCode !== from.tableCode);
    if (candidates.length === 0) {
      showToast('Tidak ada meja lain yang aktif untuk tujuan pemindahan.');
      return;
    }
    setInlinePrompt({
      title: `Pindahkan Meja ${from.tableCode}`,
      subtitle: 'Pilih meja tujuan aktif:',
      value: candidates[0].tableCode,
      choices: candidates.map((t) => t.tableCode),
      onConfirm: (val) => {
        void executeMoveTable(from, val);
      },
    });
  };

  const handleAssignStaff = (table: QrTable) => {
    if (staffOptions.length === 0) {
      showToast('Belum ada staf clock-in hari ini untuk ditugaskan.');
      return;
    }
    setInlinePrompt({
      title: `Tugaskan Staf ke Meja ${table.tableCode}`,
      subtitle: 'Pilih staf bertugas:',
      value: staffOptions[0],
      choices: staffOptions,
      onConfirm: async (answer) => {
        const match = staffOptions.find((n) => n.toLowerCase() === answer.trim().toLowerCase());
        if (!match) {
          showToast(`Staf "${answer}" tidak ada di daftar clock-in.`);
          return;
        }
        const ok = await raiseStaffServiceRequest(table, 'assistance', `Tugaskan ${match} sebagai server meja ini`);
        if (ok) showToast(`${match} ditugaskan ke Meja ${table.tableCode}.`);
      },
    });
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
      if (!hasFirebaseStaffSession) {
        const nextCfg = { ...storeConfig, ...cfgForm } as StoreConfig;
        const bearer = await resolvePortalBearer();
        await saveBackofficeCollection('storeConfig', nextCfg, bearer);
        setServerStoreConfig(nextCfg);
        setCfgForm(nextCfg);
        // Payment fields must also reach the storefront site-config so the
        // QRIS payment view renders the uploaded static QR / gateway label.
        await syncPaymentFieldsToSiteConfig(nextCfg, bearer);
      } else {
        await setDoc(
          doc(db, 'storeConfig', 'main'),
          buildStoreConfigPayload(storeConfig, cfgForm, serverTimestamp())
        );
        const bearer = await resolvePortalBearer();
        await syncPaymentFieldsToSiteConfig(
          { ...storeConfig, ...cfgForm } as StoreConfig,
          bearer
        );
      }
      showToast('Pengaturan toko, GPS radius absensi & payment gateway diperbarui.');
    } catch (err) {
      console.error('storeConfig save failed', err);
      showToast(`Gagal menyimpan pengaturan: ${describeFirestoreFailure(err).message}`);
    } finally {
      setSavingCfg(false);
    }
  };

  /** Merge payment settings into the live storefront site-config (PUT /api/site-config). */
  const syncPaymentFieldsToSiteConfig = async (nextCfg: StoreConfig, bearer: string | null) => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (bearer) {
      headers.Authorization = `Bearer ${bearer}`;
    }
    const currentRes = await fetch('/api/site-config', { credentials: 'include' });
    if (!currentRes.ok) {
      throw new Error('Gagal membaca konfigurasi storefront saat ini.');
    }
    const currentData = (await currentRes.json()) as { config?: Record<string, unknown> | null };
    const currentConfig = currentData.config || {};
    const currentStoreInfo = (currentConfig.storeInfo || {}) as Record<string, unknown>;
    const mergedConfig = {
      ...currentConfig,
      storeInfo: {
        ...currentStoreInfo,
        paymentMode: nextCfg.paymentMode === 'midtrans' ? 'midtrans' : 'static_qris',
        qrisStaticImageUrl: nextCfg.qrisStaticImageUrl || '',
        paymentGatewayName: nextCfg.paymentGatewayName || 'QRIS',
        midtransClientKey: nextCfg.midtransClientKey || '',
        midtransMerchantId: nextCfg.midtransMerchantId || '',
        midtransIsProduction: Boolean(nextCfg.midtransIsProduction),
      },
    };
    const putRes = await fetch('/api/site-config', {
      method: 'PUT',
      credentials: 'include',
      headers,
      body: JSON.stringify({ config: mergedConfig }),
    });
    if (!putRes.ok) {
      const err = (await putRes.json().catch(() => null)) as { error?: string } | null;
      throw new Error(err?.error || 'Gagal menyimpan pengaturan pembayaran ke storefront.');
    }
  };

  const executeToggleStoreOpen = async (next: boolean) => {
    setReadinessBusy(true);
    try {
      if (!hasFirebaseStaffSession) {
        const nextCfg = { ...storeConfig, isOpen: next } as StoreConfig;
        const bearer = await resolvePortalBearer();
        await saveBackofficeCollection('storeConfig', nextCfg, bearer);
        setServerStoreConfig(nextCfg);
        setCfgForm(nextCfg);
      } else {
        await setDoc(
          doc(db, 'storeConfig', 'main'),
          buildStoreConfigPayload(storeConfig, { isOpen: next }, serverTimestamp())
        );
      }
      setReadinessMode(null);
      showToast(next ? 'Koji Space sekarang BUKA.' : 'Koji Space ditandai TUTUP.');
    } catch (err) {
      console.error('storeConfig toggle failed', err);
      showToast(`Gagal mengubah status toko: ${describeFirestoreFailure(err).message}`);
    } finally {
      setReadinessBusy(false);
    }
  };

  const openReadinessModal = async (mode: 'open' | 'close') => {
    setReadinessMode(mode);
    setReadinessShiftOpen(null);
    try {
      const bearer = await resolvePortalBearer();
      const status = await fetchShiftStatus(bearer);
      setReadinessShiftOpen(Boolean(status?.activeShift));
    } catch {
      setReadinessShiftOpen(null);
    }
  };

  const quickToggleOpen = async () => {
    await openReadinessModal(storeConfig.isOpen ? 'close' : 'open');
  };

  const readinessChecks = useMemo<ReadinessCheckItem[]>(() => {
    if (!readinessMode) return [];
    const now = new Date();
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const hasClockIn = attendanceRecords.some((a) => a.dateKey === todayKey && a.type === 'clock_in');
    const hasClockOut = attendanceRecords.some((a) => a.dateKey === todayKey && a.type === 'clock_out');
    const hasOpeningChecklist = jobdeskSubmissions.some(
      (s) => s.dateKey === todayKey && s.shiftType === 'opening'
    );
    const hasClosingChecklist = jobdeskSubmissions.some(
      (s) => s.dateKey === todayKey && s.shiftType === 'closing'
    );
    const stockChecks = erpState?.dailyStockChecks || [];
    const hasOpeningStock = stockChecks.some(
      (s) => s.dateKey === todayKey && s.session === 'opening'
    );
    const hasClosingStock = stockChecks.some(
      (s) => s.dateKey === todayKey && s.session === 'closing'
    );

    if (readinessMode === 'open') {
      return [
        {
          id: 'clock-in',
          label: 'Absensi masuk tim hari ini',
          detail: hasClockIn
            ? 'Minimal satu staf sudah clock-in dengan bukti foto.'
            : 'Belum ada staf yang tercatat clock-in hari ini.',
          done: hasClockIn,
          actionLabel: hasClockIn ? undefined : 'Absensi',
          onAction: () => setTab('attendance'),
        },
        {
          id: 'checklist-open',
          label: 'Checklist jobdesk opening',
          detail: hasOpeningChecklist
            ? 'Laporan kebersihan & persiapan opening sudah masuk.'
            : 'Belum ada laporan checklist opening hari ini.',
          done: hasOpeningChecklist,
          actionLabel: hasOpeningChecklist ? undefined : 'Checklist',
          onAction: () => setTab('checklists'),
        },
        {
          id: 'stock-open',
          label: 'Timbang stok bahan opening',
          detail: hasOpeningStock
            ? 'Penimbangan stok opening hari ini sudah tercatat.'
            : 'Tim belum menginput penimbangan stok opening hari ini.',
          done: hasOpeningStock,
          actionLabel: hasOpeningStock ? undefined : 'Cek Stok',
          onAction: () => setTab('stock_check'),
        },
        {
          id: 'register-open',
          label: 'Register shift kasir dibuka',
          detail:
            readinessShiftOpen === true
              ? 'Shift kasir aktif siap menerima transaksi.'
              : readinessShiftOpen === false
              ? 'Register kasir belum dibuka untuk shift hari ini.'
              : 'Status register kasir belum dapat dimuat.',
          done: readinessShiftOpen === true,
          actionLabel: readinessShiftOpen === true ? undefined : 'Buka Kasir',
          onAction: () => setTab('pos'),
        },
      ];
    }

    return [
      {
        id: 'active-orders',
        label: 'Antrean order aktif selesai',
        detail:
          metrics.activeQueue === 0
            ? 'Semua order di dapur & bar sudah tuntas.'
            : `Masih ada ${metrics.activeQueue} order aktif yang belum selesai.`,
        done: metrics.activeQueue === 0,
        actionLabel: metrics.activeQueue === 0 ? undefined : 'Dapur & Bar',
        onAction: () => setTab('orders'),
      },
      {
        id: 'checklist-close',
        label: 'Checklist jobdesk closing',
        detail: hasClosingChecklist
          ? 'Laporan kebersihan & penutupan closing sudah masuk.'
          : 'Belum ada laporan checklist closing hari ini.',
        done: hasClosingChecklist,
        actionLabel: hasClosingChecklist ? undefined : 'Checklist',
        onAction: () => setTab('checklists'),
      },
      {
        id: 'stock-close',
        label: 'Timbang stok bahan closing',
        detail: hasClosingStock
          ? 'Penimbangan stok closing hari ini sudah tercatat.'
          : 'Tim belum menginput penimbangan stok closing hari ini.',
        done: hasClosingStock,
        actionLabel: hasClosingStock ? undefined : 'Cek Stok',
        onAction: () => setTab('stock_check'),
      },
      {
        id: 'clock-out',
        label: 'Absensi pulang tim hari ini',
        detail: hasClockOut
          ? 'Minimal satu staf sudah tercatat clock-out hari ini.'
          : 'Belum ada staf yang tercatat clock-out hari ini.',
        done: hasClockOut,
        actionLabel: hasClockOut ? undefined : 'Absensi',
        onAction: () => setTab('attendance'),
      },
      {
        id: 'register-close',
        label: 'Register shift kasir ditutup',
        detail:
          readinessShiftOpen === false
            ? 'Shift kasir sudah ditutup dan rekonsiliasi selesai.'
            : readinessShiftOpen === true
            ? 'Register kasir masih aktif — tutup shift di menu Kasir.'
            : 'Status register kasir belum dapat dimuat.',
        done: readinessShiftOpen === false,
        actionLabel: readinessShiftOpen === false ? undefined : 'Tutup Kasir',
        onAction: () => setTab('pos'),
      },
    ];
  }, [readinessMode, attendanceRecords, jobdeskSubmissions, erpState?.dailyStockChecks, readinessShiftOpen, metrics.activeQueue]);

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
    setWifiQrUploading(true);
    try {
      const dataUrl = await blobToDataUrl(file);
      const bearer = await resolvePortalBearer();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (bearer) {
        headers.Authorization = `Bearer ${bearer}`;
      }
      const resp = await fetch('/api/settings/wifi-qr', {
        method: 'POST',
        headers,
        credentials: 'include',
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

  // Static QRIS image upload: sent to the server (owner/manager only),
  // stored under /uploads/qris, then pinned to cfgForm until Settings is saved.
  const uploadQrisStatic = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      showToast('File QRIS harus berupa gambar (PNG, JPG, atau WEBP).');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      showToast('Ukuran gambar QRIS maksimal 8 MB.');
      return;
    }
    setQrisUploading(true);
    try {
      const dataUrl = await blobToDataUrl(file);
      const bearer = await resolvePortalBearer();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (bearer) {
        headers.Authorization = `Bearer ${bearer}`;
      }
      const resp = await fetch('/api/settings/qris-static', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({ imageDataUrl: dataUrl }),
      });
      const data = (await resp.json()) as { ok?: boolean; imageUrl?: string; error?: string };
      if (!resp.ok || !data.imageUrl) {
        throw new Error(data.error || 'Gagal mengunggah QRIS statis.');
      }
      setCfgForm((prev) => ({ ...prev, qrisStaticImageUrl: data.imageUrl || '' }));
      showToast('QRIS statis diunggah. Klik Simpan Pengaturan untuk menerapkan.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengunggah QRIS statis.');
    } finally {
      setQrisUploading(false);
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
    if (!adm.id) {
      showToast(`UID staff untuk ${adm.name} tidak ditemukan.`);
      return;
    }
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

  // Portal Approval Queue Actions (Email / Gmail + Password, supports HttpOnly cookie)
  const handleApprovePortalAccount = async (acc: PortalStaffAccount) => {
    const bearer = await resolvePortalBearer();
    const draft = approvalDrafts[acc.id] || {
      role: acc.requestedRole || 'barista',
      area: acc.area || 'Bar Espresso',
    };
    setPortalActionBusyId(acc.id);
    try {
      const updated = await approveStaffRequest(bearer, {
        id: acc.id,
        role: draft.role,
        area: draft.area,
      });
      setPortalAccounts((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      showToast(`${updated.name} disetujui sebagai ${ROLE_LABELS[updated.role]}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyetujui akun staf.');
    } finally {
      setPortalActionBusyId(null);
    }
  };

  const handleRejectPortalAccount = async (acc: PortalStaffAccount) => {
    const bearer = await resolvePortalBearer();
    setPortalActionBusyId(acc.id);
    try {
      const updated = await rejectStaffRequest(bearer, {
        id: acc.id,
        reason: rejectReason.trim(),
      });
      setPortalAccounts((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setRejectingStaffId(null);
      setRejectReason('');
      showToast(`Permintaan ${updated.name} ditolak.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menolak akun staf.');
    } finally {
      setPortalActionBusyId(null);
    }
  };

  const handleTogglePortalAccountActive = async (acc: PortalStaffAccount) => {
    const bearer = await resolvePortalBearer();
    setPortalActionBusyId(acc.id);
    try {
      const updated = await togglePortalStaffActive(bearer, acc.id);
      setPortalAccounts((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      showToast(`${updated.name} sekarang ${updated.active ? 'Aktif' : 'Nonaktif'}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah status staf.');
    } finally {
      setPortalActionBusyId(null);
    }
  };

  const handleDeletePortalAccount = async (acc: PortalStaffAccount) => {
    const bearer = await resolvePortalBearer();
    setPortalActionBusyId(acc.id);
    try {
      await deletePortalStaffAccount(bearer, acc.id);
      setPortalAccounts((prev) => prev.filter((item) => item.id !== acc.id));
      showToast(`Akun ${acc.name} dihapus.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus akun staf.');
    } finally {
      setPortalActionBusyId(null);
    }
  };

  const handleUpdatePortalRole = async (acc: PortalStaffAccount, nextRole: StaffRole) => {
    const bearer = await resolvePortalBearer();
    setPortalActionBusyId(acc.id);
    try {
      const updated = await updatePortalStaffRole(bearer, { id: acc.id, role: nextRole, area: acc.area });
      setPortalAccounts((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      showToast(`Role ${updated.name} diubah menjadi ${ROLE_LABELS[updated.role]}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah role akun.');
    } finally {
      setPortalActionBusyId(null);
    }
  };

  const handleResetPortalPassword = async (acc: PortalStaffAccount, newPassword: string) => {
    const bearer = await resolvePortalBearer();
    const msg = await adminResetStaffPassword(bearer, { id: acc.id, newPassword });
    showToast(msg);
  };

  // =========================================================
  // AUTH GATE (Strict Firebase OR Verified Portal Session Only)
  // =========================================================
  if (!hasAnyStaffSession) {
    return (
      <div className="min-h-[100dvh] w-full bg-[#181B1D] text-[#F7F6F2] flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-md bg-[#F7F6F2] text-[#181B1D] rounded-2xl border border-[#181B1D]/15 p-8 space-y-6 shadow-2xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <KojiLogoMark className="w-10 h-10" />
              <div>
                <div className="koji-cond text-2xl leading-none tracking-wide uppercase">
                  KOJI BACK OFFICE
                </div>
                <div className="text-xs font-mono opacity-65 mt-1">
                  Portal Internal Staf &amp; Owner
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onBackToStorefront}
              className="text-xs font-semibold px-3 py-1.5 rounded-full border border-[#181B1D]/20 hover:bg-[#181B1D]/5 cursor-pointer inline-flex items-center gap-1.5"
            >
              <Store className="w-3.5 h-3.5" /> Lihat Toko
            </button>
          </div>

          {!user ? (
            <div className="space-y-3">
              <p className="text-sm leading-relaxed opacity-80 m-0">
                Masuk dengan akun Google Owner (<span className="font-mono font-semibold">{BOOTSTRAP_ADMIN_EMAIL}</span>) atau akun Tim Lapangan terdaftar.
              </p>
              <button
                type="button"
                onClick={handleGateSignIn}
                className="w-full py-3 rounded-full bg-[#181B1D] hover:bg-[#233D2B] text-[#F7F6F2] font-semibold text-sm transition-colors cursor-pointer"
              >
                Masuk dengan Google (Live Sync)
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
                  className="flex-1 py-2.5 rounded-full border border-[#181B1D]/25 font-semibold text-xs hover:bg-[#181B1D]/5 cursor-pointer"
                >
                  Ganti Akun Google
                </button>
                <button
                  type="button"
                  onClick={onBackToStorefront}
                  className="flex-1 py-2.5 rounded-full bg-[#181B1D] text-[#F7F6F2] font-semibold text-xs cursor-pointer"
                >
                  Lihat Toko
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
  const pendingStaffCount = portalAccounts.filter((acc) => acc.status === 'pending').length;
  const pendingAttendanceVerifyCount = attendanceRecords.filter(
    (r) => (r.verificationStatus || 'pending') === 'pending'
  ).length;
  const pendingChecklistVerifyCount = jobdeskSubmissions.filter(
    (s) => (s.verificationStatus || 'pending') === 'pending'
  ).length;
  const openIssuesCount = outletIssues.filter((i) => i.status !== 'resolved').length;

  const activeNavGroupKey = (id: AdminTab): AdminTab => {
    if (id === 'nerve') return 'overview';
    if (id === 'service') return 'floor';
    if (id === 'shifts') return 'attendance';
    if (id === 'discipline' || id === 'warning_letters') return 'checklists';
    if (id === 'stock_check' || id === 'stock_audit' || id === 'central_warehouse') return 'warehouse';
    if (id === 'suppliers') return 'procurement';
    if (id === 'growth' || id === 'channels') return 'members';
    if (id === 'staff' || id === 'automation') return 'settings';
    return id;
  };
  const activeNavId = activeNavGroupKey(tab);

  const canFinance = effectiveRole === 'owner' || effectiveRole === 'manager' || effectiveRole === 'admin';
  const canWarehouse = effectiveRole === 'owner' || effectiveRole === 'manager' || effectiveRole === 'warehouse' || effectiveRole === 'admin';
  const pendingSwapCount = (erpState?.shiftSchedules || []).filter((s) => s.swapStatus === 'pending').length;
  const pendingAuditCount = (erpState?.managementAudits || []).filter((a) => a.status === 'pending_review').length;
  const pendingPoCount = (erpState?.purchaseOrders || []).filter((p) => p.status === 'requested').length;

  const pageTitleMap: Record<AdminTab, string> = {
    overview: 'Dashboard',
    nerve: 'Nerve Center',
    reports: 'Reports',
    pos: 'Kasir / POS',
    orders: 'Dapur & Bar',
    floor: 'Denah Meja',
    service: 'Denah Meja · Permintaan',
    products: 'Menu & Harga',
    staff: 'Pengaturan · User & Role',
    attendance: 'Roster & Absensi',
    shifts: 'Roster & Absensi · Shift',
    checklists: 'Checklist & Disiplin',
    discipline: 'Checklist & Disiplin · Skor',
    warning_letters: 'Surat Peringatan (SP)',
    payroll: 'Payroll & Profil Tim',
    warehouse: 'Stok & Gudang',
    stock_check: 'Stok & Gudang · Harian',
    stock_audit: 'Stok & Gudang · Audit',
    central_warehouse: 'Stok & Gudang · Pusat',
    suppliers: 'Supplier & PO',
    procurement: 'Supplier & PO',
    cashbook: 'Cashbook',
    members: 'Koji People',
    growth: 'Koji People · Loyalty',
    channels: 'Koji People · QR Meja',
    automation: 'Pengaturan · Automation',
    knowledge: 'Knowledge Base',
    platform: 'Platform Control Center',
    rnd: 'KOJI R&D Studio',
    builders: 'Dynamic Builders',
    settings: 'Pengaturan',
  };

  const canStockBase = effectiveRole === 'owner' || effectiveRole === 'manager' || effectiveRole === 'warehouse';
  const defaultTabForNav = (id: AdminTab): AdminTab => {
    if (id === 'checklists' && effectiveRole === 'admin') return 'discipline';
    if (id === 'warehouse') {
      if (canStockBase) return 'warehouse';
      if (effectiveRole === 'admin') return 'central_warehouse';
      return 'stock_check';
    }
    return id;
  };

  const allNavItems: {
    id: AdminTab;
    label: string;
    icon: React.ReactNode;
    count?: number;
    roles: StaffRole[];
  }[] = [
    {
      id: 'overview',
      label: 'Dashboard',
      icon: <LayoutDashboard className="w-4 h-4" />,
      count:
        metrics.lowStockWarehouse.length + pendingStaffCount + pendingExceptionsCount + openIssuesCount > 0
          ? metrics.lowStockWarehouse.length + pendingStaffCount + pendingExceptionsCount + openIssuesCount
          : undefined,
      roles: ['owner', 'manager', 'admin'],
    },
    {
      id: 'reports',
      label: 'Reports',
      icon: <BarChart3 className="w-4 h-4" />,
      roles: ['owner', 'manager', 'admin'],
    },
    {
      id: 'platform',
      label: 'Platform Control',
      icon: <ShieldCheck className="w-4 h-4" />,
      roles: ['owner'],
    },
    {
      id: 'rnd',
      label: 'KOJI R&D Studio',
      icon: <Sparkles className="w-4 h-4" />,
      roles: ['owner', 'manager'],
    },
    {
      id: 'builders',
      label: 'Dynamic Builders',
      icon: <Wand2 className="w-4 h-4" />,
      roles: ['owner', 'manager'],
    },
    {
      id: 'pos',
      label: 'Kasir / POS',
      icon: <MonitorCheck className="w-4 h-4" />,
      count: metrics.pendingPosGate > 0 ? metrics.pendingPosGate : undefined,
      roles: ['owner', 'manager', 'kasir', 'barista', 'runner'],
    },
    {
      id: 'orders',
      label: 'Dapur & Bar',
      icon: <ShoppingBag className="w-4 h-4" />,
      count: metrics.activeQueue > 0 ? metrics.activeQueue : undefined,
      roles: ['owner', 'manager', 'kasir', 'barista', 'runner'],
    },
    {
      id: 'floor',
      label: 'Denah Meja',
      icon: <MapPin className="w-4 h-4" />,
      count:
        pendingServiceCount +
          liveTables.filter((t) => t.status !== 'available' && t.status !== 'out_of_service').length ||
        undefined,
      roles: ['owner', 'manager', 'kasir', 'runner'],
    },
    {
      id: 'products',
      label: 'Menu & Harga',
      icon: <Coffee className="w-4 h-4" />,
      roles: ['owner', 'manager'],
    },
    {
      id: 'attendance',
      label: 'Roster & Absensi',
      icon: <Camera className="w-4 h-4" />,
      count:
        isManagerOrOwner && pendingAttendanceVerifyCount + pendingSwapCount > 0
          ? pendingAttendanceVerifyCount + pendingSwapCount
          : undefined,
      roles: ['owner', 'manager', 'admin', 'warehouse', 'kasir', 'barista', 'runner'],
    },
    {
      id: 'checklists',
      label: 'Checklist & Disiplin',
      icon: <ClipboardCheck className="w-4 h-4" />,
      count:
        (isManagerOrOwner ? pendingChecklistVerifyCount : 0) + openIssuesCount > 0
          ? (isManagerOrOwner ? pendingChecklistVerifyCount : 0) + openIssuesCount
          : undefined,
      roles: ['owner', 'manager', 'admin', 'warehouse', 'kasir', 'barista', 'runner'],
    },
    {
      id: 'payroll',
      label: 'Payroll',
      icon: <Wallet className="w-4 h-4" />,
      roles: ['owner', 'manager', 'admin'],
    },
    {
      id: 'warehouse',
      label: 'Stok & Gudang',
      icon: <Boxes className="w-4 h-4" />,
      count:
        (canStockBase ? metrics.lowStockWarehouse.length : 0) +
          (isManagerOrOwner ? pendingAuditCount : 0) >
        0
          ? (canStockBase ? metrics.lowStockWarehouse.length : 0) +
            (isManagerOrOwner ? pendingAuditCount : 0)
          : undefined,
      roles: ['owner', 'manager', 'admin', 'warehouse', 'kasir', 'barista', 'runner'],
    },
    {
      id: 'procurement',
      label: 'Supplier & PO',
      icon: <ShoppingCart className="w-4 h-4" />,
      count: pendingPoCount > 0 ? pendingPoCount : undefined,
      roles: ['owner', 'manager', 'warehouse', 'admin'],
    },
    {
      id: 'cashbook',
      label: 'Cashbook',
      icon: <Landmark className="w-4 h-4" />,
      roles: ['owner', 'manager', 'admin'],
    },
    {
      id: 'members',
      label: 'Koji People',
      icon: <Users className="w-4 h-4" />,
      count: pendingExceptionsCount > 0 ? pendingExceptionsCount : undefined,
      roles: ['owner', 'manager'],
    },
  ];

  const navItems = allNavItems.filter((n) => n.roles.includes(effectiveRole));

  const renderSubTabs = (
    items: { id: AdminTab; label: string; badge?: number; icon?: React.ReactNode }[]
  ) => (
    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-neutral-200/80 mb-1">
      {items.map((item) => {
        const active = tab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              active
                ? 'bg-[#181B1D] text-[#F7F6F2]'
                : 'text-neutral-600 hover:bg-neutral-200/60 hover:text-[#181B1D]'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
            {item.badge !== undefined && item.badge > 0 && (
              <span
                className={`font-mono text-[11px] tabular-nums px-1.5 py-0.5 rounded-md leading-none ${
                  active ? 'bg-[#E85B19] text-white' : 'bg-neutral-200 text-neutral-700'
                }`}
              >
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="cc-root h-[100dvh] w-full overflow-hidden bg-[#F7F6F2] text-[#181B1D] flex flex-col md:flex-row">
      {/* ================= MOBILE DRAWER BACKDROP ================= */}
      {!focusMode && mobileNavOpen && (
        <button
          type="button"
          aria-label="Tutup menu"
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-40 bg-[#181B1D]/50 backdrop-blur-[2px] md:hidden cursor-default"
        />
      )}

      {/* ================= SIDEBAR ================= */}
      {!focusMode && (
      <aside
        ref={asideRef}
        aria-label="Navigasi Back Office"
        className={[
          'bg-[#181B1D] text-[#F7F6F2] flex flex-col',
          'fixed inset-y-0 left-0 z-50 w-[264px] shadow-2xl',
          'transition-transform duration-200 ease-out',
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full',
          'md:relative md:h-full md:z-30 md:translate-x-0 md:shadow-none',
          'md:border-r md:border-[#181B1D]/15 md:shrink-0',
          'md:transition-[width] md:duration-200 md:ease-out',
          isRail ? 'md:w-[72px]' : 'md:w-[248px]',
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
            <div className="w-9 h-9 rounded-xl bg-[#E85B19] text-white font-black text-base flex items-center justify-center shrink-0 shadow-sm">
              K
            </div>
            <div className={`min-w-0 ${isRail ? 'md:hidden' : ''}`}>
              <div className="text-sm font-extrabold tracking-tight leading-none truncate text-[#FAFAF7]">
                KOJI Back Office
              </div>
              <div className="text-[11px] font-mono text-[#F2763A] mt-1 truncate">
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
        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-3.5">
          {NAV_GROUPS.map((group) => {
            const groupItems = group.ids
              .map((id) => navItems.find((n) => n.id === id))
              .filter((n): n is NonNullable<typeof n> => Boolean(n));
            if (groupItems.length === 0) return null;
            return (
              <div key={group.label} className="space-y-0.5">
                <div
                  className={`px-3 pb-1 text-[11px] font-medium text-[#F7F6F2]/45 ${
                    isRail ? 'md:hidden' : ''
                  }`}
                >
                  {group.label}
                </div>
                {groupItems.map((item) => {
                  const active = activeNavId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onChangeWorkspace?.('ops');
                        setTab(defaultTabForNav(item.id));
                        setMobileNavOpen(false);
                      }}
                      title={item.label}
                      aria-current={active ? 'page' : undefined}
                      className={[
                        'group relative flex w-full items-center rounded-lg text-[13px] font-medium transition-colors cursor-pointer',
                        isRail
                          ? 'md:justify-center md:px-0 justify-between px-3 gap-3'
                          : 'justify-between px-3 gap-3',
                        'min-h-[38px] py-1.5',
                        active
                          ? 'bg-[#E85B19] text-white font-semibold shadow-sm'
                          : 'text-[#F7F6F2]/82 hover:bg-white/10 hover:text-[#F7F6F2]',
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
                            'font-mono text-[11px] tabular-nums px-1.5 py-0.5 rounded shrink-0',
                            isRail ? 'md:hidden' : '',
                            active ? 'bg-[#181B1D]/12 text-[#181B1D]' : 'bg-white/10 text-[#F7F6F2]',
                          ].join(' ')}
                        >
                          {item.count}
                        </span>
                      )}

                      {item.count !== undefined && isRail && (
                        <span className="hidden md:block absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#E85B19]" />
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {/* Pinned Pengaturan (Owner only) + Signed-in identity + actions */}
        <div className="border-t border-white/10 p-3 space-y-2.5">
          {isOwner && (
            <button
              type="button"
              onClick={() => {
                onChangeWorkspace?.('ops');
                setTab('settings');
                setMobileNavOpen(false);
              }}
              title="Pengaturan"
              aria-current={activeNavId === 'settings' ? 'page' : undefined}
              className={[
                'group relative flex w-full items-center rounded-lg text-[13px] font-medium transition-colors cursor-pointer min-h-[38px] py-1.5',
                isRail
                  ? 'md:justify-center md:px-0 justify-between px-3 gap-3'
                  : 'justify-between px-3 gap-3',
                activeNavId === 'settings'
                  ? 'bg-[#E85B19] text-white font-semibold'
                  : 'bg-white/5 text-[#F7F6F2]/85 hover:bg-white/12 hover:text-[#F7F6F2]',
              ].join(' ')}
            >
              <span className={`flex items-center gap-2.5 min-w-0 ${isRail ? 'md:gap-0' : ''}`}>
                <Settings className="w-4 h-4 shrink-0" />
                <span className={`truncate ${isRail ? 'md:hidden' : ''}`}>Pengaturan</span>
              </span>
              {pendingStaffCount > 0 && (
                <span
                  className={[
                    'font-mono text-[11px] tabular-nums px-1.5 py-0.5 rounded shrink-0',
                    isRail ? 'md:hidden' : '',
                    activeNavId === 'settings' ? 'bg-white/25 text-white' : 'bg-[#E85B19] text-white',
                  ].join(' ')}
                >
                  {pendingStaffCount}
                </span>
              )}
              {pendingStaffCount > 0 && isRail && (
                <span className="hidden md:block absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#E85B19]" />
              )}
            </button>
          )}
          <div
            className={`flex items-center gap-3 min-w-0 ${
              isRail ? 'md:justify-center' : ''
            }`}
          >
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={activeStaffName}
                referrerPolicy="no-referrer"
                loading="lazy"
                className="w-9 h-9 rounded-full object-cover ring-2 ring-[#E85B19]/60 shrink-0"
              />
            ) : (
              <span className="w-9 h-9 rounded-full bg-white/15 ring-2 ring-[#E85B19]/60 inline-flex items-center justify-center shrink-0">
                <CircleUserRound className="w-5 h-5 text-[#F7F6F2]/80" />
              </span>
            )}
            <div className={`min-w-0 ${isRail ? 'md:hidden' : ''}`}>
              <div className="text-xs font-semibold truncate">
                {activeStaffName}
              </div>
              <div className="font-mono text-[11px] opacity-65 truncate">{activeStaffEmail}</div>
              <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-mono px-1.5 py-0.5 rounded bg-[#E85B19]/20 text-[#E85B19]">
                <ShieldCheck className="w-3 h-3" />
                {ROLE_LABELS[effectiveRole]}
              </div>
            </div>
          </div>

          <div className={`flex gap-2 ${isRail ? 'md:flex-col' : ''}`}>
            <button
              type="button"
              onClick={onBackToStorefront}
              title="Lihat Toko / Kembali ke Storefront"
              className="flex-1 min-h-[38px] py-2 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Store className="w-3.5 h-3.5 shrink-0" />
              <span className={isRail ? 'md:hidden' : ''}>Toko</span>
            </button>
            <button
              type="button"
              onClick={() => setFocusMode(true)}
              title="Mode Fokus (layar penuh)"
              aria-label="Mode Fokus"
              className="min-h-[38px] py-2 px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs inline-flex items-center justify-center cursor-pointer transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5 shrink-0" />
            </button>
            <button
              type="button"
              onClick={() => void handlePortalLogout()}
              title="Keluar / Lock"
              aria-label="Keluar / Lock"
              className="min-h-[38px] py-2 px-2.5 rounded-lg bg-white/10 hover:bg-red-500/30 text-xs inline-flex items-center justify-center cursor-pointer transition-colors"
            >
              <Lock className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>
        </div>
      </aside>
      )}

      {/* Main Content */}
      <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
        {focusMode ? (
          <button
            type="button"
            onClick={() => setFocusMode(false)}
            className="fixed top-3 right-3 z-[80] min-h-[38px] px-3.5 py-1.5 rounded-full bg-[#181B1D] text-[#F7F6F2] text-xs font-semibold shadow-lg inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#233D2B]"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            <span>Keluar Fokus</span>
          </button>
        ) : (
          <CommandHeader
            branches={branchOptions}
            branchId={activeBranchId}
            onBranch={setActiveBranchId}
            live={hasAnyStaffSession}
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
            onOpenSearch={() => setPaletteOpen(true)}
            title={pageTitleMap[tab]}
            subtitle={storeConfig.storeName}
            leading={
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Buka menu"
                title="Buka menu"
                className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-neutral-200 bg-white text-[#181B1D] hover:bg-neutral-50 cursor-pointer shrink-0"
              >
                <PanelLeft className="w-4 h-4" />
              </button>
            }
          >
            <button
              type="button"
              onClick={onBackToStorefront}
              title="Buka Storefront / Toko"
              className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-[#181B1D] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Store className="w-3.5 h-3.5" />
              <span>Toko</span>
            </button>
            {isManagerOrOwner && (
              <button
                type="button"
                onClick={() => void openReadinessModal(storeConfig.isOpen ? 'close' : 'open')}
                className={`h-9 px-3 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  storeConfig.isOpen
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                    : 'bg-red-50 border-red-200 text-red-800 hover:bg-red-100'
                }`}
              >
                {storeConfig.isOpen ? 'Toko Buka' : 'Toko Tutup'}
              </button>
            )}
          </CommandHeader>
        )}

        {toast && (
          <div className="mx-4 sm:mx-6 mt-3 px-4 py-2.5 rounded-lg bg-[#181B1D] text-[#F7F6F2] text-xs font-medium flex items-center justify-between shrink-0">
            <span>{toast}</span>
            <button type="button" onClick={() => setToast(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className={`p-4 sm:p-5 space-y-4 flex-1 min-h-0 overflow-y-auto overflow-x-hidden ${focusMode ? 'pt-14' : ''}`}>
          <React.Suspense
            fallback={
              <div className="py-16 flex items-center justify-center gap-2 text-xs font-medium text-[#64676D]">
                <Loader2 className="w-4 h-4 animate-spin text-[#E85B19]" />
                <span>Loading workspace module...</span>
              </div>
            }
          >
          {/* Merged parent sub-tab bars (minimal scroll, keeps URL/state compatibility) */}
          {(tab === 'floor' || tab === 'service') &&
            renderSubTabs([
              { id: 'floor', label: 'Denah Meja', icon: <MapPin className="w-3.5 h-3.5" /> },
              {
                id: 'service',
                label: 'Permintaan Meja',
                badge: pendingServiceCount,
                icon: <MessageCircle className="w-3.5 h-3.5" />,
              },
            ])}

          {(tab === 'attendance' || tab === 'shifts') &&
            renderSubTabs([
              { id: 'attendance', label: 'Absensi Foto', icon: <Camera className="w-3.5 h-3.5" /> },
              {
                id: 'shifts',
                label: 'Jadwal Shift',
                badge: isManagerOrOwner ? pendingSwapCount : 0,
                icon: <CalendarDays className="w-3.5 h-3.5" />,
              },
            ])}

          {(tab === 'checklists' || tab === 'discipline' || tab === 'warning_letters') &&
            renderSubTabs([
              {
                id: 'checklists',
                label: 'Checklist Jobdesk',
                badge: (isManagerOrOwner ? pendingChecklistVerifyCount : 0) + openIssuesCount,
                icon: <ClipboardCheck className="w-3.5 h-3.5" />,
              },
              ...(canFinance
                ? [
                    {
                      id: 'discipline' as AdminTab,
                      label: 'Skor Disiplin',
                      icon: <Award className="w-3.5 h-3.5" />,
                    },
                    {
                      id: 'warning_letters' as AdminTab,
                      label: 'Surat Peringatan (SP)',
                      badge: (erpState?.warningLetters || []).filter((w) => w.status === 'draft').length,
                      icon: <FileWarning className="w-3.5 h-3.5" />,
                    },
                  ]
                : []),
            ])}

          {(tab === 'warehouse' ||
            tab === 'stock_check' ||
            tab === 'stock_audit' ||
            tab === 'central_warehouse') &&
            renderSubTabs([
              ...(canStockBase
                ? [
                    {
                      id: 'warehouse' as AdminTab,
                      label: 'Stok & Resep',
                      badge: metrics.lowStockWarehouse.length,
                      icon: <Boxes className="w-3.5 h-3.5" />,
                    },
                  ]
                : []),
              {
                id: 'stock_check',
                label: 'Timbang Harian',
                icon: <Scale className="w-3.5 h-3.5" />,
              },
              ...(isManagerOrOwner
                ? [
                    {
                      id: 'stock_audit' as AdminTab,
                      label: 'Audit Manajemen',
                      badge: pendingAuditCount,
                      icon: <EyeOff className="w-3.5 h-3.5" />,
                    },
                  ]
                : []),
              ...(canWarehouse
                ? [
                    {
                      id: 'central_warehouse' as AdminTab,
                      label: 'Gudang Pusat',
                      icon: <Warehouse className="w-3.5 h-3.5" />,
                    },
                  ]
                : []),
            ])}

          {(tab === 'procurement' || tab === 'suppliers') &&
            canWarehouse &&
            renderSubTabs([
              {
                id: 'procurement',
                label: 'Purchase Order',
                badge: pendingPoCount,
                icon: <ShoppingCart className="w-3.5 h-3.5" />,
              },
              {
                id: 'suppliers',
                label: 'Supplier',
                icon: <Truck className="w-3.5 h-3.5" />,
              },
            ])}

          {(tab === 'members' || tab === 'growth' || tab === 'channels') &&
            isManagerOrOwner &&
            renderSubTabs([
              {
                id: 'members',
                label: 'Member Koji People',
                icon: <Users className="w-3.5 h-3.5" />,
              },
              {
                id: 'growth',
                label: 'Loyalty & Campaign',
                badge: pendingExceptionsCount,
                icon: <TrendingUp className="w-3.5 h-3.5" />,
              },
              {
                id: 'channels',
                label: 'QR Meja & Cetak',
                icon: <QrCode className="w-3.5 h-3.5" />,
              },
            ])}

          {/* ================= KOJI FLOOR MAPPER TAB (Full Width Unified) ================= */}
          {tab === 'floor' && (
            <FloorMapper
              liveTables={liveTables}
              areas={floorAreas}
              selectedCode={floorSelectedCode}
              onSelect={(code) => setFloorSelectedCode(code)}
              onOpenTableAdmin={() => setTab('channels')}
            />
          )}

          {/* ================= KOJI SERVICE DESK TAB ================= */}
          {tab === 'service' && (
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
              {isOwner && (
                <OnboardingDemoCard
                  hasDemoData={
                    warehouseItems.some((w) => String(w.id).startsWith('demo-')) ||
                    (erpState?.suppliers || []).some((s) => String(s.id).startsWith('demo-')) ||
                    (erpState?.shiftSchedules || []).some((s) => String(s.id).startsWith('demo-')) ||
                    (erpState?.purchaseOrders || []).some((p) => String(p.id).startsWith('demo-'))
                  }
                  steps={[
                    {
                      id: 'store-menu',
                      label: 'Menu & Harga Siap',
                      done: products.length > 0,
                      actionLabel: 'Atur',
                      onAction: () => setTab('products'),
                    },
                    {
                      id: 'warehouse',
                      label: 'Bahan Baku Gudang',
                      done: warehouseItems.length > 0,
                      actionLabel: 'Isi',
                      onAction: () => setTab('warehouse'),
                    },
                    {
                      id: 'shifts',
                      label: 'Jadwal Shift Tim',
                      done: (erpState?.shiftSchedules || []).length > 0,
                      actionLabel: 'Atur',
                      onAction: () => setTab('shifts'),
                    },
                    {
                      id: 'alerts',
                      label: 'Uji Notifikasi',
                      done: erpState?.automationConfig?.lastTestStatus === 'ok',
                      actionLabel: 'Cek',
                      onAction: () => {
                        setTab('settings');
                        setSettingsSubTab('automation');
                      },
                    },
                  ]}
                  resolveBearer={resolvePortalBearer}
                  onRefreshAll={() => {
                    void refreshErpState();
                  }}
                  onToast={showToast}
                />
              )}
              {/* KPI Top Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-1">
                  <div className="text-[11px] font-mono uppercase text-neutral-500">
                    Omzet Hari Ini · All-Time
                  </div>
                  <div className="text-2xl font-bold tabular-nums text-[#181B1D]">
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
                  <div className="text-2xl font-bold tabular-nums text-[#181B1D]">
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
                  <div className="text-lg font-bold tabular-nums text-[#E85B19]">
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
                      className="text-[11px] font-bold text-[#181B1D] underline cursor-pointer bg-transparent border-0 p-0"
                    >
                      Buka POS Kasir →
                    </button>
                  </div>
                </div>
              </div>

              <ShiftRegisterPanel
                resolveBearer={resolvePortalBearer}
                refreshKey={serverSummaryKey}
                canManage={isManagerOrOwner || effectiveRole === 'kasir'}
                onToast={showToast}
              />

              {/* Compact 2-Session Cleaning & Jobdesk Readiness Widget */}
              {(() => {
                const now = new Date();
                const tk = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
                const inAreas = new Set<string>();
                const outAreas = new Set<string>();
                for (const rec of attendanceRecords) {
                  if (rec.dateKey !== tk) continue;
                  for (const cp of rec.cleaningPhotos || []) {
                    const s = cp.session || (rec.type === 'clock_out' ? 'pulang' : 'masuk');
                    if (s === 'pulang') outAreas.add(cp.areaId);
                    else inAreas.add(cp.areaId);
                  }
                }
                const todayChecks = jobdeskSubmissions.filter((s) => s.dateKey === tk);
                return (
                  <div className="bg-white border border-neutral-200 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#E85B19]" />
                        Kesiapan Kebersihan 2 Sesi &amp; Checklist Hari Ini ({tk})
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-700">
                        <span>
                          Foto Masuk: <strong className="font-mono text-emerald-700">{inAreas.size}/{CLEANING_AREAS.length}</strong>
                        </span>
                        <span>
                          Foto Pulang: <strong className="font-mono text-[#E85B19]">{outAreas.size}/{CLEANING_AREAS.length}</strong>
                        </span>
                        <span>
                          Checklist Terkirim: <strong className="font-mono text-[#181B1D]">{todayChecks.length}</strong>
                        </span>
                        <span>
                          Kendala Terbuka: <strong className={`font-mono ${openIssuesCount > 0 ? 'text-red-700' : 'text-[#181B1D]'}`}>{openIssuesCount}</strong>
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setTab('attendance')}
                        className="px-3 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-semibold cursor-pointer"
                      >
                        Absensi &amp; Foto Area
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('checklists')}
                        className="px-3 py-1.5 rounded-lg bg-[#181B1D] text-[#F7F6F2] text-xs font-semibold cursor-pointer"
                      >
                        Checklist Jobdesk
                      </button>
                    </div>
                  </div>
                );
              })()}

              <ShiftReportPanel
                resolveBearer={resolvePortalBearer}
                refreshKey={serverSummaryKey}
              />

              {/* Recharts Analytics Row: Daily Revenue AreaChart + Top Products BarChart */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                <div className="xl:col-span-7 min-w-0 bg-white border border-neutral-200 rounded-xl p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-bold text-sm m-0 text-[#181B1D]">
                        Grafik Pendapatan Harian
                      </h2>
                      <p className="text-[11px] text-neutral-500 m-0 mt-0.5">
                        Total {analyticsDays} hari:{' '}
                        <span className="font-mono font-semibold text-[#181B1D] tabular-nums">
                          {formatIDR(dailyRevenueChart.reduce((sum, d) => sum + d.revenue, 0))}
                        </span>
                      </p>
                    </div>
                    <div className="inline-flex items-center p-1 rounded-lg bg-neutral-100 border border-neutral-200 gap-1">
                      {([7, 14, 30] as const).map((days) => (
                        <button
                          key={days}
                          type="button"
                          onClick={() => setAnalyticsDays(days)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                            analyticsDays === days
                              ? 'bg-[#181B1D] text-white shadow-xs'
                              : 'text-neutral-600 hover:text-[#181B1D]'
                          }`}
                        >
                          {days}H
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="w-full h-[250px] min-w-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={dailyRevenueChart}
                        margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="kojiRevenueGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#181B1D" stopOpacity={0.28} />
                            <stop offset="95%" stopColor="#181B1D" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 11, fill: '#6B7280' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fontSize: 11, fill: '#6B7280' }}
                          axisLine={false}
                          tickLine={false}
                          width={56}
                          tickFormatter={(val: number) =>
                            val >= 1000000
                              ? `${(val / 1000000).toFixed(1)}jt`
                              : val >= 1000
                              ? `${Math.round(val / 1000)}rb`
                              : String(val)
                          }
                        />
                        <Tooltip
                          contentStyle={{
                            borderRadius: '10px',
                            border: '1px solid #E5E7EB',
                            fontSize: '12px',
                          }}
                          formatter={(value: unknown) => [
                            formatIDR(Number(value) || 0),
                            'Pendapatan',
                          ]}
                          labelFormatter={(_, payload) => {
                            const row = payload?.[0]?.payload as
                              | { fullDate?: string; orders?: number }
                              | undefined;
                            return row
                              ? `${row.fullDate} (${row.orders || 0} order)`
                              : '';
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="revenue"
                          stroke="#181B1D"
                          strokeWidth={2.5}
                          fillOpacity={1}
                          fill="url(#kojiRevenueGrad)"
                          activeDot={{ r: 5, fill: '#E85B19', stroke: '#fff', strokeWidth: 2 }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="xl:col-span-5 min-w-0 bg-white border border-neutral-200 rounded-xl p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-bold text-sm m-0 text-[#181B1D]">
                        Grafik Produk Terlaris
                      </h2>
                      <p className="text-[11px] text-neutral-500 m-0 mt-0.5">
                        Top 6 performa menu
                      </p>
                    </div>
                    <div className="inline-flex items-center p-1 rounded-lg bg-neutral-100 border border-neutral-200 gap-1">
                      <button
                        type="button"
                        onClick={() => setTopProdMetric('qty')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                          topProdMetric === 'qty'
                            ? 'bg-[#E85B19] text-white'
                            : 'text-neutral-600 hover:text-[#181B1D]'
                        }`}
                      >
                        Qty
                      </button>
                      <button
                        type="button"
                        onClick={() => setTopProdMetric('rev')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                          topProdMetric === 'rev'
                            ? 'bg-[#E85B19] text-white'
                            : 'text-neutral-600 hover:text-[#181B1D]'
                        }`}
                      >
                        Omzet
                      </button>
                    </div>
                  </div>
                  {topProductsChart.length === 0 ? (
                    <div className="h-[250px] flex flex-col items-center justify-center text-center text-xs text-neutral-500 border border-dashed border-neutral-200 rounded-lg p-4">
                      <p className="m-0">Belum ada penjualan produk tercatat.</p>
                    </div>
                  ) : (
                    <div className="w-full h-[250px] min-w-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={topProductsChart}
                          layout="vertical"
                          margin={{ top: 4, right: 16, left: 4, bottom: 0 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" horizontal={false} />
                          <XAxis
                            type="number"
                            tick={{ fontSize: 10, fill: '#6B7280' }}
                            axisLine={false}
                            tickLine={false}
                            tickFormatter={(val: number) =>
                              topProdMetric === 'rev'
                                ? val >= 1000000
                                  ? `${(val / 1000000).toFixed(1)}jt`
                                  : `${Math.round(val / 1000)}rb`
                                : String(val)
                            }
                          />
                          <YAxis
                            type="category"
                            dataKey="shortName"
                            width={108}
                            tick={{ fontSize: 11, fill: '#181B1D' }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            contentStyle={{
                              borderRadius: '10px',
                              border: '1px solid #E5E7EB',
                              fontSize: '12px',
                            }}
                            formatter={(val: unknown) => [
                              topProdMetric === 'qty'
                                ? `${Number(val) || 0} cup`
                                : formatIDR(Number(val) || 0),
                              topProdMetric === 'qty' ? 'Terjual' : 'Omzet',
                            ]}
                            labelFormatter={(_, payload) => {
                              const row = payload?.[0]?.payload as
                                | { name?: string; qty?: number; rev?: number }
                                | undefined;
                              return row
                                ? `${row.name} (${row.qty}x · ${formatIDR(row.rev || 0)})`
                                : '';
                            }}
                          />
                          <Bar
                            dataKey={topProdMetric}
                            radius={[0, 6, 6, 0]}
                            barSize={22}
                          >
                            {topProductsChart.map((_, idx) => (
                              <Cell
                                key={idx}
                                fill={idx === 0 ? '#E85B19' : idx === 1 ? '#181B1D' : '#2E5A40'}
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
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
                              <span className="font-semibold text-[#181B1D]">
                                {idx + 1}. {tp.name}
                              </span>
                              <span className="font-mono text-neutral-600 tabular-nums">
                                {tp.qty} cup · {formatIDR(tp.rev)}
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-neutral-100 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#181B1D]"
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
                      className="text-xs font-semibold text-[#181B1D] underline cursor-pointer bg-transparent border-0 p-0"
                    >
                      Kelola Gudang →
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-2.5 rounded-lg bg-[#F7F6F2] border border-neutral-200">
                      <div className="text-lg font-bold tabular-nums text-[#181B1D]">
                        {warehouseItems.length}
                      </div>
                      <div className="text-[11px] text-neutral-500">Bahan Gudang</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#F7F6F2] border border-neutral-200">
                      <div className="text-lg font-bold tabular-nums text-[#E85B19]">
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

              {/* Action-First Owner Brief (replaces duplicated full live order table) */}
              <div className="bg-white border border-[#181B1D]/10 rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-bold text-base m-0 text-[#181B1D]">Perlu Keputusan Anda</h2>
                    <p className="text-xs text-neutral-500 m-0 mt-0.5">
                      Ringkasan hal mendesak hari ini — klik langsung untuk menyelesaikan.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {isManagerOrOwner && (
                      <button
                        type="button"
                        onClick={() => void openReadinessModal(storeConfig.isOpen ? 'close' : 'open')}
                        className="min-h-[38px] px-3 py-2 rounded-lg border border-[#181B1D]/20 bg-white hover:bg-[#F7F6F2] text-[#181B1D] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        <span>Checklist {storeConfig.isOpen ? 'Tutup' : 'Buka'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setTab('orders')}
                      className="min-h-[38px] px-3.5 py-2 rounded-lg bg-[#181B1D] text-[#F7F6F2] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#233D2B]"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      <span>Buka Dapur &amp; Bar ({metrics.activeQueue})</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                  <button
                    type="button"
                    onClick={() => setTab('pos')}
                    className="text-left p-3.5 rounded-xl border border-[#181B1D]/10 bg-[#F7F6F2]/70 hover:bg-[#F7F6F2] transition-colors cursor-pointer space-y-1"
                  >
                    <div className="text-xs font-medium text-neutral-600">Order Web / QR</div>
                    <div className="text-xl font-bold tabular-nums text-[#181B1D]">
                      {metrics.pendingPosGate}
                    </div>
                    <div className="text-xs font-semibold text-[#C2410C]">
                      {metrics.pendingPosGate > 0 ? 'Tarik ke Kasir →' : 'Semua aman'}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTab('warehouse')}
                    className="text-left p-3.5 rounded-xl border border-[#181B1D]/10 bg-[#F7F6F2]/70 hover:bg-[#F7F6F2] transition-colors cursor-pointer space-y-1"
                  >
                    <div className="text-xs font-medium text-neutral-600">Bahan Menipis</div>
                    <div className="text-xl font-bold tabular-nums text-[#181B1D]">
                      {metrics.lowStockWarehouse.length}
                    </div>
                    <div className="text-xs font-semibold text-[#C2410C]">
                      {metrics.lowStockWarehouse.length > 0 ? 'Cek Gudang →' : 'Stok aman'}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTab('service')}
                    className="text-left p-3.5 rounded-xl border border-[#181B1D]/10 bg-[#F7F6F2]/70 hover:bg-[#F7F6F2] transition-colors cursor-pointer space-y-1"
                  >
                    <div className="text-xs font-medium text-neutral-600">Panggilan Meja</div>
                    <div className="text-xl font-bold tabular-nums text-[#181B1D]">
                      {pendingServiceCount}
                    </div>
                    <div className="text-xs font-semibold text-[#C2410C]">
                      {pendingServiceCount > 0 ? 'Tangani Meja →' : 'Tidak ada antrean'}
                    </div>
                  </button>

                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => navigateTab('staff')}
                      className="text-left p-3.5 rounded-xl border border-[#181B1D]/10 bg-[#F7F6F2]/70 hover:bg-[#F7F6F2] transition-colors cursor-pointer space-y-1"
                    >
                      <div className="text-xs font-medium text-neutral-600">Pengajuan Staf</div>
                      <div className="text-xl font-bold tabular-nums text-[#181B1D]">
                        {pendingStaffCount}
                      </div>
                      <div className="text-xs font-semibold text-[#C2410C]">
                        {pendingStaffCount > 0 ? 'Tinjau Approval →' : 'Semua terverifikasi'}
                      </div>
                    </button>
                  )}
                </div>
              </div>
            </>
          )}

          {/* ================= GROWTH FLYWHEEL & LOYALTY TAB ================= */}
          {tab === 'growth' && isManagerOrOwner && (
            <GrowthFlywheelTab
              staffEmail={activeStaffEmail}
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

          {/* ================= KNOWLEDGE BASE & AI Q&A TAB ================= */}
          {tab === 'knowledge' && (
            <KnowledgeBaseTab
              effectiveRole={effectiveRole}
              staffEmail={activeStaffEmail}
              onToast={showToast}
            />
          )}

          {/* ================= PLATFORM SUPERADMIN CONTROL CENTER ================= */}
          {tab === 'platform' && (
            <PlatformControlTab
              effectiveRole={effectiveRole}
              resolveBearer={resolvePortalBearer}
              onToast={showToast}
            />
          )}

          {/* ================= KOJI R&D — PRODUCT DEVELOPMENT STUDIO ================= */}
          {tab === 'rnd' && (
            <KojiRndStudioTab
              effectiveRole={effectiveRole}
              resolveBearer={resolvePortalBearer}
              onToast={showToast}
            />
          )}

          {/* ================= DYNAMIC NAVIGATION & FORM BUILDERS ================= */}
          {tab === 'builders' && (
            <DynamicBuildersTab
              effectiveRole={effectiveRole}
              resolveBearer={resolvePortalBearer}
              onToast={showToast}
            />
          )}

          {/* ================= POS KASIR CONSOLE TAB ================= */}
          {tab === 'pos' && (
            <div className="space-y-3">
              <ShiftRegisterPanel
                compact
                resolveBearer={resolvePortalBearer}
                refreshKey={serverSummaryKey}
                canManage={isManagerOrOwner || effectiveRole === 'kasir'}
                onToast={showToast}
              />
              <PosConsole
              userUid={activeStaffUid}
              staffEmail={activeStaffEmail}
              staffName={activeStaffName}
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
              useServerOps={!hasFirebaseStaffSession}
              portalToken={portalToken}
              canRefund={isManagerOrOwner}
              onServerOrderMutated={(updated) => {
                if (updated) {
                  setOrders((prev) => {
                    const exists = prev.some((item) => item.id === updated.id);
                    return exists
                      ? prev.map((item) => (item.id === updated.id ? updated : item))
                      : [updated, ...prev];
                  });
                }
                setServerSummaryKey((k) => k + 1);
              }}
              onToast={showToast}
              />
            </div>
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
              focusMode={focusMode}
              onToggleFocusMode={() => setFocusMode((v) => !v)}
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
                                ? 'bg-[#181B1D] text-[#F7F6F2] border-[#181B1D]'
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
                          className="pl-8 pr-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs w-52 focus:outline-none focus:border-[#181B1D]"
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
                                  <div className="text-[11px] font-semibold text-[#181B1D] mt-0.5">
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
                                      .map((it) => `${it.qty}× ${it.name}${it.variant ? ` (${it.variant})` : ''}`)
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
                                    <span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded border ${paySt.cls}`}>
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
                                      className="px-2.5 py-1.5 rounded-lg bg-[#E85B19] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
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
                                  <div className="text-[11px] font-mono text-neutral-500">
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

          {/* ================= PRODUCTS, REAL-TIME STOCK & OPTION GROUPS TAB ================= */}
          {tab === 'products' && (
            <div className="space-y-4">
              {/* Sub-tab Switcher: Menu & Stok vs Grup Opsi / Modifier */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-neutral-200 rounded-xl p-1.5">
                <div className="flex items-center gap-1.5 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setProductsSubTab('menu')}
                    className={`flex-1 sm:flex-none px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      productsSubTab === 'menu'
                        ? 'bg-[#181B1D] text-[#F7F6F2]'
                        : 'text-neutral-600 hover:bg-neutral-100'
                    }`}
                  >
                    <Coffee className="w-3.5 h-3.5" />
                    <span>Daftar Menu &amp; Stok ({products.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setProductsSubTab('options')}
                    className={`flex-1 sm:flex-none px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      productsSubTab === 'options'
                        ? 'bg-[#181B1D] text-[#F7F6F2]'
                        : 'text-neutral-600 hover:bg-neutral-100'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Grup Opsi &amp; Modifier ({activeOptionGroups.length})</span>
                  </button>
                </div>
              </div>

              {productsSubTab === 'menu' && (
                <>
                  {/* Real-Time Stock Quick Summary Filters */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      {
                        id: 'all' as const,
                        label: 'Semua Menu',
                        count: products.length,
                        cls: 'border-neutral-200 bg-white text-[#181B1D]',
                      },
                      {
                        id: 'available' as const,
                        label: 'Tersedia Aktif',
                        count: products.filter((p) => p.available && p.stock > 0).length,
                        cls: 'border-emerald-200 bg-emerald-50/70 text-emerald-900',
                      },
                      {
                        id: 'low' as const,
                        label: 'Stok Menipis (<15)',
                        count: products.filter((p) => p.stock > 0 && p.stock < 15).length,
                        cls: 'border-amber-200 bg-amber-50/70 text-amber-900',
                      },
                      {
                        id: 'out' as const,
                        label: 'Habis / Nonaktif',
                        count: products.filter((p) => !p.available || p.stock === 0).length,
                        cls: 'border-red-200 bg-red-50/70 text-red-900',
                      },
                    ].map((stat) => {
                      const active = prodStockFilter === stat.id;
                      return (
                        <button
                          key={stat.id}
                          type="button"
                          onClick={() => setProdStockFilter(stat.id)}
                          className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                            stat.cls
                          } ${active ? 'ring-2 ring-[#181B1D] shadow-xs' : 'hover:opacity-90'}`}
                        >
                          <div className="text-[11px] font-mono uppercase opacity-75">
                            {stat.label}
                          </div>
                          <div className="text-xl font-bold tabular-nums mt-0.5">
                            {stat.count}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                      <div className="relative flex-1 sm:flex-none">
                        <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={prodSearch}
                          onChange={(e) => setProdSearch(e.target.value)}
                          placeholder="Cari menu atau biji kopi..."
                          className="pl-8 pr-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs w-full sm:w-56 focus:outline-none focus:border-[#181B1D]"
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
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setProductsSubTab('options')}
                          className="px-3.5 py-2 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5 text-[#E85B19]" />
                          <span>Kelola Grup Opsi</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsNewProd(true);
                            setEditingProdGroupIds([]);
                            setEditingProd({
                              id: '',
                              name: '',
                              category: 'Signature',
                              price: 25000,
                              description: '',
                              ingredients: '',
                              color: '#181B1D',
                              badge: 'New',
                              featured3D: false,
                              available: true,
                              stock: 30,
                              sortOrder: products.length + 1,
                            });
                          }}
                          className="px-4 py-2 rounded-lg bg-[#181B1D] text-[#F7F6F2] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" /> Tambah Menu Baru
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Mobile Card View (zero horizontal overflow at 390px) */}
                  <div className="grid grid-cols-1 gap-3 md:hidden">
                    {filteredProducts.map((p) => {
                      const stockVal = stockDrafts[p.id] ?? String(p.stock);
                      const attachedGroupIds = activeProductGroupMap[p.id] || [];
                      const attachedGroups = attachedGroupIds
                        .map((gid) => activeOptionGroups.find((g) => g.id === gid))
                        .filter((g): g is MenuOptionGroup => Boolean(g));
                      return (
                        <div
                          key={p.id}
                          className="bg-white border border-neutral-200 rounded-xl p-4 space-y-3"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <img
                                src={getProductImageUrl(p)}
                                alt={p.name}
                                className="w-11 h-11 rounded-lg object-contain p-0.5 shrink-0 bg-neutral-100"
                              />
                              <div className="min-w-0">
                                <div className="font-semibold text-sm text-[#181B1D] truncate">
                                  {p.name}
                                </div>
                                <div className="text-[11px] font-mono text-neutral-500">
                                  {p.category} · {formatIDR(p.price)}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                void quickUpdateProduct(
                                  p,
                                  { available: !p.available },
                                  `${p.name} ditandai ${!p.available ? 'Tersedia' : 'Habis'}.`
                                )
                              }
                              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border shrink-0 cursor-pointer ${
                                p.available
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                  : 'bg-neutral-100 border-neutral-300 text-neutral-600'
                              }`}
                            >
                              {p.available ? 'Tersedia' : 'Habis'}
                            </button>
                          </div>

                          {/* Active Option Groups Pills */}
                          <div className="flex flex-wrap items-center gap-1.5">
                            {attachedGroups.length > 0 ? (
                              attachedGroups.map((g) => (
                                <span
                                  key={g.id}
                                  className="px-2 py-0.5 rounded-md bg-[#F3ECDC] text-[#181B1D] border border-[#181B1D]/15 text-[11px] font-semibold"
                                >
                                  {g.name}
                                </span>
                              ))
                            ) : (
                              <span className="px-2 py-0.5 rounded-md bg-neutral-100 text-neutral-500 text-[11px] font-medium">
                                Tanpa Opsi Tambahan
                              </span>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-100">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  void quickUpdateProduct(
                                    p,
                                    { stock: Math.max(0, p.stock - 5) },
                                    `Stok ${p.name}: ${Math.max(0, p.stock - 5)}`
                                  )
                                }
                                className="px-2 h-8 rounded border border-neutral-200 text-[11px] font-mono hover:bg-neutral-100 cursor-pointer"
                              >
                                -5
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void quickUpdateProduct(
                                    p,
                                    { stock: Math.max(0, p.stock - 1) },
                                    `Stok ${p.name}: ${Math.max(0, p.stock - 1)}`
                                  )
                                }
                                className="w-8 h-8 rounded border border-neutral-200 text-xs font-mono hover:bg-neutral-100 cursor-pointer"
                              >
                                -1
                              </button>
                              <input
                                type="number"
                                min={0}
                                aria-label={`Stok ${p.name}`}
                                value={stockVal}
                                onChange={(e) =>
                                  setStockDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))
                                }
                                onBlur={() => {
                                  const parsed = Math.max(0, Math.round(Number(stockVal) || 0));
                                  setStockDrafts((prev) => {
                                    const next = { ...prev };
                                    delete next[p.id];
                                    return next;
                                  });
                                  if (parsed !== p.stock) {
                                    void quickUpdateProduct(
                                      p,
                                      { stock: parsed, available: parsed > 0 ? p.available : false },
                                      `Stok ${p.name} diatur ke ${parsed}.`
                                    );
                                  }
                                }}
                                className={`w-12 h-8 text-center rounded border border-neutral-200 font-mono text-xs tabular-nums font-bold ${
                                  p.stock < 15 ? 'text-[#DC2626]' : 'text-[#181B1D]'
                                }`}
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  void quickUpdateProduct(
                                    p,
                                    { stock: p.stock + 1 },
                                    `Stok ${p.name}: ${p.stock + 1}`
                                  )
                                }
                                className="w-8 h-8 rounded border border-neutral-200 text-xs font-mono hover:bg-neutral-100 cursor-pointer"
                              >
                                +1
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void quickUpdateProduct(
                                    p,
                                    { stock: p.stock + 5 },
                                    `Stok ${p.name}: ${p.stock + 5}`
                                  )
                                }
                                className="px-2 h-8 rounded border border-neutral-200 text-[11px] font-mono hover:bg-neutral-100 cursor-pointer"
                              >
                                +5
                              </button>
                            </div>

                            {isManagerOrOwner && (
                              <button
                                type="button"
                                onClick={() => {
                                  setIsNewProd(false);
                                  setEditingProdGroupIds(activeProductGroupMap[p.id] || []);
                                  setEditingProd({ ...p });
                                }}
                                className="px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-semibold hover:bg-neutral-100 cursor-pointer"
                              >
                                Edit &amp; Opsi
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Table View */}
                  <div className="hidden md:block bg-white border border-neutral-200 rounded-xl overflow-x-auto">
                    <table className="w-full min-w-[920px] text-left text-sm border-collapse">
                      <thead>
                        <tr className="border-b border-neutral-200 bg-neutral-50 text-xs font-mono uppercase text-neutral-500">
                          <th className="py-3 px-4">Produk</th>
                          <th className="py-3 px-4">Kategori</th>
                          <th className="py-3 px-4">Grup Opsi / Modifier</th>
                          <th className="py-3 px-4">Harga</th>
                          <th className="py-3 px-4">Kontrol Stok Real-Time</th>
                          <th className="py-3 px-4">Hero 3D</th>
                          <th className="py-3 px-4">Status Menu</th>
                          {isManagerOrOwner && <th className="py-3 px-4 text-right">Aksi</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200">
                        {filteredProducts.map((p) => {
                          const stockVal = stockDrafts[p.id] ?? String(p.stock);
                          const attachedGroupIds = activeProductGroupMap[p.id] || [];
                          const attachedGroups = attachedGroupIds
                            .map((gid) => activeOptionGroups.find((g) => g.id === gid))
                            .filter((g): g is MenuOptionGroup => Boolean(g));
                          return (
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
                              <td className="py-3 px-4">
                                <div className="flex flex-wrap gap-1 max-w-[200px]">
                                  {attachedGroups.length > 0 ? (
                                    attachedGroups.map((g) => (
                                      <span
                                        key={g.id}
                                        className="px-2 py-0.5 rounded bg-[#F3ECDC] text-[#181B1D] border border-[#181B1D]/15 text-[11px] font-semibold"
                                      >
                                        {g.name}
                                      </span>
                                    ))
                                  ) : (
                                    <span className="px-2 py-0.5 rounded bg-neutral-100 text-neutral-500 text-[11px] font-medium">
                                      Tanpa Opsi Tambahan
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-3 px-4 font-mono font-semibold text-xs tabular-nums">
                                {formatIDR(p.price)}
                              </td>
                              <td className="py-3 px-4">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void quickUpdateProduct(
                                        p,
                                        { stock: Math.max(0, p.stock - 5) },
                                        `Stok ${p.name}: ${Math.max(0, p.stock - 5)}`
                                      )
                                    }
                                    className="px-1.5 h-7 rounded border border-neutral-200 text-[11px] font-mono hover:bg-neutral-100 cursor-pointer"
                                  >
                                    -5
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void quickUpdateProduct(
                                        p,
                                        { stock: Math.max(0, p.stock - 1) },
                                        `Stok ${p.name}: ${Math.max(0, p.stock - 1)}`
                                      )
                                    }
                                    className="w-7 h-7 rounded border border-neutral-200 text-xs hover:bg-neutral-100 cursor-pointer"
                                  >
                                    -
                                  </button>
                                  <input
                                    type="number"
                                    min={0}
                                    aria-label={`Stok ${p.name}`}
                                    value={stockVal}
                                    onChange={(e) =>
                                      setStockDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))
                                    }
                                    onBlur={() => {
                                      const parsed = Math.max(0, Math.round(Number(stockVal) || 0));
                                      setStockDrafts((prev) => {
                                        const next = { ...prev };
                                        delete next[p.id];
                                        return next;
                                      });
                                      if (parsed !== p.stock) {
                                        void quickUpdateProduct(
                                          p,
                                          { stock: parsed, available: parsed > 0 ? p.available : false },
                                          `Stok ${p.name} diperbarui ke ${parsed}.`
                                        );
                                      }
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        (e.target as HTMLInputElement).blur();
                                      }
                                    }}
                                    className={`w-12 h-7 text-center rounded border border-neutral-200 font-mono text-xs tabular-nums font-semibold ${
                                      p.stock < 15 ? 'text-[#DC2626]' : ''
                                    }`}
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void quickUpdateProduct(
                                        p,
                                        { stock: p.stock + 1 },
                                        `Stok ${p.name}: ${p.stock + 1}`
                                      )
                                    }
                                    className="w-7 h-7 rounded border border-neutral-200 text-xs hover:bg-neutral-100 cursor-pointer"
                                  >
                                    +
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void quickUpdateProduct(
                                        p,
                                        { stock: p.stock + 5 },
                                        `Stok ${p.name}: ${p.stock + 5}`
                                      )
                                    }
                                    className="px-1.5 h-7 rounded border border-neutral-200 text-[11px] font-mono hover:bg-neutral-100 cursor-pointer"
                                  >
                                    +5
                                  </button>
                                  {p.stock === 0 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void quickUpdateProduct(
                                          p,
                                          { stock: 20, available: true },
                                          `${p.name} di-restock +20 & Tersedia.`
                                        )
                                      }
                                      className="ml-1 px-2 h-7 rounded bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer whitespace-nowrap"
                                    >
                                      Restock +20
                                    </button>
                                  )}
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
                                  onClick={() =>
                                    void quickUpdateProduct(
                                      p,
                                      { available: !p.available },
                                      `${p.name} ditandai ${!p.available ? 'Tersedia' : 'Habis'}.`
                                    )
                                  }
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
                                        setEditingProdGroupIds(activeProductGroupMap[p.id] || []);
                                        setEditingProd({ ...p });
                                      }}
                                      className="px-2.5 py-1 rounded border border-neutral-200 text-xs font-medium hover:bg-neutral-100 cursor-pointer"
                                    >
                                      Edit &amp; Opsi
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
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {productsSubTab === 'options' && (
                <div className="space-y-4">
                  {/* Option Groups KPI Summary */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3.5 rounded-xl border border-neutral-200 bg-white">
                      <div className="text-[11px] font-mono uppercase text-neutral-500">
                        Total Grup Opsi
                      </div>
                      <div className="text-xl font-bold tabular-nums text-[#181B1D] mt-0.5">
                        {activeOptionGroups.length}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-xl border border-neutral-200 bg-white">
                      <div className="text-[11px] font-mono uppercase text-neutral-500">
                        Total Pilihan Item
                      </div>
                      <div className="text-xl font-bold tabular-nums text-[#181B1D] mt-0.5">
                        {activeOptionGroups.reduce((sum, g) => sum + g.options.length, 0)}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/70">
                      <div className="text-[11px] font-mono uppercase text-emerald-900/75">
                        Menu Pakai Opsi
                      </div>
                      <div className="text-xl font-bold tabular-nums text-emerald-900 mt-0.5">
                        {
                          products.filter(
                            (p) => (activeProductGroupMap[p.id] || []).length > 0
                          ).length
                        }
                      </div>
                    </div>
                    <div className="p-3.5 rounded-xl border border-neutral-200 bg-neutral-50">
                      <div className="text-[11px] font-mono uppercase text-neutral-600">
                        Menu Tanpa Opsi (0)
                      </div>
                      <div className="text-xl font-bold tabular-nums text-neutral-800 mt-0.5">
                        {
                          products.filter(
                            (p) => (activeProductGroupMap[p.id] || []).length === 0
                          ).length
                        }
                      </div>
                    </div>
                  </div>

                  {/* Toolbar */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="relative flex-1 sm:flex-none">
                      <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={optionGroupSearch}
                        onChange={(e) => setOptionGroupSearch(e.target.value)}
                        placeholder="Cari grup opsi (mis. Level Pedas, Es, Topping)..."
                        className="pl-8 pr-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs w-full sm:w-72 focus:outline-none focus:border-[#181B1D]"
                      />
                    </div>
                    {isManagerOrOwner && (
                      <button
                        type="button"
                        onClick={openCreateOptionGroupModal}
                        className="px-4 py-2 rounded-lg bg-[#181B1D] text-[#F7F6F2] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" /> Buat Grup Opsi Baru
                      </button>
                    )}
                  </div>

                  {/* Option Groups List */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                    {activeOptionGroups
                      .filter((g) => {
                        const q = optionGroupSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          g.name.toLowerCase().includes(q) ||
                          g.options.some((o) => o.label.toLowerCase().includes(q))
                        );
                      })
                      .map((group) => {
                        const linkedProds = products.filter((p) =>
                          (activeProductGroupMap[p.id] || []).includes(group.id)
                        );
                        return (
                          <div
                            key={group.id}
                            className="bg-white border border-neutral-200 rounded-xl p-4 space-y-3 flex flex-col justify-between"
                          >
                            <div className="space-y-2.5">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <h4 className="font-bold text-sm text-[#181B1D] truncate">
                                    {group.name}
                                  </h4>
                                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                    <span className="px-2 py-0.5 rounded bg-neutral-100 text-neutral-700 text-[11px] font-semibold">
                                      {group.selectionType === 'single'
                                        ? 'Single (Pilih 1)'
                                        : 'Multiple (Pilih >1)'}
                                    </span>
                                    <span
                                      className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                                        group.required
                                          ? 'bg-amber-100 text-amber-900'
                                          : 'bg-neutral-100 text-neutral-600'
                                      }`}
                                    >
                                      {group.required ? 'Wajib Dipilih' : 'Opsional'}
                                    </span>
                                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 text-[11px] font-semibold">
                                      Dipakai {linkedProds.length} menu
                                    </span>
                                  </div>
                                </div>

                                {isManagerOrOwner && (
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => openEditOptionGroupModal(group)}
                                      className="px-2.5 py-1 rounded-lg border border-neutral-200 text-xs font-semibold hover:bg-neutral-100 cursor-pointer"
                                    >
                                      Edit
                                    </button>
                                    {confirmDeleteOptionGroupId === group.id ? (
                                      <button
                                        type="button"
                                        onClick={() => void handleDeleteOptionGroupConfirm(group.id)}
                                        className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                                      >
                                        Hapus!
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteOptionGroupId(group.id)}
                                        className="p-1.5 rounded-lg text-red-700 hover:bg-red-50 cursor-pointer"
                                        aria-label={`Hapus grup ${group.name}`}
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>

                              {/* Options list */}
                              <div className="flex flex-wrap gap-1.5">
                                {group.options.map((opt) => (
                                  <span
                                    key={opt.id}
                                    className="px-2.5 py-1 rounded-lg bg-neutral-50 border border-neutral-200 text-[11px] font-medium text-[#181B1D] inline-flex items-center gap-1"
                                  >
                                    <span>{opt.label}</span>
                                    {opt.priceDelta !== 0 && (
                                      <span className="font-mono text-[11px] text-[#E85B19] font-bold">
                                        {opt.priceDelta > 0
                                          ? `+${formatIDR(opt.priceDelta)}`
                                          : formatIDR(opt.priceDelta)}
                                      </span>
                                    )}
                                  </span>
                                ))}
                              </div>
                            </div>

                            {/* Linked Menus Preview */}
                            <div className="pt-2.5 border-t border-neutral-100">
                              <p className="text-[11px] font-mono uppercase text-neutral-500 mb-1.5">
                                Menu Terpasang ({linkedProds.length})
                              </p>
                              {linkedProds.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {linkedProds.slice(0, 6).map((lp) => (
                                    <span
                                      key={lp.id}
                                      className="px-2 py-0.5 rounded bg-[#F7F6F2] border border-neutral-200 text-[11px] font-medium text-neutral-700"
                                    >
                                      {lp.name}
                                    </span>
                                  ))}
                                  {linkedProds.length > 6 && (
                                    <span className="px-2 py-0.5 rounded bg-neutral-100 text-[11px] font-semibold text-neutral-600">
                                      +{linkedProds.length - 6} menu lain
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <p className="text-[11px] text-neutral-400 italic m-0">
                                  Belum dipasang ke menu mana pun.
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                  </div>

                  {/* Products with 0 Option Groups */}
                  <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-xs sm:text-sm text-[#181B1D] m-0">
                          Menu Tanpa Opsi Tambahan (0 Grup Opsi)
                        </h4>
                        <p className="text-[11px] text-neutral-500 m-0 mt-0.5">
                          Item di bawah tampil langsung dengan jumlah &amp; catatan tanpa pilihan modifier saat dipesan customer.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {products
                        .filter((p) => (activeProductGroupMap[p.id] || []).length === 0)
                        .map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            disabled={!isManagerOrOwner}
                            onClick={() => {
                              setIsNewProd(false);
                              setEditingProdGroupIds([]);
                              setEditingProd({ ...p });
                            }}
                            className="px-2.5 py-1 rounded-lg bg-neutral-100 hover:bg-[#F3ECDC] border border-neutral-200 text-[11px] font-medium text-[#181B1D] inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-default"
                          >
                            <span>{p.name}</span>
                            <span className="text-[11px] text-neutral-500">({p.category})</span>
                          </button>
                        ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================= WAREHOUSE & RECIPE BOM TAB ================= */}
          {tab === 'warehouse' && (
            <WarehouseRecipeTab
              staffEmail={activeStaffEmail}
              isManagerOrOwner={isManagerOrOwner}
              products={products}
              warehouseItems={warehouseItems}
              recipes={recipes}
              inventoryLogs={inventoryLogs}
              storeName={storeConfig.storeName}
              resolveBearer={resolvePortalBearer}
              onRefreshErp={() => {
                void refreshErpState();
              }}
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
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-sm">{m.name}</span>
                            <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#181B1D] text-[#F7F6F2]">
                              {m.memberCode}
                            </span>
                            <span className="text-xs font-semibold text-[#E85B19]">
                              {m.tier}
                            </span>
                            {m.googleVerified ? (
                              <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                                Google Verified
                              </span>
                            ) : (
                              <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                                Belum Tertaut Google
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-neutral-500 mt-0.5">
                            {m.phone || '—'} · {m.email || 'Walk-in Member'} · {m.totalOrders} order ({formatIDR(m.totalSpent)})
                          </div>
                          {m.hasPendingGoogleLink && (
                            <div className="mt-2 inline-flex flex-wrap items-center gap-2 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                              <span>
                                Permintaan tautan Google:{' '}
                                <strong className="font-mono">{m.pendingGoogleLinkEmail || 'Email Google'}</strong>
                              </span>
                              {isManagerOrOwner && (
                                <span className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleApproveMemberLink(m)}
                                    className="px-2 py-0.5 rounded bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                                  >
                                    Setujui
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRejectMemberLink(m)}
                                    className="px-2 py-0.5 rounded border border-red-300 text-red-700 bg-white text-[11px] font-semibold cursor-pointer"
                                  >
                                    Tolak
                                  </button>
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-sm tabular-nums mr-2">
                            {m.points} pts
                          </span>
                          {(isManagerOrOwner || effectiveRole === 'kasir') && (
                            <>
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
                                className="px-2.5 py-1 rounded bg-[#181B1D] text-[#F7F6F2] text-xs font-semibold cursor-pointer"
                              >
                                +10
                              </button>
                            </>
                          )}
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
                  Member baru langsung mendapat 10 poin sambutan Koji People. Untuk login mandiri online, member tetap wajib menautkan Akun Google terverifikasi.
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
                  className="w-full py-2.5 rounded-lg bg-[#181B1D] text-[#F7F6F2] text-sm font-semibold cursor-pointer"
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
                  <div className="text-xs font-mono text-[#181B1D] font-bold flex items-center gap-1">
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
                  className="px-4 py-2 rounded-lg bg-[#181B1D] text-[#F7F6F2] text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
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
                          <div className="text-[11px] font-mono text-neutral-400 truncate">
                            /?meja={tbl.tableCode}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <button
                              type="button"
                              onClick={() => setPrintModal({ open: true, tableId: tbl.id })}
                              className="px-2.5 py-1 rounded bg-[#181B1D] text-[#F7F6F2] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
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
                        className="bg-[#F7F6F2] border-2 border-[#E85B19] rounded-xl p-5 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <h2 className="font-bold text-sm m-0 text-[#181B1D]">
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
                          className="w-full py-2 rounded-lg bg-[#E85B19] text-white text-xs font-bold cursor-pointer"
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
                        className="w-full py-2.5 rounded-lg bg-[#181B1D] text-[#F7F6F2] text-sm font-semibold cursor-pointer"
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
                          <div className="text-[11px] font-mono text-neutral-400 truncate">
                            /?{params.toString()}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <button
                              type="button"
                              onClick={() =>
                                setPrintModal({ open: true, tableId: null, entryId: ent.id })
                              }
                              className="px-2.5 py-1 rounded bg-[#181B1D] text-[#F7F6F2] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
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
                        className="bg-[#F7F6F2] border-2 border-[#E85B19] rounded-xl p-5 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <h2 className="font-bold text-sm m-0 text-[#181B1D]">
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
                          className="w-full py-2 rounded-lg bg-[#E85B19] text-white text-xs font-bold cursor-pointer"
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
                        className="w-full py-2.5 rounded-lg bg-[#181B1D] text-[#F7F6F2] text-sm font-semibold cursor-pointer"
                      >
                        Generate QR Venue
                      </button>
                    </form>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= ATTENDANCE 2-SESSION PHOTO + RADIUS TAB ================= */}
          {tab === 'attendance' && (
            <AttendanceTab
              userUid={activeStaffUid}
              staffEmail={activeStaffEmail}
              staffName={activeStaffName}
              staffRole={effectiveRole}
              isManagerOrOwner={isManagerOrOwner}
              storeConfig={storeConfig}
              attendanceRecords={attendanceRecords}
              shifts={erpState?.shiftSchedules || []}
              useServerOps={!hasFirebaseStaffSession}
              resolveBearer={resolvePortalBearer}
              onRecordAdded={(rec) =>
                setAttendanceRecords((prev) => [rec, ...prev.filter((p) => p.id !== rec.id)])
              }
              onRecordUpdated={(rec) =>
                setAttendanceRecords((prev) => prev.map((p) => (p.id === rec.id ? rec : p)))
              }
              onIssueCreated={(issue) =>
                setOutletIssues((prev) => [issue as unknown as OutletIssue, ...prev])
              }
              onOpenChecklists={() => setTab('checklists')}
              onToast={showToast}
            />
          )}

          {/* ================= JOBDESK CHECKLIST & MAINTENANCE TAB ================= */}
          {tab === 'checklists' && (
            <ChecklistJobdeskTab
              staffName={activeStaffName}
              staffRole={effectiveRole}
              isManagerOrOwner={isManagerOrOwner}
              templates={jobdeskTemplates}
              submissions={jobdeskSubmissions}
              issues={outletIssues}
              resolveBearer={resolvePortalBearer}
              onTemplatesChange={(next) => setJobdeskTemplates(next)}
              onSubmissionAdded={(sub) =>
                setJobdeskSubmissions((prev) => [sub, ...prev.filter((p) => p.id !== sub.id)])
              }
              onSubmissionUpdated={(sub) =>
                setJobdeskSubmissions((prev) => prev.map((p) => (p.id === sub.id ? sub : p)))
              }
              onIssueAdded={(issue) =>
                setOutletIssues((prev) => [issue, ...prev.filter((p) => p.id !== issue.id)])
              }
              onIssueUpdated={(issue) =>
                setOutletIssues((prev) => prev.map((p) => (p.id === issue.id ? issue : p)))
              }
              onToast={showToast}
            />
          )}

          {/* ================= SHIFT SCHEDULE TAB ================= */}
          {tab === 'shifts' && (
            <ShiftScheduleTab
              shifts={erpState?.shiftSchedules || []}
              staffOptions={staffDirectory.map((a) => ({ id: a.id, name: a.name, role: a.role }))}
              isManagerOrOwner={isManagerOrOwner}
              storeName={storeConfig.storeName || 'Koji Space'}
              resolveBearer={resolvePortalBearer}
              onRefresh={() => {
                void refreshErpState();
              }}
              onToast={showToast}
            />
          )}

          {/* ================= DISCIPLINE SCORE TAB ================= */}
          {tab === 'discipline' && canFinance && (
            <DisciplineScoreTab
              attendanceRecords={attendanceRecords}
              jobdeskSubmissions={jobdeskSubmissions}
              shifts={erpState?.shiftSchedules || []}
            />
          )}

          {/* ================= WARNING LETTERS (SP CRUD + WA + PDF) ================= */}
          {tab === 'warning_letters' && canFinance && (
            <WarningLettersTab
              letters={erpState?.warningLetters || []}
              templates={erpState?.spTemplates || []}
              profiles={erpState?.employeeProfiles || []}
              staffOptions={staffDirectory.map((a) => ({ id: a.id, name: a.name, role: a.role }))}
              storeName={storeConfig.storeName || 'Koji Space'}
              storeAddress={storeConfig.address || ''}
              whatsappConfigured={Boolean(erpState?.automationConfig?.whatsappApiUrl && erpState?.automationConfig?.hasWhatsappApiKey)}
              isManagerOrOwner={isManagerOrOwner}
              resolveBearer={resolvePortalBearer}
              onRefresh={() => {
                void refreshErpState();
              }}
              onToast={showToast}
            />
          )}

          {/* ================= PAYROLL & EMPLOYEE PROFILES TAB ================= */}
          {tab === 'payroll' && canFinance && (
            <div className="space-y-6">
              <EmployeeProfilesPanel
                profiles={erpState?.employeeProfiles || []}
                staffOptions={staffDirectory.map((a) => ({ id: a.id, name: a.name, role: a.role }))}
                resolveBearer={resolvePortalBearer}
                onRefresh={() => {
                  void refreshErpState();
                }}
                onToast={showToast}
              />
              <PayrollTab
                slips={erpState?.payrollSlips || []}
                profiles={erpState?.employeeProfiles || []}
                staffOptions={staffDirectory.map((a) => ({ id: a.id, name: a.name, role: a.role }))}
                attendanceRecords={attendanceRecords}
                jobdeskSubmissions={jobdeskSubmissions}
                shifts={erpState?.shiftSchedules || []}
                storeName={storeConfig.storeName || 'Koji Space'}
                isManagerOrOwner={isManagerOrOwner}
                canManageFinance={canFinance}
                resolveBearer={resolvePortalBearer}
                onRefresh={() => {
                  void refreshErpState();
                }}
                onToast={showToast}
              />
            </div>
          )}

          {/* ================= DAILY STOCK CHECK (WEIGHING + PHOTO) ================= */}
          {tab === 'stock_check' && (
            <DailyStockCheckTab
              warehouseItems={warehouseItems}
              checks={erpState?.dailyStockChecks || []}
              resolveBearer={resolvePortalBearer}
              onRefresh={() => {
                void refreshErpState();
              }}
              onToast={showToast}
            />
          )}

          {/* ================= MANAGEMENT BLIND AUDIT ================= */}
          {tab === 'stock_audit' && isManagerOrOwner && (
            <ManagementAuditTab
              warehouseItems={warehouseItems}
              checks={erpState?.dailyStockChecks || []}
              audits={erpState?.managementAudits || []}
              resolveBearer={resolvePortalBearer}
              onRefresh={() => {
                void refreshErpState();
              }}
              onToast={showToast}
            />
          )}

          {/* ================= CENTRAL WAREHOUSE & TRANSFERS ================= */}
          {tab === 'central_warehouse' && canWarehouse && (
            <CentralWarehouseTab
              items={erpState?.centralWarehouseItems || []}
              transfers={erpState?.stockTransfers || []}
              isWarehouseManager={canWarehouse}
              resolveBearer={resolvePortalBearer}
              onRefresh={() => {
                void refreshErpState();
              }}
              onToast={showToast}
            />
          )}

          {/* ================= SUPPLIER MANAGEMENT ================= */}
          {tab === 'suppliers' && canWarehouse && (
            <SuppliersTab
              suppliers={erpState?.suppliers || []}
              resolveBearer={resolvePortalBearer}
              onRefresh={() => {
                void refreshErpState();
              }}
              onToast={showToast}
            />
          )}

          {/* ================= PURCHASE ORDER ================= */}
          {tab === 'procurement' && canWarehouse && (
            <PurchaseOrderTab
              pos={erpState?.purchaseOrders || []}
              suppliers={erpState?.suppliers || []}
              isManagerOrOwner={isManagerOrOwner}
              canFinance={canFinance}
              resolveBearer={resolvePortalBearer}
              onRefresh={() => {
                void refreshErpState();
              }}
              onToast={showToast}
            />
          )}

          {/* ================= CASHBOOK (IMMUTABLE + REVERSAL) ================= */}
          {tab === 'cashbook' && canFinance && (
            <CashbookTab
              entries={erpState?.cashbookEntries || []}
              cashBalance={erpState?.cashBalance || 0}
              isManagerOrOwner={isManagerOrOwner}
              resolveBearer={resolvePortalBearer}
              onRefresh={() => {
                void refreshErpState();
              }}
              onToast={showToast}
            />
          )}

          {/* ================= REPORTS ================= */}
          {tab === 'reports' && canFinance && (
            <ReportsTab
              storeName={storeConfig.storeName}
              orders={orders}
              totalSales={metrics.revenue}
              totalCogs={metrics.totalCogs}
              cashbook={erpState?.cashbookEntries || []}
              purchaseOrders={erpState?.purchaseOrders || []}
              payrollSlips={erpState?.payrollSlips || []}
              cashBalance={erpState?.cashBalance || 0}
              onToast={showToast}
            />
          )}

          {/* ================= PENGATURAN TERPUSAT (STRICT OWNER-ONLY, 6 TABS) ================= */}
          {tab === 'settings' && isOwner && (
            <div className="space-y-4">
              {/* Sub-tab navigation */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5 border-b border-neutral-200">
                {(
                  [
                    { id: 'general', label: 'Umum & Toko', icon: <Store className="w-3.5 h-3.5" /> },
                    {
                      id: 'users',
                      label: 'User & Role Management',
                      icon: <UserCog className="w-3.5 h-3.5" />,
                      badge: pendingStaffCount,
                    },
                    {
                      id: 'payment',
                      label: 'Pembayaran & Delivery',
                      icon: <CreditCard className="w-3.5 h-3.5" />,
                    },
                    {
                      id: 'automation',
                      label: 'Notifikasi & Automation',
                      icon: <Bell className="w-3.5 h-3.5" />,
                    },
                    ...(canAccessCms
                      ? [
                          {
                            id: 'cms' as SettingsSubTab,
                            label: 'CMS & Aset',
                            icon: <LayoutGrid className="w-3.5 h-3.5" />,
                          },
                        ]
                      : []),
                    {
                      id: 'backup',
                      label: 'Backup & Restore',
                      icon: <ShieldCheck className="w-3.5 h-3.5" />,
                    },
                  ] as { id: SettingsSubTab; label: string; icon: React.ReactNode; badge?: number }[]
                ).map((item) => {
                  const active = settingsSubTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSettingsSubTab(item.id)}
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#181B1D] text-[#F7F6F2]'
                          : 'text-neutral-600 hover:bg-neutral-200/60 hover:text-[#181B1D]'
                      }`}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                      {item.badge !== undefined && item.badge > 0 && (
                        <span
                          className={`font-mono text-[11px] tabular-nums px-1.5 py-0.5 rounded-md leading-none ${
                            active ? 'bg-[#E85B19] text-white' : 'bg-[#E85B19]/15 text-[#E85B19]'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* 1. UMUM & TOKO */}
              {settingsSubTab === 'general' && (
                <form
                  onSubmit={saveStoreConfig}
                  className="bg-white border border-neutral-200 rounded-xl p-5 space-y-5 max-w-4xl"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-3">
                    <div>
                      <h2 className="font-bold text-base m-0">Identitas Toko, Wi-Fi Tamu &amp; GPS Absensi</h2>
                      <p className="text-xs text-neutral-500 m-0 mt-0.5">
                        Pengaturan dasar outlet yang aktif langsung di storefront Koji Space.
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={cfgForm.isOpen}
                          onChange={(e) => setCfgForm({ ...cfgForm, isOpen: e.target.checked })}
                          className="w-4 h-4 accent-[#181B1D]"
                        />
                        Toko Buka
                      </label>
                      <button
                        type="button"
                        onClick={() => handleSeedDefaults(false)}
                        disabled={seeding}
                        className="px-3 py-1.5 rounded-lg border border-[#181B1D]/12 bg-white hover:bg-neutral-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${seeding ? 'animate-spin' : ''}`} />
                        <span>Sinkronkan Data</span>
                      </button>
                    </div>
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
                    <label className="block text-xs font-semibold mb-1">Catatan KojiListen™ Live</label>
                    <input
                      type="text"
                      maxLength={180}
                      value={cfgForm.kojiListenNote}
                      onChange={(e) => setCfgForm({ ...cfgForm, kojiListenNote: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                    />
                  </div>

                  {/* Hero Video URLs */}
                  <div className="p-4 rounded-xl bg-[#F7F6F2] border border-neutral-200 space-y-3">
                    <div className="text-xs font-bold text-[#181B1D] flex items-center gap-1.5">
                      <Video className="w-3.5 h-3.5 text-[#E85B19]" />
                      Video Hero (Landing &amp; My Koji)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">Video Hero My Koji</label>
                        <input
                          type="url"
                          maxLength={300}
                          placeholder="https://…/hero-mykoji.mp4"
                          value={cfgForm.heroVideoUrlMyKoji || ''}
                          onChange={(e) => setCfgForm({ ...cfgForm, heroVideoUrlMyKoji: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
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
                          className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Wi-Fi Tamu & QR */}
                  <div className="p-4 rounded-xl bg-[#F7F6F2] border border-neutral-200 space-y-3">
                    <div className="text-xs font-bold text-[#181B1D] flex items-center gap-1.5">
                      <Wifi className="w-3.5 h-3.5 text-[#E85B19]" />
                      Wi-Fi Tamu &amp; QR (Popup QR)
                    </div>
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
                          placeholder="Kosongkan jika terbuka"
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
                            setCfgForm({ ...cfgForm, wifiSecurity: e.target.value as WifiSecurityType })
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
                      <label className="block text-[11px] font-semibold mb-1">Catatan Wi-Fi (untuk tamu)</label>
                      <textarea
                        rows={2}
                        maxLength={240}
                        value={cfgForm.wifiNote || ''}
                        onChange={(e) => setCfgForm({ ...cfgForm, wifiNote: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-4">
                      <div className="w-[88px] h-[88px] rounded-xl bg-white border border-neutral-300 flex items-center justify-center overflow-hidden shrink-0">
                        {cfgForm.wifiQrImageUrl ? (
                          <img src={cfgForm.wifiQrImageUrl} alt="QR Wi-Fi" className="w-full h-full object-contain" />
                        ) : (
                          <div className="flex flex-col items-center gap-1 text-neutral-400">
                            <QrCode className="w-6 h-6" />
                            <span className="text-[10px] font-semibold">Otomatis</span>
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-[200px] space-y-1.5">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#181B1D] text-[#F7F6F2] text-xs font-semibold cursor-pointer">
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
                            Hapus QR
                          </button>
                        )}
                        <p className="text-[11px] text-neutral-500 m-0">
                          PNG/JPG/WEBP maks. 8 MB. Kosongkan untuk QR otomatis.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Outlet GPS & Geofence */}
                  <div className="p-4 rounded-xl bg-[#F7F6F2] border border-neutral-200 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-[#181B1D] flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#E85B19]" />
                          Koordinat GPS Outlet &amp; Radius Absensi
                        </div>
                        <p className="text-[11px] text-neutral-500 m-0 mt-0.5">
                          Absensi di luar radius akan ditandai otomatis.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={gpsCapturing}
                        onClick={handleCaptureStoreGps}
                        className="px-3 py-1.5 rounded-lg bg-[#181B1D] text-[#F7F6F2] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <LocateFixed className="w-3.5 h-3.5" />
                        {gpsCapturing ? 'Mengambil GPS...' : 'Ambil Lokasi GPS Saat Ini'}
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">Latitude</label>
                        <input
                          type="number"
                          step="any"
                          value={cfgForm.storeLat ?? STORE_INFO.lat}
                          onChange={(e) => setCfgForm({ ...cfgForm, storeLat: Number(e.target.value) })}
                          className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">Longitude</label>
                        <input
                          type="number"
                          step="any"
                          value={cfgForm.storeLng ?? STORE_INFO.lng}
                          onChange={(e) => setCfgForm({ ...cfgForm, storeLng: Number(e.target.value) })}
                          className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">Radius (meter)</label>
                        <input
                          type="number"
                          min={20}
                          max={5000}
                          value={cfgForm.attendanceRadiusMeters ?? 150}
                          onChange={(e) =>
                            setCfgForm({ ...cfgForm, attendanceRadiusMeters: Number(e.target.value) || 150 })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingCfg}
                    className="px-5 py-2.5 rounded-lg bg-[#181B1D] text-[#F7F6F2] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-4 h-4" />
                    {savingCfg ? 'Menyimpan...' : 'Simpan Pengaturan'}
                  </button>
                </form>
              )}

              {/* 2. USER & ROLE MANAGEMENT */}
              {settingsSubTab === 'users' && (
                <StaffManagementTab
                  portalAccounts={portalAccounts}
                  loadingPortalAccounts={loadingPortalAccounts}
                  portalActionBusyId={portalActionBusyId}
                  approvalDrafts={approvalDrafts}
                  setApprovalDrafts={setApprovalDrafts}
                  rejectingStaffId={rejectingStaffId}
                  setRejectingStaffId={setRejectingStaffId}
                  rejectReason={rejectReason}
                  setRejectReason={setRejectReason}
                  isOwner={isOwner}
                  admins={admins}
                  activeStaffUid={activeStaffUid}
                  onRefresh={() => void refreshPortalAccounts(false)}
                  onApprove={(acc) => void handleApprovePortalAccount(acc)}
                  onReject={(acc) => void handleRejectPortalAccount(acc)}
                  onTogglePortalActive={(acc) => void handleTogglePortalAccountActive(acc)}
                  onDeletePortalAccount={(acc) => void handleDeletePortalAccount(acc)}
                  onUpdateRole={(acc, nextRole) => handleUpdatePortalRole(acc, nextRole)}
                  onResetStaffPassword={(acc, newPassword) => handleResetPortalPassword(acc, newPassword)}
                  onToggleStaffActive={handleToggleStaffActive}
                  onDeleteStaff={handleDeleteStaff}
                  newStaffUid={newStaffUid}
                  setNewStaffUid={setNewStaffUid}
                  newStaffName={newStaffName}
                  setNewStaffName={setNewStaffName}
                  newStaffArea={newStaffArea}
                  setNewStaffArea={setNewStaffArea}
                  newStaffEmail={newStaffEmail}
                  setNewStaffEmail={setNewStaffEmail}
                  newStaffRole={newStaffRole}
                  setNewStaffRole={setNewStaffRole}
                  onAddStaff={handleAddStaff}
                  activeStaffEmail={activeStaffEmail}
                  onChangePassword={async (currentPassword, newPassword) => {
                    const bearer = await resolvePortalBearer();
                    const msg = await changeStaffPortalPassword(bearer, {
                      currentPassword,
                      newPassword,
                    });
                    showToast(msg);
                  }}
                />
              )}

              {/* 3. PEMBAYARAN & DELIVERY */}
              {settingsSubTab === 'payment' && (
                <form
                  onSubmit={saveStoreConfig}
                  className="bg-white border border-neutral-200 rounded-xl p-5 space-y-5 max-w-4xl"
                >
                  <div className="border-b border-neutral-200 pb-3">
                    <h2 className="font-bold text-base m-0">Pembayaran, Promo &amp; Partner Delivery</h2>
                    <p className="text-xs text-neutral-500 m-0 mt-0.5">
                      Atur mode QRIS Statis / Midtrans, tautan delivery online, dan diskon bundle.
                    </p>
                  </div>

                  {/* Payment Mode */}
                  <div className="p-4 rounded-xl bg-[#F7F6F2] border border-neutral-200 space-y-3">
                    <div className="text-xs font-bold text-[#181B1D] flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5 text-[#E85B19]" />
                      Mode Pembayaran (QRIS Statis / Midtrans)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">Mode Aktif</label>
                        <select
                          value={cfgForm.paymentMode || 'static_qris'}
                          onChange={(e) =>
                            setCfgForm({ ...cfgForm, paymentMode: e.target.value as StoreConfig['paymentMode'] })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs"
                        >
                          <option value="static_qris">QRIS Statis</option>
                          <option value="midtrans">Midtrans Gateway</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">Label Payment Gateway</label>
                        <input
                          type="text"
                          maxLength={60}
                          value={cfgForm.paymentGatewayName}
                          onChange={(e) => setCfgForm({ ...cfgForm, paymentGatewayName: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">NMID / QRIS Merchant ID</label>
                        <input
                          type="text"
                          maxLength={80}
                          value={cfgForm.qrisMerchantId}
                          onChange={(e) => setCfgForm({ ...cfgForm, qrisMerchantId: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 pt-1">
                      <div className="w-[96px] h-[96px] rounded-xl bg-white border border-neutral-300 flex items-center justify-center overflow-hidden shrink-0">
                        {cfgForm.qrisStaticImageUrl ? (
                          <img
                            src={cfgForm.qrisStaticImageUrl}
                            alt="QRIS Statis"
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <div className="flex flex-col items-center gap-1 text-neutral-400">
                            <QrCode className="w-6 h-6" />
                            <span className="text-[10px] font-semibold">Belum Ada</span>
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-[200px] space-y-1.5">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#181B1D] text-[#F7F6F2] text-xs font-semibold cursor-pointer">
                          {qrisUploading ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Upload className="w-3.5 h-3.5" />
                          )}
                          {qrisUploading ? 'Mengunggah...' : 'Unggah Gambar QRIS Statis'}
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            disabled={qrisUploading}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (file) void uploadQrisStatic(file);
                            }}
                          />
                        </label>
                        {cfgForm.qrisStaticImageUrl && (
                          <button
                            type="button"
                            onClick={() => setCfgForm({ ...cfgForm, qrisStaticImageUrl: '' })}
                            className="ml-2 text-xs font-semibold text-red-600 hover:text-red-700 cursor-pointer"
                          >
                            Hapus QRIS
                          </button>
                        )}
                        <p className="text-[11px] text-neutral-500 m-0">PNG/JPG/WEBP maks. 8 MB.</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">Midtrans Client Key</label>
                        <input
                          type="text"
                          maxLength={120}
                          placeholder="SB-Mid-client-… / Mid-client-…"
                          value={cfgForm.midtransClientKey || ''}
                          onChange={(e) => setCfgForm({ ...cfgForm, midtransClientKey: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">Midtrans Merchant ID</label>
                        <input
                          type="text"
                          maxLength={80}
                          placeholder="G123456789"
                          value={cfgForm.midtransMerchantId || ''}
                          onChange={(e) => setCfgForm({ ...cfgForm, midtransMerchantId: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">Midtrans Server Key (rahasia)</label>
                        <input
                          type="password"
                          maxLength={200}
                          placeholder="SB-Mid-server-… / Mid-server-…"
                          value={cfgForm.midtransServerKey || ''}
                          onChange={(e) => setCfgForm({ ...cfgForm, midtransServerKey: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">Environment</label>
                        <select
                          value={cfgForm.midtransIsProduction ? 'production' : 'sandbox'}
                          onChange={(e) =>
                            setCfgForm({ ...cfgForm, midtransIsProduction: e.target.value === 'production' })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs"
                        >
                          <option value="sandbox">Sandbox (uji coba)</option>
                          <option value="production">Production (live)</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Delivery & Promo */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                      <label className="block text-xs font-semibold mb-1">Link GrabFood</label>
                      <input
                        type="text"
                        maxLength={240}
                        value={cfgForm.grabFoodUrl}
                        onChange={(e) => setCfgForm({ ...cfgForm, grabFoodUrl: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Link ShopeeFood</label>
                      <input
                        type="text"
                        maxLength={240}
                        value={cfgForm.shopeeFoodUrl}
                        onChange={(e) => setCfgForm({ ...cfgForm, shopeeFoodUrl: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold mb-1">Link GoFood</label>
                      <input
                        type="text"
                        maxLength={240}
                        value={cfgForm.goFoodUrl}
                        onChange={(e) => setCfgForm({ ...cfgForm, goFoodUrl: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-xs font-mono"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingCfg}
                    className="px-5 py-2.5 rounded-lg bg-[#181B1D] text-[#F7F6F2] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-4 h-4" />
                    {savingCfg ? 'Menyimpan...' : 'Simpan Pengaturan'}
                  </button>
                </form>
              )}

              {/* 4. NOTIFIKASI & AUTOMATION */}
              {settingsSubTab === 'automation' && (
                <div className="space-y-5">
                  <NotificationSettingsPanel
                    resolveBearer={resolvePortalBearer}
                    canEdit={isOwner}
                    onToast={showToast}
                  />
                  <AutomationTab
                    config={erpState?.automationConfig || null}
                    logs={erpState?.automationLogs || []}
                    auditLogs={erpState?.auditLogs || []}
                    liveDigestAlerts={[
                      ...warehouseItems
                        .filter((w) => w.minStock > 0 && w.currentStock <= w.minStock)
                        .map((w) => `Stok menipis: ${w.name} (${w.currentStock}/${w.minStock} ${w.unit})`),
                      ...((erpState?.managementAudits || []).some((a) => a.status === 'pending_review')
                        ? [
                            `${(erpState?.managementAudits || []).filter((a) => a.status === 'pending_review').length} hasil audit stok menunggu review manajemen.`,
                          ]
                        : []),
                      ...((erpState?.cashbookEntries || []).some((e) => e.approvalStatus === 'pending')
                        ? [
                            `${(erpState?.cashbookEntries || []).filter((e) => e.approvalStatus === 'pending').length} pengeluaran kas menunggu persetujuan.`,
                          ]
                        : []),
                      ...((erpState?.shiftSchedules || []).some((s) => s.swapStatus === 'pending')
                        ? [
                            `${(erpState?.shiftSchedules || []).filter((s) => s.swapStatus === 'pending').length} permintaan tukar shift menunggu persetujuan.`,
                          ]
                        : []),
                    ]}
                    resolveBearer={resolvePortalBearer}
                    onRefresh={() => {
                      void refreshErpState();
                    }}
                    onToast={showToast}
                  />
                </div>
              )}

              {/* 5. CMS & ASET (STRICT OWNER ONLY) */}
              {settingsSubTab === 'cms' && canAccessCms && (
                <div>
                  {cmsContent ? (
                    cmsContent
                  ) : (
                    <div className="bg-white border border-neutral-200 rounded-xl p-8 text-center text-sm text-neutral-500">
                      Modul CMS Studio belum tersedia di sesi ini.
                    </div>
                  )}
                </div>
              )}

              {/* 6. BACKUP & RESTORE */}
              {settingsSubTab === 'backup' && (
                <div className="space-y-4 max-w-2xl">
                  <OnboardingDemoCard
                    compact
                    hasDemoData={
                      warehouseItems.some((w) => String(w.id).startsWith('demo-')) ||
                      (erpState?.suppliers || []).some((s) => String(s.id).startsWith('demo-')) ||
                      (erpState?.shiftSchedules || []).some((s) => String(s.id).startsWith('demo-')) ||
                      (erpState?.purchaseOrders || []).some((p) => String(p.id).startsWith('demo-'))
                    }
                    steps={[]}
                    resolveBearer={resolvePortalBearer}
                    onRefreshAll={() => {
                      void refreshErpState();
                    }}
                    onToast={showToast}
                  />
                  <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
                  <div>
                    <h2 className="font-bold text-base m-0 text-[#181B1D] flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-[#E85B19]" />
                      Backup &amp; Pemulihan Data Server
                    </h2>
                    <p className="text-xs text-neutral-500 m-0 mt-1">
                      Unduh snapshot JSON lengkap dengan checksum SHA-256. Sebelum memulihkan, server otomatis menyimpan snapshot cadangan pra-restore.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={backupBusy}
                      onClick={async () => {
                        setBackupBusy(true);
                        setBackupMessage(null);
                        try {
                          const bearer = await resolvePortalBearer();
                          const payload = await exportServerBackup(bearer);
                          const blob = new Blob([JSON.stringify(payload, null, 2)], {
                            type: 'application/json',
                          });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `koji-space-backup-${payload.exportedAt.slice(0, 10)}.json`;
                          a.click();
                          URL.revokeObjectURL(url);
                          setBackupMessage(`Backup berhasil diunduh (${payload.exportedAt.slice(0, 19).replace('T', ' ')} UTC).`);
                          showToast('Backup JSON server berhasil diunduh.');
                        } catch (err) {
                          const msg = err instanceof Error ? err.message : 'Gagal mengekspor backup.';
                          setBackupMessage(msg);
                          showToast(msg);
                        } finally {
                          setBackupBusy(false);
                        }
                      }}
                      className="px-4 py-2 rounded-lg bg-[#181B1D] text-[#F7F6F2] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <ArrowDownToLine className="w-4 h-4" />
                      {backupBusy ? 'Memproses...' : 'Unduh Backup JSON'}
                    </button>

                    <label className="px-4 py-2 rounded-lg border border-neutral-300 bg-[#F7F6F2] hover:bg-neutral-100 text-[#181B1D] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer">
                      <Upload className="w-4 h-4" />
                      Pulihkan dari Backup
                      <input
                        type="file"
                        accept="application/json,.json"
                        disabled={backupBusy}
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          setBackupBusy(true);
                          setBackupMessage(null);
                          try {
                            const text = await file.text();
                            const parsed = JSON.parse(text) as ServerBackupPayload;
                            const bearer = await resolvePortalBearer();
                            const res = await restoreServerBackup(parsed, bearer);
                            setBackupMessage(
                              `Pemulihan berhasil (${res.restoredCollections.length} koleksi). Cadangan pra-restore: ${res.preRestoreSnapshot}`
                            );
                            showToast('Data server berhasil dipulihkan dari backup.');
                          } catch (err) {
                            const msg = err instanceof Error ? err.message : 'Gagal memulihkan backup.';
                            setBackupMessage(msg);
                            showToast(msg);
                          } finally {
                            setBackupBusy(false);
                          }
                        }}
                      />
                    </label>
                  </div>
                  {backupMessage && (
                    <div className="p-2.5 rounded-lg bg-[#F7F6F2] border border-neutral-200 text-xs text-neutral-700">
                      {backupMessage}
                    </div>
                  )}
                  </div>
                </div>
              )}
            </div>
          )}
          </React.Suspense>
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
                      /^#[0-9a-fA-F]{6}$/.test(editingProd.color) ? editingProd.color : '#181B1D'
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
                  <label className="block text-xs font-bold text-[#181B1D]">
                    Foto Menu PNG Transparan (Full HD Auto-Cutout)
                  </label>
                  <p className="text-[11px] text-neutral-500 m-0">
                    Upload foto menu biasa — sistem otomatis menghapus background menjadi PNG Full HD tanpa kotak.
                  </p>
                </div>
                <label className="px-3 py-2 rounded-lg bg-[#181B1D] hover:bg-[#233D2B] text-[#F7F6F2] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0">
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
                    <div className="text-[11px] font-medium text-[#181B1D] flex items-center gap-1.5">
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
                          className="w-24 accent-[#181B1D]"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={pngProcessing}
                        onClick={() => processMenuPhotoToPng(lastUploadedDataUrl, pngTolerance, false)}
                        className="px-2.5 py-1 rounded-md border border-neutral-300 bg-white hover:bg-neutral-100 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Wand2 className="w-3 h-3 text-[#E85B19]" /> Proses Ulang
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

            {/* Dynamic Option Groups Assignment (All Categories, Supports 0, 1, or >1 Groups) */}
            <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <label className="block text-xs font-bold text-[#181B1D]">
                    Grup Opsi / Modifier Menu (Bisa 0, 1, atau Lebih)
                  </label>
                  <p className="text-[11px] text-neutral-500 m-0">
                    {editingProdGroupIds.length === 0
                      ? '0 grup opsi aktif — menu tampil langsung tanpa pilihan tambahan.'
                      : `${editingProdGroupIds.length} grup opsi aktif pada menu ini.`}
                  </p>
                </div>
                {editingProdGroupIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setEditingProdGroupIds([])}
                    className="px-2.5 py-1 rounded-md border border-neutral-200 bg-white text-[11px] font-semibold text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                  >
                    Kosongkan (0 Opsi)
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-0.5">
                {activeOptionGroups.map((g) => {
                  const checked = editingProdGroupIds.includes(g.id);
                  return (
                    <label
                      key={g.id}
                      className={`p-2.5 rounded-lg border cursor-pointer flex items-start gap-2 transition-colors ${
                        checked
                          ? 'bg-emerald-50/70 border-emerald-400'
                          : 'bg-white border-neutral-200 hover:border-neutral-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setEditingProdGroupIds((prev) =>
                            checked ? prev.filter((id) => id !== g.id) : [...prev, g.id]
                          )
                        }
                        className="mt-0.5 w-4 h-4 accent-[#181B1D]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-[#181B1D] truncate">
                          {g.name}
                        </div>
                        <div className="text-[11px] text-neutral-500 truncate">
                          {g.selectionType === 'single' ? 'Pilih 1' : 'Multi'} ·{' '}
                          {g.required ? 'Wajib' : 'Opsional'} ·{' '}
                          {g.options.map((o) => o.label).join(', ')}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-6 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingProd.available}
                  onChange={(e) => setEditingProd({ ...editingProd, available: e.target.checked })}
                  className="w-4 h-4 accent-[#181B1D]"
                />
                Tersedia untuk Dipesan
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingProd.featured3D}
                  onChange={(e) => setEditingProd({ ...editingProd, featured3D: e.target.checked })}
                  className="w-4 h-4 accent-[#E85B19]"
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
                className="px-5 py-2 rounded-lg bg-[#181B1D] text-[#F7F6F2] text-xs font-semibold cursor-pointer"
              >
                Simpan Produk
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= OPTION GROUP CRUD MODAL ================= */}
      {editingOptionGroup && (
        <div className="fixed inset-0 z-[105] flex items-center justify-center p-4 bg-black/50">
          <form
            onSubmit={handleSaveOptionGroupModal}
            className="bg-white rounded-2xl border border-neutral-200 w-full max-w-xl max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
              <h3 className="font-bold text-base m-0 text-[#181B1D]">
                {isNewOptionGroup
                  ? 'Buat Grup Opsi / Modifier Baru'
                  : `Edit Grup Opsi: ${editingOptionGroup.name}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingOptionGroup(null)}
                className="p-1.5 rounded-lg hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">
                  Nama Grup Opsi * (mis. Level Pedas, Level Es, Topping)
                </label>
                <input
                  type="text"
                  required
                  maxLength={50}
                  value={editingOptionGroup.name}
                  onChange={(e) =>
                    setEditingOptionGroup({ ...editingOptionGroup, name: e.target.value })
                  }
                  placeholder="Contoh: Level Pedas"
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Tipe Pilihan</label>
                <select
                  value={editingOptionGroup.selectionType}
                  onChange={(e) =>
                    setEditingOptionGroup({
                      ...editingOptionGroup,
                      selectionType: e.target.value as OptionSelectionType,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm"
                >
                  <option value="single">Pilih 1 (Single / Radio)</option>
                  <option value="multiple">Pilih Banyak (Multiple / Checkbox)</option>
                </select>
              </div>

              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer px-3 py-2 rounded-lg border border-neutral-200 w-full bg-neutral-50">
                  <input
                    type="checkbox"
                    checked={editingOptionGroup.required}
                    onChange={(e) =>
                      setEditingOptionGroup({
                        ...editingOptionGroup,
                        required: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-[#181B1D]"
                  />
                  <span>Wajib Dipilih Customer</span>
                </label>
              </div>
            </div>

            {/* Option Items CRUD */}
            <div className="space-y-2 rounded-xl border border-neutral-200 bg-neutral-50/70 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[#181B1D] m-0">Daftar Pilihan</p>
                  <p className="text-[11px] text-neutral-500 m-0">
                    Isi label pilihan &amp; harga tambahan (0 jika gratis).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setEditingOptionGroup({
                      ...editingOptionGroup,
                      options: [
                        ...editingOptionGroup.options,
                        {
                          id: `${editingOptionGroup.id}-opt-${Date.now().toString(36)}`,
                          label: '',
                          priceDelta: 0,
                        },
                      ],
                    })
                  }
                  className="px-3 py-1.5 rounded-lg bg-[#181B1D] text-[#F7F6F2] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Tambah Pilihan
                </button>
              </div>

              <div className="space-y-2 max-h-52 overflow-y-auto pr-0.5">
                {editingOptionGroup.options.map((opt, idx) => (
                  <div key={opt.id || idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      required
                      maxLength={48}
                      value={opt.label}
                      onChange={(e) =>
                        setEditingOptionGroup({
                          ...editingOptionGroup,
                          options: editingOptionGroup.options.map((o, i) =>
                            i === idx ? { ...o, label: e.target.value } : o
                          ),
                        })
                      }
                      placeholder={`Pilihan ${idx + 1} (mis. Level 1)`}
                      className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs"
                    />
                    <div className="relative w-28 sm:w-32 shrink-0">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-neutral-400">
                        +Rp
                      </span>
                      <input
                        type="number"
                        step={500}
                        value={opt.priceDelta}
                        onChange={(e) =>
                          setEditingOptionGroup({
                            ...editingOptionGroup,
                            options: editingOptionGroup.options.map((o, i) =>
                              i === idx
                                ? { ...o, priceDelta: Number(e.target.value) || 0 }
                                : o
                            ),
                          })
                        }
                        aria-label={`Harga tambahan ${opt.label || idx + 1}`}
                        className="w-full pl-8 pr-2 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs font-mono text-right"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={editingOptionGroup.options.length <= 1}
                      onClick={() =>
                        setEditingOptionGroup({
                          ...editingOptionGroup,
                          options: editingOptionGroup.options.filter((_, i) => i !== idx),
                        })
                      }
                      aria-label="Hapus pilihan"
                      className="p-1.5 rounded-lg text-red-700 hover:bg-red-50 disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Linked Products Multi-Select */}
            <div className="space-y-2 rounded-xl border border-neutral-200 bg-white p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[#181B1D] m-0">
                    Pasang ke Menu ({editingOptionGroupLinkedProductIds.length} terpilih)
                  </p>
                  <p className="text-[11px] text-neutral-500 m-0">
                    Berlaku untuk kategori minuman, makanan, snack, maupun biji kopi.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setEditingOptionGroupLinkedProductIds(products.map((p) => p.id))
                    }
                    className="px-2 py-1 rounded border border-neutral-200 text-[11px] font-semibold hover:bg-neutral-100 cursor-pointer"
                  >
                    Semua
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingOptionGroupLinkedProductIds([])}
                    className="px-2 py-1 rounded border border-neutral-200 text-[11px] font-semibold hover:bg-neutral-100 cursor-pointer"
                  >
                    Kosongkan
                  </button>
                </div>
              </div>

              <input
                type="text"
                value={optionGroupMenuFilter}
                onChange={(e) => setOptionGroupMenuFilter(e.target.value)}
                placeholder="Filter menu untuk dipasang..."
                className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-xs"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-0.5">
                {products
                  .filter((p) => {
                    const q = optionGroupMenuFilter.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      p.name.toLowerCase().includes(q) ||
                      p.category.toLowerCase().includes(q)
                    );
                  })
                  .map((p) => {
                    const checked = editingOptionGroupLinkedProductIds.includes(p.id);
                    return (
                      <label
                        key={p.id}
                        className={`px-2.5 py-1.5 rounded-lg border cursor-pointer flex items-center gap-2 text-xs ${
                          checked
                            ? 'bg-emerald-50/70 border-emerald-400'
                            : 'bg-neutral-50 border-neutral-200'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setEditingOptionGroupLinkedProductIds((prev) =>
                              checked ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                            )
                          }
                          className="w-3.5 h-3.5 accent-[#181B1D]"
                        />
                        <span className="truncate font-medium flex-1">{p.name}</span>
                        <span className="text-[11px] text-neutral-500 shrink-0">
                          {p.category}
                        </span>
                      </label>
                    );
                  })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-neutral-200">
              <button
                type="button"
                onClick={() => setEditingOptionGroup(null)}
                className="px-4 py-2 rounded-lg border border-neutral-200 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingOptionGroup}
                className="px-5 py-2 rounded-lg bg-[#181B1D] text-[#F7F6F2] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {savingOptionGroup && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Simpan Grup Opsi</span>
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
        currentUserUid={activeStaffUid}
        staffName={activeStaffName}
        staffRole={effectiveRole}
        recipes={recipes}
        warehouseItems={warehouseItems}
        products={products}
        storeConfig={storeConfig}
        canDeleteOrder={isManagerOrOwner}
        useServerOps={!hasFirebaseStaffSession}
        portalToken={portalToken}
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

      {/* ================= GLOBAL COMMAND PALETTE (⌘K) ================= */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        isOwner={isOwner}
        isManagerOrOwner={isManagerOrOwner}
        canAccessCms={canAccessCms}
        isStoreOpen={Boolean(storeConfig.isOpen)}
        focusMode={focusMode}
        orders={orders}
        products={products}
        members={members}
        onNavigate={navigateTab}
        onOpenOrder={(ord) => openOrderDrawer(ord, 'detail')}
        onToggleStoreOpen={() => {
          void quickToggleOpen();
        }}
        onToggleFocusMode={() => setFocusMode((v) => !v)}
        onOpenNerve={() => setNerveOpen(true)}
        onBackToStorefront={onBackToStorefront}
      />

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

      {/* ================= INLINE MODAL FOR NON-BLOCKING ACTIONS ================= */}
      {inlinePrompt && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-[#F7F6F2] text-[#181B1D] border border-[#181B1D]/15 p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="font-bold text-sm m-0">{inlinePrompt.title}</h4>
                <p className="text-xs opacity-75 m-0 mt-1">{inlinePrompt.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setInlinePrompt(null)}
                className="p-1.5 rounded-lg hover:bg-black/5 cursor-pointer"
                aria-label="Tutup dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {inlinePrompt.choices && inlinePrompt.choices.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {inlinePrompt.choices.map((choice) => (
                  <button
                    key={choice}
                    type="button"
                    onClick={() => setInlinePrompt({ ...inlinePrompt, value: choice })}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-semibold border cursor-pointer ${
                      inlinePrompt.value === choice
                        ? 'bg-[#181B1D] text-[#F7F6F2] border-[#181B1D]'
                        : 'bg-white text-[#181B1D] border-neutral-300'
                    }`}
                  >
                    {choice}
                  </button>
                ))}
              </div>
            ) : (
              <input
                type="text"
                value={inlinePrompt.value}
                onChange={(e) => setInlinePrompt({ ...inlinePrompt, value: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-neutral-300 bg-white text-xs"
              />
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setInlinePrompt(null)}
                className="px-3 py-1.5 rounded-lg border border-neutral-300 bg-white text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = inlinePrompt;
                  setInlinePrompt(null);
                  target.onConfirm(target.value);
                }}
                className="px-4 py-1.5 rounded-lg bg-[#E85B19] text-white text-xs font-bold cursor-pointer"
              >
                Terapkan
              </button>
            </div>
          </div>
        </div>
      )}
      <StoreReadinessModal
        open={Boolean(readinessMode)}
        mode={readinessMode || 'open'}
        busy={readinessBusy}
        checks={readinessChecks}
        onClose={() => setReadinessMode(null)}
        onConfirm={() => {
          void executeToggleStoreOpen(readinessMode === 'open');
        }}
      />
    </div>
  );
}
