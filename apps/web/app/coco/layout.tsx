/**
 * /coco shell — the Fiapact surface inside the Coco mobile app (spec 008 §3.1, §8.2).
 *
 * Two rules this file exists to enforce:
 *
 *  1. Provenance is not optional. Every screen below this layout carries the
 *     pilot bar at the top and the mandatory disclosure at the bottom, so a
 *     simulated bolívar payout can never be read as a real one.
 *  2. No operations chrome, no route map, no technical vocabulary. This is a
 *     borrowed phone-first surface for a cheap Android in daylight: wordmark,
 *     one subtitle, four destinations, the content, the disclosure.
 */

import Link from "next/link";
import type { Metadata, Viewport } from "next";
import { CocoDisclaimer, CocoPilotBar } from "../../components/coco/chrome";
import { CocoBottomNav, CocoNavDesktop } from "../../components/coco/nav";
import styles from "../../components/coco/coco.module.css";

export const metadata: Metadata = {
  title: {
    default: "Fiapact en Coco · vista previa del piloto",
    template: "%s · Fiapact en Coco",
  },
  description:
    "Vista previa móvil de Fiapact dentro de Coco: pago móvil simulado, datos de prueba, personas y negocios ficticios.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0a0a0a",
};

export default function CocoLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.shell}>
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>

      <CocoPilotBar />

      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link className={styles.wordmark} href="/coco">
            Fiapact
          </Link>
          <span className={styles.wordmarkSub}>vista previa en Coco</span>
          <CocoNavDesktop />
        </div>
      </header>

      <main id="contenido" className={styles.main}>
        {children}
      </main>

      <footer className="site-footer">
        <div className="site-footer-inner">
          <CocoDisclaimer />
          <span>
            <Link href="/borrower">Ir a la vista completa de Carmen</Link>
          </span>
        </div>
      </footer>

      <CocoBottomNav />
    </div>
  );
}
