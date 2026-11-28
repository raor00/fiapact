/**
 * Simulated rail action (spec 008 §3.1 #4, §5.2, §6, §10 layer 2).
 *
 * Two buttons, two honest steps, and no settlement claim:
 *
 *  1. The CTA takes the leg to `simulated_processing` and reveals the receipt the
 *     pilot is allowed to show: `Simulado en piloto · En proceso`, the simulated
 *     rail references, and the non-PII activity note a live leg would preview.
 *  2. Only an explicit second click *by a person* closes the demo as
 *     `simulated_reconciled`. The receipt keeps saying that no real bolívares
 *     moved, and `finalized` stays false: a demonstration never becomes a settled
 *     payment.
 *
 * It calls nothing: no rail adapter, no vendor client, no network. The step names
 * mirror the domain states one to one, so a screen cannot invent a third one.
 *
 * Accessibility: both actions are 44px buttons, the receipt is announced through
 * `aria-live` and receives focus when it appears, and the enter animation is the
 * only motion (inert under `prefers-reduced-motion`).
 */

"use client";

import { useEffect, useRef, useState } from "react";
import { ReconciledBadge, SimulationBadge } from "./chrome";
import styles from "./coco.module.css";
import {
  PROCESSING_NOTE,
  QUOTE_DISCLAIMER,
  RECONCILE_CTA,
  RECONCILE_STEP_NOTE,
  SIMULATED_RECONCILED_TITLE,
} from "./copy";

export type ReceiptRow = { label: string; value: string };

/** The two domain steps this component can show, plus the closed initial state. */
type Phase = "idle" | "simulated_processing" | "simulated_reconciled";

export function SimulatedAction({
  cta,
  receiptTitle,
  rows,
  activityNote,
  activityLabel = "Vista previa del aviso en Coco",
  blockedReason,
  blockLabel,
  testDataNote,
  reconcileLabel = RECONCILE_CTA,
  reconcileNote = RECONCILE_STEP_NOTE,
  processingNote = PROCESSING_NOTE,
  reconciledTitle = SIMULATED_RECONCILED_TITLE,
}: {
  cta: string;
  receiptTitle: string;
  rows: ReceiptRow[];
  /** Non-PII note text; previewed only, never sent while the rail is simulated. */
  activityNote: string;
  activityLabel?: string;
  /** When present the action is disabled and this sentence explains why. */
  blockedReason?: string;
  /** Optional caption above the blocked sentence. */
  blockLabel?: string;
  /** Extra line under the receipt, e.g. the indicative quote disclaimer. */
  testDataNote?: string;
  /** Label of the explicit pilot reconciliation step. */
  reconcileLabel?: string;
  /** What the reconciliation step means; it never claims a real payment. */
  reconcileNote?: string;
  /** Sentence shown while the leg is only in process. */
  processingNote?: string;
  /** Receipt heading after the explicit step. */
  reconciledTitle?: string;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const receiptRef = useRef<HTMLDivElement | null>(null);
  const blocked = Boolean(blockedReason);
  const open = phase !== "idle";

  useEffect(() => {
    if (open && receiptRef.current) receiptRef.current.focus();
  }, [open]);

  return (
    <div>
      <div className={styles.actions}>
        <button
          type="button"
          className={`button accent ${styles.cta}`}
          onClick={() => setPhase("simulated_processing")}
          disabled={blocked || open}
          aria-describedby={blocked ? "coco-bloqueo" : undefined}
        >
          {cta}
        </button>
        {blocked && blockedReason ? (
          <p className={styles.blocked} id="coco-bloqueo">
            {blockLabel ? <strong>{blockLabel} </strong> : null}
            {blockedReason}
          </p>
        ) : null}
      </div>

      <div aria-live="polite">
        {open ? (
          <div className={styles.receipt} ref={receiptRef} tabIndex={-1}>
            <div className={styles.receiptHead}>
              <h3 className={styles.receiptTitle}>
                {phase === "simulated_reconciled" ? reconciledTitle : receiptTitle}
              </h3>
            </div>

            {phase === "simulated_reconciled" ? <ReconciledBadge /> : <SimulationBadge />}

            <dl className={styles.receiptRows}>
              {rows.map((row) => (
                <div className={styles.receiptRow} key={row.label}>
                  <dt>{row.label}</dt>
                  <dd>{row.value}</dd>
                </div>
              ))}
            </dl>

            <div>
              <span className={styles.fieldLabel}>{activityLabel}</span>
              <p className={styles.noteText}>{activityNote}</p>
            </div>

            {phase === "simulated_reconciled" ? (
              <p className={styles.noteText}>{reconcileNote}</p>
            ) : (
              <>
                <p className={styles.noteText}>{processingNote}</p>
                <p className={styles.noteText}>{reconcileNote}</p>
              </>
            )}

            {testDataNote ? <p className={styles.noteText}>{testDataNote}</p> : null}

            <div className={styles.actions}>
              {phase === "simulated_processing" ? (
                <button
                  type="button"
                  className="button accent"
                  onClick={() => setPhase("simulated_reconciled")}
                >
                  {reconcileLabel}
                </button>
              ) : null}
              <button type="button" className="button ghost" onClick={() => setPhase("idle")}>
                Volver a la vista previa
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** Indicative bolívar line. Always rendered next to the disclaimer, never alone. */
export function IndicativeQuote({ amount, hidden = false }: { amount: string; hidden?: boolean }) {
  if (hidden) return null;
  return (
    <div>
      <span className={styles.fieldLabel}>Referencia en bolívares</span>
      <span className={styles.amountSmall}>{amount}</span>
      <p className={styles.noteText} style={{ marginTop: 4 }}>
        {QUOTE_DISCLAIMER}
      </p>
    </div>
  );
}
