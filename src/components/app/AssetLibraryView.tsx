import React, { useState } from 'react';
import { ArrowLeft, Crop, Download, Eye, Layers, Sparkles, Type, X } from 'lucide-react';
import { useKoji } from '../../context/KojiContext';
import {
  KOJI_ASSET_LIBRARY,
  KOJI_BRAND_PALETTE,
  KOJI_LOGO_MEANINGS,
  OFFICIAL_ASSETS,
  STORE_INFO,
} from '../../data/kojiData';
import { KojiThemeService } from '../../services/kojiThemeService';
import { BrandAssetCategory, BrandAssetItem } from '../../types/koji';
import {
  BotanicalLeavesAccent,
  CoffeeBreakSticker,
  CoffeeBreakWordmark,
  KojiHorizontalWordmark,
  KojiLogoMark,
  KojiMonogramGrid,
  KojiTakeBreakPill,
} from '../shared/KojiBrand';
import { AspectRatioOption, AssetLibrary } from '../shared/AssetLibrary';

const ASSET_CATEGORIES: BrandAssetCategory[] = [
  'Semua',
  'Brand Guidelines',
  'Official Stickers & Cards',
  'Volcanic Rocks',
  'Signature Drinks',
  'Botanical Elements',
  'Coffee Elements',
  'Koji Environment',
];

function normalizeAspect(aspect: string): AspectRatioOption {
  if (
    aspect === '16:9' ||
    aspect === '16:10' ||
    aspect === '4:3' ||
    aspect === '1:1' ||
    aspect === '4:5' ||
    aspect === '9:16'
  ) {
    return aspect;
  }
  return '16:9';
}

export function AssetLibraryView({
  embeddedInBackOffice = false,
}: {
  embeddedInBackOffice?: boolean;
}) {
  const { navigate, showToast, siteConfig, updateSiteConfig } = useKoji();
  const [activeCategory, setActiveCategory] = useState<BrandAssetCategory>('Semua');
  const [previewAsset, setPreviewAsset] = useState<BrandAssetItem | null>(null);
  const [cropperTarget, setCropperTarget] = useState<{
    src: string;
    aspect: AspectRatioOption;
    title: string;
  } | null>(null);
  const [applySlot, setApplySlot] = useState<keyof Omit<typeof siteConfig.photos, 'scrimStrength'>>('heroCombo');

  const filteredAssets =
    activeCategory === 'Semua'
      ? KOJI_ASSET_LIBRARY
      : KOJI_ASSET_LIBRARY.filter((a) => a.category === activeCategory);

  const handleDownloadImage = (asset: BrandAssetItem) => {
    const link = document.createElement('a');
    link.href = asset.src;
    link.download = asset.fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`Mengunduh ${asset.fileName}`);
  };

  const handleDownloadBrandSvg = (type: 'logo' | 'botanical') => {
    const forest = KojiThemeService.getCssVar('--koji-deep-forest');
    const leaf = KojiThemeService.getCssVar('--koji-bottle-green');
    const vermilion = KojiThemeService.getCssVar('--koji-vermilion');

    const svgContent =
      type === 'logo'
        ? `<svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 10H45C47.2 10 49 11.8 49 14V44C49 46.8 46.8 49 44 49C26.5 49 12 34.5 10.2 17C9.9 13.4 10.5 10 12 10Z" fill="${forest}"/><path d="M52.8 44.2C52.2 22.8 66.2 10.2 87.2 10.2C89.2 10.2 90 11 90 13C90 34 77.2 48.2 55.8 47.4C53.8 47.3 52.9 46.2 52.8 44.2Z" fill="${leaf}"/><path d="M10.2 83C12 65.5 26.5 51 44 51C46.8 51 49 53.2 49 56V86C49 88.2 47.2 90 45 90H14C11.4 90 9.9 86.6 10.2 83Z" fill="${forest}"/><rect x="51" y="51" width="39" height="39" rx="7.5" fill="${vermilion}"/></svg>`
        : `<svg viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M145 12C110 22 86 50 82 92C116 86 142 54 145 12Z" fill="${leaf}" fill-opacity="0.2"/><path d="M145 12C125 46 105 72 82 92" stroke="${leaf}" stroke-opacity="0.35" stroke-width="1.5"/><path d="M154 78C124 72 96 86 80 116C110 122 138 108 154 78Z" fill="${leaf}" fill-opacity="0.16"/><path d="M96 6C74 24 66 52 74 82C96 64 104 34 96 6Z" fill="${forest}" fill-opacity="0.12"/></svg>`;

    const blob = new Blob([svgContent], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = type === 'logo' ? 'koji-space-logo-mark.svg' : 'koji-botanical-accent.svg';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`Mengunduh SVG ${type === 'logo' ? 'Logo' : 'Botanical'}`);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 lg:pt-7 pb-24 lg:pb-12 space-y-5 relative overflow-hidden">
      <BotanicalLeavesAccent className="w-40 h-40 absolute -right-8 -top-4 opacity-40 pointer-events-none" />

      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {!embeddedInBackOffice && (
            <button
              type="button"
              onClick={() => navigate('home')}
              className="w-9 h-9 rounded-full bg-koji-card border border-koji-border flex items-center justify-center text-koji-forest"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div>
            <p className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-koji-vermilion">
              {STORE_INFO.creativeCredit} · OFFICIAL BRAND GUIDELINES
            </p>
            <h1 className="font-display font-extrabold text-xl sm:text-3xl text-koji-forest leading-tight">
              Koji Space Brand &amp; Asset Kit
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              setCropperTarget({
                src: siteConfig.photos.heroCombo,
                aspect: '16:9',
                title: 'Studio Crop & Terapkan ke Slot Foto',
              })
            }
            className="px-3.5 py-2 rounded-full bg-koji-cta hover:bg-koji-cta-hover text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
          >
            <Crop className="w-3.5 h-3.5" />
            Studio Crop Foto
          </button>
          <span className="px-3 py-1.5 rounded-full bg-koji-cream text-koji-forest text-[11px] font-bold shrink-0 tabular-nums">
            {KOJI_ASSET_LIBRARY.length} Foto + Vector Kit
          </span>
        </div>
      </div>

      {/* Logo Meaning + Combinations Showcase */}
      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 koji-card p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-sm sm:text-base text-koji-forest">
                Filosofi Logo 4-Kuadran KOJI SPACE
              </h2>
              <p className="text-xs text-koji-ink-strong/65">
                {STORE_INFO.concept} · Take your Pleasure in your Leisure
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="w-10 h-10 rounded-xl bg-koji-forest border border-koji-border flex items-center justify-center p-1.5">
                <KojiLogoMark darkMode darkLogoUrl={OFFICIAL_ASSETS.logoMark} className="w-full h-full" />
              </div>
              <KojiLogoMark variant="tri-color" className="w-10 h-10" />
              <CoffeeBreakSticker className="w-20 h-auto" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {KOJI_LOGO_MEANINGS.map((m) => (
              <div
                key={m.code}
                className="rounded-xl bg-koji-canvas border border-koji-border p-3 space-y-1"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-mono font-bold text-koji-forest">{m.code}</span>
                  <span className="inline-flex items-center gap-1 text-koji-ink-strong/60">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: m.colorHex }}
                    />
                    {m.quadrant}
                  </span>
                </div>
                <p className="text-xs text-koji-ink-strong/75 leading-snug">{m.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Combinations 01 / 02 / 00 & Font Spec */}
        <div className="lg:col-span-5 rounded-[20px] bg-koji-forest text-koji-cream p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-koji-amber font-bold">
                Kombinasi 01 · 02 · 00
              </p>
              <h2 className="font-display font-bold text-sm sm:text-base text-white">
                Monogram, Wordmark &amp; Emblems
              </h2>
            </div>
            <Type className="w-4 h-4 text-koji-amber" />
          </div>

          <div className="grid grid-cols-2 gap-3 items-center">
            <div className="rounded-xl bg-koji-cream p-3 flex items-center justify-between">
              <div>
                <p className="font-mono text-[10px] font-bold text-koji-vermilion">01</p>
                <p className="text-[11px] font-bold text-koji-forest">KO/JI Grid</p>
              </div>
              <KojiMonogramGrid className="w-10 h-10" color="var(--koji-deep-forest)" />
            </div>
            <div className="rounded-xl bg-koji-leaf p-3 space-y-1">
              <p className="font-mono text-[10px] font-bold text-koji-blush">02</p>
              <KojiHorizontalWordmark className="h-5 w-auto" color="var(--koji-oat-cream)" />
            </div>
            <div className="rounded-xl bg-white/10 p-3 flex items-center justify-center">
              <CoffeeBreakWordmark tone="light" className="text-base" />
            </div>
            <div className="rounded-xl bg-white/10 p-2.5 flex items-center justify-center">
              <KojiTakeBreakPill className="scale-90" />
            </div>
          </div>

          <p className="text-[11px] text-koji-cream/75">
            Font Utama: <strong className="text-white">Helvetica Neue</strong> (UI),{' '}
            <strong className="font-serif italic text-koji-amber">
              HV Fitzgerald / Playfair Italic
            </strong>{' '}
            (Editorial), &amp;{' '}
            <strong className="font-condensed tracking-wider text-sm text-koji-blush">
              FT / BEBAS CONDENSED
            </strong>
          </p>
        </div>
      </div>

      {/* Color Palette & Vector SVG Kit Banner */}
      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 koji-card p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-sm sm:text-base text-koji-forest">
                Palet Warna Resmi KOJI SPACE
              </h2>
              <p className="text-xs text-koji-ink-strong/65 mt-0.5">
                Klik swatch mana saja untuk menyalin kode HEX resmi brand.
              </p>
            </div>
            <Layers className="w-5 h-5 text-koji-leaf shrink-0" />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {KOJI_BRAND_PALETTE.map((swatch) => (
              <button
                key={swatch.hex}
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(swatch.hex);
                  showToast(`${swatch.hex} (${swatch.name}) disalin`);
                }}
                className={`rounded-xl p-2.5 text-left border border-koji-border ${swatch.textClass}`}
                style={{ backgroundColor: swatch.hex }}
              >
                <p className="font-mono text-[10px] font-bold">{swatch.hex}</p>
                <p className="text-[10px] font-semibold truncate">{swatch.name}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 rounded-[20px] bg-koji-cream border border-koji-cream-border text-koji-forest p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-koji-vermilion font-bold">
                Vektor Siap Pakai
              </p>
              <h2 className="font-display font-bold text-sm sm:text-base">
                Unduh Logo &amp; Leaf SVG
              </h2>
            </div>
            <Sparkles className="w-4 h-4 text-koji-amber" />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => handleDownloadBrandSvg('logo')}
              className="p-2.5 rounded-xl bg-koji-card hover:bg-koji-forest hover:text-koji-cream border border-koji-cream-border flex items-center justify-between gap-2 text-left transition-colors"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-7 h-7 rounded-lg bg-koji-canvas flex items-center justify-center shrink-0">
                  <KojiLogoMark variant="tri-color" className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-semibold truncate">Logo SVG</span>
              </div>
              <Download className="w-3.5 h-3.5 shrink-0" />
            </button>
            <button
              type="button"
              onClick={() => handleDownloadBrandSvg('botanical')}
              className="p-2.5 rounded-xl bg-koji-card hover:bg-koji-forest hover:text-koji-cream border border-koji-cream-border flex items-center justify-between gap-2 text-left transition-colors"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-7 h-7 rounded-lg bg-koji-sage flex items-center justify-center shrink-0">
                  <BotanicalLeavesAccent className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-semibold truncate">Leaf SVG</span>
              </div>
              <Download className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>
        </div>
      </div>

      {/* Category Pills */}
      <div className="relative z-10 flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {ASSET_CATEGORIES.map((cat) => {
          const active = activeCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-koji-vermilion text-white'
                  : 'bg-koji-card border border-koji-border text-koji-ink-strong/75 hover:text-koji-forest'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* Asset Cards Grid */}
      <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredAssets.map((asset) => (
          <div
            key={asset.id}
            className="bg-koji-card rounded-[20px] border border-koji-border overflow-hidden shadow-xs flex flex-col justify-between"
          >
            <div>
              <div className="relative aspect-[4/3] bg-koji-canvas overflow-hidden group">
                <img
                  src={asset.src}
                  alt={asset.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-koji-forest/85 text-koji-cream text-[10px] font-semibold">
                  {asset.category}
                </span>
                <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-white/90 text-koji-ink-strong text-[10px] font-mono font-bold">
                  {asset.aspect}
                </span>
              </div>
              <div className="p-4 space-y-1">
                <p className="font-mono text-[11px] font-semibold text-koji-amber truncate">
                  {asset.fileName}
                </p>
                <h3 className="font-display font-bold text-sm sm:text-base text-koji-forest">
                  {asset.title}
                </h3>
                <p className="text-[11px] sm:text-xs text-koji-ink-strong/65">{asset.usage}</p>
              </div>
            </div>

            <div className="px-4 pb-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPreviewAsset(asset)}
                className="px-3 py-2 rounded-full bg-koji-canvas border border-koji-border-strong text-koji-forest text-xs font-semibold inline-flex items-center gap-1"
              >
                <Eye className="w-3.5 h-3.5" />
                Preview
              </button>
              <button
                type="button"
                onClick={() =>
                  setCropperTarget({
                    src: asset.src,
                    aspect: normalizeAspect(asset.aspect),
                    title: `Crop ${asset.title}`,
                  })
                }
                className="px-3 py-2 rounded-full bg-koji-sage text-koji-green text-xs font-bold inline-flex items-center gap-1"
              >
                <Crop className="w-3.5 h-3.5" />
                Crop
              </button>
              <button
                type="button"
                onClick={() => handleDownloadImage(asset)}
                className="flex-1 py-2 px-3 rounded-full bg-koji-forest hover:bg-koji-vermilion text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Unduh
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Preview Modal */}
      {previewAsset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-koji-forest/65 backdrop-blur-xs"
            onClick={() => setPreviewAsset(null)}
          />
          <div className="relative z-10 w-full max-w-2xl glassmorphism bg-koji-card/95 rounded-3xl overflow-hidden shadow-2xl">
            <div className="relative max-h-[65vh] bg-koji-canvas overflow-hidden flex items-center justify-center">
              <img
                src={previewAsset.src}
                alt={previewAsset.title}
                referrerPolicy="no-referrer"
                className="w-full h-full max-h-[65vh] object-contain"
              />
              <button
                type="button"
                onClick={() => setPreviewAsset(null)}
                className="absolute top-3.5 right-3.5 w-9 h-9 rounded-full bg-white text-koji-ink-strong flex items-center justify-center shadow-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="font-mono text-xs font-bold text-koji-amber">
                  {previewAsset.fileName}
                </p>
                <h3 className="font-display font-bold text-base text-koji-forest">
                  {previewAsset.title}
                </h3>
                <p className="text-xs text-koji-ink-strong/65">{previewAsset.usage}</p>
              </div>
              <button
                type="button"
                onClick={() => handleDownloadImage(previewAsset)}
                className="px-5 py-2.5 rounded-full bg-koji-vermilion text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0"
              >
                <Download className="w-4 h-4" />
                Unduh File
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Cropper Modal */}
      {cropperTarget && (
        <div className="relative">
          <AssetLibrary
            open={Boolean(cropperTarget)}
            title={cropperTarget.title}
            subtitle={`Target slot cepat: ${applySlot} · Crop dengan rasio presisi & layer hitam scrim.`}
            initialImageUrl={cropperTarget.src}
            recommendedAspect={cropperTarget.aspect}
            theme={siteConfig.theme}
            onClose={() => setCropperTarget(null)}
            onApply={async (result) => {
              const nextConfig = {
                ...siteConfig,
                photos: {
                  ...siteConfig.photos,
                  [applySlot]: result.dataUrl,
                },
              };
              await updateSiteConfig(nextConfig);
              setCropperTarget(null);
            }}
          />
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[60] bg-koji-card border border-koji-border rounded-full px-3.5 py-1.5 shadow-xl flex items-center gap-2">
            <span className="text-[11px] font-bold text-koji-forest">Terapkan ke slot:</span>
            <select
              value={applySlot}
              onChange={(e) =>
                setApplySlot(e.target.value as keyof Omit<typeof siteConfig.photos, 'scrimStrength'>)
              }
              className="text-xs font-semibold bg-koji-canvas border border-koji-border rounded-full px-2.5 py-1 text-koji-forest"
            >
              <option value="heroCombo">Hero Utama</option>
              <option value="authBackground">Latar Login</option>
              <option value="spaceInterior">Ruang Indoor</option>
              <option value="gardenOutdoor">Outdoor Garden</option>
              <option value="catalogBanner">Banner Katalog</option>
              <option value="bundleBanner">Banner Bundle</option>
              <option value="memberBanner">Banner Member</option>
              <option value="coffeeBeans">Biji Kopi Single Origin</option>
              <option value="botanicalLeaves">Daun Tropis</option>
            </select>
          </div>
        </div>
      )}
    </div>
  );
}
