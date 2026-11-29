"use client";

/**
 * Intro motion — a 1.35 s custody rail on the landing (spec 011 §5).
 *
 * The whole product claim is "your money is somewhere specific, and you can
 * check it", so the first thing a visitor sees is one packet moving through the
 * four stops: `Fondeado · En custodia · Proveedor · Pagado`. No logo mark, no
 * gradient, no glow, no confetti: a 1 px rail, one flat brass packet, and four
 * words.
 *
 * Rules this file obeys, because they are what keeps it a brand moment instead of
 * a splash screen:
 *  - it renders over already-painted server HTML, so a slow or disabled script
 *    still leaves a complete page underneath;
 *  - only `transform`, `opacity` and SVG `pathLength` animate, and the overlay is
 *    gone after 1,350 ms;
 *  - once per browser session, with `?intro=1` to replay it on camera;
 *  - any click, tap or key skips it in ~120 ms, and `Saltar` is always visible;
 *  - `prefers-reduced-motion: reduce` or `NEXT_PUBLIC_FIAPACT_DYNAMIC=off` renders
 *    nothing at all;
 *  - it is mounted on `/` only, never on `/borrower/**`.
 *
 * Zero borrower jargon: this tree is scanned by `scripts/check-copy.mjs`.
 */

import { motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { FiapactLogo, FiapactMark } from "../brand/fiapact-logo";
import { DYNAMIC_ENABLED } from "../../lib/dynamic/event-bus";
import { DURATION, EASE } from "../../lib/motion/tokens";
import styles from "./dynamic.module.css";

const SEEN_KEY = "fiapact.intro.seen";

/** Timeline, in milliseconds (spec 011 §5.2). */
const TIMELINE = {
  railDraw: 120,
  packetStart: 120,
  packetEnd: 780,
  wordmarkStart: 760,
  taglineStart: 840,
  holdEnd: 1120,
  exitEnd: 1350,
  skipExit: 120,
} as const;

const EASE_CURVE: [number, number, number, number] = [EASE[0], EASE[1], EASE[2], EASE[3]];

/** The four custody stops, in the visitor's language. */
const STOPS = ["Fondeado", "En custodia", "Proveedor", "Pagado"] as const;

/** Rail geometry inside `viewBox="0 0 320 24"`. */
const RAIL = {
  y: 12,
  startX: 10,
  endX: 310,
  /** Centres of the four stops. */
  stops: [10, 110, 210, 310],
  packetWidth: 10,
  packetHeight: 4,
} as const;

type Stage = "idle" | "playing" | "leaving" | "done";

export function IntroMotion() {
  const reduced = useReducedMotion();
  const [stage, setStage] = useState<Stage>("idle");
  const [reached, setReached] = useState(false);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    if (!DYNAMIC_ENABLED || reduced) return;

    const params = new URLSearchParams(window.location.search);
    const forced = params.get("intro") === "1";
    let seen = false;
    try {
      seen = window.sessionStorage.getItem(SEEN_KEY) === "1";
    } catch {
      seen = false;
    }
    if (seen && !forced) return;

    setStage("playing");

    const schedule = (fn: () => void, ms: number) => {
      timers.current.push(window.setTimeout(fn, ms));
    };

    schedule(() => setReached(true), TIMELINE.wordmarkStart);
    schedule(() => setStage("leaving"), TIMELINE.holdEnd);
    schedule(() => {
      try {
        window.sessionStorage.setItem(SEEN_KEY, "1");
      } catch {
        // Private mode: it plays again next time; harmless.
      }
      setStage("done");
    }, TIMELINE.exitEnd);

    return () => {
      for (const timer of timers.current) window.clearTimeout(timer);
      timers.current = [];
    };
  }, [reduced]);

  /** Any click, tap or key ends it in ~120 ms; `Saltar` calls the same path. */
  const dismiss = useCallback(() => {
    for (const timer of timers.current) window.clearTimeout(timer);
    timers.current = [];
    try {
      window.sessionStorage.setItem(SEEN_KEY, "1");
    } catch {
      // Private mode: nothing to remember.
    }
    setStage("leaving");
    timers.current.push(window.setTimeout(() => setStage("done"), TIMELINE.skipExit));
  }, []);

  useEffect(() => {
    if (stage !== "playing") return;

    function onPointer() {
      dismiss();
    }

    function onKey() {
      // Any key, including Escape, Space and Enter: nothing here traps a visitor.
      dismiss();
    }

    window.addEventListener("pointerdown", onPointer, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [stage, dismiss]);

  if (!DYNAMIC_ENABLED || reduced) return null;
  if (stage === "idle" || stage === "done") return null;

  const leaving = stage === "leaving";

  return (
    <motion.div
      className={styles.intro}
      aria-hidden={leaving ? "true" : undefined}
      role="presentation"
      initial={{ opacity: 1 }}
      animate={{ opacity: leaving ? 0 : 1 }}
      transition={{ duration: leaving ? 0.23 : 0, ease: EASE_CURVE }}
      style={{ pointerEvents: leaving ? "none" : "auto" }}
    >
      <button
        type="button"
        className={styles.introSkip}
        aria-label="Saltar presentación"
        onClick={dismiss}
      >
        Saltar
      </button>

      <div className={styles.introBody}>
        <motion.div
          initial={{ scale: 0.72, rotate: -180, opacity: 0 }}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          transition={{ duration: 0.65, ease: EASE_CURVE }}
          style={{ marginBottom: "8px" }}
        >
          <FiapactMark size={64} animated spinOnMount />
        </motion.div>

        <svg
          className={styles.introRail}
          viewBox={`0 0 320 ${RAIL.packetHeight + RAIL.y + 8}`}
          role="img"
          aria-label="El dinero pasa de fondeado a pagado, en custodia del programa."
        >
          <motion.line
            x1={RAIL.startX}
            y1={RAIL.y}
            x2={RAIL.endX}
            y2={RAIL.y}
            className={styles.introRailLine}
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: TIMELINE.railDraw / 1000, ease: EASE_CURVE }}
          />
          {RAIL.stops.map((x, index) => (
            <circle
              key={x}
              cx={x}
              cy={RAIL.y}
              r={index === RAIL.stops.length - 1 && reached ? 4 : 3}
              className={
                index === RAIL.stops.length - 1 && reached
                  ? styles.introStopPaid
                  : styles.introStop
              }
            />
          ))}
          <motion.rect
            x={RAIL.stops[0] - RAIL.packetWidth / 2}
            y={RAIL.y - RAIL.packetHeight / 2}
            width={RAIL.packetWidth}
            height={RAIL.packetHeight}
            className={styles.introPacket}
            initial={{ x: 0 }}
            animate={{ x: RAIL.endX - RAIL.stops[0] }}
            transition={{
              delay: TIMELINE.packetStart / 1000,
              duration: (TIMELINE.packetEnd - TIMELINE.packetStart) / 1000,
              ease: EASE_CURVE,
            }}
          />
        </svg>

        <div className={styles.introStops} aria-hidden="true">
          {STOPS.map((stop, index) => (
            <motion.span
              key={stop}
              className={index === STOPS.length - 1 && reached ? styles.introStopLabelPaid : styles.introStopLabel}
              initial={{ opacity: 0.35 }}
              animate={{ opacity: 1 }}
              transition={{
                delay: (TIMELINE.packetStart + index * 220) / 1000,
                duration: DURATION.fast,
                ease: EASE_CURVE,
              }}
            >
              {stop}
            </motion.span>
          ))}
        </div>

        <motion.div
          className={styles.introWordmark}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            delay: TIMELINE.wordmarkStart / 1000,
            duration: DURATION.base,
            ease: EASE_CURVE,
          }}
        >
          <FiapactLogo size={32} animated={false} />
        </motion.div>

        <motion.p
          className={styles.introTagline}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{
            delay: TIMELINE.taglineStart / 1000,
            duration: DURATION.base,
            ease: EASE_CURVE,
          }}
        >
          El fiado que se paga solo.
        </motion.p>
      </div>
    </motion.div>
  );
}
