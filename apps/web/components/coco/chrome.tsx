/**
 * Chrome for the internal Coco harness (spec 008 §3.1 #4, §7).
 *
 * Server components with no hooks: the harness banner, the pilot bar, the
 * mandatory footer disclosure and the badge that accompanies every simulated
 * result. They exist so no screen can forget one, and so the shell has exactly
 * one copy source.
 */

import styles from "./coco.module.css";
import {
  HARNESS_BANNER,
  HARNESS_NOTE,
  PILOT_BADGE,
  PILOT_FOOTER_DISCLOSURE,
  SIMULATED_RECONCILED_BADGE,
  SIMULATED_RECEIPT_BADGE,
} from "./copy";

/** Top bar: this is a test bench, not a product surface. */
export function HarnessBanner() {
  return (
    <div className={styles.harnessBar} role="note" aria-label="Entorno de la pantalla">
      <p className={styles.harnessBarText}>{HARNESS_BANNER}</p>
      <p className={styles.harnessBarNote}>{HARNESS_NOTE}</p>
    </div>
  );
}

/** Pilot bar. The literal is owned by the rail copy module, not retyped here. */
export function CocoPilotBar() {
  return (
    <p className={styles.pilotBar} role="status" aria-label="Modo de la demostración">
      {PILOT_BADGE}
    </p>
  );
}

/** Mandatory disclosure. Rendered on every route by the /coco layout. */
export function CocoDisclaimer() {
  return <span>{PILOT_FOOTER_DISCLOSURE}</span>;
}

/**
 * Badge that must accompany a simulated result (spec 008 §3.1 #4). It says the
 * leg is still in process, so a screenshot cannot read as a completed payment.
 */
export function SimulationBadge() {
  return (
    <span className={`pill pill-accent ${styles.simBadge}`} role="status">
      {SIMULATED_RECEIPT_BADGE}
    </span>
  );
}

/** Badge for the pilot demo after the explicit reconciliation step. */
export function ReconciledBadge() {
  return (
    <span className={`pill pill-ok ${styles.simBadge}`} role="status">
      {SIMULATED_RECONCILED_BADGE}
    </span>
  );
}

/**
 * Compact pilot badge for cards that show a provisional number.
 *
 * It carries a full sentence in places ("Pago Móvil vía Coco · modo piloto
 * simulado"), and the shared `.pill` is `white-space: nowrap`: at 320px that
 * sentence laid out 342px wide and inflated the whole layout viewport. The
 * scoped class lets it wrap instead.
 */
export function PilotBadge({ children }: { children: React.ReactNode }) {
  return <span className={`pill ${styles.pilotBadge}`}>{children}</span>;
}
