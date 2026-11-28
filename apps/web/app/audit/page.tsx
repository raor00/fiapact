/**
 * /audit — Auditoría pública (BUILD FIRST, spec 004 §7 / WU-6).
 *
 * Read-only. Serves the judge's proof that Fiapact requires zero trust in this
 * UI: the helper proves the order hash and the level from the event stream.
 * In fixture mode every value is labelled fixture data.
 */

import { OpsShell } from "../../components/site-shell";
import { getChainAdapter } from "../../lib/chain/adapter";
import { getConfig } from "../../lib/chain/cluster";
import { AuditExplorer } from "./audit-explorer";

export const metadata = {
  title: "Auditoría pública — Fiapact",
  description: "Registro público del programa Fiapact. Datos de prueba.",
};

export default async function AuditPage() {
  const adapter = getChainAdapter();
  const config = getConfig();

  const [events, pacts, listings, supplier, restockOrder, cluster, profile, nowUnix] =
    await Promise.all([
      adapter.getAuditEvents(),
      adapter.listPacts(),
      adapter.listListings(),
      adapter.getSupplier(),
      adapter.getRestockOrder(),
      adapter.getClusterInfo(),
      adapter.getBorrowerProfile(),
      adapter.now(),
    ]);
  const declarations = adapter.disclosure;

  const details = (
    await Promise.all(pacts.map((pact) => adapter.getPact(pact.pactRef)))
  ).filter((detail): detail is NonNullable<typeof detail> => detail !== null);

  // The audit page verifies the order(s) that actually exist for each Pact.
  const verifierEntries = details.flatMap((detail) => {
    const entries = [];
    if (detail.order) {
      entries.push({
        pactRef: detail.summary.pactRef,
        label: "",
        order: detail.order,
        listingVersion:
          listings.find((listing) => listing.listingRef === detail.order?.listingRef)?.listingVersion ??
          1,
        pactInvoiceHashHex: detail.invoiceHashHex || null,
      });
    }
    return entries;
  });

  if (restockOrder) {
    verifierEntries.push({
      // Agent orders are not linked to a Pact, so the Pact invoice check is not
      // applicable: the hash proof compares against the order's own lines hash.
      pactRef: restockOrder.pactRef ?? "sin-pact",
      label: "agente",
      order: restockOrder,
      listingVersion:
        listings.find((listing) => listing.listingRef === restockOrder.listingRef)?.listingVersion ??
        1,
      pactInvoiceHashHex: null,
    });
  }

  const busiestPact = [...events]
    .filter((event) => event.pactRef !== null)
    .reduce<Record<string, number>>((counts, event) => {
      const key = event.pactRef as string;
      counts[key] = (counts[key] ?? 0) + 1;
      return counts;
    }, {});
  const defaultPactRef =
    Object.entries(busiestPact).sort((a, b) => b[1] - a[1])[0]?.[0] ?? pacts[0]?.pactRef ?? "1042";

  return (
    <OpsShell subtitle="Auditoría pública · sin backend, sin indexador">
      <div className="page-head">
        <div>
          <h1>Auditoría pública</h1>
          <p>
            Todo lo que el programa emitió, reconstruido desde las firmas del propio programa. Si
            esta pantalla desaparece, la cadena sigue contando lo mismo. Personas y comercios
            ficticios del piloto; montos en dólares digitales de prueba.
          </p>
        </div>
        <span className="pill pill-accent">{config.mode === "fixture" ? "Fixture" : "En vivo"}</span>
      </div>

      <AuditExplorer
        events={events}
        pacts={pacts}
        details={details}
        supplier={supplier}
        listings={listings}
        verifierEntries={verifierEntries}
        cluster={cluster}
        mode={config.mode}
        disclosure={declarations}
        profileLevel={profile.level}
        defaultPactRef={defaultPactRef}
        nowUnix={nowUnix}
      />
    </OpsShell>
  );
}
