"use client";

/**
 * /borrower/pact — "Tu Pact y entrega" (spec 004 §3.1 B3, §4.1 steps 3-4).
 *
 * Delivery custody, the ship-by / confirm-by countdown in Caracas time, the
 * confirmation guardrail and the borrower-only dispute path. No addresses, no
 * signatures, no identifiers, and no points of any kind.
 */

import { useState } from "react";
import { ActionButton } from "../../../components/action-button";
import { CONFIRM_GUARDRAIL, CUSTODY } from "../../../lib/borrower-copy";
import { formatCaracasTime, formatCountdown, formatUsdc } from "../../../lib/chain/format";
import type { DisputeReason, PactDetail } from "../../../lib/chain/types";

type Props = {
  detail: PactDetail;
  nowUnix: number;
  supplierLabel: string;
  /** Spanish plural of the product being delivered ("forros", "cajas"). */
  itemNoun: string;
  levelUp: { fromLevel: number; toLevel: number; limitBaseUnits: string } | null;
};

const STAGES = [
  "En revisión",
  "Buscando fondeo",
  "Pagado y en custodia",
  "Enviado",
  "Entregado",
  "Pagado completo",
] as const;

const REASONS: { value: DisputeReason; label: string }[] = [
  { value: "ShortQuantity", label: "Llegó menos de lo que pedí" },
  { value: "WrongItem", label: "No es lo que pedí" },
  { value: "Damaged", label: "Llegó dañado" },
];

function stageIndex(detail: PactDetail): number {
  const { state, orderState } = detail.summary;
  if (state === "Repaid") return 5;
  // Repaying means the goods were released and the borrower is paying back, so
  // the delivery stages are done and the final stage is still pending.
  if (state === "Repaying" || state === "Frozen") return 4;
  if (orderState === "Disputed") return 3;
  if (orderState === "Released") return 4;
  if (orderState === "Shipped") return 3;
  if (orderState === "Escrowed") return 2;
  if (state === "Funded") return 1;
  if (state === "Listed") return 1;
  return 0;
}

export function PactPanel({ detail, nowUnix, supplierLabel, itemNoun, levelUp }: Props) {
  const [reviewed, setReviewed] = useState(false);
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [reason, setReason] = useState<DisputeReason>("WrongItem");
  const [note, setNote] = useState("");

  const current = stageIndex(detail);
  const order = detail.order;
  const qty = detail.summary.qty;
  const outstanding = detail.outstandingBaseUnits;
  const shipped = order?.state === "Shipped" || order?.state === "Released";
  const released = order?.state === "Released";
  const disputed = order?.state === "Disputed";
  // Confirm is meaningful while the goods are on the way (or still escrowed);
  // once released or disputed the action is closed (spec 006 M2).
  const canConfirm = order?.state === "Shipped" || order?.state === "Escrowed";

  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <section className="card" aria-labelledby="estado">
        <div className="card-head">
          <h2 id="estado">
            Tu Pact: {detail.summary.qty} {itemNoun}
          </h2>
          <span className={released ? "pill pill-ok" : "pill pill-accent"}>
            {released ? "Entregado" : "En curso"}
          </span>
        </div>

        <p className="notice">
          {released ? (
            <>
              <strong>Entregado y liberado.</strong> Tu pedido pasó por la {CUSTODY} que llegó bien.
              Ahora se devuelve con un porcentaje de cada venta.
            </>
          ) : disputed ? (
            <>
              <strong>Hay un problema con este pedido.</strong> El dinero sigue guardado y en
              custodia del programa hasta que el oficial decida.
            </>
          ) : (
            <>
              <strong>Pagado y en custodia.</strong> El dinero está en {CUSTODY}. {supplierLabel}{" "}
              tiene hasta las {order?.shipByUnix ? formatCaracasTime(order.shipByUnix) : "—"} para
              enviar.
            </>
          )}
        </p>

        <ul className="stepper">
          {STAGES.map((stage, index) => (
            <li
              key={stage}
              data-state={
                index < current
                  ? "done"
                  : index === current
                    ? disputed
                      ? "blocked"
                      : "current"
                    : "todo"
              }
            >
              <span className="mark" aria-hidden="true">
                {index < current ? "✓" : index + 1}
              </span>
              <div>
                <div className="stage">
                  {stage}
                  {index === current ? <span className="tiny muted"> · aquí estás</span> : null}
                </div>
                <div className="detail">
                  {stage === "Pagado y en custodia"
                    ? `El dinero no pasa por tus manos: va directo al proveedor cuando confirmes.`
                    : stage === "Enviado"
                      ? `${supplierLabel} avisó que despachó tu pedido. Revísalo al recibirlo.`
                      : stage === "Entregado"
                        ? "Llegó y lo confirmaste. El proveedor cobra y tú empiezas a devolver."
                        : stage === "Pagado completo"
                          ? "Cuando termines de devolver, el programa te sube el nivel solo."
                          : ""}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="card" aria-labelledby="cuentas">
        <div className="card-head">
          <h2 id="cuentas">Tus cuentas claras</h2>
          <span className="pill">Dólares digitales de prueba</span>
        </div>
        <div className="grid grid-3">
          <div className="stat">
            <span className="label">Te queda por devolver</span>
            <span className="value">{formatUsdc(outstanding)}</span>
          </div>
          <div className="stat">
            <span className="label">Ya devolviste</span>
            <span className="value">{formatUsdc(detail.repaidBaseUnits)}</span>
          </div>
          <div className="stat">
            <span className="label">En tu estante</span>
            <span className="value">
              {detail.inventory.onHandQty} {itemNoun}
            </span>
          </div>
        </div>
        <dl className="kv" style={{ marginTop: "var(--space-3)" }}>
          <dt>Producto</dt>
          <dd>
            {qty} × {itemNoun} ({detail.inventory.sku})
          </dd>
          <dt>Proveedor</dt>
          <dd>{supplierLabel}</dd>
          <dt>Total del pedido</dt>
          <dd>{formatUsdc(detail.summary.amountBaseUnits)}</dd>
          <dt>Envío</dt>
          <dd>
            {shipped
              ? "Despachado"
              : `Vence en ${formatCountdown(order?.shipByUnix ?? null, nowUnix)}`}
          </dd>
          <dt>Confirmación</dt>
          <dd>
            {released
              ? "Confirmada"
              : order?.confirmByUnix
                ? `Tienes ${formatCountdown(order.confirmByUnix, nowUnix)} para confirmar`
                : "Sin plazo todavía"}
          </dd>
        </dl>
        <p className="tiny muted">
          Hora de referencia: {formatCaracasTime(nowUnix)} (Caracas). Los plazos del piloto son
          cortos para poder demostrar los avisos.
        </p>
      </section>

      <section className="card" aria-labelledby="nivel">
        <div className="card-head">
          <h2 id="nivel">Tu nivel</h2>
          <span className="pill pill-ok">Nivel {detail.summary.level}</span>
        </div>
        {levelUp && levelUp.toLevel > levelUp.fromLevel ? (
          <p>
            Empezaste en el Nivel {levelUp.fromLevel} y ahora estás en el{" "}
            <strong>Nivel {levelUp.toLevel}</strong> con un tope de{" "}
            {formatUsdc(detail.summary.limitBaseUnits)} por Pact.
          </p>
        ) : (
          <p>
            Estás en el <strong>Nivel {detail.summary.level}</strong> con un tope de{" "}
            {formatUsdc(detail.summary.limitBaseUnits)} por Pact.
          </p>
        )}
        <p className="tiny muted">
          El nivel no se compra ni se negocia: lo calcula el programa cuando devuelves a tiempo y
          confirmas que la mercancía llegó bien.
        </p>
      </section>

      <section className="card" aria-labelledby="confirmar">
        <div className="card-head">
          <h2 id="confirmar">¿Llegó tu pedido?</h2>
          {released ? <span className="pill pill-ok">Ya confirmado</span> : null}
        </div>

        {released ? (
          <p className="notice notice-ok">
            Confirmaste esta entrega. {supplierLabel} cobró{" "}
            {formatUsdc(detail.releasedToSupplierBaseUnits)} y tú tienes{" "}
            {detail.inventory.onHandQty} {itemNoun} en el estante.
          </p>
        ) : null}

        <p className="notice notice-warn">
          <strong>{CONFIRM_GUARDRAIL}</strong> Al confirmar, el dinero guardado
          se le paga al proveedor y no se puede deshacer desde esta pantalla.
        </p>

        <label className="row" style={{ gap: "var(--space-2)", marginBottom: "var(--space-3)" }}>
          <input
            type="checkbox"
            checked={reviewed}
            onChange={(event) => setReviewed(event.target.checked)}
            style={{ width: "auto", maxWidth: "none" }}
          />
          <span>Sí, revisé la mercancía y está como la pedí.</span>
        </label>

        <div className="row">
          <ActionButton
            audience="borrower"
            action={{ type: "confirm-delivery", pactRef: detail.summary.pactRef }}
            disabled={!reviewed || !canConfirm}
            disabledReason={
              released
                ? "Esta entrega ya está confirmada."
                : disputed
                  ? "Esta entrega está en reclamo; decide el oficial."
                  : order?.state === "Draft"
                    ? "Todavía no hay un pedido pagado que confirmar."
                    : "Marca la casilla después de revisar la mercancía."
            }
          >
            Llegó bien, es lo que pedí
          </ActionButton>

          <button
            type="button"
            className="ghost"
            disabled={!canConfirm}
            onClick={() => setDisputeOpen((value) => !value)}
            aria-expanded={disputeOpen}
            aria-controls="disputa"
          >
            Hay un problema
          </button>
        </div>

        {disputeOpen ? (
          <div id="disputa" className="card" style={{ marginTop: "var(--space-4)" }}>
            <h3>Cuéntanos qué pasó</h3>
            <p className="tiny muted">
              El dinero se queda guardado hasta que el oficial de cumplimiento revise. Puedes
              describirlo con tus palabras.
            </p>
            <div className="field">
              <label className="label" htmlFor="motivo">
                ¿Qué problema tiene el pedido?
              </label>
              <select
                id="motivo"
                value={reason}
                onChange={(event) => setReason(event.target.value as DisputeReason)}
              >
                {REASONS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="nota">
                Describe el problema (opcional)
              </label>
              <textarea
                id="nota"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Ejemplo: llegaron 28 de los 40."
              />
            </div>
            <ActionButton
              audience="borrower"
              variant="danger"
              action={{
                type: "open-dispute",
                pactRef: detail.summary.pactRef,
                reason,
                evidenceNote: note.trim() === "" ? null : note.trim(),
              }}
            >
              Abrir el reclamo
            </ActionButton>
          </div>
        ) : null}
      </section>
    </div>
  );
}
