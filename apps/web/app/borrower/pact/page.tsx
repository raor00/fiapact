/**
 * /borrower/pact — delivery custody and confirmation (spec 004 §3.1 B3).
 */

import { getChainAdapter } from "../../../lib/chain/adapter";
import { CAST } from "../../../lib/chain/fixtures";
import { PactPanel } from "./pact-panel";

export const metadata = {
  title: "Mi Pact y entrega — Fiapact",
};

export default async function BorrowerPactPage() {
  const adapter = getChainAdapter();
  const [pacts, nowUnix] = await Promise.all([adapter.listPacts(), adapter.now()]);
  const active =
    pacts.find((pact) => ["Repaying", "SupplierPaid", "Funded", "Frozen"].includes(pact.state)) ??
    pacts[0];
  const detail = active ? await adapter.getPact(active.pactRef) : null;

  if (!detail) {
    return (
      <p className="notice notice-warn">
        Todavía no tienes un Pact activo. Cuando pidas algo del catálogo aparece aquí.
      </p>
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
        supplierLabel={detail.summary.supplierLabel || CAST.supplier.label}
        previousLevel={CAST.borrower.previousLevel}
        previousLimitBaseUnits={CAST.borrower.previousLimitBaseUnits}
      />
    </>
  );
}
