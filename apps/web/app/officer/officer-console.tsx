"use client";

/**
 * /officer console (spec 004 §3.2 W5, §4.5).
 *
 * Four panels: confirm terms, resolve disputes (all-or-nothing), risk controls
 * and the agent brake. Every action goes through the same adapter seam, so the
 * live wiring replaces the transport, not these screens.
 */

import { useState } from "react";
import { ActionButton } from "../../components/action-button";
import { formatCaracasDateTime, formatUsdc, truncateRef } from "../../lib/chain/format";
import type {
  DisputeDecision,
  FreezeAction,
  PactDetail,
  PactSummary,
  PurchaseOrderView,
  RestockPolicyView,
  SupplierProfileView,
} from "../../lib/chain/types";

type Props = {
  drafts: PactSummary[];
  activePacts: PactSummary[];
  disputes: PactDetail[];
  escrowedOrders: { pactRef: string; order: PurchaseOrderView }[];
  supplier: SupplierProfileView;
  policy: RestockPolicyView;
};

const REASON_CODES = [
  { value: 1, label: "1 · Cierre atrasado" },
  { value: 2, label: "2 · Disputa abierta" },
  { value: 3, label: "3 · Revisión de cumplimiento" },
  { value: 4, label: "4 · Incumplimiento" },
];

export function OfficerConsole({
  drafts,
  activePacts,
  disputes,
  escrowedOrders,
  supplier,
  policy,
}: Props) {
  const [freezeAction, setFreezeAction] = useState<FreezeAction>("Freeze");
  const [reasonCode, setReasonCode] = useState(1);
  const [pactRef, setPactRef] = useState(activePacts[0]?.pactRef ?? "1042");

  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <section className="card" aria-labelledby="terminos">
        <div className="card-head">
          <h2 id="terminos">1 · Confirmar términos</h2>
          <span className="pill">Draft → Listed</span>
        </div>
        <p className="tiny muted">
          Un Pact de catálogo solo se lista si tiene su pedido vinculado. Sin pedido, la confirmación
          se rechaza en el programa.
        </p>
        {drafts.length === 0 ? (
          <p className="muted">No hay Pacts en borrador.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <caption>Pacts en borrador esperando revisión humana</caption>
              <thead>
                <tr>
                  <th scope="col">Pact</th>
                  <th scope="col">Quien pide</th>
                  <th scope="col">Línea</th>
                  <th className="num" scope="col">
                    Monto
                  </th>
                  <th scope="col">Acción</th>
                </tr>
              </thead>
              <tbody>
                {drafts.map((pact) => (
                  <tr key={pact.pactRef}>
                    <th scope="row" style={{ textTransform: "none", letterSpacing: 0 }}>
                      #{pact.pactRef}
                    </th>
                    <td>
                      {pact.borrowerLabel} · Nivel {pact.level}
                    </td>
                    <td className="tiny">
                      <span className="mono">{pact.sku}</span> · {pact.qty} u.
                    </td>
                    <td className="num">{formatUsdc(pact.amountBaseUnits)}</td>
                    <td>
                      <ActionButton
                        audience="ops"
                        action={{ type: "confirm-terms", pactRef: pact.pactRef }}
                      >
                        Confirmar términos
                      </ActionButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card" aria-labelledby="disputas">
        <div className="card-head">
          <h2 id="disputas">2 · Disputas abiertas</h2>
          <span className="pill pill-alert">Todo o nada</span>
        </div>
        {disputes.length === 0 ? (
          <p className="muted">No hay disputas abiertas.</p>
        ) : (
          disputes.map((detail) => {
            const order = detail.order;
            if (!order?.dispute) return null;
            return (
              <article key={order.poRef} className="card">
                <div className="card-head">
                  <h3>
                    Pedido <span className="mono">{order.poRef}</span>
                  </h3>
                  <span className="pill pill-alert">{formatUsdc(order.totalBaseUnits)} retenidos</span>
                </div>
                <dl className="kv">
                  <dt>Quien pide</dt>
                  <dd>{detail.summary.borrowerLabel}</dd>
                  <dt>Proveedor</dt>
                  <dd>{detail.summary.supplierLabel}</dd>
                  <dt>Motivo</dt>
                  <dd>
                    {order.dispute.reason} · abierto {formatCaracasDateTime(order.dispute.openedAtUnix)}
                  </dd>
                  <dt>Título (title_hash)</dt>
                  <dd className="mono tiny">{truncateRef(order.dispute.titleHashRef, 10, 8)}</dd>
                  <dt>Despacho (shipment_hash)</dt>
                  <dd className="mono tiny">
                    {order.dispute.shipmentHashRef
                      ? truncateRef(order.dispute.shipmentHashRef, 10, 8)
                      : "—"}
                  </dd>
                  <dt>Prueba (evidence_hash)</dt>
                  <dd className="mono tiny">
                    {order.dispute.evidenceHashRef
                      ? truncateRef(order.dispute.evidenceHashRef, 10, 8)
                      : "—"}
                  </dd>
                  <dt>Vista previa fuera de cadena</dt>
                  <dd className="tiny">
                    {order.dispute.evidenceRef ?? "sin adjunto"} ·{" "}
                    {order.dispute.shipmentRef ?? "sin nota de despacho"}
                  </dd>
                </dl>
                <p className="notice notice-warn">
                  La decisión es 100 % a una parte: al proveedor o de vuelta al origen. No hay
                  repartos parciales en el piloto.
                </p>
                <div className="row">
                  {(
                    [
                      { decision: "supplier" as DisputeDecision, label: "Liberar al proveedor (100%)" },
                      { decision: "origin" as DisputeDecision, label: "Devolver al origen (100%)" },
                    ] satisfies { decision: DisputeDecision; label: string }[]
                  ).map((option) => (
                    <ActionButton
                      key={option.decision}
                      audience="ops"
                      variant={option.decision === "origin" ? "danger" : "primary"}
                      action={{
                        type: "resolve-dispute",
                        pactRef: detail.summary.pactRef,
                        decision: option.decision,
                      }}
                    >
                      {option.label}
                    </ActionButton>
                  ))}
                </div>
              </article>
            );
          })
        )}
      </section>

      <section className="card" aria-labelledby="riesgo">
        <div className="card-head">
          <h2 id="riesgo">3 · Controles de riesgo</h2>
          <span className="pill">Humano en el medio</span>
        </div>

        <div className="grid grid-2">
          <div className="stack">
            <h3>Congelar, liberar o castigar una línea</h3>
            <div className="field">
              <label className="label" htmlFor="freeze-action">
                Acción
              </label>
              <select
                id="freeze-action"
                value={freezeAction}
                onChange={(event) => setFreezeAction(event.target.value as FreezeAction)}
              >
                <option value="Freeze">Congelar (no admite Pacts nuevos, sí cobra)</option>
                <option value="Release">Liberar y desbloquear</option>
                <option value="WriteOff">Castigar y cerrar por incumplimiento</option>
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="freeze-pact">
                Pact afectado (opcional)
              </label>
              <select id="freeze-pact" value={pactRef} onChange={(event) => setPactRef(event.target.value)}>
                {activePacts.map((pact) => (
                  <option key={pact.pactRef} value={pact.pactRef}>
                    Pact #{pact.pactRef} · {pact.state}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="reason">
                Código de motivo
              </label>
              <select
                id="reason"
                value={reasonCode}
                onChange={(event) => setReasonCode(Number(event.target.value))}
              >
                {REASON_CODES.map((code) => (
                  <option key={code.value} value={code.value}>
                    {code.label}
                  </option>
                ))}
              </select>
            </div>
            <ActionButton
              audience="ops"
              variant={freezeAction === "Release" ? "primary" : "danger"}
              action={{ type: "freeze-line", action: freezeAction, pactRef, reasonCode }}
            >
              Aplicar control
            </ActionButton>
          </div>

          <div className="stack">
            <h3>Proveedor y plazos</h3>
            <dl className="kv">
              <dt>Proveedor</dt>
              <dd>{supplier.supplierLabel}</dd>
              <dt>KYB</dt>
              <dd>
                {supplier.kybVerified ? "Verificado · simulado" : "Pendiente"} · estado{" "}
                {supplier.status}
              </dd>
              <dt>Reembolsos por no envío</dt>
              <dd>{supplier.ordersRefundedNotShipped}</dd>
            </dl>
            <div className="row">
              <ActionButton
                audience="ops"
                variant="ghost"
                action={{ type: "set-supplier-status", status: "frozen" }}
              >
                Congelar proveedor
              </ActionButton>
              <ActionButton
                audience="ops"
                variant="ghost"
                action={{ type: "set-supplier-status", status: "active" }}
              >
                Reactivar proveedor
              </ActionButton>
              <ActionButton
                audience="ops"
                variant="ghost"
                action={{ type: "set-supplier-status", status: "offboarded" }}
              >
                Dar de baja
              </ActionButton>
            </div>

            <h3 style={{ marginTop: "var(--space-4)" }}>Vencer un pedido en custodia</h3>
            <p className="tiny muted">
              Demuestra el reembolso automático cuando el proveedor no despacha: el dinero vuelve a
              quien fondeó y el nivel de quien pide no cambia.
            </p>
            {escrowedOrders.length === 0 ? (
              <p className="muted">No hay pedidos en custodia ahora mismo.</p>
            ) : (
              escrowedOrders.map((entry) => (
                <ActionButton
                  key={entry.order.poRef}
                  audience="ops"
                  variant="ghost"
                  action={{ type: "expire-order", pactRef: entry.pactRef }}
                >
                  Vencer {entry.order.poRef}
                </ActionButton>
              ))
            )}
          </div>
        </div>
      </section>

      <section className="card" aria-labelledby="freno">
        <div className="card-head">
          <h2 id="freno">4 · Freno de agentes</h2>
          <span className="pill pill-alert">Global</span>
        </div>
        <p>
          El freno global detiene a todos los agentes de reposición de la plataforma. Apagar la
          política de una persona es local a ella y lo puede hacer la propia Carmen.
        </p>
        <dl className="kv">
          <dt>Política de Carmen</dt>
          <dd>
            {policy.revoked ? "Apagada por ella" : policy.active ? "Activa" : "Sin configurar"}
          </dd>
          <dt>Pedidos abiertos del agente</dt>
          <dd>{policy.openOrders}</dd>
          <dt>Freno global</dt>
          <dd>{policy.agentPaused ? "Pausados" : "Operando"}</dd>
        </dl>
        <div className="row">
          <ActionButton audience="ops" action={{ type: "revoke-restock-policy" }}>
            Apagar la política de Carmen
          </ActionButton>
          <ActionButton
            audience="ops"
            variant="danger"
            action={{ type: "set-agents-paused", paused: true }}
          >
            Pausar todos los agentes
          </ActionButton>
          <ActionButton
            audience="ops"
            variant="ghost"
            action={{ type: "set-agents-paused", paused: false }}
          >
            Reanudar agentes
          </ActionButton>
        </div>
      </section>
    </div>
  );
}
