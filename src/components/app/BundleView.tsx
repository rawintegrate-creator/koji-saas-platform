import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Plus, X } from 'lucide-react';
import { useKoji } from '../../context/KojiContext';
import { buildScrimStyle, formatRupiah } from '../../data/kojiData';
import { ProductVisual } from '../shared/KojiBrand';

export function BundleView() {
  const { products, bundles, addToCart, navigate, showToast, siteConfig } = useKoji();
  const [activeOptionId, setActiveOptionId] = useState<'3-pack' | '5-pack' | 'mix'>('3-pack');

  const eligibleProducts = useMemo(() => {
    const filtered = products.filter((p) => p.bundleEligible);
    return filtered.length > 0 ? filtered : products.filter((p) => p.isBeverage);
  }, [products]);
  const activeBundle = bundles.find((b) => b.id === activeOptionId) || bundles[0];

  const [selectedIds, setSelectedIds] = useState<string[]>([
    'matcha-miracle',
    'dawn-whisper',
    'choco-berry-drift',
  ]);

  const handleSelectBundleType = (id: '3-pack' | '5-pack' | 'mix') => {
    setActiveOptionId(id);
    const targetSlots = bundles.find((b) => b.id === id)?.slots || 3;
    setSelectedIds((prev) => {
      if (prev.length >= targetSlots) return prev.slice(0, targetSlots);
      const padded = [...prev];
      while (padded.length < targetSlots && eligibleProducts.length > 0) {
        padded.push(eligibleProducts[padded.length % eligibleProducts.length].id);
      }
      return padded;
    });
  };

  const handleSlotAdd = (productId: string) => {
    setSelectedIds((prev) => {
      if (prev.length < activeBundle.slots) {
        return [...prev, productId];
      }
      return [...prev.slice(0, activeBundle.slots - 1), productId];
    });
  };

  const handleRemoveSlot = (index: number) => {
    setSelectedIds((prev) => prev.filter((_, idx) => idx !== index));
  };

  const selectedItems = selectedIds
    .map((id) => eligibleProducts.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const savings = activeBundle.originalPrice - activeBundle.bundlePrice;
  const isComplete = selectedItems.length === activeBundle.slots;

  const handleAddBundleToCart = () => {
    if (!isComplete) {
      showToast(`Pilih ${activeBundle.slots} varian terlebih dahulu`, 'error');
      return;
    }
    addToCart({
      productId: `bundle-${activeBundle.id}`,
      name: activeBundle.title,
      image: siteConfig.photos.bundleBanner,
      cupTint: siteConfig.theme.botanicalGreenHex,
      unitPrice: activeBundle.bundlePrice,
      quantity: 1,
      isBundle: true,
      bundleItems: selectedItems.map((p) => p.name),
    });
    navigate('cart');
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 lg:pt-7 pb-28 lg:pb-12 space-y-3.5 lg:space-y-6">
      {/* Header matching Reference Image 8 */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="w-9 h-9 rounded-full bg-white border border-koji-border flex items-center justify-center text-koji-green lg:hidden"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="font-display font-bold text-lg sm:text-2xl text-koji-ink">
              Paket Bundle
            </h1>
            <p className="hidden sm:block text-xs text-koji-ink/65">
              Racik kombo 3-Pack, 5-Pack, atau Mix Bundle lebih hemat hingga 23%
            </p>
          </div>
        </div>

        {/* Tabs: 3-Pack / 5-Pack / Mix Bundle */}
        <div className="grid grid-cols-3 gap-2 sm:w-80">
          {bundles.map((opt) => {
            const active = opt.id === activeOptionId;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectBundleType(opt.id)}
                className={`py-2 px-3 rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-koji-cta text-white'
                    : 'bg-koji-muted text-koji-ink/75 hover:text-koji-green'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Full-bleed Hero Promo Card with seamless black gradient scrim */}
      <div className="relative rounded-[22px] overflow-hidden bg-black border border-black/15 min-h-[168px] sm:min-h-[210px] flex items-center p-4 sm:p-7">
        <img
          src={siteConfig.photos.bundleBanner}
          alt={activeBundle.title}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0" style={buildScrimStyle(siteConfig.theme)} />
        <div className="relative z-10 max-w-[225px] sm:max-w-sm space-y-2 text-white">
          <h2 className="font-display font-extrabold text-xl sm:text-3xl leading-[1.05] text-white">
            {activeBundle.label.toUpperCase()}
            <span className="block text-base sm:text-xl font-bold text-koji-cream">Bundle Hemat</span>
          </h2>
          <p className="text-[11px] sm:text-sm text-koji-cream/85 leading-snug">
            Pilih {activeBundle.slots} varian favoritmu, lebih hemat!
          </p>
          <div className="inline-block px-3.5 py-1.5 rounded-xl glassmorphism bg-black/45 text-white">
            <p className="text-[9px] sm:text-[10px] text-koji-cream/80">Hemat hingga</p>
            <p className="font-display font-extrabold text-lg sm:text-xl text-koji-amber leading-none">
              {activeBundle.discountPercent}%
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 space-y-4">
          {/* Selected Slots Row */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm sm:text-base text-koji-ink">
                Pilih {activeBundle.slots} Varian
              </h3>
              <button
                type="button"
                onClick={() => navigate('catalog')}
                className="text-xs font-semibold text-koji-green inline-flex items-center gap-1"
              >
                Lihat Semua →
              </button>
            </div>

            <div className={`grid gap-2 sm:gap-3 ${activeBundle.slots === 5 ? 'grid-cols-5' : 'grid-cols-3'}`}>
              {Array.from({ length: activeBundle.slots }).map((_, idx) => {
                const prod = selectedItems[idx];
                return (
                  <div
                    key={idx}
                    className="relative bg-white rounded-2xl border border-koji-border p-2 sm:p-3 flex flex-col items-center text-center gap-1.5 min-h-[104px] sm:min-h-[126px] justify-center shadow-xs"
                  >
                    {prod ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleRemoveSlot(idx)}
                          className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-koji-ink/65 text-white flex items-center justify-center"
                        >
                          <X className="w-3 h-3" />
                        </button>
                        <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden bg-koji-canvas">
                          <ProductVisual
                            name={prod.name}
                            image={prod.image}
                            cupTint={prod.cupTint}
                            cupSwirl={prod.cupSwirl}
                            className="w-full h-full"
                          />
                        </div>
                        <p className="text-[10px] sm:text-xs font-semibold text-koji-ink leading-tight line-clamp-1">
                          {prod.name}
                        </p>
                      </>
                    ) : (
                      <span className="text-[10px] sm:text-xs text-koji-ink/45">Slot {idx + 1}</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Quick Beverage Picker */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-koji-ink/70">Tambahkan Varian ke Slot:</p>
            <div className="grid grid-cols-3 sm:grid-cols-3 gap-2">
              {eligibleProducts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSlotAdd(p.id)}
                  className="bg-white rounded-xl border border-koji-border p-2.5 flex items-center justify-between gap-1.5 text-left hover:border-koji-green transition-colors"
                >
                  <span className="text-[10px] sm:text-xs font-semibold text-koji-ink truncate">
                    {p.name}
                  </span>
                  <Plus className="w-3.5 h-3.5 text-koji-green shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Summary & CTA matching Reference Image 8 */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-koji-border p-4 sm:p-5 space-y-4 shadow-xs lg:sticky lg:top-24">
          <h3 className="hidden lg:block font-display font-bold text-base text-koji-green">
            Ringkasan Bundle
          </h3>
          <div className="grid grid-cols-3 lg:grid-cols-1 lg:gap-2 text-center lg:text-left">
            <div className="text-left lg:flex lg:justify-between">
              <p className="text-[10px] sm:text-xs text-koji-ink/60">Subtotal</p>
              <p className="font-display font-bold text-xs sm:text-sm text-koji-ink tabular-nums">
                {formatRupiah(activeBundle.originalPrice)}
              </p>
            </div>
            <div className="lg:flex lg:justify-between">
              <p className="text-[10px] sm:text-xs text-koji-ink/60">Hemat</p>
              <p className="font-display font-bold text-xs sm:text-sm text-koji-cta tabular-nums">
                - {formatRupiah(savings)}
              </p>
            </div>
            <div className="text-right lg:flex lg:justify-between lg:pt-2 lg:border-t lg:border-koji-border">
              <p className="text-[10px] sm:text-xs text-koji-ink/60">Total</p>
              <p className="font-display font-extrabold text-sm sm:text-base text-koji-ink tabular-nums">
                {formatRupiah(activeBundle.bundlePrice)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleAddBundleToCart}
            className="w-full py-3.5 rounded-full bg-koji-cta hover:bg-koji-cta-hover text-white font-display font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md shadow-koji-cta/25 transition-colors"
          >
            Tambah ke Keranjang
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
