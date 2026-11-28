"use client";

/**
 * Dispute ruling for /officer (spec 004 §4.5).
 *
 * The arbiter reads the three on-chain hashes next to the off-chain previews,
 * picks one of two all-or-nothing outcomes, and sees the exact consequence
 * before committing. There is no partial split in the pilot, so the panel never
 * implies one.
 */

import { useState } from "react";
import { ActionButton } from "../action-button";
import { ChoiceCard } from "./choice-card";
import { formatCaracasDateTime, formatUsdc, truncateRef } from "../../lib/chain/format";
import type { ActionResult, DisputeDecision, DisputeView } from "../../lib/chain/types";

type Props = {
  pactRef: string;
  poRef: string;
  borrowerLabel: string;
  supplierLabel: string;
  amountBaseUnits: string;
  supplierSettlementRef: string;
  dispute: DisputeView;
};

const RESULT_BADGE: Record<ActionResult["status"], { title: string; detail: string; tone: string }> = {
  simulated: {
    title: "Resolución en piloto",
    detail: "La decisión quedó registrada en esta pantalla; la demostración no envió nada al programa.",
    tone: "notice notice-warn",
  },
  unsigned: {
    title: "Resolución preparada, sin firma",
    detail: "Las instrucciones quedaron armadas, pero el piloto no tiene firmante: nada salió al programa.",
    tone: "notice notice-warn",
  },
  submitted: {
    title: "Resolución enviada",
    detail: "El clúster aceptó la resolución y el dinero se movió en la dirección elegida.",
    tone: "notice notice-ok",
  },
  rejected: {
    title: "Resolución rechazada",
    detail: "El programa no aceptó esta resolución. Revisa el estado del pedido antes de reintentar.",
    tone: "notice notice-alert",
  },
};

export function DisputeRuling({
  pactRef,
  poRef,
  borrowerLabel,
  supplierLabel,
  amountBaseUnits,
  supplierSettlementRef,
  dispute,
}: Props) {
  const [decision, setDecision] = useState<DisputeDecision | null>(null);
  const [phase, setPhase] = useState<"choose" | "review" | "done">("choose");
  const [result, setResult] = useState<ActionResult | null>(null);

  const hashes: { label: string; value: string | null; preview: string | null }[] = [
    { label: "title_hash", value: dispute.titleHashRef, preview: null },
    { label: "shipment_hash", value: dispute.shipmentHashRef, preview: dispute.shipmentRef },
    { label: "evidence_hash", value: dispute.evidenceHashRef, preview: dispute.evidenceRef },
  ];

  if (phase === "done" && result) {
    const copy = RESULT_BADGE[result.status];
    return (
      <div className="stack" aria-live="polite">
        <div className={copy.tone}>
          <p style={{ margin: 0 }}>
            <strong>{copy.title}</strong> · {copy.detail}
          </p>
        </div>
        <p className="tiny muted" style={{ margin: 0 }}>
          Decisión registrada en esta pantalla:{" "}
          {decision === "supplier"
            ? `100 % a ${supplierLabel}`
            : "100 % de vuelta a quien fondeó el pedido"}
          . Instrucciones: <span className="mono">{result.instructions.join(" → ")}</span>
        </p>
        <div className="row">
          <button
            type="button"
            className="ghost"
            onClick={() => {
              setResult(null);
              setDecision(null);
              setPhase("choose");
            }}
          >
            Volver a la disputa
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="stack" style={{ gap: "var(--space-4)" }}>
      <dl className="kv">
        <dt>Quien pide</dt>
        <dd>{borrowerLabel}</dd>
        <dt>Proveedor</dt>
        <dd>{supplierLabel}</dd>
        <dt>Motivo</dt>
        <dd>
          {dispute.reason} · abierto {formatCaracasDateTime(dispute.openedAtUnix)}
        </dd>
        <dt>Monto retenido</dt>
        <dd>{formatUsdc(amountBaseUnits)}</dd>
      </dl>

      <div className="table-wrap">
        <table>
          <caption>
            Huellas en la cadena y vista previa fuera de cadena · pedido{" "}
            <span className="mono">{poRef}</span>
          </caption>
          <thead>
            <tr>
              <th scope="col">Huella</th>
              <th scope="col">Valor</th>
              <th scope="col">Vista previa</th>
            </tr>
          </thead>
          <tbody>
            {hashes.map((row) => (
              <tr key={row.label}>
                <th scope="row" style={{ textTransform: "none", letterSpacing: 0 }}>
                  <span className="mono">{row.label}</span>
                </th>
                <td className="mono tiny">
                  {row.value ? truncateRef(row.value, 10, 8) : "sin registro"}
                </td>
                <td className="tiny muted">{row.preview ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!dispute.shipmentHashRef ? (
        <p className="notice notice-warn" style={{ margin: 0 }}>
          No hay huella de despacho para este pedido. Sin prueba de envío, la decisión se apoya solo
          en el título y en la evidencia adjunta.
        </p>
      ) : null}

      <fieldset>
        <legend>Decisión (todo o nada)</legend>
        <div className="stack" style={{ gap: "var(--space-2)" }}>
          <ChoiceCard
            name={`decision-${poRef}`}
            value="supplier"
            checked={decision === "supplier"}
            onChange={() => {
              setDecision("supplier");
              setPhase("choose");
            }}
            title={`Liberar al proveedor (100 %)`}
          >
            Se liberan {formatUsdc(amountBaseUnits)} a {supplierLabel} en su cuenta de liquidación{" "}
            <span className="mono">{truncateRef(supplierSettlementRef, 6, 6)}</span>. El pedido queda
            liberado y la decisión no se puede revertir en el piloto.
          </ChoiceCard>
          <ChoiceCard
            name={`decision-${poRef}`}
            value="origin"
            checked={decision === "origin"}
            onChange={() => {
              setDecision("origin");
              setPhase("choose");
            }}
            title="Devolver al origen (100 %)"
          >
            Se devuelven {formatUsdc(amountBaseUnits)} a quien fondeó el pedido. El pedido queda
            reembolsado y el Pact se cancela; el nivel de quien pide no cambia.
          </ChoiceCard>
        </div>
      </fieldset>

      {phase === "choose" ? (
        <div>
          <button
            type="button"
            disabled={decision === null}
            aria-disabled={decision === null}
            onClick={() => setPhase("review")}
          >
            Revisar resolución
          </button>
          {decision === null ? (
            <p className="tiny muted" style={{ margin: "var(--space-1) 0 0" }}>
              Elige una de las dos decisiones para continuar.
            </p>
          ) : null}
        </div>
      ) : null}

      {phase === "review" && decision ? (
        <div className="notice notice-accent" role="group" aria-label="Confirmar resolución">
          <p className="tiny" style={{ margin: 0 }}>
            <strong>Vas a resolver la disputa del pedido {poRef}:</strong>{" "}
            {decision === "supplier"
              ? `${formatUsdc(amountBaseUnits)} al proveedor ${supplierLabel}.`
              : `${formatUsdc(amountBaseUnits)} de vuelta a quien fondeó el pedido.`}{" "}
            Es una sola transacción y no hay reparto parcial.
          </p>
          <div className="row" style={{ marginTop: "var(--space-3)" }}>
            <ActionButton
              audience="ops"
              variant={decision === "origin" ? "danger" : "primary"}
              action={{ type: "resolve-dispute", pactRef, decision }}
              onResult={(next) => {
                setResult(next);
                setPhase("done");
              }}
            >
              {decision === "supplier" ? "Liberar al proveedor" : "Devolver al origen"}
            </ActionButton>
            <button type="button" className="ghost" onClick={() => setPhase("choose")}>
              Volver
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
