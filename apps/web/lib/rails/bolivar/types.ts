/**
 * Domain types for the supplier bolívar payout lane (spec 014 §3).
 *
 * One spine, one truth: Solana owns custody, credit and audit; Bolívar Connect is
 * only the edge that turns released digital test dollars into bolívares. The
 * pilot never moves real money: the payout is funded by the provider's sandbox
 * prefunded test balance, and the honest bridge from the Solana custody to that
 * balance does not exist yet.
 *
 * Money discipline (docs: POST /v1/quotes, POST /v1/payouts):
 *  - Bs is 2 decimals, so every bolívar amount is an integer of minor units
 *    (céntimos): `5000000` is `50.000,00 Bs`.
 *  - The provider takes an integer in the request and answers a string in the
 *    response; both sides are validated as integers and held as `number` here,
 *    which is exact for every amount this rail can legally move (the pago móvil
 *    cap is 10.000.000 minor units).
 *  - USDC keeps its 6-decimal base units as a decimal string, exactly like the
 *    rest of this app, so a u64 survives JSON without floating point.
 *
 * Finality discipline (docs: POST /v1/payouts, /docs/referencia/webhooks/):
 * `submitted` is the usual outcome and the payment network is asynchronous, so a
 * payout response NEVER settles an intent. Only a signed webhook, or the
 * documented sandbox resolve helper, can move it to `settled`.
 */

/** Modes this lane can represent. `piloto` means "no network call at all". */
export const BOLIVAR_RAIL_MODES = ["piloto", "sandbox"] as const;

export type BolivarRailMode = (typeof BOLIVAR_RAIL_MODES)[number];

/** The intent state machine of spec 014 §3. `piloto` is terminal-by-design. */
export const BOLIVAR_INTENT_STATES = [
  "draft",
  "quoted",
  "submitted",
  /** The network did not confirm. NEVER retried: it resolves by webhook/reaper. */
  "unknown",
  "settled",
  /** The receiving institution returned an already-settled payout. */
  "reversed",
  "failed",
  "piloto",
] as const;

export type BolivarIntentState = (typeof BOLIVAR_INTENT_STATES)[number];

/**
 * What actually closed an intent. `null` until something did; a payout response
 * can never set it.
 */
export const BOLIVAR_SETTLEMENT_SOURCES = ["webhook", "sandbox_resolve"] as const;

export type BolivarSettlementSource = (typeof BOLIVAR_SETTLEMENT_SOURCES)[number];

/**
 * Every deterministic failure this lane answers with. A screen branches on the
 * code, never on a message: refusals are values, not exceptions.
 */
export const BOLIVAR_ERROR_CODES = [
  /** No key configured: the card renders in pilot mode and calls nothing. */
  "PILOT_NO_KEY",
  /** A base URL that is not the documented sandbox host was refused. */
  "HOST_NOT_SANDBOX",
  /** A `sk_live_` key (or anything that is not a sandbox key) was refused. */
  "LIVE_KEY_REFUSED",
  /** The Solana order is not `Released`; nothing may be paid out yet. */
  "ORDER_NOT_RELEASED",
  /** A payout action arrived without an order reference. */
  "ORDER_REF_REQUIRED",
  /** The order could not be verified on the server, so nothing may be quoted. */
  "ORDER_VERIFICATION_UNAVAILABLE",
  /** The released amount the caller sent does not match the verified amount. */
  "AMOUNT_MISMATCH",
  /** The supplier is not KYB-verified, active and unexpired: no payout may leave. */
  "SUPPLIER_NOT_VERIFIED",
  /** The released amount is not a positive integer of USDC base units. */
  "AMOUNT_INVALID",
  /** Below the documented floor (1 token at the current rate). */
  "AMOUNT_BELOW_MINIMUM",
  /** Above the documented per-operation cap of the instrument. */
  "AMOUNT_ABOVE_LIMIT",
  /** A payout was requested for an intent with no open quote. */
  "QUOTE_REQUIRED",
  /** The provider answered 409 `quote_expired` / `quote_already_consumed`. */
  "QUOTE_EXPIRED",
  /** The same order already has a payout in flight or settled. */
  "DUPLICATE_INTENT",
  /** The provider refused the payout (`status: failed` + `reason`). */
  "PROVIDER_REJECTED",
  /** Network failure or `unknown`: never retry, reconcile first. */
  "NETWORK_UNCERTAIN",
  /** The provider answered an error envelope (`error.code`). */
  "PROVIDER_ERROR",
  /** A status/resolve action arrived without a payment id. */
  "NO_PAYMENT_ID",
  /** Webhook without a signature, with a bad one, or without a configured secret. */
  "WEBHOOK_INVALID_SIGNATURE",
  /** Webhook timestamp outside the documented ±5 min replay window. */
  "WEBHOOK_STALE_TIMESTAMP",
  /** Webhook for a payment this pilot never issued. */
  "WEBHOOK_UNKNOWN_PAYMENT",
  /** The sandbox helper was called outside sandbox mode. */
  "SANDBOX_ONLY",
] as const;

export type BolivarErrorCode = (typeof BOLIVAR_ERROR_CODES)[number];

/** Named failure carrying one deterministic code. Never carries a raw destination. */
export class BolivarRailError extends Error {
  readonly code: BolivarErrorCode;

  constructor(code: BolivarErrorCode, message?: string) {
    super(message ?? code);
    this.name = "BolivarRailError";
    this.code = code;
  }
}

/** Provider payment statuses, verbatim from the `POST /v1/payouts` schema. */
export const BOLIVAR_PROVIDER_STATUSES = [
  "created",
  "pending",
  "submitted",
  "unknown",
  "settled",
  "failed",
  "returned",
  "reversed",
] as const;

export type BolivarProviderStatus = (typeof BOLIVAR_PROVIDER_STATUSES)[number];

/** `POST /v1/quotes` → 201, one shape whichever side you fixed. */
export type BolivarQuote = {
  id: string;
  fixed: "deliver" | "spend";
  spend: { asset: string; amount: string };
  deliver: { asset: string; amount: string };
  fee: { asset: string; amount: string };
  /** `null` when no conversion happened (same asset on both sides). */
  rate: { value: string; market: string; spread_bps: number } | null;
  status: "open" | "consumed" | "expired";
  expires_at: string;
  created_at: string;
};

/** `POST /v1/payouts` → 201. `reason` only appears on `status: failed`. */
export type BolivarPayoutResult = {
  id: string;
  status: BolivarProviderStatus;
  asset: string;
  amount: string;
  feeAmount: string;
  /** Absent on `unknown` (the provider does not know what it debited). */
  totalDebited?: string;
  method: "pago_movil" | "transferencia";
  methodRequested: "pago_movil" | "transferencia";
  methodChanged: boolean;
  message?: string | null;
  reason?: string | null;
  /** The receipt the recipient sees, once the network settles. `SIM-…` in sandbox. */
  institutionReference?: string | null;
  beneficiaryId?: string | null;
  reference?: string | null;
};

/** `GET /v1/payments/{id}`, reduced to the fields this lane reads. */
export type BolivarPaymentView = BolivarPayoutResult & {
  events?: Array<{ type?: string; actor?: string; at?: string }>;
};

/** `GET /v1/prefondeos/condiciones`, reduced to the fields this lane reads. */
export type BolivarPrefundingConditions = {
  /** `null` in a sandbox account: there is no wallet to fund. */
  red: string | null;
  direccion: string | null;
  /** `true` in a sandbox account. */
  simulado: boolean;
  cotizable: boolean;
  /** Sandbox only: the prefunded Bs test balance. */
  prefondeoPruebas: {
    id: string;
    saldoBs: string;
    bsCargado: string;
    /** Bs per 1 reference token, 8 decimals. */
    tasa: string;
    caducaEn: string;
  } | null;
  activo: string;
  /** Bs per 1 reference token, 8 decimals. */
  tasaIndicativa: string;
  venceEnMinutos: number;
  /** The live floor, in micro-token. */
  minimoUsdt: string;
  /** The per-ticket ceiling, in micro-token. */
  maximoUsdt: string;
  ticketsAbiertos: number;
  maxTicketsAbiertos: number;
};

/** `GET /v1/tenant/me` — the first call when integrating the key. */
export type BolivarKeyContext = {
  tenantId: string;
  name?: string;
  /** `test` for an `sk_test_` key, `live` for `sk_live_`. */
  mode: "test" | "live";
  environment?: "sandbox" | "production";
  scopes: string[];
  apiKeyId?: string;
  isPlatform?: boolean;
};

/**
 * The only view of the payout destination that ever leaves this module: masked,
 * plus the documented test beneficiary's non-real identifiers. A raw phone or a
 * raw cédula has no representation in a persisted intent, so an accidental
 * `JSON.stringify` cannot leak one.
 */
export type MaskedPayoutBeneficiary = {
  fullName: string;
  /** Masked identity document, e.g. "V-1000****-1". Never the raw value. */
  documentMasked: string;
  /** Masked phone, e.g. "0414-***-0001". Never the raw value. */
  phoneMasked: string;
  /** Four-digit receiving institution code, e.g. "0102". */
  institutionCode: string;
};

/** One supplier payout attempt, addressed by the Solana order it pays for. */
export type BolivarPayoutIntent = {
  /** Solana order code, e.g. "PO-1042". The identity of the payout. */
  orderRef: string;
  /**
   * sha256("fiapact:payout:" + orderRef + ":" + quoteId): stable for one quote, so a
   * retry of the same quote never pays twice and a retry after an expiry can use a
   * fresh quote instead of bricking the order (refutation B-02).
   */
  idempotencyKey: string | null;
  mode: BolivarRailMode;
  state: BolivarIntentState;
  /** Integer USDC base units (6 decimals) of the released escrow. */
  usdBaseUnits: string;
  quoteId: string | null;
  /** Integer Bs minor units the beneficiary receives, from `deliver.amount`. */
  deliverBsMinor: number | null;
  /** Integer Bs minor units debited, provider `spend.amount`. */
  spendBsMinor: number | null;
  /** Bs minor units of provider fee. */
  feeBsMinor: number | null;
  /** Rate as the provider printed it (`rate.value`), null without conversion. */
  rateValue: string | null;
  quoteExpiresAt: string | null;
  paymentId: string | null;
  /** Provider status verbatim, for the trail. Never used as our state. */
  providerStatus: BolivarProviderStatus | null;
  /** Provider rejection taxonomy from `reason` (not `error.code`). */
  providerReason: string | null;
  /** Reference the receiving institution prints, once the network settles. */
  institutionReference: string | null;
  /** The concept sent to the provider; in the sandbox it selects the scenario. */
  providerReference: string | null;
  beneficiary: MaskedPayoutBeneficiary;
  settlementSource: BolivarSettlementSource | null;
  /** Webhook event ids already applied to this intent (at-least-once delivery). */
  appliedEventIds: string[];
  errorCode: BolivarErrorCode | null;
  createdAtUnix: number;
  updatedAtUnix: number;
  settledAtUnix: number | null;
};

export function isBolivarProviderStatus(value: unknown): value is BolivarProviderStatus {
  return (
    typeof value === "string" && (BOLIVAR_PROVIDER_STATUSES as readonly string[]).includes(value)
  );
}

export function isBolivarIntentState(value: unknown): value is BolivarIntentState {
  return (
    typeof value === "string" && (BOLIVAR_INTENT_STATES as readonly string[]).includes(value)
  );
}
