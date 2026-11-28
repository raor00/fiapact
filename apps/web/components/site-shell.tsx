/**
 * Shared chrome for every non-borrower route: the ops demo bar (cluster truth),
 * the role navigation and the footer disclosure.
 *
 * The borrower routes deliberately do NOT use this header: they get their own
 * shell with zero cluster/technical words (spec 004 §1 resolution #3).
 */

import Link from "next/link";
import type { ClusterName } from "../lib/chain/types";
import { getConfig } from "../lib/chain/cluster";

export function OpsDemoBar({
  cluster,
  rpcUrl,
  mode,
  programId,
}: {
  cluster: ClusterName;
  rpcUrl: string;
  mode: "fixture" | "live";
  programId: string;
}) {
  return (
    <div className="demo-bar" role="status" aria-label="Estado de la demostración">
      <strong>PILOTO MVP</strong>
      <span aria-hidden="true">·</span>
      <span>{cluster === "localnet" ? "LOCALNET" : "DEVNET"}</span>
      <span aria-hidden="true">·</span>
      <span>DATOS DE PRUEBA</span>
      <span className="demo-bar-spacer" />
      <span>
        {mode === "fixture" ? "Fixture (sin cadena)" : "En vivo"} · {rpcUrl}
      </span>
      <span className="mono" title="Program ID">
        {programId.slice(0, 6)}…{programId.slice(-4)}
      </span>
    </div>
  );
}

const OPS_LINKS: { href: string; label: string }[] = [
  { href: "/funder", label: "Fondeador" },
  { href: "/supplier", label: "Proveedor" },
  { href: "/officer", label: "Oficial" },
  { href: "/audit", label: "Auditoría" },
  { href: "/borrower", label: "Vista Carmen" },
];

export function OpsHeader({ subtitle }: { subtitle: string }) {
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link className="wordmark" href="/">
          Fiapact
        </Link>
        <span className="wordmark-sub">{subtitle}</span>
        <nav className="site-nav" aria-label="Secciones del piloto">
          {OPS_LINKS.map((link) => (
            <Link key={link.href} href={link.href}>
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter({ mode }: { mode: "fixture" | "live" }) {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <span>
          Piloto Fiapact · personas y comercios ficticios · montos en dólares digitales de prueba.
        </span>
        <span>
          {mode === "fixture"
            ? "Vista fixture: ninguna cifra de esta pantalla salió de un clúster."
            : "Vista en vivo del clúster configurado."}
        </span>
        <span>Sin datos personales en cadena.</span>
      </div>
    </footer>
  );
}

/**
 * Server shell used by every ops route. Reading the cluster config here keeps
 * the demo bar truthful on every page without prop drilling.
 */
export function OpsShell({
  children,
  subtitle,
}: {
  children: React.ReactNode;
  subtitle: string;
}) {
  const config = getConfig();
  return (
    <>
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>
      <OpsDemoBar
        cluster={config.cluster}
        rpcUrl={config.rpcUrl}
        mode={config.mode}
        programId={config.programId}
      />
      <OpsHeader subtitle={subtitle} />
      <main id="contenido" className="page">
        {children}
      </main>
      <SiteFooter mode={config.mode} />
    </>
  );
}
