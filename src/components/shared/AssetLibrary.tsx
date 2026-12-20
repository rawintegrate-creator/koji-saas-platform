import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Crop,
  Download,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Layers,
  Lock,
  Move,
  RotateCcw,
  Unlock,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import { KOJI_ASSET_LIBRARY } from '../../data/kojiData';
import { KojiThemeService } from '../../services/kojiThemeService';
import { BrandAssetCategory, SiteConfig } from '../../types/koji';

export type AspectRatioOption = '16:9' | '16:10' | '4:3' | '1:1' | '4:5' | '9:16' | 'free';

export interface AssetCropResult {
  dataUrl: string;
  aspectRatio: AspectRatioOption;
  width: number;
  height: number;
  withScrimPreview: boolean;
}

export const ASPECT_RATIO_PRESETS: {
  id: AspectRatioOption;
  label: string;
  ratio: number | null;
}[] = [
  { id: '16:9', label: '16:9 Hero', ratio: 16 / 9 },
  { id: '16:10', label: '16:10 Card', ratio: 16 / 10 },
  { id: '4:3', label: '4:3 Space', ratio: 4 / 3 },
  { id: '1:1', label: '1:1 Square', ratio: 1 },
  { id: '4:5', label: '4:5 Portrait', ratio: 4 / 5 },
  { id: '9:16', label: '9:16 Story', ratio: 9 / 16 },
  { id: 'free', label: 'Asli', ratio: null },
];

const QUICK_CATEGORIES: BrandAssetCategory[] = [
  'Semua',
  'Koji Environment',
  'Signature Drinks',
  'Coffee Elements',
  'Botanical Elements',
  'Official Stickers & Cards',
  'Brand Guidelines',
];

function getNumericAspect(
  aspect: AspectRatioOption,
  naturalWidth: number,
  naturalHeight: number
): number {
  const preset = ASPECT_RATIO_PRESETS.find((p) => p.id === aspect);
  if (preset && preset.ratio) return preset.ratio;
  if (naturalWidth > 0 && naturalHeight > 0) return naturalWidth / naturalHeight;
  return 16 / 9;
}

interface AssetLibraryProps {
  open?: boolean;
  mode?: 'modal' | 'embedded';
  title?: string;
  subtitle?: string;
  initialImageUrl?: string;
  recommendedAspect?: AspectRatioOption;
  lockAspect?: boolean;
  showScrimPreviewDefault?: boolean;
  maxOutputDimension?: number;
  theme?: SiteConfig['theme'];
  onClose?: () => void;
  onApply?: (result: AssetCropResult) => void;
}

export function AssetLibrary({
  open = true,
  mode = 'modal',
  title = 'Asset Library & Image Cropper',
  subtitle = 'Pilih atau unggah foto, atur rasio aspek & titik fokus, lalu pratinjau layer scrim hitam agar bebas terpotong.',
  initialImageUrl = KOJI_ASSET_LIBRARY[0]?.src || '',
  recommendedAspect = '16:9',
  lockAspect = false,
  showScrimPreviewDefault = true,
  maxOutputDimension = 1440,
  theme,
  onClose,
  onApply,
}: AssetLibraryProps) {
  const [sourceUrl, setSourceUrl] = useState(initialImageUrl);
  const [urlInput, setUrlInput] = useState(initialImageUrl);
  const [aspect, setAspect] = useState<AspectRatioOption>(recommendedAspect);
  const [aspectLocked, setAspectLocked] = useState(lockAspect);
  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(0); // normalized -1..1
  const [panY, setPanY] = useState(0); // normalized -1..1
  const [scrimPreview, setScrimPreview] = useState(showScrimPreviewDefault);
  const [preserveTransparency, setPreserveTransparency] = useState(false);
  const [activeCategory, setActiveCategory] = useState<BrandAssetCategory>('Semua');
  const [naturalSize, setNaturalSize] = useState({ width: 1600, height: 900 });
  const [exporting, setExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragStateRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  }>({ dragging: false, startX: 0, startY: 0, origPanX: 0, origPanY: 0 });

  useEffect(() => {
    if (!open) return;
    setSourceUrl(initialImageUrl);
    setUrlInput(initialImageUrl);
    setAspect(recommendedAspect);
    setAspectLocked(lockAspect);
    setScrimPreview(showScrimPreviewDefault);
    setZoom(1);
    setPanX(0);
    setPanY(0);
    setErrorMsg(null);
  }, [open, initialImageUrl, recommendedAspect, lockAspect, showScrimPreviewDefault]);

  const effectiveAspect = useMemo(
    () => getNumericAspect(aspect, naturalSize.width, naturalSize.height),
    [aspect, naturalSize.width, naturalSize.height]
  );

  const scrimStyle = useMemo(() => {
    if (theme) return KojiThemeService.buildScrimStyle(theme);
    return {
      background:
        'linear-gradient(to right, rgba(6,10,8,0.74) 0%, rgba(6,10,8,0.56) 52%, rgba(6,10,8,0.32) 100%)',
    };
  }, [theme]);

  const filteredPresets = useMemo(
    () =>
      activeCategory === 'Semua'
        ? KOJI_ASSET_LIBRARY
        : KOJI_ASSET_LIBRARY.filter((a) => a.category === activeCategory),
    [activeCategory]
  );

  // Compute rendered cover dimensions relative to stage (normalized to stage box 1 x 1/effectiveAspect)
  const getCropMetrics = useCallback(() => {
    const natW = Math.max(1, naturalSize.width);
    const natH = Math.max(1, naturalSize.height);
    const natRatio = natW / natH;
    const targetRatio = Math.max(0.25, effectiveAspect);

    // Base fraction of source image visible at zoom=1 for exact cover fill
    let baseCropW = natW;
    let baseCropH = natH;
    if (natRatio > targetRatio) {
      // Source wider than target: height matches full source, width cropped
      baseCropW = natH * targetRatio;
    } else {
      // Source taller than target: width matches full source, height cropped
      baseCropH = natW / targetRatio;
    }

    const cropW = Math.min(natW, baseCropW / zoom);
    const cropH = Math.min(natH, baseCropH / zoom);

    const maxOffsetX = Math.max(0, (natW - cropW) / 2);
    const maxOffsetY = Math.max(0, (natH - cropH) / 2);

    // panX = 1 shifts viewport left or image right -> panX > 0 drags image right, meaning source sx moves left (-)
    const sx = Math.max(0, Math.min(natW - cropW, (natW - cropW) / 2 - panX * maxOffsetX));
    const sy = Math.max(0, Math.min(natH - cropH, (natH - cropH) / 2 - panY * maxOffsetY));

    return { sx, sy, cropW, cropH, natRatio, targetRatio };
  }, [naturalSize, effectiveAspect, zoom, panX, panY]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    const hasAlphaType =
      file.type === 'image/png' || file.type === 'image/webp' || file.type === 'image/svg+xml';
    setPreserveTransparency(hasAlphaType);
    const reader = new FileReader();
    reader.onerror = () => setErrorMsg('Gagal membaca file gambar.');
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setSourceUrl(dataUrl);
      setUrlInput(dataUrl);
      setZoom(1);
      setPanX(0);
      setPanY(0);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      origPanX: panX,
      origPanY: panY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.dragging || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dx = ((e.clientX - dragStateRef.current.startX) / rect.width) * 2.2;
    const dy = ((e.clientY - dragStateRef.current.startY) / rect.height) * 2.2;

    setPanX(Math.max(-1, Math.min(1, dragStateRef.current.origPanX + dx)));
    setPanY(Math.max(-1, Math.min(1, dragStateRef.current.origPanY + dy)));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current.dragging) {
      dragStateRef.current.dragging = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if already released
      }
    }
  };

  const renderCroppedDataUrl = async (): Promise<AssetCropResult> => {
    const imgEl = imgRef.current;
    if (!imgEl || !sourceUrl) {
      throw new Error('Gambar belum dimuat.');
    }

    const loadBitmap = () =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const loader = new Image();
        loader.crossOrigin = 'anonymous';
        loader.onload = () => resolve(loader);
        loader.onerror = () => reject(new Error('Sumber gambar menolak akses crop lintas domain.'));
        loader.src = sourceUrl;
      });

    const imageObj = sourceUrl.startsWith('data:') || sourceUrl.startsWith('/') ? imgEl : await loadBitmap();
    const { sx, sy, cropW, cropH, targetRatio } = getCropMetrics();

    const maxDim = Math.max(320, maxOutputDimension);
    const outW =
      targetRatio >= 1 ? maxDim : Math.max(1, Math.round(maxDim * targetRatio));
    const outH =
      targetRatio >= 1 ? Math.max(1, Math.round(maxDim / targetRatio)) : maxDim;

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas tidak tersedia di browser ini.');
    }

    if (!preserveTransparency) {
      ctx.fillStyle = KojiThemeService.getCssVar('--koji-obsidian');
      ctx.fillRect(0, 0, outW, outH);
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(imageObj, sx, sy, cropW, cropH, 0, 0, outW, outH);

    const mime = preserveTransparency ? 'image/webp' : 'image/jpeg';
    const dataUrl = canvas.toDataURL(mime, 0.88);
    return {
      dataUrl,
      aspectRatio: aspect,
      width: outW,
      height: outH,
      withScrimPreview: scrimPreview,
    };
  };

  const handleConfirmApply = async () => {
    if (!sourceUrl) return;
    // Fast-path if untouched relative/preset asset with original framing & aspect matches nicely, or always export crisp crop when modified
    const isModified = zoom !== 1 || panX !== 0 || panY !== 0 || aspect !== 'free';
    setExporting(true);
    setErrorMsg(null);
    try {
      if (!isModified && sourceUrl.startsWith('/')) {
        onApply?.({
          dataUrl: sourceUrl,
          aspectRatio: aspect,
          width: naturalSize.width,
          height: naturalSize.height,
          withScrimPreview: scrimPreview,
        });
        return;
      }
      const cropped = await renderCroppedDataUrl();
      onApply?.(cropped);
    } catch {
      // Fallback: if external CORS blocks pixel export, still return validated URL
      onApply?.({
        dataUrl: sourceUrl,
        aspectRatio: aspect,
        width: naturalSize.width,
        height: naturalSize.height,
        withScrimPreview: scrimPreview,
      });
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadCropped = async () => {
    setExporting(true);
    setErrorMsg(null);
    try {
      const result = await renderCroppedDataUrl();
      const link = document.createElement('a');
      link.href = result.dataUrl;
      link.download = `koji-cropped-${aspect.replace(':', 'x')}.webp`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengunduh hasil crop');
    } finally {
      setExporting(false);
    }
  };

  if (mode === 'modal' && !open) return null;

  // Compute CSS preview positioning inside the stage box so the live preview matches canvas output pixel-for-pixel
  const { natRatio, targetRatio } = getCropMetrics();
  const coverScaleWidthPct = natRatio > targetRatio ? (natRatio / targetRatio) * 100 : 100;
  const coverScaleHeightPct = natRatio > targetRatio ? 100 : (targetRatio / natRatio) * 100;
  const imgDisplayW = coverScaleWidthPct * zoom;
  const imgDisplayH = coverScaleHeightPct * zoom;
  const maxTranslateX = Math.max(0, (imgDisplayW - 100) / 2);
  const maxTranslateY = Math.max(0, (imgDisplayH - 100) / 2);
  const offsetLeftPct = 50 - imgDisplayW / 2 + panX * maxTranslateX;
  const offsetTopPct = 50 - imgDisplayH / 2 + panY * maxTranslateY;

  const studioBody = (
    <div className="glassmorphism bg-koji-card/95 rounded-[24px] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
      {/* Studio Header */}
      <div className="px-4 sm:px-6 py-4 bg-koji-forest text-koji-cream flex items-start justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-koji-amber/20 text-koji-amber text-[10px] font-bold uppercase tracking-wider">
              <Crop className="w-3 h-3" />
              Asset Library & Cropper
            </span>
            {aspectLocked && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 text-koji-cream text-[10px] font-semibold">
                <Lock className="w-2.5 h-2.5" />
                {aspect} Locked
              </span>
            )}
          </div>
          <h2 className="font-display font-bold text-base sm:text-lg text-white mt-1 truncate">
            {title}
          </h2>
          <p className="text-[11px] sm:text-xs text-koji-cream/75 line-clamp-1">{subtitle}</p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Asset Library"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Main Content */}
      <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Interactive Crop Stage + Controls */}
        <div className="lg:col-span-7 space-y-3.5">
          <div className="rounded-2xl bg-koji-obsidian p-3 sm:p-4 flex flex-col items-center justify-center relative overflow-hidden">
            {/* Aspect-Ratio Locked Stage Frame */}
            <div
              ref={stageRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{
                aspectRatio: String(effectiveAspect),
              }}
              className="relative w-full max-h-[42vh] bg-koji-dark-surface rounded-xl overflow-hidden cursor-grab active:cursor-grabbing select-none touch-none border border-white/15 shadow-inner mx-auto"
            >
              {sourceUrl ? (
                <img
                  ref={imgRef}
                  src={sourceUrl}
                  alt="Crop Preview"
                  referrerPolicy="no-referrer"
                  draggable={false}
                  onLoad={(e) => {
                    const target = e.currentTarget;
                    if (target.naturalWidth && target.naturalHeight) {
                      setNaturalSize({ width: target.naturalWidth, height: target.naturalHeight });
                    }
                  }}
                  style={{
                    width: `${imgDisplayW}%`,
                    height: `${imgDisplayH}%`,
                    left: `${offsetLeftPct}%`,
                    top: `${offsetTopPct}%`,
                  }}
                  className="absolute max-w-none max-h-none pointer-events-none select-none object-cover"
                />
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-koji-cream/60 text-xs gap-2">
                  <ImageIcon className="w-7 h-7" />
                  <span>Pilih foto atau unggah file</span>
                </div>
              )}

              {/* Live Black Scrim Layer Preview */}
              {scrimPreview && (
                <div
                  className="absolute inset-0 pointer-events-none transition-opacity"
                  style={scrimStyle}
                />
              )}

              {/* Rule-of-thirds crop grid */}
              <div className="absolute inset-0 pointer-events-none grid grid-cols-3 grid-rows-3">
                {Array.from({ length: 9 }).map((_, idx) => (
                  <div key={idx} className="border border-white/10" />
                ))}
              </div>

              {/* Framing Hint */}
              <div className="absolute top-2.5 left-2.5 pointer-events-none inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-koji-obsidian/75 text-white text-[10px] font-semibold border border-white/15">
                <Move className="w-3 h-3 text-koji-amber" />
                Geser posisi foto
              </div>

              {scrimPreview && (
                <div className="absolute bottom-3 left-3.5 right-3.5 pointer-events-none text-white">
                  <p className="text-[9px] font-bold uppercase tracking-widest text-koji-amber">
                    PRATINJAU OVERLAY HITAM
                  </p>
                  <p className="font-display font-bold text-xs sm:text-sm leading-tight">
                    Kontras teks terjaga bersih tanpa garis potong
                  </p>
                </div>
              )}
            </div>
          </div>

          {errorMsg && (
            <p className="text-xs font-semibold text-koji-vermilion bg-koji-vermilion/10 px-3 py-2 rounded-xl">
              {errorMsg}
            </p>
          )}

          {/* Aspect Ratio Bar + Zoom Slider */}
          <div className="p-3.5 rounded-2xl bg-koji-canvas border border-koji-border space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-koji-forest">
                <Layers className="w-3.5 h-3.5 text-koji-amber" />
                Rasio Aspek Crop
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAspectLocked((v) => !v)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 border transition-colors ${
                    aspectLocked
                      ? 'bg-koji-forest text-koji-cream border-koji-forest'
                      : 'bg-koji-card text-koji-ink/75 border-koji-border-strong'
                  }`}
                >
                  {aspectLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                  {aspectLocked ? 'Terkunci' : 'Bebas Ubah'}
                </button>
                <button
                  type="button"
                  onClick={() => setScrimPreview((v) => !v)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 border transition-colors ${
                    scrimPreview
                      ? 'bg-koji-obsidian text-white border-koji-obsidian'
                      : 'bg-koji-card text-koji-ink/75 border-koji-border-strong'
                  }`}
                >
                  {scrimPreview ? <Eye className="w-3 h-3 text-koji-amber" /> : <EyeOff className="w-3 h-3" />}
                  Scrim Hitam
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {ASPECT_RATIO_PRESETS.map((preset) => {
                const active = aspect === preset.id;
                const disabled = aspectLocked && !active;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      setAspect(preset.id);
                      setPanX(0);
                      setPanY(0);
                    }}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${
                      active
                        ? 'bg-koji-cta text-white'
                        : disabled
                        ? 'bg-koji-muted text-koji-ink/35 cursor-not-allowed'
                        : 'bg-koji-card border border-koji-border-strong text-koji-ink/80 hover:border-koji-forest/40'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center pt-1">
              <div className="sm:col-span-9 flex items-center gap-2.5">
                <ZoomIn className="w-4 h-4 text-koji-forest shrink-0" />
                <span className="text-[11px] font-semibold text-koji-ink/75 shrink-0">Zoom</span>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="flex-1 accent-koji-forest"
                />
                <span className="font-mono text-[11px] font-bold text-koji-amber w-10 text-right tabular-nums">
                  {zoom.toFixed(2)}x
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setPanX(0);
                  setPanY(0);
                }}
                className="sm:col-span-3 px-3 py-1.5 rounded-full bg-koji-card border border-koji-border-strong text-[11px] font-semibold text-koji-forest inline-flex items-center justify-center gap-1 hover:border-koji-forest/40"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            </div>
          </div>
        </div>

        {/* Right: Upload + URL + Koji Preset Asset Picker */}
        <div className="lg:col-span-5 space-y-3.5">
          {/* Upload & URL Card */}
          <div className="p-3.5 rounded-2xl bg-koji-canvas border border-koji-border space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-koji-forest">Sumber Gambar</span>
              <label className="px-3.5 py-1.5 rounded-full bg-koji-forest hover:bg-koji-leaf text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors">
                <Upload className="w-3.5 h-3.5" />
                Upload File
                <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
              </label>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="Atau tempel URL gambar..."
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-koji-card border border-koji-border-strong text-xs text-koji-ink"
              />
              <button
                type="button"
                onClick={() => {
                  if (!urlInput.trim()) return;
                  setSourceUrl(urlInput.trim());
                  setZoom(1);
                  setPanX(0);
                  setPanY(0);
                  setErrorMsg(null);
                }}
                className="px-3 py-2 rounded-xl bg-koji-sage text-koji-green text-xs font-bold shrink-0"
              >
                Muat
              </button>
            </div>
          </div>

          {/* Preset Gallery Picker */}
          <div className="p-3.5 rounded-2xl bg-koji-canvas border border-koji-border space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-koji-forest">Pilih dari Aset Koji</span>
              <span className="text-[10px] font-mono text-koji-ink/60 tabular-nums">
                {filteredPresets.length} aset
              </span>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {QUICK_CATEGORIES.map((cat) => {
                const active = activeCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-koji-forest text-koji-cream'
                        : 'bg-koji-card border border-koji-border text-koji-ink/70'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-2 max-h-52 overflow-y-auto pr-0.5">
              {filteredPresets.map((item) => {
                const selected = sourceUrl === item.src;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSourceUrl(item.src);
                      setUrlInput(item.src);
                      setPreserveTransparency(item.src.endsWith('.png'));
                      setZoom(1);
                      setPanX(0);
                      setPanY(0);
                      setErrorMsg(null);
                    }}
                    className={`group relative rounded-xl overflow-hidden border text-left transition-all ${
                      selected
                        ? 'border-koji-cta ring-2 ring-koji-cta'
                        : 'border-koji-border hover:border-koji-forest/40'
                    }`}
                  >
                    <div className="aspect-[4/3] bg-koji-obsidian overflow-hidden">
                      <img
                        src={item.src}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    </div>
                    <p className="px-1.5 py-1 text-[9px] font-semibold text-koji-forest truncate bg-koji-card">
                      {item.title}
                    </p>
                    {selected && (
                      <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-koji-cta text-white flex items-center justify-center shadow">
                        <Check className="w-2.5 h-2.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleDownloadCropped}
              disabled={exporting || !sourceUrl}
              className="px-4 py-2.5 rounded-full bg-koji-card border border-koji-border-strong text-koji-forest text-xs font-bold inline-flex items-center gap-1.5 hover:border-koji-forest/40 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh Crop
            </button>
            {onApply && (
              <button
                type="button"
                onClick={handleConfirmApply}
                disabled={exporting || !sourceUrl}
                className="flex-1 px-5 py-2.5 rounded-full bg-koji-cta hover:bg-koji-cta-hover text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-md shadow-koji-cta/25 disabled:opacity-50 transition-colors"
              >
                <Check className="w-4 h-4" />
                {exporting ? 'Memproses Crop...' : 'Terapkan Foto'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  if (mode === 'embedded') {
    return studioBody;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4">
      <div
        className="fixed inset-0 bg-koji-obsidian/75 backdrop-blur-xs"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-5xl">{studioBody}</div>
    </div>
  );
}
