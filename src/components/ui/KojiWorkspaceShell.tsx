import React, { useState } from 'react';
import {
  ArrowLeft,
  Building2,
  FlaskConical,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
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
 * Unified KOJI Operational Workspace Shell (Sidebar + Sticky Glass Header + Floating Mobile Bottom Navbar + Drawer).
 * Eliminates flat top-bar-only layouts across /builders, /enterprise, and /rnd.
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

  const navItems: WorkspaceNavItem[] = [
    {
      id: 'app',
      label: 'Core Back Office',
      path: '/app',
      icon: <LayoutDashboard className="w-4 h-4" />,
    },
    {
      id: 'builders',
      label: 'Dynamic Builders',
      path: '/builders',
      icon: <Workflow className="w-4 h-4" />,
    },
    {
      id: 'enterprise',
      label: 'Enterprise Ops & Storefront',
      path: '/enterprise',
      icon: <Building2 className="w-4 h-4" />,
    },
    ...(canAccessRnd
      ? [
          {
            id: 'rnd',
            label: 'KOJI R&D Studio',
            path: '/rnd',
            icon: <FlaskConical className="w-4 h-4" />,
          },
        ]
      : []),
    {
      id: 'staff',
      label: 'Staff Mobile Hub',
      path: '/staff',
      icon: <Smartphone className="w-4 h-4" />,
    },
    ...(canAccessPlatform
      ? [
          {
            id: 'platform',
            label: 'Platform Superadmin',
            path: '/platform',
            icon: <ShieldCheck className="w-4 h-4" />,
            badge: 'HQ',
          },
        ]
      : []),
  ];

  const handleGo = (path: string) => {
    setDrawerOpen(false);
    navigatePortal(path);
  };

  const sidebarContent = (
    <div className="flex flex-col justify-between h-full">
      <div className="space-y-6">
        <div className="px-2 pt-1 flex items-center justify-between gap-2">
          <div className="space-y-1">
            <KojiSaasWordmark dark heightPx={20} />
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#F2763A] truncate max-w-[180px]">
              {tenantName}
            </p>
          </div>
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
          <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-white/40">
            Workspaces
          </p>
          {navItems.map((item) => {
            const active = item.id === activePortal;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleGo(item.path)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#E85B19] text-white shadow-sm shadow-[#E85B19]/30'
                    : 'text-white/75 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge && (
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
        {actorEmail && (
          <p className="px-3 pb-2 text-[11px] text-white/50 truncate" title={actorEmail}>
            {actorEmail}
          </p>
        )}
        <button
          type="button"
          onClick={() => handleGo('/auth')}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-white/75 hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Switch Portal</span>
        </button>
        <button
          type="button"
          onClick={signOut}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-white/75 hover:bg-red-500/20 hover:text-red-200 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="koji-portal-shell min-h-screen bg-[#F7F6F2] text-[#181B1D] flex flex-col lg:flex-row font-sans">
      {/* Persistent Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 shrink-0 bg-[#181B1D] text-white flex-col p-4 sticky top-0 h-screen overflow-y-auto">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Sidebar Drawer */}
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-[#181B1D] text-white h-full p-4 shadow-2xl overflow-y-auto">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col pb-20 lg:pb-0">
        {/* Clean Sticky Glass Header */}
        <header className="sticky top-0 z-20 px-4 sm:px-6 py-3 bg-white/88 backdrop-blur-md border-b border-[#DFE3DB] flex items-center justify-between gap-3">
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

      {/* Floating Glass Mobile Bottom Navbar (koji-space native feel) */}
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
                  <span className="text-[10px] font-semibold leading-tight whitespace-nowrap">
                    {item.label}
                  </span>
                  {active && (
                    <span className="absolute bottom-0.5 w-6 h-[3px] rounded-full bg-[#E85B19]" />
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
