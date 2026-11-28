"use client";

/**
 * The "Cobrar en bolívares" card (spec 014 §2, §4; corrected by 014a B-03/B-05/B-06).
 *
 * One released order, one payout, four honest steps: cotizar → enviar → esperar la
 * confirmación → liquidado. The card renders exactly the intent the route returned
 * and nothing else, so it cannot invent an amount, a state or a settlement.
 *
 * What this component deliberately does NOT send: an amount, an order state or a
 * destination. The body is `{action, orderRef}`; the server reads the order and the
 * supplier from the chain adapter (refutation B-05). The `usdBaseUnits` prop is a
 * display hint for the pre-quote state only.
 *
 * `unknown` is parked, never retried: the card offers only "Ver el estado", because
 * the network may already have paid. `reversed` and `failed` may be quoted again —
 * those outcomes moved no bolívares to the supplier.
 *
 * All visible text comes from `lib/rails/bolivar/copy.ts`.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  BENEFICIARY_LABEL,
  BENEFICIARY_NOTE,
  CARD_BODY,
  CARD_DISCLAIMER,
  CARD_TITLE,
  FUNDING_LINE,
  MODE_CHIP_PILOT,
  MODE_CHIP_SANDBOX,
  PAYOUT_CTA,
  PILOT_MODE_LINE,
  QUOTE_CTA,
  REFRESH_CTA,
  RETRY_QUOTE_CTA,
  SANDBOX_RESOLVE_CTA,
  beneficiaryLine,
  intentHeadline,
  intentTone,
  settlementReferenceLine,
} from "../../lib/rails/bolivar/copy";
import { formatBsMinor } from "../../lib/rails/bolivar/amounts";
import type { BolivarPayoutIntent } from "../../lib/rails/bolivar/types";

type Props = {
  /** Solana order code the released escrow belongs to. */
  orderRef: string;
  /** Display hint only: the server re-reads the released amount from the chain. */
  usdBaseUnits: string;
  /**
   * Resolved on the server from `BOLIVAR_CONNECT_*`; never a key, only the mode. It
   * is the starting value: the route's answer is authoritative and replaces it, so a
   * page pre-rendered without the key cannot lie once the key exists.
   */
  mode: "piloto" | "sandbox";
};

type RouteAnswer = {
  ok?: boolean;
  mode?: "piloto" | "sandbox";
  intent?: BolivarPayoutIntent | null;
  message?: string;
  notes?: string[];
};

type Action = "quote" | "payout" | "status" | "sandbox-resolve";

const POLL_INTERVAL_MS = 6_000;
const POLL_ATTEMPTS = 20;

const TONE_CLASS: Record<ReturnType<typeof intentTone>, string> = {
  ok: "pill pill-ok",
  warn: "pill pill-warn",
  alert: "pill pill-alert",
  neutral: "pill",
};

export function BolivarPayoutCard({ orderRef, usdBaseUnits, mode: initialMode }: Props) {
  const [mode, setMode] = useState<"piloto" | "sandbox">(initialMode);
  const [intent, setIntent] = useState<BolivarPayoutIntent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const pollAttempts = useRef(0);

  const run = useCallback(
    async (action: Action) => {
      setBusy(true);
      setError(null);
      try {
        const response = await fetch("/api/bolivar/payout", {
          method: "POST",
          headers: { "content-type": "application/json" },
          // Action and order only. The server owns the amount, the state and the
          // destination; anything else sent here is ignored by construction.
          body: JSON.stringify({ action, orderRef }),
        });
        const answer = (await response.json()) as RouteAnswer;
        if (answer.mode === "piloto" || answer.mode === "sandbox") setMode(answer.mode);
        if (answer.intent !== undefined && answer.intent !== null) setIntent(answer.intent);
        setNotes(Array.isArray(answer.notes) ? answer.notes : []);
        setError(answer.ok === false ? (answer.message ?? "No se pudo completar la acción.") : null);
      } catch {
        setError("No se pudo hablar con el servidor. No se envió ningún pago.");
      } finally {
        setBusy(false);
      }
    },
    [orderRef],
  );

  // The outcome is asynchronous by contract, so a submitted or unknown payout is
  // re-read a few times. The poll stops on any terminal state and never re-sends a
  // payout: it only reads.
  useEffect(() => {
    if (intent === null || (intent.state !== "submitted" && intent.state !== "unknown")) {
      pollAttempts.current = 0;
      return;
    }
    if (intent.paymentId === null) return;
    const timer = setInterval(() => {
      if (pollAttempts.current >= POLL_ATTEMPTS) {
        clearInterval(timer);
        return;
      }
      pollAttempts.current += 1;
      void run("status");
    }, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [intent, run]);

  const state = intent?.state ?? "draft";
  // Quoting is free and, in pilot mode, answers on screen without leaving the app.
  const canQuote = state === "draft" || state === "quoted" || state === "failed" || state === "reversed";
  const canPayout = mode === "sandbox" && state === "quoted";
  const canRefresh =
    mode === "sandbox" &&
    (state === "submitted" || state === "unknown") &&
    intent?.paymentId != null;
  const canResolve = canRefresh;
  const referenceLine = intent === null ? null : settlementReferenceLine(intent);

  return (
    <article className="card" aria-labelledby={`bolivar-${orderRef}`}>
      <div className="card-head">
        <div>
          <h3 id={`bolivar-${orderRef}`} style={{ marginBottom: "var(--space-1)" }}>
            {CARD_TITLE}
          </h3>
          <p className="tiny muted" style={{ margin: 0 }}>
            Pedido <span className="mono">{orderRef}</span>
          </p>
        </div>
        <span className={mode === "sandbox" ? "pill pill-accent" : "pill"}>
          {mode === "sandbox" ? MODE_CHIP_SANDBOX : MODE_CHIP_PILOT}
        </span>
      </div>

      <p style={{ margin: "0 0 var(--space-2)" }}>{CARD_BODY}</p>
      <p className="tiny muted" style={{ margin: "0 0 var(--space-3)" }}>
        {FUNDING_LINE}
      </p>

      <dl className="kv">
        <dt>Monto liberado</dt>
        <dd>
          {intent?.deliverBsMinor != null ? (
            formatBsMinor(intent.deliverBsMinor)
          ) : (
            <>
              Se calcula al cotizar, con la tasa del momento.
              <div className="tiny muted">
                Verificado en la cadena para el pedido <span className="mono">{orderRef}</span>
                {usdBaseUnits !== "" ? " · monto en dólares digitales de prueba" : ""}.
              </div>
            </>
          )}
        </dd>
        <dt>{BENEFICIARY_LABEL}</dt>
        <dd>
          {intent !== null ? (
            <>
              {beneficiaryLine(intent)}
              <div className="tiny muted">{BENEFICIARY_NOTE}</div>
            </>
          ) : (
            "Se asigna al cotizar: el destino de prueba del proveedor."
          )}
        </dd>
        <dt>Estado</dt>
        <dd>
          <span className={TONE_CLASS[intent === null ? "neutral" : intentTone(intent)]}>
            {intent === null ? "Sin cotizar todavía" : intentHeadline(intent)}
          </span>
          {referenceLine !== null ? <div className="tiny muted mono">{referenceLine}</div> : null}
        </dd>
      </dl>

      {mode === "piloto" ? (
        <p className="notice" style={{ marginTop: "var(--space-3)" }}>
          {PILOT_MODE_LINE}
        </p>
      ) : null}

      {error !== null ? (
        <p className="notice notice-alert" style={{ marginTop: "var(--space-3)" }}>
          <strong>No se completó.</strong> {error}
        </p>
      ) : null}

      {notes.length > 0 ? (
        <ul className="tiny muted" style={{ margin: "var(--space-3) 0 0", paddingLeft: "1.1rem" }}>
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      ) : null}

      <div className="row" style={{ gap: "var(--space-2)", marginTop: "var(--space-3)", flexWrap: "wrap" }}>
        <button
          type="button"
          className="button"
          onClick={() => void run("quote")}
          disabled={busy || !canQuote}
          aria-disabled={busy || !canQuote}
        >
          {state === "quoted" || state === "failed" || state === "reversed" ? RETRY_QUOTE_CTA : QUOTE_CTA}
        </button>
        <button
          type="button"
          className="button accent"
          onClick={() => void run("payout")}
          disabled={busy || !canPayout}
          aria-disabled={busy || !canPayout}
        >
          {PAYOUT_CTA}
        </button>
        <button
          type="button"
          className="button ghost"
          onClick={() => void run("status")}
          disabled={busy || !canRefresh}
          aria-disabled={busy || !canRefresh}
        >
          {REFRESH_CTA}
        </button>
        <button
          type="button"
          className="button ghost"
          onClick={() => void run("sandbox-resolve")}
          disabled={busy || !canResolve}
          aria-disabled={busy || !canResolve}
        >
          {SANDBOX_RESOLVE_CTA}
        </button>
      </div>

      <p className="tiny muted" style={{ margin: "var(--space-3) 0 0" }}>
        {CARD_DISCLAIMER}
      </p>
    </article>
  );
}
