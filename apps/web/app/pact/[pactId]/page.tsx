/**
 * /pact/[pactId] — Pact detail: custody rail, repayment observatory, money trail
 * and the settlement risk a funder actually needs to see (spec 004 §3.2 W3, §4.3).
 *
 * Every figure is a stored fact from the adapter. The risk block is derived from
 * the same facts (dispute open, ship window passed, line frozen); it never
 * predicts an outcome, it names what is still open.
 *
 * Route params are async on the pinned Next version (16): both the page and
 * `generateMetadata` await `params` before reading `pactId`.
 */

import Link from "next/link";
import { ActionButton } from "../../../components/action-button";
import { CustodyReleaseStrip } from "../../../components/dynamic/custody-release";
import { MoneyTrailDock } from "../../../components/dynamic/money-trail-dock";
import { Reveal } from "../../../components/motion/primitives";
import { OpsShell } from "../../../components/site-shell";
import { OrderStatePill, PactStatePill } from "../../../components/state-pills";
import { getChainAdapter } from "../../../lib/chain/adapter";
import { getConfig } from "../../../lib/chain/cluster";
import { ORIGIN_LABELS } from "../../../lib/chain/event-labels";
import { explorerTxUrl } from "../../../lib/chain/explorer";
import { dataSourceLabel } from "../../../lib/honesty-labels";
import {
  amountAsRatio,
  formatCaracasDateTime,
  formatCountdown,
  formatPercent,
  formatUsdc,
} from "../../../lib/chain/format";
import { legState } from "../../../lib/audit/telemetry";
import { dockStopsFor } from "../../../lib/dynamic/dock-facts";
import type { PactDetail } from "../../../lib/chain/types";
import s from "../../../components/audit/observatory.module.css";

type Props = { params: Promise<{ pactId: string }> };

export async function generateMetadata({ params }: Props) {
  const { pactId } = await params;
  return { title: `Pact #${pactId} — Fiapact` };
}

type CustodyState = "done" | "current" | "pending" | "blocked";

function custodySteps(detail: PactDetail, nowUnix: number) {
  const order = detail.order;
  const listed = detail.summary.state === "Listed" || detail.summary.state === "Draft";
  const disputed = order?.dispute != null;
  const shipped = order ? ["Shipped", "Released", "Refunded", "Disputed"].includes(order.state) : false;
  const released = BigInt(detail.releasedToSupplierBaseUnits || "0") > 0n || order?.state === "Released";
  const repaid = BigInt(detail.repaidBaseUnits || "0") > 0n;

  const states: { label: string; value: string; state: CustodyState }[] = [
    {
      label: "Fondeado",
      value: detail.fundedAtUnix ? formatCaracasDateTime(detail.fundedAtUnix) : listed ? "todavía no" : "sin fecha",
      state: detail.fundedAtUnix ? "done" : listed ? "current" : "pending",
    },
    {
      label: "En custodia",
      value: order?.escrowedAtUnix ? formatCaracasDateTime(order.escrowedAtUnix) : "sin custodia abierta",
      state: order?.escrowedAtUnix ? "done" : listed ? "pending" : "current",
    },
    {
      label: "Despacho",
      value: order
        ? shipped
          ? order.shipByUnix
            ? `enviado · plazo ${formatCaracasDateTime(order.shipByUnix)}`
            : "enviado"
          : order.shipByUnix
            ? `vence en ${formatCountdown(order.shipByUnix, nowUnix)}`
            : "sin plazo"
        : "sin pedido",
      state: disputed ? "blocked" : shipped ? "done" : order?.shipByUnix ? "current" : "pending",
    },
    {
      label: "Liberado al proveedor",
      value: released ? formatUsdc(detail.releasedToSupplierBaseUnits) : "retenido en custodia",
      state: disputed ? "blocked" : released ? "done" : order ? "current" : "pending",
    },
    {
      label: "Devolución a ti",
      value: repaid || BigInt(detail.refundedToFunderBaseUnits || "0") > 0n
        ? `${formatUsdc(detail.repaidBaseUnits)} cobrado`
        : "sin cobros todavía",
      state: repaid ? "done" : order?.state === "Refunded" ? "done" : "pending",
    },
  ];

  return states;
}

/**
 * What is still open on this Pact. Derived, never predicted: each line is true
 * only when the underlying fact is true.
 */
function settlementRisk(detail: PactDetail, nowUnix: number) {
  const bullets: string[] = [];
  const order = detail.order;
  let tone: "ok" | "warn" | "alert" = "warn";
  let title = "Riesgo abierto de este Pact";

  if (detail.summary.state === "Defaulted") {
    return {
      tone: "alert" as const,
      title: "El Pact está incumplido",
      bullets: [
        "La línea quedó bloqueada y el registro muestra el incumplimiento.",
        "Lo que no se cobró sigue visible aquí; no se recalcula ni se esconde.",
      ],
    };
  }

  if (detail.summary.state === "Repaid") {
    return {
      tone: "ok" as const,
      title: "Pact cerrado: se cobró completo",
      bullets: [
        "La devolución llegó al monto del Pact; no queda saldo pendiente.",
        "El historial sigue consultable en la auditoría pública.",
      ],
    };
  }

  if (order?.dispute) {
    tone = "alert";
    title = "Disputa abierta: el dinero sigue retenido";
    bullets.push(
      `Motivo declarado: ${order.dispute.reason}.`,
      "La decisión del oficial es todo a un lado o todo al otro; no hay reparto parcial.",
      order.dispute.evidenceRef
        ? `Prueba adjunta: ${order.dispute.evidenceRef}.`
        : "Sin adjunto: el oficial decidirá con las referencias de la cadena.",
    );
    return { tone, title, bullets };
  }

  if (order?.state === "Escrowed") {
    if (order.shipByUnix !== null && order.shipByUnix <= nowUnix) {
      bullets.push(
        "El plazo de despacho venció con el pedido todavía en custodia.",
        "Si nadie lo despacha, el pedido puede vencerse y el dinero vuelve al fondeador.",
      );
    } else if (order.shipByUnix !== null) {
      bullets.push(
        `El proveedor tiene ${formatCountdown(order.shipByUnix, nowUnix)} para despachar.`,
        "Sin despacho dentro del plazo, el pedido vence y el dinero vuelve.",
      );
    } else {
      bullets.push("El pedido está en custodia sin plazo de despacho fijado.");
    }
    bullets.push(
      "El pago al proveedor solo se libera con la confirmación de quien pide, no por el paso del tiempo en esta etapa.",
    );
  }

  if (order?.state === "Shipped" && order.confirmByUnix !== null) {
    bullets.push(
      `La confirmación de llegada vence en ${formatCountdown(order.confirmByUnix, nowUnix)}.`,
      "Si nadie confirma ni disputa, la custodia se libera por vencimiento del plazo.",
    );
  }
  if (order?.state === "Shipped" && order.confirmByUnix === null && !order.releasedByConfirmation) {
    bullets.push(
      "El pedido fue despachado y todavía no hay confirmación de llegada registrada.",
    );
  }

  if (detail.summary.state === "Frozen") {
    tone = "alert";
    title = "Línea pausada por el oficial";
    bullets.push(
      "La línea no admite pedidos nuevos mientras esté pausada.",
      "Los cobros de ventas anteriores siguen aplicándose a la devolución.",
    );
  }

  if (bullets.length === 0) {
    if (detail.summary.state === "Listed") {
      return {
        tone: "warn" as const,
        title: "Todavía no hay riesgo en curso",
        bullets: [
          "El Pact está listado y sin fondear: no hay dinero retenido.",
          "Al fondear, el monto entra en custodia del programa dirigido a este pedido.",
        ],
      };
    }
    bullets.push(
      "No hay disputas abiertas ni plazos vencidos sobre este Pact en este momento.",
      "La devolución depende de las ventas que se registren; no se proyecta ninguna.",
    );
    tone = "ok";
    title = "Sin alertas abiertas";
  }

  return { tone, title, bullets };
}

export default async function PactDetailPage({ params }: Props) {
  const { pactId } = await params;
  const adapter = getChainAdapter();
  const config = getConfig();
  const [detail, cluster, nowUnix] = await Promise.all([
    adapter.getPact(pactId),
    adapter.getClusterInfo(),
    adapter.now(),
  ]);

  if (!detail) {
    return (
      <OpsShell subtitle="Detalle del Pact">
        <h1>Pact #{pactId}</h1>
        <div className={s.empty} role="status">
          <p className={s.emptyTitle}>No hay un Pact con ese identificador en este clúster</p>
          <p className={s.emptyBody}>
            La vista no completa el detalle con datos de ejemplo. Revisá el identificador o volvé a
            la mesa de fondeo para ver lo que sí está disponible.
          </p>
          <Link className="button ghost" href="/funder">
            Ver los Pacts disponibles
          </Link>
        </div>
      </OpsShell>
    );
  }

  const amount = BigInt(detail.summary.amountBaseUnits || "1");
  const repaidRatio = amountAsRatio(detail.repaidBaseUnits, detail.summary.amountBaseUnits);
  const inventory = detail.inventory;
  const custody = custodySteps(detail, nowUnix);
  const risk = settlementRisk(detail, nowUnix);

  // Dock facts (spec 009 D3): the same legs the trail renders, plus the money
  // that is still held. Nothing is derived that the page does not already show.
  const currentStage =
    custody.find((step) => step.state === "current")?.label ??
    custody[custody.length - 1]?.label ??
    "En custodia";
  const dockStops = dockStopsFor(detail);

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

      {/* ------------------------------------------------------------ custody */}
      <Reveal>
        <section className={s.frame} aria-labelledby="custodia-rail">
          <div className={s.frameBody}>
            <div className={s.panelHead}>
              <div>
                <p className={s.panelKicker}>Ciclo del dinero</p>
                <h2 id="custodia-rail">Dónde está el dinero ahora</h2>
              </div>
              <span className="pill">{formatUsdc(detail.summary.amountBaseUnits)}</span>
            </div>
            <ol className={s.custodyRail}>
              {custody.map((step) => (
                <li key={step.label} className={s.custodyStep} data-state={step.state}>
                  <span className={s.custodyLabel}>{step.label}</span>
                  <span className={s.custodyValue}>{step.value}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </Reveal>

      {/* ---------------------------------------------------------- progress */}
      <Reveal delay={0.05}>
        <section className={s.frame} style={{ marginTop: "var(--space-4)" }} aria-labelledby="progreso">
          <div className={s.frameBody}>
            <div className={s.panelHead}>
              <div>
                <p className={s.panelKicker}>Devolución</p>
                <h2 id="progreso">Cómo va la devolución</h2>
              </div>
              <span className="pill">Sin proyecciones</span>
            </div>
            <p style={{ marginTop: 0 }}>
              Este Pact se ha cobrado un {formatPercent(repaidRatio)} (
              {formatUsdc(detail.repaidBaseUnits)} de {formatUsdc(detail.summary.amountBaseUnits)}).
              Quedan {formatUsdc(detail.outstandingBaseUnits)} por cobrar.
            </p>
            <div
              className="progress"
              role="img"
              aria-label={`Devuelto ${formatPercent(repaidRatio)} del total del Pact`}
            >
              <span style={{ width: `${Math.round(repaidRatio * 100)}%` }} />
            </div>
            <div className={s.telemetryGrid} style={{ marginTop: "var(--space-4)" }}>
              <div className={s.metric}>
                <span className={s.metricLabel}>Fondeado</span>
                <span className={s.metricValue}>{formatUsdc(detail.summary.amountBaseUnits)}</span>
                <span className={s.metricHint}>
                  {detail.fundedAtUnix
                    ? formatCaracasDateTime(detail.fundedAtUnix)
                    : "todavía no fondeado"}
                </span>
              </div>
              <div className={s.metric}>
                <span className={s.metricLabel}>Liberado al proveedor</span>
                <span className={s.metricValue}>
                  {formatUsdc(detail.releasedToSupplierBaseUnits)}
                </span>
                <span className={s.metricHint}>
                  {detail.order?.releasedByConfirmation
                    ? "por confirmación de llegada"
                    : detail.order?.state === "Released"
                      ? "por vencimiento del plazo"
                      : "retenido en custodia"}
                </span>
              </div>
              <div className={s.metric}>
                <span className={s.metricLabel}>Devuelto a ti</span>
                <span className={s.metricValue} data-tone="ok">
                  {formatUsdc(detail.repaidBaseUnits)}
                </span>
                <span className={s.metricHint}>
                  + {formatUsdc(detail.refundedToFunderBaseUnits)} por reembolso
                </span>
              </div>
              <div className={s.metric}>
                <span className={s.metricLabel}>Pendiente</span>
                <span className={s.metricValue} data-tone={repaidRatio >= 1 ? "ok" : "signal"}>
                  {formatUsdc(detail.outstandingBaseUnits)}
                </span>
                <span className={s.metricHint}>
                  {repaidRatio >= 1
                    ? "cerrado: no queda saldo"
                    : "depende de las ventas que se registren"}
                </span>
              </div>
            </div>
            {repaidRatio === 0 ? (
              <p className="tiny muted">
                Todavía no hay ventas verificadas de este Pact. Cuando {detail.summary.borrowerLabel}{" "}
                cobre por QR, su parte entra aquí el mismo día.
              </p>
            ) : null}
          </div>
        </section>
      </Reveal>

      {/* -------------------------------------------------------------- risk */}
      <section
        className={s.frame}
        style={{ marginTop: "var(--space-4)" }}
        aria-labelledby="riesgo-pact"
      >
        <div className={s.frameBody}>
          <div className={s.panelHead}>
            <div>
              <p className={s.panelKicker}>Lo que sigue abierto</p>
              <h2 id="riesgo-pact">Riesgo y protección</h2>
            </div>
            <span
              className={
                risk.tone === "alert"
                  ? "pill pill-alert"
                  : risk.tone === "ok"
                    ? "pill pill-ok"
                    : "pill pill-warn"
              }
            >
              {risk.tone === "alert" ? "atención" : risk.tone === "ok" ? "sin alertas" : "en curso"}
            </span>
          </div>
          <div className={s.riskBlock} data-tone={risk.tone}>
            <strong>{risk.title}</strong>
            <ul className={s.riskList}>
              {risk.bullets.map((bullet) => (
                <li key={bullet}>{bullet}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- trail */}
      <section
        className={s.frame}
        style={{ marginTop: "var(--space-4)" }}
        aria-labelledby="rastro"
      >
        <div className={s.frameBody}>
          <div className={s.panelHead}>
            <div>
              <p className={s.panelKicker}>Comprobantes</p>
              <h2 id="rastro">Rastro del dinero</h2>
            </div>
            <span className="pill">
              {detail.summary.amountBaseUnits === "0"
                ? "sin fondos"
                : formatUsdc(detail.summary.amountBaseUnits)}
            </span>
          </div>
          <div style={{ marginBottom: "var(--space-4)" }}>
            <CustodyReleaseStrip amountBaseUnits={detail.summary.amountBaseUnits} />
          </div>
          <ul className="stepper">
            {detail.trail.map((leg, index) => {
              const state = legState(leg, index, detail.trail.length);
              return (
                <li key={leg.stage} data-state={state}>
                  <span className="mark" aria-hidden="true">
                    {state === "blocked" ? "!" : state === "current" ? "•" : "✓"}
                  </span>
                  <div>
                    <div className="row" style={{ gap: "var(--space-2)" }}>
                      <span className="stage">{leg.stage}</span>
                      <span className="pill">{ORIGIN_LABELS[leg.origin]}</span>
                      {state === "blocked" ? <span className="pill pill-alert">en disputa</span> : null}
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
                      ) : (
                        " · sin comprobante asociado"
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* --------------------------------------------------------- inventory */}
      <section
        className={s.frame}
        style={{ marginTop: "var(--space-4)" }}
        aria-labelledby="sku"
      >
        <div className={s.frameBody}>
          <div className={s.panelHead}>
            <div>
              <p className={s.panelKicker}>Trazabilidad</p>
              <h2 id="sku">Inventario y ventas por producto</h2>
            </div>
            <span className="pill">Un SKU por pedido</span>
          </div>
          <div className="table-wrap">
            <table>
              <caption>
                {inventory.sku} · pedido {detail.summary.qty} unidades ·{" "}
                {dataSourceLabel(config.mode, config.cluster)}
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
        </div>
      </section>

      {/* ------------------------------------------------------------- order */}
      {detail.order ? (
        <section
          className={s.frame}
          style={{ marginTop: "var(--space-4)" }}
          aria-labelledby="custodia"
        >
          <div className={s.frameBody}>
            <div className={s.panelHead}>
              <div>
                <p className={s.panelKicker}>Pedido</p>
                <h2 id="custodia">Custodia del pedido</h2>
              </div>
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
              <dd>
                {detail.order.origin === "RestockAgent" ? "Agente de reposición" : "Carmen"}
              </dd>
              <dt>En custodia desde</dt>
              <dd>
                {detail.order.escrowedAtUnix
                  ? formatCaracasDateTime(detail.order.escrowedAtUnix)
                  : "Todavía no"}
              </dd>
              <dt>Plazo de envío</dt>
              <dd>
                {detail.order.shipByUnix
                  ? `${formatCaracasDateTime(detail.order.shipByUnix)} · ${formatCountdown(detail.order.shipByUnix, nowUnix)}`
                  : "Sin plazo"}
              </dd>
              <dt>Plazo de confirmación</dt>
              <dd>
                {detail.order.confirmByUnix
                  ? `${formatCaracasDateTime(detail.order.confirmByUnix)} · ${formatCountdown(detail.order.confirmByUnix, nowUnix)}`
                  : "Sin plazo"}
              </dd>
              <dt>Liberado por confirmación</dt>
              <dd>
                {detail.order.releasedByConfirmation
                  ? "Sí: la llegada se confirmó"
                  : detail.order.state === "Released"
                    ? "No: se liberó por vencimiento del plazo"
                    : "Todavía no"}
              </dd>
            </dl>

            {detail.order.dispute ? (
              <div className="notice notice-alert">
                <strong>Disputa abierta por quien pide.</strong> Motivo:{" "}
                {detail.order.dispute.reason}. El dinero sigue retenido hasta la decisión del
                oficial.
                <div className="tiny">
                  Prueba adjunta: {detail.order.dispute.evidenceRef ?? "sin adjunto"}
                </div>
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* ------------------------------------------------------------ fund */}
      {detail.summary.state === "Listed" ? (
        <section
          className={s.frame}
          style={{ marginTop: "var(--space-4)" }}
          aria-labelledby="fondear"
        >
          <div className={s.frameBody}>
            <div className={s.panelHead}>
              <div>
                <p className={s.panelKicker}>Acción</p>
                <h2 id="fondear">Fondear este Pact</h2>
              </div>
              <span className="pill pill-accent">Listo para fondear</span>
            </div>
            <p style={{ marginTop: 0 }}>
              El fondeo y la entrada en custodia se ejecutan juntos: el dinero nunca queda suelto en
              una cuenta intermedia controlada por una persona.
            </p>
            <ActionButton
              audience="ops"
              variant="accent"
              action={{ type: "fund-and-escrow", pactRef: detail.summary.pactRef }}
            >
              Fondear Pact por {formatUsdc(detail.summary.amountBaseUnits)}
            </ActionButton>
          </div>
        </section>
      ) : null}

      <MoneyTrailDock
        variant="ops"
        stageLabel={currentStage}
        amountBaseUnits={detail.summary.amountBaseUnits}
        repaidBaseUnits={detail.repaidBaseUnits}
        outstandingBaseUnits={detail.outstandingBaseUnits}
        stops={dockStops}
        simulated={config.mode === "fixture"}
        popOutHref={`/pact/${detail.summary.pactRef}/trail`}
      />

      <div className="disclosure">
        {config.mode === "fixture"
          ? "Vista fixture: cada cifra y cada comprobante son datos del piloto etiquetados. El explorador solo responde con el validador local corriendo."
          : "Vista en vivo del clúster configurado; los montos son dólares digitales de prueba."}{" "}
        Personas y comercios ficticios del piloto; nunca se publica una cifra proyectada.
      </div>
    </OpsShell>
  );
}
