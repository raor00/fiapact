"use client";

/**
 * Two-step guard for every officer action (spec 004 §3.2 W5, §4.5; spec 009 §3 M5).
 *
 * Compliance moves are irreversible in the pilot: a freeze, a write-off, a
 * supplier offboarding or a global agent pause must never be one stray click
 * away. The trigger opens the shared confirmation modal, which states the
 * consequence in plain Spanish and only then offers the real submit.
 *
 * The result block is the honest one: `simulated` and `unsigned` both say the
 * action did not reach the program, and only `submitted` reads as sent.
 */

import { useState } from "react";
import type { ReactNode } from "react";
import { ConfirmActionDialog } from "../dynamic/confirm-action-dialog";
import type { ActionResult, ChainAction } from "../../lib/chain/types";
import { PILOT } from "../../lib/honesty-labels";

type Props = {
  action: ChainAction;
  label: string;
  reviewLabel?: string;
  /** What this action does, stated before the human commits to it. */
  consequence: ReactNode;
  variant?: "primary" | "ghost" | "danger" | "accent";
  disabled?: boolean;
  disabledReason?: string;
};

const RESULT_BADGE: Record<ActionResult["status"], { title: string; tone: string }> = {
  simulated: { title: PILOT, tone: "notice notice-warn" },
  unsigned: { title: "Preparado, sin firma", tone: "notice notice-warn" },
  submitted: { title: "Enviado", tone: "notice notice-ok" },
  rejected: { title: "Rechazado", tone: "notice notice-alert" },
};

export function GuardAction({
  action,
  label,
  reviewLabel,
  consequence,
  variant = "primary",
  disabled = false,
  disabledReason,
}: Props) {
  const [result, setResult] = useState<ActionResult | null>(null);

  return (
    <div className="stack" style={{ gap: "var(--space-2)" }}>
      <ConfirmActionDialog
        action={action}
        label={label}
        title={`Confirmar: ${label}`}
        consequence={consequence}
        reviewLabel={reviewLabel}
        variant={variant}
        disabled={disabled}
        disabledReason={disabledReason}
        onResult={setResult}
      />

      {result ? (
        <div aria-live="polite" className="stack" style={{ gap: "var(--space-2)" }}>
          <div className={RESULT_BADGE[result.status].tone} style={{ padding: "var(--space-3)" }}>
            <p style={{ margin: 0 }}>
              <strong>{RESULT_BADGE[result.status].title}</strong> · {result.message}
            </p>
          </div>
          {result.instructions.length > 0 ? (
            <p className="tiny muted" style={{ margin: 0 }}>
              Instrucciones: <span className="mono">{result.instructions.join(" → ")}</span>
            </p>
          ) : null}
          {result.prepared.length > 0 ? (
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
          <div className="row">
            <button type="button" className="ghost" onClick={() => setResult(null)}>
              Cerrar
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
