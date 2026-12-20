import React from 'react';
import {
  Box,
  ChevronRight,
  Clock,
  Coffee,
  HelpCircle,
  Home,
  LayoutGrid,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  MessageCircle,
  QrCode,
  Radio,
  Settings,
  ShoppingCart,
  Sparkles,
  Trophy,
  User,
  Utensils,
  Wifi,
  X,
} from 'lucide-react';
import { useKoji } from '../../context/KojiContext';
import { buildScrimStyle } from '../../data/kojiData';
import { AppRoute } from '../../types/koji';
import { CoffeeBreakSticker, KojiLogoMark } from '../shared/KojiBrand';
import { PWAInstallButton } from '../shared/PWAInstallPrompt';

export function DesktopHeader() {
  const {
    route,
    navigate,
    cartCount,
    setDrawerOpen,
    setQrScannerOpen,
    customer,
    logout,
    siteConfig,
  } = useKoji();
  if (route === 'auth' || route === 'back_office') return null;

  const isGuestMode = customer.isGuest || !customer.isAuthenticated;

  const navLinks: { id: AppRoute; label: string }[] = isGuestMode
    ? [
        { id: 'home', label: 'Home' },
        { id: 'landing', label: 'About Koji' },
        { id: 'wifi', label: 'Wi-Fi' },
      ]
    : [
        { id: 'home', label: 'Home' },
        { id: 'catalog', label: 'Menu' },
        { id: 'bundle', label: 'Bundle' },
        { id: 'loyalty', label: 'Misi & Voucher' },
        { id: 'my_koji', label: 'My Koji' },
      ];

  return (
    <header className="hidden lg:block sticky top-0 z-40 ios-glass-chrome">
      <div className="max-w-7xl mx-auto px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => navigate('home')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
        >
          <KojiLogoMark
            variant={siteConfig.branding.logoVariant}
            customLogoUrl={siteConfig.branding.customLogoUrl}
            darkLogoUrl={siteConfig.branding.darkLogoUrl}
            heightPx={siteConfig.branding.desktopLogoHeightPx}
            className="w-8 h-8"
          />
          <span className="text-lg tracking-tight text-koji-forest">
            <span className="font-normal">{siteConfig.branding.brandPrefix}</span>
            <span className="font-extrabold"> {siteConfig.branding.brandBold}</span>
          </span>
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav className="flex items-center gap-7 text-sm font-medium text-koji-ink/75">
          {navLinks.map((link) => {
            const active =
              route === link.id ||
              (!isGuestMode && link.id === 'home' && route === 'landing') ||
              (!isGuestMode &&
                link.id === 'my_koji' &&
                ['member_guide', 'chat', 'wifi', 'settings'].includes(route));
            return (
              <button
                key={link.id}
                type="button"
                onClick={() => navigate(link.id)}
                className={`whitespace-nowrap shrink-0 transition-colors hover:text-koji-green relative py-1 ${
                  active ? 'text-koji-green font-bold' : ''
                }`}
              >
                {link.label}
                {active && (
                  <span className="absolute left-0 right-0 -bottom-0.5 h-0.5 rounded-full bg-koji-cta" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Guest Join CTA OR Member Cart + Order Action */}
        {isGuestMode ? (
          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton variant="pill" />
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Menu Tamu"
              className="w-10 h-10 rounded-2xl bg-white border border-koji-border text-koji-green hover:bg-koji-sage flex items-center justify-center transition-colors"
            >
              <Menu className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => logout()}
              className="px-5 py-2.5 rounded-full bg-koji-cta hover:bg-koji-cta-hover text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors shadow-sm shadow-koji-cta/25"
            >
              Join Koji
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton variant="pill" />
            <button
              type="button"
              onClick={() => setQrScannerOpen(true)}
              aria-label="Scan QR Meja & Wi-Fi"
              className="w-10 h-10 rounded-full ios-glass-btn text-koji-green hover:bg-white flex items-center justify-center transition-colors"
            >
              <QrCode className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate('cart')}
              aria-label="Keranjang Belanja"
              className="relative w-10 h-10 rounded-full ios-glass-btn text-koji-green hover:bg-white flex items-center justify-center transition-colors"
            >
              <ShoppingCart className="w-4 h-4" />
              {cartCount > 0 && (
                <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-koji-vermilion text-white text-[10px] font-bold flex items-center justify-center tabular-nums shadow-xs">
                  {cartCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Menu Lainnya"
              className="w-10 h-10 rounded-2xl bg-white border border-koji-border text-koji-green hover:bg-koji-sage flex items-center justify-center transition-colors"
            >
              <Menu className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => navigate('order_mode')}
              className="px-5 py-2.5 rounded-full bg-koji-cta hover:bg-koji-cta-hover text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors shadow-sm shadow-koji-cta/25"
            >
              Pesan Sekarang
            </button>
          </div>
        )}
      </div>
    </header>
  );
}

export function MobileBottomNav() {
  const { route, navigate, customer, logout } = useKoji();

  const hiddenRoutes: AppRoute[] = [
    'auth',
    'back_office',
    'qris_payment',
    'chat',
    'cart',
    'checkout',
    'order_mode',
    'dine_in',
    'takeaway',
    'shipping',
    'order_detail',
  ];
  if (hiddenRoutes.includes(route)) return null;

  const isGuestMode = customer.isGuest || !customer.isAuthenticated;

  // Strictly isolated Guest Mobile Bottom Nav: ONLY 4 public items
  if (isGuestMode) {
    const guestItems: {
      id: AppRoute | 'join';
      label: string;
      icon: React.ComponentType<{ className?: string }>;
    }[] = [
      { id: 'home', label: 'Home', icon: Home },
      { id: 'landing', label: 'About Koji', icon: Coffee },
      { id: 'wifi', label: 'Wi-Fi', icon: Wifi },
      { id: 'join', label: 'Join Koji', icon: LogIn },
    ];

    return (
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 px-3 pb-3 pt-1 pointer-events-none">
        <nav
          aria-label="Navigasi Mode Tamu"
          className="pointer-events-auto max-w-md mx-auto glassmorphism bg-white/88 rounded-[22px] shadow-[0_8px_28px_rgba(11,40,29,0.12)] px-1.5 py-1.5"
        >
          <div className="grid grid-cols-4 items-center">
            {guestItems.map((item) => {
              const Icon = item.icon;
              const active = item.id !== 'join' && route === item.id;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => (item.id === 'join' ? logout() : navigate(item.id))}
                  className={`relative flex flex-col items-center justify-center py-1.5 gap-0.5 min-h-[48px] rounded-2xl transition-colors ${
                    item.id === 'join'
                      ? 'text-koji-green font-bold'
                      : active
                      ? 'text-koji-cta'
                      : 'text-koji-ink/65 hover:text-koji-green'
                  }`}
                >
                  <Icon className="w-[20px] h-[20px]" />
                  <span className="text-[9.5px] sm:text-[10px] font-semibold leading-tight whitespace-nowrap tracking-tight">
                    {item.label}
                  </span>
                  {active && (
                    <span className="absolute bottom-0.5 w-7 h-[3px] rounded-full bg-koji-cta" />
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    );
  }

  const items: {
    id: AppRoute;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'catalog', label: 'Menu', icon: LayoutGrid },
    { id: 'bundle', label: 'Bundle', icon: Box },
    {
      id: route === 'loyalty' ? 'loyalty' : 'order_mode',
      label: route === 'loyalty' ? 'Misi' : 'Metode Order',
      icon: route === 'loyalty' ? Trophy : Radio,
    },
    {
      id: route === 'my_koji' ? 'my_koji' : 'track',
      label: route === 'my_koji' ? 'My Koji' : 'Track',
      icon: route === 'my_koji' ? User : Clock,
    },
  ];

  const isActive = (id: AppRoute) => {
    if (id === 'order_mode') {
      return ['order_mode', 'dine_in', 'takeaway', 'shipping'].includes(route);
    }
    if (id === 'track') {
      return ['track', 'order_detail'].includes(route);
    }
    return route === id;
  };

  return (
    <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 px-3 pb-3 pt-1 pointer-events-none">
      <nav
        aria-label="Navigasi Utama"
        className="pointer-events-auto max-w-md mx-auto glassmorphism bg-white/88 rounded-[22px] shadow-[0_8px_28px_rgba(11,40,29,0.12)] px-1.5 py-1.5"
      >
        <div className="grid grid-cols-5 items-center">
          {items.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.id);
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => navigate(item.id)}
                className={`relative flex flex-col items-center justify-center py-1.5 gap-0.5 min-h-[48px] rounded-2xl transition-colors ${
                  active ? 'text-koji-cta' : 'text-koji-ink/65 hover:text-koji-green'
                }`}
              >
                <Icon className="w-[20px] h-[20px]" />
                <span className="text-[10px] font-semibold leading-tight whitespace-nowrap">
                  {item.label}
                </span>
                {active && (
                  <span className="absolute bottom-0.5 w-7 h-[3px] rounded-full bg-koji-cta" />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export function SlideDrawer() {
  const { drawerOpen, setDrawerOpen, navigate, customer, logout, route, siteConfig } = useKoji();

  if (!drawerOpen || route === 'back_office' || route === 'asset_library') return null;

  const isGuestMode = customer.isGuest || !customer.isAuthenticated;

  if (isGuestMode) {
    const guestLinks: {
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      to: AppRoute;
    }[] = [
      { label: 'Home (Mode Tamu)', icon: Home, to: 'home' },
      { label: 'Tentang KOJI SPACE', icon: Coffee, to: 'landing' },
      { label: 'Koneksi Wi-Fi Kafe', icon: Wifi, to: 'wifi' },
    ];

    return (
      <div className="fixed inset-0 z-50 flex justify-end">
        <div
          className="fixed inset-0 bg-koji-forest-deep/45 backdrop-blur-xs"
          onClick={() => setDrawerOpen(false)}
        />
        <aside className="relative z-10 w-full max-w-sm bg-koji-canvas h-full overflow-y-auto flex flex-col justify-between shadow-2xl">
          <div>
            <div className="relative px-5 pt-5 pb-5 bg-koji-sage overflow-hidden">
              <div className="relative flex items-start justify-between mb-4">
                <div className="font-display font-extrabold text-xl leading-[0.95] tracking-tight text-koji-green">
                  {siteConfig.branding.brandPrefix.toUpperCase()}
                  <span className="block">{siteConfig.branding.brandBold.toUpperCase()}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Tutup Menu"
                  className="w-10 h-10 rounded-full bg-white text-koji-ink flex items-center justify-center shadow-md"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-koji-green text-white flex items-center justify-center">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-display font-bold text-base text-koji-green">Mode Tamu</p>
                  <p className="text-xs text-koji-ink/70">
                    Eksplorasi Informasi & Wi-Fi Publik
                  </p>
                </div>
              </div>
            </div>

            <div className="px-4 py-3 space-y-1">
              {guestLinks.map((item) => {
                const Icon = item.icon;
                const active = route === item.to;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => navigate(item.to)}
                    className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-left transition-colors ${
                      active
                        ? 'bg-koji-muted text-koji-green font-bold'
                        : 'text-koji-ink hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-3.5">
                      <Icon className="w-[18px] h-[18px] text-koji-green" />
                      <span className="text-sm font-medium">{item.label}</span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-koji-ink/40" />
                  </button>
                );
              })}
            </div>

            <div className="px-4 py-3 space-y-2.5">
              <PWAInstallButton variant="drawer" />
              <div className="rounded-2xl bg-koji-green text-white p-4 space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-koji-cta">
                  Member My Koji
                </p>
                <p className="text-sm font-display font-bold leading-snug">
                  Masuk atau daftar untuk memesan kopi, kumpulkan poin, dan klaim voucher eksklusif.
                </p>
                <button
                  type="button"
                  onClick={() => logout()}
                  className="w-full py-2.5 rounded-full bg-koji-cta text-white text-xs font-bold"
                >
                  Login / Buat Akun Sekarang
                </button>
              </div>
            </div>
          </div>

          <div className="px-5 py-4 text-[11px] text-koji-ink-strong/65 border-t border-koji-border">
            <p className="font-bold text-koji-forest">{siteConfig.storeInfo.name}</p>
            <p className="font-serif italic">{siteConfig.storeInfo.tagline}</p>
          </div>
        </aside>
      </div>
    );
  }

  const topItems: {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    to: AppRoute;
    badge?: string;
  }[] = [
    { label: 'Home', icon: Home, to: 'home' },
    { label: 'Menu', icon: LayoutGrid, to: 'catalog' },
    { label: 'Metode Order', icon: Utensils, to: 'order_mode' },
    { label: 'Story', icon: Box, to: 'landing' },
    { label: 'Contact', icon: MapPin, to: 'landing' },
    { label: 'My Koji', icon: User, to: 'my_koji', badge: '1' },
    { label: 'WiFi', icon: Wifi, to: 'wifi' },
  ];

  const bottomItems: {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    to: AppRoute;
    sub?: string;
  }[] = [
    { label: 'Chat Customer Service', icon: MessageCircle, to: 'chat', sub: 'Online' },
    { label: 'Scan QR Pembayaran (QRIS)', icon: QrCode, to: 'cart' },
    { label: 'Streak & Voucher Saya', icon: Sparkles, to: 'loyalty' },
    { label: 'Pengaturan', icon: Settings, to: 'settings' },
    { label: 'Bantuan & FAQ', icon: HelpCircle, to: 'member_guide' },
  ];

  const initials = customer.name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs"
        onClick={() => setDrawerOpen(false)}
      />
      <aside className="relative z-10 w-full max-w-sm bg-koji-canvas h-full overflow-y-auto flex flex-col justify-between shadow-2xl">
        <div>
          {/* Full-bleed dark photo header with seamless black gradient scrim */}
          <div className="relative px-5 pt-5 pb-5 bg-black text-white overflow-hidden">
            <img
              src={siteConfig.photos.memberBanner}
              alt={siteConfig.storeInfo.name}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none"
            />
            <div className="absolute inset-0" style={buildScrimStyle(siteConfig.theme)} />

            <div className="relative flex items-start justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <KojiLogoMark
                  variant={siteConfig.branding.customLogoUrl ? siteConfig.branding.logoVariant : 'cream'}
                  customLogoUrl={siteConfig.branding.customLogoUrl}
                  darkLogoUrl={siteConfig.branding.darkLogoUrl}
                  darkMode
                  heightPx={siteConfig.branding.drawerLogoHeightPx}
                  className="w-8 h-8"
                />
                <div className="font-display font-extrabold text-lg leading-[0.95] tracking-tight text-white">
                  {siteConfig.branding.brandPrefix.toUpperCase()}
                  <span className="block text-koji-amber">
                    {siteConfig.branding.brandBold.toUpperCase()}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Tutup Menu"
                className="w-10 h-10 rounded-full glassmorphism bg-black/45 text-white flex items-center justify-center shadow-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative flex items-center gap-3.5">
              <div className="relative">
                <div className="w-14 h-14 rounded-full bg-koji-leaf border border-white/25 text-white font-display font-bold text-lg flex items-center justify-center shadow-sm">
                  {initials || 'AB'}
                </div>
                <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-koji-amber text-white flex items-center justify-center text-[10px] font-bold border-2 border-black">
                  ★
                </span>
              </div>
              <div className="min-w-0">
                <p className="font-display font-bold text-lg text-white leading-tight truncate">
                  {customer.name}
                </p>
                <p className="text-xs text-koji-cream/80 flex items-center gap-1 mt-0.5">
                  <span className="text-koji-gold">★</span>
                  <span>{customer.tier} Member</span>
                </p>
                <button
                  type="button"
                  onClick={() => navigate('loyalty')}
                  className="mt-2 px-3 py-1 rounded-full glassmorphism bg-black/45 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                >
                  <span className="text-koji-gold">★</span>
                  <span>Poin Saya</span>
                  <span className="font-bold tabular-nums text-koji-amber">
                    {customer.availablePoints.toLocaleString('id-ID')}
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-white/60" />
                </button>
              </div>
            </div>
          </div>

          <div className="px-4 py-3 space-y-1">
            {topItems.map((item) => {
              const Icon = item.icon;
              const active = route === item.to;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => navigate(item.to)}
                  className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-left transition-colors relative overflow-hidden ${
                    active
                      ? 'bg-koji-muted text-koji-green font-bold'
                      : 'text-koji-ink hover:bg-white'
                  }`}
                >
                  {active && (
                    <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-koji-cta" />
                  )}
                  <div className="flex items-center gap-3.5">
                    <Icon className="w-[18px] h-[18px] text-koji-green" />
                    <span className="text-sm font-medium">{item.label}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {item.badge && (
                      <span className="w-5 h-5 rounded-full bg-koji-cta text-white text-[11px] font-bold flex items-center justify-center">
                        {item.badge}
                      </span>
                    )}
                    <ChevronRight className="w-4 h-4 text-koji-ink/40" />
                  </div>
                </button>
              );
            })}

            <div className="my-2 border-t border-koji-border" />

            {bottomItems.map((item) => {
              const Icon = item.icon;
              const active = route === item.to;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => navigate(item.to)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-left transition-colors ${
                    active ? 'bg-koji-muted text-koji-green font-bold' : 'text-koji-ink hover:bg-white'
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <Icon className="w-[18px] h-[18px] text-koji-green" />
                    <div>
                      <span className="text-sm font-medium block">{item.label}</span>
                      {item.sub && (
                        <span className="text-[11px] text-koji-green/75 block">
                          {item.sub}
                        </span>
                      )}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-koji-ink/40" />
                </button>
              );
            })}
          </div>

          <div className="px-4 py-2 space-y-2.5">
            <PWAInstallButton variant="drawer" />
            <div className="relative rounded-2xl overflow-hidden bg-koji-green text-white p-4 flex items-center justify-between">
              <div className="space-y-2 max-w-[200px]">
                <p className="text-xs leading-snug font-medium">
                  Jaga <span className="font-bold text-koji-cta">Streak Mingguan</span> biar ngampus makin hemat!
                </p>
                <button
                  type="button"
                  onClick={() => navigate('loyalty')}
                  className="px-3.5 py-1.5 rounded-full bg-white text-koji-green text-[11px] font-bold inline-flex items-center gap-1"
                >
                  Lihat Misi →
                </button>
              </div>
              <div className="relative flex items-center justify-end shrink-0">
                {siteConfig.branding.showCoffeeBreakBadge ? (
                  <CoffeeBreakSticker className="w-24 h-auto -rotate-6" />
                ) : (
                  <div className="w-24 h-16 rounded-xl bg-koji-forest-deep border border-white/15 p-2 flex flex-col justify-between rotate-[-6deg] shadow-lg">
                    <KojiLogoMark
                      variant={siteConfig.branding.logoVariant}
                      customLogoUrl={siteConfig.branding.customLogoUrl}
                      darkLogoUrl={siteConfig.branding.darkLogoUrl}
                      darkMode
                      className="w-4 h-4"
                    />
                    <p className="text-[8px] font-bold tracking-wide text-white/90">
                      {siteConfig.storeInfo.name}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="px-4 py-4 space-y-3">
          <button
            type="button"
            onClick={logout}
            className="w-full py-3 rounded-2xl bg-koji-surface-warm text-koji-cta text-sm font-semibold flex items-center justify-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
          <div className="flex items-center justify-between text-[11px] text-koji-ink-strong/65 px-1">
            <div>
              <p className="font-bold text-koji-forest">{siteConfig.storeInfo.name}</p>
              <p className="font-serif italic">{siteConfig.storeInfo.tagline}</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('order_mode')}
              className="inline-flex items-center gap-1 text-koji-forest font-semibold"
            >
              <Utensils className="w-3 h-3" />
              {siteConfig.storeInfo.shortAddress}
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}

export function ToastOverlay() {
  const { toasts, dismissToast } = useKoji();
  if (toasts.length === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-3 lg:top-20 right-3 left-3 sm:left-auto sm:w-96 z-50 flex flex-col gap-2 pointer-events-none"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`glassmorphism px-4 py-3 rounded-2xl shadow-xl text-xs font-semibold pointer-events-auto flex items-center justify-between gap-3 ${
            t.tone === 'error'
              ? 'bg-koji-ink/90 text-white border-koji-cta'
              : t.tone === 'info'
              ? 'bg-white/90 text-koji-green border-koji-border-strong'
              : 'bg-koji-green/90 text-white border-koji-leaf'
          }`}
        >
          <span className="leading-snug">{t.message}</span>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            aria-label="Tutup notifikasi"
            className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${
              t.tone === 'info'
                ? 'bg-koji-canvas text-koji-green hover:bg-koji-border'
                : 'bg-white/15 text-white hover:bg-white/25'
            }`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
