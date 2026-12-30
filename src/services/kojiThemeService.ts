import type { CSSProperties } from 'react';
import type { SiteConfig } from '../types/koji';
import { GOOGLE_FONT_OPTIONS } from '../data/kojiData';

function normalizeHex(hex: string, fallback: string): string {
  const clean = (hex || '').trim().replace(/^#/, '');
  if (/^[0-9A-Fa-f]{6}$/.test(clean)) return `#${clean.toUpperCase()}`;
  if (/^[0-9A-Fa-f]{3}$/.test(clean)) {
    return `#${clean
      .split('')
      .map((c) => c + c)
      .join('')
      .toUpperCase()}`;
  }
  return fallback;
}

function hexToRgb(hex: string, fallback: [number, number, number]): [number, number, number] {
  const norm = normalizeHex(hex, '');
  if (!norm) return fallback;
  const num = parseInt(norm.slice(1), 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

/** Mix hexA and hexB where weightA is proportion of hexA (0..1) */
export function mixHex(hexA: string, hexB: string, weightA: number): string {
  const [r1, g1, b1] = hexToRgb(hexA, [19, 34, 23]);
  const [r2, g2, b2] = hexToRgb(hexB, [255, 255, 255]);
  const w = Math.max(0, Math.min(1, weightA));
  return rgbToHex(r1 * w + r2 * (1 - w), g1 * w + g2 * (1 - w), b1 * w + b2 * (1 - w));
}

export function darkenHex(hex: string, amount: number): string {
  return mixHex('#000000', hex, amount);
}

export function lightenHex(hex: string, amount: number): string {
  return mixHex('#FFFFFF', hex, amount);
}

function getFontCssStack(family: string, fallback: string): string {
  const found = GOOGLE_FONT_OPTIONS.find((f) => f.family === family);
  return found ? found.cssStack : fallback;
}

export const DEFAULT_KOJI_ROOT_VARS = {
  '--koji-primary': '#132217',
  '--koji-accent': '#E8751A',
  '--koji-deep-forest': '#132217',
  '--koji-forest-deep': '#0B281D',
  '--koji-green': '#153B2C',
  '--koji-bottle-green': '#1C4B2C',
  '--koji-obsidian': '#060907',
  '--koji-dark-surface': '#0B0F0D',
  '--koji-black-tile': '#0B0C0B',
  '--koji-amber': '#E8751A',
  '--koji-amber-soft': '#F5D388',
  '--koji-gold': '#F59E0B',
  '--koji-cta': '#F15A0A',
  '--koji-cta-hover': '#D94D05',
  '--koji-cta-deep': '#9E3702',
  '--koji-vermilion': '#DC2610',
  '--koji-warm-white': '#FAF9F5',
  '--koji-oat-cream': '#F3ECDC',
  '--koji-cream-border': '#E5DEC8',
  '--koji-tan': '#D5B895',
  '--koji-card-bg': '#FFFFFF',
  '--koji-text': '#20231F',
  '--koji-text-strong': '#141514',
  '--koji-border': '#ECEAE2',
  '--koji-border-strong': '#E5E3DC',
  '--koji-border-muted': '#D6D3C9',
  '--koji-border-subtle': '#EAE8E1',
  '--koji-surface-warm': '#F3F2ED',
  '--koji-surface-muted': '#F1F2EF',
  '--koji-sage': '#E8EEE6',
  '--koji-sage-border': '#DCE4D8',
  '--koji-sage-light': '#F6F9F4',
  '--koji-blush': '#F3C5BA',
  '--koji-success': '#2E9D57',
  '--koji-success-soft': '#A7F3D0',
} as const;

export const KojiThemeService = {
  computeCssVariables(config: SiteConfig): Record<string, string> {
    const { theme, typography, branding } = config;
    const isDefaultSig =
      theme.presetId === 'koji-signature' &&
      normalizeHex(theme.primaryDarkHex, '') === '#132217' &&
      normalizeHex(theme.botanicalGreenHex, '') === '#1C4B2C' &&
      normalizeHex(theme.orangeCtaHex, '') === '#F15A0A' &&
      normalizeHex(theme.warmBgHex, '') === '#FAF9F5';

    const primaryDark = normalizeHex(theme.primaryDarkHex, DEFAULT_KOJI_ROOT_VARS['--koji-deep-forest']);
    const bottleGreen = normalizeHex(theme.botanicalGreenHex, DEFAULT_KOJI_ROOT_VARS['--koji-bottle-green']);
    const amber = normalizeHex(theme.amberAccentHex, DEFAULT_KOJI_ROOT_VARS['--koji-amber']);
    const cta = normalizeHex(theme.orangeCtaHex, DEFAULT_KOJI_ROOT_VARS['--koji-cta']);
    const warmBg = normalizeHex(theme.warmBgHex, DEFAULT_KOJI_ROOT_VARS['--koji-warm-white']);
    const oatCream = normalizeHex(theme.oatCreamHex, DEFAULT_KOJI_ROOT_VARS['--koji-oat-cream']);
    const cardSurface = normalizeHex(theme.cardSurfaceHex, DEFAULT_KOJI_ROOT_VARS['--koji-card-bg']);
    const textPrimary = normalizeHex(theme.textPrimaryHex, DEFAULT_KOJI_ROOT_VARS['--koji-text']);

    const cardRadius =
      theme.borderRadiusScale === 'sharp'
        ? '10px'
        : theme.borderRadiusScale === 'pill'
        ? '28px'
        : '20px';

    return {
      '--koji-primary': primaryDark,
      '--koji-accent': amber,
      '--koji-deep-forest': primaryDark,
      '--koji-forest-deep': isDefaultSig ? '#0B281D' : darkenHex(primaryDark, 0.28),
      '--koji-green': isDefaultSig ? '#153B2C' : mixHex(bottleGreen, primaryDark, 0.72),
      '--koji-bottle-green': bottleGreen,
      '--koji-obsidian': isDefaultSig ? '#060907' : darkenHex(primaryDark, 0.58),
      '--koji-dark-surface': isDefaultSig ? '#0B0F0D' : darkenHex(primaryDark, 0.42),
      '--koji-black-tile': isDefaultSig ? '#0B0C0B' : darkenHex(primaryDark, 0.46),
      '--koji-amber': amber,
      '--koji-amber-soft': isDefaultSig ? '#F5D388' : lightenHex(amber, 0.48),
      '--koji-gold': '#F59E0B',
      '--koji-cta': cta,
      '--koji-cta-hover': isDefaultSig ? '#D94D05' : darkenHex(cta, 0.12),
      '--koji-cta-deep': isDefaultSig ? '#9E3702' : darkenHex(cta, 0.35),
      '--koji-vermilion': isDefaultSig ? '#DC2610' : darkenHex(cta, 0.16),
      '--koji-warm-white': warmBg,
      '--koji-oat-cream': oatCream,
      '--koji-cream-border': isDefaultSig ? '#E5DEC8' : mixHex(oatCream, primaryDark, 0.9),
      '--koji-tan': isDefaultSig ? '#D5B895' : mixHex(oatCream, amber, 0.65),
      '--koji-card-bg': cardSurface,
      '--koji-text': textPrimary,
      '--koji-text-strong': isDefaultSig ? '#141514' : darkenHex(textPrimary, 0.25),
      '--koji-border': isDefaultSig ? '#ECEAE2' : mixHex(warmBg, textPrimary, 0.92),
      '--koji-border-strong': isDefaultSig ? '#E5E3DC' : mixHex(warmBg, textPrimary, 0.88),
      '--koji-border-muted': isDefaultSig ? '#D6D3C9' : mixHex(warmBg, textPrimary, 0.81),
      '--koji-border-subtle': isDefaultSig ? '#EAE8E1' : mixHex(warmBg, textPrimary, 0.91),
      '--koji-surface-warm': isDefaultSig ? '#F3F2ED' : mixHex(warmBg, oatCream, 0.6),
      '--koji-surface-muted': isDefaultSig ? '#F1F2EF' : mixHex(warmBg, textPrimary, 0.95),
      '--koji-sage': isDefaultSig ? '#E8EEE6' : mixHex(warmBg, bottleGreen, 0.9),
      '--koji-sage-border': isDefaultSig ? '#DCE4D8' : mixHex(warmBg, bottleGreen, 0.84),
      '--koji-sage-light': isDefaultSig ? '#F6F9F4' : mixHex(warmBg, bottleGreen, 0.96),
      '--koji-blush': isDefaultSig ? '#F3C5BA' : mixHex(oatCream, cta, 0.72),
      '--koji-success': '#2E9D57',
      '--koji-success-soft': '#A7F3D0',
      '--koji-pill-top': normalizeHex(branding.pillTopBgHex, primaryDark),
      '--koji-pill-bottom': normalizeHex(branding.pillBottomBgHex, amber),
      '--koji-radius-card': cardRadius,
      '--koji-font-scale': String(typography.baseFontScale || 1),
      '--koji-hero-scale': String(typography.heroTitleScale || 1),
      '--koji-heading-weight': typography.headingWeight || '700',
      '--koji-glass-blur': `${theme.glassBlurPx ?? 16}px`,
      '--koji-scrim-opacity': String(theme.scrimOpacity ?? 0.72),
      '--koji-font-display': getFontCssStack(
        typography.displayFont,
        '"Plus Jakarta Sans", system-ui, sans-serif'
      ),
      '--koji-font-sans': getFontCssStack(
        typography.bodyFont,
        '"DM Sans", system-ui, sans-serif'
      ),
      '--koji-font-serif': getFontCssStack(
        typography.serifFont,
        '"Playfair Display", Georgia, serif'
      ),
      '--koji-font-condensed': getFontCssStack(
        typography.condensedFont,
        '"Bebas Neue", Impact, sans-serif'
      ),
    };
  },

  applyTheme(config: SiteConfig): void {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const vars = KojiThemeService.computeCssVariables(config);
    for (const [token, value] of Object.entries(vars)) {
      root.style.setProperty(token, value);
    }

    const { typography, theme, branding, storeInfo } = config;
    const selectedFamilies = [
      typography.displayFont,
      typography.bodyFont,
      typography.serifFont,
      typography.condensedFont,
    ];
    const queries = Array.from(
      new Set(
        selectedFamilies
          .map((fam) => GOOGLE_FONT_OPTIONS.find((opt) => opt.family === fam)?.googleQuery)
          .filter((q): q is string => Boolean(q))
      )
    );
    if (queries.length > 0) {
      const href = `https://fonts.googleapis.com/css2?${queries
        .map((q) => `family=${q}`)
        .join('&')}&display=swap`;
      let link = document.getElementById('koji-dynamic-fonts') as HTMLLinkElement | null;
      if (!link) {
        link = document.createElement('link');
        link.id = 'koji-dynamic-fonts';
        link.rel = 'stylesheet';
        document.head.appendChild(link);
      }
      if (link.href !== href) {
        link.href = href;
      }
    }

    const isPlatformHost =
      typeof window !== 'undefined' &&
      window.location.hostname.toLowerCase() === 'usekoji.rawdigital.tech';
    document.title =
      isPlatformHost && storeInfo.name === 'KOJI SPACE'
        ? 'KOJI — F&B & Hospitality Operating System | RAW DIGITAL TECH'
        : `${storeInfo.name} — ${storeInfo.tagline}`;
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', theme.primaryDarkHex);
    }
    const appleTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    if (appleTitle) {
      appleTitle.setAttribute('content', branding.memberAppName || storeInfo.name);
    }
    const favicon = document.querySelector('link[rel="icon"]') as HTMLLinkElement | null;
    if (favicon) {
      favicon.href = branding.faviconUrl?.trim() ? branding.faviconUrl.trim() : '/icon.svg';
    }
  },

  getCssVar(token: keyof typeof DEFAULT_KOJI_ROOT_VARS): string {
    if (typeof document !== 'undefined') {
      const val = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
      if (val) return val;
    }
    return DEFAULT_KOJI_ROOT_VARS[token];
  },

  buildScrimStyle(theme: SiteConfig['theme']): CSSProperties {
    const op = Math.min(0.95, Math.max(0.35, theme.scrimOpacity));
    const mid = Number(Math.max(0.45, op * 0.78).toFixed(2));
    const edge = Number(Math.max(0.24, op * 0.42).toFixed(2));
    if (theme.scrimDirection === 'bottom') {
      return {
        background: `linear-gradient(to top, rgba(6,10,8,${op}) 0%, rgba(6,10,8,${mid}) 54%, rgba(6,10,8,${edge}) 100%)`,
      };
    }
    if (theme.scrimDirection === 'radial') {
      return {
        background: `radial-gradient(circle at 28% 45%, rgba(6,10,8,${op}) 0%, rgba(6,10,8,${mid}) 58%, rgba(6,10,8,${edge}) 100%)`,
      };
    }
    return {
      background: `linear-gradient(to right, rgba(6,10,8,${op}) 0%, rgba(6,10,8,${mid}) 52%, rgba(6,10,8,${edge}) 100%)`,
    };
  },
};
