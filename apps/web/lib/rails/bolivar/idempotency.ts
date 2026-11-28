/**
 * The one key that makes a payout un-repeatable (spec 014 §3).
 *
 * `Idempotency-Key` is what the provider documents as the difference between a
 * retry and paying twice: "Un reintento de red sin ella es exactamente cómo se
 * paga dos veces" (<https://bolivarconnect.com/docs/referencia/idempotencia/>).
 *
 * The key is a function of the Solana order and nothing else, so every path that
 * can reach the payout — a double click, a page refresh, an impatient retry after
 * a timeout — sends the same key, and the provider replays its original answer
 * (`Idempotent-Replayed: true`) instead of moving money again. It deliberately
 * does not include a timestamp or a leg index: a second leg would be a second
 * order, not the same 12 seconds later.
 *
 * SHA-256 comes from `../coco/hash`, the plain-ESM implementation this app already
 * verifies against the FIPS 180-4 vectors: no dependency, and identical behaviour
 * in Node and in the browser bundle.
 */

import { sha256Hex } from "../coco/hash";

/** Stable, non-secret, reproducible from the order alone. */
export function payoutIdempotencyKey(orderRef: string): string {
  const ref = orderRef.trim();
  if (ref === "") {
    throw new Error("a payout idempotency key needs an order reference");
  }
  return sha256Hex(`fiapact:payout:${ref}`);
}
