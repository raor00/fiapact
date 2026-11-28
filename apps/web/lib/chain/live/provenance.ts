/**
 * Provenance log for the live seam (spec 004 §6).
 *
 * Every surface records where its numbers came from. A live read that fails
 * records a fixture fallback *with its reason*, so no screen can quietly pass a
 * fixture value off as chain truth.
 */

import type { ProvenanceSurface, SurfaceProvenance } from "../types";

export class ProvenanceLog {
  private readonly entries = new Map<ProvenanceSurface, SurfaceProvenance>();

  live(surface: ProvenanceSurface, detail: string): void {
    this.entries.set(surface, { surface, source: "live", detail });
  }

  fallback(surface: ProvenanceSurface, reason: string): void {
    this.entries.set(surface, {
      surface,
      source: "fixture",
      detail: `Lectura en cadena no disponible; se muestra el fixture etiquetado. Motivo: ${reason}`,
    });
  }

  fixture(surface: ProvenanceSurface, detail: string): void {
    this.entries.set(surface, { surface, source: "fixture", detail });
  }

  snapshot(): SurfaceProvenance[] {
    return [...this.entries.values()].sort((a, b) => a.surface.localeCompare(b.surface));
  }

  reset(): void {
    this.entries.clear();
  }
}

export const FIXTURE_SURFACES: ProvenanceSurface[] = [
  "audit",
  "pacts",
  "catalog",
  "restock",
  "supplier",
  "officer",
  "daily-close",
  "actions",
];

/** Compact one-line summary for headers and logs. */
export function summarizeProvenance(entries: SurfaceProvenance[]): string {
  if (entries.length === 0) return "sin lecturas registradas";
  const live = entries.filter((entry) => entry.source === "live").length;
  const fixture = entries.length - live;
  return `${live} superficie(s) en cadena · ${fixture} con fixture`;
}
