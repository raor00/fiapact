"use client";

/**
 * Interactive motion primitives (client).
 *
 * Entrances are CSS-only and live in components/motion/entrance.tsx: the page must
 * be readable before — and without — hydration. What stays here needs pointer
 * state: the press affordance and the custody rail's travelling packet.
 *
 * Everything animates transform, opacity or SVG geometry inside its own viewBox,
 * and everything opts out through `useReducedMotion`: the OS setting wins.
 */

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { useState } from "react";
import { PRESS_SPRING, RAIL_PACKET, RAIL_STOP_PERCENT } from "../../lib/motion/tokens";

/**
 * Entrance primitives are CSS-only (see ./entrance.tsx), but they are re-exported
 * here because other lanes already import `Reveal`, `Stagger` and `StaggerItem`
 * from this module. Treat that path as the stable public surface.
 */
export { Reveal, RevealOnScroll, Stagger, StaggerItem } from "./entrance";

/**
 * Press affordance for cards and CTAs: a two-pixel lift on hover, a barely-there
 * scale on tap. The point is weight, not spectacle.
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
      transition={PRESS_SPRING}
    >
      {children}
    </motion.div>
  );
}

export type RailStop = {
  stage: string;
  move: string;
  amount: string | null;
  detail?: string;
};

/**
 * CapitalRail — the signature visual: money moving through program custody.
 *
 * Vertical on purpose: five stages, each with its amount on one readable line, so
 * no label is truncated in a narrow hero column. The track and the travelling
 * packet are one small SVG pinned to the left gutter, so the packet can never
 * shift a sibling; every row is a real button, so pointer and keyboard both move
 * the highlight. With reduced motion the packet parks and the rows stand alone.
 */
export function CapitalRail({ stops, caption }: { stops: RailStop[]; caption?: string }) {
  const reduced = useReducedMotion();
  const [active, setActive] = useState(stops.length - 1);

  return (
    <div className="rail" role="group" aria-label="Rastro del dinero en custodia">
      <svg className="rail-svg" viewBox="0 0 6 100" preserveAspectRatio="none" aria-hidden="true">
        <line x1="3" y1="0" x2="3" y2="100" className="rail-track" />
        {!reduced ? (
          <motion.rect
            className="rail-packet rail-packet-anim"
            x="1"
            width="4"
            height="10"
            rx="2"
            initial={{ y: 0 }}
            animate={{ y: [...RAIL_PACKET.y] }}
            transition={{
              duration: RAIL_PACKET.duration,
              times: [...RAIL_PACKET.times],
              ease: "linear",
              repeat: Infinity,
              repeatDelay: RAIL_PACKET.repeatDelay,
            }}
          />
        ) : (
          <rect
            className="rail-packet rail-packet-static"
            x="1"
            width="4"
            height="10"
            rx="2"
            y={RAIL_STOP_PERCENT[0]}
          />
        )}
      </svg>

      <ol className="rail-stops">
        {stops.map((stop, index) => (
          <li key={stop.stage} className="rail-stop" data-active={index === active ? "true" : "false"}>
            <button
              type="button"
              className="rail-stop-button"
              onMouseEnter={() => setActive(index)}
              onFocus={() => setActive(index)}
              onClick={() => setActive(index)}
              aria-pressed={index === active}
            >
              <span className="rail-gutter" aria-hidden="true">
                <span className="rail-dot" />
                <span className="rail-index">{String(index + 1).padStart(2, "0")}</span>
              </span>
              <span className="rail-text">
                <span className="rail-stage">{stop.stage}</span>
                <span className="rail-move">{stop.move}</span>
              </span>
              <span className="rail-amount">{stop.amount ?? "—"}</span>
            </button>
          </li>
        ))}
      </ol>

      {caption ? <p className="rail-caption">{caption}</p> : null}
    </div>
  );
}
