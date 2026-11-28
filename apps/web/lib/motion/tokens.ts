/**
 * Motion tokens (pure data, importable from server components).
 *
 * House rules: transform, opacity and SVG geometry only — never layout
 * properties. Colour changes belong to CSS transitions, and every primitive
 * degrades to "no movement" when the user asks for reduced motion.
 */

export const DURATION = {
  fast: 0.16,
  base: 0.28,
  slow: 0.5,
  draw: 1.1,
} as const;

/** Cubic-bezier that decelerates hard, so motion reads as "settling". */
export const EASE = [0.22, 1, 0.36, 1] as const;

/** Spring for tactile presses: quick in, no oscillation. */
export const PRESS_SPRING = { type: "spring", stiffness: 420, damping: 32, mass: 0.6 } as const;

export const fadeUp = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0 },
};

export const fadeIn = {
  hidden: { opacity: 0 },
  show: { opacity: 1 },
};

export const staggerContainer = (stagger = 0.06, delay = 0) => ({
  hidden: {},
  show: {
    transition: { staggerChildren: stagger, delayChildren: delay },
  },
});

/** Reduced-motion variants: no translate, and opacity snaps. */
export const staticOnly = {
  hidden: { opacity: 1 },
  show: { opacity: 1 },
};

export const viewportOnce = { once: true, margin: "0px 0px -12% 0px" } as const;

/**
 * The custody rail: a packet that travels the track and pauses on each stop.
 * `times` holds the packet still for ~a third of each leg, so the eye can read
 * the stage it just reached. Values are percentages of the SVG viewBox width.
 */
export const RAIL_PACKET = {
  /** Vertical travel inside a 100-unit viewBox, pausing on every stop. */
  y: [0, 0, 19, 19, 40, 40, 61, 61, 82, 82],
  times: [0, 0.08, 0.2, 0.3, 0.42, 0.52, 0.64, 0.74, 0.86, 0.94],
  duration: 12,
  repeatDelay: 1.4,
} as const;

/** Where each stop sits vertically, in percent of the track (5 stops). */
export const RAIL_STOP_PERCENT = [0, 21, 42, 63, 84] as const;
