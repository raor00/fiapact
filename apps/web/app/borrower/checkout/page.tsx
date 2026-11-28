/**
 * /borrower/checkout — charge a sale with QR or declare a Pago Móvil sale
 * (spec 004 §3.1 B4).
 */

import { getChainAdapter } from "../../../lib/chain/adapter";
import { CheckoutPanel } from "./checkout-panel";

export const metadata = {
  title: "Cobrar venta — Fiapact",
};

export default async function BorrowerCheckoutPage() {
  const adapter = getChainAdapter();
  const [listings, pacts] = await Promise.all([adapter.listListings(), adapter.listPacts()]);
  const active = pacts.find((pact) => pact.pactRef === "1042") ?? pacts[0];
  const detail = active ? await adapter.getPact(active.pactRef) : null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Cobrar venta</h1>
          <p>
            Cada venta devuelve un poquito del Pact, sin que tengas que acordarte. Tú solo cobras
            como siempre.
          </p>
        </div>
      </div>

      <CheckoutPanel
        listings={listings}
        outstandingBaseUnits={detail?.outstandingBaseUnits ?? "0"}
        repaidBaseUnits={detail?.repaidBaseUnits ?? "0"}
        onHandQty={detail?.inventory.onHandQty ?? 0}
        pactRef={detail?.summary.pactRef ?? "—"}
      />
    </>
  );
}
