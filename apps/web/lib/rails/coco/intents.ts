/**
 * `PaymentIntent` lifecycle: state machine, idempotency and integer money
 * (spec 008 §7.3, §10).
 *
 * Three invariants live here, and they are the reason this module is unit-tested
 * before any screen exists:
 *
 *  1. **One destination per leg.** The idempotency key is a function of
 *     (kind, Solana reference, leg index), so a retried click, a refreshed page
 *     or a dropped response can never produce a second payout for the same leg.
 *  2. **An uncertain network is not a failure to retry.** Once an intent is
 *     `submitted_to_coco`, a lost connection moves it to `reconciliation_mismatch`
 *     and forbids a blind re-invocation. Only a status query or a human officer
 *     resolves it.
 *  3. **Nothing moves before Solana releases.** A supplier payout is refused
 *     with `SOLANA_NOT_RELEASED` unless the authoritative order state is
 *     `Released`.
 *
 * Money never becomes a float: amounts are integer base units in a decimal
 * string, and the only arithmetic here is `BigInt` addition on integers.
 */

import type { OrderState } from "../../chain/types";
import { sha256Hex } from "./hash";
import {
  CocoRailError,
  type CocoRailMode,
  type MaskedBeneficiary,
  type PaymentIntent,
  type PaymentIntentKind,
  type PaymentIntentState,
} from "./types";

/** u64 ceiling: an amount above it can never reach the program. */
const U64_MAX = 18_446_744_073_709_551_615n;

/** Every edge the diagram in spec 008 §7.3 allows, and nothing else. */
export const INTENT_TRANSITIONS: Readonly<Record<PaymentIntentState, readonly PaymentIntentState[]>> = {
  draft: ["quoted", "no_bridge_blocked"],
  quoted: ["quote_expired", "simulated_settled", "awaiting_bridge_approval"],
  awaiting_bridge_approval: ["rejected_by_user", "submitted_to_coco", "failed_retryable"],
  submitted_to_coco: ["coco_escrowed", "reconciliation_mismatch"],
  coco_escrowed: ["settled", "coco_escrow_refunded", "reconciliation_mismatch"],
  settled: [],
  simulated_settled: [],
  no_bridge_blocked: [],
  rejected_by_user: [],
  quote_expired: ["quoted"],
  coco_escrow_refunded: [],
  failed_retryable: ["awaiting_bridge_approval"],
  failed_terminal: [],
  reconciliation_mismatch: ["settled", "failed_terminal"],
};

/** States where a second submission with the same key must be refused. */
export const DUPLICATE_BLOCKING_STATES: readonly PaymentIntentState[] = [
  "awaiting_bridge_approval",
  "submitted_to_coco",
  "coco_escrowed",
  "settled",
  "simulated_settled",
  "reconciliation_mismatch",
];

/** States where re-invoking a payout is forbidden: the money may already be out. */
export const BLIND_RETRY_FORBIDDEN_STATES: readonly PaymentIntentState[] = [
  "submitted_to_coco",
  "coco_escrowed",
  "reconciliation_mismatch",
];

export class IllegalIntentTransitionError extends Error {
  readonly from: PaymentIntentState;
  readonly to: PaymentIntentState;

  constructor(from: PaymentIntentState, to: PaymentIntentState) {
    super(`illegal PaymentIntent transition: ${from} -> ${to}`);
    this.name = "IllegalIntentTransitionError";
    this.from = from;
    this.to = to;
  }
}

// ---------------------------------------------------------------------------
// Money: integer base units, decimal strings, zero floating point.
// ---------------------------------------------------------------------------

/** Validates an unsigned integer decimal string that fits a u64. */
export function assertBaseUnits(value: string, label: string): string {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!/^(0|[1-9]\d*)$/.test(raw)) {
    throw new RangeError(`${label} must be an integer decimal string: ${JSON.stringify(value)}`);
  }
  if (BigInt(raw) > U64_MAX) {
    throw new RangeError(`${label} exceeds u64: ${raw}`);
  }
  return raw;
}

/**
 * Renders integer base units as a decimal string. Display decimals are
 * truncated, never rounded, so a shown amount is never larger than the stored
 * one (same rule as `lib/chain/format.ts`).
 */
export function formatUnits(baseUnits: string, decimals: number, displayDecimals: number): string {
  assertBaseUnits(baseUnits, "amount");
  if (!Number.isInteger(decimals) || decimals < 0) throw new RangeError(`bad decimals: ${decimals}`);
  if (!Number.isInteger(displayDecimals) || displayDecimals < 0 || displayDecimals > decimals) {
    throw new RangeError(`bad displayDecimals: ${displayDecimals}`);
  }
  const padded = baseUnits.padStart(decimals + 1, "0");
  const whole = padded.slice(0, padded.length - decimals);
  const fraction = padded.slice(padded.length - decimals);
  return displayDecimals === 0 ? whole : `${whole}.${fraction.slice(0, displayDecimals)}`;
}

/** USDC base units (6 decimals) rendered with 2 visible decimals by default. */
export function formatUsdBaseUnits(baseUnits: string, displayDecimals = 2): string {
  return formatUnits(baseUnits, 6, displayDecimals);
}

/** Bs minor units (2 decimals) rendered for an indicative quote. */
export function formatBsMinorUnits(minorUnits: string, displayDecimals = 2): string {
  return formatUnits(minorUnits, 2, displayDecimals);
}

/** Exact integer addition. No float ever touches an amount. */
export function addBaseUnits(left: string, right: string): string {
  return (
    BigInt(assertBaseUnits(left, "amount")) + BigInt(assertBaseUnits(right, "amount"))
  ).toString();
}

// ---------------------------------------------------------------------------
// Idempotency
// ---------------------------------------------------------------------------

export type IdempotencyKeyInput = {
  kind: PaymentIntentKind;
  /** Opaque Solana reference, never a person or a document. */
  solanaEntityRef: string;
  /** Which payout leg of that entity this is: 0 for the first. */
  legIndex: number;
};

/** Deterministic: the same leg always produces the same 64-character hex key. */
export function buildIdempotencyKey(input: IdempotencyKeyInput): string {
  const legIndex = input.legIndex;
  if (!Number.isInteger(legIndex) || legIndex < 0) {
    throw new RangeError(`legIndex must be a non-negative integer: ${legIndex}`);
  }
  const reference = input.solanaEntityRef.trim();
  if (reference.length === 0) throw new RangeError("solanaEntityRef is required");
  return sha256Hex(`coco:${input.kind}:${reference}:${legIndex}`);
}

export function intentIdForKey(idempotencyKey: string): string {
  return `intent_${idempotencyKey.slice(0, 16)}`;
}

const OPAQUE_REFERENCE_PATTERN = /^FP-[A-Z0-9-]{4,24}$/;

/**
 * The only reference the rail ever receives. Derived from an order code, so it
 * can never carry a phone number, a document or free text (spec 008 §9).
 */
export function makeOpaqueReference(orderRef: string): string {
  const normalized = orderRef
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const candidate = normalized.startsWith("FP-") ? normalized : `FP-${normalized}`;
  if (!OPAQUE_REFERENCE_PATTERN.test(candidate)) {
    throw new RangeError(`order reference cannot form an opaque rail reference: ${JSON.stringify(orderRef)}`);
  }
  return candidate;
}

export function assertOpaqueReference(reference: string): string {
  if (!OPAQUE_REFERENCE_PATTERN.test(reference)) {
    throw new RangeError(`opaque reference must match ${OPAQUE_REFERENCE_PATTERN}: ${JSON.stringify(reference)}`);
  }
  return reference;
}

// ---------------------------------------------------------------------------
// State machine
// ---------------------------------------------------------------------------

export function canTransition(from: PaymentIntentState, to: PaymentIntentState): boolean {
  return INTENT_TRANSITIONS[from].includes(to);
}

export function assertTransition(from: PaymentIntentState, to: PaymentIntentState): void {
  if (!canTransition(from, to)) throw new IllegalIntentTransitionError(from, to);
}

/**
 * Applies one legal edge and stamps it. An illegal edge throws instead of
 * silently no-oping: the caller has a bug, and a silent no-op hides it.
 */
export function applyTransition(
  intent: PaymentIntent,
  to: PaymentIntentState,
  nowUnix: number,
  errorCode: PaymentIntent["errorCode"] = null,
): PaymentIntent {
  assertTransition(intent.state, to);
  return { ...intent, state: to, updatedAtUnix: nowUnix, errorCode };
}

/** Legal only from `quote_expired`, and it keeps the same idempotency key. */
export function refreshQuote(
  intent: PaymentIntent,
  quote: { indicativeBsMinorUnits: string; quoteExpiresAtUnix: number },
  nowUnix: number,
): PaymentIntent {
  assertBaseUnits(quote.indicativeBsMinorUnits, "indicativeBsMinorUnits");
  return {
    ...applyTransition(intent, "quoted", nowUnix),
    indicativeBsMinorUnits: quote.indicativeBsMinorUnits,
    fxQuoteSource: "fixture_indicative",
    quoteExpiresAtUnix: quote.quoteExpiresAtUnix,
  };
}

// ---------------------------------------------------------------------------
// Guards
// ---------------------------------------------------------------------------

/** The Solana gate for a supplier payout: `Released` or nothing moves. */
export function guardSupplierPayoutReleased(orderState: OrderState): void {
  if (orderState !== "Released") {
    throw new CocoRailError(
      "SOLANA_NOT_RELEASED",
      `order state is ${orderState}; the payout leg needs Released`,
    );
  }
}

export type CreateIntentInput = {
  kind: PaymentIntentKind;
  mode: CocoRailMode;
  amountUsdBaseUnits: string;
  /** Order/pact code the opaque reference is derived from. */
  orderRef: string;
  solanaEntityRef: string;
  beneficiary: MaskedBeneficiary | null;
  caracasDate: string;
  legIndex?: number;
  nowUnix: number;
  simulated: boolean;
};

/** A new intent always starts in `draft`, with a deterministic identity. */
export function createPaymentIntent(input: CreateIntentInput): PaymentIntent {
  const amountUsdBaseUnits = assertBaseUnits(input.amountUsdBaseUnits, "amountUsdBaseUnits");
  if (!/^\d{8}$/.test(input.caracasDate)) {
    throw new RangeError(`caracasDate must be yyyymmdd: ${JSON.stringify(input.caracasDate)}`);
  }
  if (!Number.isFinite(input.nowUnix) || input.nowUnix < 0) {
    throw new RangeError(`nowUnix must be a non-negative unix second: ${input.nowUnix}`);
  }
  const legIndex = input.legIndex ?? 0;
  const idempotencyKey = buildIdempotencyKey({
    kind: input.kind,
    solanaEntityRef: input.solanaEntityRef,
    legIndex,
  });

  return {
    intentId: intentIdForKey(idempotencyKey),
    idempotencyKey,
    kind: input.kind,
    mode: input.mode,
    simulated: input.simulated,
    state: "draft",
    amountUsdBaseUnits,
    indicativeBsMinorUnits: null,
    fxQuoteSource: "unavailable",
    quoteExpiresAtUnix: null,
    opaqueReference: makeOpaqueReference(input.orderRef),
    solanaEntityRef: input.solanaEntityRef,
    solanaTxSig: null,
    cocoPayoutRef: null,
    cocoAnnotationRef: null,
    beneficiary: input.beneficiary,
    caracasDate: input.caracasDate,
    createdAtUnix: input.nowUnix,
    updatedAtUnix: input.nowUnix,
    errorCode: null,
  };
}

/** The first already-committed intent for the same leg, or null. */
export function findDuplicateIntent(
  intents: readonly PaymentIntent[],
  candidate: Pick<PaymentIntent, "idempotencyKey">,
): PaymentIntent | null {
  return (
    intents.find(
      (intent) =>
        intent.idempotencyKey === candidate.idempotencyKey &&
        DUPLICATE_BLOCKING_STATES.includes(intent.state),
    ) ?? null
  );
}

/** Throws `DUPLICATE_INTENT` so a caller cannot ignore the answer by accident. */
export function assertNoDuplicateIntent(
  intents: readonly PaymentIntent[],
  candidate: Pick<PaymentIntent, "idempotencyKey">,
): void {
  if (findDuplicateIntent(intents, candidate)) {
    throw new CocoRailError("DUPLICATE_INTENT", "this leg already has a committed intent");
  }
}

/**
 * The uncertain-network rule. A dropped connection after submission is not
 * evidence that nothing happened, so the intent parks in
 * `reconciliation_mismatch` and a blind retry becomes illegal.
 */
export function applyNetworkUncertain(intent: PaymentIntent, nowUnix: number): PaymentIntent {
  return applyTransition(intent, "reconciliation_mismatch", nowUnix, "NETWORK_UNCERTAIN");
}

export function isBlindRetryForbidden(intent: Pick<PaymentIntent, "state">): boolean {
  return BLIND_RETRY_FORBIDDEN_STATES.includes(intent.state);
}

/** Terminal states where no further rail action is legal. */
export function isTerminalState(state: PaymentIntentState): boolean {
  return INTENT_TRANSITIONS[state].length === 0;
}
