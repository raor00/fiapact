/**
 * Facts the money-trail dock needs (spec 009 §3 D3), derived from a `PactDetail`
 * the page already read.
 *
 * Pure and server-safe: no adapter call, no clock, no figure the page did not
 * already load. Keeping it in one place is what lets `/funder`, `/pact/[pactId]`,
 * `/supplier`, `/officer` and `/audit` show the same panel without four copies of
 * the same mapping.
 */

import { formatUsdc } from "../chain/format";
import type { PactDetail } from "../chain/types";

export type DockStopFacts = {
  stage: string;
  move: string;
  amount: string | null;
  detail: string;
};

/** The trail legs, in the shape `CapitalRail` renders. */
export function dockStopsFor(detail: PactDetail): DockStopFacts[] {
  return detail.trail.map((leg) => ({
    stage: leg.stage,
    move: `${leg.from} → ${leg.to}`,
    amount: leg.amountBaseUnits ? formatUsdc(leg.amountBaseUnits) : null,
    detail: leg.detail,
  }));
}

/** Short stage label for the collapsed pill. */
export function dockStageLabel(detail: PactDetail): string {
  const order = detail.order;
  if (order?.state === "Released") return "Liberado";
  if (order?.state === "Refunded") return "Reembolsado";
  if (order?.state === "Disputed") return "En disputa";
  if (order?.state === "Shipped") return "Enviado";
  if (order?.state === "Escrowed") return "En custodia";
  if (detail.fundedAtUnix) return "Fondeado";
  return "Sin fondear";
}

/**
 * The one Pact a role screen should show: what it must act on first (an open
 * dispute, then an escrowed order, then one in transit), otherwise the first
 * Pact the page loaded. `preferred` lets a page name its own focus — the incoming
 * order on `/supplier`, the default Pact on `/audit`.
 */
export function dockFocus(
  details: readonly (PactDetail | null)[],
  preferred?: string | null,
): PactDetail | null {
  const live = details.filter((detail): detail is PactDetail => detail !== null);
  if (live.length === 0) return null;

  if (preferred) {
    const named = live.find((detail) => detail.summary.pactRef === preferred);
    if (named) return named;
  }

  return (
    live.find((detail) => detail.order?.state === "Disputed") ??
    live.find((detail) => detail.order?.state === "Escrowed") ??
    live.find((detail) => detail.order?.state === "Shipped") ??
    live[0]
  );
}
