/**
 * Shared chrome for the ops routes: the demo bar (cluster truth), the sticky
 * role header, the provenance line and the footer disclosure.
 *
 * The borrower routes keep their own shell: that subtree must render zero
 * technical vocabulary, so nothing here is imported from it except the nav.
 */

import Link from "next/link";
import { HeaderLoginButton } from "./auth/login-button";
import { FiapactLogo } from "./brand/fiapact-logo";
import { NavLinks } from "./nav-links";
import { RoleHopper } from "./dynamic/role-hopper";
import { ProvenanceBar } from "./provenance-bar";
import { getConfig } from "../lib/chain/cluster";
import type { ClusterName } from "../lib/chain/types";
import { clusterChip } from "../lib/honesty-labels";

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
      <span aria-hidden="true">/</span>
      <span>{clusterChip(cluster)}</span>
      <span className="demo-bar-spacer" />
      <span>{mode === "fixture" ? "fixture · sin lectura de clúster" : "en vivo"}</span>
      <span className="mono" title={rpcUrl}>
        {rpcUrl.replace(/^https?:\/\//, "")}
      </span>
      <span className="mono" title="Program ID">
        {programId.slice(0, 6)}…{programId.slice(-4)}
      </span>
    </div>
  );
}

const OPS_LINKS: { href: string; label: string }[] = [
  { href: "/#como-funciona", label: "Cómo funciona" },
  { href: "/profile", label: "Verificar" },
  { href: "/audit", label: "Auditoría" },
];

export function OpsHeader({
  subtitle,
  cluster,
}: {
  subtitle: string;
  cluster?: ClusterName;
}) {
  return (
    <header className="site-header site-header-floating">
      <div className="site-header-inner site-header-floating-inner">
        <Link className="wordmark" href="/" aria-label="Fiapact — Inicio">
          <FiapactLogo size={32} inverted animated />
        </Link>
        {cluster ? (
          <span className="header-cluster-pill" title={subtitle}>
            <span className="header-cluster-dot" aria-hidden="true" />
            Solana {clusterChip(cluster)}
          </span>
        ) : (
          <span className="wordmark-sub">{subtitle}</span>
        )}
        <NavLinks links={OPS_LINKS} label="Secciones del piloto" />
        <HeaderLoginButton />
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
        <span className="mono">spec 004 · demo experience</span>
      </div>
    </footer>
  );
}

/**
 * Server shell used by every ops route. Reading the cluster config here keeps the
 * demo bar truthful on every page without prop drilling.
 */
export function OpsShell({
  children,
  subtitle,
  showProvenance = true,
}: {
  children: React.ReactNode;
  subtitle: string;
  /** The landing puts the provenance note near the footer instead. */
  showProvenance?: boolean;
}) {
  const config = getConfig();
  return (
    <>
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>
      <OpsHeader subtitle={subtitle} cluster={config.cluster} />
      <main id="contenido" className="page">
        {showProvenance ? <ProvenanceBar /> : null}
        {children}
      </main>
      <SiteFooter mode={config.mode} />
      {/* Presenter aid only: renders nothing unless `?director=1` is set. Never
          mounted in the borrower layout, which stays isolated and jargon-free. */}
      <RoleHopper />
    </>
  );
}
