"use client";

/**
 * /borrower — profile with the Carmen live tab and the Andreína screen-only tab
 * (spec 004 §3.1 B1, §4.2).
 *
 * Andreína performs zero writes: the buttons are disabled and the card says so.
 */

import Link from "next/link";
import { useState } from "react";
import { formatUsdc } from "../../lib/chain/format";

type Props = {
  carmen: {
    label: string;
    business: string;
    verified: boolean;
    level: number;
    limitBaseUnits: string;
    incomeSource: string;
    repaidBaseUnits: string;
    outstandingBaseUnits: string;
    onHandQty: number;
  };
  andreina: {
    label: string;
    banner: string;
    purpose: string;
    itemLabel: string;
    unitPriceBaseUnits: string;
    level: number;
    limitBaseUnits: string;
    installments: { label: string; amountBaseUnits: string }[];
    installmentNote: string;
    disabledCaption: string;
  };
};

type Tab = "negocio" | "salario";

export function ProfileTabs({ carmen, andreina }: Props) {
  const [tab, setTab] = useState<Tab>("negocio");

  return (
    <section className="card" aria-labelledby="perfil">
      <div className="card-head">
        <h2 id="perfil">Tu perfil y nivel</h2>
        <span className="pill">Datos de prueba</span>
      </div>

      <div className="tabs" role="tablist" aria-label="Tipo de persona">
        <button
          type="button"
          role="tab"
          id="tab-negocio"
          aria-selected={tab === "negocio"}
          aria-controls="panel-negocio"
          onClick={() => setTab("negocio")}
        >
          Negocio · Carmen (en vivo)
        </button>
        <button
          type="button"
          role="tab"
          id="tab-salario"
          aria-selected={tab === "salario"}
          aria-controls="panel-salario"
          onClick={() => setTab("salario")}
        >
          Persona con salario · Andreína (solo pantalla)
        </button>
      </div>

      {tab === "negocio" ? (
        <div role="tabpanel" id="panel-negocio" aria-labelledby="tab-negocio" className="stack">
          <div className="row row-between">
            <div>
              <h3 style={{ marginBottom: "var(--space-1)" }}>{carmen.business}</h3>
              <p className="tiny muted" style={{ margin: 0 }}>
                {carmen.label} · negocio ficticio del piloto
              </p>
            </div>
            <span className="pill pill-ok">Verificado · simulado</span>
          </div>

          <div className="grid grid-3">
            <div className="stat">
              <span className="label">Nivel</span>
              <span className="value">Nivel {carmen.level}</span>
              <p className="tiny muted" style={{ margin: 0 }}>
                Te lo subió el programa solo, por pagar a tiempo.
              </p>
            </div>
            <div className="stat">
              <span className="label">Tope por Pact</span>
              <span className="value">{formatUsdc(carmen.limitBaseUnits)}</span>
              <p className="tiny muted" style={{ margin: 0 }}>
                Valor de diseño del piloto.
              </p>
            </div>
            <div className="stat">
              <span className="label">Te queda por devolver</span>
              <span className="value">{formatUsdc(carmen.outstandingBaseUnits)}</span>
              <p className="tiny muted" style={{ margin: 0 }}>
                Devuelto hasta ahora: {formatUsdc(carmen.repaidBaseUnits)}.
              </p>
            </div>
          </div>

          <p className="notice notice-ok">
            ¡Subiste a Nivel 2! Ahora puedes pedir hasta {formatUsdc(carmen.limitBaseUnits)} por
            Pact.
          </p>

          <dl className="kv">
            <dt>Cómo se comprobó tu ingreso</dt>
            <dd>{carmen.incomeSource}</dd>
            <dt>Unidades en tu estante</dt>
            <dd>{carmen.onHandQty} forros disponibles para vender</dd>
          </dl>

          <div className="row">
            <Link className="button" href="/borrower/catalog">
              Comprar para vender
            </Link>
            <Link className="button ghost" href="/borrower/pact">
              Ver mi Pact
            </Link>
          </div>
        </div>
      ) : (
        <div role="tabpanel" id="panel-salario" aria-labelledby="tab-salario" className="stack">
          <div className="screen-only stack">
            <p className="notice notice-accent" style={{ margin: 0 }}>
              <strong>{andreina.banner}</strong>
            </p>
            <h3 style={{ margin: 0 }}>{andreina.label} · persona con salario</h3>
            <dl className="kv">
              <dt>Para qué es</dt>
              <dd>{andreina.purpose}</dd>
              <dt>Qué se compra</dt>
              <dd>{andreina.itemLabel}</dd>
              <dt>Precio</dt>
              <dd>{formatUsdc(andreina.unitPriceBaseUnits)} (dato de prueba)</dd>
              <dt>Se paga a</dt>
              <dd>Instituto Cardón, directo. Nunca en efectivo.</dd>
              <dt>Tope del piloto</dt>
              <dd>
                Nivel {andreina.level} · {formatUsdc(andreina.limitBaseUnits)}
              </dd>
            </dl>

            <div>
              <h4>Cuotas fijas</h4>
              <ul>
                {andreina.installments.map((installment) => (
                  <li key={installment.label}>
                    {installment.label}: {formatUsdc(installment.amountBaseUnits)}
                  </li>
                ))}
              </ul>
              <p className="tiny muted">{andreina.installmentNote}</p>
            </div>

            <div className="row">
              <button type="button" disabled>
                Solicitar este curso
              </button>
              <button type="button" className="ghost" disabled>
                Ver el calendario de cuotas
              </button>
            </div>
            <p className="tiny muted" style={{ margin: 0 }}>
              {andreina.disabledCaption}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
