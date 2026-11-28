/**
 * /borrower/checkout — charge a sale with QR, declare a Pago Móvil sale, or take
 * the primary Coco Pago Móvil rail in place (spec 004 §3.1 B4; spec 008 §4.1).
 *
 * The Coco case is embedded, never a redirect: the shopkeeper stays in Fiapact
 * for the whole flow.
 */

import { getChainAdapter } from "../../../lib/chain/adapter";
import { caracasDateFor } from "../../../lib/rails/coco/simulated-adapter";
import { CheckoutPanel, type CheckoutMode } from "./checkout-panel";

export const metadata = {
  title: "Cobrar venta — Fiapact",
};

/** Spec 015 Step 7 opens this screen with `?tab=coco` so the pilot rail is one tap away. */
type BorrowerCheckoutPageProps = {
  searchParams?: Promise<{ tab?: string }>;
};

export default async function BorrowerCheckoutPage({ searchParams }: BorrowerCheckoutPageProps) {
  const tab = (await searchParams)?.tab;
  const initialMode: CheckoutMode = tab === "coco" ? "coco" : tab === "movil" ? "movil" : "qr";
  const adapter = getChainAdapter();
  const [listings, pacts, nowUnix] = await Promise.all([
    adapter.listListings(),
    adapter.listPacts(),
    adapter.now(),
  ]);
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
        initialMode={initialMode}
        outstandingBaseUnits={detail?.outstandingBaseUnits ?? "0"}
        repaidBaseUnits={detail?.repaidBaseUnits ?? "0"}
        onHandQty={detail?.inventory.onHandQty ?? 0}
        pactRef={detail?.summary.pactRef ?? "—"}
        caracasDate={caracasDateFor(nowUnix)}
      />
    </>
  );
}
