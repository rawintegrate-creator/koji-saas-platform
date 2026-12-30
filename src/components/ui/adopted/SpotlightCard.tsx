import React, { useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';

/**
 * Adapted from React Bits (https://github.com/DavidHDev/react-bits — MIT License)
 * Restrained cursor-reactive spotlight card calibrated to KOJI Signature Orange (#E85B19).
 */
export function SpotlightCard({
  children,
  className = '',
  spotlightColor = 'rgba(232, 91, 25, 0.11)',
}: {
  children: React.ReactNode;
  className?: string;
  spotlightColor?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const reduced = useReducedMotion();
  const [pos, setPos] = useState({ x: 0, y: 0, opacity: 0 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reduced || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    setPos({ x: e.clientX - rect.left, y: e.clientY - rect.top, opacity: 1 });
  };

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setPos((p) => ({ ...p, opacity: 0 }))}
      className={`relative overflow-hidden rounded-2xl border border-[#DFE3DB] bg-white transition-shadow duration-150 hover:shadow-md ${className}`}
    >
      {!reduced && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-px transition-opacity duration-200"
          style={{
            opacity: pos.opacity,
            background: `radial-gradient(320px circle at ${pos.x}px ${pos.y}px, ${spotlightColor}, transparent 75%)`,
          }}
        />
      )}
      <div className="relative z-10">{children}</div>
    </div>
  );
}
