"use client";

/**
 * /borrower/restock — "Reponer solo lo que vendo" (spec 004 §3.1 B6, §4.1 step 7).
 *
 * The agent only reorders units the borrower actually sold, from her own sales
 * reserve, inside her caps. The kill switch is one big red button and the copy
 * says exactly what happens after it.
 */

import { useState } from "react";
import { ActionButton } from "../../../components/action-button";
import { AGENT_OFF_STATE, RESERVE_LABEL, TEST_CURRENCY } from "../../../lib/borrower-copy";
import {
  formatCaracasDateTime,
  formatUsdc,
  parseMajorUnitsToBaseUnits,
} from "../../../lib/chain/format";
import type { AgentActivityItem, RestockPolicyView } from "../../../lib/chain/types";

type Props = {
  policy: RestockPolicyView;
  activity: AgentActivityItem[];
  subtitle: string;
};

export function RestockPanel({ policy, activity, subtitle }: Props) {
  const [reorderPoint, setReorderPoint] = useState(policy.reorderPoint);
  const [maxPerOrder, setMaxPerOrder] = useState(policy.maxPerOrderQty);
  // Carmen types dollars; the conversion to base units happens once, here.
  const [reserveInput, setReserveInput] = useState("20");
  const reserveBaseUnits = parseMajorUnitsToBaseUnits(reserveInput) ?? "0";

  const aboveReorderPoint = policy.onHandQty > reorderPoint;

  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <section className="card" aria-labelledby="politica">
        <div className="card-head">
          <h2 id="politica">{subtitle}</h2>
          <span className={policy.active && !policy.revoked ? "pill pill-ok" : "pill pill-warn"}>
            {policy.revoked ? "Apagada" : policy.active ? "Activa" : "Sin configurar"}
          </span>
        </div>

        <p className="tiny muted">
          Así está configurada tu reposición automática hoy. Solo pide lo que ya vendiste, nunca más
          de tu tope y nunca con dinero del fondeador.
        </p>

        <dl className="kv">
          <dt>Producto</dt>
          <dd>
            {policy.sku} · {policy.supplierLabel}
          </dd>
          <dt>Cuándo pedir</dt>
          <dd>Cuando te queden {policy.reorderPoint} unidades o menos</dd>
          <dt>Máximo por pedido</dt>
          <dd>{policy.maxPerOrderQty} unidades</dd>
          <dt>Tope por día</dt>
          <dd>{formatUsdc(policy.dailyCapBaseUnits)}</dd>
          <dt>Solo lo que vendí</dt>
          <dd>
            {policy.requireVerifiedSales
              ? "Sí: solo cuentan las ventas cobradas con QR"
              : "No: también cuentan las ventas declaradas"}
          </dd>
          <dt>En el estante ahora</dt>
          <dd>
            {policy.onHandQty} unidades · vendiste {policy.recentlySoldQty} desde el último pedido
          </dd>
          <dt>Pedidos abiertos del agente</dt>
          <dd>{policy.openOrders}</dd>
        </dl>

        {aboveReorderPoint ? (
          <p className="notice notice-warn">
            Todavía te quedan {policy.onHandQty} unidades, así que el agente no va a pedir nada. Pide
            cuando bajes a {reorderPoint}.
          </p>
        ) : (
          <p className="notice notice-ok">
            Ya estás en el punto de reposición: el agente puede pedir hasta {policy.maxPerOrderQty}{" "}
            unidades dentro de tu tope diario.
          </p>
        )}
      </section>

      <section className="card" aria-labelledby="topes">
        <div className="card-head">
          <h2 id="topes">Cambiar mis topes</h2>
          <span className="pill">Tú mandas</span>
        </div>
        <div className="field-inline">
          <div className="field">
            <label className="label" htmlFor="reorder">
              Pedir cuando queden
            </label>
            <input
              id="reorder"
              type="number"
              inputMode="numeric"
              min={1}
              max={policy.maxPerOrderQty}
              value={reorderPoint}
              onChange={(event) => {
                const next = Number.parseInt(event.target.value, 10);
                setReorderPoint(Number.isFinite(next) && next > 0 ? next : 1);
              }}
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="max-order">
              Máximo por pedido
            </label>
            <input
              id="max-order"
              type="number"
              inputMode="numeric"
              min={1}
              value={maxPerOrder}
              onChange={(event) => {
                const next = Number.parseInt(event.target.value, 10);
                setMaxPerOrder(Number.isFinite(next) && next > 0 ? next : 1);
              }}
            />
          </div>
        </div>
        <ActionButton
          audience="borrower"
          action={{
            type: "set-restock-policy",
            sku: policy.sku,
            reorderPoint,
            maxPerOrderQty: maxPerOrder,
          }}
        >
          Guardar mis topes
        </ActionButton>
      </section>

      <section className="card" aria-labelledby="reserva">
        <div className="card-head">
          <h2 id="reserva">Tu reserva de ventas</h2>
          <span className="pill">{TEST_CURRENCY}</span>
        </div>
        <p>
          <strong>{RESERVE_LABEL}.</strong> El agente paga con esta reserva, no con el dinero del
          fondeador.
        </p>
        <dl className="kv">
          <dt>Disponible en tu reserva</dt>
          <dd>{formatUsdc(policy.reserveBaseUnits)}</dd>
          <dt>Guardado en custodia del programa</dt>
          <dd>{formatUsdc(policy.reserveInCustodyBaseUnits)} (pedido del agente en curso)</dd>
        </dl>
        <div className="field-inline" style={{ marginTop: "var(--space-3)" }}>
          <div className="field">
            <label className="label" htmlFor="reserve-amount">
              Cuánto quieres apartar (en dólares)
            </label>
            <input
              id="reserve-amount"
              type="text"
              inputMode="decimal"
              value={reserveInput}
              onChange={(event) => setReserveInput(event.target.value)}
              aria-describedby="reserve-help"
              placeholder="20"
            />
            <p className="tiny muted" id="reserve-help" style={{ margin: "var(--space-1) 0 0" }}>
              {parseMajorUnitsToBaseUnits(reserveInput) === null
                ? "Escribe un monto con hasta dos decimales, por ejemplo 20 o 20,50."
                : `Se apartarán ${formatUsdc(reserveBaseUnits)} de dólares digitales de prueba.`}
            </p>
          </div>
        </div>
        <ActionButton
          audience="borrower"
          action={{ type: "fund-restock-reserve", amountBaseUnits: reserveBaseUnits }}
          disabled={reserveBaseUnits === "0"}
          disabledReason="Escribe un monto mayor que cero para apartar."
        >
          Apartar este dinero
        </ActionButton>
      </section>

      <section className="card" aria-labelledby="apagar">
        <div className="card-head">
          <h2 id="apagar">Freno de la reposición</h2>
          <span className="pill">Siempre disponible</span>
        </div>
        <p>
          Apagar la reposición automática no te pide permiso a nadie y no afecta tu Pact. El próximo
          intento del agente se rechaza y no se hace ningún pedido nuevo.
        </p>
        <ActionButton audience="borrower" variant="danger" action={{ type: "revoke-restock-policy" }}>
          Apagar reposición automática
        </ActionButton>
        {policy.revoked || !policy.active ? (
          <p className="notice notice-warn">{AGENT_OFF_STATE}</p>
        ) : null}
        {policy.agentPaused ? (
          <p className="notice notice-alert">
            El oficial puso un freno general: todos los agentes están pausados. No se hará ningún
            pedido nuevo.
          </p>
        ) : null}
      </section>

      <section className="card" aria-labelledby="actividad">
        <div className="card-head">
          <h2 id="actividad">Lo que hizo el agente</h2>
          <span className="pill">En palabras claras</span>
        </div>
        <ul className="stack" style={{ listStyle: "none", padding: 0 }}>
          {activity.map((item) => (
            <li key={`${item.atUnix}-${item.orderRef ?? item.explanation.slice(0, 12)}`}>
              <p style={{ margin: 0 }}>{item.explanation}</p>
              <p className="tiny muted" style={{ margin: 0 }}>
                {formatCaracasDateTime(item.atUnix)} (Caracas)
                {item.orderRef ? ` · pedido ${item.orderRef}` : ""}
                {item.amountBaseUnits ? ` · ${formatUsdc(item.amountBaseUnits)}` : ""}
              </p>
            </li>
          ))}
          {activity.length === 0 ? <li>Todavía el agente no ha hecho nada.</li> : null}
        </ul>
      </section>

      <div className="disclosure">
        La reposición automática usa solo tus ventas verificadas y tu propio dinero, dentro de tus
        topes. Montos en {TEST_CURRENCY}.
      </div>
    </div>
  );
}
