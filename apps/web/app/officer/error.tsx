"use client";

/**
 * Error boundary for /officer.
 *
 * An officer console that cannot read pact state must not present an empty
 * "no disputes" screen as if nothing needed attention.
 */

import { OpsShell } from "../../components/site-shell";

export default function OfficerError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <OpsShell subtitle="Panel oficial de cumplimiento">
      <div className="page-head">
        <div>
          <p className="eyebrow">W5 · Oficial de cumplimiento</p>
          <h1>No se pudo cargar el panel</h1>
          <p>
            No hay lectura de Pacts ni de disputas ahora mismo. Esto no significa que no haya
            disputas abiertas: significa que no pudimos leerlas.
          </p>
        </div>
      </div>

      <div className="notice notice-alert" role="alert">
        <p style={{ margin: 0 }}>
          <strong>Detalle técnico:</strong> {error.message}
          {error.digest ? ` · referencia ${error.digest}` : ""}
        </p>
      </div>

      <div className="row" style={{ marginTop: "var(--space-4)" }}>
        <button type="button" onClick={reset}>
          Reintentar
        </button>
        <a className="button ghost" href="/audit">
          Ir a la auditoría pública
        </a>
      </div>
    </OpsShell>
  );
}
