/**
 * /officer — compliance officer console (spec 004 §3.2 W5).
 *
 * Human in the loop for terms, disputes and risk controls. The mocked KYC/KYB
 * attestor is labelled as simulated, and the agent brake is one click away.
 */

import { OpsShell } from "../../components/site-shell";
import { getChainAdapter } from "../../lib/chain/adapter";
import { OfficerConsole } from "./officer-console";

export const metadata = {
  title: "Panel oficial de cumplimiento — Fiapact",
};

export default async function OfficerPage() {
  const adapter = getChainAdapter();
  const [pacts, supplier, policy, restockOrder] = await Promise.all([
    adapter.listPacts(),
    adapter.getSupplier(),
    adapter.getRestockPolicy(),
    adapter.getRestockOrder(),
  ]);

  const details = (await Promise.all(pacts.map((pact) => adapter.getPact(pact.pactRef)))).filter(
    (detail): detail is NonNullable<typeof detail> => detail !== null,
  );

  const drafts = pacts.filter((pact) => pact.state === "Draft");
  const activePacts = pacts.filter((pact) =>
    ["Funded", "SupplierPaid", "Repaying", "Frozen", "Listed"].includes(pact.state),
  );
  const disputes = details.filter((detail) => detail.order?.state === "Disputed");
  const escrowedOrders = details
    .filter((detail) => detail.order?.state === "Escrowed")
    .map((detail) => ({
      pactRef: detail.summary.pactRef,
      order: detail.order as NonNullable<typeof detail.order>,
    }));
  // The agent's escrowed order has no Pact, and it is the one that proves the
  // not-shipped refund; without it the risk panel renders empty (spec 006 H1).
  if (restockOrder && restockOrder.state === "Escrowed") {
    escrowedOrders.push({ pactRef: restockOrder.pactRef ?? "reposicion", order: restockOrder });
  }

  return (
    <OpsShell subtitle="Panel oficial de cumplimiento">
      <div className="page-head">
        <div>
          <h1>Panel oficial de cumplimiento</h1>
          <p>
            Confirmar términos, resolver disputas y aplicar controles de riesgo. La atestación de
            identidad de este piloto es simulada y con registro visible.
          </p>
        </div>
        <span className="pill pill-ok">Atestación simulada · fail-closed</span>
      </div>

      <OfficerConsole
        drafts={drafts}
        activePacts={activePacts}
        disputes={disputes}
        escrowedOrders={escrowedOrders}
        supplier={supplier}
        policy={policy}
      />

      <div className="disclosure">
        Ninguna acción de este panel mueve dinero real. Los montos son dólares digitales de prueba y
        las personas y comercios son ficticios.
      </div>
    </OpsShell>
  );
}
