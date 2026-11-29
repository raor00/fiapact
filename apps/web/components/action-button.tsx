"use client";

/**
 * One button, one requested action, one honest result.
 *
 * In fixture mode the adapter answers `status: "simulated"`. This component
 * renders that answer verbatim and never claims a confirmed chain write. The
 * `audience` prop keeps borrower surfaces free of technical vocabulary: the
 * borrower variant shows plain Spanish and hides instruction identifiers.
 */

import { useState } from "react";
import type { ReactNode } from "react";
import { getChainAdapter } from "../lib/chain/adapter";
import { emitSimulatedResult } from "../lib/dynamic/action-feedback";
import type { ActionResult, ChainAction } from "../lib/chain/types";

type Props = {
  action: ChainAction;
  children: ReactNode;
  audience?: "ops" | "borrower";
  variant?: "primary" | "ghost" | "danger" | "accent";
  disabled?: boolean;
  disabledReason?: string;
  /** Reports the result upward so a parent can render its own summary. */
  onResult?: (result: ActionResult) => void;
};

const BORROWER_SIMULATED =
  "Demostración: aquí se enviaría tu acción. Todavía no está conectada, así que no se movió dinero.";

const BORROWER_UNSIGNED =
  "Tu pedido quedó preparado, pero falta tu confirmación y el piloto todavía no la habilita. No se movió dinero.";

import { PILOT } from "../lib/honesty-labels";

/**
 * Badge per status. Never collapse `rejected`/`unsigned` into "Enviado": that is
 * exactly the lie this component exists to prevent (spec 006 C1).
 */
const STATUS_BADGE: Record<string, string> = {
  simulated: PILOT,
  unsigned: "Preparado, sin firma",
  submitted: "Confirmado · Devnet",
  rejected: "Rechazado",
};

const LIVE_STEP_MAP: Partial<Record<ChainAction["type"], string>> = {
  "request-catalog-order": "create-and-order",
  "confirm-terms": "confirm-terms",
  "fund-and-escrow": "fund-and-escrow",
  "mark-shipped": "mark-shipped",
  "confirm-delivery": "confirm-delivery",
  "daily-close": "daily-close",
};

export function ActionButton({
  action,
  children,
  audience = "ops",
  variant = "primary",
  disabled = false,
  disabledReason,
  onResult,
}: Props) {
  const [result, setResult] = useState<ActionResult | null>(null);
  const [liveProof, setLiveProof] = useState<{ url: string; slot: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const className =
    variant === "ghost"
      ? "ghost"
      : variant === "danger"
        ? "danger"
        : variant === "accent"
          ? "accent"
          : undefined;

  async function run() {
    setBusy(true);
    setError(null);
    setLiveProof(null);
    try {
      const mappedStep = LIVE_STEP_MAP[action.type];
      if (mappedStep === "create-and-order") {
        const res = await fetch("/api/devnet/execute", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            step: mappedStep,
            qty: "quantity" in action ? action.quantity : 10,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            ok?: boolean;
            explorerUrl?: string;
            slot?: number;
            summary?: string;
            instructions?: string[];
          };
          if (data.ok && data.explorerUrl) {
            const liveNext: ActionResult = {
              action,
              status: "submitted",
              simulated: false,
              signingRequired: false,
              instructions: data.instructions ?? [],
              prepared: [],
              message:
                audience === "borrower"
                  ? "Pedido creado y confirmado en Devnet. Queda listo para revisión y custodia."
                  : (data.summary ?? "Confirmado en Devnet."),
            };
            setLiveProof({ url: data.explorerUrl, slot: data.slot ?? 0 });
            setResult(liveNext);
            onResult?.(liveNext);
            return;
          }
        }
      }
      const adapter = getChainAdapter();
      const next = await adapter.submit(action);
      setResult(next);
      onResult?.(next);
      // Spec 009 D1: in fixture mode the bus has no chain to listen to, so the
      // adapter answer is the only honest source. Only `simulated` travels;
      // `unsigned` and `rejected` change no state and must not move the UI.
      emitSimulatedResult(next);
    } catch (cause) {
      setError(
        audience === "borrower"
          ? "No se pudo enviar. Intenta de nuevo en un momento."
          : `No se pudo enviar: ${(cause as Error).message}`,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <div>
        <button
          type="button"
          className={className}
          onClick={run}
          disabled={disabled || busy}
          aria-disabled={disabled || busy}
          title={disabled ? disabledReason : undefined}
        >
          {busy ? "Enviando…" : children}
        </button>
        {disabled && disabledReason ? (
          <p className="tiny muted" style={{ marginTop: "var(--space-2)" }}>
            {disabledReason}
          </p>
        ) : null}
      </div>

      <div aria-live="polite">
        {error ? <p className="notice notice-alert">{error}</p> : null}
        {result ? (
          <div className="action-result">
            <p style={{ margin: "0 0 var(--space-2)" }}>
              <strong>{STATUS_BADGE[result.status] ?? result.status}</strong>{" "}
              {audience === "borrower"
                ? result.status === "unsigned"
                  ? BORROWER_UNSIGNED
                  : result.status === "simulated"
                    ? BORROWER_SIMULATED
                    : result.message
                : result.message}
            </p>
            {liveProof && audience === "ops" ? (
              <p className="tiny" style={{ margin: "6px 0 0" }}>
                <a href={liveProof.url} target="_blank" rel="noreferrer">
                  Ver comprobante en Solana Explorer (Devnet) ↗
                </a>
              </p>
            ) : null}
            {audience === "ops" && result.instructions.length > 0 ? (
              <p className="tiny muted" style={{ margin: 0 }}>
                Instrucciones de esta acción:{" "}
                <span className="mono">{result.instructions.join(" → ")}</span>
              </p>
            ) : null}
            {audience === "ops" && result.prepared.length > 0 ? (
              <ul className="tiny muted" style={{ margin: 0, paddingLeft: "1.1em" }}>
                {result.prepared.map((item) => (
                  <li key={item.name}>
                    <span className="mono">{item.name}</span> · {item.accountCount} cuentas ·{" "}
                    {item.dataBytes} bytes · programa{" "}
                    <span className="mono">{item.programId.slice(0, 6)}…</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {result.status === "unsigned" && audience === "borrower" ? null : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
