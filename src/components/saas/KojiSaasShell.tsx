import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BedDouble,
  CalendarClock,
  ChefHat,
  ChevronRight,
  ClipboardCheck,
  Coffee,
  Cpu,
  CreditCard,
  Globe,
  Landmark,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  MonitorCheck,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Truck,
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

export type SaasModuleId =
  | 'dashboard'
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
  | 'ops_payroll'
  | 'operations'
  | 'inbox'
  | 'bi_automations'
  | 'ai'
  | 'hospitality'
  | 'billing'
  | 'settings';

const OPS_TAB_BY_MODULE: Partial<Record<SaasModuleId, AdminTab>> = {
  ops_pos: 'pos',
  ops_kds: 'orders',
  ops_floor: 'floor',
  ops_menu: 'products',
  ops_warehouse: 'warehouse',
  ops_procurement: 'procurement',
  ops_cashbook: 'cashbook',
  ops_reports: 'reports',
  ops_attendance: 'attendance',
  ops_payroll: 'payroll',
  operations: 'overview',
};

interface KojiSaasShellProps {
  portalToken: string | null;
  userEmail: string;
  userName: string;
  onSignOut: () => void;
  onBackToStorefront: () => void;
  /** Unified renderer for operational ERP modules without duplicate sidebar/header */
  renderOperations?: (tab: AdminTab) => React.ReactNode;
  /** Legacy fallback node */
  operationsNode?: React.ReactNode;
  /** Existing KOJI SPACE CMS node preserved for flagship 3D tenant */
  flagshipCmsNode?: React.ReactNode;
}

export function KojiSaasShell({
  portalToken,
  userEmail,
  userName,
  onSignOut,
  onBackToStorefront,
  renderOperations,
  operationsNode,
  flagshipCmsNode,
}: KojiSaasShellProps) {
  const [moduleId, setModuleId] = useState<SaasModuleId>('dashboard');
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [context, setContext] = useState<SaasContextResponse | null>(null);
  const [activeTenantId, setActiveTenantId] = useState<string | null>(null);
  const [activeBranchId, setActiveBranchId] = useState<string | null>(null);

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
      if (res.activeTenant) {
        setActiveTenantId(res.activeTenant.id);
      } else if (res.actor?.isPlatformOperator) {
        // Platform Owner (e.g. rawintegrate@gmail.com) with no tenant membership lands directly in Super Admin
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

  const navGroups: Array<{ label: string; items: Array<{ id: SaasModuleId; label: string; icon: React.ComponentType<any>; badge?: string }> }> =
    isPlatform && !hasTenantWorkspace
      ? [
          {
            label: 'Platform Control Plane',
            items: [{ id: 'super_admin', label: 'Super Admin Console', icon: ShieldCheck, badge: 'RDT' }],
          },
        ]
      : [
          {
            label: 'Overview',
            items: [
              { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
              { id: 'ops_reports', label: 'Reports & Analytics', icon: BarChart3 },
            ],
          },
          {
            label: 'POS & Kitchen',
            items: [
              { id: 'tx_engine', label: 'Transaction Engine', icon: Cpu, badge: 'LIVE' },
              { id: 'ops_pos', label: 'Kasir / POS', icon: MonitorCheck },
              { id: 'ops_kds', label: 'Dapur & Bar (KDS)', icon: ChefHat },
              { id: 'ops_floor', label: 'Denah Meja', icon: MapPin },
              { id: 'ops_menu', label: 'Menu & Harga', icon: Coffee },
            ],
          },
          {
            label: 'Commerce & Website',
            items: [
              { id: 'website', label: activeTenant.websiteType === 'flagship_3d' ? 'Flagship 3D Site' : 'Website Builder', icon: Globe },
              { id: 'commerce', label: 'Commerce & Orders', icon: ShoppingBag },
            ],
          },
          {
            label: 'Inventory & Finance',
            items: [
              { id: 'ops_warehouse', label: 'Stok & Gudang', icon: Package },
              { id: 'ops_procurement', label: 'Supplier & PO', icon: Truck },
              { id: 'finance_ledger', label: 'Finance & Ledger', icon: Landmark },
              { id: 'ops_cashbook', label: 'Cashbook', icon: Wallet },
            ],
          },
          {
            label: 'Team & HR',
            items: [
              { id: 'ops_attendance', label: 'Roster & Absensi', icon: CalendarClock },
              { id: 'ops_payroll', label: 'Payroll & Tim', icon: ClipboardCheck },
            ],
          },
          {
            label: 'Customer & AI',
            items: [
              { id: 'inbox', label: 'Unified Inbox', icon: MessageSquare },
              { id: 'bi_automations', label: 'CRM, BI & Automations', icon: Store },
              { id: 'hospitality', label: 'Hospitality', icon: BedDouble },
              { id: 'ai', label: 'KOJI AI', icon: Sparkles },
            ],
          },
          {
            label: 'Administration',
            items: [
              { id: 'billing', label: 'Subscription', icon: CreditCard },
              { id: 'settings', label: 'Team & Security', icon: Settings },
              ...(isPlatform
                ? [{ id: 'super_admin' as SaasModuleId, label: 'Super Admin', icon: ShieldCheck, badge: 'RDT' }]
                : []),
            ],
          },
        ];

  const allNavItems = navGroups.flatMap((g) => g.items);
  const activeNav = allNavItems.find((i) => i.id === moduleId);
  const searchMatches = allNavItems.filter((i) => i.label.toLowerCase().includes(searchQuery.trim().toLowerCase()));

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="h-14 px-3.5 border-b border-zinc-200 flex items-center justify-between gap-2 shrink-0">
        {!collapsed && (
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#596B42]" />
              <span className="font-bold text-sm tracking-tight text-zinc-900">KOJI</span>
              <span className="text-[10px] font-medium text-zinc-400">SaaS</span>
            </div>
            <div className="text-[10px] text-zinc-400 truncate">by RAW DIGITAL TECH</div>
          </div>
        )}
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="hidden md:flex p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100"
          aria-label="Toggle sidebar"
        >
          {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="md:hidden p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100"
          aria-label="Close sidebar"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5">
        {navGroups.map((group) => (
          <div key={group.label}>
            {!collapsed && (
              <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                {group.label}
              </div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active = moduleId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => { setModuleId(item.id); setMobileNavOpen(false); }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors relative ${
                      active
                        ? 'bg-[#596B42]/10 text-[#26382B]'
                        : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
                    }`}
                  >
                    {active && <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-r bg-[#596B42]" />}
                    <item.icon className="w-4 h-4 shrink-0" />
                    {!collapsed && <span className="truncate flex-1 text-left">{item.label}</span>}
                    {!collapsed && item.badge && (
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-zinc-900 text-white">{item.badge}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-zinc-200 space-y-1.5">
        {!collapsed && (
          <div className="px-2 py-1">
            <div className="text-xs font-semibold text-zinc-900 truncate">{userName}</div>
            <div className="text-[11px] text-zinc-500 truncate">{userEmail}</div>
          </div>
        )}
        <button
          type="button"
          onClick={onSignOut}
          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-zinc-600 hover:bg-zinc-100 hover:text-red-700"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!collapsed && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="koji-saas-root min-h-[100dvh] flex">
      {/* Desktop & Tablet Sidebar (Glass Chrome) */}
      <aside className={`hidden md:flex flex-col bg-white/80 backdrop-blur-xl border-r border-[#DCE0DC] shrink-0 transition-all shadow-[1px_0_0_rgba(255,255,255,0.8)] ${collapsed ? 'w-[64px]' : 'w-[238px]'}`}>
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-[#26382B]/40 backdrop-blur-[2px]" onClick={() => setMobileNavOpen(false)} />
          <aside className="relative z-10 w-[264px] max-w-[85vw] bg-white/95 backdrop-blur-xl h-full shadow-2xl border-r border-[#DCE0DC]">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Topbar (Glass Chrome iOS) */}
        <header className="h-14 bg-white/75 backdrop-blur-xl border-b border-[#DCE0DC] px-3 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-20 shadow-[0_1px_0_rgba(255,255,255,0.85)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <button type="button" onClick={() => setMobileNavOpen(true)} className="md:hidden p-1.5 rounded-lg hover:bg-zinc-100" aria-label="Open menu">
              <Menu className="w-5 h-5 text-zinc-700" />
            </button>
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-zinc-500">
              <span className="font-medium text-zinc-900 truncate max-w-[140px]">{activeTenant.name}</span>
              <ChevronRight className="w-3.5 h-3.5 text-zinc-400" />
              <span className="text-zinc-600">{activeNav?.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Global Search Trigger */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="koji-saas-btn-secondary px-2.5 py-1.5 text-xs inline-flex items-center gap-2 text-zinc-500"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Search modules...</span>
              <kbd className="hidden md:inline text-[10px] px-1 rounded bg-zinc-100 border border-zinc-200">⌘K</kbd>
            </button>

            {/* Tenant Switcher */}
            {(context?.memberships?.length || 0) > 1 && (
              <select
                className="koji-saas-input text-xs py-1.5 w-auto max-w-[160px]"
                value={activeTenant.id}
                onChange={(e) => void refreshContext(e.target.value)}
              >
                {context!.memberships.map((m) => (
                  <option key={m.tenantId} value={m.tenantId}>{m.tenantName}</option>
                ))}
              </select>
            )}

            {/* Branch Switcher */}
            {(context?.branches?.length || 0) > 0 && (
              <select
                className="hidden sm:block koji-saas-input text-xs py-1.5 w-auto max-w-[180px]"
                value={activeBranchId || ''}
                onChange={(e) => setActiveBranchId(e.target.value)}
              >
                {context!.branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            )}

            {hasTenantWorkspace && (
              <a
                href={`/t/${activeTenant.slug}`}
                onClick={(e) => {
                  if (activeTenant.slug === 'koji-space') {
                    e.preventDefault();
                    window.location.href = '/t/koji-space';
                  }
                }}
                className="koji-saas-btn-secondary px-2.5 py-1.5 text-xs hidden sm:inline-flex items-center gap-1"
              >
                <Globe className="w-3.5 h-3.5" />Storefront
              </a>
            )}
          </div>
        </header>

        {/* Module Body */}
        <main className={`flex-1 min-w-0 ${OPS_TAB_BY_MODULE[moduleId] ? 'p-0' : 'p-4 sm:p-6 max-w-[1440px] w-full mx-auto'}`}>
          {moduleId === 'dashboard' && (
            <DashboardOverview
              api={api}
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
          {moduleId === 'commerce' && (
            <CommerceStudio api={api} tenantSlug={activeTenant.slug} />
          )}
          {moduleId === 'tx_engine' && (
            <TransactionEngineStudio
              api={api}
              tenantSlug={activeTenant.slug}
              activeBranchId={activeBranchId}
            />
          )}
          {moduleId === 'finance_ledger' && (
            <FinanceLedgerStudio api={api} tenantSlug={activeTenant.slug} />
          )}
          {OPS_TAB_BY_MODULE[moduleId] && (
            <div className="w-full min-h-[calc(100dvh-56px)]">
              {renderOperations ? renderOperations(OPS_TAB_BY_MODULE[moduleId]!) : operationsNode}
            </div>
          )}
          {moduleId === 'inbox' && (
            <UnifiedInboxStudio api={api} tenantSlug={activeTenant.slug} />
          )}
          {moduleId === 'bi_automations' && (
            <BiCrmAutomationStudio api={api} tenantSlug={activeTenant.slug} />
          )}
          {moduleId === 'ai' && (
            <KojiAiStudio api={api} tenantSlug={activeTenant.slug} />
          )}
          {moduleId === 'hospitality' && (
            <HospitalityStudio api={api} tenantSlug={activeTenant.slug} />
          )}
          {moduleId === 'billing' && (
            <SubscriptionBillingPanel api={api} tenantSlug={activeTenant.slug} />
          )}
          {moduleId === 'settings' && (
            <SettingsSecurityPanel api={api} tenantSlug={activeTenant.slug} />
          )}
        </main>
      </div>

      {/* Cmd+K Search Palette */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 bg-zinc-900/40 backdrop-blur-[2px] flex items-start justify-center pt-20 p-4" onClick={() => setSearchOpen(false)}>
          <div className="koji-saas-card w-full max-w-md overflow-hidden shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 px-3.5 py-2.5 border-b border-zinc-200">
              <Search className="w-4 h-4 text-zinc-400" />
              <input
                autoFocus
                className="flex-1 text-sm outline-none bg-transparent"
                placeholder="Jump to module..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <button type="button" onClick={() => setSearchOpen(false)}><X className="w-4 h-4 text-zinc-400" /></button>
            </div>
            <div className="max-h-72 overflow-y-auto p-1.5">
              {searchMatches.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { setModuleId(item.id); setSearchOpen(false); setSearchQuery(''); }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                >
                  <item.icon className="w-4 h-4 text-zinc-500" />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
