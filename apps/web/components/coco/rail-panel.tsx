/**
 * The reusable edge-rail panel (spec 008 §7.2, §8.2; product constraint
 * 2026-11-28).
 *
 * This is the unit that gets embedded in Fiapact's own screens — `/borrower/
 * checkout`, `/borrower/pact`, `/supplier`, `/funder` — so the customer and the
 * merchant never leave the product. It is pure presentation: it receives a
 * projected intent plus slots, knows nothing about adapters, bridge detection or
 * vendor clients, and never prints a raw beneficiary value, an account address
 * or a signature.
 *
 * The same component renders the internal harness routes, which is why the
 * harness cannot drift away from what Fiapact actually ships.
 */

import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./coco.module.css";
import { formatBusinessDate } from "../../lib/chain/format";
import { KIND_LABEL, STATE_LABEL, formatUsdAmount, isSimulatedState } from "./view-model";
import type { CocoIntentPreview } from "./view-model";

export function IntentStatePill({ intent }: { intent: CocoIntentPreview }) {
  const sim = isSimulatedState(intent.state);
  const tone = sim ? "pill pill-ok" : intent.state === "quoted" ? "pill pill-accent" : "pill";
  return (
    <span className={`${tone} ${styles.simBadge}`}>
      {STATE_LABEL[intent.state]}
      {sim ? " · sin dinero real" : ""}
    </span>
  );
}

export type CocoRailPanelProps = {
  intent: CocoIntentPreview;
  /** Heading override; defaults to the label of the intent kind. */
  title?: string;
  /** What the payment is for, in approved plain Spanish. */
  context?: ReactNode;
  /** Masked destination slot; omit for the legs that have none. */
  beneficiary?: ReactNode;
  /** The action slot: a simulated action, a disabled state, or an explanation. */
  action?: ReactNode;
  /** Extra body between the amounts and the action (e.g. the indicative quote). */
  children?: ReactNode;
  /** Keep the public-trail link. Fiapact screens keep it; a modal may drop it. */
  trailLink?: boolean;
};

export function CocoRailPanel({
  intent,
  title,
  context,
  beneficiary,
  action,
  children,
  trailLink = true,
}: CocoRailPanelProps) {
  const headingId = `rail-${intent.intentId}`;
  return (
    <section className={styles.card} aria-labelledby={headingId}>
      <div className={styles.cardHead}>
        <h2 className={styles.cardTitle} id={headingId}>
          {title ?? KIND_LABEL[intent.kind]}
        </h2>
        <IntentStatePill intent={intent} />
      </div>

      <span className={styles.fieldLabel}>Monto en dólares de prueba</span>
      <span className={styles.amount}>{formatUsdAmount(intent.amountUsdBaseUnits)}</span>

      <dl className={styles.rows}>
        <div className={styles.row}>
          <dt>Referencia</dt>
          <dd>{intent.opaqueReference}</dd>
        </div>
        <div className={styles.row}>
          <dt>Día del movimiento</dt>
          <dd>{formatBusinessDate(intent.caracasDate)}</dd>
        </div>
      </dl>

      {context || beneficiary || children ? (
        <div className={styles.stack} style={{ marginTop: "var(--space-4)" }}>
          {context}
          {beneficiary}
          {children}
        </div>
      ) : null}

      {action ? <div style={{ marginTop: "var(--space-4)" }}>{action}</div> : null}

      {trailLink ? (
        <p className={styles.noteText} style={{ marginTop: "var(--space-3)" }}>
          <Link href="/audit">Ver el registro público de este pedido</Link>
        </p>
      ) : null}
    </section>
  );
}
