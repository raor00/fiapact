/**
 * Domain types for the Coco edge payment rail (spec 008 §5.1).
 *
 * Two spines, one truth: Solana owns custody, credit and audit; Coco is only the
 * edge Venezuelan payment surface, and in the pilot it is fully simulated.
 *
 * Product constraint (Rafael, 2026-11-28): the MVP runs **entirely inside
 * Fiapact's own web app**. No redirect to another app, no app-store product, no
 * separate surface. The primary intent is therefore `customer_checkout_pm` — a
 * customer paying a merchant by Pago Movil inside Fiapact — and a momentary
 * confirmation dialog is the most a future live integration may add. `/coco/*`
 * is an internal test/demo harness, not the product entry point.
 *
 * No fake finality (spec 008 §5.2): the documented payout call resolves only
 * `status: "processing"`, so live money may reach `processing` and then
 * `reconciliation_required`, never `settled` on its own. The pilot mirrors that
 * honesty as `simulated_processing` plus an explicit `simulated_reconciled`.
 *
 * Nothing in this module can represent a live Polygon path — that is the point,
 * not an omission (spec 008 §3.1 #3).
 *
 * Money is always an integer amount of USDC base units (6 decimals) carried as a
 * decimal string so a u64 survives JSON, React props and snapshots without
 * floating point. Indicative Bs amounts are integer minor units (2 decimals) for
 * the same reason.
 */

/** Modes this pilot build can represent. A live path is not a member of this union. */
export const COCO_RAIL_MODES = ["off", "simulated", "bridge-readonly"] as const;

export type CocoRailMode = (typeof COCO_RAIL_MODES)[number];

/** What the edge-transport probe found. `no_bridge` is the normal desk answer. */
export const COCO_BRIDGE_STATUSES = ["available", "no_bridge", "disabled"] as const;

export type CocoBridgeStatus = (typeof COCO_BRIDGE_STATUSES)[number];

/**
 * How a real integration could reach the edge rail. The pilot assumes none of
 * them: the domain contract is transport-agnostic on purpose, so a browser SDK,
 * a momentary confirmation dialog inside Fiapact, or a backend API can all be
 * wired later without rewriting the adapter.
 */
export const COCO_RAIL_TRANSPORTS = [
  /** Client object injected into the page by the mobile container. */
  "webview-bridge",
  /** Client object a web page loads itself. */
  "web-sdk",
  /** A momentary confirmation dialog inside Fiapact. Declared, never opened here. */
  "popup",
  /** A server-to-server call from Fiapact's backend. Declared, never called here. */
  "backend-api",
  "none",
] as const;

export type CocoRailTransport = (typeof COCO_RAIL_TRANSPORTS)[number];

/** Transports the pilot can actually detect. Nothing else is ever "available". */
export const PILOT_IMPLEMENTED_TRANSPORTS = ["webview-bridge", "web-sdk"] as const;

export const PAYMENT_INTENT_KINDS = [
  /**
   * PRIMARY rail (spec 008 §4.1, §5.1). A customer pays a merchant for a sale
   * inside Fiapact's own web app through a Pago Movil charge; nothing redirects
   * to another product surface and the customer never leaves the app. This
   * intent carries no beneficiary and no personal data at all: the payer is
   * whoever is holding the phone.
   */
  "customer_checkout_pm",
  /** Rail B: Caracas daily close settlement. Secondary, simulated in the pilot. */
  "borrower_daily_close",
  /** Optional named-Pact funding entry. Secondary, simulated in the pilot. */
  "funder_funding_ramp",
  /**
   * DEMOTED to BLOCKED / UNVERIFIED (spec 008 §4.3). Public documentation proves
   * a customer-to-merchant Pago Movil charge; it proves nothing about a platform
   * paying a business. Kept in the union so the refusal is typed, not silent
   * (`BLOCKED_UNVERIFIED_FLOW`).
   */
  "supplier_payout_bs",
] as const;

export type PaymentIntentKind = (typeof PAYMENT_INTENT_KINDS)[number];

export const PAYMENT_INTENT_STATES = [
  "draft",
  "quoted",
  "awaiting_coco_approval",
  "submitted_to_coco",
  /** Honest SDK resolution: `requestPagoMovilPayout` answers `processing` only. */
  "processing",
  /** Mandatory parking state until external proof of the Bs credit exists. */
  "reconciliation_required",
  /** Only after verified external reconciliation, never from an SDK answer. */
  "settled",
  /** Pilot mirror of the SDK's `processing`: nothing has been credited yet. */
  "simulated_processing",
  /** Pilot demo completion after the explicit operator/user reconciliation step. */
  "simulated_reconciled",
  "no_bridge_blocked",
  "rejected_by_user",
  "quote_expired",
  "refunded_verified",
  "failed_retryable",
  "failed_terminal",
  /** Enforced for the demoted flows: live supplier payout stays refused here. */
  "blocked_unverified",
] as const;

export type PaymentIntentState = (typeof PAYMENT_INTENT_STATES)[number];

/**
 * Every deterministic failure the rail can answer with (spec 008 §9).
 *
 * `BLOCKED_UNVERIFIED_FLOW` is the pilot's honest answer for anything the public
 * documentation does not prove — today that is the business-settlement leg — and
 * `FINALITY_UNAVAILABLE` is the answer when the rail said `processing` and has
 * no documented channel to prove the final credit. Refusing with a named code
 * beats refusing with a shrug.
 */
export const COCO_ERROR_CODES = [
  "NO_BRIDGE",
  "BLOCKED_UNVERIFIED_FLOW",
  "MAINNET_BLOCKED_IN_PILOT",
  "FINALITY_UNAVAILABLE",
  "SOLANA_NOT_RELEASED",
  "INVALID_BENEFICIARY",
  "QUOTE_EXPIRED",
  "USER_REJECTED",
  "INSUFFICIENT_FUNDS_OR_SWAP_FAILED",
  "DUPLICATE_INTENT",
  "NETWORK_UNCERTAIN",
  /** Pilot addition: the operator switched the rail off; nothing moves. */
  "RAIL_OFF",
] as const;

export type CocoErrorCode = (typeof COCO_ERROR_CODES)[number];

/**
 * The only persisted view of a Pago Movil destination: masked, plus a salted
 * hash for off-chain de-duplication. A raw number has no representation here,
 * so an accidental `JSON.stringify` of a persisted intent can never leak one
 * (spec 008 §9, docs/data-model.md §1).
 */
export type MaskedBeneficiary = {
  /** Masked phone, e.g. "0412-***-0000". Never the raw phone. */
  phoneMasked: string;
  /** Masked identity document, e.g. "J-0000****-0". Never the raw cedula/RIF. */
  documentMasked: string;
  /** Four-digit receiving-entity routing code, e.g. "0102". Off-chain only. */
  institutionCode: string;
  /** Salted SHA-256 of the canonical destination tuple, for off-chain dedup only. */
  beneficiaryHashHex: string;
};

/**
 * Exact fields a live `requestPagoMovilPayout` resolves with (spec 008 §5.1).
 *
 * `status` is the only value the documented call can answer, and
 * `finalityVerified` is the typing of that limit: nothing in this build may set
 * it to true, because no documented status query or webhook proves the final Bs
 * credit. `txHash` / `transactionId` live here and never reach a
 * borrower-facing view.
 */
export type CocoProcessingReceipt = {
  status: "processing";
  transactionId: string;
  txHash: string;
  escrowOrderId: string;
  amountUsdBaseUnits: string;
  amountBsMinorUnits: string;
  rate: string;
  reference: string;
  /** Always false until external status, webhook or human reconciliation confirms. */
  finalityVerified: false;
};

export type PaymentIntent = {
  intentId: string;
  /** sha256("coco:" + kind + ":" + solanaEntityRef + ":" + legIndex). */
  idempotencyKey: string;
  kind: PaymentIntentKind;
  mode: CocoRailMode;
  /** Always true in pilot builds; the UI must render the simulation badge when true. */
  simulated: boolean;
  state: PaymentIntentState;
  /** Integer USDC base units (6 decimals) as a decimal string. Never float math. */
  amountUsdBaseUnits: string;
  /** Indicative Bs minor units (2 decimals), or null when no quote is active. */
  indicativeBsMinorUnits: string | null;
  /** Explicit provenance of the Bs figure. */
  fxQuoteSource: "fixture_indicative" | "coco_quote" | "unavailable";
  /** Null when no quote is active. */
  quoteExpiresAtUnix: number | null;
  /** Non-PII opaque reference handed to the rail, e.g. "FP-PO1042-1". */
  opaqueReference: string;
  /** Authoritative Solana correlation: order/pact account reference. */
  solanaEntityRef: string;
  /** Solana transaction signature once the Solana leg is confirmed. */
  solanaTxSig: string | null;
  /** Edge-rail receipt id; "sim-coco-..." while simulated. */
  cocoPayoutRef: string | null;
  /**
   * The hard cap on how far the edge rail itself may take a leg. `processing` is
   * a live answer that still needs reconciliation; the pilot mirror is
   * `simulated_processing`. `simulated_reconciled` is a demo completion, not a
   * settlement.
   */
  lastRailReceipt: CocoProcessingReceipt | null;
  /** Annotation reference for the edge activity feed; non-PII. */
  cocoAnnotationRef: string | null;
  beneficiary: MaskedBeneficiary | null;
  /** America/Caracas business date as yyyymmdd (UTC-4, no DST). */
  caracasDate: string;
  createdAtUnix: number;
  updatedAtUnix: number;
  errorCode: CocoErrorCode | null;
};

/** Typed, branch-free error carrying one deterministic code from §10. */
export class CocoRailError extends Error {
  readonly code: CocoErrorCode;

  constructor(code: CocoErrorCode, message?: string) {
    super(message ?? code);
    this.name = "CocoRailError";
    this.code = code;
  }
}

export function isCocoRailMode(value: unknown): value is CocoRailMode {
  return typeof value === "string" && (COCO_RAIL_MODES as readonly string[]).includes(value);
}
