/**
 * Route-level loading state for the whole borrower subtree.
 *
 * Shaped like the real screens (head, money rail, two cards) so the transition
 * reads as the page filling in, not as a white flash. The skeletons announce
 * themselves through the shared component's polite status role.
 */

import { SkeletonCard } from "../../components/ui/skeleton";

export default function BorrowerLoading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <div className="page-head">
        <div style={{ display: "grid", gap: "var(--space-2)", width: "min(420px, 100%)" }}>
          <span className="skeleton skeleton-title" style={{ width: "58%" }} />
          <span className="skeleton skeleton-line" style={{ width: "88%" }} />
        </div>
        <span className="skeleton" style={{ width: "132px", height: "26px" }} />
      </div>

      <div className="grid grid-3" style={{ marginBottom: "var(--space-4)" }}>
        {Array.from({ length: 3 }, (_, index) => (
          <div className="stat" key={index}>
            <span className="skeleton skeleton-line" style={{ width: "46%" }} />
            <span className="skeleton" style={{ height: "1.8em", width: "72%" }} />
          </div>
        ))}
      </div>

      <SkeletonCard label="Cargando tu información" />
      <SkeletonCard label="Cargando el detalle" />
      <p className="tiny muted">Cargando tu información…</p>
    </div>
  );
}
