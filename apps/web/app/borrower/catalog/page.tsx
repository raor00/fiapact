/**
 * /borrower/catalog — buy to sell, from the verified supplier catalog
 * (spec 004 §3.1 B2). One SKU per order in the MVP.
 */

import { getChainAdapter } from "../../../lib/chain/adapter";
import { CATALOG_SUBTITLE } from "../../../lib/borrower-copy";
import { formatUsdc } from "../../../lib/chain/format";
import { CatalogBrowser } from "./catalog-browser";

export const metadata = {
  title: "Comprar para vender — Fiapact",
};

const CATEGORIES = ["Accesorios", "Empaques", "Cursos"] as const;

export default async function BorrowerCatalogPage() {
  const adapter = getChainAdapter();
  const [listings, pacts] = await Promise.all([adapter.listListings(), adapter.listPacts()]);
  const active = pacts.find((pact) => pact.pactRef === "1042") ?? pacts[0];
  const limitBaseUnits = active?.limitBaseUnits ?? "100000000";

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Comprar para vender</h1>
          <p>
            Solo desde el {CATALOG_SUBTITLE}. Tú eliges qué necesitas, nosotros le pagamos al
            proveedor y el dinero espera hasta que confirmes que llegó bien.
          </p>
        </div>
        <span className="pill">Tu tope por Pact: {formatUsdc(limitBaseUnits)}</span>
      </div>

      <CatalogBrowser
        listings={listings}
        limitBaseUnits={limitBaseUnits}
        categories={[...CATEGORIES]}
      />
    </>
  );
}
