"use client";

/**
 * D4 — the custody release moment (spec 009 §3 D4).
 *
 * Plays only when the bus carries `EscrowReleased` or `OrderRefunded` observed
 * after this strip mounted. An event that arrived before the strip existed is
 * never replayed: the audit page owns history, this is a live cue.
 *
 * Timeline (total ≈1.2 s): one pulse on the vault, a packet down the rail, the
 * two amounts swap, then the stage label settles — green for a release, amber for
 * a refund. A refund is never green: nothing was delivered.
 *
 * Reduced motion: no packet, no tween; the end state appears at once with a
 * short highlight, so the change is still visible.
 */

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { EASE } from "../../lib/motion/tokens";
import { useLatestUiEvent } from "../../lib/dynamic/use-ui-events";
import { AnimatedAmount } from "./animated-amount";
import styles from "./dynamic.module.css";

type Props = {
  /** Amount that sits in custody right now. */
  amountBaseUnits: string;
  vaultLabel?: string;
  receiverLabel?: string;
  refundLabel?: string;
  /** Borrower variant: shorter labels, no supplier jargon. */
  borrower?: boolean;
};

type Variant = "release" | "refund";

export function CustodyReleaseStrip({
  amountBaseUnits,
  vaultLabel = "En custodia",
  receiverLabel = "Distribuidora Aurora",
  refundLabel = "Fondeador",
  borrower = false,
}: Props) {
  const reduced = useReducedMotion();
  const event = useLatestUiEvent(["EscrowReleased", "OrderRefunded"]);
  const mountedAt = useRef(Date.now());
  const [variant, setVariant] = useState<Variant>("release");
  const [moving, setMoving] = useState(false);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    if (!event || event.at < mountedAt.current) return;
    setVariant(event.name === "OrderRefunded" ? "refund" : "release");
    setMoving(true);
    setSettled(false);
    const settle = setTimeout(() => {
      setMoving(false);
      setSettled(true);
    }, reduced ? 0 : 700);
    return () => clearTimeout(settle);
    // Re-run only for a new event id: this is a one-shot cue.
  }, [event?.id, reduced]);

  const vaultNow = settled ? "0" : amountBaseUnits;
  const receiverNow = settled ? amountBaseUnits : "0";
  const showsRefund = variant === "refund";

  return (
    <div className={styles.releaseStrip} data-variant={showsRefund ? "refund" : "release"}>
      <div className={styles.releaseNode}>
        <span className={styles.releaseNodeLabel}>{vaultLabel}</span>
        <motion.span
          className={styles.releaseNodeAmount}
          animate={moving && !reduced ? { scale: [1, 1.02, 1] } : { scale: 1 }}
          transition={{ duration: 0.4, ease: [...EASE] }}
        >
          <AnimatedAmount baseUnits={vaultNow} />
        </motion.span>
      </div>

      <svg className={styles.releaseRail} viewBox="0 0 12 48" preserveAspectRatio="none" aria-hidden="true">
        <line x1="6" y1="2" x2="6" y2="46" className={styles.releaseTrack} />
        <AnimatePresence>
          {moving && !reduced ? (
            <motion.rect
              key={`${event?.id ?? "none"}-packet`}
              x="3"
              width="6"
              height="8"
              rx="3"
              fill={showsRefund ? "var(--warn)" : "var(--signal)"}
              initial={{ y: showsRefund ? 38 : 2 }}
              animate={{ y: showsRefund ? 2 : 38 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.6, ease: [...EASE], delay: 0.1 }}
            />
          ) : null}
        </AnimatePresence>
      </svg>

      <div className={styles.releaseNode}>
        <span className={styles.releaseNodeLabel}>
          {showsRefund ? refundLabel : receiverLabel}
        </span>
        <span className={styles.releaseNodeAmount}>
          <AnimatedAmount baseUnits={receiverNow} />
        </span>
      </div>

      {settled ? (
        <p className={styles.releaseCaption}>
          {showsRefund
            ? borrower
              ? "Reembolsado · el dinero volvió a quien lo fondeó"
              : "Reembolsado · devuelto al fondeador"
            : borrower
              ? "Pagado al proveedor"
              : "Liberado · pagado al proveedor"}
        </p>
      ) : null}
    </div>
  );
}
