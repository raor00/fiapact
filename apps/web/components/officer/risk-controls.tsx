"use client";

/**
 * Risk controls for /officer (spec 004 §3.2 W5, §4.5).
 *
 * Three families of control, each one stated as a consequence before the human
 * applies it: the per-line brake (freeze / release / write-off), the supplier
 * status, and the not-shipped expiry crank. The crank is labelled with the
 * direction the money takes, because that is the demo point.
 */

import { useState } from "react";
import { GuardAction } from "./guard-action";
import { ChoiceCard } from "./choice-card";
import { formatCaracasDateTime, formatUsdc } from "../../lib/chain/format";
import { PILOT_LC } from "../../lib/honesty-labels";
import type {
  FreezeAction,
  PactSummary,
  PurchaseOrderView,
  SupplierProfileView,
} from "../../lib/chain/types";

type Props = {
  activePacts: PactSummary[];
  escrowedOrders: { pactRef: string; order: PurchaseOrderView }[];
  supplier: SupplierProfileView;
  nowUnix: number;
};

const REASON_CODES = [
  { value: 1, label: "1 · Cierre atrasado" },
  { value: 2, label: "2 · Disputa abierta" },
  { value: 3, label: "3 · Revisión de cumplimiento" },
  { value: 4, label: "4 · Incumplimiento" },
];

const LINE_ACTIONS: { value: FreezeAction; title: string; consequence: string }[] = [
  {
    value: "Freeze",
    title: "Congelar la línea",
    consequence:
      "No admite Pacts nuevos, pero la deuda y los cobros existentes siguen funcionando.",
  },
  {
    value: "Release",
    title: "Liberar la línea",
    consequence: "Desbloquea la línea y vuelve a permitir Pacts nuevos.",
  },
  {
    value: "WriteOff",
    title: "Castigar por incumplimiento",
    consequence:
      "Cierra la línea como pérdida registrada. No se puede deshacer en el piloto y no crea cobros nuevos.",
  },
];

export function RiskControls({ activePacts, escrowedOrders, supplier, nowUnix }: Props) {
  const [freezeAction, setFreezeAction] = useState<FreezeAction>("Freeze");
  const [pactRef, setPactRef] = useState<string>(activePacts[0]?.pactRef ?? "");
  const [reasonCode, setReasonCode] = useState(1);

  const selected = LINE_ACTIONS.find((entry) => entry.value === freezeAction) ?? LINE_ACTIONS[0];
  const selectedPact = activePacts.find((pact) => pact.pactRef === pactRef) ?? null;
  const reasonLabel = REASON_CODES.find((code) => code.value === reasonCode)?.label ?? `${reasonCode}`;

  const supplierCopy: { status: "active" | "frozen" | "offboarded"; label: string; ban: string }[] = [
    {
      status: "frozen",
      label: "Congelar proveedor",
      ban: "Congela a Aurora: sus pedidos en custodia no se despachan y los nuevos se rechazan.",
    },
    {
      status: "active",
      label: "Reactivar proveedor",
      ban: "Reactiva a Aurora y vuelve a permitir pedidos y despachos.",
    },
    {
      status: "offboarded",
      label: "Dar de baja",
      ban: "Retira a Aurora del piloto. No admite marcha atrás y deja sus pedidos abiertos sin despacho.",
    },
  ];

  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <section aria-labelledby="control-linea">
        <div className="card-head">
          <h3 id="control-linea" style={{ margin: 0 }}>
            Congelar, liberar o castigar una línea
          </h3>
          <span className="pill">Humano en el medio</span>
        </div>

        <fieldset>
          <legend>Acción sobre la línea</legend>
          <div className="stack" style={{ gap: "var(--space-2)" }}>
            {LINE_ACTIONS.map((entry) => (
              <ChoiceCard
                key={entry.value}
                name="freeze-action"
                value={entry.value}
                checked={freezeAction === entry.value}
                onChange={(value) => setFreezeAction(value as FreezeAction)}
                title={entry.title}
              >
                {entry.consequence}
              </ChoiceCard>
            ))}
          </div>
        </fieldset>

        <div className="grid grid-2" style={{ gap: "var(--space-3)" }}>
          <div className="field">
            <label className="label" htmlFor="freeze-pact">
              Pact afectado
            </label>
            <select
              id="freeze-pact"
              value={pactRef}
              onChange={(event) => setPactRef(event.target.value)}
            >
              {activePacts.length === 0 ? <option value="">Sin Pacts activos</option> : null}
              {activePacts.map((pact) => (
                <option key={pact.pactRef} value={pact.pactRef}>
                  Pact #{pact.pactRef} · {pact.borrowerLabel} · {formatUsdc(pact.amountBaseUnits)}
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
        </div>

        <GuardAction
          key={`${freezeAction}-${pactRef}-${reasonCode}`}
          action={{ type: "freeze-line", action: freezeAction, pactRef, reasonCode }}
          label="Aplicar control"
          reviewLabel={`${selected.title}${selectedPact ? ` · Pact #${selectedPact.pactRef}` : ""}`}
          variant={freezeAction === "Release" ? "primary" : "danger"}
          disabled={pactRef === ""}
          disabledReason="No hay un Pact activo sobre el cual aplicar el control."
          consequence={
            <>
              {selected.title} {selectedPact ? `sobre el Pact #${selectedPact.pactRef}` : "sobre la línea"}{" "}
              con motivo <strong>{reasonLabel}</strong>. {selected.consequence}
            </>
          }
        />
      </section>

      <section aria-labelledby="control-proveedor">
        <div className="card-head">
          <h3 id="control-proveedor" style={{ margin: 0 }}>
            Proveedor
          </h3>
          <span
            className={
              supplier.status === "active"
                ? "pill pill-ok"
                : supplier.status === "frozen"
                  ? "pill pill-warn"
                  : "pill pill-alert"
            }
          >
            {supplier.supplierLabel} · {supplier.status}
          </span>
        </div>

        <dl className="kv" style={{ marginBottom: "var(--space-3)" }}>
          <dt>KYB</dt>
          <dd>
            {supplier.kybVerified ? `Verificado · ${PILOT_LC}` : "Pendiente"} · vence{" "}
            {formatCaracasDateTime(supplier.verificationExpiresAtUnix)}
          </dd>
          <dt>Entregas y reembolsos</dt>
          <dd>
            {supplier.ordersReleased} liberadas · {supplier.ordersRefundedNotShipped} reembolsadas por
            no envío
          </dd>
          <dt>Disputas</dt>
          <dd>
            {supplier.disputesAgainst} en contra · {supplier.disputesLost} perdidas
          </dd>
        </dl>

        <div className="row" style={{ gap: "var(--space-3)", alignItems: "flex-start" }}>
          {supplierCopy.map((entry) => (
            <GuardAction
              key={entry.status}
              action={{ type: "set-supplier-status", status: entry.status }}
              label={entry.label}
              variant={
                entry.status === "offboarded" ? "danger" : entry.status === "active" ? "primary" : "ghost"
              }
              disabled={supplier.status === entry.status}
              disabledReason="Ese es el estado actual del proveedor."
              consequence={entry.ban}
            />
          ))}
        </div>
      </section>

      <section aria-labelledby="control-vencer">
        <div className="card-head">
          <h3 id="control-vencer" style={{ margin: 0 }}>
            Vencer un pedido en custodia
          </h3>
          <span className="pill pill-warn">Reembolso automático</span>
        </div>
        <p className="tiny muted">
          Demuestra el reembolso cuando el proveedor no despacha: el dinero vuelve a quien fondeó y
          el nivel de quien pide no cambia.
        </p>

        {escrowedOrders.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            No hay pedidos en custodia ahora mismo. Cuando exista uno, aparece acá con su plazo.
          </p>
        ) : (
          <div className="stack" style={{ gap: "var(--space-3)" }}>
            {escrowedOrders.map((entry) => (
              <div
                key={entry.order.poRef}
                className="card"
                style={{ background: "var(--bg-elevated)", padding: "var(--space-3) var(--space-4)" }}
              >
                <div className="row row-between" style={{ gap: "var(--space-2)" }}>
                  <div>
                    <p style={{ margin: 0, fontWeight: 650 }}>
                      <span className="mono">{entry.order.poRef}</span> ·{" "}
                      {formatUsdc(entry.order.totalBaseUnits)}
                    </p>
                    <p className="tiny muted" style={{ margin: 0 }}>
                      {entry.order.origin === "RestockAgent"
                        ? "Pedido del agente de reposición"
                        : "Pedido con Pact"}{" "}
                      · despacho antes de{" "}
                      {entry.order.shipByUnix
                        ? formatCaracasDateTime(entry.order.shipByUnix)
                        : "sin plazo"}
                      {entry.order.shipByUnix !== null && entry.order.shipByUnix < nowUnix
                        ? " · plazo vencido"
                        : ""}
                    </p>
                  </div>
                  <GuardAction
                    action={{ type: "expire-order", pactRef: entry.pactRef }}
                    label={`Vencer ${entry.order.poRef}`}
                    reviewLabel="Vencer y reembolsar"
                    variant="ghost"
                    consequence={
                      <>
                        Se vence el pedido <span className="mono">{entry.order.poRef}</span>:{" "}
                        {formatUsdc(entry.order.totalBaseUnits)} vuelven a quien lo fondeó y el nivel
                        de quien pide no cambia.
                      </>
                    }
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
