import type { SiteConfig } from '../types/koji';
import { GOOGLE_FONT_OPTIONS } from '../data/kojiData';
import { DEFAULT_KOJI_ROOT_VARS, KojiThemeService, darkenHex, lightenHex, mixHex } from './kojiThemeService';

export interface RealTimeThemePatch {
  primaryHex?: string;
  accentHex?: string;
  ctaHex?: string;
  displayFont?: string;
  bodyFont?: string;
  serifFont?: string;
  condensedFont?: string;
  baseFontScale?: number;
  heroTitleScale?: number;
  glassBlurPx?: number;
}

function resolveFontStack(family: string | undefined, fallback: string): string {
  if (!family) return fallback;
  const match = GOOGLE_FONT_OPTIONS.find((item) => item.family === family);
  return match ? match.cssStack : fallback;
}

function injectGoogleFonts(families: (string | undefined)[]): void {
  if (typeof document === 'undefined') return;
  const queries = Array.from(
    new Set(
      families
        .filter((f): f is string => Boolean(f && f.trim()))
        .map((fam) => GOOGLE_FONT_OPTIONS.find((opt) => opt.family === fam)?.googleQuery)
        .filter((q): q is string => Boolean(q))
    )
  );
  if (queries.length === 0) return;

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

/**
 * Centralized real-time theme & white-label CSS variable controller.
 * Keeps --koji-primary, --koji-accent, typography stacks, and semantic tokens synced across :root.
 */
export const ThemeConfigService = {
  computeVariables(config: SiteConfig): Record<string, string> {
    const baseVars = KojiThemeService.computeCssVariables(config);
    return {
      ...baseVars,
      '--koji-primary': baseVars['--koji-deep-forest'] || DEFAULT_KOJI_ROOT_VARS['--koji-primary'],
      '--koji-accent': baseVars['--koji-amber'] || DEFAULT_KOJI_ROOT_VARS['--koji-accent'],
    };
  },

  applyTheme(config: SiteConfig): void {
    KojiThemeService.applyTheme(config);
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const vars = ThemeConfigService.computeVariables(config);
    root.style.setProperty('--koji-primary', vars['--koji-primary']);
    root.style.setProperty('--koji-accent', vars['--koji-accent']);
  },

  updateVariables(patch: RealTimeThemePatch): void {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;

    if (patch.primaryHex) {
      const p = patch.primaryHex.trim();
      root.style.setProperty('--koji-primary', p);
      root.style.setProperty('--koji-deep-forest', p);
      root.style.setProperty('--koji-forest-deep', darkenHex(p, 0.28));
      root.style.setProperty('--koji-obsidian', darkenHex(p, 0.58));
      root.style.setProperty('--koji-dark-surface', darkenHex(p, 0.42));
    }

    if (patch.accentHex) {
      const a = patch.accentHex.trim();
      root.style.setProperty('--koji-accent', a);
      root.style.setProperty('--koji-amber', a);
      root.style.setProperty('--koji-amber-soft', lightenHex(a, 0.48));
    }

    if (patch.ctaHex) {
      const c = patch.ctaHex.trim();
      root.style.setProperty('--koji-cta', c);
      root.style.setProperty('--koji-cta-hover', darkenHex(c, 0.12));
      root.style.setProperty('--koji-cta-deep', darkenHex(c, 0.35));
      root.style.setProperty('--koji-vermilion', mixHex(c, '#DC2610', 0.4));
    }

    if (patch.displayFont) {
      root.style.setProperty(
        '--koji-font-display',
        resolveFontStack(patch.displayFont, '"Plus Jakarta Sans", system-ui, sans-serif')
      );
    }
    if (patch.bodyFont) {
      root.style.setProperty(
        '--koji-font-sans',
        resolveFontStack(patch.bodyFont, '"DM Sans", system-ui, sans-serif')
      );
    }
    if (patch.serifFont) {
      root.style.setProperty(
        '--koji-font-serif',
        resolveFontStack(patch.serifFont, '"Playfair Display", Georgia, serif')
      );
    }
    if (patch.condensedFont) {
      root.style.setProperty(
        '--koji-font-condensed',
        resolveFontStack(patch.condensedFont, '"Bebas Neue", Impact, sans-serif')
      );
    }

    if (patch.baseFontScale !== undefined) {
      root.style.setProperty('--koji-font-scale', String(patch.baseFontScale));
    }
    if (patch.heroTitleScale !== undefined) {
      root.style.setProperty('--koji-hero-scale', String(patch.heroTitleScale));
    }
    if (patch.glassBlurPx !== undefined) {
      root.style.setProperty('--koji-glass-blur', `${patch.glassBlurPx}px`);
    }

    injectGoogleFonts([patch.displayFont, patch.bodyFont, patch.serifFont, patch.condensedFont]);
  },

  getVariable(token: string): string {
    if (typeof document !== 'undefined') {
      const value = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
      if (value) return value;
    }
    return (DEFAULT_KOJI_ROOT_VARS as Record<string, string>)[token] || '';
  },
};
