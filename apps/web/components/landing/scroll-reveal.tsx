"use client";

/**
 * Progressive scroll entrances for the landing (spec 012 §1 rule 5).
 *
 * The rule that makes this safe: the server renders the element **visible**, and
 * only after mount — and only for blocks that sit below the fold — does the
 * wrapper arm a `whileInView` entrance. A slow, blocked or broken hydration
 * therefore leaves 100 % of the page readable, and a capture script never
 * photographs a blank section.
 *
 * Both hard off-switches are honoured: `useReducedMotion()` and
 * `NEXT_PUBLIC_FIAPACT_DYNAMIC=off`. When either is active the wrappers render
 * plain, fully visible markup and no animation state exists at all.
 *
 * Only `opacity` and `translateY` move; the timings live in
 * `lib/motion/tokens.ts` so this file only wires them.
 */

import { motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { DYNAMIC_ENABLED } from "../../lib/dynamic/event-bus";
import { DURATION, EASE, viewportOnce } from "../../lib/motion/tokens";

/** Blocks whose top edge is above this share of the viewport never arm. */
const FOLD_RATIO = 0.92;

/** True only when motion is allowed and the OS did not ask for less of it. */
function useMotionAllowed(): boolean {
  const reduced = useReducedMotion();
  return reduced === false && DYNAMIC_ENABLED;
}

/**
 * Arms the entrance once, after mount, and only for a block that starts below
 * the fold. Above-the-fold content (the hero and its rail) is never touched.
 */
function useBelowFoldArmed(active: boolean) {
  const node = useRef<HTMLElement | null>(null);
  const [armed, setArmed] = useState(false);

  const register = useCallback((element: HTMLElement | null) => {
    node.current = element;
  }, []);

  useEffect(() => {
    if (!active) return;
    const element = node.current;
    if (!element) return;
    if (element.getBoundingClientRect().top > window.innerHeight * FOLD_RATIO) {
      setArmed(true);
    }
  }, [active]);

  return { register, armed };
}

type RevealProps = {
  children: ReactNode;
  className?: string;
  /** Vertical travel in pixels before the block settles. */
  y?: number;
  delay?: number;
};

/** One block fades and lifts into place the first time it reaches the viewport. */
export function ScrollReveal({ children, className, y = 16, delay = 0 }: RevealProps) {
  const allowed = useMotionAllowed();
  const { register, armed } = useBelowFoldArmed(allowed);

  if (!allowed || !armed) {
    return (
      <div className={className} ref={register}>
        {children}
      </div>
    );
  }

  return (
    <motion.div
      ref={register}
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={viewportOnce}
      transition={{ duration: DURATION.slow, ease: [...EASE], delay }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Group wrapper: its `<ScrollItem>` children reveal one after another as the
 * group enters the viewport. Outside an armed group an item renders exactly as
 * authored, which is the no-JS reading path.
 */
export function ScrollStagger({
  children,
  className,
  stagger = 0.06,
}: {
  children: ReactNode;
  className?: string;
  stagger?: number;
}) {
  const allowed = useMotionAllowed();
  const { register, armed } = useBelowFoldArmed(allowed);

  if (!allowed || !armed) {
    return (
      <div className={className} ref={register}>
        {children}
      </div>
    );
  }

  return (
    <motion.div
      ref={register}
      className={className}
      initial="hidden"
      whileInView="show"
      viewport={viewportOnce}
      variants={{ hidden: {}, show: { transition: { staggerChildren: stagger } } }}
    >
      {children}
    </motion.div>
  );
}

/** Loose tuple, so the value can travel inside a variant object as well. */
const EASE_CURVE: [number, number, number, number] = [EASE[0], EASE[1], EASE[2], EASE[3]];

const itemVariants = (y: number) => ({
  hidden: { opacity: 0, y },
  show: { opacity: 1, y: 0, transition: { duration: DURATION.slow, ease: EASE_CURVE } },
});

/** One member of a `<ScrollStagger>` group. */
export function ScrollItem({
  children,
  className,
  y = 16,
  as = "div",
}: {
  children: ReactNode;
  className?: string;
  y?: number;
  as?: "div" | "li";
}) {
  if (as === "li") {
    return (
      <motion.li className={className} variants={itemVariants(y)}>
        {children}
      </motion.li>
    );
  }
  return (
    <motion.div className={className} variants={itemVariants(y)}>
      {children}
    </motion.div>
  );
}
