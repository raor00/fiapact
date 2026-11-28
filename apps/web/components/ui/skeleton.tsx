/**
 * Skeleton loaders. Pure CSS shimmer (transform + opacity), inert under
 * `prefers-reduced-motion`, and announced politely so a screen reader hears
 * "cargando" instead of a wall of empty boxes.
 */

import type { CSSProperties } from "react";

type SkeletonProps = {
  width?: CSSProperties["width"];
  height?: CSSProperties["height"];
  className?: string;
  label?: string;
};

export function Skeleton({ width, height = "1em", className, label }: SkeletonProps) {
  return (
    <span
      className={`skeleton ${className ?? ""}`}
      style={{ display: "block", width: width ?? "100%", height }}
      role="presentation"
      aria-label={label}
    />
  );
}

export function SkeletonText({ lines = 3, label = "Cargando texto" }: { lines?: number; label?: string }) {
  return (
    <div role="status" aria-live="polite" aria-label={label}>
      {Array.from({ length: lines }, (_, index) => (
        <span
          key={index}
          className="skeleton skeleton-line"
          style={{ width: index === lines - 1 ? "62%" : "100%" }}
        />
      ))}
    </div>
  );
}

export function SkeletonTitle({ label = "Cargando título" }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" aria-label={label}>
      <span className="skeleton skeleton-title" />
    </div>
  );
}

export function SkeletonCard({ label = "Cargando contenido" }: { label?: string }) {
  return (
    <div className="card" role="status" aria-live="polite" aria-label={label}>
      <span className="skeleton skeleton-title" />
      <span className="skeleton skeleton-line" />
      <span className="skeleton skeleton-line" style={{ width: "84%" }} />
      <span className="skeleton skeleton-block" />
    </div>
  );
}
