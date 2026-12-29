import React, { useEffect, useState } from 'react';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Menu,
  Search,
  X,
} from 'lucide-react';
import { useI18n } from '../../context/I18nContext';
import { KojiHorizontalWordmark, KojiLogoMark } from '../shared/KojiBrand';
import { CommandItem, CommandPalette, LanguageToggle } from '../ui';

export interface NavItem {
  id: string;
  label: string;
  group?: string;
  icon: React.ReactNode;
  badge?: string | number;
}

export function KojiAppShell({
  portalLabel,
  navItems,
  activeNavId,
  onSelectNav,
  contextLabel,
  contextOptions,
  activeContext,
  onChangeContext,
  userName = 'Adhib Bagus',
  userRole = 'Owner',
  headerActions,
  commandItems,
  children,
}: {
  portalLabel: string;
  navItems: NavItem[];
  activeNavId: string;
  onSelectNav: (id: string) => void;
  contextLabel?: string;
  contextOptions?: string[];
  activeContext?: string;
  onChangeContext?: (val: string) => void;
  userName?: string;
  userRole?: string;
  headerActions?: React.ReactNode;
  commandItems?: CommandItem[];
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const defaultCommands: CommandItem[] =
    commandItems ||
    navItems.map((n) => ({
      id: n.id,
      label: n.label,
      group: n.group || portalLabel,
      icon: n.icon,
      onSelect: () => onSelectNav(n.id),
    }));

  const grouped = navItems.reduce<Record<string, NavItem[]>>((acc, item) => {
    const g = item.group || 'Workspace';
    if (!acc[g]) acc[g] = [];
    acc[g].push(item);
    return acc;
  }, {});

  const SidebarContent = (
    <div className="flex flex-col h-full">
      <div className="h-14 px-4 flex items-center justify-between border-b border-[#E3E5E8]">
        {collapsed ? (
          <KojiLogoMark heightPx={26} />
        ) : (
          <div className="flex items-center gap-2.5 min-w-0">
            <KojiHorizontalWordmark heightPx={22} />
          </div>
        )}
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={t('Toggle sidebar', 'Ubah lebar sidebar')}
          className="hidden lg:inline-flex w-7 h-7 rounded-lg items-center justify-center text-[#64676D] hover:text-[#17181B] hover:bg-[#F0F1F3] cursor-pointer"
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      {!collapsed && (
        <div className="px-4 py-2.5 border-b border-[#EDF0F4] bg-[#F5F6F8]/70">
          <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#CE480F]">
            {portalLabel}
          </div>
        </div>
      )}

      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {Object.entries(grouped).map(([groupName, items]) => (
          <div key={groupName}>
            {!collapsed && (
              <div className="px-2.5 mb-1.5 text-[10px] font-bold uppercase tracking-[0.09em] text-[#858992]">
                {groupName}
              </div>
            )}
            <div className="space-y-0.5">
              {items.map((item) => {
                const active = item.id === activeNavId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectNav(item.id);
                      setMobileOpen(false);
                    }}
                    title={collapsed ? item.label : undefined}
                    className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-[10px] text-[13px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#FFF1E8] text-[#A9360C] font-semibold'
                        : 'text-[#64676D] hover:text-[#17181B] hover:bg-[#F5F6F8]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={`shrink-0 ${active ? 'text-[#E85B19]' : 'text-[#64676D]'}`}>
                        {item.icon}
                      </span>
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </div>
                    {!collapsed && item.badge !== undefined && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-white border border-[#E3E5E8] text-[#64676D] tabular-nums">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F5F6F8] text-[#17181B] flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col bg-white border-r border-[#E3E5E8] shrink-0 transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-[248px]'
        }`}
      >
        {SidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-[#101214]/45 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-[264px] max-w-[85vw] bg-white h-full border-r border-[#E3E5E8] shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="absolute right-3 top-3.5 w-8 h-8 rounded-lg flex items-center justify-center text-[#64676D] hover:bg-[#F0F1F3]"
            >
              <X className="w-4 h-4" />
            </button>
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Layer 4: Apple-Inspired Floating Glass Topbar */}
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 koji-glass border-x-0 border-t-0 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="lg:hidden w-9 h-9 rounded-[10px] border border-[#E3E5E8] bg-white flex items-center justify-center text-[#17181B]"
            >
              <Menu className="w-4 h-4" />
            </button>

            {contextOptions && contextOptions.length > 0 && onChangeContext && (
              <div className="flex items-center gap-2 min-w-0">
                {contextLabel && (
                  <span className="hidden sm:inline text-xs font-medium text-[#64676D]">
                    {contextLabel}:
                  </span>
                )}
                <select
                  value={activeContext}
                  onChange={(e) => onChangeContext(e.target.value)}
                  className="h-8 px-2.5 rounded-[9px] border border-[#E3E5E8] bg-white text-xs font-semibold text-[#17181B] focus:outline-none focus:border-[#E85B19] max-w-[200px] truncate cursor-pointer"
                >
                  {contextOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="hidden sm:inline-flex items-center gap-2 h-8 px-3 rounded-[9px] border border-[#E3E5E8] bg-white/80 hover:bg-white text-xs text-[#64676D] cursor-pointer transition-colors"
            >
              <Search className="w-3.5 h-3.5" />
              <span>{t('Search…', 'Cari…')}</span>
              <kbd className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-[#F5F6F8] border border-[#E3E5E8] text-[#64676D]">
                ⌘K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {headerActions}
            <LanguageToggle />
            <button
              type="button"
              aria-label={t('Notifications', 'Notifikasi')}
              className="w-8 h-8 rounded-[9px] border border-[#E3E5E8] bg-white flex items-center justify-center text-[#64676D] hover:text-[#17181B] relative cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              <span className="w-2 h-2 rounded-full bg-[#E85B19] absolute top-1.5 right-1.5" />
            </button>
            <div className="hidden md:flex items-center gap-2 pl-2.5 border-l border-[#E3E5E8]">
              <div className="w-7 h-7 rounded-full bg-[#FFF1E8] text-[#CE480F] text-xs font-bold flex items-center justify-center">
                {userName.slice(0, 2).toUpperCase()}
              </div>
              <div className="leading-tight">
                <div className="text-xs font-semibold text-[#17181B]">{userName}</div>
                <div className="text-[10px] text-[#64676D]">{userRole}</div>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>

      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} items={defaultCommands} />
    </div>
  );
}
