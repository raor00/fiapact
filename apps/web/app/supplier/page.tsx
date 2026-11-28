/**
 * /supplier — Distribuidora Aurora portal (spec 004 §3.2 W4).
 *
 * Read order: money in custody, the deadline to ship, the settlement
 * destination, then the action. Everything a supplier needs to decide "do I
 * dispatch this today?" is above the fold on each order, and the custody amount
 * is never a decorative number: it is the money that pays her.
 */

import { OpsShell } from "../../components/site-shell";
import { AgentPill, OrderStatePill } from "../../components/state-pills";
import { Reveal } from "../../components/motion/entrance";
import { Icon } from "../../components/ui/icons";
import { CustodyClock } from "../../components/supplier/custody-clock";
import { ShipComposer } from "../../components/supplier/ship-composer";
import { getChainAdapter } from "../../lib/chain/adapter";
import type { PactDetail, PurchaseOrderView } from "../../lib/chain/types";
import { explorerAddressUrl } from "../../lib/chain/explorer";
import { formatCaracasDateTime, formatUsdc, truncateRef } from "../../lib/chain/format";
import { BolivarPayoutCard } from "../../components/bolivar/payout-card";
import { CustodyExplainer } from "../../components/dynamic/custody-explainer";
import { MoneyTrailDock } from "../../components/dynamic/money-trail-dock";
import { CUSTODY } from "../../lib/borrower-copy";
import { PILOT_LC } from "../../lib/honesty-labels";
import { dockFocus, dockStageLabel, dockStopsFor } from "../../lib/dynamic/dock-facts";
import { getBolivarConfig } from "../../lib/rails/bolivar/config";

export const metadata = {
  title: "Portal proveedor — Fiapact",
};

type IncomingOrder = {
  pactRef: string;
  borrowerLabel: string;
  level: number | null;
  order: PurchaseOrderView;
};

/** Escrowed orders go first and the soonest deadline wins (spec 004 §4.4). */
function byDispatchUrgency(left: IncomingOrder, right: IncomingOrder): number {
  const order = (entry: IncomingOrder) => {
    if (entry.order.state === "Escrowed") return 0;
    if (entry.order.state === "Disputed") return 2;
    return 1;
  };
  const stateDelta = order(left) - order(right);
  if (stateDelta !== 0) return stateDelta;
  return (left.order.shipByUnix ?? Number.MAX_SAFE_INTEGER) -
    (right.order.shipByUnix ?? Number.MAX_SAFE_INTEGER);
}

export default async function SupplierPage() {
  const adapter = getChainAdapter();
  const [supplier, pacts, cluster, restockOrder, nowUnix] = await Promise.all([
    adapter.getSupplier(),
    adapter.listPacts(),
    adapter.getClusterInfo(),
    adapter.getRestockOrder(),
    adapter.now(),
  ]);

  const details = (await Promise.all(pacts.map((pact) => adapter.getPact(pact.pactRef)))).filter(
    (detail): detail is PactDetail => detail !== null,
  );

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
  const agentOrder: IncomingOrder[] =
    restockOrder && ["Escrowed", "Shipped"].includes(restockOrder.state)
      ? [
          {
            pactRef: restockOrder.pactRef ?? "reposicion",
            borrowerLabel: "Pedido del agente de reposición",
            level: null,
            order: restockOrder,
          },
        ]
      : [];

  const incoming = [...pactIncoming, ...agentOrder].sort(byDispatchUrgency);
  const awaitingDispatch = incoming.filter((entry) => entry.order.state === "Escrowed");
  const inTransit = incoming.filter((entry) => entry.order.state === "Shipped");
  const disputed = incoming.filter((entry) => entry.order.state === "Disputed");
  const settled = details.filter((detail) => detail.order?.state === "Released");

  // Bolívar payout mode (spec 014): resolved from the server environment, so the
  // card can say "Piloto" instead of offering a call that cannot happen. Only the
  // mode leaves this module: the key never reaches a component.
  const bolivarMode = getBolivarConfig().mode;

  // Only orders with value released can be paid out in bolívares.
  const payableInBs = settled.filter((detail) => detail.releasedToSupplierBaseUnits !== "0");

  // Dock focus (spec 009 D3): the order Aurora has to act on, from data this page
  // already read; no extra adapter call.
  const dockDetail = dockFocus(details, pactIncoming[0]?.pactRef ?? null);

  const custodyBaseUnits = awaitingDispatch
    .reduce((total, entry) => total + BigInt(entry.order.totalBaseUnits), 0n)
    .toString();
  const overdue = awaitingDispatch.filter(
    (entry) => entry.order.shipByUnix !== null && entry.order.shipByUnix < nowUnix,
  );
  const releasedBaseUnits = settled
    .reduce((total, detail) => total + BigInt(detail.releasedToSupplierBaseUnits), 0n)
    .toString();

  return (
    <OpsShell subtitle="Portal proveedor · Distribuidora Aurora">
      <div className="page-head">
        <div>
          <p className="eyebrow">W4 · Portal proveedor</p>
          <h1>Distribuidora Aurora</h1>
          <p>
            {supplier.supplierLabel} · proveedor ficticio del piloto. Primero el dinero en custodia,
            después el despacho: nunca al revés.
          </p>
        </div>
        <div className="stack" style={{ alignItems: "flex-start", gap: "var(--space-2)" }}>
          <span className={supplier.kybVerified ? "pill pill-ok" : "pill pill-warn"}>
            {supplier.kybVerified ? `KYB verificado · ${PILOT_LC}` : "KYB pendiente"}
          </span>
          <span
            className={
              supplier.status === "active"
                ? "pill"
                : supplier.status === "frozen"
                  ? "pill pill-warn"
                  : "pill pill-alert"
            }
          >
            {supplier.status === "active"
              ? "Proveedor activo"
              : supplier.status === "frozen"
                ? "Proveedor congelado"
                : "Proveedor dado de baja"}
          </span>
          <span className="pill">Dólares digitales de prueba</span>
        </div>
      </div>

      <Reveal>
        <section aria-labelledby="custodia-hoy">
          <h2 id="custodia-hoy" className="section-rule">
            Custodia y despachos de hoy
          </h2>
          <div className="proof-strip">
            <div>
              <span className="label">En custodia del programa</span>
              <span className="value">{formatUsdc(custodyBaseUnits)}</span>
              <span className="tiny muted">Dinero pagado y retenido hasta la entrega.</span>
            </div>
            <div>
              <span className="label">Por despachar</span>
              <span className="value">{awaitingDispatch.length}</span>
              <span className="tiny muted">
                {awaitingDispatch.length === 1 ? "Pedido esperando tu envío." : "Pedidos esperando tu envío."}
              </span>
            </div>
            <div>
              <span className="label">En camino</span>
              <span className="value">{inTransit.length}</span>
              <span className="tiny muted">Despachados, esperando confirmación.</span>
            </div>
            <div>
              <span className="label">Ya liquidado</span>
              <span className="value">{formatUsdc(releasedBaseUnits)}</span>
              <span className="tiny muted">
                {supplier.ordersReleased === 1
                  ? "1 entrega liberada en total."
                  : `${supplier.ordersReleased} entregas liberadas en total.`}
              </span>
            </div>
          </div>
        </section>
      </Reveal>

      {overdue.length > 0 ? (
        <p className="notice notice-alert" style={{ marginTop: "var(--space-4)" }}>
          <strong>
            {overdue.length === 1 ? "Un pedido pasó su plazo." : `${overdue.length} pedidos pasaron su plazo.`}
          </strong>{" "}
          Si el pedido se vence sin despacho, el dinero vuelve a quien lo fondeó y tu contador de
          reembolsos por no envío sube.
        </p>
      ) : null}

      <section aria-labelledby="pedidos" style={{ marginTop: "var(--space-5)" }}>
        <div className="card-head">
          <h2 id="pedidos">Pedidos entrantes</h2>
          <span className="pill">
            {incoming.length} {incoming.length === 1 ? "pedido" : "pedidos"}
          </span>
        </div>

        {incoming.length === 0 ? (
          <div className="card">
            <p style={{ margin: 0 }}>
              <strong>No hay pedidos pendientes.</strong> Cuando alguien pida contra tu catálogo, el
              pedido aparece acá con su dinero en custodia.
            </p>
            <p className="tiny muted" style={{ margin: "var(--space-2) 0 0" }}>
              Tu publicación <span className="mono">{supplier.activeListing.sku}</span> sigue activa
              con {supplier.activeListing.qtyAvailable} unidades disponibles.
            </p>
          </div>
        ) : (
          <div className="stack" style={{ gap: "var(--space-4)" }}>
            {incoming.map((entry, index) => {
              const order = entry.order;
              const isOverdue =
                order.state === "Escrowed" && order.shipByUnix !== null && order.shipByUnix < nowUnix;

              return (
                <Reveal key={order.poRef} delay={Math.min(index, 4) * 0.05}>
                  <article className="card" aria-labelledby={`po-${order.poRef}`}>
                    <div className="card-head">
                      <div>
                        <h3 id={`po-${order.poRef}`} style={{ marginBottom: "var(--space-1)" }}>
                          Pedido <span className="mono">{order.poRef}</span>
                        </h3>
                        <p className="tiny muted" style={{ margin: 0 }}>
                          {entry.borrowerLabel}
                          {entry.level !== null ? ` · Nivel ${entry.level}` : ""}
                          {order.origin === "RestockAgent" ? " · origen automático" : ""}
                        </p>
                      </div>
                      <div className="row" style={{ gap: "var(--space-2)" }}>
                        {order.origin === "RestockAgent" ? <AgentPill /> : null}
                        <OrderStatePill state={order.state} />
                      </div>
                    </div>

                    <div className="grid grid-2">
                      <div className="stack">
                        <div>
                          <span className="label">En custodia del programa</span>
                          <p
                            className="value"
                            style={{ margin: 0, fontSize: "var(--step-3)", letterSpacing: "-0.03em" }}
                          >
                            {formatUsdc(order.totalBaseUnits)}
                          </p>
                          <p className="tiny muted" style={{ margin: "var(--space-1) 0 0" }}>
                            Retenido en {CUSTODY}.
                          </p>
                          <p className="tiny" style={{ margin: "var(--space-1) 0 0" }}>
                            <CustodyExplainer side="top" />
                          </p>
                          <p className="tiny" style={{ margin: "var(--space-1) 0 0" }}>
                            <a
                              href={explorerAddressUrl(order.accountRef, cluster.cluster, cluster.rpcUrl)}
                              target="_blank"
                              rel="noreferrer"
                            >
                              Ver la cuenta del pedido en el explorador
                            </a>
                          </p>
                        </div>

                        <CustodyClock
                          escrowedAtUnix={order.escrowedAtUnix}
                          shipByUnix={order.shipByUnix}
                          nowUnix={nowUnix}
                          state={order.state as "Escrowed" | "Shipped" | "Disputed"}
                        />
                      </div>

                      <dl className="kv">
                        <dt>Línea</dt>
                        <dd>
                          <span className="mono">{order.sku}</span> · {order.qty} ×{" "}
                          {formatUsdc(order.unitPriceBaseUnits)}
                        </dd>
                        <dt>Total del pedido</dt>
                        <dd>{formatUsdc(order.totalBaseUnits)}</dd>
                        <dt>Despachar antes de</dt>
                        <dd>
                          {order.shipByUnix ? formatCaracasDateTime(order.shipByUnix) : "Sin plazo"}
                          {isOverdue ? <span className="pill pill-alert" style={{ marginLeft: 8 }}>vencido</span> : null}
                        </dd>
                        <dt>Cuenta del proveedor</dt>
                        <dd>
                          Registrada en el programa{" "}
                          <span className="mono">
                            {truncateRef(supplier.accountRef, 6, 6)}
                          </span>
                          <div className="tiny">
                            <a
                              href={explorerAddressUrl(
                                supplier.accountRef,
                                cluster.cluster,
                                cluster.rpcUrl,
                              )}
                              target="_blank"
                              rel="noreferrer"
                            >
                              Ver la cuenta del proveedor en el explorador
                            </a>
                          </div>
                        </dd>
                        <dt>Cuándo cobras</dt>
                        <dd>
                          {order.state === "Released"
                            ? `Liberado: ${formatUsdc(order.totalBaseUnits)} ya salieron a tu cuenta de liquidación.`
                            : "Entra a tu cuenta de liquidación cuando quien pide confirme la entrega, o cuando venza el plazo de confirmación."}
                        </dd>
                      </dl>
                    </div>

                    {order.state === "Disputed" ? (
                      <p className="notice notice-alert" style={{ marginTop: "var(--space-3)" }}>
                        <strong>Disputa abierta.</strong> No despaches nada más. El oficial decide todo
                        o nada y el dinero queda retenido hasta esa decisión.
                      </p>
                    ) : order.state === "Shipped" ? (
                      <div className="stack" style={{ marginTop: "var(--space-3)" }}>
                        <p className="notice notice-warn" style={{ margin: 0 }}>
                          <strong>Envío marcado.</strong> Ya avisaste el despacho. Cobras cuando quien
                          pide confirme la entrega, o cuando venza el plazo de confirmación.
                        </p>
                        <div className="row tiny muted" style={{ gap: "var(--space-2)" }}>
                          <Icon name="check" size={14} />
                          <span>Pagado y en custodia</span>
                          <span aria-hidden="true">→</span>
                          <Icon name="check" size={14} />
                          <span>Enviado</span>
                          <span aria-hidden="true">→</span>
                          <span>Esperando confirmación</span>
                        </div>
                      </div>
                    ) : (
                      <div style={{ marginTop: "var(--space-3)" }}>
                        <p className="notice notice-ok">
                          El dinero ya está retenido a tu favor: despachar no depende de una promesa.
                          Cobras cuando confirmen la entrega.
                        </p>
                        <ShipComposer
                          pactRef={order.pactRef ?? entry.pactRef}
                          poRef={order.poRef}
                          qty={order.qty}
                          sku={order.sku}
                        />
                      </div>
                    )}
                  </article>
                </Reveal>
              );
            })}
          </div>
        )}

        {disputed.length > 0 ? (
          <p className="tiny muted" style={{ marginTop: "var(--space-3)" }}>
            {disputed.length === 1
              ? "1 pedido está en disputa y no se despacha."
              : `${disputed.length} pedidos están en disputa y no se despachan.`}
          </p>
        ) : null}
      </section>

      <section aria-labelledby="contadores" style={{ marginTop: "var(--space-6)" }}>
        <h2 id="contadores" className="section-rule">
          Tu historial de entregas
        </h2>
        <div className="grid grid-2">
          <div className="card">
            <div className="card-head">
              <h3 style={{ margin: 0 }}>Contadores</h3>
              <span className="pill">
                KYB vence {formatCaracasDateTime(supplier.verificationExpiresAtUnix)}
              </span>
            </div>
            <div className="grid grid-2" style={{ gap: "var(--space-3)" }}>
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
            </dl>
          </div>

          <div className="card">
            <div className="card-head">
              <h3 style={{ margin: 0 }}>Publicación activa</h3>
              <span className="pill pill-accent">{supplier.activeListing.category}</span>
            </div>
            <dl className="kv">
              <dt>SKU</dt>
              <dd className="mono">{supplier.activeListing.sku}</dd>
              <dt>Producto</dt>
              <dd>{supplier.activeListing.title}</dd>
              <dt>Precio unitario</dt>
              <dd>{formatUsdc(supplier.activeListing.unitPriceBaseUnits)}</dd>
              <dt>Disponibles</dt>
              <dd>
                {supplier.activeListing.qtyAvailable} unidades · mínimo{" "}
                {supplier.activeListing.minOrderQty} por pedido
              </dd>
            </dl>
            <p className="tiny muted" style={{ margin: "var(--space-3) 0 0" }}>
              El catálogo muestra esta publicación a quien pide; el pedido llega con el dinero ya
              retenido.
            </p>
          </div>
        </div>
      </section>

      <section className="card" aria-labelledby="liquidado" style={{ marginTop: "var(--space-5)" }}>
        <div className="card-head">
          <h2 id="liquidado" style={{ margin: 0 }}>
            Pedidos liquidados
          </h2>
          <span className="pill">
            {settled.length} {settled.length === 1 ? "entrega" : "entregas"}
          </span>
        </div>
        {settled.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            Todavía no hay entregas liquidadas. La primera liberación aparece acá con su monto y su
            vía de cobro.
          </p>
        ) : (
          <div className="table-wrap">
            <table>
              <caption>Liberaciones a tu cuenta de liquidación · datos del piloto</caption>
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

      {payableInBs.length > 0 ? (
        <section aria-labelledby="cobro-bolivares" style={{ marginTop: "var(--space-5)" }}>
          <h2 id="cobro-bolivares" className="section-rule">
            Pago en bolívares de las entregas liberadas
          </h2>
          <div className="stack" style={{ gap: "var(--space-4)" }}>
            {payableInBs.map((detail) => (
              <BolivarPayoutCard
                key={detail.order?.poRef}
                orderRef={detail.order?.poRef ?? detail.summary.pactRef}
                usdBaseUnits={detail.releasedToSupplierBaseUnits}
                mode={bolivarMode}
              />
            ))}
          </div>
        </section>
      ) : null}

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
        No despaches nunca contra una promesa verbal: el pedido se despacha contra la custodia. Datos
        de prueba; montos en dólares digitales de prueba.
      </div>
    </OpsShell>
  );
}
