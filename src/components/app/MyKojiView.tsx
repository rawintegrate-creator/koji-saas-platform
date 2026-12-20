import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Bell,
  Cake,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Crown,
  Gift,
  Headphones,
  Heart,
  History,
  Mail,
  MapPin,
  MessageCircle,
  Percent,
  Phone,
  QrCode,
  User,
  X,
} from 'lucide-react';
import { useKoji } from '../../context/KojiContext';
import { buildScrimStyle, formatRupiah } from '../../data/kojiData';
import { MembershipTier, Product } from '../../types/koji';
import {
  buildDefaultSelectedOptions,
  calculateSelectedOptionsDelta,
  extractLegacyIceSugar,
  resolveProductOptionGroups,
} from '../../utils/menuOptions';
import { BotanicalLeavesAccent, KojiLogoMark, ProductVisual, QrCodeMatrix } from '../shared/KojiBrand';
import { ProductDetailModal } from '../shared/ProductDetailModal';

const TIERS: MembershipTier[] = ['Seed', 'Brew', 'Roast', 'Reserve'];

export function MyKojiView() {
  const { customer, products, optionGroups, navigate, vouchers, addToCart, showToast, siteConfig } = useKoji();
  const [subView, setSubView] = useState<'dashboard' | 'detail' | 'favorites'>('dashboard');
  const [qrOpen, setQrOpen] = useState(false);
  const [favoriteDetailProduct, setFavoriteDetailProduct] = useState<Product | null>(null);

  const tierIndex = TIERS.indexOf(customer.tier);
  const availableVouchersCount = vouchers.filter((v) => v.claimed && !v.used).length;
  const favoriteProducts = products.filter((p) => customer.favorites.includes(p.id));
  const initials = customer.name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(customer.memberId);
      showToast(`KOJI ID ${customer.memberId} disalin`);
    } catch {
      showToast(customer.memberId, 'info');
    }
  };

  if (subView === 'detail') {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 lg:pt-7 pb-24 lg:pb-12 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSubView('dashboard')}
              className="w-9 h-9 rounded-full bg-white border border-koji-border flex items-center justify-center text-koji-green"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <h1 className="font-display font-bold text-base sm:text-xl text-koji-ink">My Koji</h1>
          </div>
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            aria-label="QR Member Saya"
            className="px-3 py-1.5 rounded-full bg-white border border-koji-border flex items-center gap-1.5 text-xs font-semibold text-koji-green"
          >
            <QrCode className="w-4 h-4" />
            <span>QR Member Saya</span>
          </button>
        </div>

        <div className="relative rounded-[20px] overflow-hidden bg-black text-white p-5 sm:p-7 min-h-[132px] sm:min-h-[160px] flex items-center">
          <img
            src={siteConfig.photos.memberBanner}
            alt="Member"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0" style={buildScrimStyle(siteConfig.theme)} />
          <div className="relative z-10 max-w-[230px] sm:max-w-md space-y-1.5">
            <Crown className="w-6 h-6 text-koji-gold" />
            <h2 className="font-display font-bold text-lg sm:text-2xl text-koji-amber-soft">
              {customer.tier} Member
            </h2>
            <p className="text-[11px] sm:text-xs text-koji-cream/85 leading-snug">
              Terima kasih sudah menjadi bagian dari {siteConfig.storeInfo.name}!
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="koji-card p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm sm:text-base text-koji-ink">
                Detail Akun
              </h3>
              <button
                type="button"
                onClick={() => navigate('settings')}
                className="px-3 py-1 rounded-full border border-koji-cta text-koji-cta text-[11px] font-semibold"
              >
                Edit
              </button>
            </div>

            <div className="divide-y divide-koji-muted text-xs sm:text-sm">
              <div className="py-2 flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-koji-ink/65">
                  <User className="w-4 h-4 text-koji-green" />
                  Nama Lengkap
                </span>
                <span className="font-semibold text-koji-ink">{customer.name}</span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-koji-ink/65">
                  <Phone className="w-4 h-4 text-koji-green" />
                  Nomor HP
                </span>
                <span className="font-semibold text-koji-ink tabular-nums">{customer.phone}</span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-koji-ink/65">
                  <Mail className="w-4 h-4 text-koji-green" />
                  Email
                </span>
                <span className="font-semibold text-koji-ink">{customer.email}</span>
              </div>
            </div>
          </div>

          <div className="koji-card p-4 sm:p-5 space-y-3 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm sm:text-base text-koji-ink">
                Ringkasan Poin
              </h3>
              <button
                type="button"
                onClick={() => navigate('loyalty')}
                className="text-[11px] sm:text-xs font-semibold text-koji-cta"
              >
                Lihat Detail →
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="flex items-center gap-2.5">
                <span className="text-xl text-koji-gold">★</span>
                <div>
                  <p className="font-display font-extrabold text-lg sm:text-xl text-koji-ink tabular-nums leading-none">
                    {customer.availablePoints.toLocaleString('id-ID')}
                  </p>
                  <p className="text-[10px] sm:text-xs text-koji-ink/60 mt-0.5">Poin Koji</p>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <Gift className="w-6 h-6 text-koji-green" />
                <div>
                  <p className="font-display font-extrabold text-lg sm:text-xl text-koji-ink tabular-nums leading-none">
                    {availableVouchersCount}
                  </p>
                  <p className="text-[10px] sm:text-xs text-koji-ink/60 mt-0.5">
                    Voucher Tersedia
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-sm sm:text-base text-koji-ink">
              Benefit Member
            </h3>
            <button
              type="button"
              onClick={() => navigate('member_guide')}
              className="text-[11px] sm:text-xs font-semibold text-koji-green"
            >
              Lihat Semua →
            </button>
          </div>
          <div className="grid grid-cols-4 gap-2 sm:gap-3">
            {[
              { label: 'Diskon Spesial', icon: Percent },
              { label: 'Free Menu', icon: Gift },
              { label: 'Birthday Reward', icon: Cake },
              { label: 'Exclusive Event', icon: Crown },
            ].map((b) => {
              const Icon = b.icon;
              return (
                <div
                  key={b.label}
                  className="bg-white rounded-2xl border border-koji-border p-2.5 sm:p-4 text-center flex flex-col items-center gap-1.5"
                >
                  <Icon className="w-5 h-5 text-koji-green" />
                  <span className="text-[10px] sm:text-xs font-semibold text-koji-ink leading-tight">
                    {b.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={() => navigate('loyalty')}
          className="w-full rounded-2xl bg-koji-green text-white p-4 sm:p-5 flex items-center justify-between gap-3 text-left"
        >
          <div>
            <p className="font-display font-bold text-sm sm:text-base">Struktur Tier My Koji</p>
            <p className="text-[11px] sm:text-xs text-white/80 mt-0.5">
              Seed → Brew → Roast → Reserve · Tukar poin tidak menurunkan tier.
            </p>
          </div>
          <span className="w-8 h-8 rounded-full border border-white/30 flex items-center justify-center shrink-0">
            <ArrowRight className="w-4 h-4" />
          </span>
        </button>
      </div>
    );
  }

  if (subView === 'favorites') {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 lg:pt-7 pb-24 lg:pb-12 space-y-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSubView('dashboard')}
            className="w-9 h-9 rounded-full bg-white border border-koji-border flex items-center justify-center text-koji-green"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <h1 className="font-display font-bold text-base sm:text-xl text-koji-ink">
            Menu Favorit
          </h1>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {favoriteProducts.map((p) => (
            <div
              key={p.id}
              onClick={() => setFavoriteDetailProduct(p)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setFavoriteDetailProduct(p);
                }
              }}
              className="koji-card p-3 sm:p-4 flex items-center justify-between gap-3 cursor-pointer hover:border-koji-green/40 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl overflow-hidden bg-koji-canvas shrink-0">
                  <ProductVisual name={p.name} image={p.image} cupTint={p.cupTint} />
                </div>
                <div className="min-w-0">
                  <p className="font-display font-bold text-xs sm:text-sm text-koji-ink truncate">
                    {p.name}
                  </p>
                  <p className="text-[11px] sm:text-xs font-semibold text-koji-green tabular-nums">
                    {formatRupiah(p.price)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const groups = resolveProductOptionGroups(p, optionGroups);
                  const defaultSelected = buildDefaultSelectedOptions(groups);
                  const legacy = extractLegacyIceSugar(defaultSelected);
                  const unitPrice = p.price + calculateSelectedOptionsDelta(defaultSelected);
                  addToCart({
                    productId: p.id,
                    name: p.name,
                    image: p.image,
                    cupTint: p.cupTint,
                    unitPrice,
                    quantity: 1,
                    selectedOptions: defaultSelected.length > 0 ? defaultSelected : undefined,
                    iceLevel: legacy.iceLevel,
                    sugarLevel: legacy.sugarLevel,
                  });
                }}
                className="px-3.5 py-1.5 rounded-full bg-koji-green text-white text-xs font-semibold shrink-0"
              >
                Tambah
              </button>
            </div>
          ))}
        </div>

        <ProductDetailModal
          open={Boolean(favoriteDetailProduct)}
          product={favoriteDetailProduct}
          optionGroups={optionGroups}
          mode="add"
          onClose={() => setFavoriteDetailProduct(null)}
          onConfirm={(payload) => {
            if (!favoriteDetailProduct) return;
            addToCart({
              productId: favoriteDetailProduct.id,
              name: favoriteDetailProduct.name,
              image: favoriteDetailProduct.image,
              cupTint: favoriteDetailProduct.cupTint,
              unitPrice: payload.unitPrice,
              quantity: payload.quantity,
              selectedOptions:
                payload.selectedOptions.length > 0 ? payload.selectedOptions : undefined,
              iceLevel: payload.iceLevel,
              sugarLevel: payload.sugarLevel,
              notes: payload.notes,
            });
            setFavoriteDetailProduct(null);
          }}
        />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 lg:pt-7 pb-24 lg:pb-12 space-y-4">
      {/* Mobile Header */}
      <div className="flex lg:hidden items-center justify-between">
        <div className="flex items-center gap-2">
          <KojiLogoMark
            variant={siteConfig.branding.logoVariant}
            customLogoUrl={siteConfig.branding.customLogoUrl}
            darkLogoUrl={siteConfig.branding.darkLogoUrl}
            heightPx={siteConfig.branding.mobileLogoHeightPx}
            className="w-7 h-7"
          />
          <div className="text-sm leading-[0.95] text-koji-forest">
            <span className="font-normal">{siteConfig.branding.brandPrefix}</span>
            <span className="block font-extrabold">{siteConfig.branding.brandBold}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('loyalty')}
            className="relative w-9 h-9 rounded-full bg-white border border-koji-border flex items-center justify-center text-koji-ink"
            aria-label="Notifikasi"
          >
            <Bell className="w-4 h-4" />
            <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-koji-cta text-white text-[9px] font-bold flex items-center justify-center">
              2
            </span>
          </button>
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className="px-3 py-1.5 rounded-full bg-white border border-koji-border flex items-center gap-1.5 text-[11px] font-semibold text-koji-green"
            aria-label="QR Member Saya"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>QR Member Saya</span>
          </button>
        </div>
      </div>

      {/* Desktop Header */}
      <div className="hidden lg:flex items-center justify-between">
        <h1 className="font-display font-extrabold text-2xl text-koji-green">My Koji Member</h1>
        <button
          type="button"
          onClick={() => setQrOpen(true)}
          className="px-4 py-2 rounded-full bg-white border border-koji-border text-xs font-semibold text-koji-green inline-flex items-center gap-2"
        >
          <QrCode className="w-4 h-4" />
          QR Member Saya
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start">
        <div className="lg:col-span-5 space-y-3.5">
          {/* Profile Identity Row */}
          <button
            type="button"
            onClick={() => setSubView('detail')}
            className="w-full koji-card lg:p-4 p-2 flex items-center gap-3.5 text-left"
          >
            <div className="w-16 h-16 rounded-full bg-koji-green text-white font-display font-bold text-xl flex items-center justify-center shrink-0 shadow-sm">
              {initials || 'AB'}
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-display font-bold text-lg text-koji-ink inline-flex items-center gap-1.5">
                <span>{customer.name}</span>
                <CheckCircle2 className="w-4 h-4 text-koji-green fill-koji-sage" />
              </p>
              <p className="text-xs text-koji-ink/70 flex items-center gap-1">
                <Crown className="w-3.5 h-3.5 text-koji-gold" />
                <span>{customer.tier} Member</span>
              </p>
              <div className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-koji-canvas border border-koji-border text-[10px] font-mono font-semibold text-koji-ink/75">
                <span>KOJI ID {customer.memberId}</span>
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCopyId();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCopyId();
                  }}
                  className="text-koji-green"
                >
                  <Copy className="w-3 h-3" />
                </span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-koji-ink/40 shrink-0" />
          </button>

          {/* Dark Forest Poin Koji Card */}
          <div className="relative rounded-[20px] overflow-hidden bg-koji-forest text-koji-cream p-4 sm:p-5">
            <BotanicalLeavesAccent className="w-28 h-28 absolute -right-4 -bottom-6 opacity-35 pointer-events-none" />
            <div className="relative z-10 flex items-center justify-between">
              <div>
                <p className="text-xs text-koji-cream/85 flex items-center gap-1.5">
                  <span className="text-koji-amber">★</span>
                  Poin Koji
                </p>
                <p className="font-display font-extrabold text-3xl mt-0.5 tabular-nums text-white">
                  {customer.availablePoints.toLocaleString('id-ID')}
                </p>
                <p className="text-[11px] text-koji-cream/75 mt-0.5 tabular-nums">
                  {customer.lifetimePoints} pt lifetime · {availableVouchersCount} voucher
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('loyalty')}
                className="px-4 py-2 rounded-full border border-koji-cream/35 bg-white/10 hover:bg-white/20 text-xs font-semibold text-white inline-flex items-center gap-1"
              >
                Tukar Poin
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Progress Member Card (Seed -> Brew -> Roast -> Reserve) */}
          <button
            type="button"
            onClick={() => setSubView('detail')}
            className="w-full koji-card p-3.5 sm:p-4 flex items-center gap-3 text-left"
          >
            <div className="w-10 h-10 rounded-full bg-koji-forest flex items-center justify-center shrink-0">
              <KojiLogoMark variant="amber" className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-display font-bold text-xs sm:text-sm text-koji-ink">
                Progress Member
              </p>
              <p className="text-[11px] text-koji-ink/65">
                Tier {customer.tier} (Seed → Brew → Roast → Reserve)
              </p>
              <div className="mt-2 h-1.5 rounded-full bg-koji-border overflow-hidden">
                <div
                  className="h-full rounded-full bg-koji-green"
                  style={{ width: `${((tierIndex + 1) / TIERS.length) * 100}%` }}
                />
              </div>
            </div>
            <Award className="w-4 h-4 text-koji-cta shrink-0" />
          </button>
        </div>

        <div className="lg:col-span-7 space-y-3.5">
          {/* 3x2 Quick Access Tiles */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
            {[
              { label: 'Riwayat\nTransaksi', icon: History, onClick: () => navigate('track') },
              { label: 'Voucher\nSaya', icon: Gift, onClick: () => navigate('loyalty') },
              { label: 'Alamat\nPengiriman', icon: MapPin, onClick: () => navigate('shipping') },
              { label: 'Favorit\nMenu', icon: Heart, onClick: () => setSubView('favorites') },
              { label: 'Panduan\nMember', icon: Headphones, onClick: () => navigate('member_guide') },
              { label: 'Chat\nSupport', icon: MessageCircle, onClick: () => navigate('chat'), dot: true },
            ].map((tile) => {
              const Icon = tile.icon;
              return (
                <button
                  key={tile.label}
                  type="button"
                  onClick={tile.onClick}
                  className="relative bg-white rounded-2xl border border-koji-border hover:border-koji-green/35 p-3 sm:p-5 flex flex-col items-center justify-center text-center gap-1.5 sm:gap-2 shadow-xs transition-colors"
                >
                  {tile.dot && (
                    <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-koji-cta" />
                  )}
                  <Icon className="w-5 h-5 sm:w-6 sm:h-6 text-koji-green" />
                  <span className="text-[11px] sm:text-xs font-semibold text-koji-ink whitespace-pre-line leading-tight">
                    {tile.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Bottom Promo Banner — Full-bleed with seamless black scrim */}
          <button
            type="button"
            onClick={() => navigate('loyalty')}
            className="relative w-full rounded-[20px] overflow-hidden bg-black text-white p-4 sm:p-5 text-left flex items-center justify-between"
          >
            <img
              src={siteConfig.photos.memberBanner}
              alt="Special My Koji"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0" style={buildScrimStyle(siteConfig.theme)} />
            <div className="relative z-10 max-w-[225px] sm:max-w-sm space-y-1">
              <p className="text-[10px] tracking-wider uppercase text-koji-amber font-bold">
                {siteConfig.storeInfo.name}
              </p>
              <p className="font-display font-bold text-sm sm:text-base leading-snug text-white">
                Special for My Koji Member
              </p>
              <p className="text-[10px] sm:text-xs text-koji-cream/85">
                Dapatkan banyak benefit spesial!
              </p>
            </div>
            <span className="relative z-10 w-8 h-8 rounded-full bg-black/50 border border-white/30 flex items-center justify-center">
              <ArrowRight className="w-4 h-4" />
            </span>
          </button>
        </div>
      </div>

      {/* Member QR Modal */}
      {qrOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-koji-forest-deep/50 backdrop-blur-xs"
            onClick={() => setQrOpen(false)}
          />
          <div className="relative z-10 w-full max-w-[340px] glassmorphism bg-white/90 rounded-3xl p-5 text-center space-y-3.5 shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="font-display font-bold text-sm text-koji-green">QR Member Saya</span>
              <button
                type="button"
                onClick={() => setQrOpen(false)}
                className="w-8 h-8 rounded-full bg-koji-canvas flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 rounded-2xl bg-koji-canvas border border-koji-border inline-block mx-auto">
              <QrCodeMatrix value={`KOJI-MEMBER:${customer.memberId}`} size={172} />
            </div>
            <p className="font-mono text-xs font-bold text-koji-green">{customer.memberId}</p>
            <p className="text-[11px] text-koji-ink/70">
              Tunjukkan ke kasir untuk catat poin & cap Habit Pass otomatis.
            </p>
            <button
              type="button"
              onClick={() => setQrOpen(false)}
              className="w-full py-2.5 rounded-full bg-koji-green text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
            >
              <Check className="w-3.5 h-3.5" />
              Tutup
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
