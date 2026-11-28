/**
 * The key that makes a payout un-repeatable (spec 014 §3, refutation B-02).
 *
 * `Idempotency-Key` is what the provider documents as the difference between a
 * retry and paying twice: "Un reintento de red sin ella es exactamente cómo se
 * paga dos veces" (<https://bolivarconnect.com/docs/referencia/idempotencia/>).
 *
 * The key is derived from the order **and the quote**, and that pairing is the
 * whole point:
 *
 *  - the provider fingerprints method + path + serialized body for 24 hours, so the
 *    same key with a different body answers `409 idempotency_key_reused`;
 *  - a quote is single-use and lives ~60 seconds, so after `quote_expired` or a
 *    `failed` payout the retry **must** carry a new `quoteId` and therefore a new
 *    key. Deriving from the order alone would lock that order out for a day;
 *  - retrying the *same* quote (a timeout, a 503) keeps the same key, so the
 *    provider replays its original answer instead of moving money twice.
 *
 * One active payout per order is enforced separately, by the intent store: there is
 * at most one intent per order reference, and it refuses a new quote while a payout
 * is `submitted`, `unknown` or `settled`.
 *
 * SHA-256 comes from `../coco/hash`, the plain-ESM implementation this app already
 * verifies against the FIPS 180-4 vectors.
 */

import { sha256Hex } from "../coco/hash";

/** Stable for one (order, quote) pair; reproducible on both sides of a retry. */
export function payoutIdempotencyKey(orderRef: string, quoteId: string): string {
  const ref = orderRef.trim();
  const quote = quoteId.trim();
  if (ref === "") {
    throw new Error("a payout idempotency key needs an order reference");
  }
  if (quote === "") {
    throw new Error("a payout idempotency key needs a quote reference");
  }
  return sha256Hex(`fiapact:payout:${ref}:${quote}`);
}
