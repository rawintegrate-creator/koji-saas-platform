import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Heart, Info, Plus, Search, ShoppingBag, X } from 'lucide-react';
import { useKoji } from '../../context/KojiContext';
import { buildScrimStyle, formatRupiah } from '../../data/kojiData';
import { Product, ProductCategory } from '../../types/koji';
import {
  buildDefaultSelectedOptions,
  calculateSelectedOptionsDelta,
  extractLegacyIceSugar,
  resolveProductOptionGroups,
} from '../../utils/menuOptions';
import { CoffeeBreakSticker, KojiStarburstBadge, ProductVisual } from '../shared/KojiBrand';
import { ProductDetailModal } from '../shared/ProductDetailModal';

const CATEGORIES: ProductCategory[] = [
  'Semua',
  'Signature',
  'Espresso',
  'Kopi Susu',
  'Manual Brew',
  'Non-Coffee',
  'Tea',
  'Mocktails',
  'Snack',
  'Food',
  'Single Origin',
  'Terlaris',
];

export function CatalogView() {
  const {
    products,
    optionGroups,
    searchQuery,
    setSearchQuery,
    addToCart,
    cart,
    cartCount,
    cartSubtotal,
    navigate,
    customer,
    toggleFavorite,
    siteConfig,
    fulfillmentMethod,
    selectedTable,
  } = useKoji();

  const [activeCategory, setActiveCategory] = useState<ProductCategory>('Semua');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchesCategory =
        activeCategory === 'Semua'
          ? true
          : activeCategory === 'Terlaris'
          ? Boolean(p.isBestSeller)
          : p.category === activeCategory;
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    });
  }, [products, activeCategory, searchQuery]);

  const openDetail = (product: Product) => {
    setSelectedProduct(product);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 lg:pt-7 pb-36 lg:pb-24 space-y-3.5 lg:space-y-5">
      {/* Header matching Reference Image 8 */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="w-9 h-9 rounded-full bg-white border border-koji-border flex items-center justify-center text-koji-forest lg:hidden"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="font-display font-bold text-lg sm:text-2xl text-koji-forest">Menu</h1>
            <p className="hidden sm:block text-xs text-koji-ink-strong/65">
              Coffee Break, Single-Origin Nusantara & Comfort Food dari bar Griya Shanta Blk. K No. 360
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate('cart')}
          className="relative w-9 h-9 sm:w-auto sm:px-4 sm:py-2 rounded-full bg-white border border-[#14261C]/15 flex items-center justify-center gap-2 text-[#14261C] hover:border-[#14261C]/40 transition-colors"
        >
          <ShoppingBag className="w-4 h-4" />
          <span className="hidden sm:inline text-xs font-semibold">Keranjang</span>
          {cartCount > 0 && (
            <span className="absolute -top-1 -right-1 sm:static min-w-[18px] h-[18px] sm:w-5 sm:h-5 px-1 rounded-full bg-koji-cta text-white text-[11px] font-mono font-bold flex items-center justify-center tabular-nums">
              {cartCount}
            </span>
          )}
        </button>
      </div>

      {fulfillmentMethod === 'dine_in' && selectedTable?.number && (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-white border border-[#14261C]/12 text-xs">
          <div className="min-w-0 truncate text-[#14261C]">
            <span className="font-bold">Dine-In · Meja {selectedTable.number}</span>
            <span className="text-neutral-500"> · {selectedTable.area} · Pesanan langsung diantar</span>
          </div>
          <button
            type="button"
            onClick={() => navigate('cart')}
            className="text-xs font-semibold text-koji-cta hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Lihat Keranjang ({cartCount})
          </button>
        </div>
      )}

      {/* Search & Category Filter Pills */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="relative flex items-center lg:w-80">
          <Search className="w-4 h-4 text-koji-ink/45 absolute left-3.5 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari minuman favoritmu..."
            className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-white border border-[#14261C]/15 text-xs sm:text-sm text-[#14261C] focus:outline-none focus:ring-2 focus:ring-[#14261C]/15 focus:border-[#14261C] transition-all"
          />
          {searchQuery.trim().length > 0 && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Hapus pencarian"
              className="absolute right-2.5 w-6 h-6 rounded-full bg-white border border-koji-border-strong text-koji-ink/70 hover:text-koji-green flex items-center justify-center"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {CATEGORIES.map((cat) => {
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-koji-cta text-white'
                    : 'bg-koji-muted text-koji-ink/75 hover:text-koji-green'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Full-bleed dark promo banner with seamless black scrim */}
      {!searchQuery && activeCategory === 'Semua' && (
        <div className="relative rounded-[20px] sm:rounded-[24px] overflow-hidden bg-black text-white p-4 sm:p-6 min-h-[132px] sm:min-h-[164px] flex items-center justify-between gap-4">
          <img
            src={siteConfig.photos.catalogBanner}
            alt="Varian Favorit"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0" style={buildScrimStyle(siteConfig.theme)} />
          <div className="relative z-10 max-w-[230px] sm:max-w-md space-y-2.5">
            <p className="font-display font-bold text-base sm:text-xl leading-snug text-white">
              Rasakan Semua Varian Favorit di {siteConfig.storeInfo.name}
            </p>
            <button
              type="button"
              onClick={() => navigate('bundle')}
              className="px-3.5 sm:px-5 py-1.5 sm:py-2 rounded-full bg-white text-koji-forest text-[11px] sm:text-xs font-bold inline-flex items-center gap-1.5 hover:bg-koji-cream transition-colors"
            >
              Jelajahi
              <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            </button>
          </div>
          {siteConfig.branding.showCoffeeBreakBadge && (
            <CoffeeBreakSticker className="hidden sm:block w-24 lg:w-28 h-auto relative z-10 rotate-3" />
          )}
        </div>
      )}

      {/* Responsive Product Grid: 3 cols on phone (matching Reference Image 8), 4 on tablet, 5 on desktop */}
      {filteredProducts.length === 0 ? (
        <div className="koji-card p-8 text-center space-y-2">
          <p className="font-display font-bold text-base text-koji-green">Menu tidak ditemukan</p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setActiveCategory('Semua');
            }}
            className="px-4 py-2 rounded-full bg-koji-green text-white text-xs font-semibold"
          >
            Reset Pencarian
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4 pb-4">
          {filteredProducts.map((product, idx) => {
            const isFav = customer.favorites.includes(product.id);
            const isSoldOut = product.available === false || product.stock === 0;
            const isLowStock =
              !isSoldOut && typeof product.stock === 'number' && product.stock > 0 && product.stock <= 10;
            const inCartQty = cart
              .filter((c) => c.productId === product.id)
              .reduce((sum, c) => sum + c.quantity, 0);

            const handleQuickAdd = () => {
              if (isSoldOut) return;
              const groups = resolveProductOptionGroups(product, optionGroups);
              const defaultSelected = buildDefaultSelectedOptions(groups);
              const legacy = extractLegacyIceSugar(defaultSelected);
              const unitPrice = product.price + calculateSelectedOptionsDelta(defaultSelected);
              addToCart({
                productId: product.id,
                name: product.name,
                image: product.image,
                cupTint: product.cupTint,
                unitPrice,
                quantity: 1,
                selectedOptions: defaultSelected.length > 0 ? defaultSelected : undefined,
                iceLevel: legacy.iceLevel,
                sugarLevel: legacy.sugarLevel,
              });
            };

            return (
              <motion.div
                key={product.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: Math.min(idx * 0.03, 0.22) }}
                role="button"
                tabIndex={isSoldOut ? -1 : 0}
                aria-disabled={isSoldOut}
                onClick={handleQuickAdd}
                onKeyDown={(e) => {
                  if (!isSoldOut && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    handleQuickAdd();
                  }
                }}
                className={`group relative aspect-square rounded-2xl overflow-hidden border select-none transition-all ${
                  isSoldOut
                    ? 'border-[#14261C]/10 opacity-70 cursor-not-allowed'
                    : inCartQty > 0
                    ? 'border-[#EA580C] ring-2 ring-[#EA580C]/25 cursor-pointer'
                    : 'border-[#14261C]/12 hover:border-[#14261C]/45 cursor-pointer'
                }`}
              >
                <ProductVisual
                  name={product.name}
                  image={product.image}
                  cupTint={product.cupTint}
                  cupSwirl={product.cupSwirl}
                  className={`absolute inset-0 w-full h-full object-cover transition-transform duration-300 ${
                    isSoldOut ? 'grayscale opacity-70' : 'group-hover:scale-105'
                  }`}
                />

                {isSoldOut && (
                  <div className="absolute inset-0 bg-[#0D1912]/55 flex items-center justify-center z-10 pointer-events-none">
                    <span className="px-2.5 py-1 rounded bg-white text-[#14261C] text-[11px] font-extrabold uppercase tracking-wider">
                      Habis
                    </span>
                  </div>
                )}

                {/* Top-left: Qty badge OR starburst / stock */}
                <div className="absolute top-2 left-2 z-20 flex flex-col items-start gap-1 pointer-events-none">
                  {inCartQty > 0 ? (
                    <span className="px-2 py-0.5 rounded-full bg-[#EA580C] text-white font-mono text-[11px] font-bold shadow-sm tabular-nums">
                      ×{inCartQty}
                    </span>
                  ) : isLowStock ? (
                    <span className="px-2 py-0.5 rounded-full bg-[#EA580C] text-white font-mono text-[11px] font-bold tabular-nums">
                      Sisa {product.stock}
                    </span>
                  ) : (
                    !isSoldOut &&
                    product.priceLabel && (
                      <KojiStarburstBadge
                        label={product.priceLabel}
                        sizeClass="w-8 h-8 sm:w-9 sm:h-9"
                      />
                    )
                  )}
                </div>

                {/* Top-right: Favorite + Separate Detail (info) buttons */}
                <div className="absolute top-2 right-2 z-20 flex items-center gap-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFavorite(product.id);
                    }}
                    aria-label={`Favorit ${product.name}`}
                    className="w-7 h-7 rounded-full bg-white/90 hover:bg-white flex items-center justify-center text-[#14261C]/70 shadow-sm cursor-pointer border-0"
                  >
                    <Heart
                      className={`w-3.5 h-3.5 ${
                        isFav ? 'fill-[#EA580C] text-[#EA580C]' : ''
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openDetail(product);
                    }}
                    aria-label={`Detail ${product.name}`}
                    className="w-7 h-7 rounded-full bg-white/90 hover:bg-white flex items-center justify-center text-[#14261C] shadow-sm cursor-pointer border-0"
                  >
                    <Info className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Bottom scrim: core info only */}
                <div className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-[#0D1912]/95 via-[#0D1912]/65 to-transparent pt-10 pb-2.5 px-2.5 pointer-events-none">
                  <h3 className="font-display font-bold text-xs text-white leading-tight line-clamp-2 m-0">
                    {product.name}
                    {product.isBestSeller && (
                      <span className="text-[#FDBA74] ml-0.5" title="Menu Favorit">
                        *
                      </span>
                    )}
                  </h3>
                  <div className="flex items-center justify-between gap-1 mt-1">
                    <span className="text-xs font-mono font-bold text-[#FDBA74] tabular-nums truncate">
                      {formatRupiah(product.price)}
                    </span>
                    {!isSoldOut && (
                      <span className="w-5 h-5 rounded-full bg-white/15 text-white flex items-center justify-center shrink-0">
                        <Plus className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Dark Green Floating Cart Bar above bottom nav on mobile, centered pill on desktop */}
      {cartCount > 0 && (
        <div className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 w-full max-w-[430px] lg:max-w-lg px-4 z-30">
          <button
            type="button"
            onClick={() => navigate('cart')}
            className="w-full px-4 py-2.5 sm:py-3 rounded-2xl bg-[#14261C] text-[#F7F6F2] border border-[#14261C] shadow-xl flex items-center justify-between"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center">
                <ShoppingBag className="w-4 h-4 text-koji-cta" />
              </div>
              <div className="text-left">
                <p className="text-[11px] font-mono text-white/75 tabular-nums">{cartCount} Item</p>
                <p className="font-mono font-bold text-xs sm:text-sm tabular-nums">
                  {formatRupiah(cartSubtotal)}
                </p>
              </div>
            </div>
            <span className="px-4 py-1.5 rounded-full bg-koji-cta text-white text-xs font-bold inline-flex items-center gap-1">
              Pesan
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>
        </div>
      )}

      {/* Shared Product Detail Sheet */}
      <ProductDetailModal
        open={Boolean(selectedProduct)}
        product={selectedProduct}
        optionGroups={optionGroups}
        mode="add"
        onClose={() => setSelectedProduct(null)}
        onConfirm={(payload) => {
          if (!selectedProduct) return;
          addToCart({
            productId: selectedProduct.id,
            name: selectedProduct.name,
            image: selectedProduct.image,
            cupTint: selectedProduct.cupTint,
            unitPrice: payload.unitPrice,
            quantity: payload.quantity,
            selectedOptions:
              payload.selectedOptions.length > 0 ? payload.selectedOptions : undefined,
            iceLevel: payload.iceLevel,
            sugarLevel: payload.sugarLevel,
            notes: payload.notes,
          });
          setSelectedProduct(null);
        }}
      />
    </div>
  );
}
