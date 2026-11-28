/**
 * Borrower shell for /borrower/* (spec 004 §1 resolution #3, §5.2).
 *
 * Hard rule: this subtree never shows technical vocabulary. The top bar says
 * only "MODO PILOTO · DEVNET" (the configured cluster, nothing else); no
 * endpoint, no addresses, no identifiers, no signature and no link. Every label
 * here is plain Venezuelan Spanish for a cheap Android in daylight.
 *
 * Navigation is owned by the borrower lane: same links in the header from 861px
 * up, a fixed six-tab bar with 48px targets below that, and the page reserves
 * the bottom space so no control is ever hidden behind it.
 *
 * The tab bar is a sibling of the header, never a child: `.site-header` sets a
 * `backdrop-filter`, which makes it the containing block of any `position: fixed`
 * descendant. Mounted inside, the bar would be pinned under the header instead of
 * to the bottom of the viewport.
 */

import Link from "next/link";
import { BorrowerBottomNav, BorrowerInlineNav } from "../../components/borrower/nav";
import styles from "../../components/borrower/borrower.module.css";
import { getConfig } from "../../lib/chain/cluster";
import { clusterChip } from "../../lib/honesty-labels";

export default function BorrowerLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>
      <div className="demo-bar" role="status" aria-label="Modo de la demostración">
        <strong>MODO PILOTO</strong>
        <span aria-hidden="true">·</span>
        <span>{clusterChip(getConfig().cluster)}</span>
        <span className="demo-bar-spacer" />
        <span>Carmen · Bodega Carmen (persona ficticia)</span>
      </div>

      <header className="site-header">
        <div className="site-header-inner">
          <Link className="wordmark" href="/borrower">
            Fiapact
          </Link>
          <span className="wordmark-sub">El fiado que se paga solo</span>
          <BorrowerInlineNav />
        </div>
      </header>

      <main id="contenido" className={`page ${styles.pageWithNav}`}>
        {children}
      </main>

      <BorrowerBottomNav />

      <footer className="site-footer">
        <div className="site-footer-inner">
          <span>
            Los montos de esta pantalla son dólares digitales de prueba. No es dinero real.
          </span>
          <span>Persona y negocio ficticios del piloto.</span>
          <span>
            <Link href="/audit">Ver el registro público</Link>
          </span>
        </div>
      </footer>
    </>
  );
}
