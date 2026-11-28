/**
 * Domain types for the Coco edge payment rail (spec 008 §7.2).
 *
 * Two spines, one truth: Solana owns custody, credit and audit; Coco is only the
 * edge Venezuelan payment surface, and in the pilot it is fully simulated.
 *
 * Product constraint (Rafael, 2026-11-28): the MVP runs **entirely inside
 * Fiapact's own web app**. No redirect to another app, no app-store product, no
 * separate surface. The primary intent is therefore `customer_checkout` — a
 * customer paying a merchant inside Fiapact — and a momentary confirmation
 * dialog is the most a future live integration may add. `/coco/*` is an
 * internal test/demo harness, not the product entry point.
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
   * PRIMARY rail. A customer pays a merchant for a sale inside Fiapact's own
   * web app; nothing redirects to another product surface and the customer
   * never leaves the app. This intent carries no beneficiary and no personal
   * data at all: the payer is whoever is holding the phone.
   */
  "customer_checkout",
  /**
   * Merchant-side record of a counter/QR sale. The money movement for that sale
   * is `customer_checkout`; this leg only annotates the merchant's own store.
   */
  "borrower_qr_sale",
  /**
   * BLOCKED in the pilot. Public documentation proves a customer-to-merchant
   * Pago Movil charge; it proves nothing about a platform paying a business.
   * Kept in the union so the refusal is typed, not silent (see
   * `RAIL_CAPABILITY_UNVERIFIED`).
   */
  "supplier_payout_bs",
  /** Rail B: Caracas daily close settlement. */
  "borrower_daily_close",
  /** Optional named-Pact funding entry. */
  "funder_funding_ramp",
] as const;

export type PaymentIntentKind = (typeof PAYMENT_INTENT_KINDS)[number];

export const PAYMENT_INTENT_STATES = [
  "draft",
  "quoted",
  "awaiting_bridge_approval",
  "submitted_to_coco",
  "coco_escrowed",
  "settled",
  "simulated_settled",
  "no_bridge_blocked",
  "rejected_by_user",
  "quote_expired",
  "coco_escrow_refunded",
  "failed_retryable",
  "failed_terminal",
  "reconciliation_mismatch",
] as const;

export type PaymentIntentState = (typeof PAYMENT_INTENT_STATES)[number];

/**
 * Every deterministic failure the rail can answer with (spec 008 §10).
 *
 * `RAIL_CAPABILITY_UNVERIFIED` is the pilot's honest answer for anything the
 * public documentation does not prove — today that is the business-settlement
 * leg. Refusing with a named code beats refusing with a shrug.
 */
export const COCO_ERROR_CODES = [
  "NO_BRIDGE",
  "MAINNET_BLOCKED_IN_PILOT",
  "RAIL_CAPABILITY_UNVERIFIED",
  "SOLANA_NOT_RELEASED",
  "INVALID_BENEFICIARY",
  "QUOTE_EXPIRED",
  "USER_REJECTED",
  "INSUFFICIENT_FUNDS_OR_SWAP_FAILED",
  "PAYMASTER_UNAVAILABLE",
  "COCO_ESCROW_REFUNDED",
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
