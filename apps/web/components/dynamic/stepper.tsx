"use client";

/**
 * D5 — stepper transitions (spec 009 §3 D5).
 *
 * Same markup and classes as the borrower timeline it replaces, so the look does
 * not move: the only additions are motion. The active dot carries a shared
 * `layoutId` and therefore slides between stops; a completed connector fills with
 * `scaleY`; a completed step draws its check with `pathLength`.
 *
 * A downgrade (a Pact that turns amber or blocked) swaps state with no draw
 * animation: green is a state that was reached, never a decoration for a change
 * that went backwards.
 */

import { motion, useReducedMotion } from "motion/react";
import borrowerStyles from "../borrower/borrower.module.css";
import { DYNAMIC_ENABLED } from "../../lib/dynamic/event-bus";
import { DURATION, EASE } from "../../lib/motion/tokens";
import styles from "./dynamic.module.css";

type Props = {
  steps: readonly string[];
  /** Index of the current step. */
  current: number;
  /** A dispute or a freeze: the current step is amber, never green. */
  blocked?: boolean;
  /** One line of plain-language detail per step; empty string hides it. */
  detail?: (step: string) => string;
  ariaLabel?: string;
};

function CheckMark({ draw }: { draw: boolean }) {
  return (
    <svg className={styles.stepCheck} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <motion.path
        d="M3 8.6 L6.4 12 L13 4.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={draw ? { pathLength: 0 } : false}
        animate={{ pathLength: 1 }}
        transition={{ duration: DURATION.base, ease: [...EASE] }}
      />
    </svg>
  );
}

export function Stepper({ steps, current, blocked = false, detail, ariaLabel }: Props) {
  // The kill switch renders the pre-009 stepper: same markup, no shared-layout
  // slide, no connector fill, no drawn check.
  const reduced = useReducedMotion() || !DYNAMIC_ENABLED;

  return (
    <ol className={borrowerStyles.timeline} aria-label={ariaLabel}>
      {steps.map((step, index) => {
        const state =
          index < current ? "done" : index === current ? (blocked ? "blocked" : "current") : "todo";
        const detailText = detail?.(step) ?? "";
        const isLast = index === steps.length - 1;

        return (
          <li
            key={step}
            className={borrowerStyles.timelineItem}
            data-state={state}
            aria-current={index === current ? "step" : undefined}
          >
            {index < current && !isLast && !reduced ? (
              <motion.span
                className={styles.connectorFill}
                aria-hidden="true"
                style={{ top: 40, bottom: -4 }}
                initial={{ scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{ duration: DURATION.slow, ease: [...EASE] }}
              />
            ) : null}

            {index === current && !reduced ? (
              <motion.span
                className={borrowerStyles.dot}
                aria-hidden="true"
                layoutId="pact-stepper-dot"
                transition={{ duration: DURATION.base, ease: [...EASE] }}
              >
                {index + 1}
                <span className={borrowerStyles.pulse} />
              </motion.span>
            ) : (
              <span className={borrowerStyles.dot} aria-hidden="true">
                {index < current ? <CheckMark draw={!reduced} /> : index + 1}
                {state === "current" && !reduced ? <span className={borrowerStyles.pulse} /> : null}
              </span>
            )}

            <div>
              <div className={borrowerStyles.stageTitle}>
                {step}
                {index === current ? <span className="tiny muted"> · aquí estás</span> : null}
              </div>
              {detailText ? <div className={borrowerStyles.stageDetail}>{detailText}</div> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
