"use client";

/**
 * Integrity report — the rendered result of the two independent proofs (spec 004
 * §7, spec 009 §3 D10).
 *
 * The proofs themselves are unchanged: `runIntegrityReport` computes them before
 * this panel renders, and the panel only reveals what was already decided. The
 * sequence is a reading aid, not a source of truth:
 *
 *  - each proof row settles into place, then its verdict chip appears;
 *  - `COINCIDE` / `NIVEL VERIFICADO` are green because they are states;
 *  - a mismatch is never animated into something pleasant: when a proof fails the
 *    whole report renders at once, red, with no stagger and no draw;
 *  - reduced motion and the first server paint show the final state directly.
 */

import { motion, useReducedMotion } from "motion/react";
import type { IntegrityReport } from "../../lib/chain/types";
import { DURATION, EASE } from "../../lib/motion/tokens";

/** Motion accepts a cubic-bezier tuple; spreading the const widens it to number[]. */
const EASE_CURVE: [number, number, number, number] = [EASE[0], EASE[1], EASE[2], EASE[3]];
import s from "./observatory.module.css";

function verdict(proof: IntegrityReport["proofs"][number]): string {
  if (proof.id === "level-replay") return proof.ok ? "NIVEL VERIFICADO" : "NIVEL NO COINCIDE";
  return proof.ok ? "COINCIDE" : "NO COINCIDE";
}

export function IntegrityReportPanel({
  report,
  clockLabel,
}: {
  report: IntegrityReport;
  clockLabel: string;
}) {
  const reduced = useReducedMotion();
  const animate = report.allOk && !reduced;

  return (
    <div aria-live="polite">
      <p className={report.allOk ? "notice notice-ok" : "notice notice-alert"}>
        <strong>{report.allOk ? "LAS DOS PRUEBAS PASAN" : "AL MENOS UNA PRUEBA FALLA"}</strong> ·{" "}
        {report.allOk
          ? "recalculado sobre los datos renderizados, no sobre esta interfaz."
          : "no confíes en esta vista hasta que el desvío se explique."}
        <span className="tiny muted"> · reloj: {clockLabel}</span>
      </p>
      <div className={s.integrityGrid}>
        {report.proofs.map((proof, index) => {
          const verdictLabel = verdict(proof);
          const settle = (extra: number) => ({
            duration: DURATION.base,
            ease: EASE_CURVE,
            delay: animate ? index * DURATION.slow + extra : 0,
          });
          return (
            <motion.article
              key={`${proof.id}-${proof.label}`}
              className={s.proof}
              data-ok={proof.ok}
              initial={animate ? { opacity: 0, y: 10 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={settle(0)}
            >
              <div className={s.panelHead} style={{ marginBottom: 0 }}>
                <span className={s.proofLabel}>{proof.label}</span>
                <motion.span
                  className={proof.ok ? "pill pill-ok" : "pill pill-alert"}
                  initial={animate ? { opacity: 0 } : false}
                  animate={{ opacity: 1 }}
                  transition={settle(DURATION.base)}
                >
                  {verdictLabel}
                </motion.span>
              </div>
              <p className={s.proofNote}>{proof.note}</p>
              <div className={s.proofValues}>
                <span>
                  <b>recalculado</b> {proof.expected}
                </span>
                <span>
                  <b>registrado</b> {proof.actual}
                </span>
              </div>
            </motion.article>
          );
        })}
      </div>
    </div>
  );
}
