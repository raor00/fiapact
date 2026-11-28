"use client";

/**
 * D6 — an amount that settles instead of popping (spec 009 §3 D6).
 *
 * Counts between the previous and the new value over 400 ms, then shows the
 * final figure. While it counts, the moving span is `aria-hidden` and an
 * `sr-only` twin holds the final value, so a screen reader never reads a number
 * that is only an interpolation. With reduced motion the new value is applied at
 * once — the number still changes, it just does not travel.
 *
 * Display only: the tween divides nothing and decides nothing. Money stays an
 * integer base-unit string everywhere else (lib/chain/format.ts).
 */

import { animate, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { formatUsdc } from "../../lib/chain/format";
import { DYNAMIC_ENABLED } from "../../lib/dynamic/event-bus";
import { DURATION, EASE } from "../../lib/motion/tokens";
import styles from "./dynamic.module.css";

type Props = {
  /** USDC base units as a decimal string. */
  baseUnits: string;
  className?: string;
  /** Defaults to `formatUsdc`; counters pass a plain-integer formatter. */
  format?: (value: string) => string;
};

export function AnimatedAmount({ baseUnits, className, format = formatUsdc }: Props) {
  const reduced = useReducedMotion() || !DYNAMIC_ENABLED;
  const previous = useRef(baseUnits);
  const [shown, setShown] = useState(baseUnits);

  useEffect(() => {
    const from = previous.current;
    previous.current = baseUnits;
    if (from === baseUnits) return;

    const fromValue = Number(from);
    const toValue = Number(baseUnits);
    if (reduced || !Number.isFinite(fromValue) || !Number.isFinite(toValue)) {
      setShown(baseUnits);
      return;
    }

    const controls = animate(fromValue, toValue, {
      duration: DURATION.slow,
      ease: [...EASE],
      onUpdate: (value) => setShown(String(Math.round(value))),
    });
    return () => controls.stop();
  }, [baseUnits, reduced]);

  const tweening = shown !== baseUnits;
  const text = format(shown);
  const final = format(baseUnits);

  if (!tweening) {
    return (
      <span className={`${styles.amount} ${className ?? ""}`}>{final}</span>
    );
  }

  return (
    <>
      <span className={`${styles.amount} ${className ?? ""}`} aria-hidden="true">
        {text}
      </span>
      <span className={styles.srOnly}>{final}</span>
    </>
  );
}

/** Plain integer counter (`on_hand`, released deliveries) with the same settle. */
export function AnimatedCount({ value, className }: { value: number; className?: string }) {
  return (
    <AnimatedAmount
      baseUnits={String(value)}
      className={className}
      format={(raw) => String(Number(raw))}
    />
  );
}
