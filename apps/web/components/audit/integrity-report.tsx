/**
 * Integrity report — the rendered result of the two independent proofs.
 *
 * Presentational only (the caller runs `runIntegrityReport`): the panel says
 * COINCIDE, NO COINCIDE, NIVEL VERIFICADO or NIVEL NO COINCIDE per proof and
 * never softens a mismatch into a warning colour.
 */

import type { IntegrityReport } from "../../lib/chain/types";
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
        {report.proofs.map((proof) => (
          <article key={`${proof.id}-${proof.label}`} className={s.proof} data-ok={proof.ok}>
            <div className={s.panelHead} style={{ marginBottom: 0 }}>
              <span className={s.proofLabel}>{proof.label}</span>
              <span className={proof.ok ? "pill pill-ok" : "pill pill-alert"}>{verdict(proof)}</span>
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
          </article>
        ))}
      </div>
    </div>
  );
}
