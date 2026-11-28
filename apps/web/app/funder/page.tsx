/**
 * /funder — available Pacts (spec 004 §3.2 W2, §4.3; reconciled with spec 006 H2).
 *
 * Named Pacts only: borrower kind, level, supplier with KYB badge, the exact
 * SKU line, and the escrow funding action. The borrower label, the screen-only
 * card and the explorer target all come from the adapter, so live mode never
 * shows a fixture persona or a slug that cannot resolve on a cluster.
 */

import Link from "next/link";
import { ActionButton } from "../../components/action-button";
import { OpsShell } from "../../components/site-shell";
import { PactStatePill } from "../../components/state-pills";
import { getChainAdapter } from "../../lib/chain/adapter";
import { explorerAddressUrl } from "../../lib/chain/explorer";
import { getConfig } from "../../lib/chain/cluster";
import { formatUsdc } from "../../lib/chain/format";
import { CATALOG_SUBTITLE } from "../../lib/borrower-copy";

export const metadata = {
  title: "Pacts disponibles — Fiapact",
};

export default async function FunderPage() {
  const adapter = getChainAdapter();
  const config = getConfig();
  const [pacts, supplier, cluster, borrower, screenOnly] = await Promise.all([
    adapter.listPacts(),
    adapter.getSupplier(),
    adapter.getClusterInfo(),
    adapter.getBorrowerProfile(),
    adapter.getScreenOnlyPreview(),
  ]);

  const listable = pacts.filter((pact) => pact.state === "Listed");
  const details = await Promise.all(listable.map((pact) => adapter.getPact(pact.pactRef)));

  return (
    <OpsShell subtitle="Fondeador · Pacts disponibles">
      <div className="page-head">
        <div>
          <h1>Pacts disponibles</h1>
          <p>
            Un Pact por comercio, con nombre y apellido. Ves qué se compra, a quién se le paga y
            cuánto falta. Nunca una bolsa común.
          </p>
        </div>
        <div className="stack">
          <span className="pill pill-ok">{borrower.label} · verificado · screening simulado</span>
          <span className="pill">{CATALOG_SUBTITLE}</span>
          <span className="pill">Dólares digitales de prueba</span>
        </div>
      </div>

      {listable.length === 0 ? (
        <p className="notice">
          No hay Pacts listados en este momento. Cuando el oficial confirme los términos de un
          pedido, aparece aquí.
        </p>
      ) : null}

      <div className="grid grid-2">
        {listable.map((pact, index) => {
          const detail = details[index];
          const listingRef = detail?.order?.accountRef ?? "";
          return (
            <article className="card" key={pact.pactRef} aria-labelledby={`pact-${pact.pactRef}`}>
              <div className="card-head">
                <h2 id={`pact-${pact.pactRef}`}>Pact #{pact.pactRef}</h2>
                <PactStatePill state={pact.state} />
              </div>
              <dl className="kv">
                <dt>Quien pide</dt>
                <dd>
                  {pact.borrowerLabel} · Negocio · Nivel {pact.level}
                </dd>
                <dt>Proveedor</dt>
                <dd>
                  {pact.supplierLabel}{" "}
                  {supplier.kybVerified ? (
                    <span className="pill pill-ok">KYB verificado</span>
                  ) : (
                    <span className="pill pill-warn">{supplier.status}</span>
                  )}
                  <div className="tiny muted">
                    Entregas liberadas {supplier.ordersReleased} · reembolsos por no envío{" "}
                    {supplier.ordersRefundedNotShipped}
                  </div>
                </dd>
                <dt>Línea del pedido</dt>
                <dd>
                  <span className="mono">{pact.sku}</span> · {pact.qty} ×{" "}
                  {formatUsdc(pact.unitPriceBaseUnits)} ={" "}
                  <strong>{formatUsdc(pact.amountBaseUnits)}</strong>
                </dd>
                <dt>Cuenta de la publicación</dt>
                <dd>
                  <span className="mono">
                    {listingRef ? `${listingRef.slice(0, 8)}…${listingRef.slice(-6)}` : "—"}
                  </span>
                  <div className="tiny">
                    {listingRef ? (
                      <a
                        href={explorerAddressUrl(listingRef, cluster.cluster, cluster.rpcUrl)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Ver la cuenta de la publicación en el explorador
                      </a>
                    ) : (
                      "Sin cuenta todavía"
                    )}
                  </div>
                </dd>
                <dt>Tope del nivel</dt>
                <dd>{formatUsdc(pact.limitBaseUnits)}</dd>
              </dl>

              <p className="notice">
                Al fondear, el dinero pasa a una cuenta en custodia del programa y se paga al
                proveedor solo cuando {borrower.label} confirme que recibió la mercancía. Si el
                proveedor no envía a tiempo, vuelve a ti.
              </p>

              <ActionButton
                audience="ops"
                variant="accent"
                action={{ type: "fund-and-escrow", pactRef: pact.pactRef }}
              >
                Fondear Pact
              </ActionButton>
              <p className="tiny muted" style={{ marginTop: "var(--space-2)" }}>
                <Link href={`/pact/${pact.pactRef}`}>Ver el detalle y el rastro del dinero</Link>
              </p>
            </article>
          );
        })}

        <article className="card" aria-labelledby="andreina-preview">
          <div className="card-head">
            <h2 id="andreina-preview">{screenOnly.label} · persona con salario</h2>
            <span className="pill pill-accent">Solo pantalla · no fondeable</span>
          </div>
          <dl className="kv">
            <dt>Compra</dt>
            <dd>
              {screenOnly.itemLabel} · {formatUsdc(screenOnly.unitPriceBaseUnits)}
            </dd>
            <dt>Se paga a</dt>
            <dd>{screenOnly.issuerLabel}, directo al instituto</dd>
            <dt>Cuotas</dt>
            <dd>Fijas, cada quincena (hoja de ruta)</dd>
            <dt>Tope del piloto</dt>
            <dd>
              Nivel {screenOnly.level} · {formatUsdc(screenOnly.limitBaseUnits)}
            </dd>
          </dl>
          <p className="notice notice-accent tiny">{screenOnly.banner}</p>
          <button type="button" disabled>
            Fondear Pact
          </button>
          <p className="tiny muted" style={{ margin: 0 }}>
            {screenOnly.disabledCaption}
          </p>
        </article>
      </div>

      <div className="disclosure">
        {config.mode === "fixture"
          ? "Vista fixture: los Pacts y los montos son datos de prueba etiquetados. Fondear no mueve nada todavía."
          : "Vista en vivo del clúster configurado. Los montos son dólares digitales de prueba."}{" "}
        Personas y comercios ficticios del piloto; nunca se publica una cifra proyectada.
      </div>
    </OpsShell>
  );
}
