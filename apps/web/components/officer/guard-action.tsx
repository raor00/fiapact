"use client";

/**
 * Two-step guard for every officer action (spec 004 §3.2 W5, §4.5).
 *
 * Compliance moves are irreversible in the pilot: a freeze, a write-off, a
 * supplier offboarding or a global agent pause must never be one stray click
 * away. The trigger opens a review card that states the consequence in plain
 * Spanish and only then offers the real submit.
 *
 * The result block is the honest one: `simulated` and `unsigned` both say the
 * action did not reach the program, and only `submitted` reads as sent.
 */

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ActionButton } from "../action-button";
import type { ActionResult, ChainAction } from "../../lib/chain/types";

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
  simulated: { title: "Simulado", tone: "notice notice-warn" },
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
  const [phase, setPhase] = useState<"idle" | "review" | "done">("idle");
  const [result, setResult] = useState<ActionResult | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const reviewRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (phase === "review") reviewRef.current?.focus();
    if (phase === "done") resultRef.current?.focus();
  }, [phase]);

  const triggerClass =
    variant === "ghost"
      ? "ghost"
      : variant === "danger"
        ? "danger"
        : variant === "accent"
          ? "accent"
          : undefined;

  function reopen() {
    setResult(null);
    setPhase("review");
  }

  function cancel() {
    setPhase("idle");
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  }

  return (
    <div className="stack" style={{ gap: "var(--space-2)" }}>
      {phase === "idle" ? (
        <div>
          <button
            ref={triggerRef}
            type="button"
            className={triggerClass}
            onClick={() => setPhase("review")}
            disabled={disabled}
            aria-disabled={disabled}
            aria-expanded={false}
            title={disabled ? disabledReason : undefined}
          >
            {label}
          </button>
          {disabled && disabledReason ? (
            <p className="tiny muted" style={{ margin: "var(--space-1) 0 0" }}>
              {disabledReason}
            </p>
          ) : null}
        </div>
      ) : null}

      {phase === "review" ? (
        <div
          ref={reviewRef}
          tabIndex={-1}
          className="notice notice-accent"
          role="group"
          aria-label={`Confirmar: ${label}`}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              cancel();
            }
          }}
        >
          <p className="tiny" style={{ margin: 0 }}>
            <strong>Antes de aplicar:</strong> {consequence}
          </p>
          <div className="row" style={{ marginTop: "var(--space-3)" }}>
            <ActionButton
              audience="ops"
              variant={variant}
              action={action}
              onResult={(next) => {
                setResult(next);
                setPhase("done");
              }}
            >
              {reviewLabel ?? label}
            </ActionButton>
            <button type="button" className="ghost" onClick={cancel}>
              Cancelar
            </button>
          </div>
        </div>
      ) : null}

      {phase === "done" && result ? (
        <div ref={resultRef} tabIndex={-1} aria-live="polite" className="stack" style={{ gap: "var(--space-2)" }}>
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
            <button type="button" className="ghost" onClick={reopen}>
              Aplicar de nuevo
            </button>
            <button type="button" className="ghost" onClick={cancel}>
              Cerrar
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
