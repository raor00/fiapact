"use client";

/**
 * `/start` — pilot access (Step 1), the purpose pick (Step 2) and the 8-step jump
 * map (spec 015 §4, Screens A, B and I).
 *
 * Step 1 is not a registration and not a KYC: custody, the ledger and the level
 * verification have no server of their own (the browser reads devnet directly),
 * and the only pilot edge that runs on a server is the Bolívar Connect route of
 * spec 014. `AGENTS.md` Rule 5 forbids real customer onboarding in the pilot, so
 * Step 1 is a selector over the fictional personas with zero personal data: it
 * writes two `sessionStorage` keys and nothing else. Reloading starts at Step 1
 * again on purpose — a judge never lands mid-wizard, and restoring a step after paint
 * would be the one layout shift this screen cannot afford.
 *
 * The install button is the PWA handoff slot of spec 015 §6: it renders only when
 * the browser fires `beforeinstallprompt` and the app is not already standalone.
 * Because its row has a fixed height, its arrival shifts nothing.
 *
 * Guided mode is armed by taking a guided step, not by loading the page: spec 015
 * §2 says entering `/start` turns it on, and this keeps that intent while making
 * the exit honest — coming back to the entry screen after the bar said `Salir`
 * must not silently turn the tour back on for every later `/borrower` visit.
 */

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { PILOT, PILOT_MODE } from "../../lib/honesty-labels";
import {
  GUIDED_STEP_COUNT,
  GUIDED_STEPS,
  SESSION_GUIDED,
  SESSION_STEP,
  stepLabel,
  type GuidedStep,
} from "../../lib/start/steps";
import styles from "./start.module.css";

/** The subset of `BeforeInstallPromptEvent` this screen actually uses. */
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
};

/**
 * The step announcement rides in the DOM without touching the layout: every
 * pixel of this screen is reserved, so the live region is out of the flow.
 */
const VISUALLY_HIDDEN: React.CSSProperties = {
  position: "absolute",
  width: 1,
  height: 1,
  margin: -1,
  padding: 0,
  border: 0,
  overflow: "hidden",
  clipPath: "inset(50%)",
  whiteSpace: "nowrap",
};

/**
 * Progressive enhancement slot for the PWA shell lane (spec 015 §6). Renders
 * nothing at all unless the browser offers the prompt.
 */
export function StartInstallButton() {
  const [event, setEvent] = useState<InstallPromptEvent | null>(null);

  useEffect(() => {
    if (window.matchMedia?.("(display-mode: standalone)").matches) return;
    function onPrompt(next: Event) {
      next.preventDefault();
      setEvent(next as InstallPromptEvent);
    }
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (!event) return null;

  return (
    <button
      type="button"
      className={styles.installButton}
      onClick={() => {
        void event.prompt().catch(() => undefined);
        setEvent(null);
      }}
    >
      Instalar app
    </button>
  );
}

function StepHead({ step }: { step: 1 | 2 }) {
  const percent = step === 1 ? 12.5 : 25;
  return (
    <div className={styles.stepHead}>
      <div className={styles.stepRow}>
        <span className={`${styles.stepPill} ${styles.stepPillSignal}`}>
          Paso {step} de {GUIDED_STEP_COUNT}
        </span>
        <span className={styles.stepPill}>{PILOT_MODE}</span>
      </div>
      <div
        className={styles.track}
        role="progressbar"
        aria-label="Avance del recorrido"
        aria-valuemin={0}
        aria-valuemax={GUIDED_STEP_COUNT}
        aria-valuenow={step}
        aria-valuetext={`Paso ${step} de ${GUIDED_STEP_COUNT}`}
      >
        <span className={styles.trackFill} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

export function StartFlow() {
  const [step, setStep] = useState<1 | 2>(1);
  /** Step announcement for the polite live region; empty until the first move. */
  const [announcement, setAnnouncement] = useState("");
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  /** Last step already announced, so first paint stays silent (StrictMode-safe). */
  const announcedStep = useRef<1 | 2>(step);

  /** Arm guided mode for the rest of the tab; also parks the step breadcrumb. */
  const arm = useCallback((next: 1 | 2 | 3) => {
    try {
      window.sessionStorage.setItem(SESSION_GUIDED, "1");
      window.sessionStorage.setItem(SESSION_STEP, String(next));
    } catch {
      // Private mode blocks storage. The URL flag still carries the flow.
    }
  }, []);

  const openStep = useCallback(
    (next: 1 | 2) => {
      if (next === 2) arm(next);
      setStep(next);
      window.scrollTo({ top: 0, behavior: "auto" });
    },
    [arm],
  );

  // A step change replaces the whole panel, so the previous focus target is
  // gone. Focus the new title and say where the person landed. `preventScroll`
  // keeps the existing scroll reset as the only scroll, so nothing shifts.
  useEffect(() => {
    if (announcedStep.current === step) return;
    announcedStep.current = step;
    headingRef.current?.focus({ preventScroll: true });
    setAnnouncement(
      step === 1
        ? `Paso 1 de ${GUIDED_STEP_COUNT}: Empieza sin clave ni papeleo`
        : `Paso 2 de ${GUIDED_STEP_COUNT}: Pide mercancía, no efectivo`,
    );
  }, [step]);

  return (
    <div className={styles.shell}>
      <p role="status" aria-live="polite" style={VISUALLY_HIDDEN}>
        {announcement}
      </p>
      {step === 1 ? (
        <section aria-labelledby="acceso-titulo" className={styles.shell}>
          <StepHead step={1} />
          <div className={styles.shell}>
            <h1 className={styles.h1} id="acceso-titulo" ref={headingRef} tabIndex={-1}>
              Empieza sin clave ni papeleo
            </h1>
            <p className={styles.helper}>
              Elige un perfil ficticio del piloto para ver el recorrido completo.
            </p>
          </div>

          <div className={styles.personas} role="radiogroup" aria-labelledby="perfil-titulo">
            <span className={styles.panelTitle} id="perfil-titulo">
              Perfil del piloto
            </span>

            <label className={`${styles.persona} ${styles.personaActive}`}>
              <input
                className={styles.personaInput}
                type="radio"
                name="perfil-piloto"
                value="carmen"
                defaultChecked
              />
              <span className={styles.personaBody}>
                <span className={styles.personaName}>Carmen · Bodega Carmen</span>
                <span className={styles.personaMeta}>
                  Nivel 2 · tope US$250 por Pact · comercio ficticio
                </span>
                <span className={styles.badgeRow}>
                  <span className={`${styles.badge} ${styles.badgeSignal}`}>{PILOT}</span>
                  <span className={styles.badge}>Activo</span>
                </span>
              </span>
            </label>

            <label className={`${styles.persona} ${styles.personaMuted}`}>
              <input
                className={styles.personaInput}
                type="radio"
                name="perfil-piloto"
                value="andreina"
                disabled
              />
              <span className={styles.personaBody}>
                <span className={styles.personaName}>Andreína · Persona con salario</span>
                <span className={styles.personaMeta}>Compra productiva y cuotas fijas</span>
                <span className={styles.badgeRow}>
                  <span className={`${styles.badge} ${styles.badgeMuted}`}>
                    Solo pantalla · Hoja de ruta
                  </span>
                </span>
              </span>
            </label>
          </div>

          <button type="button" className={styles.cta} onClick={() => openStep(2)}>
            Continuar como Carmen
          </button>

          <div className={styles.quietRow}>
            <a className={styles.quietLink} href="#pasos">
              Ver mapa de los 8 pasos
            </a>
            <Link className={styles.quietLink} href="/audit">
              Ver el registro público
            </Link>
          </div>
        </section>
      ) : (
        <section aria-labelledby="proposito-titulo" className={styles.shell}>
          <StepHead step={2} />
          <div className={styles.shell}>
            <h1 className={styles.h1} id="proposito-titulo" ref={headingRef} tabIndex={-1}>
              Pide mercancía, no efectivo
            </h1>
            <p className={styles.helper}>
              Cada Pact paga directo a un proveedor verificado. Nunca sale como efectivo libre.
            </p>
          </div>

          <div className={styles.panel}>
            <span className={styles.panelTitle} id="proposito-sub">
              Propósito elegido
            </span>
            <div className={styles.personas} role="radiogroup" aria-labelledby="proposito-sub">
              <label className={`${styles.persona} ${styles.personaActive}`}>
                <input
                  className={styles.personaInput}
                  type="radio"
                  name="proposito"
                  value="mercancia"
                  defaultChecked
                />
                <span className={styles.personaBody}>
                  <span className={styles.personaName}>Reposición de mercancía</span>
                  <span className={styles.personaMeta}>
                    Distribuidora Aurora · tope US$250 por Pact
                  </span>
                  <span className={styles.badgeRow}>
                    <span className={`${styles.badge} ${styles.badgeSignal}`}>Activo</span>
                  </span>
                </span>
              </label>

              <label className={`${styles.persona} ${styles.personaMuted}`}>
                <input
                  className={styles.personaInput}
                  type="radio"
                  name="proposito"
                  value="personal"
                  disabled
                />
                <span className={styles.personaBody}>
                  <span className={styles.personaName}>Equipo o curso personal</span>
                  <span className={styles.personaMeta}>
                    Ingreso protegido, con revisión legal pendiente
                  </span>
                  <span className={styles.badgeRow}>
                    <span className={`${styles.badge} ${styles.badgeMuted}`}>
                      Solo pantalla · Hoja de ruta
                    </span>
                  </span>
                </span>
              </label>
            </div>
          </div>

          <div className={styles.panel}>
            <span className={styles.panelTitle}>Cómo se mueve tu crédito</span>
            <ol className={styles.flowStrip}>
              <li className={styles.flowStep}>
                <span className={styles.flowNum}>1 · Proveedor</span>
                Se le paga a Aurora
              </li>
              <li className={styles.flowStep}>
                <span className={styles.flowNum}>2 · Custodia</span>
                Espera tu confirmación
              </li>
              <li className={styles.flowStep}>
                <span className={styles.flowNum}>3 · Ventas</span>
                Se devuelve sola
              </li>
            </ol>
            <p className={styles.panelText}>
              El dinero queda en custodia del programa hasta que confirmes que llegó bien.
            </p>
          </div>

          <Link className={styles.cta} href="/borrower/catalog?guided=1" onClick={() => arm(3)}>
            Elegir producto del catálogo
          </Link>

          <div className={styles.quietRow}>
            <button type="button" className={styles.quietLink} onClick={() => openStep(1)}>
              ← Volver a perfiles
            </button>
            <Link className={styles.quietLink} href="/audit">
              Ver el registro público
            </Link>
          </div>
        </section>
      )}

      <section aria-labelledby="pasos-titulo" className={styles.shell} id="pasos">
        <h2 className={styles.panelTitle} id="pasos-titulo">
          Mapa de los 8 pasos
        </h2>
        <ol className={styles.map}>
          {GUIDED_STEPS.map((entry: GuidedStep) => {
            const body = (
              <>
                <span className={styles.mapNum}>{entry.id}</span>
                <span className={styles.mapBody}>
                  <span className={styles.mapTitle}>{entry.title}</span>
                  {entry.note ? <span className={styles.mapNote}>{entry.note}</span> : null}
                </span>
                <span className={styles.badge}>{stepLabel(entry.surface)}</span>
                <span className={styles.mapArrow} aria-hidden="true">
                  →
                </span>
              </>
            );

            return (
              <li key={entry.id}>
                {entry.id === 1 || entry.id === 2 ? (
                  <button
                    type="button"
                    className={`${styles.mapRow} ${styles.mapRowButton}`}
                    onClick={() => openStep(entry.id === 1 ? 1 : 2)}
                  >
                    {body}
                  </button>
                ) : (
                  <Link className={styles.mapRow} href={entry.href}>
                    {body}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
        <div className={styles.quietRow}>
          <Link className={styles.quietLink} href="/borrower/restock">
            Opcional: reposición automática · {PILOT}, no en cadena
          </Link>
        </div>
        <p className={styles.disclosure}>
          Personas y comercios ficticios · dólares digitales de prueba · sin datos personales.
        </p>
        <p className={styles.disclosure}>
          En este piloto, el pago al proveedor en bolívares por Pago Móvil vía Coco no está
          verificado: queda fuera del recorrido.
        </p>
      </section>
    </div>
  );
}
