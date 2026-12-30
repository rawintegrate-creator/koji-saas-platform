import React, { useState } from 'react';
import { Coffee } from 'lucide-react';
import { OFFICIAL_ASSETS } from '../../data/kojiData';

export type KojiLogoVariant = 'tri-color' | 'amber' | 'forest' | 'cream' | 'vermilion' | 'amber-tile';

export function KojiLogoMark({
  className = 'w-8 h-8',
  variant = 'tri-color',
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
  const isBlockedLegacyLogo = (url?: string) => {
    const trimmed = url?.trim() || '';
    return !trimmed || trimmed === OFFICIAL_ASSETS.logoMark || trimmed.includes('LOGO_a00b6c53');
  };

  const activeLogoUrl =
    darkMode && !isBlockedLegacyLogo(darkLogoUrl)
      ? darkLogoUrl!.trim()
      : !isBlockedLegacyLogo(customLogoUrl)
      ? customLogoUrl!.trim()
      : '';

  if (activeLogoUrl) {
    return (
      <img
        src={activeLogoUrl}
        alt="KOJI SPACE Logo"
        referrerPolicy="no-referrer"
        style={heightPx ? { height: `${heightPx}px`, width: 'auto', maxWidth: '180px' } : undefined}
        className={`object-contain shrink-0 ${heightPx ? '' : className}`}
      />
    );
  }

  const customPalette = colors
    ? typeof colors === 'string'
      ? [colors, colors, colors, colors]
      : colors
    : null;

  const tlFill = customPalette
    ? customPalette[0]
    : variant === 'amber' || variant === 'amber-tile'
    ? 'var(--koji-amber)'
    : variant === 'cream'
    ? 'var(--koji-oat-cream)'
    : variant === 'vermilion'
    ? 'var(--koji-vermilion)'
    : darkMode
    ? 'var(--koji-oat-cream)'
    : 'var(--koji-deep-forest)';

  const trFill = customPalette
    ? customPalette[1]
    : variant === 'amber' || variant === 'amber-tile'
    ? 'var(--koji-amber)'
    : variant === 'cream'
    ? 'var(--koji-oat-cream)'
    : variant === 'vermilion'
    ? 'var(--koji-vermilion)'
    : variant === 'forest'
    ? darkMode
      ? 'var(--koji-oat-cream)'
      : 'var(--koji-deep-forest)'
    : darkMode
    ? '#2E8B57'
    : 'var(--koji-bottle-green)';

  const blFill = customPalette ? customPalette[2] : tlFill;

  const brFill = customPalette
    ? customPalette[3]
    : variant === 'amber' || variant === 'amber-tile'
    ? 'var(--koji-amber)'
    : variant === 'cream'
    ? 'var(--koji-oat-cream)'
    : variant === 'forest'
    ? darkMode
      ? 'var(--koji-oat-cream)'
      : 'var(--koji-deep-forest)'
    : 'var(--koji-vermilion)';

  const sizeStyle = heightPx
    ? { width: `${heightPx}px`, height: `${heightPx}px` }
    : undefined;

  const svg = (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={variant === 'amber-tile' ? undefined : sizeStyle}
      className={variant === 'amber-tile' ? 'w-[66%] h-[66%]' : heightPx ? 'shrink-0' : className}
      aria-hidden="true"
    >
      <path
        d="M12 10H45C47.2 10 49 11.8 49 14V44C49 46.8 46.8 49 44 49C26.5 49 12 34.5 10.2 17C9.9 13.4 10.5 10 12 10Z"
        fill={tlFill}
      />
      <path
        d="M52.8 44.2C52.2 22.8 66.2 10.2 87.2 10.2C89.2 10.2 90 11 90 13C90 34 77.2 48.2 55.8 47.4C53.8 47.3 52.9 46.2 52.8 44.2Z"
        fill={trFill}
      />
      <path
        d="M10.2 83C12 65.5 26.5 51 44 51C46.8 51 49 53.2 49 56V86C49 88.2 47.2 90 45 90H14C11.4 90 9.9 86.6 10.2 83Z"
        fill={blFill}
      />
      <rect x="51" y="51" width="39" height="39" rx="7.5" fill={brFill} />
    </svg>
  );

  if (variant === 'amber-tile') {
    return (
      <div
        style={sizeStyle}
        className={`rounded-2xl bg-koji-forest flex items-center justify-center shrink-0 ${heightPx ? '' : className}`}
      >
        {svg}
      </div>
    );
  }

  return svg;
}

export function KojiMonogramGrid({
  className = 'w-16 h-16',
  color = 'var(--koji-deep-forest)',
}: {
  className?: string;
  color?: string;
}) {
  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="KOJI Stacked Monogram"
    >
      <path d="M10 10H23V24L35 10H47L32 28L48 47H35L23 32V47H10V10Z" fill={color} />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M71 10C82.6 10 90 17.6 90 28.5C90 39.4 82.6 47 71 47C59.4 47 52 39.4 52 28.5C52 17.6 59.4 10 71 10ZM71 21C66.5 21 63.8 24.2 63.8 28.5C63.8 32.8 66.5 36 71 36C75.5 36 78.2 32.8 78.2 28.5C78.2 24.2 75.5 21 71 21Z"
        fill={color}
      />
      <path
        d="M34 53H47V74C47 84.4 39.8 90 28.5 90C18.2 90 11 84.2 10 74H22.5C23.1 77.6 25.3 79.4 28.5 79.4C32.1 79.4 34 77.2 34 73.2V53Z"
        fill={color}
      />
      <rect x="64.5" y="53" width="13" height="37" rx="1.5" fill={color} />
    </svg>
  );
}

export function KojiHorizontalWordmark({
  className = 'h-7 w-auto',
  color = 'var(--koji-oat-cream)',
}: {
  className?: string;
  color?: string;
}) {
  return (
    <svg
      viewBox="0 0 210 46"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="KOJI Wordmark"
    >
      <path d="M4 5H17V18L30 5H43L27 22L44 41H30L17 26V41H4V5Z" fill={color} />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M73 5C85 5 94 12.8 94 23C94 33.2 85 41 73 41C61 41 52 33.2 52 23C52 12.8 61 5 73 5ZM73 15.8C68.2 15.8 65 19 65 23C65 27 68.2 30.2 73 30.2C77.8 30.2 81 27 81 23C81 19 77.8 15.8 73 15.8Z"
        fill={color}
      />
      <path
        d="M126 5H139V25.5C139 35.8 131.6 41 120.5 41C110 41 103 35.4 102 26H114.6C115.2 29.3 117.4 30.8 120.4 30.8C124 30.8 126 28.7 126 24.8V5Z"
        fill={color}
      />
      <rect x="150" y="5" width="13.5" height="36" rx="1.5" fill={color} />
      <path d="M174 20C174 11 182 5 194 5C194 14 186 20 174 20Z" fill="var(--koji-amber)" />
      <rect x="174" y="24" width="17" height="17" rx="3.5" fill="var(--koji-vermilion)" />
    </svg>
  );
}

export function CoffeeBreakWordmark({
  className = '',
  tone = 'dark',
  leftLabel = 'Coffee',
  rightLabel = 'Break',
}: {
  className?: string;
  tone?: 'dark' | 'light';
  leftLabel?: string;
  rightLabel?: string;
}) {
  const textCol = tone === 'light' ? 'text-koji-cream' : 'text-koji-forest';
  const strokeCol = 'var(--koji-deep-forest)';
  const outerRingCol = tone === 'light' ? 'var(--koji-oat-cream)' : 'var(--koji-deep-forest)';

  return (
    <div className={`inline-flex items-center gap-2 font-serif italic ${textCol} ${className}`}>
      <span className="font-semibold tracking-tight">{leftLabel}</span>
      <svg viewBox="0 0 44 22" className="w-9 h-[18px] shrink-0" aria-hidden="true">
        <circle cx="11" cy="11" r="8.5" fill="var(--koji-amber)" stroke={outerRingCol} strokeWidth="1.4" />
        <circle cx="8.5" cy="9.2" r="1.15" fill={strokeCol} />
        <circle cx="13.5" cy="9.2" r="1.15" fill={strokeCol} />
        <path
          d="M7.8 12.6C8.9 14.3 13.1 14.3 14.2 12.6"
          stroke={strokeCol}
          strokeWidth="1.35"
          strokeLinecap="round"
          fill="none"
        />
        <circle cx="33" cy="11" r="8.5" fill="var(--koji-oat-cream)" stroke={outerRingCol} strokeWidth="1.4" />
        <circle cx="30.5" cy="9.2" r="1.15" fill={strokeCol} />
        <circle cx="35.5" cy="9.2" r="1.15" fill={strokeCol} />
        <path
          d="M29.8 12.6C30.9 14.3 35.1 14.3 36.2 12.6"
          stroke={strokeCol}
          strokeWidth="1.35"
          strokeLinecap="round"
          fill="none"
        />
      </svg>
      <span className="font-semibold tracking-tight">{rightLabel}</span>
    </div>
  );
}

export function KojiTakeBreakPill({
  className = '',
  topText = 'KOJI "BREAK"',
  bottomText = 'TAKE "SPACE"',
  topBgHex,
  bottomBgHex,
}: {
  className?: string;
  topText?: string;
  bottomText?: string;
  topBgHex?: string;
  bottomBgHex?: string;
}) {
  return (
    <div className={`inline-flex flex-col items-start select-none ${className}`}>
      <span
        style={topBgHex ? { backgroundColor: topBgHex } : undefined}
        className="inline-block -rotate-2 px-3 py-1 rounded-full bg-koji-forest text-koji-cream border border-koji-cream/30 font-condensed tracking-wider text-xs sm:text-sm uppercase shadow-xs"
      >
        {topText}
      </span>
      <span
        style={bottomBgHex ? { backgroundColor: bottomBgHex } : undefined}
        className="inline-block rotate-1 -mt-1 ml-3 px-3 py-1 rounded-full bg-koji-amber text-koji-forest font-condensed tracking-wider text-xs sm:text-sm uppercase shadow-xs"
      >
        {bottomText}
      </span>
    </div>
  );
}

/** 16-point starburst price emblem inspired by KOJI SPACE 2026 Menu Board */
export function KojiStarburstBadge({
  label,
  sizeClass = 'w-11 h-11',
  bgColor = 'var(--koji-amber)',
  textColor = 'white',
  className = '',
}: {
  label: string;
  sizeClass?: string;
  bgColor?: string;
  textColor?: string;
  className?: string;
}) {
  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${sizeClass} ${className}`}
      aria-label={`Harga ${label}`}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-sm" aria-hidden="true">
        <polygon
          fill={bgColor}
          points="50,3 57.6,18.2 73.5,9.3 73.1,26.3 90.7,26.5 81.8,42.4 97,50 81.8,57.6 90.7,73.5 73.1,73.7 73.5,90.7 57.6,81.8 50,97 42.4,81.8 26.5,90.7 26.9,73.7 9.3,73.5 18.2,57.6 3,50 18.2,42.4 9.3,26.5 26.9,26.3 26.5,9.3 42.4,18.2"
        />
      </svg>
      <span
        style={{ color: textColor }}
        className="relative z-10 font-condensed font-extrabold text-[13px] sm:text-sm leading-none tracking-tight tabular-nums"
      >
        {label}
      </span>
    </div>
  );
}

/** Official transparent die-cut Coffee Break sticker asset */
export function CoffeeBreakSticker({
  className = 'w-28 sm:w-36 h-auto',
  alt = 'Coffee Break Sticker',
}: {
  className?: string;
  alt?: string;
}) {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return (
    <img
      src={OFFICIAL_ASSETS.coffeeBreakSticker}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHidden(true)}
      className={`object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.35)] select-none pointer-events-none ${className}`}
    />
  );
}

/** Official 4 Highlight Cover Emblems: Coffe_Talk, ©Connect, Fams, KojiListen™ — supports custom cropped photo override */
export function KojiPillarIcon({
  id,
  className = 'w-12 h-12',
  imageUrl,
  circleBgHex,
  ringHex,
}: {
  id: string;
  className?: string;
  imageUrl?: string;
  circleBgHex?: string;
  ringHex?: string;
}) {
  const [imgErr, setImgErr] = useState(false);

  if (imageUrl && imageUrl.trim() && !imgErr) {
    return (
      <div
        style={{
          borderColor: ringHex || 'var(--koji-amber)',
          backgroundColor: circleBgHex || 'var(--koji-deep-forest)',
        }}
        className={`rounded-full overflow-hidden border-2 shrink-0 shadow-xs ${className}`}
      >
        <img
          src={imageUrl}
          alt={id}
          referrerPolicy="no-referrer"
          onError={() => setImgErr(true)}
          className="w-full h-full object-cover object-center"
        />
      </div>
    );
  }

  if (id === 'coffeetalk') {
    return (
      <svg viewBox="0 0 64 64" className={`shrink-0 ${className}`} aria-hidden="true">
        <circle
          cx="32"
          cy="32"
          r="30"
          fill={circleBgHex || 'var(--koji-amber)'}
          stroke={ringHex || 'var(--koji-bottle-green)'}
          strokeWidth="2"
        />
        <path
          d="M22 46V40C18.5 36.5 18 30 20.5 24.5C23 19 29 17 34.5 18.5C39.5 19.8 42.5 23.5 43.2 28.5L46 33.2C46.5 34.1 46 35.1 45 35.4L43 36V40.5C43 42.2 41.6 43.5 39.9 43.5H36V47"
          fill="none"
          stroke="var(--koji-deep-forest)"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M26 26C26 23.2 28.5 21.5 31.5 21.5C34.2 21.5 36.5 23.2 37 25.5C39.2 26 40 28 39.2 30.2C38.4 32.3 36.2 33 34 33H27.5C25 33 23.5 31 24 28.5C24.2 27.2 25 26.3 26 26Z"
          fill="none"
          stroke="var(--koji-deep-forest)"
          strokeWidth="1.8"
        />
        <path
          d="M31.5 22V32.5M28 26.5H34.5"
          stroke="var(--koji-deep-forest)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (id === 'connect') {
    return (
      <svg viewBox="0 0 64 64" className={`shrink-0 ${className}`} aria-hidden="true">
        <circle
          cx="32"
          cy="32"
          r="30"
          fill={circleBgHex || 'var(--koji-bottle-green)'}
          stroke={ringHex || 'var(--koji-deep-forest)'}
          strokeWidth="2"
        />
        <circle cx="24" cy="24" r="6.5" fill="none" stroke="var(--koji-amber)" strokeWidth="1.9" />
        <circle cx="33.5" cy="21" r="5" fill="var(--koji-amber)" />
        <path d="M25 34C25 29.5 28.5 27 33 27C37.5 27 41 29.5 41 34V44H25V34Z" fill="var(--koji-amber)" />
        <path
          d="M24 31.5L39.5 29.5C41.2 29.3 42.5 30.6 42.3 32.2C42.1 33.7 40.9 34.7 39.4 34.7L28 35.5"
          fill="var(--koji-amber)"
          stroke="var(--koji-bottle-green)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M36 42.5H27C25.5 42.5 24.5 41.3 24.5 39.8V36.5"
          fill="none"
          stroke="var(--koji-bottle-green)"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (id === 'fams') {
    return (
      <svg viewBox="0 0 64 64" className={`shrink-0 ${className}`} aria-hidden="true">
        <circle
          cx="32"
          cy="32"
          r="30"
          fill={circleBgHex || 'var(--koji-vermilion)'}
          stroke={ringHex || 'var(--koji-deep-forest)'}
          strokeWidth="2"
        />
        <path
          d="M17 20L26 22.5L35 28.5C36.4 29.4 35.9 31.4 34.3 31.6L28.5 31.2L24 27.5H17"
          fill="none"
          stroke="var(--koji-oat-cream)"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M35.5 36.8C32.5 34.4 31 32.4 31 30.5C31 29 32.2 27.8 33.7 27.8C34.6 27.8 35.2 28.3 35.5 28.9C35.8 28.3 36.4 27.8 37.3 27.8C38.8 27.8 40 29 40 30.5C40 32.4 38.5 34.4 35.5 36.8Z"
          fill="var(--koji-oat-cream)"
        />
        <path
          d="M21 40.5H33.5L43 38.2C44.8 37.8 46.2 39.5 45.2 41L41 45.5H25L21 43.2"
          fill="none"
          stroke="var(--koji-oat-cream)"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 64 64" className={`shrink-0 ${className}`} aria-hidden="true">
      <circle
        cx="32"
        cy="32"
        r="30"
        fill={circleBgHex || 'var(--koji-black-tile)'}
        stroke={ringHex || 'var(--koji-bottle-green)'}
        strokeWidth="2"
      />
      <path
        d="M28 40V22L44 19V37"
        stroke="var(--koji-amber)"
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <path d="M28 24.5L44 21.5" stroke="var(--koji-amber)" strokeWidth="5.5" strokeLinecap="round" />
      <circle cx="24.5" cy="41.5" r="4.8" fill="var(--koji-amber)" />
      <circle cx="40.5" cy="38.5" r="4.8" fill="var(--koji-amber)" />
    </svg>
  );
}

export function BotanicalLeavesAccent({ className = 'w-32 h-32' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M145 12C110 22 86 50 82 92C116 86 142 54 145 12Z"
        fill="var(--koji-bottle-green)"
        fillOpacity="0.14"
      />
      <path
        d="M145 12C125 46 105 72 82 92"
        stroke="var(--koji-bottle-green)"
        strokeOpacity="0.2"
        strokeWidth="1.5"
      />
      <path
        d="M154 78C124 72 96 86 80 116C110 122 138 108 154 78Z"
        fill="var(--koji-bottle-green)"
        fillOpacity="0.1"
      />
      <path
        d="M96 6C74 24 66 52 74 82C96 64 104 34 96 6Z"
        fill="var(--koji-deep-forest)"
        fillOpacity="0.08"
      />
    </svg>
  );
}

interface ProductVisualProps {
  name: string;
  image?: string;
  cupTint: string;
  cupSwirl?: string;
  className?: string;
}

export function ProductVisual({
  name,
  image,
  cupTint,
  cupSwirl = 'var(--koji-oat-cream)',
  className = 'w-full h-full',
}: ProductVisualProps) {
  const [imgError, setImgError] = useState(false);

  if (image && !imgError) {
    return (
      <img
        src={image}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`object-cover ${className}`}
      />
    );
  }

  return (
    <div
      className={`flex items-center justify-center bg-koji-cream/45 relative overflow-hidden ${className}`}
      aria-label={name}
    >
      <svg viewBox="0 0 120 140" className="w-3/4 h-3/4 drop-shadow-sm" aria-hidden="true">
        <defs>
          <linearGradient id={`grad-${name.replace(/\s+/g, '-')}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={cupTint} />
            <stop offset="65%" stopColor={cupTint} stopOpacity="0.88" />
            <stop offset="100%" stopColor={cupSwirl} />
          </linearGradient>
        </defs>
        <ellipse cx="60" cy="124" rx="28" ry="5" fill="var(--koji-deep-forest)" fillOpacity="0.09" />
        <path
          d="M32 34 L88 34 L80 116 C79.6 120 76 122 60 122 C44 122 40.4 120 40 116 Z"
          fill={`url(#grad-${name.replace(/\s+/g, '-')})`}
          stroke="var(--koji-border)"
          strokeWidth="1.5"
        />
        <path
          d="M35 50 Q60 58 85 48 L82 84 Q60 76 38 86 Z"
          fill={cupSwirl}
          fillOpacity="0.38"
        />
        <rect x="44" y="38" width="12" height="10" rx="2" fill="white" fillOpacity="0.45" transform="rotate(-10 50 43)" />
        <rect x="64" y="40" width="11" height="10" rx="2" fill="white" fillOpacity="0.4" transform="rotate(14 69 45)" />
        <ellipse cx="60" cy="34" rx="29" ry="5.5" fill="white" fillOpacity="0.7" stroke="var(--koji-border-muted)" strokeWidth="1.5" />
        <rect x="68" y="10" width="5" height="24" rx="2.5" fill="var(--koji-tan)" transform="rotate(12 70 22)" />
        <circle cx="60" cy="79" r="11.5" fill="var(--koji-oat-cream)" fillOpacity="0.95" />
        <path d="M52 71.5H58.5V78.2C55.2 78.2 52 75 52 71.5Z" fill="var(--koji-deep-forest)" />
        <path d="M60.8 78C60.8 73.8 63.5 71.5 67.5 71.5C67.5 75.5 64.8 78 60.8 78Z" fill="var(--koji-bottle-green)" />
        <path d="M52 86C52 82.4 55.2 79.8 58.5 79.8V86H52Z" fill="var(--koji-deep-forest)" />
        <rect x="60.5" y="79.8" width="7" height="7" rx="1.6" fill="var(--koji-vermilion)" />
      </svg>
      <span className="sr-only">
        <Coffee className="w-4 h-4" />
        {name}
      </span>
    </div>
  );
}

export function QrCodeMatrix({
  value,
  size = 148,
  darkColor = 'var(--koji-deep-forest)',
  lightColor = 'white',
}: {
  value: string;
  size?: number;
  darkColor?: string;
  lightColor?: string;
}) {
  const gridSize = 21;
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const isFinder = (r: number, c: number) => {
    const inTopLeft = r < 7 && c < 7;
    const inTopRight = r < 7 && c >= gridSize - 7;
    const inBottomLeft = r >= gridSize - 7 && c < 7;
    if (!inTopLeft && !inTopRight && !inBottomLeft) return null;
    const lr = r >= gridSize - 7 ? r - (gridSize - 7) : r;
    const lc = c >= gridSize - 7 ? c - (gridSize - 7) : c;
    if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
    if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
    return false;
  };

  const cells: React.ReactNode[] = [];
  for (let r = 0; r < gridSize; r++) {
    for (let c = 0; c < gridSize; c++) {
      const finder = isFinder(r, c);
      let filled = false;
      if (finder !== null) {
        filled = finder;
      } else {
        const seed = Math.abs(Math.imul(hash ^ (r * 31 + c * 17), 2654435761));
        filled = seed % 100 < 47;
      }
      if (filled) {
        cells.push(
          <rect
            key={`${r}-${c}`}
            x={c + 1}
            y={r + 1}
            width={0.92}
            height={0.92}
            rx={0.18}
            fill={darkColor}
          />
        );
      }
    }
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${gridSize + 2} ${gridSize + 2}`}
      className="rounded-xl"
      style={{ backgroundColor: lightColor }}
      role="img"
      aria-label={`QR code for ${value}`}
    >
      <rect width={gridSize + 2} height={gridSize + 2} fill={lightColor} rx={1.5} />
      {cells}
    </svg>
  );
}

export function KojiCutoutVisual({
  product,
  className = '',
  imgClassName = '',
}: {
  product: { name: string; color: string; imageUrl?: string; id?: string };
  className?: string;
  imgClassName?: string;
}) {
  const [failed, setFailed] = useState(false);
  const src = (product.imageUrl || '').trim();

  if (failed || !src) {
    return (
      <div className={`flex flex-col items-center justify-center ${className}`}>
        <KojiLogoMark className="w-16 h-16" colors={['#14261C', product.color, '#14261C', '#EA580C']} />
      </div>
    );
  }

  return (
    <div className={`relative flex items-center justify-center select-none ${className}`}>
      <img
        src={src}
        alt={product.name}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`max-h-full max-w-full object-contain pointer-events-none ${imgClassName}`}
        style={{
          filter: 'drop-shadow(0 16px 20px rgba(20, 38, 28, 0.24))',
        }}
      />
    </div>
  );
}

export function KojiLaurel({ side }: { side: 'left' | 'right' }) {
  return (
    <svg
      viewBox="0 0 64 110"
      fill="none"
      aria-hidden="true"
      className={`koji-laurel ${side === 'left' ? 'left' : 'right'}`}
      style={{ transform: side === 'right' ? 'scaleX(-1)' : undefined }}
    >
      <path
        d="M46 98C26 82 18 54 24 14"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.7"
      />
      {[
        { d: 'M34 86C22 86 14 78 16 68C25 70 32 77 34 86Z', o: 0.85 },
        { d: 'M40 84C48 76 52 67 45 60C38 66 37 76 40 84Z', o: 0.72 },
        { d: 'M27 68C15 66 8 56 12 46C21 50 26 58 27 68Z', o: 0.9 },
        { d: 'M33 65C43 58 47 48 40 41C32 47 31 56 33 65Z', o: 0.78 },
        { d: 'M24 48C12 44 7 34 12 24C21 29 25 38 24 48Z', o: 0.92 },
        { d: 'M29 44C40 38 44 28 38 21C30 27 28 36 29 44Z', o: 0.8 },
        { d: 'M23 28C14 21 12 12 19 5C25 12 26 20 23 28Z', o: 0.95 },
        { d: 'M27 22C35 16 39 9 34 3C28 8 26 15 27 22Z', o: 0.82 },
      ].map((leaf, i) => (
        <path key={i} d={leaf.d} fill="currentColor" opacity={leaf.o} />
      ))}
    </svg>
  );
}



/* ==========================================================================
   Official KOJI SaaS Brand Identity Mark & Wordmark (Additive — preserves all
   existing KOJI SPACE exports above).
   ========================================================================== */
export function KojiSaasMark({
  className = 'w-8 h-8',
  color = '#E85B19',
}: {
  className?: string;
  color?: string;
}) {
  return (
    <svg
      viewBox="40 31 568 476"
      fill={color}
      stroke={color}
      strokeWidth="6"
      strokeLinejoin="round"
      className={className}
      role="img"
      aria-label="KOJI"
    >
      <path d="M48 179L191 39H289V94L116 272L289 441V499H191L48 361Z" />
      <path d="M275 221L451 39H598L414 235H275Z" />
      <path d="M275 310H414L594 499H451L275 324Z" />
    </svg>
  );
}

export function KojiSaasWordmark({
  dark = false,
  heightPx = 24,
  className = '',
}: {
  dark?: boolean;
  heightPx?: number;
  className?: string;
}) {
  const wordFill = dark ? '#FFFFFF' : '#17181B';
  return (
    <svg
      viewBox="40 30 2104 480"
      style={{ height: `${heightPx}px`, width: 'auto' }}
      fill="none"
      className={className}
      role="img"
      aria-label="KOJI"
    >
      <g fill="#E85B19" stroke="#E85B19" strokeWidth="6" strokeLinejoin="round">
        <path d="M48 179L191 39H289V94L116 272L289 441V499H191L48 361Z" />
        <path d="M275 221L451 39H598L414 235H275Z" />
        <path d="M275 310H414L594 499H451L275 324Z" />
      </g>
      <g fill={wordFill} stroke={wordFill} strokeWidth="6" strokeLinejoin="round">
        <path d="M753 140H818V426H753Z" />
        <path d="M821 265L986 140H1083L821 338Z" />
        <path d="M872 321L911 285L1088 426H991L872 328Z" />
        <path
          fillRule="evenodd"
          d="M1215 140H1460Q1517 140 1517 197V369Q1517 426 1460 426H1215Q1158 426 1158 369V197Q1158 140 1215 140ZM1247 195Q1222 195 1222 220V347Q1222 372 1247 372H1428Q1453 372 1453 347V220Q1453 195 1428 195Z"
        />
        <path d="M1823 140H1887V360Q1887 426 1821 426H1582L1612 373H1795Q1823 373 1823 345Z" />
        <path d="M1998 178H2064V426H1998Z" />
      </g>
      <path d="M2036 135L2086 81H2130L2079 135Z" fill="#E85B19" stroke="#E85B19" strokeWidth="4" strokeLinejoin="round" />
    </svg>
  );
}
