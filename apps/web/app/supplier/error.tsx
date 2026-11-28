"use client";

/**
 * Error boundary for /supplier.
 *
 * A supplier route that cannot read custody must not look like "no orders":
 * it says out loud that nothing is known and offers a retry.
 */

import { OpsShell } from "../../components/site-shell";

export default function SupplierError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <OpsShell subtitle="Portal proveedor · Distribuidora Aurora">
      <div className="page-head">
        <div>
          <p className="eyebrow">W4 · Portal proveedor</p>
          <h1>No se pudo cargar tu portal</h1>
          <p>
            No hay datos de custodia para mostrar ahora mismo. Esto no significa que no tengas
            pedidos: significa que no pudimos leerlos.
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
