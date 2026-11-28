/**
 * /audit — Auditoría pública (spec 004 §7 / WU-6). Read-only, no backend, no
 * indexer: the page is a capital-movement observatory over what the program
 * itself emitted, and it says out loud what it cannot prove.
 *
 * The server does the deriving (`lib/audit/telemetry`); the client component only
 * filters, expands and verifies. If a read fails, the page renders an honest
 * unavailable state instead of a half-empty ledger.
 */

import { MoneyTrailDock } from "../../components/dynamic/money-trail-dock";
import { OpsShell } from "../../components/site-shell";
import Link from "next/link";
import { TelemetryStrip } from "../../components/audit/telemetry-strip";
import { getChainAdapter } from "../../lib/chain/adapter";
import { getConfig } from "../../lib/chain/cluster";
import { dockFocus, dockStageLabel, dockStopsFor } from "../../lib/dynamic/dock-facts";
import { clusterLabel, explorerCaveat } from "../../lib/chain/explorer";
import {
  buildPactRails,
  findDataIssues,
  groupEventsByDay,
  summarizeEvents,
  type DataIssue,
} from "../../lib/audit/telemetry";
import type {
  AuditEvent,
  ClusterInfo,
  Listing,
  PactDetail,
  PactSummary,
  PurchaseOrderView,
  SupplierProfileView,
} from "../../lib/chain/types";
import { AuditExplorer, type VerifierEntry } from "./audit-explorer";
import s from "../../components/audit/observatory.module.css";
import { PILOT_MODE } from "../../lib/honesty-labels";

export const metadata = {
  title: "Auditoría pública — Fiapact",
  description: `Registro público del programa Fiapact. ${PILOT_MODE}.`,
};

type Payload = {
  events: AuditEvent[];
  pacts: PactSummary[];
  details: PactDetail[];
  listings: Listing[];
  supplier: SupplierProfileView;
  verifierEntries: VerifierEntry[];
  cluster: ClusterInfo;
  mode: "fixture" | "live";
  disclosure: string;
  profileLevel: number;
  defaultPactRef: string;
  nowUnix: number;
};

async function loadObservatory(): Promise<Payload> {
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
  const disclosure = adapter.disclosure;

  const details = (
    await Promise.all(pacts.map((pact) => adapter.getPact(pact.pactRef)))
  ).filter((detail): detail is PactDetail => detail !== null);

  // The audit page verifies the order(s) that actually exist for each Pact.
  const verifierEntries: VerifierEntry[] = details.flatMap((detail) => {
    const entries: VerifierEntry[] = [];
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
      // Agent orders are not linked to a Pact, so the pact invoice check is not
      // applicable: the hash proof compares against the order's own lines hash.
      pactRef: restockOrder.pactRef ?? "sin-pact",
      label: "agente",
      order: restockOrder as PurchaseOrderView,
      listingVersion:
        listings.find((listing) => listing.listingRef === restockOrder.listingRef)?.listingVersion ??
        1,
      pactInvoiceHashHex: null,
    });
  }

  const busiestPact = events
    .filter((event) => event.pactRef !== null)
    .reduce<Record<string, number>>((counts, event) => {
      const key = event.pactRef as string;
      counts[key] = (counts[key] ?? 0) + 1;
      return counts;
    }, {});
  const defaultPactRef =
    Object.entries(busiestPact).sort((a, b) => b[1] - a[1])[0]?.[0] ?? pacts[0]?.pactRef ?? "1042";

  return {
    events,
    pacts,
    details,
    listings,
    supplier,
    verifierEntries,
    cluster,
    mode: config.mode,
    disclosure,
    profileLevel: profile.level,
    defaultPactRef,
    nowUnix,
  };
}

function UnavailableState({ reason }: { reason: string }) {
  return (
    <div className={s.frame}>
      <div className={s.frameBody}>
        <p className={s.panelKicker}>Registro no disponible</p>
        <h2 style={{ marginTop: 0 }}>Esta lectura no se pudo completar</h2>
        <p className={s.heroLede}>
          La vista no inventa filas para cubrir el hueco: si la fuente falla, la auditoría falla con
          ella y lo dice.
        </p>
        <div className={s.riskBlock} data-tone="alert" style={{ marginTop: "var(--space-4)" }}>
          <strong>Detalle del fallo</strong>
          <span className="mono tiny">{reason}</span>
        </div>
        <ul className={s.heroMeta}>
          <li>Sin datos de respaldo</li>
          <li>Sin cifras estimadas</li>
          <li>Reintentá cuando la fuente responda</li>
        </ul>
      </div>
    </div>
  );
}

export default async function AuditPage() {
  const config = getConfig();

  let payload: Payload | null = null;
  let failure: string | null = null;
  try {
    payload = await loadObservatory();
  } catch (cause) {
    failure = cause instanceof Error ? cause.message : String(cause);
  }

  if (!payload) {
    return (
      <OpsShell subtitle="Auditoría pública · sin backend, sin indexador">
        <div className="page-head">
          <div>
            <h1>Auditoría pública</h1>
            <p>El registro no respondió. Nada se muestra como si existiera.</p>
          </div>
          <span className="pill pill-alert">{config.mode === "fixture" ? "Fixture" : "En vivo"}</span>
        </div>
        <UnavailableState reason={failure ?? "Motivo no informado por el adaptador."} />
      </OpsShell>
    );
  }

  const { events, pacts, details, verifierEntries, cluster, mode } = payload;

  // Dock focus (spec 009 D3): the Pact the verifier defaults to, from the details
  // this page already fetched.
  const dockDetail = dockFocus(details, payload.defaultPactRef);
  const summary = summarizeEvents(events);
  const verifiablePactRefs = [
    ...new Set(
      verifierEntries.filter((entry) => entry.label !== "agente").map((entry) => entry.pactRef),
    ),
  ];
  const rails = buildPactRails({ events, pacts, details, verifiablePactRefs });
  const issues: DataIssue[] = findDataIssues({ events, pacts, details, mode });
  const groups = groupEventsByDay(events);
  const caveat = explorerCaveat(cluster.cluster);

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
        <span className="pill pill-accent">{mode === "fixture" ? "Fixture" : "En vivo"}</span>
      </div>

      <div className={s.observatory}>
        <section className={s.frame} aria-labelledby="observatorio">
          <div className={s.frameBody}>
            <p className={s.eyebrow}>Observatorio de capital</p>
            <h2 className={s.heroTitle} id="observatorio">
              El rastro del dinero, sin pedir confianza.
            </h2>
            <p className={s.heroLede}>
              Cada cifra de esta pantalla sale de los eventos decodificados del programa. No hay
              índice intermedio, no hay base de datos y no hay una lectura del servidor que puedas
              sustituir por la del clúster. Las dos pruebas de abajo se recalculan en tu navegador.
            </p>
            <ul className={s.heroMeta}>
              <li>{clusterLabel(cluster.cluster, cluster.rpcUrl)}</li>
              <li className="mono">{cluster.programId}</li>
              <li>{mode === "fixture" ? "fixture etiquetado" : "lectura del clúster"}</li>
              <li>{pacts.length} Pacts listados</li>
            </ul>

            <div style={{ marginTop: "var(--space-5)" }}>
              <TelemetryStrip
                summary={summary}
                verifiablePacts={verifiablePactRefs.length}
                mode={mode}
              />
            </div>

            <p className="tiny muted" style={{ marginBottom: 0 }}>
              {payload.disclosure}
            </p>
            {caveat ? <p className="notice notice-warn tiny">{caveat}</p> : null}
            <div className="row" style={{ marginTop: "var(--space-4)" }}>
              <Link className="button accent" href="/profile#verificar-nivel">
                Verificar nivel directo en {cluster.cluster}
              </Link>
              <Link className="button ghost" href="/profile">
                Análisis de perfil y nivel
              </Link>
            </div>
          </div>
        </section>

        <AuditExplorer
          events={events}
          groups={groups}
          pacts={pacts}
          details={details}
          rails={rails}
          issues={issues}
          supplier={payload.supplier}
          listings={payload.listings}
          verifierEntries={verifierEntries}
          cluster={cluster}
          mode={mode}
          profileLevel={payload.profileLevel}
          defaultPactRef={payload.defaultPactRef}
          nowUnix={payload.nowUnix}
        />
      </div>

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
    </OpsShell>
  );
}
