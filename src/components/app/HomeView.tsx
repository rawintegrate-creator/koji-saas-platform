import React, { useState } from 'react';
import {
  ArrowRight,
  Award,
  Check,
  ChevronRight,
  Clock,
  Coffee,
  Flame,
  Gift,
  Menu,
  QrCode,
  Search,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Star,
  Utensils,
  Wifi,
  X,
} from 'lucide-react';
import { useKoji } from '../../context/KojiContext';
import { buildScrimStyle, formatRupiah } from '../../data/kojiData';
import { getKojiPersonaGreeting, STREAK_DAY_LABELS } from '../../data/kojiPersona';
import {
  BotanicalLeavesAccent,
  CoffeeBreakSticker,
  CoffeeBreakWordmark,
  KojiLogoMark,
  KojiPillarIcon,
} from '../shared/KojiBrand';
import { PWAInstallButton } from '../shared/PWAInstallPrompt';

function GuestHomeView() {
  const { products, navigate, setDrawerOpen, openOnboarding, openGuestGate, siteConfig } = useKoji();
  const signatureHighlights = products.slice(0, 3);

  const memberBenefits = [
    {
      title: 'Koji Points',
      desc: 'Kumpulkan poin otomatis dari setiap transaksi lunas.',
      icon: Star,
    },
    {
      title: 'Membership Tiers',
      desc: 'Naik dari Seed, Brew, Roast hingga Reserve dengan benefit eksklusif.',
      icon: Award,
    },
    {
      title: 'Habit Pass',
      desc: 'Kumpulkan cap Kopag, Daylight & After Dark Pass untuk reward minuman.',
      icon: Sparkles,
    },
    {
      title: 'Voucher & Riwayat',
      desc: 'Akses voucher khusus member dan lacak seluruh riwayat pesanan Anda.',
      icon: Gift,
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 lg:pt-7 pb-24 lg:pb-12 space-y-5 lg:space-y-7">
      {/* Mobile Header (Guest Only: Brand + Drawer, NO Cart/Orders) */}
      <div className="flex lg:hidden items-center justify-between">
        <div className="flex items-center gap-2">
          <KojiLogoMark
            variant={siteConfig.branding.logoVariant}
            customLogoUrl={siteConfig.branding.customLogoUrl}
            darkLogoUrl={siteConfig.branding.darkLogoUrl}
            heightPx={siteConfig.branding.mobileLogoHeightPx}
            className="w-8 h-8"
          />
          <div className="text-[17px] leading-[0.95] tracking-tight text-koji-forest">
            <span className="font-normal">{siteConfig.branding.brandPrefix}</span>
            <span className="block font-extrabold">{siteConfig.branding.brandBold}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openOnboarding()}
            className="min-h-[40px] px-4 rounded-full bg-koji-cta hover:bg-koji-cta-hover text-white text-xs font-bold whitespace-nowrap transition-colors"
          >
            Join (+10 Pt)
          </button>
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Menu Tamu"
            className="w-10 h-10 rounded-full ios-glass-btn flex items-center justify-center text-koji-forest"
          >
            <Menu className="w-[18px] h-[18px]" />
          </button>
        </div>
      </div>

      {/* Mode Tamu Notice Bar */}
      <div className="rounded-2xl bg-[#F7F6F2] border border-[#14261C]/12 px-4 py-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold text-koji-vermilion">
            {siteConfig.home.guestNoticeBadge}
          </p>
          <p className="text-xs sm:text-sm font-semibold text-koji-forest">
            {siteConfig.home.guestNoticeText}
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('landing')}
          className="hidden sm:inline-flex px-3.5 py-1.5 rounded-full bg-koji-forest text-koji-cream text-xs font-bold shrink-0"
        >
          Cerita Brand Koji →
        </button>
      </div>

      {/* SECTION A: KOJI SPACE INFORMATION */}
      <section className="space-y-3.5">
        <div className="relative rounded-2xl overflow-hidden bg-[#0F1E15] border border-[#14261C]/15 text-white min-h-[225px] sm:min-h-[265px] flex items-end p-5 sm:p-8 shadow-sm">
          <img
            src={siteConfig.photos.heroCombo}
            alt="KOJI SPACE Signature Drinks"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0" style={buildScrimStyle(siteConfig.theme)} />
          {siteConfig.branding.showCoffeeBreakBadge && (
            <div className="hidden sm:block absolute top-4 right-5 z-10">
              <CoffeeBreakSticker className="w-24 sm:w-28 h-auto rotate-3" />
            </div>
          )}
          <div className="relative z-10 max-w-xl space-y-2.5">
            <p className="text-xs font-semibold text-koji-amber">
              {siteConfig.home.guestHeroKicker}
            </p>
            <h1 className="font-display font-extrabold text-2xl sm:text-4xl leading-tight text-white">
              {siteConfig.home.guestHeroTitleTop}{' '}
              <span className="font-serif italic font-medium text-koji-amber">
                {siteConfig.home.guestHeroAccent}
              </span>{' '}
              <span className="font-serif italic font-medium text-koji-blush">
                {siteConfig.home.guestHeroEnd}
              </span>
            </h1>
            {siteConfig.home.guestHeroSubline?.trim() && (
              <p className="text-xs sm:text-sm text-koji-cream/85 leading-relaxed">
                {siteConfig.home.guestHeroSubline}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-koji-cream/80">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-koji-amber" />
                {siteConfig.storeInfo.openingHours}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Coffee className="w-3.5 h-3.5 text-koji-amber" />
                {siteConfig.about.pillars.map((p) => p.title).join(' · ')}
              </span>
            </div>
          </div>
        </div>

        {/* Brand Atmosphere & Highlights Showcase (Strictly Informational, No Active Ordering) */}
        {siteConfig.home.showGuestHighlights && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-6 koji-card p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-base text-koji-forest">
                  Suasana Cozy Space
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('landing')}
                  className="text-xs font-semibold text-koji-vermilion"
                >
                  Cerita Kami →
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="relative rounded-2xl overflow-hidden h-28 sm:h-32 bg-black">
                  <img
                    src={siteConfig.photos.spaceInterior}
                    alt="Indoor Seating"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                  <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-[#14261C]/85 text-[#F7F6F2] text-[11px] font-semibold">
                    Indoor Focus Zone
                  </span>
                </div>
                <div className="relative rounded-2xl overflow-hidden h-28 sm:h-32 bg-black">
                  <img
                    src={siteConfig.photos.gardenOutdoor}
                    alt="Garden Outdoor"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                  <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-[#14261C]/85 text-[#F7F6F2] text-[11px] font-semibold">
                    Botanical Garden
                  </span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 koji-card p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-base text-koji-forest">
                  Coffee Break Highlights
                </h2>
                <span className="text-[11px] text-koji-ink-strong/60">Pratinjau Menu</span>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                {signatureHighlights.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openGuestGate(`Pemesanan ${item.name}`)}
                    className="rounded-2xl bg-koji-canvas border border-koji-border p-2 text-left hover:border-koji-forest/35 transition-colors"
                  >
                    <img
                      src={item.image}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="w-full aspect-square rounded-xl object-cover mb-1.5"
                    />
                    <p className="font-display font-bold text-[11px] text-koji-ink-strong truncate">
                      {item.name}
                    </p>
                    <p className="text-[11px] text-koji-ink-strong/60 truncate">{item.category}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* SECTION B: APPLICATION BENEFITS (Promotional Preview ONLY) */}
      {siteConfig.home.showGuestBenefits && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-koji-vermilion">
                Keuntungan Aplikasi My Koji
              </p>
              <h2 className="font-display font-extrabold text-lg sm:text-xl text-koji-forest">
                Apa yang Anda Dapatkan Setelah Bergabung
              </h2>
            </div>
            <span className="hidden sm:inline-block text-xs text-koji-ink-strong/60">
              Aktif untuk akun terdaftar
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {memberBenefits.map((benefit) => {
              const Icon = benefit.icon;
              return (
                <div
                  key={benefit.title}
                  className="koji-card p-4 flex sm:flex-col items-start gap-3 bg-white"
                >
                  <div className="w-10 h-10 rounded-xl bg-koji-cream text-koji-forest flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-sm text-koji-forest">{benefit.title}</h3>
                    <p className="text-xs text-koji-ink-strong/70 mt-1 leading-relaxed">{benefit.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* SECTION C: KOJI SPACE WIFI (ONLY Active Utility in Guest Mode) + SECTION D: JOIN CTA */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-5 koji-card p-5 flex items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-koji-sage text-koji-leaf text-[11px] font-semibold">
              <Wifi className="w-3 h-3" />
              Utilitas Aktif Tamu
            </span>
            <h2 className="font-display font-extrabold text-lg text-koji-forest">
              {siteConfig.storeInfo.wifiSsid}
            </h2>
            <p className="text-xs text-koji-ink-strong/70 leading-relaxed">
              Pindai QR Wi-Fi dan ikuti panduan koneksi internet di {siteConfig.storeInfo.shortAddress}.
            </p>
            <button
              type="button"
              onClick={() => navigate('wifi')}
              className="mt-1 px-4 py-2 rounded-full bg-koji-forest hover:bg-koji-leaf text-koji-cream text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              Buka Akses Wi-Fi
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="w-16 h-16 rounded-2xl bg-koji-canvas border border-koji-border flex items-center justify-center text-koji-forest shrink-0">
            <QrCode className="w-8 h-8" />
          </div>
        </div>

        <div className="lg:col-span-7 relative overflow-hidden rounded-2xl bg-[#14261C] text-[#F7F6F2] border border-[#14261C] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <BotanicalLeavesAccent className="w-32 h-32 absolute -right-4 -bottom-6 opacity-25 pointer-events-none" />
          <div className="relative z-10 space-y-1.5 max-w-md">
            {siteConfig.branding.showCoffeeBreakBadge && (
              <CoffeeBreakWordmark
                tone="light"
                leftLabel={siteConfig.branding.coffeeBreakLeft}
                rightLabel={siteConfig.branding.coffeeBreakRight}
                className="text-sm"
              />
            )}
            <h2 className="font-display font-extrabold text-lg sm:text-2xl leading-tight text-white">
              Gabung Koji dan nikmati poin, Streak Mingguan, serta kemudahan pesan kopi.
            </h2>
            <p className="text-xs text-koji-cream/80">
              Pesan Dine-In, Takeaway, atau Shipping dengan mudah dari {siteConfig.storeInfo.name} {siteConfig.storeInfo.shortAddress}.
            </p>
          </div>
          <div className="relative z-10 flex flex-row sm:flex-col gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openOnboarding()}
              className="flex-1 sm:flex-none min-h-[46px] px-5 py-2.5 rounded-full bg-koji-cta hover:bg-koji-cta-hover text-white text-xs sm:text-sm font-bold text-center whitespace-nowrap shadow-md shadow-black/20 transition-colors"
            >
              Daftar Gratis (+10 Poin)
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

export function HomeView() {
  const {
    customer,
    bundles,
    navigate,
    searchQuery,
    setSearchQuery,
    activeOrder,
    setSelectedOrderId,
    cartCount,
    setDrawerOpen,
    setQrScannerOpen,
    checkInWeeklyStreak,
    siteConfig,
  } = useKoji();

  const [slideIdx, setSlideIdx] = useState(0);

  if (customer.isGuest || !customer.isAuthenticated) {
    return <GuestHomeView />;
  }

  const persona = getKojiPersonaGreeting(customer.name);
  const ws = customer.weeklyStreak;
  const activeDaysCount = ws.daysActiveThisWeek.filter(Boolean).length;
  const todayIdx = (new Date().getDay() + 6) % 7;
  const checkedInToday = ws.daysActiveThisWeek[todayIdx];

  const slides = siteConfig.home.slides;
  const safeSlideIdx = slideIdx >= slides.length ? 0 : slideIdx;
  const activeSlide = slides[safeSlideIdx];
  const featuredBundle = bundles[0] || {
    title: '3-Pack Bundle Hemat',
    bundlePrice: 59000,
    originalPrice: 75000,
    discountPercent: 21,
    description: 'Ngopi lebih hemat sepanjang hari!',
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigate('catalog');
  };

  return (
    <div className="pb-[calc(7rem+4.5rem)] lg:pb-12">
      {/* Mobile-Only Sticky iOS Glass Chrome Header Integrated with Search */}
      <header className="lg:hidden sticky top-0 z-30 ios-glass-chrome rounded-b-3xl px-4 pt-2.5 pb-3 space-y-2.5">
        {/* Top Row: Metallic/Chrome KOJI Emblem + Brand Title on Left, 3 Circular Glass Actions on Right */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigate('landing')}
            className="flex items-center gap-2.5 text-left min-w-0"
            aria-label="Tentang KOJI SPACE"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-white via-[#DFE4EA] to-[#BCC4CF] border border-white/85 shadow-[inset_0_1px_1px_rgba(255,255,255,0.95),0_2px_8px_rgba(19,34,23,0.14)] flex items-center justify-center shrink-0">
              <KojiLogoMark
                variant={siteConfig.branding.logoVariant}
                customLogoUrl={siteConfig.branding.customLogoUrl}
                darkLogoUrl={siteConfig.branding.darkLogoUrl}
                className="w-5 h-5"
              />
            </div>
            <div className="min-w-0">
              <p className="font-display font-extrabold text-[15px] leading-tight tracking-tight text-koji-forest truncate">
                {siteConfig.storeInfo.name}
              </p>
              <p className="text-[11px] font-medium text-koji-ink/65 leading-tight tracking-wide truncate">
                COFFEE &amp; SPACE
              </p>
            </div>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="pill" />
            <button
              type="button"
              onClick={() => setQrScannerOpen(true)}
              aria-label="Pemindai QR Meja & Wi-Fi"
              className="w-9 h-9 rounded-full ios-glass-btn flex items-center justify-center text-koji-forest active:scale-95 transition-transform"
            >
              <QrCode className="w-[17px] h-[17px]" />
            </button>
            <button
              type="button"
              onClick={() => navigate('cart')}
              aria-label="Keranjang Belanja"
              className="relative w-9 h-9 rounded-full ios-glass-btn flex items-center justify-center text-koji-forest active:scale-95 transition-transform"
            >
              <ShoppingCart className="w-[17px] h-[17px]" />
              {cartCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-koji-vermilion text-white text-[11px] font-mono font-bold flex items-center justify-center tabular-nums shadow-xs">
                  {cartCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Menu Navigasi"
              className="w-9 h-9 rounded-full ios-glass-btn flex items-center justify-center text-koji-forest active:scale-95 transition-transform"
            >
              <Menu className="w-[17px] h-[17px]" />
            </button>
          </div>
        </div>

        {/* Bottom Row: Integrated Pill Search Bar */}
        <form onSubmit={handleSearchSubmit}>
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-koji-forest/60 absolute left-3.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari kopi, pastry, atau meja..."
              className="w-full pl-10 pr-9 py-2 rounded-full ios-glass-search text-xs text-koji-forest placeholder:text-koji-ink/55 focus:outline-none focus:ring-2 focus:ring-koji-forest/20 transition-all"
            />
            {searchQuery.trim().length > 0 && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian"
                className="absolute right-2.5 w-5 h-5 rounded-full bg-white/85 border border-koji-border text-koji-ink/70 hover:text-koji-green flex items-center justify-center"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </form>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-3.5 lg:pt-7 space-y-3.5 lg:space-y-6">
        {/* Koji People Warm Persona Banner */}
        {siteConfig.home.showPersonaBanner && (
          <div className="rounded-[20px] bg-koji-sage/70 border border-koji-sage-border px-4 py-3 flex items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-semibold text-koji-cta leading-snug">
                {persona.badge}
              </p>
              <p className="font-display font-bold text-[15px] sm:text-lg text-koji-green leading-snug">
                {persona.headline}
              </p>
              <p className="text-xs sm:text-[13px] text-koji-ink/80 leading-relaxed">
                {persona.subline}
              </p>
            </div>
          </div>
        )}

        {/* Member Profile Card (No Duplicate QR) + Desktop Search Bar */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 lg:gap-5 items-center">
          <div className="lg:col-span-6 relative overflow-hidden bg-white rounded-[20px] border border-koji-border shadow-xs px-4 py-3 flex items-center justify-between gap-3">
            <BotanicalLeavesAccent className="w-24 h-24 absolute right-14 -bottom-5 pointer-events-none opacity-25 z-0" />
            <button
              type="button"
              onClick={() => navigate('my_koji')}
              className="relative z-10 flex items-center gap-3 text-left min-w-0 flex-1"
            >
              <div className="w-10 h-10 rounded-full bg-koji-green flex items-center justify-center shrink-0">
                <KojiLogoMark
                  variant={siteConfig.branding.logoVariant}
                  customLogoUrl={siteConfig.branding.customLogoUrl}
                  darkLogoUrl={siteConfig.branding.darkLogoUrl}
                  darkMode
                  className="w-6 h-6"
                />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-koji-ink/65 leading-snug">
                  My Koji · {customer.tier} Member
                </p>
                <p className="font-display font-bold text-sm sm:text-base text-koji-ink flex items-center gap-1 truncate">
                  <span className="truncate">{customer.name}</span>
                  <ChevronRight className="w-3.5 h-3.5 text-koji-ink/60 shrink-0" />
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigate('loyalty')}
              className="relative z-10 flex items-center gap-2 text-left shrink-0 pl-2"
            >
              <Star className="w-4 h-4 fill-koji-gold text-koji-gold shrink-0" />
              <div>
                <p className="text-[11px] text-koji-ink/65 leading-tight">Poin Saya</p>
                <p className="font-display font-bold text-sm sm:text-base text-koji-ink tabular-nums leading-tight">
                  {customer.availablePoints.toLocaleString('id-ID')}
                </p>
              </div>
            </button>
          </div>

          {/* Desktop-Only Integrated Glass Chrome Search Bar (Hidden on mobile so no duplicate) */}
          <form onSubmit={handleSearchSubmit} className="hidden lg:block lg:col-span-6">
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-koji-forest/60 absolute left-4 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari kopi, pastry, atau meja..."
                className="w-full pl-11 pr-10 py-3.5 rounded-full ios-glass-chrome text-sm text-koji-forest placeholder:text-koji-ink/55 focus:outline-none focus:ring-2 focus:ring-koji-forest/20 transition-all"
              />
              {searchQuery.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-3.5 w-6 h-6 rounded-full bg-white border border-koji-border-strong text-koji-ink/70 hover:text-koji-green flex items-center justify-center"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Main Responsive Dashboard Grid: Hero Banner + Quick Actions & Paket Hemat */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 lg:gap-6 items-stretch">
          {/* Promotional Hero Banner */}
          <div className="lg:col-span-7 relative rounded-[24px] overflow-hidden bg-black border border-koji-border-strong min-h-[210px] sm:min-h-[250px] lg:min-h-[300px] flex items-center shadow-xs">
            <img
              src={activeSlide.image}
              alt={activeSlide.titleAccent}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover object-center transition-all duration-300"
            />
            <div className="absolute inset-0" style={buildScrimStyle(siteConfig.theme)} />

            {siteConfig.branding.showCoffeeBreakBadge ? (
              <div className="hidden sm:block absolute top-4 right-5 z-10">
                <CoffeeBreakSticker className="w-24 lg:w-28 h-auto rotate-2" />
              </div>
            ) : (
              <span className="hidden sm:block absolute top-4 right-5 z-10 font-serif italic text-white/90 text-lg drop-shadow-xs">
                {siteConfig.storeInfo.name}
              </span>
            )}

            <div className="relative z-10 p-5 sm:p-6 lg:p-8 max-w-[285px] sm:max-w-[400px] space-y-2 sm:space-y-3 text-white">
              <p className="text-[11px] sm:text-xs font-medium text-koji-amber leading-snug">
                {activeSlide.kicker}
              </p>
              <h1 className="font-display font-bold text-[22px] sm:text-[30px] lg:text-[34px] leading-[1.1] tracking-tight text-white">
                {activeSlide.titleTop}
                <span className="block text-koji-amber">{activeSlide.titleAccent}</span>
              </h1>
              <p className="text-xs sm:text-sm text-koji-cream/85 leading-relaxed">
                {activeSlide.desc}
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => navigate(activeSlide.to)}
                  className="px-4 sm:px-5 py-2 sm:py-2.5 rounded-full bg-koji-amber hover:bg-koji-vermilion text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors"
                >
                  {activeSlide.cta}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center gap-1.5 pt-1">
                {slides.map((s, i) => (
                  <button
                    key={s.id || i}
                    type="button"
                    aria-label={`Slide ${i + 1}`}
                    onClick={() => setSlideIdx(i)}
                    className={`h-1.5 rounded-full transition-all ${
                      i === safeSlideIdx ? 'w-4 bg-koji-amber' : 'w-1.5 bg-white/40'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Right Column on Desktop / Stacked Below Hero on Mobile */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-3.5">
            {/* 4 Quick Action Cards */}
            <div className="grid grid-cols-4 lg:grid-cols-2 gap-2 sm:gap-3">
              {[
                { l1: 'Dine-in', l2: 'Pilih Meja', icon: Coffee, to: 'dine_in' as const },
                { l1: 'Takeaway', l2: 'Self Service', icon: ShoppingBag, to: 'takeaway' as const },
                { l1: 'Menu', l2: '', icon: Utensils, to: 'catalog' as const },
                { l1: 'Loyalty &', l2: 'Voucher', icon: Star, to: 'loyalty' as const },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.l1}
                    type="button"
                    onClick={() => navigate(item.to)}
                    className="bg-white rounded-2xl border border-koji-border shadow-xs py-2.5 sm:py-3.5 px-1 sm:px-3 flex flex-col lg:flex-row items-center justify-center lg:justify-start text-center lg:text-left gap-1.5 lg:gap-3 hover:border-koji-green/45 transition-colors"
                  >
                    <div className="lg:w-9 lg:h-9 lg:rounded-xl lg:bg-koji-canvas flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5 text-koji-green" />
                    </div>
                    <div className="leading-snug">
                      <p className="text-[11px] sm:text-xs font-semibold text-koji-ink">{item.l1}</p>
                      {item.l2 && (
                        <p className="text-[11px] text-koji-ink/65">{item.l2}</p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Paket Hemat Section */}
            {siteConfig.home.showPaketHemat && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-1 h-4 rounded-full bg-koji-cta" />
                    <h2 className="font-display font-bold text-base sm:text-lg text-koji-ink">
                      Paket Hemat
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('bundle')}
                    className="text-xs font-semibold text-koji-ink/75 hover:text-koji-green inline-flex items-center gap-1"
                  >
                    Lihat Semua
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => navigate('bundle')}
                  className="w-full bg-white rounded-2xl border border-[#14261C]/12 hover:border-[#14261C]/35 p-3 sm:p-3.5 flex items-center gap-3 text-left transition-colors"
                >
                  <img
                    src={siteConfig.photos.bundleBanner}
                    alt="3 Daypart Habit Pass"
                    referrerPolicy="no-referrer"
                    className="w-24 sm:w-28 h-20 sm:h-24 rounded-xl object-cover shrink-0 bg-koji-canvas"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-1">
                      <p className="font-display font-bold text-sm sm:text-base text-koji-ink leading-tight">
                        {featuredBundle.title}
                      </p>
                      <span className="px-2 py-0.5 rounded-md bg-koji-cta text-white text-[11px] font-mono font-bold shrink-0">
                        -{featuredBundle.discountPercent}%
                      </span>
                    </div>
                    <p className="text-[11px] sm:text-xs text-koji-ink/65 mt-0.5 line-clamp-1">
                      {featuredBundle.description}
                    </p>
                    <div className="flex items-center justify-between mt-1.5">
                      <div>
                        <p className="text-[11px] font-mono text-koji-ink/45 line-through tabular-nums">
                          {formatRupiah(featuredBundle.originalPrice)}
                        </p>
                        <p className="font-mono font-bold text-sm sm:text-base text-[#14261C] tabular-nums">
                          {formatRupiah(featuredBundle.bundlePrice)}
                        </p>
                      </div>
                      <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-koji-green text-white flex items-center justify-center shrink-0">
                        <ChevronRight className="w-4 h-4" />
                      </span>
                    </div>
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* 4 Highlight Cover Pillars Strip */}
        {siteConfig.about.showPillars && (
          <div className="koji-card p-3.5 sm:p-4 flex items-center justify-between gap-3 overflow-x-auto no-scrollbar">
            <div className="flex items-center gap-3 sm:gap-5">
              {siteConfig.about.pillars.map((pillar) => (
                <button
                  key={pillar.id}
                  type="button"
                  onClick={() => navigate('landing')}
                  className="flex flex-col items-center gap-1.5 shrink-0 group text-center min-w-[66px]"
                >
                  <KojiPillarIcon
                    id={pillar.id}
                    imageUrl={pillar.imageUrl}
                    circleBgHex={pillar.circleBgHex}
                    ringHex={pillar.ringHex}
                    className="w-11 h-11 sm:w-12 sm:h-12 group-hover:scale-105 transition-transform"
                  />
                  <span className="text-[11px] sm:text-xs font-serif italic font-semibold text-koji-forest">
                    {pillar.title}
                  </span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => navigate('landing')}
              className="hidden sm:inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-koji-canvas border border-koji-border hover:border-koji-green/40 text-xs font-semibold text-koji-green shrink-0"
            >
              Cerita Koji
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Weekly Study/Coffee Streak Card (Full width clean layout without Group Order) */}
        {siteConfig.home.showWeeklyStreak && (
          <div className="koji-card p-4 sm:p-5 pb-[calc(1rem+3.5rem)] sm:pb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-koji-cta/12 text-koji-cta text-[11px] font-bold">
                  <Flame className="w-3 h-3 fill-koji-cta" />
                  {ws.currentWeeks} Minggu Streak
                </span>
                <span className="text-xs font-semibold text-koji-green tabular-nums">
                  {activeDaysCount}/{ws.targetDaysPerWeek} hari aktif minggu ini
                </span>
              </div>
              <p className="font-display font-bold text-sm sm:text-base text-koji-green leading-snug">
                {activeDaysCount >= ws.targetDaysPerWeek
                  ? ws.bonusClaimedThisWeek
                    ? 'Target minggu ini beres! Pertahankan ritme fokusmu.'
                    : `Target tercapai! Bonus +${ws.rewardPoints} Poin siap diklaim.`
                  : `Tinggal ${ws.targetDaysPerWeek - activeDaysCount} hari ngopi lagi buat dapetin +${ws.rewardPoints} Poin!`}
              </p>
              <div className="flex items-center gap-1.5 pt-0.5">
                {STREAK_DAY_LABELS.map((day, idx) => {
                  const done = ws.daysActiveThisWeek[idx];
                  const isToday = idx === todayIdx;
                  return (
                    <div key={day} className="flex flex-col items-center gap-0.5 shrink-0">
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold transition-colors ${
                          done
                            ? 'bg-[#14261C] text-[#F7F6F2]'
                            : isToday
                            ? 'bg-[#F7F6F2] border-2 border-koji-cta text-koji-cta'
                            : 'bg-koji-surface-warm text-koji-ink/45'
                        }`}
                      >
                        {done ? <Check className="w-3 h-3" /> : day[0]}
                      </div>
                      <span className="text-[11px] text-koji-ink/55">{day}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex sm:flex-col gap-2 shrink-0">
              {!checkedInToday ? (
                <button
                  type="button"
                  onClick={checkInWeeklyStreak}
                  className="px-4 py-2.5 rounded-full bg-koji-green hover:bg-koji-forest-deep text-white text-xs font-semibold whitespace-nowrap transition-colors"
                >
                  Check-in Hari Ini
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate('loyalty')}
                  className="px-4 py-2.5 rounded-full bg-koji-cta hover:bg-koji-cta-hover text-white text-xs font-semibold whitespace-nowrap transition-colors"
                >
                  Buka Streak &amp; Misi
                </button>
              )}
            </div>
          </div>
        )}

        {/* Active Order + Prominent Orange Order CTA Row */}
        <div className="flex flex-col sm:flex-row items-stretch gap-2.5 lg:gap-4">
          <div className="flex-1 bg-white rounded-2xl border border-koji-border shadow-xs px-4 sm:px-5 py-3 sm:py-3.5 flex items-center justify-between gap-2 min-w-0">
            {activeOrder ? (
              <>
                <div className="flex items-center gap-2.5 min-w-0">
                  <Utensils className="w-5 h-5 text-koji-green shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-koji-ink truncate">
                      Pesanan Aktif Anda
                    </p>
                    <p className="text-[11px] sm:text-xs text-koji-ink/65 truncate">
                      {activeOrder.items.reduce((s, i) => s + i.quantity, 0)} item ·{' '}
                      {activeOrder.fulfillmentMethod === 'dine_in'
                        ? `Meja ${activeOrder.tableNumber}`
                        : activeOrder.status}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedOrderId(activeOrder.id);
                    navigate('order_detail');
                  }}
                  className="px-3 py-1.5 rounded-full bg-koji-canvas border border-koji-border-strong text-[11px] sm:text-xs font-semibold text-koji-ink hover:border-koji-green/35 inline-flex items-center gap-1 shrink-0"
                >
                  Lihat Detail
                  <ArrowRight className="w-3 h-3" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => navigate('track')}
                className="flex items-center justify-between w-full text-left"
              >
                <span className="text-xs sm:text-sm font-semibold text-koji-green">Riwayat Pesanan</span>
                <ArrowRight className="w-4 h-4 text-koji-green" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => navigate('order_mode')}
            className="rounded-2xl bg-koji-cta hover:bg-koji-cta-hover text-white px-5 sm:px-6 py-3 flex items-center justify-center sm:justify-between gap-2.5 font-display font-bold text-xs sm:text-sm shadow-md shadow-koji-cta/25 shrink-0 transition-colors"
          >
            <ShoppingCart className="w-4 h-4 shrink-0" />
            <span>Pesan Sekarang</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>

        {/* Desktop-Only Quick Discovery Strip (Story, WiFi & Location) */}
        <div className="hidden lg:grid grid-cols-3 gap-4 pt-2">
          <button
            type="button"
            onClick={() => navigate('landing')}
            className="koji-card p-4 flex items-center justify-between text-left hover:border-koji-green/35 transition-colors"
          >
            <div>
              <p className="text-xs font-semibold text-koji-cta">
                Our Space
              </p>
              <p className="font-display font-bold text-sm text-koji-green mt-0.5">
                Cerita &amp; Lokasi Griya Shanta
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-koji-green" />
          </button>
          <button
            type="button"
            onClick={() => navigate('wifi')}
            className="koji-card p-4 flex items-center justify-between text-left hover:border-koji-green/35 transition-colors"
          >
            <div>
              <p className="text-xs font-semibold text-koji-cta">
                Koneksi Meja
              </p>
              <p className="font-display font-bold text-sm text-koji-green mt-0.5">
                QR Wi-Fi Koji Space
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-koji-green" />
          </button>
          <button
            type="button"
            onClick={() => navigate('chat')}
            className="koji-card p-4 flex items-center justify-between text-left hover:border-koji-green/35 transition-colors"
          >
            <div>
              <p className="text-xs font-semibold text-koji-cta">
                Bantuan Langsung
              </p>
              <p className="font-display font-bold text-sm text-koji-green mt-0.5">
                Chat Customer Service &amp; Barista
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-koji-green" />
          </button>
        </div>
      </div>
    </div>
  );
}
