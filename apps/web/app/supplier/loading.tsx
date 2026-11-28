/**
 * Streaming skeleton for /supplier.
 *
 * Same shape as the rendered portal — counters, then order cards — so the page
 * never reflows into place once the adapter answers. Pure CSS shimmer, inert
 * under `prefers-reduced-motion`, and announced once as "Cargando".
 */

import { OpsShell } from "../../components/site-shell";
import { Skeleton, SkeletonCard } from "../../components/ui/skeleton";

export default function SupplierLoading() {
  return (
    <OpsShell subtitle="Portal proveedor · Distribuidora Aurora">
      <div className="page-head">
        <div>
          <p className="eyebrow">W4 · Portal proveedor</p>
          <h1>Distribuidora Aurora</h1>
          <p>Cargando la custodia y los pedidos de este portal.</p>
        </div>
        <Skeleton width={180} height="1.5em" label="Cargando estado del proveedor" />
      </div>

      <div className="proof-strip" role="status" aria-live="polite" aria-label="Cargando contadores">
        {[0, 1, 2, 3].map((cell) => (
          <div key={cell}>
            <Skeleton width="55%" height="0.7em" />
            <Skeleton width="70%" height="1.7em" />
            <Skeleton width="85%" height="0.7em" />
          </div>
        ))}
      </div>

      <div className="stack" style={{ gap: "var(--space-4)", marginTop: "var(--space-5)" }}>
        <SkeletonCard label="Cargando pedido entrante" />
        <SkeletonCard label="Cargando pedido entrante" />
      </div>
    </OpsShell>
  );
}
