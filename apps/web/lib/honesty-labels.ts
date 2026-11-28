/**
 * Honesty labels — the one place the wording lives (decision, Rafael
 * 2026-11-28; amends spec 004 §6 and spec 009 §2.6).
 *
 * Labels, and only these:
 *
 *  - DEVNET: the value is a real devnet transaction, or it was decoded from a
 *    devnet RPC read. Ops, funder and audit surfaces may pair the label with a
 *    cluster-aware explorer link when a signature exists. Borrower surfaces
 *    render the label as text only: no link, no signature, no jargon.
 *  - LOCALNET: the same thing on a local validator. Ops surfaces only; a
 *    borrower surface treats a local read as `PILOT`.
 *  - PILOT: the value did not come from the chain. Fixture data, a button that
 *    answers on screen, the Coco Pago Móvil rail, the KYC/AML screening, the
 *    restock agent and Andreína's screen-only tab all wear this label. A pilot
 *    result is never labelled `Devnet`.
 *
 * The labels do not decide honesty by themselves. The logic stays where it was:
 * a green "done" state still requires a decoded chain event or an adapter result
 * that says `submitted`; the wording only changed.
 *
 * Not a label: the spec 004 §5.1 mandatory disclosure "dólares digitales de
 * prueba" stays verbatim in the borrower footer, the ops footer and the funding
 * copy. A sentence that merely mentions the mode is written on the screen and
 * has to pass `scripts/check-copy.mjs`, which now rejects "simulado/simulada"
 * and "datos de prueba" in the rendered copy of `app/` and `components/`.
 */

import type { ClusterName } from "./chain/types";

/** A result that did not come from the chain. */
export const PILOT = "Piloto";

/** The mode, when the sentence needs a noun: "Modo piloto", "Pago en piloto". */
export const PILOT_MODE = "Modo piloto";

/** A result read from, or written to, devnet. */
export const DEVNET = "Devnet";

/** A local validator result. Only ops surfaces ever name this cluster. */
export const LOCALNET = "Localnet";

/** Lower-case form for a compound chip: "Verificado · piloto". */
export const PILOT_LC = "piloto";

/** Upper-case form for a stamped badge: "PILOTO · COINCIDE". */
export const PILOT_UPPER = "PILOTO";

export type SurfaceMode = "fixture" | "live";

/** Which surface renders the caption: a borrower surface never names localnet. */
export type SurfaceTone = "ops" | "borrower";

/** Upper-case cluster chip, for the demo bar and the trail window. */
export function clusterChip(cluster: ClusterName): "DEVNET" | "LOCALNET" {
  return cluster === "localnet" ? "LOCALNET" : "DEVNET";
}

/**
 * Caption for a value whose provenance the same screen just stated.
 *
 * `live` means a decoded cluster read, so the label names the cluster that was
 * actually read: devnet always, localnet on ops surfaces only. A borrower
 * surface never names the local cluster and falls back to `PILOT`. Anything
 * that is not live is `PILOT`, never a cluster name.
 */
export function dataSourceLabel(
  mode: SurfaceMode,
  cluster: ClusterName,
  surface: SurfaceTone = "ops",
): string {
  if (mode !== "live") return PILOT_MODE;
  if (cluster === "devnet") return DEVNET;
  return surface === "borrower" ? PILOT_MODE : LOCALNET;
}
