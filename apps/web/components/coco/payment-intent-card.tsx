/**
 * Presentational card for one payment intent preview (spec 008 §7.2, §8.2).
 *
 * Pure render: it receives the projected intent and the action node, and knows
 * nothing about adapters, bridge detection or vendor clients. It never prints a
 * raw beneficiary value, an account address or a signature; the correlation to
 * the money spine is a link to the public trail, not a string of characters.
 */

import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./coco.module.css";
import { formatBusinessDate } from "../../lib/chain/format";
import { KIND_LABEL, STATE_LABEL, formatUsdAmount, isSimulatedState } from "./view-model";
import type { CocoIntentPreview } from "./view-model";

export function IntentStatePill({ preview }: { preview: CocoIntentPreview }) {
  const sim = isSimulatedState(preview.state);
  const tone = sim ? "pill pill-ok" : preview.state === "quoted" ? "pill pill-accent" : "pill";
  return (
    <span className={`${tone} ${styles.simBadge}`}>
      {STATE_LABEL[preview.state]}
      {sim ? " · sin dinero real" : ""}
    </span>
  );
}

export function PaymentIntentCard({
  preview,
  children,
  action,
}: {
  preview: CocoIntentPreview;
  /** Extra body between the numbers and the action (e.g. the masked destination). */
  children?: ReactNode;
  /** The action node: a simulated action, a link, or an explanation. */
  action?: ReactNode;
}) {
  return (
    <section className={styles.card} aria-labelledby={`intent-${preview.intentId}`}>
      <div className={styles.cardHead}>
        <h2 className={styles.cardTitle} id={`intent-${preview.intentId}`}>
          {KIND_LABEL[preview.kind]}
        </h2>
        <IntentStatePill preview={preview} />
      </div>

      <span className={styles.fieldLabel}>Monto en dólares de prueba</span>
      <span className={styles.amount}>{formatUsdAmount(preview.amountUsdBaseUnits)}</span>

      <dl className={styles.rows}>
        <div className={styles.row}>
          <dt>Referencia</dt>
          <dd>{preview.opaqueReference}</dd>
        </div>
        <div className={styles.row}>
          <dt>Día del movimiento</dt>
          <dd>{formatBusinessDate(preview.caracasDate)}</dd>
        </div>
      </dl>

      {children ? <div style={{ marginTop: "var(--space-4)" }}>{children}</div> : null}

      {action ? <div style={{ marginTop: "var(--space-4)" }}>{action}</div> : null}

      <p className={styles.noteText} style={{ marginTop: "var(--space-3)" }}>
        <Link href="/audit">Ver el registro público de este pedido</Link>
      </p>
    </section>
  );
}
