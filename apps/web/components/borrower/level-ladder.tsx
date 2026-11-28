"use client";

/**
 * "Tu camino de niveles" — Carmen's level ladder (spec 011 §4 A).
 *
 * Mounted inside her "negocio" tab only: the salary persona stays a screen-only
 * roadmap and never shows a ladder she cannot have.
 *
 * What this surface promises, in her words:
 *  - the level and the cap are the ones the program gave her, and every figure
 *    that is a pilot design value says `Valores de diseño`;
 *  - the counters are her own record, never a score and never a projection;
 *  - a paused or blocked line says so without softening, because a lock she
 *    cannot see is worse than a lock she can.
 *
 * Zero technical vocabulary: no keys, no network names, no proofs. The words
 * live in `lib/borrower-copy.ts`, which the copy gate checks.
 */

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import {
  LEVEL_BADGE_LOCKED,
  LEVEL_BADGE_PAUSED,
  LEVEL_COUNTERS_UNAVAILABLE,
  LEVEL_COUNTER_CLOSED,
  LEVEL_COUNTER_DELIVERIES,
  LEVEL_COUNTER_DISPUTES,
  LEVEL_COUNTER_LATE,
  LEVEL_COUNTER_ON_TIME,
  LEVEL_DESIGN_TAG,
  LEVEL_DISCLOSURE,
  LEVEL_LADDER_SUBTITLE,
  LEVEL_LADDER_TITLE,
  LEVEL_RULE_DROP,
  LEVEL_RULE_FREEZE,
  LEVEL_RULE_UP,
  LEVEL_RUNG_ONE,
  LEVEL_RUNG_THREE,
  LEVEL_RUNG_TOP,
  LEVEL_RUNG_TOP_NOTE,
  LEVEL_RUNG_TWO,
} from "../../lib/borrower-copy";
import { formatUsdc } from "../../lib/chain/format";
import type { BorrowerProfileView } from "../../lib/chain/types";
import { DYNAMIC_ENABLED } from "../../lib/dynamic/event-bus";
import { EASE } from "../../lib/motion/tokens";
import { AnimatedAmount } from "../dynamic/animated-amount";
import styles from "./level-ladder.module.css";

const EASE_CURVE: [number, number, number, number] = [EASE[0], EASE[1], EASE[2], EASE[3]];

/** The level-up beat: hairline connector first, then the new cap settles. */
const LEVEL_UP = { connectorMs: 440, settleMs: 760 } as const;

/** The pilot's design caps for the three named rungs (never a market figure). */
const DESIGN_CAPS: Record<number, string> = {
  1: "100000000",
  2: "250000000",
  3: "500000000",
};

const RUNGS = [
  { level: 1, state: LEVEL_RUNG_ONE },
  { level: 2, state: LEVEL_RUNG_TWO },
  { level: 3, state: LEVEL_RUNG_THREE },
] as const;

function rungTone(level: number, rungLevel: number): "done" | "active" | "locked" {
  if (rungLevel < level) return "done";
  if (rungLevel === level) return "active";
  return "locked";
}

export function LevelLadder({ profile }: { profile: BorrowerProfileView }) {
  const counters = profile.counters ?? null;
  const level = Math.max(0, Math.min(5, profile.level));
  const paused = Boolean(counters?.frozen) && !counters?.locked;
  const locked = Boolean(counters?.locked);

  const reduced = useReducedMotion() || !DYNAMIC_ENABLED;
  const levelUp = profile.levelUp;
  /** Only a corroborated transition earns the micro-motion (spec 011 §5.3). */
  const levelUpActive = Boolean(levelUp && levelUp.toLevel > levelUp.fromLevel) && !reduced;
  const [settled, setSettled] = useState(!levelUpActive);

  useEffect(() => {
    if (!levelUpActive) {
      setSettled(true);
      return;
    }
    const timer = window.setTimeout(() => setSettled(true), LEVEL_UP.connectorMs);
    return () => window.clearTimeout(timer);
  }, [levelUpActive]);

  /** The active rung shows the cap the program actually set; the rest, design values. */
  function capLabel(rungLevel: number): string {
    if (rungLevel === level) return formatUsdc(profile.limitBaseUnits);
    const design = DESIGN_CAPS[rungLevel];
    return design ? formatUsdc(design) : "—";
  }

  return (
    <section className={styles.ladder} aria-labelledby="camino-niveles">
      <div className={styles.head}>
        <h3 className={styles.title} id="camino-niveles">
          {LEVEL_LADDER_TITLE}
        </h3>
        <span className="pill">
          Nivel {level} · Tope {formatUsdc(profile.limitBaseUnits)}
        </span>
      </div>
      <p className={styles.subtitle}>{LEVEL_LADDER_SUBTITLE}</p>

      <div className={styles.pillRow}>
        <span className="pill">{LEVEL_DESIGN_TAG}</span>
        {locked ? (
          <span className={styles.badge} data-tone="alert">
            {LEVEL_BADGE_LOCKED}
          </span>
        ) : null}
        {paused ? (
          <span className={styles.badge} data-tone="warn">
            {LEVEL_BADGE_PAUSED}
          </span>
        ) : null}
      </div>

      <ul className={styles.rungs}>
        {RUNGS.map((rung) => {
          const tone = rungTone(level, rung.level);
          const isLevelUpTarget = Boolean(levelUpActive && levelUp && rung.level === levelUp.toLevel);
          const previousCap =
            levelUp && DESIGN_CAPS[levelUp.fromLevel]
              ? DESIGN_CAPS[levelUp.fromLevel]
              : profile.limitBaseUnits;
          return (
            <li className={styles.rung} data-state={tone} key={rung.level}>
              {isLevelUpTarget && !settled ? (
                <motion.svg
                  className={styles.connector}
                  viewBox="0 0 4 22"
                  aria-hidden="true"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: LEVEL_UP.connectorMs / 1000, ease: EASE_CURVE }}
                >
                  <motion.line
                    x1="2"
                    y1="0"
                    x2="2"
                    y2="22"
                    className={styles.connectorLine}
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: LEVEL_UP.connectorMs / 1000, ease: EASE_CURVE }}
                  />
                </motion.svg>
              ) : (
                <span className={styles.dot} aria-hidden="true" />
              )}
              <div>
                <div className={styles.rungName}>
                  <strong>Nivel {rung.level}</strong>
                  <span className={styles.rungCap}>
                    {isLevelUpTarget ? (
                      <>
                        Tope <AnimatedAmount baseUnits={settled ? profile.limitBaseUnits : previousCap} />
                      </>
                    ) : (
                      <>Tope {capLabel(rung.level)}</>
                    )}
                  </span>
                  {rung.level !== level ? (
                    <span className={styles.rungTag}>{LEVEL_DESIGN_TAG}</span>
                  ) : null}
                </div>
                <span className={styles.rungState}>{rung.state}</span>
              </div>
            </li>
          );
        })}
        <li className={`${styles.rung} ${styles.rungWide}`} data-state={level > 3 ? "active" : "undefined"}>
          <span className={styles.dot} aria-hidden="true" />
          <div>
            <div className={styles.rungName}>
              <strong>Niveles 4 y 5</strong>
              <span className={styles.rungCap}>Tope {LEVEL_RUNG_TOP}</span>
            </div>
            <span className={styles.rungState}>{LEVEL_RUNG_TOP_NOTE}</span>
          </div>
        </li>
      </ul>

      {counters ? (
        <ul className={styles.counters}>
          <li className={styles.counter}>
            <span>{LEVEL_COUNTER_CLOSED}</span>
            <span className={styles.counterValue}>{counters.closedPacts}</span>
          </li>
          <li className={styles.counter}>
            <span>{LEVEL_COUNTER_ON_TIME}</span>
            <span className={styles.counterValue}>{counters.onTimePayments}</span>
          </li>
          <li className={styles.counter}>
            <span>{LEVEL_COUNTER_DELIVERIES}</span>
            <span className={styles.counterValue}>{counters.confirmedDeliveries}</span>
          </li>
          <li className={styles.counter} data-tone={counters.latePayments > 0 ? "warn" : undefined}>
            <span>{LEVEL_COUNTER_LATE}</span>
            <span className={styles.counterValue}>{counters.latePayments}</span>
          </li>
          <li className={styles.counter} data-tone={counters.disputesLost > 0 ? "alert" : undefined}>
            <span>{LEVEL_COUNTER_DISPUTES}</span>
            <span className={styles.counterValue}>{counters.disputesLost}</span>
          </li>
        </ul>
      ) : (
        <p className={styles.subtitle}>{LEVEL_COUNTERS_UNAVAILABLE}</p>
      )}

      <ul className={styles.rules}>
        <li className={styles.rule}>{LEVEL_RULE_UP}</li>
        <li className={styles.rule}>{LEVEL_RULE_FREEZE}</li>
        <li className={styles.rule}>{LEVEL_RULE_DROP}</li>
      </ul>

      <p className={styles.disclosure}>{LEVEL_DISCLOSURE}</p>
    </section>
  );
}
