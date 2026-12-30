import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

/**
 * Adapted from Magic UI BorderBeam (https://github.com/magicuidesign/magicui — MIT License)
 * Subtle active hairline indicator for released production snapshots and active workflows.
 */
export function BorderBeam({
  active = true,
  className = '',
}: {
  active?: boolean;
  className?: string;
}) {
  const reduced = useReducedMotion();
  if (!active || reduced) return null;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 rounded-[inherit] overflow-hidden ${className}`}
    >
      <motion.div
        initial={{ x: '-100%' }}
        animate={{ x: '200%' }}
        transition={{ duration: 3.4, repeat: Infinity, ease: 'linear' }}
        className="absolute top-0 left-0 h-[2px] w-1/2 bg-gradient-to-r from-transparent via-[#E85B19] to-transparent opacity-80"
      />
    </div>
  );
}

/**
 * Adapted from Magic UI ShimmerButton (https://github.com/magicuidesign/magicui — MIT License)
 * High-emphasis primary action button for controlled production release and workflow publishing.
 */
export function ShimmerButton({
  children,
  className = '',
  disabled,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const reduced = useReducedMotion();
  return (
    <button
      disabled={disabled}
      className={`relative overflow-hidden inline-flex items-center justify-center gap-2 rounded-xl bg-[#E85B19] hover:bg-[#CE480F] active:bg-[#A9360C] text-white font-semibold transition-colors disabled:opacity-50 cursor-pointer ${className}`}
      {...props}
    >
      {!reduced && !disabled && (
        <motion.span
          aria-hidden="true"
          initial={{ x: '-120%' }}
          animate={{ x: '220%' }}
          transition={{ duration: 2.8, repeat: Infinity, repeatDelay: 2.2, ease: 'easeInOut' }}
          className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent -skew-x-12"
        />
      )}
      <span className="relative z-10 inline-flex items-center gap-1.5">{children}</span>
    </button>
  );
}

/**
 * Adapted from Magic UI AnimatedBeam (https://github.com/magicuidesign/magicui — MIT License)
 * Animated horizontal pipeline connector for R&D approval stages & workflow graphs.
 */
export function AnimatedBeamStep({
  steps,
  activeIndex,
}: {
  steps: { key: string; label: string }[];
  activeIndex: number;
}) {
  const reduced = useReducedMotion();
  return (
    <div className="flex items-center gap-1.5 overflow-x-auto py-1">
      {steps.map((step, idx) => {
        const done = idx < activeIndex;
        const current = idx === activeIndex;
        return (
          <React.Fragment key={step.key}>
            <div
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap border transition-colors ${
                current
                  ? 'bg-[#E85B19] text-white border-[#E85B19]'
                  : done
                    ? 'bg-[#ECFDF3] text-[#16834A] border-[#16834A]/30'
                    : 'bg-[#F5F6F8] text-[#64676D] border-[#E3E5E8]'
              }`}
            >
              {idx + 1}. {step.label}
            </div>
            {idx < steps.length - 1 && (
              <div className="relative w-6 h-[2px] bg-[#E3E5E8] shrink-0 overflow-hidden rounded-full">
                {(done || current) && (
                  <motion.div
                    initial={{ x: '-100%' }}
                    animate={done ? { x: '0%' } : reduced ? { x: '0%' } : { x: ['0%', '100%'] }}
                    transition={
                      done || reduced
                        ? { duration: 0.2 }
                        : { duration: 1.4, repeat: Infinity, ease: 'linear' }
                    }
                    className="absolute inset-0 bg-[#E85B19]"
                  />
                )}
              </div>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}
