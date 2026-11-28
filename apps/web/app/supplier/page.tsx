/**
 * /supplier — Distribuidora Aurora portal (spec 004 §3.2 W4).
 *
 * Custody first: the supplier sees the live balance in custody before shipping,
 * sees its own delivery counters, and gets paid only when Carmen confirms.
 */

import { OpsShell } from "../../components/site-shell";
import { AgentPill, OrderStatePill } from "../../components/state-pills";
import { getChainAdapter } from "../../lib/chain/adapter";
import type { PurchaseOrderView } from "../../lib/chain/types";
import { explorerAddressUrl } from "../../lib/chain/explorer";
import { formatCaracasDateTime, formatUsdc } from "../../lib/chain/format";
import { CUSTODY } from "../../lib/borrower-copy";
import { ShipPanel } from "./ship-panel";

export const metadata = {
  title: "Portal proveedor — Fiapact",
};

export default async function SupplierPage() {
  const adapter = getChainAdapter();
  const [supplier, pacts, cluster, restockOrder] = await Promise.all([
    adapter.getSupplier(),
    adapter.listPacts(),
    adapter.getClusterInfo(),
    adapter.getRestockOrder(),
  ]);

  const details = (await Promise.all(pacts.map((pact) => adapter.getPact(pact.pactRef)))).filter(
    (detail): detail is NonNullable<typeof detail> => detail !== null,
  );

  /** One row per order Aurora must act on, Pact-linked or agent-originated. */
  type IncomingOrder = {
    pactRef: string;
    borrowerLabel: string;
    level: number | null;
    order: PurchaseOrderView;
  };

  const pactIncoming: IncomingOrder[] = details
    .filter((detail) => detail.order && ["Escrowed", "Shipped", "Disputed"].includes(detail.order.state))
    .map((detail) => ({
      pactRef: detail.summary.pactRef,
      borrowerLabel: detail.summary.borrowerLabel,
      level: detail.summary.level,
      order: detail.order as PurchaseOrderView,
    }));

  // The only escrowed order in the demo is the agent's, and it has no Pact: it
  // must still appear here or Aurora cannot ship (spec 006 H1).
  const incoming: IncomingOrder[] = [
    ...pactIncoming,
    ...(restockOrder && ["Escrowed", "Shipped"].includes(restockOrder.state)
      ? [
          {
            pactRef: restockOrder.pactRef ?? "reposicion",
            borrowerLabel: supplier.supplierLabel === "" ? "Comercio" : "Pedido del agente",
            level: null,
            order: restockOrder,
          } satisfies IncomingOrder,
        ]
      : []),
  ];
  const settled = details.filter((detail) => detail.order?.state === "Released");

  return (
    <OpsShell subtitle="Portal proveedor · Distribuidora Aurora">
      <div className="page-head">
        <div>
          <h1>Portal proveedor</h1>
          <p>
            {supplier.supplierLabel} · proveedor ficticio del piloto. Aquí ves el dinero en custodia
            antes de despachar y tus contadores de entrega.
          </p>
        </div>
        <div className="stack">
          <span
            className={
              supplier.status === "active" ? "pill pill-ok" : "pill pill-warn"
            }
          >
            {supplier.kybVerified ? "KYB verificado · simulado" : "KYB pendiente"} ·{" "}
            {supplier.status}
          </span>
          <span className="pill">Dólares digitales de prueba</span>
        </div>
      </div>

      <section className="card" aria-labelledby="contadores">
        <div className="card-head">
          <h2 id="contadores">Tus contadores</h2>
          <span className="pill">
            KYB vence {formatCaracasDateTime(supplier.verificationExpiresAtUnix)}
          </span>
        </div>
        <div className="grid grid-4">
          <div className="stat">
            <span className="label">Entregas liberadas</span>
            <span className="value">{supplier.ordersReleased}</span>
          </div>
          <div className="stat">
            <span className="label">Reembolsos por no envío</span>
            <span className="value">{supplier.ordersRefundedNotShipped}</span>
          </div>
          <div className="stat">
            <span className="label">Disputas en contra</span>
            <span className="value">{supplier.disputesAgainst}</span>
          </div>
          <div className="stat">
            <span className="label">Disputas perdidas</span>
            <span className="value">{supplier.disputesLost}</span>
          </div>
        </div>
        <dl className="kv" style={{ marginTop: "var(--space-3)" }}>
          <dt>Screening</dt>
          <dd className="mono">{supplier.screeningRefTruncated}</dd>
          <dt>Publicación activa</dt>
          <dd>
            <span className="mono">{supplier.activeListing.sku}</span> ·{" "}
            {supplier.activeListing.title} · {formatUsdc(supplier.activeListing.unitPriceBaseUnits)}{" "}
            por unidad · {supplier.activeListing.qtyAvailable} disponibles
          </dd>
        </dl>
      </section>

      <section aria-labelledby="pedidos">
        <h2 id="pedidos">Pedidos entrantes</h2>
        {incoming.length === 0 ? (
          <p className="notice">No hay pedidos pendientes de despacho.</p>
        ) : (
          <div className="stack">
            {incoming.map((detail) => {
              const order = detail.order;
              return (
                <article className="card" key={order.poRef} aria-labelledby={`po-${order.poRef}`}>
                  <div className="card-head">
                    <h3 id={`po-${order.poRef}`}>
                      Pedido <span className="mono">{order.poRef}</span>
                    </h3>
                    <div className="row">
                      {order.origin === "RestockAgent" ? <AgentPill /> : null}
                      <OrderStatePill state={order.state} />
                    </div>
                  </div>
                  <dl className="kv">
                    <dt>Quien pide</dt>
                    <dd>
                      {detail.borrowerLabel}
                      {detail.level !== null ? ` · Nivel ${detail.level}` : ""}
                      {order.origin === "RestockAgent" ? " · pedido del agente" : ""}
                    </dd>
                    <dt>Línea</dt>
                    <dd>
                      <span className="mono">{order.sku}</span> · {order.qty} ×{" "}
                      {formatUsdc(order.unitPriceBaseUnits)} = {formatUsdc(order.totalBaseUnits)}
                    </dd>
                    <dt>En custodia</dt>
                    <dd>
                      {formatUsdc(order.totalBaseUnits)}{" "}
                      <span className="tiny muted">({CUSTODY})</span>
                      <div className="tiny">
                        <a
                          href={explorerAddressUrl(order.accountRef, cluster.cluster, cluster.rpcUrl)}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Ver la cuenta del pedido en el explorador
                        </a>
                      </div>
                    </dd>
                    <dt>Despachar antes de</dt>
                    <dd>
                      {order.shipByUnix ? formatCaracasDateTime(order.shipByUnix) : "Sin plazo"}
                    </dd>
                  </dl>

                  {order.state === "Disputed" ? (
                    <p className="notice notice-alert">
                      Este pedido tiene una disputa abierta. No despaches nada más y espera la
                      decisión del oficial.
                    </p>
                  ) : order.state === "Shipped" ? (
                    <p className="notice notice-warn">
                      Ya marcaste este pedido como enviado. Cobras cuando quien pide confirme la
                      entrega, o cuando venza el plazo de confirmación.
                    </p>
                  ) : (
                    <>
                      <p className="notice notice-ok">
                        El dinero está en custodia del programa. Puedes despachar con tranquilidad:
                        cobras en cuanto confirmen la entrega.
                      </p>
                      <ShipPanel pactRef={order.pactRef ?? detail.pactRef} poRef={order.poRef} />
                    </>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="card" aria-labelledby="liquidado" style={{ marginTop: "var(--space-5)" }}>
        <div className="card-head">
          <h2 id="liquidado">Pedidos liquidados</h2>
          <span className="pill">{settled.length} entregas</span>
        </div>
        {settled.length === 0 ? (
          <p className="muted">Todavía no hay entregas liquidadas.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <caption>Liberaciones a tu cuenta de liquidación · datos de prueba</caption>
              <thead>
                <tr>
                  <th scope="col">Pedido</th>
                  <th scope="col">Quien pide</th>
                  <th className="num" scope="col">
                    Monto
                  </th>
                  <th scope="col">Vía</th>
                </tr>
              </thead>
              <tbody>
                {settled.map((detail) => (
                  <tr key={detail.order?.poRef}>
                    <th scope="row" style={{ textTransform: "none", letterSpacing: 0 }}>
                      <span className="mono">{detail.order?.poRef}</span>
                    </th>
                    <td>{detail.summary.borrowerLabel}</td>
                    <td className="num">{formatUsdc(detail.releasedToSupplierBaseUnits)}</td>
                    <td>
                      {detail.order?.releasedByConfirmation
                        ? "Confirmación de la entrega"
                        : "Vencimiento del plazo de confirmación"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="disclosure">
        No despaches nunca contra una promesa verbal: el pedido se despacha contra la custodia. Datos
        de prueba; montos en dólares digitales de prueba.
      </div>
    </OpsShell>
  );
}
