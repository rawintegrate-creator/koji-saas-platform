import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BarChart3,
  BedDouble,
  Bell,
  BookOpen,
  Calendar,
  CalendarClock,
  ChefHat,
  ChevronDown,
  ClipboardCheck,
  Coffee,
  Cpu,
  CreditCard,
  Globe,
  HeartHandshake,
  Landmark,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  MonitorCheck,
  Music,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sliders,
  Sparkles,
  Store,
  TrendingUp,
  Truck,
  Tv,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { AdminTab } from '../backoffice/BackOffice';
import '../../styles/koji-saas.css';
import { createSaasApiClient, type SaasContextResponse } from '../../services/saasApi';
import { DashboardOverview } from './DashboardOverview';
import { SuperAdminConsole } from '../superadmin/SuperAdminConsole';
import { WebsiteBuilderStudio } from '../website-builder/WebsiteBuilderStudio';
import { CommerceStudio } from '../commerce/CommerceStudio';
import { UnifiedInboxStudio } from '../inbox/UnifiedInboxStudio';
import { KojiAiStudio } from '../ai/KojiAiStudio';
import { HospitalityStudio } from '../hospitality/HospitalityStudio';
import { SettingsSecurityPanel, SubscriptionBillingPanel } from './BillingAndSettingsPanels';
import { BiCrmAutomationStudio, FinanceLedgerStudio } from './FinanceBiAutomationPanel';
import { TransactionEngineStudio } from './TransactionEngineStudio';
import { ContentCalendarStudio } from './ContentCalendarStudio';
import { TvDisplayStudio } from './TvDisplayStudio';
import { StoreMusicPlayerStudio } from './StoreMusicPlayerStudio';
import { storeMusicEngine, type PlayerState } from '../../services/ambientAudioEngine';

export type SaasModuleId =
  | 'dashboard'
  | 'ops_command'
  | 'ops_nerve'
  | 'super_admin'
  | 'website'
  | 'commerce'
  | 'tx_engine'
  | 'finance_ledger'
  | 'ops_pos'
  | 'ops_kds'
  | 'ops_floor'
  | 'ops_menu'
  | 'ops_warehouse'
  | 'ops_procurement'
  | 'ops_cashbook'
  | 'ops_reports'
  | 'ops_attendance'
  | 'ops_checklists'
  | 'ops_payroll'
  | 'ops_members'
  | 'ops_knowledge'
  | 'ops_settings'
  | 'operations'
  | 'inbox'
  | 'bi_automations'
  | 'content_calendar'
  | 'tv_display'
  | 'music_player'
  | 'ai'
  | 'hospitality'
  | 'billing'
  | 'settings';

const OPS_TAB_BY_MODULE: Partial<Record<SaasModuleId, AdminTab>> = {
  ops_command: 'overview',
  ops_nerve: 'nerve',
  ops_pos: 'pos',
  ops_kds: 'orders',
  ops_floor: 'floor',
  ops_menu: 'products',
  ops_warehouse: 'warehouse',
  ops_procurement: 'procurement',
  ops_cashbook: 'cashbook',
  ops_reports: 'reports',
  ops_attendance: 'attendance',
  ops_checklists: 'checklists',
  ops_payroll: 'payroll',
  ops_members: 'members',
  ops_knowledge: 'knowledge',
  ops_settings: 'settings',
  operations: 'overview',
};

interface KojiSaasShellProps {
  portalToken: string | null;
  userEmail: string;
  userName: string;
  onSignOut: () => void;
  onBackToStorefront: () => void;
  renderOperations?: (tab: AdminTab) => React.ReactNode;
  operationsNode?: React.ReactNode;
  flagshipCmsNode?: React.ReactNode;
}

export function KojiSaasShell({
  portalToken,
  userEmail,
  userName,
  onSignOut,
  renderOperations,
  operationsNode,
  flagshipCmsNode,
}: KojiSaasShellProps) {
  const [moduleId, setModuleId] = useState<SaasModuleId>('dashboard');
  // Desktop-First Proportional Scaling:
  // On Tablet (768px - 1023px), default to compact icon-rail so the workspace stays wide & crisp;
  // on Desktop (>= 1024px), default to full docked sidebar. User can expand/collapse anytime.
  const [collapsed, setCollapsed] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 && window.innerWidth < 1024 : false
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 768 && window.innerWidth < 1024) {
        setCollapsed(true);
      } else if (window.innerWidth >= 1024) {
        setCollapsed(false);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [context, setContext] = useState<SaasContextResponse | null>(null);
  const [activeTenantId, setActiveTenantId] = useState<string | null>(null);
  const [activeBranchId, setActiveBranchId] = useState<string | null>(null);
  const [unreadBadge, setUnreadBadge] = useState(0);
  const [musicState, setMusicState] = useState<PlayerState>(storeMusicEngine.getState());
  const [musicDrawerOpen, setMusicDrawerOpen] = useState(false);

  useEffect(() => storeMusicEngine.subscribe(setMusicState), []);

  const api = useMemo(
    () =>
      createSaasApiClient({
        getBearerToken: () => portalToken,
        getActiveTenantId: () => activeTenantId,
        getActiveBranchId: () => activeBranchId,
      }),
    [portalToken, activeTenantId, activeBranchId]
  );

  const refreshContext = async (overrideTenantId?: string) => {
    try {
      const client = createSaasApiClient({
        getBearerToken: () => portalToken,
        getActiveTenantId: () => overrideTenantId ?? activeTenantId,
        getActiveBranchId: () => null,
      });
      const res = await client.getContext();
      setContext(res);
      const preferredSlug =
        typeof window !== 'undefined' && !overrideTenantId
          ? sessionStorage.getItem('koji_preferred_tenant_slug')
          : null;
      const preferredTenant = preferredSlug
        ? res.memberships?.find((m) => m.tenantSlug.toLowerCase() === preferredSlug.toLowerCase())
        : null;
      if (preferredTenant && preferredTenant.tenantId !== res.activeTenant?.id) {
        sessionStorage.removeItem('koji_preferred_tenant_slug');
        await refreshContext(preferredTenant.tenantId);
        return;
      }
      if (preferredSlug && typeof window !== 'undefined') {
        sessionStorage.removeItem('koji_preferred_tenant_slug');
      }
      if (res.activeTenant) {
        setActiveTenantId(res.activeTenant.id);
        client
          .getDashboard()
          .then((d: any) => {
            const k = d?.kpis;
            setUnreadBadge(Number(k?.openInboxCount || 0) + Number(k?.pendingApprovals || 0));
          })
          .catch(() => undefined);
      } else if (res.actor?.isPlatformOperator) {
        setModuleId('super_admin');
      }
      if (res.branches?.length && !overrideTenantId) {
        setActiveBranchId((prev) => prev || res.branches[0].id);
      }
    } catch {
      // Fallback gracefully when Firebase-only session lacks server token
    }
  };

  useEffect(() => {
    void refreshContext();
  }, [portalToken]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const isPlatform = Boolean(context?.actor?.isPlatformOperator);
  const hasTenantWorkspace = Boolean(context?.activeTenant);
  const activeTenant = context?.activeTenant || (isPlatform
    ? {
        id: 'platform_rdt',
        name: 'RAW DIGITAL TECH',
        slug: 'platform',
        status: 'active',
        websiteType: 'standard_builder' as const,
        isFlagship: false,
        role: 'super_admin',
      }
    : {
        id: 'tenant_koji_space',
        name: 'KOJI SPACE',
        slug: 'koji-space',
        status: 'pending_verification',
        websiteType: 'flagship_3d' as const,
        isFlagship: true,
        role: 'owner',
      });

  type NavItem = { id: SaasModuleId; label: string; icon: React.ComponentType<any>; badge?: string | number; group: string };
  const navItems: NavItem[] =
    isPlatform && !hasTenantWorkspace
      ? [{ id: 'super_admin', label: 'Super Admin', icon: ShieldCheck, badge: 'RDT', group: 'PLATFORM CONTROL' }]
      : [
          // Command & Overview
          { id: 'dashboard', label: 'Executive Dashboard', icon: LayoutDashboard, group: 'COMMAND & ANALYTICS' },
          { id: 'ops_command', label: 'Command Center', icon: Activity, group: 'COMMAND & ANALYTICS' },
          { id: 'ops_nerve', label: 'Live Nerve Center', icon: Radio, group: 'COMMAND & ANALYTICS' },
          { id: 'ops_reports', label: 'Laporan & Export', icon: BarChart3, group: 'COMMAND & ANALYTICS' },

          // Operasional Outlet (POS, KDS, Floor, Menu, BOM)
          { id: 'ops_pos', label: 'Kasir / POS', icon: MonitorCheck, group: 'OPERASIONAL & POS' },
          { id: 'ops_kds', label: 'Dapur & Bar (KDS)', icon: ChefHat, group: 'OPERASIONAL & POS' },
          { id: 'ops_floor', label: 'Denah Meja & Service', icon: MapPin, group: 'OPERASIONAL & POS' },
          { id: 'ops_menu', label: 'Menu, Opsi & Harga', icon: Coffee, group: 'OPERASIONAL & POS' },
          { id: 'tx_engine', label: 'Recipe BOM & Outbox', icon: Cpu, group: 'OPERASIONAL & POS' },

          // Inventori, Gudang & Finance
          { id: 'ops_warehouse', label: 'Stok, Opname & Gudang', icon: Package, group: 'INVENTORI & FINANCE' },
          { id: 'ops_procurement', label: 'Supplier & PO', icon: Truck, group: 'INVENTORI & FINANCE' },
          { id: 'ops_cashbook', label: 'Cashbook Outlet', icon: Wallet, group: 'INVENTORI & FINANCE' },
          { id: 'finance_ledger', label: 'Double-Entry GL', icon: Landmark, group: 'INVENTORI & FINANCE' },

          // Tim, HR & Payroll
          { id: 'ops_attendance', label: 'Roster & Absensi GPS', icon: CalendarClock, group: 'TIM, HR & PAYROLL' },
          { id: 'ops_checklists', label: 'Checklist, Disiplin & SP', icon: ClipboardCheck, group: 'TIM, HR & PAYROLL' },
          { id: 'ops_payroll', label: 'Payroll Otomatis', icon: CreditCard, group: 'TIM, HR & PAYROLL' },

          // Storefront, Commerce, Member & Media
          {
            id: 'website',
            label: activeTenant.websiteType === 'flagship_3d' ? 'Flagship 3D Site' : 'Website Studio',
            icon: Globe,
            group: 'COMMERCE, MEMBER & MEDIA',
          },
          { id: 'commerce', label: 'Native Commerce', icon: ShoppingBag, group: 'COMMERCE, MEMBER & MEDIA' },
          { id: 'ops_members', label: 'Member, Loyalty & Growth', icon: HeartHandshake, group: 'COMMERCE, MEMBER & MEDIA' },
          { id: 'bi_automations', label: 'BI, CRM & Automations', icon: Users, group: 'COMMERCE, MEMBER & MEDIA' },
          { id: 'content_calendar', label: 'Content Calendar', icon: Calendar, group: 'COMMERCE, MEMBER & MEDIA' },
          { id: 'tv_display', label: 'Smart TV Display', icon: Tv, group: 'COMMERCE, MEMBER & MEDIA' },
          {
            id: 'music_player',
            label: 'RAW MUSIK',
            icon: Music,
            badge: musicState.playing ? 'ON' : undefined,
            group: 'COMMERCE, MEMBER & MEDIA',
          },

          // Inbox, AI & Hospitality
          {
            id: 'inbox',
            label: 'Unified Inbox',
            icon: MessageSquare,
            badge: unreadBadge > 0 ? unreadBadge : undefined,
            group: 'INBOX, AI & HOSPITALITY',
          },
          { id: 'ai', label: 'KOJI AI Assistant', icon: Sparkles, group: 'INBOX, AI & HOSPITALITY' },
          { id: 'ops_knowledge', label: 'Knowledge Base & SOP', icon: BookOpen, group: 'INBOX, AI & HOSPITALITY' },
          { id: 'hospitality', label: 'Hospitality & Reservasi', icon: BedDouble, group: 'INBOX, AI & HOSPITALITY' },

          // Pengaturan & SaaS
          { id: 'ops_settings', label: 'Pengaturan Toko & CMS', icon: Sliders, group: 'PENGATURAN & SAAS' },
          { id: 'settings', label: 'Cabang, Staf & MFA', icon: Settings, group: 'PENGATURAN & SAAS' },
          { id: 'billing', label: 'Langganan & Billing', icon: CreditCard, group: 'PENGATURAN & SAAS' },
          ...(isPlatform
            ? [{ id: 'super_admin' as SaasModuleId, label: 'Super Admin', icon: ShieldCheck, badge: 'RDT', group: 'PENGATURAN & SAAS' }]
            : []),
        ];

  const groupedNav = useMemo(() => {
    const map = new Map<string, NavItem[]>();
    for (const item of navItems) {
      const list = map.get(item.group) || [];
      list.push(item);
      map.set(item.group, list);
    }
    return Array.from(map.entries());
  }, [navItems]);

  const extraSearchItems: Array<{ id: SaasModuleId; label: string; icon: React.ComponentType<any> }> = [];

  const allSearchItems = [...navItems, ...extraSearchItems];
  const searchMatches = allSearchItems.filter((i) => i.label.toLowerCase().includes(searchQuery.trim().toLowerCase()));
  const initials = (userName || userEmail || 'KJ')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const activeNavMeta =
    allSearchItems.find((i) => i.id === moduleId) ||
    ({ id: moduleId, label: moduleId === 'billing' ? 'Subscription & Plans' : 'Workspace', icon: LayoutDashboard } as const);

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Top Geometric KOJI Brand Mark */}
      <div className={`h-14 lg:h-16 flex items-center ${collapsed ? 'justify-center px-2' : 'justify-between px-4'} gap-2 shrink-0`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#1A3A24] text-white flex items-center justify-center font-black text-sm tracking-tighter shadow-sm shrink-0">
            K
          </div>
          {!collapsed && (
            <span className="text-base lg:text-lg font-extrabold tracking-tight text-[#1A3A24] truncate">KOJI</span>
          )}
        </div>
        {!collapsed && (
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            className="hidden md:flex p-1.5 rounded-full text-[#5A6A5C] hover:bg-white/60 transition"
            aria-label="Collapse sidebar"
            title="Compact icon rail"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        )}
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="md:hidden p-1.5 rounded-full text-[#5A6A5C] hover:bg-white/60"
          aria-label="Close sidebar"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Main Navigation — Full Enterprise Grouped Sidebar (Zero Missing Features) */}
      <nav className={`flex-1 overflow-y-auto ${collapsed ? 'px-2' : 'px-3'} pb-3 space-y-3`}>
        {groupedNav.map(([groupLabel, items]) => (
          <div key={groupLabel} className="space-y-0.5">
            {!collapsed && (
              <div className="px-2.5 pb-1 pt-1 text-[9.5px] font-extrabold uppercase tracking-[0.11em] text-[#5A6A5C]/90">
                {groupLabel}
              </div>
            )}
            {items.map((item) => {
              const active = item.id === 'music_player' ? musicDrawerOpen || moduleId === 'music_player' : moduleId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={collapsed ? item.label : undefined}
                  onClick={() => {
                    if (item.id === 'music_player') {
                      setMusicDrawerOpen(true);
                    } else {
                      setModuleId(item.id);
                    }
                    setMobileNavOpen(false);
                  }}
                  className={`w-full flex items-center ${collapsed ? 'justify-center px-0 py-2' : 'gap-2.5 px-3 py-1.5'} rounded-full text-[12px] lg:text-[12.5px] font-medium transition-all ${
                    active
                      ? 'koji-nav-active font-semibold'
                      : 'text-[#2E3F30] hover:bg-white/55 hover:text-[#1A3A24]'
                  }`}
                >
                  <item.icon className={`w-3.5 h-3.5 lg:w-4 lg:h-4 shrink-0 ${active ? 'text-white' : 'text-[#3D523E]'}`} />
                  {!collapsed && <span className="truncate flex-1 text-left">{item.label}</span>}
                  {!collapsed && item.badge !== undefined && (
                    <span
                      className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-full ${
                        active ? 'bg-white/25 text-white' : 'bg-[#1A3A24] text-white'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Bottom Active Tenant + Upgrade Plan Liquid Glass Cards */}
      {!collapsed && (
        <div className="p-3 space-y-2.5 shrink-0">
          {/* Active Tenant Pill Card */}
          <div className="koji-saas-card p-3 space-y-2 rounded-[18px]">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#274C32] to-[#596B42] text-white flex items-center justify-center text-xs font-bold shrink-0">
                {activeTenant.name.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#1B281D] truncate">{activeTenant.name}</div>
                <div className="flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span>{isPlatform && !hasTenantWorkspace ? 'Platform Owner' : 'Active Tenant'}</span>
                </div>
              </div>
            </div>
            {(context?.memberships?.length || 0) > 1 ? (
              <select
                className="w-full text-[11px] font-semibold text-[#1A3A24] bg-white/75 border border-white rounded-full px-2.5 py-1 outline-none"
                value={activeTenant.id}
                onChange={(e) => void refreshContext(e.target.value)}
              >
                {context!.memberships.map((m) => (
                  <option key={m.tenantId} value={m.tenantId}>
                    Switch: {m.tenantName}
                  </option>
                ))}
              </select>
            ) : hasTenantWorkspace ? (
              <a
                href={`/t/${activeTenant.slug}`}
                target="_blank"
                rel="noreferrer"
                className="text-[11px] font-semibold text-[#34432D] hover:text-[#1A3A24] inline-flex items-center gap-1"
              >
                <span>Open Storefront</span>
                <ArrowRight className="w-3 h-3" />
              </a>
            ) : null}
          </div>

          {/* Upgrade Your Plan Glass Card */}
          {hasTenantWorkspace && (
            <div className="koji-saas-card p-3.5 rounded-[18px] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#1B281D]">Upgrade Your Plan</span>
                <TrendingUp className="w-3.5 h-3.5 text-[#596B42]" />
              </div>
              <p className="text-[11px] leading-snug text-[#5A6A5C]">
                Unlock more outlets, staff &amp; AI capacity for your business.
              </p>
              <button
                type="button"
                onClick={() => {
                  setModuleId('billing');
                  setMobileNavOpen(false);
                }}
                className="koji-saas-btn-primary px-3 py-1.5 text-[11px] inline-flex items-center gap-1"
              >
                <span>View Plans</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          )}

          <div className="px-1 text-[10px] text-[#5A6A5C]">
            © {new Date().getFullYear()} KOJI. Powered by <strong>RAW DIGITAL TECH</strong>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="koji-saas-root min-h-[100dvh] w-full max-w-full overflow-x-clip flex">
      {/* Desktop & Tablet Liquid Glass Sidebar (Tablet defaults to compact icon-rail, expandable anytime) */}
      <aside
        className={`hidden md:flex flex-col koji-glass-sidebar shrink-0 transition-all duration-200 sticky top-0 h-[100dvh] ${
          collapsed ? 'w-[64px]' : 'w-[228px] lg:w-[242px]'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer (< md) */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-[#1A3A24]/35 backdrop-blur-xs" onClick={() => setMobileNavOpen(false)} />
          <aside className="relative z-10 w-[264px] max-w-[85vw] koji-glass-sidebar h-full shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 max-w-full flex flex-col">
        {/* Single Sticky Global Header (Sidebar Toggle + Breadcrumb + Quick Search + Branch + Account) */}
        <header className="px-3 md:px-4 lg:px-6 pt-3 pb-2 flex items-center justify-between gap-2 lg:gap-3 sticky top-0 z-20 max-w-full">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {/* Mobile Drawer Trigger */}
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="md:hidden koji-glass-pill w-9 h-9 inline-flex items-center justify-center text-[#1A3A24] shrink-0"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>

            {/* Tablet / Desktop Rail Toggle */}
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              className="hidden md:inline-flex koji-glass-pill w-9 h-9 items-center justify-center text-[#2E3F30] hover:text-[#1A3A24] shrink-0"
              aria-label="Toggle sidebar width"
              title={collapsed ? 'Expand sidebar' : 'Compact sidebar'}
            >
              {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>

            {/* Active Workspace Breadcrumb */}
            <div className="hidden sm:flex items-center gap-1.5 min-w-0 max-w-[180px] lg:max-w-[240px] pr-1">
              <span className="text-[11px] font-semibold text-[#5A6A5C] truncate hidden xl:inline">
                {activeTenant.name}
              </span>
              <span className="text-[#A6B392] hidden xl:inline">/</span>
              <span className="text-xs lg:text-sm font-extrabold text-[#16281B] truncate">
                {activeNavMeta.label}
              </span>
            </div>

            {/* Full-Pill Frosted Glass Search Trigger */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="koji-glass-pill flex-1 min-w-0 max-w-md flex items-center justify-between gap-2 px-3.5 py-2 text-xs text-[#5A6A5C] hover:text-[#1A3A24] transition"
            >
              <span className="inline-flex items-center gap-2 min-w-0 truncate">
                <Search className="w-3.5 h-3.5 text-[#3D523E] shrink-0" />
                <span className="truncate">Search modules...</span>
              </span>
              <kbd className="hidden sm:inline text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-white/75 border border-white text-[#34432D] shrink-0">
                ⌘K
              </kbd>
            </button>
          </div>

          {/* Right Chrome Controls */}
          <div className="flex items-center gap-1.5 lg:gap-2 shrink-0">
            {(context?.branches?.length || 0) > 0 && hasTenantWorkspace && (
              <select
                className="hidden md:block koji-glass-pill text-[11px] lg:text-xs font-semibold text-[#1B281D] px-2.5 lg:px-3.5 py-1.5 lg:py-2 outline-none max-w-[130px] lg:max-w-[185px] truncate"
                value={activeBranchId || ''}
                onChange={(e) => setActiveBranchId(e.target.value)}
              >
                {context!.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => void refreshContext()}
              title="Refresh workspace"
              className="koji-glass-pill w-9 h-9 inline-flex items-center justify-center text-[#2E3F30] hover:text-[#1A3A24]"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setModuleId(hasTenantWorkspace ? 'inbox' : 'super_admin')}
              title="Notifications & Inbox"
              className="koji-glass-pill relative w-9 h-9 inline-flex items-center justify-center text-[#2E3F30] hover:text-[#1A3A24]"
            >
              <Bell className="w-4 h-4" />
              {unreadBadge > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-red-600 text-white text-[9px] font-bold inline-flex items-center justify-center">
                  {unreadBadge}
                </span>
              )}
            </button>

            {/* User Profile Glass Pill */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                className="koji-glass-pill pl-1.5 pr-3 py-1 inline-flex items-center gap-2 text-left"
              >
                <span className="w-7 h-7 rounded-full bg-gradient-to-br from-[#1A3A24] to-[#596B42] text-white text-[11px] font-bold inline-flex items-center justify-center">
                  {initials}
                </span>
                <span className="hidden sm:block leading-tight">
                  <span className="block text-xs font-bold text-[#1B281D] max-w-[120px] truncate">{userName}</span>
                  <span className="block text-[10px] text-[#5A6A5C] capitalize">{activeTenant.role}</span>
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[#5A6A5C]" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 koji-saas-card p-2 z-50 space-y-1">
                  <div className="px-3 py-2 border-b border-[#DCE0DC]/70">
                    <div className="text-xs font-bold text-[#1B281D] truncate">{userName}</div>
                    <div className="text-[11px] text-[#5A6A5C] truncate">{userEmail}</div>
                  </div>
                  {hasTenantWorkspace && (
                    <button
                      type="button"
                      onClick={() => {
                        setModuleId('settings');
                        setProfileMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-[#2E3F30] hover:bg-white/70"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      <span>Team, TOTP MFA &amp; Security</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      onSignOut();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Module Body */}
        <main
          className={`flex-1 min-w-0 max-w-full ${
            OPS_TAB_BY_MODULE[moduleId]
              ? 'p-2.5 md:p-3.5 lg:p-5'
              : 'px-3 md:px-4 lg:px-6 py-3 lg:py-4 max-w-[1440px] w-full mx-auto'
          }`}
        >
          {moduleId === 'dashboard' && (
            <DashboardOverview
              api={api}
              userName={userName}
              tenantName={activeTenant.name}
              tenantSlug={activeTenant.slug}
              websiteType={activeTenant.websiteType}
              onNavigateModule={(id) => setModuleId(id as SaasModuleId)}
            />
          )}
          {moduleId === 'super_admin' && isPlatform && (
            <SuperAdminConsole api={api} onTenantCreated={() => void refreshContext()} />
          )}
          {moduleId === 'website' && (
            <WebsiteBuilderStudio
              api={api}
              tenantName={activeTenant.name}
              tenantSlug={activeTenant.slug}
              websiteType={activeTenant.websiteType}
              flagshipCmsNode={flagshipCmsNode}
            />
          )}
          {moduleId === 'commerce' && <CommerceStudio api={api} tenantSlug={activeTenant.slug} />}
          {moduleId === 'tx_engine' && (
            <TransactionEngineStudio api={api} tenantSlug={activeTenant.slug} activeBranchId={activeBranchId} />
          )}
          {moduleId === 'finance_ledger' && <FinanceLedgerStudio api={api} tenantSlug={activeTenant.slug} />}
          {OPS_TAB_BY_MODULE[moduleId] && (
            <div className="koji-saas-card overflow-hidden min-h-[calc(100dvh-96px)]">
              {renderOperations ? renderOperations(OPS_TAB_BY_MODULE[moduleId]!) : operationsNode}
            </div>
          )}
          {moduleId === 'inbox' && <UnifiedInboxStudio api={api} tenantSlug={activeTenant.slug} />}
          {moduleId === 'bi_automations' && <BiCrmAutomationStudio api={api} tenantSlug={activeTenant.slug} />}
          {moduleId === 'content_calendar' && <ContentCalendarStudio api={api} tenantSlug={activeTenant.slug} />}
          {moduleId === 'tv_display' && <TvDisplayStudio api={api} tenantSlug={activeTenant.slug} />}
          {moduleId === 'music_player' && <StoreMusicPlayerStudio api={api} tenantSlug={activeTenant.slug} />}
          {moduleId === 'ai' && <KojiAiStudio api={api} tenantSlug={activeTenant.slug} />}
          {moduleId === 'hospitality' && <HospitalityStudio api={api} tenantSlug={activeTenant.slug} />}
          {moduleId === 'billing' && <SubscriptionBillingPanel api={api} tenantSlug={activeTenant.slug} />}
          {moduleId === 'settings' && <SettingsSecurityPanel api={api} tenantSlug={activeTenant.slug} />}
        </main>
      </div>

      {/* Persistent YouTube Music Engine (RAW OS Music — keeps full tracks playing across POS/KDS/Dashboard!) */}
      {hasTenantWorkspace && musicState.ytVideoId && musicState.playing && (
        <iframe
          key={musicState.ytVideoId}
          title="RAW OS Music Stream"
          src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(
            musicState.ytVideoId
          )}?autoplay=1&loop=1&playlist=${encodeURIComponent(musicState.ytVideoId)}&controls=0&playsinline=1`}
          allow="autoplay; encrypted-media"
          className="fixed -left-[9999px] -top-[9999px] w-[1px] h-[1px] opacity-0 pointer-events-none"
        />
      )}

      {/* Persistent Floating In-Store Music Mini-Player + AI Bubble */}
      {hasTenantWorkspace && (
        <div className="fixed bottom-5 right-5 z-30 flex items-center gap-2.5">
          {musicState.track && (
            <div className="koji-glass-pill pl-2.5 pr-2 py-1.5 flex items-center gap-2.5 shadow-lg max-w-[270px]">
              <button
                type="button"
                onClick={() => setMusicDrawerOpen(true)}
                className="flex items-center gap-2 min-w-0 text-left"
              >
                {musicState.track.artwork_url ? (
                  <img
                    src={musicState.track.artwork_url}
                    alt={musicState.track.title}
                    className="w-7 h-7 rounded-full object-cover shrink-0 border border-white/80"
                  />
                ) : (
                  <Music className={`w-3.5 h-3.5 text-[#1A3A24] shrink-0 ${musicState.playing ? 'animate-pulse' : ''}`} />
                )}
                <div className="min-w-0">
                  <div className="text-[9px] font-extrabold uppercase tracking-wider text-[#596B42] leading-none">
                    RAW OS MUSIC{musicState.ytVideoId ? ' · YT' : ''}
                  </div>
                  <div className="text-[11px] font-bold text-[#16281B] truncate leading-tight">{musicState.track.title}</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => storeMusicEngine.toggle()}
                className="w-7 h-7 rounded-full bg-[#1A3A24] text-white flex items-center justify-center shrink-0"
                aria-label="Toggle store music"
              >
                {musicState.playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => setModuleId('ai')}
            title="Open KOJI AI Assistant"
            className="w-12 h-12 rounded-full bg-[#1A3A24] text-white shadow-[0_12px_28px_-6px_rgba(26,58,36,0.6)] border border-white/30 flex items-center justify-center hover:scale-105 transition"
          >
            <MessageSquare className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Slide-Over RAW MUSIK Player Drawer (Overlay — never interrupts POS/KDS/Dashboard!) */}
      {musicDrawerOpen && hasTenantWorkspace && (
        <div
          className="fixed inset-0 z-50 bg-[#0E1E14]/45 backdrop-blur-xs flex justify-end"
          onClick={() => setMusicDrawerOpen(false)}
        >
          <div
            className="w-full max-w-3xl h-full bg-[#EEF2EC]/95 backdrop-blur-2xl border-l border-white/80 shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-white/80 bg-white/60 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#1A3A24] text-white flex items-center justify-center shrink-0">
                  <Music className={`w-4 h-4 ${musicState.playing ? 'animate-pulse' : ''}`} />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-[#16281B] truncate">RAW MUSIK — Pemutar Musik RAW OS</div>
                  <div className="text-[11px] text-[#5A6A5C] truncate">
                    Musik tetap menyala di latar belakang saat panel ditutup.
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setMusicDrawerOpen(false);
                    setModuleId('music_player');
                  }}
                  className="koji-saas-btn-secondary px-3 py-1.5 text-[11px]"
                >
                  Layar Penuh
                </button>
                <button
                  type="button"
                  onClick={() => setMusicDrawerOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/80 border border-white flex items-center justify-center text-[#16281B] hover:bg-white"
                  aria-label="Tutup RAW MUSIK"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              <StoreMusicPlayerStudio api={api} tenantSlug={activeTenant.slug} />
            </div>
          </div>
        </div>
      )}

      {/* Cmd+K Search Palette */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#1A3A24]/30 backdrop-blur-xs flex items-start justify-center pt-20 p-4"
          onClick={() => setSearchOpen(false)}
        >
          <div className="koji-saas-card w-full max-w-md overflow-hidden shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 px-4 py-3 border-b border-[#DCE0DC]">
              <Search className="w-4 h-4 text-[#596B42]" />
              <input
                autoFocus
                className="flex-1 text-sm outline-none bg-transparent text-[#1B281D]"
                placeholder="Jump to any module..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <button type="button" onClick={() => setSearchOpen(false)}>
                <X className="w-4 h-4 text-[#5A6A5C]" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto p-2 space-y-0.5">
              {searchMatches.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setModuleId(item.id);
                    setSearchOpen(false);
                    setSearchQuery('');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#2E3F30] hover:bg-white/80"
                >
                  <item.icon className="w-4 h-4 text-[#596B42]" />
                  <span>{item.label}</span>
                </button>
              ))}
              {searchMatches.length === 0 && (
                <div className="text-center py-6 text-xs text-[#5A6A5C]">No matching modules.</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
