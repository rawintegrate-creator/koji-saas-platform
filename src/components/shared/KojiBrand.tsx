import React from 'react';
import { OFFICIAL_ASSETS } from '../../data/kojiData';

export type KojiLogoVariant = 'tri-color' | 'amber' | 'forest' | 'cream' | 'vermilion' | 'amber-tile';

const MK_PATHS = (
  <>
    <path d="M48 179L191 39H289V94L116 272L289 441V499H191L48 361Z" />
    <path d="M275 221L451 39H598L414 235H275Z" />
    <path d="M275 310H414L594 499H451L275 324Z" />
  </>
);

const WD_PATHS = (
  <>
    <path d="M753 140H818V426H753Z" />
    <path d="M821 265L986 140H1083L821 338Z" />
    <path d="M872 321L911 285L1088 426H991L872 328Z" />
    <path
      fillRule="evenodd"
      d="M1215 140H1460Q1517 140 1517 197V369Q1517 426 1460 426H1215Q1158 426 1158 369V197Q1158 140 1215 140ZM1247 195Q1222 195 1222 220V347Q1222 372 1247 372H1428Q1453 372 1453 347V220Q1453 195 1428 195Z"
    />
    <path d="M1823 140H1887V360Q1887 426 1821 426H1582L1612 373H1795Q1823 373 1823 345Z" />
    <path d="M1998 178H2064V426H1998Z" />
  </>
);

const AC_PATH = <path d="M2036 135L2086 81H2130L2079 135Z" />;

/**
 * Official KOJI Geometric K-Symbol.
 * Clean Orange Edition (#E85B19) — supports light, dark, monochrome, and tile modes.
 */
export function KojiLogoMark({
  className = 'w-8 h-8',
  variant = 'amber',
  colors,
  customLogoUrl,
  darkLogoUrl,
  darkMode = false,
  heightPx,
}: {
  className?: string;
  variant?: KojiLogoVariant;
  colors?: [string, string, string, string] | string;
  customLogoUrl?: string;
  darkLogoUrl?: string;
  darkMode?: boolean;
  heightPx?: number;
}) {
  const isBlockedLegacy = (url?: string) => {
    const trimmed = url?.trim() || '';
    return !trimmed || trimmed === OFFICIAL_ASSETS.logoMark || trimmed.includes('LOGO_a00b6c53');
  };

  const activeLogoUrl =
    darkMode && !isBlockedLegacy(darkLogoUrl)
      ? darkLogoUrl!.trim()
      : !isBlockedLegacy(customLogoUrl)
      ? customLogoUrl!.trim()
      : '';

  if (activeLogoUrl) {
    return (
      <img
        src={activeLogoUrl}
        alt="Brand Logo"
        referrerPolicy="no-referrer"
        style={heightPx ? { height: `${heightPx}px`, width: 'auto', maxWidth: '180px' } : undefined}
        className={`object-contain shrink-0 ${heightPx ? '' : className}`}
      />
    );
  }

  const fill =
    typeof colors === 'string'
      ? colors
      : Array.isArray(colors)
      ? colors[0]
      : variant === 'cream'
      ? '#FFFFFF'
      : variant === 'forest'
      ? darkMode
        ? '#FFFFFF'
        : '#17181B'
      : '#E85B19';

  const sizeStyle = heightPx ? { width: `${heightPx}px`, height: `${heightPx}px` } : undefined;

  if (variant === 'amber-tile') {
    return (
      <div
        style={sizeStyle}
        className={`rounded-xl bg-[#E85B19] flex items-center justify-center shrink-0 shadow-sm ${
          heightPx ? '' : className
        }`}
      >
        <svg viewBox="40 31 568 476" className="w-[62%] h-[62%]" fill="#FFFFFF" stroke="#FFFFFF" strokeWidth="8" strokeLinejoin="round" aria-hidden="true">
          {MK_PATHS}
        </svg>
      </div>
    );
  }

  return (
    <svg
      viewBox="40 31 568 476"
      fill={fill}
      stroke={fill}
      strokeWidth="6"
      strokeLinejoin="round"
      style={sizeStyle}
      className={heightPx ? 'shrink-0' : className}
      aria-label="KOJI Symbol"
    >
      {MK_PATHS}
    </svg>
  );
}

/**
 * Official KOJI Horizontal Lockup (K-Symbol + Custom Geometric Wordmark + Spark Accent).
 */
export function KojiHorizontalWordmark({
  dark = false,
  className = '',
  heightPx = 28,
  showDescriptor = false,
  color,
}: {
  dark?: boolean;
  className?: string;
  heightPx?: number;
  showDescriptor?: boolean;
  color?: string;
}) {
  const wordFill = color || (dark ? '#FFFFFF' : '#17181B');
  return (
    <div className={`inline-flex flex-col ${className}`}>
      <svg
        viewBox="40 30 2104 480"
        style={{ height: `${heightPx}px`, width: 'auto' }}
        fill="none"
        role="img"
        aria-label="KOJI"
      >
        <g fill="#E85B19" stroke="#E85B19" strokeWidth="6" strokeLinejoin="round">
          {MK_PATHS}
        </g>
        <g fill={wordFill} stroke={wordFill} strokeWidth="6" strokeLinejoin="round">
          {WD_PATHS}
        </g>
        <g fill="#E85B19" stroke="#E85B19" strokeWidth="4" strokeLinejoin="round">
          {AC_PATH}
        </g>
      </svg>
      {showDescriptor && (
        <span className="mt-1 text-[9px] font-semibold tracking-[0.16em] text-[#E85B19] uppercase">
          F&amp;B &amp; HOSPITALITY OPERATING SYSTEM
        </span>
      )}
    </div>
  );
}

export function KojiMonogramGrid({ className = 'w-12 h-12', color = '#E85B19' }: { className?: string; color?: string }) {
  return <KojiLogoMark className={className} colors={color} />;
}

export function ProductVisual({
  src,
  image,
  alt,
  name,
  className = 'w-full h-full object-cover',
}: {
  src?: string;
  image?: string;
  alt?: string;
  name?: string;
  cupTint?: string;
  cupSwirl?: string;
  className?: string;
}) {
  const resolved = src || image;
  if (!resolved) {
    return (
      <div className={`bg-[#F0F1F3] flex items-center justify-center text-[#858992] text-xs font-medium ${className}`}>
        {name || 'No Image'}
      </div>
    );
  }
  return <img src={resolved} alt={alt || name || 'Product'} className={className} loading="lazy" />;
}

/* Legacy compatibility shims for unused reference views */
export function BotanicalLeavesAccent({ className = '' }: { className?: string }) {
  return <span className={className} aria-hidden="true" />;
}
export function CoffeeBreakSticker({ className = '' }: { className?: string; label?: string; sizeClass?: string }) {
  return <span className={className} aria-hidden="true" />;
}
export function CoffeeBreakWordmark({ className = '' }: { className?: string; color?: string; tone?: string; leftLabel?: string; rightLabel?: string }) {
  return <KojiHorizontalWordmark className={className} heightPx={24} />;
}
export function KojiTakeBreakPill({ className = '' }: { className?: string; label?: string; topText?: string; bottomText?: string; topBgHex?: string; bottomBgHex?: string }) {
  return <span className={className} aria-hidden="true" />;
}
export function KojiStarburstBadge({ className = '' }: { className?: string; label?: string; sizeClass?: string }) {
  return <span className={className} aria-hidden="true" />;
}
export function KojiPillarIcon({ className = '' }: { className?: string; pillar?: string; id?: string; imageUrl?: string; circleBgHex?: string; ringHex?: string }) {
  return <KojiLogoMark className={className} heightPx={24} />;
}
export function QrCodeMatrix({ className = '' }: { className?: string; value?: string; size?: number }) {
  return <div className={`bg-[#F0F1F3] rounded-lg ${className}`} aria-hidden="true" />;
}
