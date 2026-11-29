/**
 * /borrower — profile and level (spec 004 §3.1 B1, spec 006 H2).
 *
 * Nothing on this page reads the fixture directly: the profile comes from
 * `ChainAdapter.getBorrowerProfile()`, so live mode shows the real level, and a
 * level-up notice appears only when a corroborated transition exists. The
 * screen-only roadmap card is product copy, explicitly not an account.
 */

import Link from "next/link";
import { ProfileTabs } from "./profile-tabs";
import { getChainAdapter } from "../../lib/chain/adapter";
import { formatUsdc } from "../../lib/chain/format";
import { PILOT_MODE } from "../../lib/honesty-labels";

export const metadata = {
  title: "Mi perfil — Fiapact",
};

export default async function BorrowerProfilePage() {
  const adapter = getChainAdapter();
  const [profile, screenOnly] = await Promise.all([
    adapter.getBorrowerProfile(),
    adapter.getScreenOnlyPreview(),
  ]);

  return (
    <>
      <section className="pwa-hero-card" aria-label="Resumen rápido de tu cuenta">
        <div className="pwa-hero-top">
          <span className="pwa-hero-badge">{`Nivel ${profile.level} · Activo`}</span>
          <span className="pwa-hero-sub">{`${profile.businessLabel} · ${PILOT_MODE}`}</span>
        </div>

        <p className="pwa-hero-amount">{formatUsdc(profile.limitBaseUnits)}</p>
        <p className="pwa-hero-caption">
          Hola, {profile.label}. Tu tope para pedir mercancía directa al proveedor; se devuelve solo
          con tus ventas.
        </p>

        <div className="pwa-hero-stats">
          <div className="pwa-hero-stat">
            <span className="pwa-hero-stat-label">Pagado con ventas</span>
            <span className="pwa-hero-stat-value" data-tone="mint">
              {formatUsdc(profile.repaidBaseUnits)}
            </span>
          </div>
          <div className="pwa-hero-stat">
            <span className="pwa-hero-stat-label">Pendiente por devolver</span>
            <span className="pwa-hero-stat-value" data-tone="cyan">
              {formatUsdc(profile.outstandingBaseUnits)}
            </span>
          </div>
          <div className="pwa-hero-stat">
            <span className="pwa-hero-stat-label">Estado del negocio</span>
            <span className="pwa-hero-stat-value">
              {profile.verified ? "Verificado" : "En revisión"}
            </span>
          </div>
        </div>

        <div className="pwa-hero-actions">
          <Link className="pwa-hero-btn pwa-hero-btn-primary" href="/borrower/catalog">
            Pedir mercancía
          </Link>
          <Link className="pwa-hero-btn pwa-hero-btn-secondary" href="/borrower/pact">
            Ver mi Pact
          </Link>
          <Link className="pwa-hero-btn pwa-hero-btn-secondary" href="/borrower/checkout">
            Cobrar venta
          </Link>
          <Link className="pwa-hero-btn pwa-hero-btn-secondary" href="/borrower/daily-close">
            Cierre del día
          </Link>
        </div>
      </section>

      <ProfileTabs profile={profile} screenOnly={screenOnly} />
    </>
  );
}
