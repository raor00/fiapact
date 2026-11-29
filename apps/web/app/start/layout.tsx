/**
 * Isolated shell for `/start` (spec 015 §6).
 *
 * The landing lane owns `/`, the borrower lane owns `/borrower/*`: this route
 * gets its own chrome so neither of them has to change for the guided entry.
 * What it renders, and nothing more:
 *
 *  - the mode strip, which is the configured cluster plus the pilot label — the
 *    same truth the borrower shell shows, never an endpoint or an identifier;
 *  - the wordmark and one way into the borrower app;
 *  - the mandatory disclosure, forced to stay readable at 320px.
 *
 * Zero technical vocabulary: no cluster URL, no program id, no signature.
 */

import Link from "next/link";
import { FiapactLogo } from "../../components/brand/fiapact-logo";
import { StartInstallButton } from "../../components/start/start-flow";
import styles from "../../components/start/start.module.css";
import { getConfig } from "../../lib/chain/cluster";
import { clusterChip, PILOT_MODE } from "../../lib/honesty-labels";

export default function StartLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>

      {/* A plain strip, never `role="status"`: it holds the install button, and an
          interactive control inside a live region is announced as if it were
          state. Pilot mode and cluster are static text, so nothing here needs to
          be live; the button announces itself when it gets focus. */}
      <div className={styles.statusBar}>
        <strong>{PILOT_MODE.toUpperCase()}</strong>
        <span aria-hidden="true">·</span>
        <span className={styles.statusMode}>{clusterChip(getConfig().cluster)}</span>
        <span className={styles.statusSpacer} />
        <StartInstallButton />
      </div>

      <header className={styles.header}>
        <Link className="wordmark" href="/" aria-label="Fiapact — Inicio">
          <FiapactLogo size={28} />
        </Link>
        <span className={styles.statusSpacer} />
        <Link className={styles.headerLink} href="/">
          Inicio
        </Link>
        <Link className={styles.headerLink} href="/borrower">
          Ir a Carmen
        </Link>
      </header>

      <main id="contenido" className={styles.main}>
        {children}
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <span>
            Los montos de esta pantalla son dólares digitales de prueba. No es dinero real.
          </span>
          <span>Personas y comercios ficticios del piloto · sin datos personales.</span>
          <span className={styles.footerLinks}>
            <Link href="/audit">Ver el registro público</Link>
            <Link href="/borrower">Seguir con Carmen</Link>
          </span>
        </div>
      </footer>
    </>
  );
}
