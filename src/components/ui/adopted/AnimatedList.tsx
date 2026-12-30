import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { KOJI_MOTION_DURATION, KOJI_MOTION_EASE } from '../../../design-system/motion';

/**
 * Adapted from React Bits (https://github.com/DavidHDev/react-bits — MIT License)
 * Staggered, keyboard-accessible operational list for audit trails, leads, tickets, and tasks.
 */
export function AnimatedList<T>({
  items,
  getKey,
  renderItem,
  emptyState,
  className = 'space-y-2',
}: {
  items: T[];
  getKey: (item: T) => string;
  renderItem: (item: T, index: number) => React.ReactNode;
  emptyState?: React.ReactNode;
  className?: string;
}) {
  const reduced = useReducedMotion();

  if (items.length === 0) {
    return <>{emptyState || null}</>;
  }

  return (
    <div className={className}>
      {items.map((item, idx) => (
        <motion.div
          key={getKey(item)}
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
          animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
          transition={{
            duration: KOJI_MOTION_DURATION.page,
            delay: reduced ? 0 : Math.min(idx * 0.025, 0.2),
            ease: KOJI_MOTION_EASE.standard,
          }}
        >
          {renderItem(item, idx)}
        </motion.div>
      ))}
    </div>
  );
}
