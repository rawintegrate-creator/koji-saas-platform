import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  Clock,
  Coffee,
  Mail,
  MapPin,
  Menu,
  Music,
  Phone,
  Sparkles,
  Users,
  Wifi,
} from 'lucide-react';
import { useKoji } from '../../context/KojiContext';
import {
  buildScrimStyle,
  DAYPART_COMBOS,
  formatRupiah,
  OFFICIAL_ASSETS,
  SINGLE_ORIGIN_BEANS,
} from '../../data/kojiData';
import {
  BotanicalLeavesAccent,
  CoffeeBreakSticker,
  KojiHorizontalWordmark,
  KojiMonogramGrid,
  KojiPillarIcon,
  KojiTakeBreakPill,
  ProductVisual,
} from '../shared/KojiBrand';

export function LandingView() {
  const { customer, products, navigate, setDrawerOpen, logout, openGuestGate, siteConfig } = useKoji();
  const isGuestRestricted = customer.isGuest || !customer.isAuthenticated;
  const featured = products.slice(0, 3);

  return (
    <div className="max-w-7xl mx-auto pb-24 lg:pb-12 bg-koji-canvas">
      {/* Mobile Header */}
      <div className="px-4 pt-4 pb-2 flex lg:hidden items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('home')}
          className="w-10 h-10 rounded-full bg-white border border-koji-border flex items-center justify-center text-koji-forest"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div className="text-sm tracking-tight text-koji-forest">
          <span className="font-normal">{siteConfig.branding.brandPrefix}</span>
          <span className="font-extrabold"> {siteConfig.branding.brandBold} Story</span>
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="w-10 h-10 rounded-full bg-white border border-koji-border flex items-center justify-center text-koji-forest"
        >
          <Menu className="w-4 h-4" />
        </button>
      </div>

      <div className="px-4 sm:px-6 lg:px-8 pt-2 lg:pt-7 space-y-6">
        {/* Hero Card — full-bleed photo with seamless black gradient overlay */}
        <div className="relative rounded-[24px] overflow-hidden border border-koji-border bg-black min-h-[280px] sm:min-h-[360px] flex items-end p-5 sm:p-8 lg:p-10">
          <img
            src={siteConfig.photos.heroCombo}
            alt="KOJI SPACE Signature"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0" style={buildScrimStyle(siteConfig.theme)} />
          {siteConfig.branding.showCoffeeBreakBadge && (
            <div className="hidden sm:block absolute top-5 right-6 z-10">
              <CoffeeBreakSticker className="w-28 lg:w-32 h-auto rotate-3" />
            </div>
          )}
          <div className="relative z-10 text-koji-cream max-w-2xl space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <KojiHorizontalWordmark className="h-5 sm:h-6 w-auto" />
              <span className="text-[11px] uppercase tracking-widest text-koji-blush">
                {siteConfig.storeInfo.shortAddress}
              </span>
            </div>
            <h1 className="font-display font-extrabold text-3xl sm:text-5xl leading-[1.06] text-white">
              {siteConfig.home.guestHeroTitleTop}{' '}
              <span className="font-serif italic font-medium text-koji-amber">
                {siteConfig.home.guestHeroAccent}
              </span>
              <span className="block">
                <span className="font-serif italic font-medium text-koji-blush">
                  {siteConfig.home.guestHeroEnd}
                </span>
              </span>
            </h1>
            <p className="text-xs sm:text-base text-koji-cream/85 max-w-lg leading-relaxed">
              {siteConfig.about.heroBadge} — {siteConfig.about.heroSubline}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {isGuestRestricted ? (
                <>
                  <button
                    type="button"
                    onClick={() => logout()}
                    className="px-5 py-2.5 rounded-full bg-koji-amber hover:bg-koji-vermilion text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors"
                  >
                    Gabung Member My Koji
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('wifi')}
                    className="px-5 py-2.5 rounded-full bg-koji-cream text-koji-forest text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
                  >
                    <Wifi className="w-4 h-4" />
                    Akses Wi-Fi
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => navigate('catalog')}
                    className="px-5 py-2.5 rounded-full bg-koji-amber hover:bg-koji-vermilion text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors"
                  >
                    Explore Menu
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('my_koji')}
                    className="px-5 py-2.5 rounded-full bg-koji-cream text-koji-forest text-xs sm:text-sm font-bold"
                  >
                    My Koji
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Brand Story & Signature Menu Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-6 koji-card relative overflow-hidden p-4 sm:p-6 space-y-3.5">
            <BotanicalLeavesAccent className="w-28 h-28 absolute -right-4 -bottom-4 opacity-30 pointer-events-none" />
            <div className="grid grid-cols-2 gap-2">
              <img
                src={siteConfig.photos.spaceInterior}
                alt="Koji Space Indoor"
                referrerPolicy="no-referrer"
                className="w-full h-36 sm:h-44 object-cover rounded-2xl"
              />
              <img
                src={siteConfig.photos.gardenOutdoor}
                alt="Koji Space Outdoor Botanical Garden"
                referrerPolicy="no-referrer"
                className="w-full h-36 sm:h-44 object-cover rounded-2xl"
              />
              <img
                src={siteConfig.photos.coffeeBeans}
                alt="Roasted Arabica Coffee Beans"
                referrerPolicy="no-referrer"
                className="w-full h-24 sm:h-28 object-cover rounded-xl"
              />
              <img
                src={siteConfig.photos.botanicalLeaves}
                alt="Tropical Botanical Leaves"
                referrerPolicy="no-referrer"
                className="w-full h-24 sm:h-28 object-cover rounded-xl"
              />
            </div>

            <div className="flex items-start justify-between gap-3 pt-1">
              <div>
                <p className="font-condensed tracking-wider text-base sm:text-lg text-koji-vermilion uppercase">
                  {siteConfig.about.storyKicker}
                </p>
                <h2 className="font-display font-bold text-lg sm:text-2xl text-koji-forest">
                  {siteConfig.about.storyTitle}{' '}
                  <span className="font-serif italic font-medium text-koji-leaf">
                    {siteConfig.about.storyAccent}
                  </span>{' '}
                  {siteConfig.about.storyTitleEnd}
                </h2>
              </div>
              <KojiMonogramGrid className="w-10 h-10 shrink-0 hidden sm:block" />
            </div>

            <p className="text-xs sm:text-sm text-koji-ink-strong/75 leading-relaxed">
              {siteConfig.about.storyBody}
            </p>
            {!isGuestRestricted ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => navigate('catalog')}
                  className="px-4 py-2 rounded-full bg-koji-forest hover:bg-koji-leaf text-koji-cream text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                >
                  Jelajahi Menu Koji
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => navigate('home')}
                className="px-4 py-2 rounded-full bg-koji-cream hover:bg-koji-sage text-koji-forest text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
              >
                Kembali ke Beranda Tamu
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="lg:col-span-6 flex flex-col justify-between gap-5">
            {/* Signature Menu */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-base sm:text-xl text-koji-forest">
                  Signature Menu
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    isGuestRestricted
                      ? openGuestGate('Pemesanan & Menu Member')
                      : navigate('catalog')
                  }
                  className="text-xs font-semibold text-koji-vermilion"
                >
                  {isGuestRestricted ? 'Masuk untuk Pesan →' : 'Semua Menu →'}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
                {featured.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      isGuestRestricted
                        ? openGuestGate(`Pemesanan ${p.name}`)
                        : navigate('catalog')
                    }
                    className="koji-card p-2 sm:p-3 text-left space-y-1.5 hover:border-koji-forest/35 transition-colors"
                  >
                    <div className="aspect-square rounded-xl overflow-hidden bg-koji-canvas">
                      <ProductVisual
                        name={p.name}
                        image={p.image}
                        cupTint={p.cupTint}
                        className="w-full h-full"
                      />
                    </div>
                    <p className="font-display font-bold text-xs sm:text-sm text-koji-ink-strong truncate">
                      {p.name}
                    </p>
                    <p className="text-[11px] sm:text-xs font-semibold text-koji-leaf tabular-nums">
                      {formatRupiah(p.price)}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Daypart Combos */}
            {siteConfig.about.showDaypartCombos && (
              <div className="rounded-[22px] bg-koji-forest text-koji-cream p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-display font-bold text-base sm:text-lg text-white">Daypart Combos</h2>
                    <p className="text-[11px] text-koji-cream/70">Coffee Break sepanjang hari</p>
                  </div>
                  {siteConfig.branding.showTakeBreakPill && (
                    <KojiTakeBreakPill
                      topText={siteConfig.branding.takeBreakTop}
                      bottomText={siteConfig.branding.takeBreakBottom}
                      className="scale-90 origin-right"
                    />
                  )}
                </div>
                <div className="space-y-2">
                  {DAYPART_COMBOS.map((c) => (
                    <div
                      key={c.id}
                      className="p-3 rounded-xl bg-koji-leaf/55 border border-white/10 flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-xs sm:text-sm font-bold text-white">{c.name}</p>
                        <p className="text-[11px] text-koji-cream/75">{c.window} WIB</p>
                      </div>
                      <span className="text-xs sm:text-sm font-bold text-koji-amber tabular-nums">
                        Min. {formatRupiah(c.price)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 4 Brand Pillars: Coffe_Talk, ©Connect, Fams, KojiListen™ with Official Circular Highlight Covers */}
        {siteConfig.about.showPillars && (
          <section className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <p className="font-condensed tracking-wider text-sm uppercase text-koji-amber">
                  HIGHLIGHT COVER & COMMUNITY PILLARS
                </p>
                <h2 className="font-display font-extrabold text-xl sm:text-2xl text-koji-forest">
                  Empat Pilar <span className="font-serif italic font-medium text-koji-leaf">Koji Space</span>
                </h2>
              </div>
              <p className="text-xs text-koji-ink-strong/65">
                {siteConfig.about.pillars.map((p) => p.title).join(' · ')}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {siteConfig.about.pillars.map((pillar) => {
                const isMusic = pillar.id === 'kojilisten';
                return (
                  <div
                    key={pillar.id}
                    className={`rounded-[20px] p-4 sm:p-5 border flex flex-col justify-between gap-3 ${
                      isMusic
                        ? 'bg-koji-forest text-koji-cream border-koji-forest'
                        : 'bg-white text-koji-ink-strong border-koji-border'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <KojiPillarIcon
                          id={pillar.id}
                          imageUrl={pillar.imageUrl}
                          circleBgHex={pillar.circleBgHex}
                          ringHex={pillar.ringHex}
                          className="w-12 h-12 shrink-0"
                        />
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider text-right ${
                            isMusic ? 'text-koji-amber' : 'text-koji-vermilion'
                          }`}
                        >
                          {pillar.kicker}
                        </span>
                      </div>
                      <h3
                        className={`font-serif italic font-semibold text-xl ${
                          isMusic ? 'text-white' : 'text-koji-forest'
                        }`}
                      >
                        {pillar.title}
                      </h3>
                      <p
                        className={`text-xs leading-relaxed ${
                          isMusic ? 'text-koji-cream/85' : 'text-koji-ink-strong/75'
                        }`}
                      >
                        {pillar.summary}
                      </p>
                    </div>
                    <p
                      className={`text-[11px] pt-2 border-t ${
                        isMusic
                          ? 'border-white/15 text-koji-blush'
                          : 'border-koji-muted text-koji-ink-strong/60'
                      }`}
                    >
                      {pillar.detail}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* 9 Indonesian Single-Origin Coffee Series Showcase */}
        {siteConfig.about.showSingleOrigins && (
          <section className="rounded-[24px] bg-koji-cream border border-koji-cream-border p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-koji-vermilion">
                  250g Medium Coffee · Indonesian Heritage
                </p>
                <h2 className="font-display font-extrabold text-xl sm:text-2xl text-koji-forest">
                  9 Single-Origin Series
                </h2>
              </div>
              <button
                type="button"
                onClick={() =>
                  isGuestRestricted
                    ? openGuestGate('Pemesanan Single-Origin Coffee')
                    : navigate('catalog')
                }
                className="text-xs font-bold text-koji-forest inline-flex items-center gap-1 self-start sm:self-auto"
              >
                {isGuestRestricted ? 'Masuk untuk Beli Biji Kopi →' : 'Buka di Menu →'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
              {SINGLE_ORIGIN_BEANS.map((bean) => (
                <div
                  key={bean.id}
                  className="bg-white rounded-2xl border border-koji-cream-border p-3.5 flex items-start justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: bean.accentHex }}
                      />
                      <span className="text-koji-leaf">{bean.species}</span>
                      <span className="text-koji-ink-strong/40">·</span>
                      <span className="font-mono text-koji-vermilion">{bean.elevation}</span>
                    </div>
                    <h3 className="font-display font-extrabold text-sm text-koji-forest truncate">
                      {bean.origin}
                    </h3>
                    <p className="text-[11px] text-koji-ink-strong/70 line-clamp-2">{bean.notes}</p>
                  </div>
                  <span className="text-[10px] font-mono font-semibold text-koji-forest/60 shrink-0">
                    {bean.weight}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Official Daypart Pass & Full Circle Artwork Preview */}
        <section className="rounded-[24px] bg-koji-forest text-koji-cream border border-koji-leaf p-5 sm:p-7 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <p className="font-condensed tracking-wider text-sm uppercase text-koji-amber">
                3 DAYPART PASS & FULL CIRCLE
              </p>
              <h2 className="font-display font-extrabold text-xl sm:text-2xl text-white">
                Kopag, Daylight & <span className="font-serif italic font-medium text-koji-amber">After Dark</span>
              </h2>
            </div>
            <button
              type="button"
              onClick={() =>
                isGuestRestricted
                  ? openGuestGate('Kartu Stamp Daypart & Full Circle')
                  : navigate('loyalty')
              }
              className="px-4 py-2 rounded-full bg-koji-amber hover:bg-koji-vermilion text-white text-xs font-bold self-start sm:self-auto transition-colors"
            >
              {isGuestRestricted ? 'Daftar untuk Mulai Stamp →' : 'Buka Kartu Habit Pass →'}
            </button>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { title: 'Kopag Pass', sub: '07.00 – 12.00', img: OFFICIAL_ASSETS.kopagCover, fit: 'contain' as const },
              { title: 'Daylight Pass', sub: '12.00 – 17.00', img: OFFICIAL_ASSETS.daylightCover, fit: 'contain' as const },
              { title: 'After Dark Pass', sub: '17.00 – 22.00', img: OFFICIAL_ASSETS.afterdarkCover, fit: 'contain' as const },
              { title: 'KOJI Full Circle', sub: 'Ultimate Reward', img: OFFICIAL_ASSETS.fullCircleFront, fit: 'cover' as const },
            ].map((card) => (
              <div
                key={card.title}
                className="rounded-2xl overflow-hidden bg-black border border-white/15 flex flex-col"
              >
                <div className="aspect-[16/10] bg-[#0B1610] overflow-hidden">
                  <img
                    src={card.img}
                    alt={card.title}
                    referrerPolicy="no-referrer"
                    className={`w-full h-full ${card.fit === 'contain' ? 'object-contain' : 'object-cover'}`}
                  />
                </div>
                <div className="px-3 py-2 flex items-center justify-between gap-2 bg-koji-forest-deep/90">
                  <p className="text-xs font-bold text-white">{card.title}</p>
                  <span className="text-[10px] text-koji-amber font-medium shrink-0 whitespace-nowrap">{card.sub}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Location & Official Contact */}
        {siteConfig.about.showFooterContact && (
          <div className="koji-card p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 text-xs sm:text-sm text-koji-ink-strong/80">
            <div className="space-y-2.5 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="font-display font-bold text-base sm:text-xl text-koji-forest">
                  Lokasi & Kontak Resmi
                </h2>
                <span className="text-[11px] font-medium text-koji-ink-strong/55">
                  {siteConfig.storeInfo.creativeCredit}
                </span>
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-2">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-koji-vermilion shrink-0" />
                  <span>{siteConfig.storeInfo.address}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-koji-leaf shrink-0" />
                  <span>{siteConfig.storeInfo.openingHours}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-koji-leaf shrink-0" />
                  <span>{siteConfig.storeInfo.phone}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-koji-amber shrink-0" />
                  <span>{siteConfig.storeInfo.email}</span>
                </div>
                <div className="flex items-center gap-2">
                  <AtSign className="w-4 h-4 text-koji-forest shrink-0" />
                  <span>{siteConfig.storeInfo.instagram}</span>
                </div>
              </div>
              <p className="text-[11px] text-koji-ink-strong/50">{siteConfig.storeInfo.copyright}</p>
            </div>
            <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center gap-2.5 lg:w-72 shrink-0">
              <img
                src={OFFICIAL_ASSETS.brandTeamSheet}
                alt="KOJI Creative Team Identity"
                referrerPolicy="no-referrer"
                className="w-full h-16 object-cover rounded-xl border border-koji-border"
              />
              <div className="grid grid-cols-2 gap-2.5 w-full">
                <a
                  href={siteConfig.storeInfo.googleReviewUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="py-2.5 px-4 rounded-xl bg-koji-forest text-koji-cream font-semibold text-center"
                >
                  Google Maps
                </a>
                {isGuestRestricted ? (
                  <button
                    type="button"
                    onClick={() => logout()}
                    className="py-2.5 px-4 rounded-xl bg-koji-amber text-white font-semibold"
                  >
                    Join Koji
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigate('chat')}
                    className="py-2.5 px-4 rounded-xl bg-koji-canvas border border-koji-border-strong text-koji-forest font-semibold"
                  >
                    Chat Support
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
