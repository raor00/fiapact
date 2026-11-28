/**
 * /pact/[pactId] — Pact detail: money trail, per-SKU inventory and the calm
 * numeric progress the funder looks at (spec 004 §3.2 W3, §4.3 step 4).
 *
 * NOTE: `params` is synchronous here, which matches Next 14. If the pinned
 * version turns out to be Next 15, make the signature
 * `{ params }: { params: Promise<{ pactId: string }> }` and `await params`.
 */

import Link from "next/link";
import { ActionButton } from "../../../components/action-button";
import { OpsShell } from "../../../components/site-shell";
import { OrderStatePill, PactStatePill } from "../../../components/state-pills";
import { getChainAdapter } from "../../../lib/chain/adapter";
import { getConfig } from "../../../lib/chain/cluster";
import { ORIGIN_LABELS } from "../../../lib/chain/event-labels";
import { explorerTxUrl } from "../../../lib/chain/explorer";
import {
  amountAsRatio,
  formatCaracasDateTime,
  formatPercent,
  formatUsdc,
} from "../../../lib/chain/format";

type Props = { params: { pactId: string } };

export async function generateMetadata({ params }: Props) {
  return { title: `Pact #${params.pactId} — Fiapact` };
}

export default async function PactDetailPage({ params }: Props) {
  const adapter = getChainAdapter();
  const config = getConfig();
  const [detail, cluster] = await Promise.all([
    adapter.getPact(params.pactId),
    adapter.getClusterInfo(),
  ]);

  if (!detail) {
    return (
      <OpsShell subtitle="Detalle del Pact">
        <h1>Pact #{params.pactId}</h1>
        <p className="notice notice-warn">
          No hay un Pact con ese identificador en este clúster.{" "}
          <Link href="/funder">Volver a los Pacts disponibles</Link>.
        </p>
      </OpsShell>
    );
  }

  const amount = BigInt(detail.summary.amountBaseUnits || "1");
  const repaid = BigInt(detail.repaidBaseUnits);
  const repaidRatio = amountAsRatio(detail.repaidBaseUnits, detail.summary.amountBaseUnits);
  const inventory = detail.inventory;

  return (
    <OpsShell subtitle={`Pact #${detail.summary.pactRef}`}>
      <div className="page-head">
        <div>
          <h1>Pact #{detail.summary.pactRef}</h1>
          <p>
            {detail.summary.borrowerLabel} · Negocio · Nivel {detail.summary.level} ·{" "}
            {detail.summary.supplierLabel}
          </p>
        </div>
        <div className="row">
          <PactStatePill state={detail.summary.state} />
          {detail.order ? <OrderStatePill state={detail.order.state} /> : null}
        </div>
      </div>

      <section className="card" aria-labelledby="progreso">
        <div className="card-head">
          <h2 id="progreso">Cómo va la devolución</h2>
          <span className="pill">Sin proyecciones</span>
        </div>
        <p>
          Este Pact se ha cobrado un {formatPercent(repaidRatio)} ({formatUsdc(detail.repaidBaseUnits)}{" "}
          de {formatUsdc(detail.summary.amountBaseUnits)}). Quedan{" "}
          {formatUsdc(detail.outstandingBaseUnits)} por cobrar.
        </p>
        <div
          className="progress"
          role="img"
          aria-label={`Devuelto ${formatPercent(repaidRatio)} del total del Pact`}
        >
          <span style={{ width: `${Math.round(repaidRatio * 100)}%` }} />
        </div>
        <div className="grid grid-4" style={{ marginTop: "var(--space-4)" }}>
          <div className="stat">
            <span className="label">Fondeado</span>
            <span className="value">{formatUsdc(detail.summary.amountBaseUnits)}</span>
          </div>
          <div className="stat">
            <span className="label">Liberado al proveedor</span>
            <span className="value">{formatUsdc(detail.releasedToSupplierBaseUnits)}</span>
          </div>
          <div className="stat">
            <span className="label">Devuelto a ti</span>
            <span className="value">{formatUsdc(detail.refundedToFunderBaseUnits)}</span>
          </div>
          <div className="stat">
            <span className="label">Pendiente</span>
            <span className="value">{formatUsdc(detail.outstandingBaseUnits)}</span>
          </div>
        </div>
        {repaid === 0n ? (
          <p className="tiny muted">
            Todavía no hay ventas verificadas de este Pact. Cuando Carmen cobre por QR, su parte entra
            aquí el mismo día.
          </p>
        ) : null}
      </section>

      <section className="card" aria-labelledby="rastro">
        <div className="card-head">
          <h2 id="rastro">Rastro del dinero</h2>
          <span className="pill">
            {detail.summary.amountBaseUnits === "0" ? "Sin fondos" : formatUsdc(detail.summary.amountBaseUnits)}
          </span>
        </div>
        <ul className="stepper">
          {detail.trail.map((leg) => (
            <li key={leg.stage} data-state="done">
              <span className="mark" aria-hidden="true">
                ✓
              </span>
              <div>
                <div className="stage">
                  {leg.stage} · <span className="pill">{ORIGIN_LABELS[leg.origin]}</span>
                </div>
                <div className="detail">
                  {leg.from} → {leg.to}
                  {leg.amountBaseUnits ? ` · ${formatUsdc(leg.amountBaseUnits)}` : ""}
                </div>
                <div className="tiny muted">
                  {leg.detail}
                  {leg.events.length > 0 ? ` · ${leg.events.join(" + ")}` : ""}
                  {leg.signatureRef ? (
                    <>
                      {" · "}
                      <a
                        href={explorerTxUrl(leg.signatureRef, cluster.cluster, cluster.rpcUrl)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        comprobante en el explorador
                      </a>
                    </>
                  ) : null}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="card" aria-labelledby="sku">
        <div className="card-head">
          <h2 id="sku">Inventario y ventas por producto</h2>
          <span className="pill">Un SKU por pedido</span>
        </div>
        <div className="table-wrap">
          <table>
            <caption>
              {inventory.sku} · pedido {detail.summary.qty} unidades · datos de prueba
            </caption>
            <thead>
              <tr>
                <th scope="col">SKU</th>
                <th className="num" scope="col">
                  Pedido
                </th>
                <th className="num" scope="col">
                  Entregado
                </th>
                <th className="num" scope="col">
                  Vendido por QR
                </th>
                <th className="num" scope="col">
                  Vendido declarado
                </th>
                <th className="num" scope="col">
                  En el estante
                </th>
                <th className="num" scope="col">
                  Reposición abierta
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row" style={{ textTransform: "none", letterSpacing: 0 }}>
                  <span className="mono">{inventory.sku}</span>
                </th>
                <td className="num">{inventory.orderedQty}</td>
                <td className="num">{inventory.deliveredQty}</td>
                <td className="num">{inventory.soldVerifiedQty}</td>
                <td className="num">{inventory.soldDeclaredQty}</td>
                <td className="num">{inventory.onHandQty}</td>
                <td className="num">{inventory.openOrderQty}</td>
              </tr>
            </tbody>
          </table>
        </div>
        {inventory.oversoldQty > 0 ? (
          <p className="notice notice-alert">
            Sobrevendido: +{inventory.oversoldQty} — bloqueado para reposición.
          </p>
        ) : null}
      </section>

      {detail.order ? (
        <section className="card" aria-labelledby="custodia">
          <div className="card-head">
            <h2 id="custodia">Custodia del pedido</h2>
            <OrderStatePill state={detail.order.state} />
          </div>
          <dl className="kv">
            <dt>Pedido</dt>
            <dd className="mono">{detail.order.poRef}</dd>
            <dt>Línea</dt>
            <dd>
              {detail.order.qty} × {formatUsdc(detail.order.unitPriceBaseUnits)} ={" "}
              {formatUsdc(detail.order.totalBaseUnits)}
            </dd>
            <dt>Origen</dt>
            <dd>{detail.order.origin === "RestockAgent" ? "Agente de reposición" : "Carmen"}</dd>
            <dt>En custodia desde</dt>
            <dd>
              {detail.order.escrowedAtUnix
                ? formatCaracasDateTime(detail.order.escrowedAtUnix)
                : "Todavía no"}
            </dd>
            <dt>Plazo de envío</dt>
            <dd>
              {detail.order.shipByUnix
                ? formatCaracasDateTime(detail.order.shipByUnix)
                : "Sin plazo"}
            </dd>
            <dt>Liberado por confirmación</dt>
            <dd>
              {detail.order.releasedByConfirmation
                ? "Sí: Carmen confirmó que llegó bien"
                : detail.order.state === "Released"
                  ? "No: se liberó por vencimiento del plazo"
                  : "Todavía no"}
            </dd>
          </dl>

          {detail.order.dispute ? (
            <div className="notice notice-alert">
              <strong>Disputa abierta por quien pide.</strong> Motivo:{" "}
              {detail.order.dispute.reason}. El dinero sigue retenido hasta la decisión del oficial.
              <div className="tiny">
                Prueba adjunta: {detail.order.dispute.evidenceRef ?? "sin adjunto"}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {detail.summary.state === "Listed" ? (
        <section className="card" aria-labelledby="fondear">
          <div className="card-head">
            <h2 id="fondear">Fondear este Pact</h2>
            <span className="pill pill-accent">Listo para fondear</span>
          </div>
          <p>
            El fondeo y la entrada en custodia se ejecutan juntos: el dinero nunca queda suelto en una
            cuenta intermedia controlada por una persona.
          </p>
          <ActionButton
            audience="ops"
            variant="accent"
            action={{ type: "fund-and-escrow", pactRef: detail.summary.pactRef }}
          >
            Fondear Pact
          </ActionButton>
        </section>
      ) : null}

      <div className="disclosure">
        {config.mode === "fixture"
          ? "Vista fixture: cada cifra y cada comprobante son datos de prueba etiquetados. El explorador solo responde con el validador local corriendo."
          : "Vista en vivo del clúster configurado; los montos son dólares digitales de prueba."}
      </div>
    </OpsShell>
  );
}
