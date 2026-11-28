/**
 * Data-quality panel — what the ledger cannot prove right now.
 *
 * This is the honest half of the observatory: instead of a green checkmark over
 * an empty cell, a human sees which event lost its signature, which funds event
 * arrived without an amount, and which Pact has no reconstructable trail.
 *
 * Server-safe: no hooks, no client boundary.
 */

import type { DataIssue } from "../../lib/audit/telemetry";
import s from "./observatory.module.css";

export function DataQualityPanel({ issues }: { issues: DataIssue[] }) {
  return (
    <div className={s.frame}>
      <div className={s.frameBody}>
        <div className={s.panelHead}>
          <div>
            <p className={s.panelKicker}>Control de lectura</p>
            <h2>Lo que este registro no puede probar</h2>
          </div>
          <span className={issues.length === 0 ? "pill pill-ok" : "pill pill-warn"}>
            {issues.length === 0 ? "Sin huecos" : `${issues.length} hueco(s)`}
          </span>
        </div>

        {issues.length === 0 ? (
          <div className={s.riskBlock} data-tone="ok">
            <strong>Todos los eventos decodificados traen su prueba.</strong>
            Cada fila del libro tiene referencia de firma y los movimientos de dinero traen monto.
            Eso no valida la intención del programa: solo prueba que la lectura no perdió nada.
          </div>
        ) : (
          <ul className={s.qualityList}>
            {issues.map((issue) => (
              <li key={issue.id} className={s.qualityItem} data-severity={issue.severity}>
                <span className={s.qualityTitle}>{issue.title}</span>
                <span className={s.qualityDetail}>{issue.detail}</span>
              </li>
            ))}
          </ul>
        )}

        <p className="tiny muted" style={{ marginBottom: 0 }}>
          Un hueco nunca se rellena con un valor estimado: se muestra, se marca y se deja a la vista
          del auditor.
        </p>
      </div>
    </div>
  );
}
