"use client";

/**
 * Borrower micro-interaction kit.
 *
 * Four primitives, one job each, all of them transform/opacity only and all of
 * them inert when the OS asks for reduced motion:
 *
 *  - `Meter`        an honest progress rail (scaleX, never a width tween).
 *  - `ValueSwap`    money and counts settle instead of popping on change.
 *  - `Panel`        the tab/step content crossfades in place.
 *  - `QuantityStepper` a 44px-touch quantity control with an editable middle.
 */

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { CSSProperties, ReactNode } from "react";
import styles from "./borrower.module.css";

/**
 * Local motion constants on purpose: the shared motion module is owned by
 * another lane and is being rewritten while this lane ships. The curve and
 * durations match the house tokens (settle, don't bounce).
 */
const SETTLE = [0.22, 1, 0.36, 1] as const;
const FAST = 0.16;
const BASE = 0.28;

type Tone = "signal" | "ok" | "warn" | "alert";

export function Meter({
  value,
  tone = "signal",
  label,
  hint,
  meta,
}: {
  /** 0..1 ratio; values outside the range are clamped. */
  value: number;
  tone?: Tone;
  label: string;
  hint?: string;
  meta?: string;
}) {
  const ratio = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  return (
    <div className={styles.meter}>
      <div
        className={styles.meterTrack}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(ratio * 100)}
        aria-valuetext={meta}
      >
        <span
          className={styles.meterFill}
          data-tone={tone}
          style={{ "--fill": ratio } as CSSProperties}
        />
      </div>
      {meta || hint ? (
        <div className={styles.meterMeta}>
          {meta ? <span>{meta}</span> : <span />}
          {hint ? <span>{hint}</span> : null}
        </div>
      ) : null}
    </div>
  );
}

export function ValueSwap({
  value,
  children,
  className,
}: {
  /** Identity of the displayed value; a change triggers the settle. */
  value: string;
  children: ReactNode;
  className?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <span style={{ display: "inline-grid", lineHeight: 1.1 }}>
      <AnimatePresence initial={false} mode="wait">
        <motion.span
          key={value}
          className={className}
          initial={reduced ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
          transition={{ duration: reduced ? 0 : FAST, ease: SETTLE }}
          style={{ display: "inline-block", fontVariantNumeric: "tabular-nums" }}
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

export function Panel({
  activeKey,
  id,
  labelledBy,
  className,
  children,
}: {
  activeKey: string;
  id?: string;
  labelledBy?: string;
  className?: string;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  return (
    <AnimatePresence initial={false} mode="wait">
      <motion.div
        key={activeKey}
        id={id}
        role="tabpanel"
        aria-labelledby={labelledBy}
        className={className}
        initial={reduced ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={reduced ? { opacity: 0 } : { opacity: 0, y: -10 }}
        transition={{ duration: reduced ? 0 : BASE, ease: SETTLE }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

export function QuantityStepper({
  id,
  value,
  onChange,
  min = 1,
  max,
  disabled = false,
  unitLabel,
  inputLabel,
}: {
  id: string;
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
  /** Plural noun announced by the buttons ("unidades"). */
  unitLabel: string;
  /** Accessible name for the editable middle field. */
  inputLabel: string;
}) {
  const lower = Math.max(1, min);
  const upper = typeof max === "number" ? Math.max(lower, max) : undefined;

  function clamp(next: number) {
    const withFloor = Math.max(lower, Number.isFinite(next) ? Math.trunc(next) : lower);
    return upper === undefined ? withFloor : Math.min(upper, withFloor);
  }

  return (
    <div className={styles.stepperControl} role="group" aria-label={`Cantidad en ${unitLabel}`}>
      <button
        type="button"
        className={`ghost ${styles.stepBtn}`}
        onClick={() => onChange(clamp(value - 1))}
        disabled={disabled || value <= lower}
        aria-label={`Quitar una unidad de ${unitLabel}`}
      >
        −
      </button>
      <input
        id={id}
        className={styles.qtyInput}
        type="number"
        inputMode="numeric"
        min={lower}
        max={upper}
        step={1}
        value={value}
        disabled={disabled}
        aria-label={inputLabel}
        onChange={(event) => {
          const parsed = Number.parseInt(event.target.value, 10);
          onChange(Number.isFinite(parsed) ? parsed : lower);
        }}
        onBlur={() => onChange(clamp(value))}
      />
      <button
        type="button"
        className={`ghost ${styles.stepBtn}`}
        onClick={() => onChange(clamp(value + 1))}
        disabled={disabled || (upper !== undefined && value >= upper)}
        aria-label={`Agregar una unidad de ${unitLabel}`}
      >
        +
      </button>
    </div>
  );
}
