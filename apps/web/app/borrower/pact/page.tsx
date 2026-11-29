/**
 * /borrower/pact — delivery custody and confirmation (spec 004 §3.1 B3).
 */

import Link from "next/link";
import { LevelUpDialog } from "../../../components/dynamic/level-up-dialog";
import { MoneyTrailDock } from "../../../components/dynamic/money-trail-dock";
import { getChainAdapter } from "../../../lib/chain/adapter";
import type { PactDetail } from "../../../lib/chain/types";
import { PactPanel } from "./pact-panel";

export const metadata = {
  title: "Mi Pact y entrega — Fiapact",
};

type BorrowerPactPageProps = {
  searchParams?: Promise<{ stage?: string }>;
};

/**
 * Fixture-only preview hook (spec 012 §3.2, shot 03). `?stage=shipped` renders
 * the fixture Pact's order as shipped so the M1 delivery-confirmation dialog is
 * genuinely triggerable for captures and for the live demo. It is ignored in
 * live mode and for any other value, so the route keeps its real state for
 * anyone reading the cluster. Only the order state changes; the amounts stay the
 * ones the adapter returned.
 */
function previewShippedDelivery(
  detail: PactDetail | null,
  stage: string | undefined,
): PactDetail | null {
  if (!detail || stage !== "shipped" || detail.fixture !== true || !detail.order) return detail;
  return {
    ...detail,
    summary: { ...detail.summary, state: "Funded", orderState: "Shipped" },
    order: { ...detail.order, state: "Shipped", releasedByConfirmation: false },
    releasedToSupplierBaseUnits: "0",
  };
}

export default async function BorrowerPactPage({ searchParams }: BorrowerPactPageProps) {
  const stage = (await searchParams)?.stage;
  const adapter = getChainAdapter();
  const [pacts, nowUnix, profile, listings] = await Promise.all([
    adapter.listPacts(),
    adapter.now(),
    adapter.getBorrowerProfile(),
    adapter.listListings(),
  ]);
  const active =
    pacts.find((pact) => ["Repaying", "SupplierPaid", "Funded", "Frozen"].includes(pact.state)) ??
    pacts[0];
  const detail = previewShippedDelivery(active ? await adapter.getPact(active.pactRef) : null, stage);

  // Borrower dock (spec 009 D3): three plain stops, never a reference or a link.
  const orderState = detail?.order?.state;
  const dockStep =
    orderState === "Released" ? 2 : orderState === "Shipped" ? 1 : orderState ? 0 : -1;
  const borrowerStops: { label: string; state: "done" | "current" | "pending" }[] = [
    {
      label: "Guardado para tu pedido",
      state: dockStep > 0 ? "done" : dockStep === 0 ? "current" : "pending",
    },
    {
      label: "Enviado",
      state: dockStep > 1 ? "done" : dockStep === 1 ? "current" : "pending",
    },
    {
      label: "Pagado al proveedor",
      state: dockStep >= 2 ? "done" : "pending",
    },
  ];
  const dockStageLabel =
    dockStep >= 2 ? "Pagado al proveedor" : dockStep === 1 ? "Enviado" : "En custodia";

  if (!detail) {
    return (
      <section className="card" aria-labelledby="sin-pact">
        <h1 id="sin-pact" style={{ fontSize: "var(--step-2)" }}>
          Todavía no tienes un Pact activo
        </h1>
        <p>
          Cuando pidas algo del catálogo, el pedido aparece aquí con su estado, sus plazos y lo que
          falta por devolver.
        </p>
        <Link className="button" href="/borrower/catalog">
          Comprar para vender
        </Link>
      </section>
    );
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Tu Pact y entrega</h1>
          <p>
            Así va tu pedido, paso por paso. Tú confirmas cuando lo tengas en la mano; hasta
            entonces el dinero no se mueve.
          </p>
        </div>
      </div>

      <PactPanel
        detail={detail}
        nowUnix={nowUnix}
        supplierLabel={detail.summary.supplierLabel}
        itemNoun={
          listings.find((listing) => listing.listingRef === detail.order?.listingRef)?.itemNoun ??
          "unidades"
        }
        levelUp={profile.levelUp}
      />

      <LevelUpDialog levelUp={profile.levelUp} />

      <MoneyTrailDock
        variant="borrower"
        stageLabel={dockStageLabel}
        amountBaseUnits={detail.summary.amountBaseUnits}
        borrowerStops={borrowerStops}
        simulated={detail.fixture}
      />
    </>
  );
}
