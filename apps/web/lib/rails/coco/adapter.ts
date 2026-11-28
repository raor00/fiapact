/**
 * The Coco rail domain contract (spec 008 §3, §5).
 *
 * This is the seam a screen sees. A component asks for a supplier payout, gets a
 * typed result, and renders copy — it never touches a mobile bridge, never builds
 * an idempotency key, and never sees an unmasked destination. The only
 * implementation in the pilot is `SimulatedCocoRailAdapter`; a bridge read-only
 * probe and a future licensed live adapter implement the same three methods and
 * cannot widen them, because the interface has no live-only surface at all.
 *
 * Failures are values, not exceptions: a screen has to branch on a code it can
 * render, and an uncaught throw inside a WebView is the crash this design exists
 * to prevent.
 */

import type { OrderState } from "../../chain/types";
import type { BeneficiaryInput } from "./beneficiary";
import type {
  CocoBridgeStatus,
  CocoErrorCode,
  CocoRailMode,
  PaymentIntent,
} from "./types";

export type CocoRailSuccess<T> = { ok: true; value: T };

export type CocoRailFailure = {
  ok: false;
  errorCode: CocoErrorCode;
  /** Machine-readable cause. Never contains a raw destination (spec 008 §9). */
  detail: string;
};

export type CocoRailResult<T> = CocoRailSuccess<T> | CocoRailFailure;

export function railOk<T>(value: T): CocoRailSuccess<T> {
  return { ok: true, value };
}

export function railFail(errorCode: CocoErrorCode, detail: string): CocoRailFailure {
  return { ok: false, errorCode, detail };
}

/**
 * What a supplier payout needs from the caller. `orderState` is the authoritative
 * Solana state: the rail never infers it, and never widens it.
 */
export type SupplierPayoutRequest = {
  /** Order code the opaque rail reference is derived from, e.g. "PO-1042-1". */
  orderRef: string;
  /** Solana order state; only `Released` authorizes a payout leg. */
  orderState: OrderState;
  /** Opaque Solana account reference. Correlates off-chain only. */
  solanaEntityRef: string;
  /** Integer USDC base units (6 decimals) as a decimal string. */
  amountUsdBaseUnits: string;
  /** Raw destination fields, used to validate and mask. Never persisted as given. */
  beneficiary: BeneficiaryInput;
  /** America/Caracas business date as yyyymmdd. */
  caracasDate: string;
  /** Unix seconds; passed in so nothing in the domain reads a clock. */
  nowUnix: number;
  /** Which payout leg of that order this is: 0 for the first. */
  legIndex?: number;
};

/** Outcome of one settlement attempt, honest about whether value moved. */
export type CocoSettlement = {
  intent: PaymentIntent;
  /** True whenever no value moved. Always true in the pilot. */
  simulated: boolean;
  /** Badge the receipt must render verbatim. */
  receiptBadge: string;
  /** Non-PII activity note; a preview in the pilot, a real annotation post-GO. */
  activityNote: string;
};

export interface CocoRailAdapter {
  readonly mode: CocoRailMode;
  readonly bridgeStatus: CocoBridgeStatus;

  /**
   * Validates and quotes one payout leg. Refuses with `SOLANA_NOT_RELEASED`,
   * `INVALID_BENEFICIARY`, `DUPLICATE_INTENT`, `NO_BRIDGE` or `RAIL_OFF` instead
   * of creating an intent it cannot honour.
   */
  createSupplierPayout(
    request: SupplierPayoutRequest,
    existing?: readonly PaymentIntent[],
  ): CocoRailResult<PaymentIntent>;

  /**
   * Moves a quoted intent to its settlement. Never re-invokes a payout whose
   * outcome is uncertain: it answers `NETWORK_UNCERTAIN` and leaves reconciliation
   * to a status query or a human officer.
   */
  submit(
    intent: PaymentIntent,
    existing?: readonly PaymentIntent[],
  ): CocoRailResult<CocoSettlement>;

  /** The exact non-PII note a settlement would annotate. */
  activityNotePreview(intent: PaymentIntent): CocoRailResult<string>;
}
