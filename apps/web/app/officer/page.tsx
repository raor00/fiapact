/**
 * /officer — compliance officer console (spec 004 §3.2 W5).
 *
 * The officer arrives with a decision to make, not a report to read: the risk
 * posture is one strip, the four action families are one screen, and every
 * irreversible control states its consequence before it fires. Human in the
 * loop, simulated attestation, and an audit line for each action.
 */

import { OpsShell } from "../../components/site-shell";
import { Reveal } from "../../components/motion/entrance";
import { AgentBrake } from "../../components/officer/agent-brake";
import { MoneyTrailDock } from "../../components/dynamic/money-trail-dock";
import { ConfirmTerms } from "../../components/officer/confirm-terms";
import { DisputeRuling } from "../../components/officer/dispute-ruling";
import { RiskControls } from "../../components/officer/risk-controls";
import { getChainAdapter } from "../../lib/chain/adapter";
import { formatUsdc } from "../../lib/chain/format";
import { dockFocus, dockStageLabel, dockStopsFor } from "../../lib/dynamic/dock-facts";
import type { PactDetail, PactSummary, PurchaseOrderView } from "../../lib/chain/types";

export const metadata = {
  title: "Panel oficial de cumplimiento — Fiapact",
};

const SECTION_LINKS = [
  { href: "#terminos", label: "Términos" },
  { href: "#disputas", label: "Disputas" },
  { href: "#riesgo", label: "Riesgo" },
  { href: "#agentes", label: "Agentes" },
];

export default async function OfficerPage() {
  const adapter = getChainAdapter();
  const [pacts, supplier, policy, restockOrder, nowUnix] = await Promise.all([
    adapter.listPacts(),
    adapter.getSupplier(),
    adapter.getRestockPolicy(),
    adapter.getRestockOrder(),
    adapter.now(),
  ]);

  const details = (await Promise.all(pacts.map((pact) => adapter.getPact(pact.pactRef)))).filter(
    (detail): detail is PactDetail => detail !== null,
  );

  const livePacts = pacts.filter((pact) => !pact.screenOnly);
  const drafts = livePacts.filter((pact) => pact.state === "Draft");
  const activePacts: PactSummary[] = livePacts.filter((pact) =>
    ["Funded", "SupplierPaid", "Repaying", "Frozen", "Listed"].includes(pact.state),
  );
  const disputes = details.filter((detail) => detail.order?.state === "Disputed");

  // Dock focus (spec 009 D3): whatever this officer must resolve first, from the
  // Pacts the page already loaded.
  const dockDetail = dockFocus(details);

  const escrowedOrders: { pactRef: string; order: PurchaseOrderView }[] = details
    .filter((detail) => detail.order?.state === "Escrowed")
    .map((detail) => ({
      pactRef: detail.summary.pactRef,
      order: detail.order as PurchaseOrderView,
    }));

  // The agent's escrowed order has no Pact, and it is the one that proves the
  // not-shipped refund; without it the risk panel renders empty (spec 006 H1).
  if (restockOrder && restockOrder.state === "Escrowed") {
    escrowedOrders.push({ pactRef: restockOrder.pactRef ?? "reposicion", order: restockOrder });
  }

  const escrowedBaseUnits = escrowedOrders
    .reduce((total, entry) => total + BigInt(entry.order.totalBaseUnits), 0n)
    .toString();

  return (
    <OpsShell subtitle="Panel oficial de cumplimiento">
      <div className="page-head">
        <div>
          <p className="eyebrow">W5 · Oficial de cumplimiento</p>
          <h1>Panel oficial</h1>
          <p>
            Confirmar términos, resolver disputas y aplicar controles de riesgo. La atestación de
            identidad de este piloto es simulada, con registro visible.
          </p>
        </div>
        <div className="stack" style={{ alignItems: "flex-start", gap: "var(--space-2)" }}>
          <span className="pill pill-ok">Atestación simulada · fail-closed</span>
          <span className={policy.agentPaused ? "pill pill-alert" : "pill"}>
            {policy.agentPaused ? "Agentes pausados" : "Agentes operando"}
          </span>
        </div>
      </div>

      <Reveal>
        <section aria-labelledby="postura">
          <h2 id="postura" className="section-rule">
            Postura de riesgo
          </h2>
          <div className="proof-strip">
            <div>
              <span className="label">Pacts en borrador</span>
              <span className="value">{drafts.length}</span>
              <span className="tiny muted">Esperando confirmación humana.</span>
            </div>
            <div>
              <span className="label">Disputas abiertas</span>
              <span className="value" style={{ color: disputes.length > 0 ? "var(--alert)" : undefined }}>
                {disputes.length}
              </span>
              <span className="tiny muted">Decisión todo o nada pendiente.</span>
            </div>
            <div>
              <span className="label">En custodia</span>
              <span className="value">{escrowedOrders.length}</span>
              <span className="tiny muted">
                {escrowedOrders.length === 0
                  ? "Nada retenido ahora mismo."
                  : `${formatUsdc(escrowedBaseUnits)} retenidos en pedidos.`}
              </span>
            </div>
            <div>
              <span className="label">Proveedor</span>
              <span className="value" style={{ fontSize: "var(--step-1)" }}>
                {supplier.supplierLabel}
              </span>
              <span className="tiny muted">
                {supplier.status === "active" ? "Activo" : supplier.status === "frozen" ? "Congelado" : "Dado de baja"}{" "}
                · {supplier.ordersRefundedNotShipped} reembolsos por no envío
              </span>
            </div>
          </div>

          <nav aria-label="Ir a una sección del panel" className="row" style={{ marginTop: "var(--space-3)" }}>
            {SECTION_LINKS.map((link) => (
              <a key={link.href} className="pill" href={link.href}>
                {link.label}
              </a>
            ))}
          </nav>
        </section>
      </Reveal>

      <section className="card" aria-labelledby="terminos" style={{ marginTop: "var(--space-5)" }}>
        <div className="card-head">
          <h2 id="terminos" style={{ margin: 0 }}>
            1 · Confirmar términos
          </h2>
          <span className="pill">Borrador → Listado</span>
        </div>
        <p className="tiny muted">
          Un Pact de catálogo solo se lista si tiene su pedido vinculado. Sin pedido, el programa
          rechaza la confirmación. Cada confirmación queda como evento auditable.
        </p>
        <ConfirmTerms drafts={drafts} />
      </section>

      <section aria-labelledby="disputas" style={{ marginTop: "var(--space-5)" }}>
        <div className="card-head">
          <h2 id="disputas">2 · Disputas abiertas</h2>
          <span className="pill pill-alert">Todo o nada</span>
        </div>
        <p className="tiny muted">
          Se comparan las huellas registradas en la cadena contra la vista previa del piloto. La
          decisión se ejecuta en una sola transacción y queda en la auditoría con su motivo.
        </p>

        {disputes.length === 0 ? (
          <div className="card">
            <p style={{ margin: 0 }}>
              <strong>No hay disputas abiertas.</strong> El pedido en custodia sigue su curso normal y
              no requiere arbitraje.
            </p>
          </div>
        ) : (
          disputes.map((detail) => {
            const order = detail.order;
            if (!order?.dispute) return null;
            return (
              <article key={order.poRef} className="card" aria-labelledby={`disputa-${order.poRef}`}>
                <div className="card-head">
                  <h3 id={`disputa-${order.poRef}`} style={{ margin: 0 }}>
                    Pedido <span className="mono">{order.poRef}</span>
                  </h3>
                  <span className="pill pill-alert">
                    {formatUsdc(order.totalBaseUnits)} retenidos
                  </span>
                </div>
                <DisputeRuling
                  pactRef={detail.summary.pactRef}
                  poRef={order.poRef}
                  borrowerLabel={detail.summary.borrowerLabel}
                  supplierLabel={detail.summary.supplierLabel}
                  amountBaseUnits={order.totalBaseUnits}
                  supplierSettlementRef={supplier.accountRef}
                  dispute={order.dispute}
                />
              </article>
            );
          })
        )}
      </section>

      <section className="card" aria-labelledby="riesgo" style={{ marginTop: "var(--space-5)" }}>
        <div className="card-head">
          <h2 id="riesgo" style={{ margin: 0 }}>
            3 · Controles de riesgo
          </h2>
          <span className="pill">Humano en el medio</span>
        </div>
        <p className="tiny muted">
          Cada control pide confirmación con su consecuencia escrita. Ninguno mueve dinero por sí
          solo: la custodia cambia únicamente cuando vence un pedido sin despacho.
        </p>
        <RiskControls
          activePacts={activePacts}
          escrowedOrders={escrowedOrders}
          supplier={supplier}
          nowUnix={nowUnix}
        />
      </section>

      <section className="card" aria-labelledby="agentes" style={{ marginTop: "var(--space-5)" }}>
        <div className="card-head">
          <h2 id="agentes" style={{ margin: 0 }}>
            4 · Freno de agentes
          </h2>
          <span className="pill pill-alert">Global</span>
        </div>
        <AgentBrake policy={policy} />
      </section>

      {dockDetail ? (
        <MoneyTrailDock
          variant="ops"
          stageLabel={dockStageLabel(dockDetail)}
          amountBaseUnits={dockDetail.summary.amountBaseUnits}
          repaidBaseUnits={dockDetail.repaidBaseUnits}
          outstandingBaseUnits={dockDetail.outstandingBaseUnits}
          stops={dockStopsFor(dockDetail)}
          simulated={dockDetail.fixture}
        />
      ) : null}

      <div className="disclosure">
        Ninguna acción de este panel mueve dinero real: los montos son dólares digitales de prueba y
        las personas y comercios son ficticios. Cada acción queda registrada como evento auditable en{" "}
        <a href="/audit">la auditoría pública</a>.
      </div>
    </OpsShell>
  );
}
