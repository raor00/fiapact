/**
 * Simulated rail action (spec 008 §3.1 #4, §6.1 #5, §11 layer 2).
 *
 * One button, one honest result. It calls nothing: no rail adapter, no vendor
 * client, no network. Pressing it reveals the receipt the pilot is allowed to
 * show, always carrying the simulation badge and the non-PII activity note that
 * a live leg would preview before writing it.
 *
 * Accessibility: the action is a 44px button, the receipt is announced through
 * `aria-live` and receives focus when it appears, and the enter animation is the
 * only motion (inert under `prefers-reduced-motion`).
 */

"use client";

import { useEffect, useRef, useState } from "react";
import { SimulationBadge } from "./chrome";
import styles from "./coco.module.css";
import { QUOTE_DISCLAIMER } from "./copy";

export type ReceiptRow = { label: string; value: string };

export function SimulatedAction({
  cta,
  receiptTitle,
  rows,
  activityNote,
  activityLabel = "Vista previa del aviso en Coco",
  blockedReason,
  blockLabel,
  testDataNote,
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
}) {
  const [done, setDone] = useState(false);
  const receiptRef = useRef<HTMLDivElement | null>(null);
  const blocked = Boolean(blockedReason);

  useEffect(() => {
    if (done && receiptRef.current) receiptRef.current.focus();
  }, [done]);

  return (
    <div>
      <div className={styles.actions}>
        <button
          type="button"
          className={`button accent ${styles.cta}`}
          onClick={() => setDone(true)}
          disabled={blocked || done}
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
        {done ? (
          <div className={styles.receipt} ref={receiptRef} tabIndex={-1}>
            <div className={styles.receiptHead}>
              <h3 className={styles.receiptTitle}>{receiptTitle}</h3>
            </div>
            <SimulationBadge />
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
            {testDataNote ? <p className={styles.noteText}>{testDataNote}</p> : null}
            <div>
              <button type="button" className="button ghost" onClick={() => setDone(false)}>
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
