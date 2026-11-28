/**
 * Motion tokens (pure data, importable from server components).
 *
 * House rules: transform and opacity only. Nothing animates layout, colour
 * transitions are CSS, and every primitive degrades to "no movement" when the
 * user asks for reduced motion.
 */

export const DURATION = {
  fast: 0.16,
  base: 0.28,
  slow: 0.5,
} as const;

/** Cubic-bezier that decelerates hard, so motion reads as "settling". */
export const EASE = [0.22, 1, 0.36, 1] as const;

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
