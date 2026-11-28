"use client";

/**
 * Shipping panel for /supplier (spec 004 §3.2 W4, §4.4).
 *
 * The supplier only ships what is already paid into custody. The optional note
 * is a fixture-level reference; on the live wiring it becomes the shipment hash
 * computed off chain.
 */

import { useState } from "react";
import { ActionButton } from "../../components/action-button";

export function ShipPanel({ pactRef, poRef }: { pactRef: string; poRef: string }) {
  const [note, setNote] = useState("");

  return (
    <div className="stack">
      <div className="field">
        <label className="label" htmlFor={`nota-${poRef}`}>
          Nota de despacho o foto (opcional)
        </label>
        <textarea
          id={`nota-${poRef}`}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Ejemplo: guía de prueba 001-2026, despachado hoy."
        />
      </div>
      <ActionButton
        audience="ops"
        action={{ type: "mark-shipped", pactRef, shipmentNote: note.trim() === "" ? null : note.trim() }}
      >
        Marcar enviado
      </ActionButton>
    </div>
  );
}
