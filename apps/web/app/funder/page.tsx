/**
 * /funder — available Pacts (spec 004 §3.2 W2, §4.3; reconciled with spec 006 H2).
 *
 * Named Pacts only: borrower kind, level, supplier with KYB badge, the exact
 * SKU line, and the escrow funding action. The borrower label, the screen-only
 * card and the explorer target all come from the adapter, so live mode never
 * shows a fixture persona or a slug that cannot resolve on a cluster.
 *
 * Reading order is a funding decision: how much capital is being asked for, what
 * protects it, which Pact, and only then the button.
 */

import Link from "next/link";
import { MoneyTrailDock } from "../../components/dynamic/money-trail-dock";
import { Dynamics, FunderBoard } from "../../components/funder/funder-board";
import { PactCard, type FunderCardData } from "../../components/funder/pact-card";
import { OpsShell } from "../../components/site-shell";
import { getChainAdapter } from "../../lib/chain/adapter";
import { explorerAddressUrl } from "../../lib/chain/explorer";
import { getConfig } from "../../lib/chain/cluster";
import { formatUsdc } from "../../lib/chain/format";
import { CATALOG_SUBTITLE } from "../../lib/borrower-copy";
import type { PactDetail } from "../../lib/chain/types";import s from "../../components/audit/observatory.module.css";

export const metadata = {
  title: "Pacts disponibles — Fiapact",
};

function sumBaseUnits(values: string[]): string {
  return values
    .reduce((total, value) => {
      try {
        return total + BigInt(value || "0");
      } catch {
        return total;
      }
    }, 0n)
    .toString();
}

/** Dock stage label from the facts the page already read (spec 009 D3). */
function dockStage(detail: PactDetail): string {
  const order = detail.order;
  if (order?.state === "Released") return "Liberado";
  if (order?.state === "Refunded") return "Reembolsado";
  if (order?.state === "Disputed") return "En disputa";
  if (order?.state === "Shipped") return "Enviado";
  if (order?.state === "Escrowed") return "En custodia";
  if (detail.fundedAtUnix) return "Fondeado";
  return "Sin fondear";
}

export default async function FunderPage() {
  const adapter = getChainAdapter();
  const config = getConfig();
  const [pacts, supplier, cluster, borrower, screenOnly, funder, listings] = await Promise.all([
    adapter.listPacts(),
    adapter.getSupplier(),
    adapter.getClusterInfo(),
    adapter.getBorrowerProfile(),
    adapter.getScreenOnlyPreview(),
    adapter.getFunderProfile(),
    adapter.listListings(),
  ]);

  const listable = pacts.filter((pact) => pact.state === "Listed");
  const details = await Promise.all(listable.map((pact) => adapter.getPact(pact.pactRef)));

  const cards: FunderCardData[] = listable.map((pact, index) => {
    const detail = details[index];
    const listing = listings.find((item) => item.sku === pact.sku);
    const accountRef = detail?.order?.accountRef ?? listing?.accountRef ?? "";
    return {
      pactRef: pact.pactRef,
      state: pact.state,
      borrowerLabel: pact.borrowerLabel,
      level: pact.level,
      sku: pact.sku,
      itemTitle: listing?.title ?? pact.sku,
      qty: pact.qty,
      unitPriceBaseUnits: pact.unitPriceBaseUnits,
      amountBaseUnits: pact.amountBaseUnits,
      limitBaseUnits: pact.limitBaseUnits,
      supplierLabel: pact.supplierLabel,
      supplierKyb: supplier.kybVerified,
      supplierStatus: supplier.status,
      supplierReleased: supplier.ordersReleased,
      supplierRefundedNotShipped: supplier.ordersRefundedNotShipped,
      listingExplorerHref: accountRef
        ? explorerAddressUrl(accountRef, cluster.cluster, cluster.rpcUrl)
        : null,
    };
  });

  const requested = sumBaseUnits(cards.map((card) => card.amountBaseUnits));
  const levels = cards.map((card) => card.level);
  const levelSpan =
    levels.length === 0
      ? "—"
      : Math.min(...levels) === Math.max(...levels)
        ? `nivel ${levels[0]}`
        : `niveles ${Math.min(...levels)}–${Math.max(...levels)}`;

  const dockDetail: PactDetail | null = details.find((detail) => detail !== null) ?? null;
  const dockStops =
    dockDetail?.trail.map((leg) => ({
      stage: leg.stage,
      move: `${leg.from} → ${leg.to}`,
      amount: leg.amountBaseUnits ? formatUsdc(leg.amountBaseUnits) : null,
      detail: leg.detail,
    })) ?? [];

  return (
    <OpsShell subtitle="Fondeador · Pacts disponibles">
      <div className="page-head">
        <div>
          <h1>Pacts disponibles</h1>
          <p>
            Un Pact por comercio, con nombre y apellido. Ves qué se compra, a quién se le paga y
            cuánto falta. Nunca una bolsa común.
          </p>
        </div>
        <div className="stack">
          <span className="pill pill-ok">{borrower.label} · verificado · screening simulado</span>
          <span className="pill">{CATALOG_SUBTITLE}</span>
          <span className="pill">Dólares digitales de prueba</span>
        </div>
      </div>

      <FunderBoard
        requestedBaseUnits={requested}
        listedCount={cards.length}
        levelSpan={levelSpan}
        supplierLabel={supplier.supplierLabel}
        supplierKyb={supplier.kybVerified}
        supplierReleased={supplier.ordersReleased}
        funderLabel={funder.label}
        funderKyc={funder.kycVerified}
        mode={config.mode}
      />

      {cards.length === 0 ? (
        <div className={s.empty} role="status">
          <p className={s.emptyTitle}>Nada que fondear en este momento</p>
          <p className={s.emptyBody}>
            Cuando el oficial confirme los términos de un pedido, el Pact aparece aquí con su línea
            exacta y su proveedor. El tablero no muestra un Pact en borrador como si estuviera
            disponible.
          </p>
          <Link className="button ghost" href="/portfolio">
            Ver mis Pacts fondeados
          </Link>
        </div>
      ) : (
        <div style={{ marginTop: "var(--space-5)" }}>
          <Dynamics>
            {cards.map((card) => (
              <PactCard key={card.pactRef} pact={card} />
            ))}
          </Dynamics>
        </div>
      )}

      <section className={s.frame} style={{ marginTop: "var(--space-5)" }} aria-labelledby="andreina">
        <div className={s.frameBody}>
          <div className={s.panelHead}>
            <div>
              <p className={s.panelKicker}>Hoja de ruta · no fondeable</p>
              <h2 id="andreina">{screenOnly.label} · persona con salario</h2>
            </div>
            <span className="pill pill-accent">Solo pantalla</span>
          </div>
          <div className={s.funderGrid}>
            <dl className="kv" style={{ margin: 0 }}>
              <dt>Compra</dt>
              <dd>
                {screenOnly.itemLabel} · {formatUsdc(screenOnly.unitPriceBaseUnits)}
              </dd>
              <dt>Se paga a</dt>
              <dd>{screenOnly.issuerLabel}, directo al instituto</dd>
              <dt>Cuotas</dt>
              <dd>{screenOnly.installmentNote}</dd>
              <dt>Tope del piloto</dt>
              <dd>
                Nivel {screenOnly.level} · {formatUsdc(screenOnly.limitBaseUnits)}
              </dd>
            </dl>
            <div className="stack" style={{ alignContent: "start" }}>
              <p className="notice notice-accent tiny" style={{ margin: 0 }}>
                {screenOnly.banner}
              </p>
              <button type="button" disabled>
                Fondear Pact
              </button>
              <p className="tiny muted" style={{ margin: 0 }}>
                {screenOnly.disabledCaption}
              </p>
            </div>
          </div>
        </div>
      </section>

      {dockDetail ? (
        <MoneyTrailDock
          variant="ops"
          stageLabel={dockStage(dockDetail)}
          amountBaseUnits={dockDetail.summary.amountBaseUnits}
          repaidBaseUnits={dockDetail.repaidBaseUnits}
          outstandingBaseUnits={dockDetail.outstandingBaseUnits}
          stops={dockStops}
          simulated={config.mode === "fixture"}
          openOn="PactFunded"
        />
      ) : null}

      <div className="disclosure">
        {config.mode === "fixture"
          ? "Vista fixture: los Pacts y los montos son datos de prueba etiquetados. Fondear no mueve nada todavía."
          : "Vista en vivo del clúster configurado. Los montos son dólares digitales de prueba."}{" "}
        Personas y comercios ficticios del piloto; nunca se publica una cifra proyectada.
      </div>
    </OpsShell>
  );
}
