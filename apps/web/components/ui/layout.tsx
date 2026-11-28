/**
 * Server-safe layout primitives. No hooks, no client boundary: they render on the
 * server and cost nothing in the client bundle.
 */

import type { ReactNode } from "react";

export function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="eyebrow">{children}</p>;
}

/** Hairline section marker with a label on the left and a rule on the right. */
export function SectionRule({ children }: { children: ReactNode }) {
  return (
    <h2 className="section-rule" style={{ margin: "var(--space-7) 0 var(--space-5)" }}>
      <span>{children}</span>
    </h2>
  );
}

/** Panel with an inert hairline grid behind its content. */
export function Panel({
  children,
  className,
  grid = true,
}: {
  children: ReactNode;
  className?: string;
  grid?: boolean;
}) {
  return (
    <div className={`panel ${className ?? ""}`}>
      {grid ? <div className="panel-grid" aria-hidden="true" /> : null}
      <div className="panel-body">{children}</div>
    </div>
  );
}

/** Single-spotlight surface for high-impact blocks. */
export function SpotlightSurface({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`spotlight ${className ?? ""}`}>{children}</div>;
}

/** Label + value pair for the proof strip. */
export function Proof({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <span className="label">{label}</span>
      <span className="value">{value}</span>
    </div>
  );
}
