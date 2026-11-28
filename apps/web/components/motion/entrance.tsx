/**
 * Entrance animations that are pure CSS — no client JavaScript, no hydration,
 * no "opacity: 0 until the observer fires" trap.
 *
 * This is deliberate: a landing whose hero is invisible until JS boots is a
 * broken landing. The keyframes live in globals.css (`.rise`), `both` fill mode
 * keeps the final state, and the global `prefers-reduced-motion` rule collapses
 * the duration to ~0 so the same markup is instantly static.
 */

import type { CSSProperties, ReactNode } from "react";

type RevealProps = {
  children: ReactNode;
  /** Seconds of delay, converted to an inline custom property. */
  delay?: number;
  className?: string;
  as?: "div" | "section" | "li" | "span" | "header" | "article";
};

export function Reveal({ children, delay = 0, className, as = "div" }: RevealProps) {
  const Tag = as;
  const style = { "--rise-delay": `${Math.round(delay * 1000)}ms` } as CSSProperties;
  return (
    <Tag className={`rise ${className ?? ""}`} style={style}>
      {children}
    </Tag>
  );
}

/** Same entrance; the name exists so callers can express intent. */
export function RevealOnScroll(props: RevealProps) {
  return <Reveal {...props} />;
}

/**
 * Staggered group: each direct child rises with an increasing CSS delay driven by
 * `nth-child`, so the staggering needs no JS either.
 */
export function Stagger({
  children,
  className,
  stagger = 0.07,
}: {
  children: ReactNode;
  className?: string;
  stagger?: number;
}) {
  const style = { "--stagger-step": `${Math.round(stagger * 1000)}ms` } as CSSProperties;
  return (
    <div className={`stagger ${className ?? ""}`} style={style}>
      {children}
    </div>
  );
}

export function StaggerItem({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`stagger-item rise ${className ?? ""}`}>{children}</div>;
}
