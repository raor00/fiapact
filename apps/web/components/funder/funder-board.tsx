"use client";

/**
 * Funder board — the header of the `/funder` lane.
 *
 * It answers three questions before the cards start: how much capital is being
 * asked for right now, who is on the other side of it, and what happens to the
 * money between funding and settlement. Nothing here is a projection: the total
 * is the sum of the amounts of the Pacts currently listed.
 */

import type { ReactNode } from "react";
import { formatUsdc } from "../../lib/chain/format";
import { Reveal } from "../motion/primitives";
import { StaggerGrid } from "./stagger-grid";
import s from "../audit/observatory.module.css";

type BoardProps = {
  requestedBaseUnits: string;
  listedCount: number;
  levelSpan: string;
  supplierLabel: string;
  supplierKyb: boolean;
  supplierReleased: number;
  funderLabel: string;
  funderKyc: boolean;
  mode: "fixture" | "live";
};

const ESCROW_STEPS = [
  {
    title: "Fondeas una línea",
    body: "El monto sale de la línea del pedido: una publicación, una cantidad, un precio unitario.",
  },
  {
    title: "Custodia del programa",
    body: "El dinero queda retenido en una cuenta del programa dirigida a ese pedido. No pasa por manos de nadie.",
  },
  {
    title: "Llegada confirmada",
    body: "Solo la confirmación de quien pide libera el pago; si no confirma, el pedido vence solo.",
  },
  {
    title: "Devolución por ventas",
    body: "Cada venta verificada devuelve una parte, y el cierre del día arrastra lo declarado.",
  },
];

export function FunderBoard({
  requestedBaseUnits,
  listedCount,
  levelSpan,
  supplierLabel,
  supplierKyb,
  supplierReleased,
  funderLabel,
  funderKyc,
  mode,
}: BoardProps) {
  const metrics = [
    {
      label: "Pacts buscando fondeo",
      value: String(listedCount),
      hint: listedCount === 1 ? "un comercio, un pedido" : "cada uno con su propio pedido",
    },
    {
      label: "Capital pedido",
      value: formatUsdc(requestedBaseUnits),
      hint: "suma de las líneas listadas, no una meta",
      tone: "signal" as const,
    },
    {
      label: "Niveles",
      value: levelSpan,
      hint: "el tope del nivel acota cuánto puede pedir cada comercio",
    },
    {
      label: "Proveedor",
      value: supplierKyb ? "KYB verificado" : "KYB pendiente",
      hint: `${supplierLabel} · ${supplierReleased} entrega(s) liberada(s)`,
      tone: supplierKyb ? ("ok" as const) : ("alert" as const),
    },
    {
      label: "Fondeador",
      value: funderLabel,
      hint: funderKyc ? "identidad verificada · screening simulado" : "identidad pendiente",
      tone: funderKyc ? ("ok" as const) : undefined,
    },
  ];

  return (
    <section className={s.frame} aria-labelledby="mesa-fondeo">
      <div className={s.frameBody}>
        <p className={s.eyebrow}>Mesa de fondeo</p>
        <h2 className={s.heroTitle} id="mesa-fondeo">
          Capital pedido, no prometido.
        </h2>
        <p className={s.heroLede}>
          Cada Pact nombra a su comercio, su proveedor y su línea exacta. Lo que ves es lo que hay
          hoy en este clúster: la vista no muestra Pacts en borrador como si estuvieran disponibles.
        </p>

        <div className={s.telemetryGrid} style={{ marginTop: "var(--space-5)" }}>
          {metrics.map((metric) => (
            <div className={s.metric} key={metric.label}>
              <span className={s.metricLabel}>{metric.label}</span>
              <span className={s.metricValue} data-tone={metric.tone}>
                {metric.value}
              </span>
              <span className={s.metricHint}>{metric.hint}</span>
            </div>
          ))}
        </div>

        <Reveal delay={0.08}>
          <ol className={s.escrowTrace} style={{ marginTop: "var(--space-5)" }}>
            {ESCROW_STEPS.map((step) => (
              <li className={s.escrowStep} key={step.title}>
                <span>
                  <b>{step.title}</b>. {step.body}
                </span>
              </li>
            ))}
          </ol>
        </Reveal>

        <div className={s.riskBlock} style={{ marginTop: "var(--space-4)" }}>
          <strong>Lo que esta mesa no promete</strong>
          <ul className={s.riskList}>
            <li>Ningún retorno fijo ni cifra proyectada: solo lo que ya ocurrió.</li>
            <li>Ningún Pact se mezcla con otro: tu dinero queda dirigido a un pedido concreto.</li>
            <li>
              Ningún desembolso sin custodia: si el pedido no se despacha, vuelve a ti.
            </li>
          </ul>
        </div>

        <p className="tiny muted" style={{ marginBottom: 0 }}>
          {mode === "fixture"
            ? "Modo fixture: los montos salen de datos de prueba etiquetados y el botón no envía nada."
            : "Modo live: los montos son lecturas del clúster y las acciones se preparan sin firma."}
        </p>
      </div>
    </section>
  );
}

/** Card grid with a staggered settle-in. */
export function Dynamics({ children }: { children: ReactNode }) {
  return <StaggerGrid className={s.funderGrid}>{children}</StaggerGrid>;
}
