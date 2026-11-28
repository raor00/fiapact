"use client";

/**
 * The compact guided bar that rides on the existing `/borrower/*` screens
 * (spec 015 §2, Screens C–H).
 *
 * It is a passenger, never a rewrite: the borrower screens keep their own
 * content, and the bar adds one step pill, one Spanish cue and one primary
 * action. Where it appears is decided by the URL (`?guided=1`) or by the
 * `sessionStorage` flag `/start` sets, so a judge who tabs through the app keeps
 * the thread, while a plain visit to `/borrower` renders nothing at all.
 *
 * Zero CLS by construction: the bar is `position: fixed`, so its arrival after
 * hydration moves no painted pixel, and the room it needs is added as document
 * height (`html[data-guided="1"]`) instead of content padding.
 *
 * `Salir` is a real exit: it clears the stored flag before leaving for `/start`,
 * so a later plain `/borrower` visit renders no chrome at all. `/start` only arms
 * guided mode when the visitor takes a guided step, which is what makes the exit
 * stick instead of being re-armed by the entry screen.
 */

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  GUIDED_STEP_COUNT,
  SESSION_GUIDED,
  SESSION_STEP,
  guidedStepFor,
} from "../../lib/start/steps";
import styles from "./start.module.css";

export function GuidedBar() {
  const pathname = usePathname() ?? "";
  const params = useSearchParams();
  const fromUrl = params.get("guided") === "1";
  const tab = params.get("tab");
  const [stored, setStored] = useState(false);

  const guided = fromUrl || stored;
  const step = guidedStepFor(pathname, tab);

  const exitGuided = useCallback(() => {
    try {
      window.sessionStorage.removeItem(SESSION_GUIDED);
      window.sessionStorage.removeItem(SESSION_STEP);
    } catch {
      // Private mode blocks storage: the URL flag was the only entry then.
    }
    setStored(false);
    delete document.documentElement.dataset.guided;
  }, []);

  useEffect(() => {
    try {
      setStored(window.sessionStorage.getItem(SESSION_GUIDED) === "1");
    } catch {
      // Private mode blocks storage: the URL flag still works.
    }
  }, [pathname]);

  useEffect(() => {
    if (!guided) return;
    document.documentElement.dataset.guided = "1";
    if (step) {
      try {
        window.sessionStorage.setItem(SESSION_STEP, String(step.id));
      } catch {
        // Same as above: the flow survives without storage.
      }
    }
    return () => {
      delete document.documentElement.dataset.guided;
    };
  }, [guided, step]);

  if (!guided || !step) return null;

  return (
    <div
      className={styles.guidedBar}
      role="region"
      aria-label="Recorrido guiado del piloto"
      data-guided-step={step.id}
    >
      <div className={styles.guidedInner}>
        <div className={styles.guidedText}>
          <span className={`${styles.stepPill} ${styles.stepPillSignal}`}>
            Paso {step.id} de {GUIDED_STEP_COUNT} · {step.title}
          </span>
          <p className={styles.guidedCue}>{step.cue}</p>
        </div>
        <div className={styles.guidedActions}>
          {step.next && step.nextLabel ? (
            <Link className={styles.guidedNext} href={step.next}>
              {step.nextLabel} →
            </Link>
          ) : null}
          <Link className={styles.guidedExit} href="/start" onClick={exitGuided}>
            Salir
          </Link>
        </div>
      </div>
    </div>
  );
}
