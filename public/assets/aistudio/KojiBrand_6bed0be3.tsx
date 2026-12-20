import React, { useState } from 'react';
import { KojiProduct, getProductImageUrl } from '../data/kojiData';

/**
 * Geometric 4-quadrant Koji Space emblem from KOJI 100 Brand Identity PDF.
 */
export function KojiLogoMark({
  className = 'w-9 h-9',
  colors = ['#14261C', '#2D5A3B', '#14261C', '#EA580C'],
}: {
  className?: string;
  colors?: [string, string, string, string] | string;
}) {
  const c = typeof colors === 'string' ? [colors, colors, colors, colors] : colors;
  return (
    <svg className={className} viewBox="0 0 100 100" fill="none" aria-hidden="true">
      <path
        d="M8 16C8 11.5817 11.5817 8 16 8H42C46.4183 8 50 11.5817 50 16V46C50 48.2091 48.2091 50 46 50H34C19.6406 50 8 38.3594 8 24V16Z"
        fill={c[0]}
      />
      <path
        d="M50 44C50 24.1177 66.1177 8 86 8H88C90.2091 8 92 9.79086 92 12V14C92 33.8823 75.8823 50 56 50H54C51.7909 50 50 48.2091 50 46V44Z"
        fill={c[1]}
      />
      <path
        d="M8 84C8 65.2223 23.2223 50 42 50H46C48.2091 50 50 51.7909 50 54V84C50 88.4183 46.4183 92 42 92H16C11.5817 92 8 88.4183 8 84Z"
        fill={c[2]}
      />
      <rect x="50" y="50" width="42" height="42" rx="9" fill={c[3]} />
    </svg>
  );
}

/**
 * Pure transparent PNG floating cutout visual — zero card box, zero background frame.
 */
export function KojiCutoutVisual({
  product,
  className = '',
  imgClassName = '',
}: {
  product: KojiProduct;
  className?: string;
  imgClassName?: string;
}) {
  const [failed, setFailed] = useState(false);
  const src = getProductImageUrl(product);

  if (failed) {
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

/**
 * Laurel branch flanking the member name (profile identity row).
 */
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
