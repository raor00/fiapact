"use client";

/**
 * /borrower — profile with the Carmen live tab and the Andreína screen-only tab
 * (spec 004 §3.1 B1, §4.2).
 *
 * Andreína performs zero writes: the buttons are disabled and the card says so.
 * The level-up notice renders only when the adapter found a real transition
 * (spec 006 H2); the tabs support arrow-key navigation.
 */

import Link from "next/link";
import { useRef, useState } from "react";
import { formatUsdc } from "../../lib/chain/format";
import type { BorrowerProfileView, ScreenOnlyPreview } from "../../lib/chain/types";

type Props = {
  profile: BorrowerProfileView;
  screenOnly: ScreenOnlyPreview;
};

type Tab = "negocio" | "salario";

const TABS: { key: Tab; id: string; label: string }[] = [
  { key: "negocio", id: "tab-negocio", label: "Negocio · Carmen (en vivo)" },
  { key: "salario", id: "tab-salario", label: "Persona con salario · Andreína (solo pantalla)" },
];

export function ProfileTabs({ profile, screenOnly }: Props) {
  const [tab, setTab] = useState<Tab>("negocio");
  const buttons = useRef<Record<string, HTMLButtonElement | null>>({});

  function move(delta: number) {
    const index = TABS.findIndex((item) => item.key === tab);
    const next = TABS[(index + delta + TABS.length) % TABS.length];
    setTab(next.key);
    buttons.current[next.id]?.focus();
  }

  return (
    <section className="card" aria-labelledby="perfil">
      <div className="card-head">
        <h2 id="perfil">Tu perfil y nivel</h2>
        <span className="pill">Datos de prueba</span>
      </div>

      <div className="tabs" role="tablist" aria-label="Tipo de persona">
        {TABS.map((item) => (
          <button
            key={item.key}
            ref={(node: HTMLButtonElement | null) => {
              buttons.current[item.id] = node;
            }}
            type="button"
            role="tab"
            id={item.id}
            aria-selected={tab === item.key}
            aria-controls={item.key === "negocio" ? "panel-negocio" : "panel-salario"}
            tabIndex={tab === item.key ? 0 : -1}
            onClick={() => setTab(item.key)}
            onKeyDown={(event) => {
              if (event.key === "ArrowRight") {
                event.preventDefault();
                move(1);
              } else if (event.key === "ArrowLeft") {
                event.preventDefault();
                move(-1);
              }
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "negocio" ? (
        <div role="tabpanel" id="panel-negocio" aria-labelledby="tab-negocio" className="stack">
          <div className="row row-between">
            <div>
              <h3 style={{ marginBottom: "var(--space-1)" }}>{profile.businessLabel}</h3>
              <p className="tiny muted" style={{ margin: 0 }}>
                {profile.label} · {profile.personaNote}
              </p>
            </div>
            <span className={profile.verified ? "pill pill-ok" : "pill pill-warn"}>
              {profile.verified ? "Verificado · simulado" : "Verificación pendiente"}
            </span>
          </div>

          <div className="grid grid-3">
            <div className="stat">
              <span className="label">Nivel</span>
              <span className="value">Nivel {profile.level}</span>
              <p className="tiny muted" style={{ margin: 0 }}>
                Te lo subió el programa solo, por pagar a tiempo.
              </p>
            </div>
            <div className="stat">
              <span className="label">Tope por Pact</span>
              <span className="value">{formatUsdc(profile.limitBaseUnits)}</span>
              <p className="tiny muted" style={{ margin: 0 }}>
                Valor de diseño del piloto.
              </p>
            </div>
            <div className="stat">
              <span className="label">Te queda por devolver</span>
              <span className="value">{formatUsdc(profile.outstandingBaseUnits)}</span>
              <p className="tiny muted" style={{ margin: 0 }}>
                Devuelto hasta ahora: {formatUsdc(profile.repaidBaseUnits)}.
              </p>
            </div>
          </div>

          {profile.levelUp && profile.levelUp.toLevel > profile.levelUp.fromLevel ? (
            <p className="notice notice-ok">
              ¡Subiste a Nivel {profile.levelUp.toLevel}! Ahora puedes pedir hasta{" "}
              {formatUsdc(profile.levelUp.limitBaseUnits)} por Pact.
            </p>
          ) : null}

          <dl className="kv">
            <dt>Cómo se comprobó tu ingreso</dt>
            <dd>{profile.incomeSource}</dd>
            <dt>Unidades en tu estante</dt>
            <dd>{profile.onHandQty} unidades disponibles para vender</dd>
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
              <strong>{screenOnly.banner}</strong>
            </p>
            <h3 style={{ margin: 0 }}>
              {screenOnly.label} · persona con salario
            </h3>
            <dl className="kv">
              <dt>Para qué es</dt>
              <dd>{screenOnly.purpose}</dd>
              <dt>Qué se compra</dt>
              <dd>{screenOnly.itemLabel}</dd>
              <dt>Precio</dt>
              <dd>{formatUsdc(screenOnly.unitPriceBaseUnits)} (dato de prueba)</dd>
              <dt>Se paga a</dt>
              <dd>{screenOnly.issuerLabel}, directo. Nunca en efectivo.</dd>
              <dt>Tope del piloto</dt>
              <dd>
                Nivel {screenOnly.level} · {formatUsdc(screenOnly.limitBaseUnits)}
              </dd>
            </dl>

            <div>
              <h4>Cuotas fijas</h4>
              <ul>
                {screenOnly.installments.map((installment) => (
                  <li key={installment.label}>
                    {installment.label}: {formatUsdc(installment.amountBaseUnits)}
                  </li>
                ))}
              </ul>
              <p className="tiny muted">{screenOnly.installmentNote}</p>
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
              {screenOnly.disabledCaption}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
