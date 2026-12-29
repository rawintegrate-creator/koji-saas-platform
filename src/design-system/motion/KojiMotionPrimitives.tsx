import React from 'react';
import { AnimatePresence, MotionConfig, motion, useReducedMotion, type HTMLMotionProps } from 'motion/react';
import { KOJI_MOTION_DURATION, KOJI_MOTION_EASE, KOJI_SPRING } from './tokens';

/**
 * Root motion provider enforcing user prefers-reduced-motion globally across all 6 portals.
 */
export function KojiMotionRoot({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

/**
 * Standardized portal/view transition (140–200ms). Disables spatial slide under reduced motion.
 */
export function KojiPageTransition({
  transitionKey,
  children,
  className = '',
}: {
  transitionKey: string;
  children: React.ReactNode;
  className?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={transitionKey}
        initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
        animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
        exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
        transition={{ duration: KOJI_MOTION_DURATION.page, ease: KOJI_MOTION_EASE.standard }}
        className={className}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

/**
 * Modal / Drawer backdrop + surface transition (180–240ms).
 */
export function KojiOverlayMotion({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.985, y: 10 }}
      animate={reduced ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.985, y: 6 }}
      transition={{ duration: KOJI_MOTION_DURATION.overlay, ease: KOJI_MOTION_EASE.standard }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Tactile enterprise button wrapper (80–120ms press, zero action delay).
 */
export function KojiMotionButton({
  children,
  className = '',
  ...props
}: HTMLMotionProps<'button'>) {
  const reduced = useReducedMotion();
  return (
    <motion.button
      whileHover={reduced ? undefined : { y: -1 }}
      whileTap={reduced ? undefined : { scale: 0.985 }}
      transition={{ duration: KOJI_MOTION_DURATION.press, ease: KOJI_MOTION_EASE.standard }}
      className={className}
      {...props}
    >
      {children}
    </motion.button>
  );
}

/**
 * Shared spring tab pill indicator.
 */
export function KojiActiveTabPill({ layoutId, className = 'bg-[#E85B19]' }: { layoutId: string; className?: string }) {
  return (
    <motion.span
      layoutId={layoutId}
      transition={KOJI_SPRING.pill}
      className={`absolute inset-0 rounded-xl ${className}`}
    />
  );
}

export { KOJI_MOTION_DURATION, KOJI_MOTION_EASE, KOJI_SPRING };
