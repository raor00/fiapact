"use client";

/**
 * Motion primitives — the only animation entry points the shared system offers.
 *
 * Each one: transforms/opacity only, `viewport once` for entrance, and a full
 * opt-out through `useReducedMotion` (the OS setting wins, never a prop).
 */

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { DURATION, EASE, fadeUp, staggerContainer, staticOnly, viewportOnce } from "../../lib/motion/tokens";

export function Reveal({
  children,
  delay = 0,
  className,
  as = "div",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
  as?: "div" | "section" | "li" | "span";
}) {
  const reduced = useReducedMotion();
  const Component = motion[as];
  return (
    <Component
      className={className}
      initial="hidden"
      whileInView="show"
      viewport={viewportOnce}
      variants={reduced ? staticOnly : fadeUp}
      transition={{ duration: reduced ? 0 : DURATION.slow, ease: EASE, delay: reduced ? 0 : delay }}
    >
      {children}
    </Component>
  );
}

export function Stagger({
  children,
  className,
  delay = 0,
  stagger = 0.07,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  stagger?: number;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial="hidden"
      whileInView="show"
      viewport={viewportOnce}
      variants={staggerContainer(stagger, delay)}
    >
      {children}
      <span hidden data-reduced-motion={reduced ? "true" : "false"} />
    </motion.div>
  );
}

export function StaggerItem({ children, className }: { children: ReactNode; className?: string }) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      className={className}
      variants={reduced ? staticOnly : fadeUp}
      transition={{ duration: reduced ? 0 : DURATION.base, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Press affordance for cards and CTAs. Hover and tap move by a pixel or two; the
 * point is weight, not spectacle.
 */
export function Press({
  children,
  className,
  disabled = false,
}: {
  children: ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  const reduced = useReducedMotion();
  if (reduced || disabled) {
    return <div className={className}>{children}</div>;
  }
  return (
    <motion.div
      className={className}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.995 }}
      transition={{ duration: DURATION.fast, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}
