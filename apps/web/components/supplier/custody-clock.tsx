"use client";

/**
 * Ship-by clock for /supplier (spec 004 §3.2 W4).
 *
 * The server renders the first value from its own clock, so the text is right
 * before hydration. After mount the component only *advances* that value with
 * elapsed real seconds: no clock read during render, no hydration mismatch, and
 * no invented deadline. Text updates never use motion; the bar is CSS width, so
 * `prefers-reduced-motion` kills its transition without hiding information.
 */

import { useEffect, useState } from "react";
import { formatCaracasDateTime, formatCountdown } from "../../lib/chain/format";

type Props = {
  escrowedAtUnix: number | null;
  shipByUnix: number | null;
  /** Server "now" in unix seconds; the clock on this route owns the time. */
  nowUnix: number;
  state: "Escrowed" | "Shipped" | "Disputed";
};

const TICK_SECONDS = 30;

export function CustodyClock({ escrowedAtUnix, shipByUnix, nowUnix, state }: Props) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => setElapsed((value) => value + TICK_SECONDS), TICK_SECONDS * 1000);
    return () => window.clearInterval(id);
  }, []);

  if (shipByUnix === null) {
    return (
      <p className="tiny muted" style={{ margin: 0 }}>
        Sin plazo de despacho registrado para este pedido.
      </p>
    );
  }

  const clock = nowUnix + elapsed;
  const remaining = shipByUnix - clock;
  const expired = remaining <= 0;
  const urgent = !expired && remaining <= 2 * 3600;

  const windowSeconds = escrowedAtUnix === null ? null : shipByUnix - escrowedAtUnix;
  const usedSeconds = escrowedAtUnix === null ? null : clock - escrowedAtUnix;
  const percent =
    windowSeconds && windowSeconds > 0 && usedSeconds !== null
      ? Math.max(0, Math.min(100, Math.round((usedSeconds / windowSeconds) * 100)))
      : null;

  const tone = expired ? "var(--alert)" : urgent ? "var(--warn)" : "var(--state-ok)";

  return (
    <div className="stack" style={{ gap: "var(--space-2)" }}>
      <div className="row row-between" style={{ gap: "var(--space-2)" }}>
        <span className="label" style={{ margin: 0 }}>
          {state === "Escrowed" ? "Despachar antes de" : "Plazo de despacho"}
        </span>
        <span className="mono tiny" style={{ color: expired ? "var(--alert)" : "var(--fg-muted)" }}>
          {formatCaracasDateTime(shipByUnix)}
        </span>
      </div>

      <p
        className="value"
        style={{ margin: 0, color: tone, fontVariantNumeric: "tabular-nums" }}
        aria-live="off"
      >
        {expired
          ? state === "Disputed"
            ? "Venció sin despacho"
            : "Plazo vencido"
          : formatCountdown(shipByUnix, clock)}
      </p>

      {percent === null ? null : (
        <div
          className="progress"
          role="img"
          aria-label={`Ventana de despacho usada al ${percent} %`}
        >
          <span
            style={{
              width: `${percent}%`,
              background: expired ? "var(--alert)" : urgent ? "var(--warn)" : "var(--state-ok)",
            }}
          />
        </div>
      )}

      {state === "Escrowed" ? (
        <p className="tiny muted" style={{ margin: 0 }}>
          {expired
            ? "Si no marcas el envío, el pedido puede vencerse y el dinero vuelve a quien lo fondeó."
            : "Marcar enviado antes de ese momento mantiene la custodia a tu favor."}
        </p>
      ) : state === "Disputed" ? (
        <p className="tiny muted" style={{ margin: 0 }}>
          El pedido está en disputa: el plazo de despacho ya no corre y decide el oficial.
        </p>
      ) : null}
    </div>
  );
}
