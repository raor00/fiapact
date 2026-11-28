/**
 * Streaming skeleton for /officer.
 *
 * The risk posture strip and one action card, so the console keeps its shape
 * while the adapter answers. Announced once; inert under reduced motion.
 */

import { OpsShell } from "../../components/site-shell";
import { Skeleton, SkeletonCard } from "../../components/ui/skeleton";

export default function OfficerLoading() {
  return (
    <OpsShell subtitle="Panel oficial de cumplimiento">
      <div className="page-head">
        <div>
          <p className="eyebrow">W5 · Oficial de cumplimiento</p>
          <h1>Panel oficial</h1>
          <p>Cargando la postura de riesgo y las decisiones pendientes.</p>
        </div>
        <Skeleton width={200} height="1.5em" label="Cargando estado de la atestación" />
      </div>

      <div className="proof-strip" role="status" aria-live="polite" aria-label="Cargando postura de riesgo">
        {[0, 1, 2, 3].map((cell) => (
          <div key={cell}>
            <Skeleton width="55%" height="0.7em" />
            <Skeleton width="45%" height="1.7em" />
            <Skeleton width="80%" height="0.7em" />
          </div>
        ))}
      </div>

      <div className="stack" style={{ gap: "var(--space-4)", marginTop: "var(--space-5)" }}>
        <SkeletonCard label="Cargando términos pendientes" />
        <SkeletonCard label="Cargando disputas abiertas" />
      </div>
    </OpsShell>
  );
}
