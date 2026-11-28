/**
 * Borrower shell for /borrower/* (spec 004 §1 resolution #3, §5.2).
 *
 * Hard rule: this subtree never shows technical vocabulary. The top bar says
 * only "MODO PILOTO · DATOS DE PRUEBA"; no cluster name, no endpoint, no
 * addresses, no identifiers. Every label here is plain Venezuelan Spanish for a
 * cheap Android in daylight.
 */

import Link from "next/link";

const BORROWER_LINKS = [
  { href: "/borrower", label: "Mi perfil" },
  { href: "/borrower/catalog", label: "Comprar para vender" },
  { href: "/borrower/pact", label: "Mi Pact" },
  { href: "/borrower/checkout", label: "Cobrar venta" },
  { href: "/borrower/daily-close", label: "Cierre del día" },
  { href: "/borrower/restock", label: "Reposición" },
];

export default function BorrowerLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>
      <div className="demo-bar" role="status" aria-label="Modo de la demostración">
        <strong>MODO PILOTO</strong>
        <span aria-hidden="true">·</span>
        <span>DATOS DE PRUEBA</span>
        <span className="demo-bar-spacer" />
        <span>Carmen · Bodega Carmen (persona ficticia)</span>
      </div>

      <header className="site-header">
        <div className="site-header-inner">
          <Link className="wordmark" href="/borrower">
            Fiapact
          </Link>
          <span className="wordmark-sub">El fiado que se paga solo</span>
          <nav className="site-nav" aria-label="Secciones de tu cuenta">
            {BORROWER_LINKS.map((link) => (
              <Link key={link.href} href={link.href}>
                {link.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>

      <main id="contenido" className="page">
        {children}
      </main>

      <footer className="site-footer">
        <div className="site-footer-inner">
          <span>
            Los montos de esta pantalla son dólares digitales de prueba. No es dinero real.
          </span>
          <span>Persona y negocio ficticios del piloto; datos de prueba.</span>
          <span>
            <Link href="/audit">Ver el registro público</Link>
          </span>
        </div>
      </footer>
    </>
  );
}
