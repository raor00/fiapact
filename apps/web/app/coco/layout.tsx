/**
 * /coco shell — the INTERNAL integration harness (spec 008 §3.1, §8.2; product
 * constraint, Rafael 2026-11-28).
 *
 * This subtree is not a product surface and must never read like one. The MVP
 * runs entirely inside Fiapact; the real screens are `/borrower/*`, `/supplier`
 * and `/funder`, and they will embed the same components this harness renders.
 *
 * Three rules this file enforces:
 *
 *  1. Provenance is not optional. The harness banner, the pilot bar and the
 *     mandatory disclosure are rendered on every route below this layout.
 *  2. No product chrome: no distribution story, no "open the app" path. Only
 *     the harness cases and the numbers they show.
 *  3. No technical vocabulary: this is a borrowed phone-first surface for a
 *     cheap Android in daylight.
 */

import Link from "next/link";
import type { Metadata, Viewport } from "next";
import { CocoDisclaimer, CocoPilotBar, HarnessBanner } from "../../components/coco/chrome";
import { CocoBottomNav, CocoNavDesktop } from "../../components/coco/nav";
import styles from "../../components/coco/coco.module.css";

export const metadata: Metadata = {
  title: {
    default: "Harness interno del medio de pago · Fiapact",
    template: "%s · Harness interno · Fiapact",
  },
  description:
    "Entorno interno de pruebas de Fiapact para la integración del medio de pago. No es un producto ni una pantalla aparte: datos de prueba.",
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

      <HarnessBanner />
      <CocoPilotBar />

      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link className={styles.wordmark} href="/coco">
            Fiapact
          </Link>
          <span className={styles.wordmarkSub}>harness interno</span>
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
            <Link href="/borrower">Pantalla real de Fiapact (Carmen)</Link>
          </span>
        </div>
      </footer>

      <CocoBottomNav />
    </div>
  );
}
