"use client";

/**
 * Ship composer for /supplier (spec 004 §3.2 W4, §4.4).
 *
 * Order custody is the whole point: Aurora only ships what is already paid into
 * the order vault. Two deliberate steps — write the dispatch note, then tick the
 * dispatch acknowledgement — keep a fast tap from faking a shipment.
 *
 * The result block never says "enviado" unless the adapter says `submitted`.
 * It also never leaves a simulated attempt looking like a real chain write.
 */

import { useState } from "react";
import { ActionButton } from "../action-button";
import type { ActionResult } from "../../lib/chain/types";

type Props = {
  pactRef: string;
  poRef: string;
  qty: number;
  sku: string;
};

const STATUS_COPY: Record<ActionResult["status"], { title: string; detail: string; tone: string }> = {
  simulated: {
    title: "Despacho en piloto",
    detail:
      "El pedido quedó registrado en esta pantalla, pero la demostración no envió nada al programa. No se movió dinero y la custodia sigue igual.",
    tone: "notice notice-warn",
  },
  unsigned: {
    title: "Despacho preparado, sin firma",
    detail:
      "Las instrucciones del envío quedaron armadas, pero este piloto no tiene firmante. Nada salió hacia el programa y la custodia sigue igual.",
    tone: "notice notice-warn",
  },
  submitted: {
    title: "Despacho enviado",
    detail: "El clúster aceptó el envío. La custodia se libera cuando quien pide confirme la entrega.",
    tone: "notice notice-ok",
  },
  rejected: {
    title: "Despacho rechazado",
    detail:
      "El programa no aceptó esta acción. Revisa el plazo y el estado del pedido antes de intentar otra vez.",
    tone: "notice notice-alert",
  },
};

export function ShipComposer({ pactRef, poRef, qty, sku }: Props) {
  const [note, setNote] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [result, setResult] = useState<ActionResult | null>(null);

  const noteId = `nota-${poRef}`;
  const ackId = `ack-${poRef}`;

  if (result) {
    const copy = STATUS_COPY[result.status];
    return (
      <div className="stack" aria-live="polite">
        <div className={copy.tone}>
          <p style={{ margin: 0 }}>
            <strong>{copy.title}</strong> · {copy.detail}
          </p>
        </div>
        <p className="tiny muted" style={{ margin: 0 }}>
          Instrucciones de esta acción:{" "}
          <span className="mono">{result.instructions.join(" → ")}</span>
        </p>
        <div className="row">
          <button type="button" className="ghost" onClick={() => setResult(null)}>
            Volver al formulario
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="field">
        <label className="label" htmlFor={noteId}>
          Nota o foto de despacho (opcional)
        </label>
        <textarea
          id={noteId}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Ejemplo: guía de prueba 001-2026, despachado hoy."
          aria-describedby={`${noteId}-ayuda`}
        />
        <p className="tiny muted" id={`${noteId}-ayuda`} style={{ margin: "var(--space-1) 0 0" }}>
          La nota viaja como referencia del envío; en la cadena solo queda su huella.
        </p>
      </div>

      <div className="notice notice-accent">
        <label htmlFor={ackId} style={{ display: "flex", gap: "var(--space-3)", alignItems: "flex-start" }}>
          <input
            id={ackId}
            type="checkbox"
            checked={acknowledged}
            onChange={(event) => setAcknowledged(event.target.checked)}
            style={{ width: "auto", maxWidth: "none", marginTop: 3 }}
          />
          <span>
            Confirmo que entrego <strong>{qty}</strong> unidades de{" "}
            <span className="mono">{sku}</span> al transporte hoy.
          </span>
        </label>
      </div>

      <ActionButton
        audience="ops"
        variant="primary"
        action={{
          type: "mark-shipped",
          pactRef,
          shipmentNote: note.trim() === "" ? null : note.trim(),
        }}
        disabled={!acknowledged}
        disabledReason="Marca la confirmación de despacho para habilitar el botón."
        onResult={setResult}
      >
        Marcar enviado
      </ActionButton>
    </div>
  );
}
