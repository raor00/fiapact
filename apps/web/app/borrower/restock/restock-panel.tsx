"use client";

/**
 * /borrower/restock — "Reponer solo lo que vendo" (spec 004 §3.1 B6, §4.1 step 7).
 *
 * Three plain-Spanish questions, answered in order: when does the agent order,
 * how much can it order, and whose money does it spend. The rule card updates as
 * Carmen edits her caps, so she sees the policy she is about to save. The kill
 * switch is a two-step red action and the copy says exactly what happens after
 * it.
 */

import { useState } from "react";
import type { CSSProperties } from "react";
import styles from "../../../components/borrower/borrower.module.css";
import { ActionButton } from "../../../components/action-button";
import { ConfirmActionDialog } from "../../../components/dynamic/confirm-action-dialog";
import { AgentExplainPopover } from "../../../components/dynamic/agent-explain-popover";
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
  const nextOrderQty = Math.min(maxPerOrder, Math.max(0, policy.recentlySoldQty));
  const offState = policy.revoked || !policy.active;

  return (
    <div className="stack" style={{ gap: "var(--space-4)" }}>
      <section className={`card ${styles.enter}`} aria-labelledby="politica">
        <div className="card-head">
          <h2 id="politica">{subtitle}</h2>
          <span className={policy.active && !policy.revoked ? "pill pill-ok" : "pill pill-warn"}>
            {policy.revoked ? "Apagada" : policy.active ? "Activa" : "Sin configurar"}
          </span>
        </div>

        <p className="tiny muted" style={{ marginTop: 0 }}>
          Así decide el agente, en tres pasos. Solo pide lo que ya vendiste, nunca más de tu tope y
          nunca con dinero del fondeador.
        </p>

        <div className={styles.ruleGrid}>
          <div className={styles.ruleStep}>
            <span className={styles.ruleNumber}>Paso 1 · cuándo</span>
            <span className={styles.ruleValue}>
              {reorderPoint} unidades o menos
            </span>
            <span className={styles.subtle}>En el estante. Ahora tienes {policy.onHandQty}.</span>
          </div>
          <div className={styles.ruleStep}>
            <span className={styles.ruleNumber}>Paso 2 · cuánto</span>
            <span className={styles.ruleValue}>Hasta {maxPerOrder} unidades</span>
            <span className={styles.subtle}>
              Y nunca más de lo que vendiste desde el último pedido.
            </span>
          </div>
          <div className={styles.ruleStep}>
            <span className={styles.ruleNumber}>Paso 3 · con qué</span>
            <span className={styles.ruleValue}>{formatUsdc(policy.dailyCapBaseUnits)} al día</span>
            <span className={styles.subtle}>Solo con tu reserva de ventas.</span>
          </div>
        </div>

        <div className="notice" style={{ marginTop: "var(--space-4)" }}>
          <strong>Si te quedan {reorderPoint} unidades o menos</strong>, el agente pide hasta{" "}
          {maxPerOrder} unidades, solo de lo que vendiste
          {policy.requireVerifiedSales ? " por QR" : " (también lo declarado)"} y nunca más de{" "}
          {formatUsdc(policy.dailyCapBaseUnits)} al día.
        </div>

        <dl className="kv" style={{ marginTop: "var(--space-4)" }}>
          <dt>Producto</dt>
          <dd>
            {policy.sku} · {policy.supplierLabel}
          </dd>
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
          <dt>Guardado en custodia del programa</dt>
          <dd>{formatUsdc(policy.reserveInCustodyBaseUnits)} (pedido del agente en curso)</dd>
        </dl>

        {aboveReorderPoint ? (
          <p className="notice notice-warn" style={{ marginBottom: 0 }}>
            Todavía te quedan {policy.onHandQty} unidades, así que el agente no va a pedir nada. Pide
            cuando bajes a {reorderPoint}.
          </p>
        ) : (
          <p className="notice notice-ok" style={{ marginBottom: 0 }}>
            Ya estás en el punto de reposición: el agente puede pedir hasta {policy.maxPerOrderQty}{" "}
            unidades dentro de tu tope diario.
          </p>
        )}
      </section>

      <section className="card" aria-labelledby="simulacion">
        <div className="card-head">
          <h2 id="simulacion">Qué haría hoy el agente</h2>
          <span className="pill">En palabras claras</span>
        </div>
        <p className="tiny" style={{ marginTop: 0 }}>
          <AgentExplainPopover
            soldQty={policy.recentlySoldQty}
            leftQty={policy.onHandQty}
            reorderPoint={reorderPoint}
            orderedQty={nextOrderQty}
            dailyCapBaseUnits={policy.dailyCapBaseUnits}
          />
        </p>
        {aboveReorderPoint ? (
          <p style={{ margin: 0 }}>
            <strong>Nada.</strong> Te quedan {policy.onHandQty} unidades y el agente solo se mueve en{" "}
            {reorderPoint} o menos. No gasta tu reserva ni toca tu Pact.
          </p>
        ) : nextOrderQty > 0 ? (
          <p style={{ margin: 0 }}>
            <strong>Pediría hasta {nextOrderQty} unidades.</strong> Es lo que vendiste desde el
            último pedido ({policy.recentlySoldQty}) dentro de tu máximo por pedido ({maxPerOrder}).
            El dinero sale de tu reserva y queda en custodia del programa hasta que confirmes lo que
            llegue.
          </p>
        ) : (
          <p style={{ margin: 0 }}>
            <strong>Nada todavía.</strong> No hay ventas verificadas suficientes desde el último
            pedido para que el agente reponga.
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
        <p className={styles.subtle} aria-live="polite">
          Con estos valores, el agente pediría cuando te queden {reorderPoint} unidades o menos, hasta{" "}
          {maxPerOrder} por pedido, dentro del tope diario de {formatUsdc(policy.dailyCapBaseUnits)}.
        </p>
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
        <div className="grid grid-2">
          <div className="stat">
            <span className="label">Disponible en tu reserva</span>
            <span className="value">{formatUsdc(policy.reserveBaseUnits)}</span>
          </div>
          <div className="stat">
            <span className="label">Guardado en custodia del programa</span>
            <span className="value">{formatUsdc(policy.reserveInCustodyBaseUnits)}</span>
            <p className={styles.subtle}>Pedido del agente en curso.</p>
          </div>
        </div>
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

      <section className={`card ${styles.killCard}`} aria-labelledby="apagar">
        <div className="card-head">
          <h2 id="apagar">Freno de la reposición</h2>
          <span className="pill">Siempre disponible</span>
        </div>
        <p>
          Apagar la reposición automática no te pide permiso a nadie y no afecta tu Pact. El próximo
          intento del agente se rechaza y no se hace ningún pedido nuevo.
        </p>

        {offState ? (
          <p className="notice notice-warn" style={{ margin: 0 }}>
            {AGENT_OFF_STATE}
          </p>
        ) : (
          <ConfirmActionDialog
            audience="borrower"
            variant="danger"
            label="Apagar reposición automática"
            title="¿Apagar la reposición automática?"
            consequence={
              <>
                <strong>Después de apagarla</strong>, el agente no vuelve a pedir nada hasta que la
                enciendas de nuevo. Tu Pact y tu reserva no se tocan.
              </>
            }
            confirmLine="No se hará ningún pedido nuevo."
            action={{ type: "revoke-restock-policy" }}
          />
        )}

        {policy.agentPaused ? (
          <p className="notice notice-alert" style={{ marginBottom: 0 }}>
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
        {activity.length === 0 ? (
          <div className={styles.emptyState}>
            <strong>Todavía el agente no ha hecho nada.</strong>
            <p style={{ margin: 0 }}>
              Cuando reponga algo, aquí aparece qué pidió, cuándo y por cuánto, en palabras claras.
            </p>
          </div>
        ) : (
          <ul className={`stagger ${styles.activityList}`} style={{ "--stagger-step": "80ms" } as CSSProperties}>
            {activity.map((item) => (
              <li
                key={`${item.atUnix}-${item.orderRef ?? item.explanation.slice(0, 12)}`}
                className={`stagger-item rise ${styles.activityItem}`}
                data-quiet={item.orderRef ? undefined : "true"}
              >
                <span className={styles.activityDot} aria-hidden="true" />
                <div>
                  <p style={{ margin: 0 }}>{item.explanation}</p>
                  <p className="tiny muted" style={{ margin: 0 }}>
                    {formatCaracasDateTime(item.atUnix)} (Caracas)
                    {item.orderRef ? ` · pedido ${item.orderRef}` : ""}
                    {item.amountBaseUnits ? ` · ${formatUsdc(item.amountBaseUnits)}` : ""}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="disclosure">
        La reposición automática usa solo tus ventas verificadas y tu propio dinero, dentro de tus
        topes. Montos en {TEST_CURRENCY}.
      </div>
    </div>
  );
}
