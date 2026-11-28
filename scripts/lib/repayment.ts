/**
 * Pure repayment arithmetic and level-up classification.
 *
 * Extracted from `demo-catalog.ts` so both can be verified WITHOUT a cluster,
 * which is the only honest way to check them in this repository: a demo whose
 * numbers are only exercised on a validator is a demo whose numbers nobody has
 * seen. These functions are total and side-effect free.
 *
 * Grounding (read from `programs/fiapact/src/lib.rs`, not invented):
 *
 * - `repay_split`: `to_funder = min(amount * repay_bps / 10000, outstanding - pending)`
 *   with FLOORED basis points, and `fee = amount * platform_fee_bps / 10000`.
 * - The Pact becomes `Repaid` only when `outstanding` reaches exactly 0.
 * - `evaluate_pact` scores only a Pact that is already `repaid` and not yet
 *   `evaluated`; a catalog Pact additionally needs its order `released` with
 *   `released_by_confirmation`, no late close and no lost dispute.
 */

import { DemoError } from "./cli-common";

/** Basis points denominator: 10_000 = 100%. */
export const BPS = 10_000n;

/** `ceil(a / b)` for positive bigints. */
export function ceilDiv(a: bigint, b: bigint): bigint {
  if (b <= 0n) throw new DemoError(`ceilDiv needs a positive divisor, got ${b}`);
  if (a < 0n) throw new DemoError(`ceilDiv needs a non-negative dividend, got ${a}`);
  return (a + b - 1n) / b;
}

/** The funder leg of one rail-A sale, floored exactly like the program. */
export function funderLegOf(amount: bigint, repayBps: number): bigint {
  if (!Number.isInteger(repayBps) || repayBps < 0 || repayBps > 10_000) {
    throw new DemoError(`repayBps must be an integer in 0..10000, got ${repayBps}`);
  }
  return (amount * BigInt(repayBps)) / BPS;
}

/** The platform fee leg of one rail-A sale, floored like the program. */
export function feeLegOf(amount: bigint, platformFeeBps: number): bigint {
  return (amount * BigInt(platformFeeBps)) / BPS;
}

/**
 * Sale volume whose floored funder leg retires `obligation`.
 *
 * With `repayBps = 0` there is no funder leg at all, so no volume can ever
 * retire the obligation; that returns `null` instead of pretending.
 */
export function settlementVolumeFor(obligation: bigint, repayBps: number): bigint | null {
  if (obligation < 0n) throw new DemoError(`obligation cannot be negative: ${obligation}`);
  if (repayBps <= 0) return null;
  if (obligation === 0n) return 0n;
  return ceilDiv(obligation * BPS, BigInt(repayBps));
}

/** What the script observed about the Pact and its order, for classification. */
export interface LevelUpInputs {
  /** `PactState` as the SDK names it, e.g. "repaid". */
  pactState: string;
  /** `Pact.evaluated`. */
  evaluated: boolean;
  /** `Pact.has_late_close`. */
  hasLateClose: boolean;
  /** `PurchaseOrder` read back, or null when the account was absent. */
  order: {
    state: string;
    releasedByConfirmation: boolean;
    disputeOpenedBy: number;
    disputeSupplierBps: number;
  } | null;
}

/**
 * Why the level-up did NOT run, in the program's own words.
 *
 * Empty array = every on-chain condition the program checks is satisfied, so a
 * missing level-up would be a program bug, not a demo artefact. That distinction
 * is the whole point of this function.
 */
export function levelUpBlockers(input: LevelUpInputs): string[] {
  const reasons: string[] = [];

  if (input.pactState !== "repaid") {
    reasons.push(`pact is ${input.pactState}, not Repaid (evaluate_pact only scores a terminal Repaid)`);
  } else if (input.evaluated) {
    reasons.push("the Pact was already scored once (evaluate_pact is idempotent)");
  }

  if (input.hasLateClose) reasons.push("the Pact has a late close");

  if (!input.order) {
    reasons.push("no PurchaseOrder account (a catalog Pact fails closed without it)");
  } else {
    if (input.order.state !== "released") reasons.push(`order is ${input.order.state}, not released`);
    if (!input.order.releasedByConfirmation) {
      reasons.push("the order was not released BY CONFIRMATION (a timeout release earns no credit)");
    }
    if (input.order.disputeOpenedBy !== 0 && input.order.disputeSupplierBps !== 0) {
      reasons.push("the borrower lost a dispute on this Pact");
    }
  }

  return reasons;
}
