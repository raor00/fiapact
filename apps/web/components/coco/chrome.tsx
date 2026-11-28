/**
 * Chrome for the /coco surface (spec 008 §3.1 #4, §8.2).
 *
 * Server components with no hooks: the pilot bar, the mandatory footer
 * disclosure and the badge that accompanies every simulated result. They exist
 * so no screen can forget one, and so the shell has exactly one copy source.
 */

import styles from "./coco.module.css";
import { PILOT_BADGE, PILOT_FOOTER_DISCLOSURE, SIMULATED_RECEIPT_BADGE } from "./copy";

/** Top bar. The literal is owned by the rail copy module, not retyped here. */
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

/** Badge that must accompany a simulated result (spec 008 §3.1 #4). */
export function SimulationBadge() {
  return (
    <span className={`pill pill-accent ${styles.simBadge}`} role="status">
      {SIMULATED_RECEIPT_BADGE}
    </span>
  );
}

/** Compact pilot badge for cards that show a provisional number. */
export function PilotBadge({ children }: { children: React.ReactNode }) {
  return <span className="pill">{children}</span>;
}
