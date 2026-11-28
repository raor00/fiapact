/**
 * /pact/[pactId]/trail — the money trail alone, for the recording (spec 009 §6.3).
 *
 * A second window next to Aurora's screen: no site chrome, no navigation,
 * read-only. It keeps the two disclosures the pilot never drops: the cluster
 * badge and the provenance of the dock caption. It reads the adapter on the
 * server like every other screen; nothing here is client-fetched or fabricated.
 */

import { MoneyTrailDock } from "../../../../components/dynamic/money-trail-dock";
import { getChainAdapter } from "../../../../lib/chain/adapter";
import { getConfig } from "../../../../lib/chain/cluster";
import { formatUsdc } from "../../../../lib/chain/format";
import { clusterChip, PILOT_MODE } from "../../../../lib/honesty-labels";

type Props = { params: Promise<{ pactId: string }> };

export const metadata = { title: "Rastro del dinero — Fiapact" };

export default async function PactTrailPage({ params }: Props) {
  const { pactId } = await params;
  const adapter = getChainAdapter();
  const detail = await adapter.getPact(pactId);
  const config = getConfig();

  if (!detail) {
    return (
      <main style={{ padding: "var(--space-5)" }}>
        <h1 style={{ fontSize: "var(--step-1)" }}>No encontramos este Pact</h1>
        <p className="tiny muted">Revisa el enlace o vuelve a la pantalla principal.</p>
      </main>
    );
  }

  const order = detail.order;
  const stageLabel =
    order?.state === "Released"
      ? "Liberado"
      : order?.state === "Refunded"
        ? "Reembolsado"
        : order?.state === "Disputed"
          ? "En disputa"
          : order?.state === "Shipped"
            ? "Enviado"
            : order?.state === "Escrowed"
              ? "En custodia"
              : detail.fundedAtUnix
                ? "Fondeado"
                : "Sin fondear";

  const stops = detail.trail.map((leg) => ({
    stage: leg.stage,
    move: `${leg.from} → ${leg.to}`,
    amount: leg.amountBaseUnits ? formatUsdc(leg.amountBaseUnits) : null,
    detail: leg.detail,
  }));

  return (
    <main style={{ padding: "var(--space-4)" }}>
      <p
        className="tiny muted"
        style={{ marginTop: 0, display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}
      >
        <span className="pill">Pact #{detail.summary.pactRef}</span>
        <span className="pill">
          {clusterChip(config.cluster)}
          {config.mode === "fixture" ? ` · ${PILOT_MODE}` : ""}
        </span>
      </p>

      <MoneyTrailDock
        variant="ops"
        stageLabel={stageLabel}
        amountBaseUnits={detail.summary.amountBaseUnits}
        repaidBaseUnits={detail.repaidBaseUnits}
        outstandingBaseUnits={detail.outstandingBaseUnits}
        stops={stops}
        simulated={detail.fixture}
        startExpanded
      />
    </main>
  );
}
