import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  ChevronLeft,
  ChevronRight,
  FlaskConical,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  Search,
  ShieldCheck,
  Smartphone,
  Workflow,
  X,
} from 'lucide-react';
import { KojiSaasWordmark } from '../shared/KojiBrand';
import { KojiThemeSwitch } from './KojiThemeSwitch';
import { useMarketingTheme } from '../marketing/MarketingThemeContext';

export interface WorkspaceNavItem {
  id: string;
  label: string;
  path: string;
  icon: React.ReactNode;
  badge?: string;
}

interface KojiWorkspaceShellProps {
  activePortal: 'builders' | 'enterprise' | 'rnd';
  title: string;
  subtitle: string;
  tenantName: string;
  actorEmail?: string;
  canAccessPlatform?: boolean;
  canAccessRnd?: boolean;
  navigatePortal: (path: string) => void;
  signOut: () => void;
  children: React.ReactNode;
}

/**
 * KOJI Back Office V3.0 Unified Application Shell:
 * - Collapsible Left Sidebar (248px expanded / 76px collapsed icon rail)
 * - Selective Glass Sticky Topbar with Tenant Context, Breadcrumbs & Cmd/Ctrl+K Command Palette
 * - Mobile Slide-Over Drawer & Floating Mobile Bottom Navbar (<600px)
 */
export function KojiWorkspaceShell({
  activePortal,
  title,
  subtitle,
  tenantName,
  actorEmail,
  canAccessPlatform,
  canAccessRnd = true,
  navigatePortal,
  signOut,
  children,
}: KojiWorkspaceShellProps) {
  const { isDark } = useMarketingTheme();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');

  const navItems: WorkspaceNavItem[] = useMemo(
    () => [
      { id: 'app', label: 'Core Back Office', path: '/app', icon: <LayoutDashboard className="w-4 h-4 shrink-0" /> },
      { id: 'builders', label: 'Dynamic Builders', path: '/builders', icon: <Workflow className="w-4 h-4 shrink-0" /> },
      { id: 'enterprise', label: 'Enterprise Ops & Storefront', path: '/enterprise', icon: <Building2 className="w-4 h-4 shrink-0" /> },
      ...(canAccessRnd
        ? [{ id: 'rnd', label: 'KOJI R&D Studio', path: '/rnd', icon: <FlaskConical className="w-4 h-4 shrink-0" /> }]
        : []),
      { id: 'staff', label: 'Staff Mobile Hub', path: '/staff', icon: <Smartphone className="w-4 h-4 shrink-0" /> },
      ...(canAccessPlatform
        ? [{ id: 'platform', label: 'Platform Superadmin', path: '/platform', icon: <ShieldCheck className="w-4 h-4 shrink-0" />, badge: 'HQ' }]
        : []),
    ],
    [canAccessPlatform, canAccessRnd]
  );

  // Global Cmd/Ctrl+K Command Palette shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const filteredCmdItems = useMemo(() => {
    const q = cmdQuery.trim().toLowerCase();
    if (!q) return navItems;
    return navItems.filter((n) => n.label.toLowerCase().includes(q) || n.path.toLowerCase().includes(q));
  }, [navItems, cmdQuery]);

  const handleGo = (path: string) => {
    setDrawerOpen(false);
    setCmdOpen(false);
    setCmdQuery('');
    navigatePortal(path);
  };

  const sidebarContent = (isCompact: boolean) => (
    <div className="flex flex-col justify-between h-full">
      <div className="space-y-6">
        <div className="px-2 pt-1 flex items-center justify-between gap-2">
          {!isCompact ? (
            <div className="space-y-1 min-w-0">
              <KojiSaasWordmark dark heightPx={20} />
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#F2763A] truncate">
                {tenantName}
              </p>
            </div>
          ) : (
            <span className="w-9 h-9 rounded-xl bg-[#E85B19] text-white font-extrabold text-sm flex items-center justify-center mx-auto">
              K
            </span>
          )}
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close Sidebar"
            className="lg:hidden w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav aria-label="KOJI Workspace Sidebar" className="space-y-1">
          {!isCompact && (
            <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-white/40">
              Workspaces
            </p>
          )}
          {navItems.map((item) => {
            const active = item.id === activePortal;
            return (
              <button
                key={item.id}
                type="button"
                title={item.label}
                onClick={() => handleGo(item.path)}
                className={`w-full flex items-center ${isCompact ? 'justify-center px-2' : 'justify-between px-3'} py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#E85B19] text-white shadow-sm shadow-[#E85B19]/30'
                    : 'text-white/75 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className={`flex items-center ${isCompact ? '' : 'gap-2.5'} truncate`}>
                  {item.icon}
                  {!isCompact && <span className="truncate">{item.label}</span>}
                </span>
                {!isCompact && item.badge && (
                  <span className="px-1.5 py-0.5 rounded-md bg-white/15 text-[10px] font-bold">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="pt-5 border-t border-white/10 space-y-1.5 text-xs">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          data-testid="sidebar-collapse-toggle"
          className={`hidden lg:flex w-full items-center ${isCompact ? 'justify-center px-2' : 'gap-2 px-3'} py-2 rounded-xl text-white/60 hover:bg-white/10 hover:text-white cursor-pointer`}
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          {!isCompact && <span>Collapse Rail</span>}
        </button>
        {!isCompact && actorEmail && (
          <p className="px-3 pb-1 text-[11px] text-white/50 truncate" title={actorEmail}>
            {actorEmail}
          </p>
        )}
        <button
          type="button"
          title="Switch Portal"
          onClick={() => handleGo('/auth')}
          className={`w-full flex items-center ${isCompact ? 'justify-center px-2' : 'gap-2 px-3'} py-2 rounded-xl text-white/75 hover:bg-white/10 hover:text-white cursor-pointer`}
        >
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
          {!isCompact && <span>Switch Portal</span>}
        </button>
        <button
          type="button"
          title="Sign Out"
          onClick={signOut}
          className={`w-full flex items-center ${isCompact ? 'justify-center px-2' : 'gap-2 px-3'} py-2 rounded-xl text-white/75 hover:bg-red-500/20 hover:text-red-200 cursor-pointer`}
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          {!isCompact && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="koji-portal-shell min-h-screen bg-[var(--koji-v3-canvas)] text-[var(--koji-v3-text)] flex flex-col lg:flex-row font-sans">
      {/* Persistent Collapsible Desktop Left Sidebar (248px / 76px) */}
      <aside
        className={`hidden lg:flex shrink-0 bg-[#181B1D] text-white flex-col p-4 sticky top-0 h-screen overflow-y-auto transition-all duration-200 ${
          collapsed ? 'w-[76px]' : 'w-[248px]'
        }`}
      >
        {sidebarContent(collapsed)}
      </aside>

      {/* Mobile Slide-Over Sidebar Drawer */}
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-[264px] max-w-[85vw] bg-[#181B1D] text-white h-full p-4 shadow-2xl overflow-y-auto">
            {sidebarContent(false)}
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col pb-20 lg:pb-0">
        {/* Selective Glass Sticky Topbar */}
        <header className="koji-glass-topbar sticky top-0 z-20 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open Workspace Sidebar"
              className="lg:hidden w-9 h-9 rounded-xl border border-[#DFE3DB] bg-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-extrabold truncate">{title}</h1>
                <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full bg-[#FFF1E8] text-[#CE480F] text-[10px] font-bold uppercase shrink-0">
                  {tenantName}
                </span>
              </div>
              <p className="text-[11px] text-[#64676D] truncate">{subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              data-testid="cmd-palette-trigger"
              className="hidden md:inline-flex items-center gap-2 px-3 h-9 rounded-xl border border-[#DFE3DB] bg-white/80 text-xs text-[#64676D] hover:border-[#E85B19] cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Search...</span>
              <kbd className="px-1.5 py-0.5 rounded bg-[#ECEDE9] text-[10px] font-mono font-bold text-[#25292B]">
                ⌘K
              </kbd>
            </button>
            <div className="hidden sm:flex lg:hidden items-center mr-1">
              <KojiSaasWordmark dark={isDark} heightPx={18} />
            </div>
            <KojiThemeSwitch />
            <button
              type="button"
              onClick={() => navigatePortal('/app')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 h-9 rounded-xl border border-[#DFE3DB] text-xs font-semibold hover:border-[#E85B19] cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5 text-[#E85B19]" />
              <span>Core Back Office</span>
            </button>
          </div>
        </header>

        <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>

      {/* Cmd/Ctrl+K Authorized Command Palette */}
      {cmdOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-start justify-center pt-20 p-4">
          <div className="koji-glass-overlay w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--koji-v3-border)]">
              <Search className="w-4 h-4 text-[#E85B19]" />
              <input
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Jump to an authorized workspace..."
                className="flex-1 bg-transparent text-sm outline-none"
              />
              <button type="button" onClick={() => setCmdOpen(false)} className="text-xs font-bold text-[#858D90] cursor-pointer">
                ESC
              </button>
            </div>
            <div className="p-2 max-h-72 overflow-y-auto space-y-1">
              {filteredCmdItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleGo(item.path)}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold hover:bg-[#FFF1E8] hover:text-[#CE480F] transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">{item.icon}<span>{item.label}</span></span>
                  <span className="font-mono text-[10px] opacity-60">{item.path}</span>
                </button>
              ))}
              {filteredCmdItems.length === 0 && (
                <p className="text-xs text-[#64676D] text-center py-6">No matching authorized destination.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Floating Glass Mobile Bottom Navbar (<600px) */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-30 px-3 pb-3 pt-1 pointer-events-none">
        <nav
          aria-label="Mobile Workspace Navigation"
          className="pointer-events-auto max-w-md mx-auto bg-white/92 backdrop-blur-md border border-[#DFE3DB] rounded-[22px] shadow-[0_10px_30px_rgba(24,27,29,0.14)] px-1.5 py-1.5"
        >
          <div className="grid grid-cols-5 items-center">
            {[
              { id: 'app', label: 'POS / Ops', path: '/app', icon: LayoutDashboard },
              { id: 'builders', label: 'Builders', path: '/builders', icon: Workflow },
              { id: 'enterprise', label: 'Enterprise', path: '/enterprise', icon: Building2 },
              { id: 'rnd', label: 'R&D', path: '/rnd', icon: FlaskConical },
              { id: 'menu', label: 'More', path: '', icon: Menu },
            ].map((item) => {
              const Icon = item.icon;
              const active = item.id === activePortal;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => (item.id === 'menu' ? setDrawerOpen(true) : handleGo(item.path))}
                  className={`relative flex flex-col items-center justify-center py-1.5 gap-0.5 min-h-[46px] rounded-2xl transition-colors cursor-pointer ${
                    active ? 'text-[#E85B19]' : 'text-[#64676D] hover:text-[#181B1D]'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px]" />
                  <span className="text-[10px] font-semibold leading-tight whitespace-nowrap">{item.label}</span>
                  {active && <span className="absolute bottom-0.5 w-6 h-[3px] rounded-full bg-[#E85B19]" />}
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
