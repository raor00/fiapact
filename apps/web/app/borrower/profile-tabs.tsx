"use client";

/**
 * /borrower — profile with the Carmen live tab and the Andreína screen-only tab
 * (spec 004 §3.1 B1, §4.2).
 *
 * Andreína performs zero writes: the buttons are disabled and the card says so.
 * The level-up notice renders only when the adapter found a real transition
 * (spec 006 H2); the tabs support arrow, Home and End keys, and the panel
 * crossfades without moving layout.
 */

import Link from "next/link";
import { useRef, useState } from "react";
import { ArrowRightIcon, BagIcon, RouteIcon, ShieldIcon } from "../../components/borrower/icons";
import { LevelLadder } from "../../components/borrower/level-ladder";
import styles from "../../components/borrower/borrower.module.css";
import { Meter, Panel } from "../../components/borrower/ui";
import { amountAsRatio, formatUsdc } from "../../lib/chain/format";
import { PILOT_LC, PILOT_MODE } from "../../lib/honesty-labels";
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

/** Design level caps end at 5 in the pilot; the dots are orientation, not a score. */
const MAX_DESIGN_LEVEL = 5;

export function ProfileTabs({ profile, screenOnly }: Props) {
  const [tab, setTab] = useState<Tab>("negocio");
  const buttons = useRef<Record<string, HTMLButtonElement | null>>({});

  function focusTab(next: Tab) {
    setTab(next);
    const target = TABS.find((item) => item.key === next);
    if (target) buttons.current[target.id]?.focus();
  }

  function move(delta: number) {
    const index = TABS.findIndex((item) => item.key === tab);
    focusTab(TABS[(index + delta + TABS.length) % TABS.length].key);
  }

  const totalDebt = BigInt(profile.outstandingBaseUnits) + BigInt(profile.repaidBaseUnits);
  const repaidRatio = amountAsRatio(profile.repaidBaseUnits, String(totalDebt));
  const levelDots = Math.max(1, Math.min(MAX_DESIGN_LEVEL, profile.level));

  return (
    <div className="stack" style={{ gap: "var(--space-4)" }}>
      <section className={`card ${styles.enter}`} aria-label="Tu negocio y tu nivel">
        <div className={styles.cardTop}>
          <div className={styles.hero}>
            <div className={styles.heroLeft}>
              <span className="label">Tu negocio</span>
              <h2 style={{ margin: 0 }}>{profile.businessLabel}</h2>
              <div className={styles.pillRow}>
                <span className={profile.verified ? "pill pill-ok" : "pill pill-warn"}>
                  {profile.verified ? `Verificado · ${PILOT_LC}` : "Verificación pendiente"}
                </span>
                <span className="pill">{PILOT_MODE}</span>
              </div>
              <p className={styles.subtle}>
                {profile.label} · {profile.personaNote}
              </p>
            </div>

            <div className={styles.heroRight}>
              <div
                className={styles.levelDial}
                role="img"
                aria-label={`Estás en el Nivel ${profile.level} de ${MAX_DESIGN_LEVEL}`}
              >
                <span className={styles.levelNumber}>{profile.level}</span>
                <span className={styles.levelCaption}>Nivel</span>
                <span className={styles.levelDots} aria-hidden="true">
                  {Array.from({ length: MAX_DESIGN_LEVEL }, (_, index) => (
                    <span
                      key={index}
                      className={`${styles.levelDot} ${index < levelDots ? styles.levelDotOn : ""}`}
                    />
                  ))}
                </span>
              </div>
            </div>
          </div>

          <div className={styles.levelTrack} style={{ marginTop: "var(--space-4)" }}>
            <Meter
              value={repaidRatio}
              tone={repaidRatio >= 1 ? "ok" : "signal"}
              label="Cuánto llevas devuelto de tu Pact"
              meta={`Devuelto ${formatUsdc(profile.repaidBaseUnits)}`}
              hint={`Falta ${formatUsdc(profile.outstandingBaseUnits)}`}
            />
            <p className={styles.subtle}>
              Cada venta abona una parte sola. No tienes que acordarte de pagar ni de calcular
              porcentajes.
            </p>
          </div>
        </div>

        <div style={{ marginTop: "var(--space-4)" }}>
          <div className="grid grid-3">
            <div className="stat">
              <span className="label">Tope por Pact</span>
              <span className="value">{formatUsdc(profile.limitBaseUnits)}</span>
              <p className={styles.subtle}>Valor de diseño del piloto.</p>
            </div>
            <div className="stat">
              <span className="label">Te queda por devolver</span>
              <span className="value">{formatUsdc(profile.outstandingBaseUnits)}</span>
              <p className={styles.subtle}>
                Devuelto hasta ahora: {formatUsdc(profile.repaidBaseUnits)}.
              </p>
            </div>
            <div className="stat">
              <span className="label">En tu estante</span>
              <span className="value">{profile.onHandQty} unidades</span>
              <p className={styles.subtle}>Disponibles para vender hoy.</p>
            </div>
          </div>
        </div>

        {profile.levelUp && profile.levelUp.toLevel > profile.levelUp.fromLevel ? (
          <p className="notice notice-ok" style={{ marginTop: "var(--space-4)" }}>
            <strong>
              ¡Subiste a Nivel {profile.levelUp.toLevel}!
            </strong>{" "}
            Ahora puedes pedir hasta {formatUsdc(profile.levelUp.limitBaseUnits)} por Pact. Te lo
            subió el programa solo, por pagar a tiempo.
          </p>
        ) : null}

        <dl className="kv" style={{ marginTop: "var(--space-4)" }}>
          <dt>Cómo se comprobó tu ingreso</dt>
          <dd>{profile.incomeSource}</dd>
        </dl>
      </section>

      <section className="card" aria-label="Tu perfil y nivel">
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
              className={styles.tabButton}
              onClick={() => setTab(item.key)}
              onKeyDown={(event) => {
                if (event.key === "ArrowRight") {
                  event.preventDefault();
                  move(1);
                } else if (event.key === "ArrowLeft") {
                  event.preventDefault();
                  move(-1);
                } else if (event.key === "Home") {
                  event.preventDefault();
                  focusTab(TABS[0].key);
                } else if (event.key === "End") {
                  event.preventDefault();
                  focusTab(TABS[TABS.length - 1].key);
                }
              }}
            >
              {item.label}
            </button>
          ))}
        </div>

        <Panel
          activeKey={tab}
          id={tab === "negocio" ? "panel-negocio" : "panel-salario"}
          labelledBy={tab === "negocio" ? "tab-negocio" : "tab-salario"}
          className="stack"
        >
          {tab === "negocio" ? (
            <>
              {/* Spec 011 §4 A: the ladder is mounted for Carmen only. Andreína's
                  panel is a screen-only roadmap and must never show it. */}
              <LevelLadder profile={profile} />

              <div className="row" role="group" aria-label="Atajos de tu cuenta">
                <Link className={styles.actionTile} href="/borrower/catalog" style={{ flex: "1 1 240px" }}>
                  <span>
                    <strong>Comprar para vender</strong>
                    <span>Elige producto del catálogo verificado</span>
                  </span>
                  <BagIcon />
                </Link>
                <Link className={styles.actionTile} href="/borrower/pact" style={{ flex: "1 1 240px" }}>
                  <span>
                    <strong>Ver mi Pact</strong>
                    <span>Estado de la entrega y plazos</span>
                  </span>
                  <RouteIcon />
                </Link>
              </div>

              <p className="tiny muted" style={{ margin: 0 }}>
                Tu nivel no se compra ni se negocia: lo calcula el programa cuando devuelves a
                tiempo y confirmas que la mercancía llegó bien.
              </p>
            </>
          ) : (
            <div className={styles.screenOnlyPanel}>
              <div className="screen-only stack">
                <p className="notice notice-accent" style={{ margin: 0 }}>
                  <strong>{screenOnly.banner}</strong>
                </p>

                <div className="row row-between" style={{ alignItems: "flex-start" }}>
                  <div>
                    <h3 style={{ margin: 0 }}>
                      {screenOnly.label} · persona con salario
                    </h3>
                    <p className={styles.subtle}>{screenOnly.itemLabel}</p>
                  </div>
                  <span className="pill pill-accent">Solo pantalla</span>
                </div>

                <dl className="kv">
                  <dt>Para qué es</dt>
                  <dd>{screenOnly.purpose}</dd>
                  <dt>Qué se compra</dt>
                  <dd>{screenOnly.itemLabel}</dd>
                  <dt>Precio</dt>
                  <dd>{formatUsdc(screenOnly.unitPriceBaseUnits)} (dato del piloto)</dd>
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
                  <p className={styles.subtle}>{screenOnly.installmentNote}</p>
                </div>

                <div className="row">
                  <button type="button" disabled>
                    Solicitar este curso
                  </button>
                  <button type="button" className="ghost" disabled>
                    Ver el calendario de cuotas
                  </button>
                </div>
                <p className={styles.subtle}>
                  <ShieldIcon className={styles.inlineIcon} /> {screenOnly.disabledCaption}. No hay
                  ninguna cuenta de Andreína en este piloto: lo que ves es una hoja de ruta.
                </p>
              </div>
            </div>
          )}
        </Panel>
      </section>

      <div className="disclosure">
        Persona y negocio ficticios del piloto. Los montos son dólares digitales de prueba y el
        nivel es un valor de diseño, no una oferta comercial.
      </div>
    </div>
  );
}
