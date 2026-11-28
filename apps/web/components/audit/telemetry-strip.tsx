"use client";

/**
 * Telemetry strip — the observatory header for `/audit`.
 *
 * Every figure is a count over the decoded set, never a projection: the strip
 * answers "how much can this screen prove" before it shows a single dollar.
 * Entrance is a staggered transform/opacity reveal and is skipped entirely under
 * `prefers-reduced-motion`.
 */

import { formatUsdc, formatCaracasDateTime, formatPercent } from "../../lib/chain/format";
import type { ObservatorySummary } from "../../lib/audit/telemetry";
import { Reveal, Stagger, StaggerItem } from "../motion/primitives";
import s from "./observatory.module.css";

type Props = {
  summary: ObservatorySummary;
  verifiablePacts: number;
  mode: "fixture" | "live";
};

function humanSpan(seconds: number): string {
  if (seconds <= 0) return "un instante";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${Math.max(1, minutes)} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ${`${minutes % 60}`.padStart(2, "0")} min`;
  const days = Math.floor(hours / 24);
  return `${days} d ${hours % 24} h`;
}

export function TelemetryStrip({ summary, verifiablePacts, mode }: Props) {
  const coverage = summary.proofCoverage;
  const coverageTone = coverage >= 1 ? "ok" : coverage >= 0.8 ? "signal" : "alert";

  const metrics: {
    label: string;
    value: string;
    hint: string;
    tone?: "signal" | "ok" | "alert";
  }[] = [
    {
      label: "Eventos decodificados",
      value: String(summary.totalEvents),
      hint:
        summary.fundsEvents > 0
          ? `${summary.fundsEvents} con monto registrado`
          : "ninguno con monto registrado",
    },
    {
      label: "Prueba en cadena",
      value: coverage >= 1 && summary.totalEvents > 0 ? "100 %" : formatPercent(coverage),
      hint: `${summary.provableEvents} de ${summary.totalEvents} traen referencia de firma`,
      tone: coverageTone,
    },
    {
      label: "Pacts observados",
      value: String(summary.pactsObserved),
      hint: `${verifiablePacts} con pedido verificable`,
    },
    {
      label: "Contrapartes",
      value: String(summary.counterparties),
      hint: "cuentas distintas citadas por el registro",
    },
    {
      label: "Ventana observada",
      value: humanSpan(summary.spanSeconds),
      hint:
        summary.firstUnix !== null && summary.lastUnix !== null
          ? `${formatCaracasDateTime(summary.firstUnix)} → ${formatCaracasDateTime(summary.lastUnix)}`
          : "sin eventos",
    },
    {
      label: "Montos distintos",
      value: String(summary.distinctAmounts),
      hint:
        summary.largestAmountBaseUnits !== null
          ? `el mayor: ${formatUsdc(summary.largestAmountBaseUnits)}`
          : "sin movimientos con monto",
    },
  ];

  const families = summary.families.filter((family) => family.count > 0);
  const distribution = families
    .map((family) => `${family.label}: ${family.count}`)
    .join(", ");

  return (
    <div>
      <Stagger className={s.telemetryGrid} stagger={0.05}>
        {metrics.map((metric) => (
          <StaggerItem key={metric.label}>
            <div className={s.metric}>
              <span className={s.metricLabel}>{metric.label}</span>
              <span className={s.metricValue} data-tone={metric.tone}>
                {metric.value}
              </span>
              <span className={s.metricHint}>{metric.hint}</span>
            </div>
          </StaggerItem>
        ))}
      </Stagger>

      <Reveal delay={0.12}>
        <div
          className={s.rail}
          role="img"
          aria-label={
            families.length > 0
              ? `Reparto de eventos por familia — ${distribution}`
              : "Sin eventos para repartir por familia"
          }
        >
          {families.map((family) => (
            <span
              key={family.id}
              className={s.railSegment}
              data-family={family.id}
              style={{ flexBasis: 0, flexGrow: family.count }}
              title={`${family.label} · ${family.count}`}
            />
          ))}
        </div>
        <ul className={s.legend}>
          {summary.families.map((family) => (
            <li className={s.legendItem} key={family.id}>
              <span className={s.swatch} data-family={family.id} aria-hidden="true" />
              {family.label} <b>{family.count}</b>
              <span className="muted">· {family.hint}</span>
            </li>
          ))}
        </ul>
      </Reveal>

      {mode === "fixture" ? (
        <p className="tiny muted" style={{ marginBottom: 0 }}>
          Cifras calculadas sobre el fixture etiquetado: sirven para probar la lectura, no la red.
        </p>
      ) : null}
    </div>
  );
}
