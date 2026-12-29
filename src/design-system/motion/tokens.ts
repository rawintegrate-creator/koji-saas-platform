/**
 * KOJI Centralized Motion System — Timing, Easing & Spring Tokens
 * Strictly calibrated to KOJI_MASTER_FINAL.md Section 28.8.
 * Never blocks POS transactions, order submission, stock posting, or approvals.
 */

export const KOJI_MOTION_DURATION = {
  /** Button press: 80–120 ms */
  press: 0.1,
  /** Hover / focus state feedback: 100–140 ms */
  hover: 0.12,
  /** Popover / dropdown reveal: 120–180 ms */
  popover: 0.15,
  /** Drag-and-drop settle: 100–180 ms */
  drag: 0.15,
  /** Page / portal transition: 140–200 ms */
  page: 0.18,
  /** Sidebar expand / collapse: 160–220 ms */
  sidebar: 0.2,
  /** Modal / drawer presentation: 180–240 ms */
  overlay: 0.22,
  /** Chart / KPI data update: 200–350 ms */
  chart: 0.28,
} as const;

export const KOJI_MOTION_EASE = {
  /** Crisp Apple-inspired deceleration curve */
  standard: [0.16, 1, 0.3, 1] as const,
  /** Subtle exit curve */
  exit: [0.4, 0, 1, 1] as const,
  /** Linear for progress/bars */
  linear: [0, 0, 1, 1] as const,
};

export const KOJI_SPRING = {
  /** Tab indicator / segmented pill */
  pill: { type: 'spring' as const, stiffness: 440, damping: 34, mass: 0.8 },
  /** Drawer / sheet snap */
  drawer: { type: 'spring' as const, stiffness: 360, damping: 32, mass: 0.9 },
  /** Button tactile micro-feedback */
  tactile: { type: 'spring' as const, stiffness: 520, damping: 28 },
};
