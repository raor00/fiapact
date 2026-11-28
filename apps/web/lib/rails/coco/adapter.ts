/**
 * The edge-rail domain contract (spec 008 §3, §5).
 *
 * This is the seam a screen sees. A component asks for a customer payment or a
 * payout, gets a typed result, and renders copy — it never touches a transport
 * client, never builds an idempotency key, and never sees an unmasked
 * destination. The only implementation in the pilot is
 * `SimulatedCocoRailAdapter`; a future web SDK, momentary dialog or backend API
 * implements the same methods and cannot widen them, because the interface has
 * no live-only surface at all.
 *
 * Priorities (product constraint, Rafael 2026-11-28; spec 008 §4):
 *  1. `createCustomerCheckout` (kind `customer_checkout_pm`) is the primary
 *     rail: a customer pays a merchant inside Fiapact's own app. It carries no
 *     beneficiary because there is none.
 *  2. `createSupplierPayout` stays in the contract and stays **blocked**: public
 *     documentation proves a customer-to-merchant charge, not a platform paying
 *     a business. It answers `SOLANA_NOT_RELEASED` when the order is not
 *     released, and `BLOCKED_UNVERIFIED_FLOW` in every other case.
 *  3. No fake finality: `submit` may reach `processing` / `simulated_processing`
 *     and nothing further on its own; `reconcile` is the one explicit step that
 *     closes the pilot demo (spec 008 §5.2).
 *
 * Failures are values, not exceptions: a screen has to branch on a code it can
 * render, and an uncaught throw inside a view is the crash this design exists to
 * prevent.
 */

import type { OrderState } from "../../chain/types";
import type { BeneficiaryInput } from "./beneficiary";
import type {
  CocoBridgeStatus,
  CocoErrorCode,
  CocoProcessingReceipt,
  CocoRailMode,
  PaymentIntent,
} from "./types";

export type CocoRailSuccess<T> = { ok: true; value: T };

export type CocoRailFailure = {
  ok: false;
  errorCode: CocoErrorCode;
  /** Machine-readable cause. Never contains a raw destination (spec 008 §9). */
  detail: string;
  /**
   * The refused intent, parked in a terminal refusal state (`blocked_unverified`
   * for the demoted payout leg). Present only when a screen needs to show *why*
   * the leg is closed; it is never executable.
   */
  blockedIntent?: PaymentIntent;
};

export type CocoRailResult<T> = CocoRailSuccess<T> | CocoRailFailure;

export function railOk<T>(value: T): CocoRailSuccess<T> {
  return { ok: true, value };
}

export function railFail(
  errorCode: CocoErrorCode,
  detail: string,
  extra?: { blockedIntent?: PaymentIntent },
): CocoRailFailure {
  return extra?.blockedIntent
    ? { ok: false, errorCode, detail, blockedIntent: extra.blockedIntent }
    : { ok: false, errorCode, detail };
}

/**
 * PRIMARY rail: a customer pays a merchant for one sale, in place, inside
 * Fiapact. Deliberately PII-free — no beneficiary, no phone, no document — so the
 * only personal data on this path is what the screen already shows.
 */
export type CustomerCheckoutRequest = {
  /** Sale or order code the opaque rail reference is derived from, e.g. "PO-1042-1". */
  saleRef: string;
  /** Opaque Solana account reference for the pact/order this sale repays. */
  solanaEntityRef: string;
  /** Integer USDC base units (6 decimals) as a decimal string. */
  amountUsdBaseUnits: string;
  /** America/Caracas business date as yyyymmdd. */
  caracasDate: string;
  /** Unix seconds; passed in so nothing in the domain reads a clock. */
  nowUnix: number;
  /** Which payment leg of that sale this is: 0 for the first. */
  legIndex?: number;
};

/**
 * BLOCKED rail. Kept so the refusal is explicit: `orderState` is the
 * authoritative Solana state, and the capability gate is not negotiable while the
 * public documentation only covers a customer-to-merchant charge.
 */
export type SupplierPayoutRequest = {
  /** Order code the opaque rail reference is derived from, e.g. "PO-1042-1". */
  orderRef: string;
  /** Solana order state; only `Released` gets past the first gate. */
  orderState: OrderState;
  /** Opaque Solana account reference. Correlates off-chain only. */
  solanaEntityRef: string;
  /** Integer USDC base units (6 decimals) as a decimal string. */
  amountUsdBaseUnits: string;
  /**
   * Destination fields. Validated and masked only when a payout is actually
   * supported; today the leg is refused before any of this is read, and the
   * refusal never echoes a value.
   */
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
  /**
   * True only when the money movement itself is conclusively verified. A rail
   * that answered `processing` has accepted a request, not completed a payment,
   * so this is false in the pilot and stays false until a reconciled reference
   * exists (spec 008 §7.3).
   */
  finalized: boolean;
  /**
   * True when somebody or something must reconcile before anything closes. A
   * simulation moves nothing, so it has nothing to reconcile; an accepted live
   * payout does.
   */
  reconciliationRequired: boolean;
  /** Badge the receipt must render verbatim. */
  receiptBadge: string;
  /** Non-PII activity note; a preview in the pilot, a real annotation post-GO. */
  activityNote: string;
  /**
   * The receipt the rail itself returned: `status: "processing"` with
   * `finalityVerified: false`. A screen shows it, never interprets it as a
   * settlement (spec 008 §5.1).
   */
  processingReceipt: CocoProcessingReceipt;
};

export interface CocoRailAdapter {
  readonly mode: CocoRailMode;
  readonly bridgeStatus: CocoBridgeStatus;

  /**
   * Primary path. Validates and quotes one customer payment. Refuses with
   * `NO_BRIDGE`, `DUPLICATE_INTENT`, `INVALID_BENEFICIARY` (bad amount or
   * reference) or `RAIL_OFF` instead of creating an intent it cannot honour.
   */
  createCustomerCheckout(
    request: CustomerCheckoutRequest,
    existing?: readonly PaymentIntent[],
  ): CocoRailResult<PaymentIntent>;

  /**
   * Blocked path. Answers `SOLANA_NOT_RELEASED` when the order is not released,
   * and `BLOCKED_UNVERIFIED_FLOW` when it is: the pilot has no proven way to
   * pay a business, so it never pretends to. `existing` is accepted for contract
   * symmetry and is unused, because no intent is created and nothing can collide.
   */
  createSupplierPayout(
    request: SupplierPayoutRequest,
    existing?: readonly PaymentIntent[],
  ): CocoRailResult<PaymentIntent>;

  /**
   * Takes a quoted intent to the honest ceiling of the rail: `processing` for a
   * live leg, `simulated_processing` for the pilot mirror. It never settles
   * anything. It also never re-invokes a payment whose outcome is uncertain: it
   * answers `NETWORK_UNCERTAIN` and leaves reconciliation to a status query or
   * a human officer.
   */
  submit(
    intent: PaymentIntent,
    existing?: readonly PaymentIntent[],
  ): CocoRailResult<CocoSettlement>;

  /**
   * The one explicit reconciliation step. In the pilot it closes the simulated
   * micro-flow (`simulated_processing` -> `simulated_reconciled`) after a person
   * read the receipt; a reconciled reference for a live leg would go through
   * `confirmReconciledSettlement` instead. It never re-submits a payment.
   */
  reconcile(
    intent: PaymentIntent,
    existing?: readonly PaymentIntent[],
  ): CocoRailResult<CocoSettlement>;

  /** The exact non-PII note a settlement would annotate. */
  activityNotePreview(intent: PaymentIntent): CocoRailResult<string>;
}
