/**
 * The payout intent and its state machine (spec 014 §3).
 *
 * The states are `draft | quoted | submitted | settled | failed | piloto`, and the
 * transitions are the whole honesty of this lane:
 *
 *   draft     → quoted      a quote was taken (free, single-use, ~60 s)
 *   quoted    → submitted   the provider accepted the payout: `submitted` is the
 *                           documented usual outcome, not `settled`
 *   quoted    → failed      the provider refused it (`status: failed` + `reason`)
 *   submitted → settled     ONLY from a verified webhook or the documented sandbox
 *                           resolve helper (`settlementSource` says which)
 *   submitted → failed      a verified failure/reversal event
 *   piloto    → piloto      no key: terminal by design, no network call ever
 *
 * Two things this module refuses on purpose:
 *
 *  - a `POST /payouts` response can never settle an intent. The provider's own
 *    contract says `submitted` is what you normally get and the bolívar network is
 *    asynchronous, so `applyPayoutResult` records the provider status verbatim and
 *    leaves the intent `submitted`, even when the sandbox answered `settled`;
 *  - a failed payout never silently becomes a success. `reason` is the provider's
 *    stable taxonomy and it is carried as-is, because a screen has to print it.
 *
 * Nothing here reads a clock or the environment: the caller passes `nowUnix`, so
 * the transitions are pure and the tests are not time-dependent.
 */

import { requireMinorUnits } from "./amounts";
import { readProviderStatus } from "./client";
import {
  BolivarRailError,
  type BolivarErrorCode,
  type BolivarIntentState,
  type BolivarPayoutIntent,
  type BolivarPayoutResult,
  type BolivarQuote,
  type BolivarRailMode,
  type BolivarSettlementSource,
  type MaskedPayoutBeneficiary,
} from "./types";
import type { BolivarPayoutEvent } from "./webhook";

export type CreateIntentInput = {
  orderRef: string;
  /** Integer USDC base units released by the Solana order. */
  usdBaseUnits: string;
  mode: BolivarRailMode;
  beneficiary: MaskedPayoutBeneficiary;
  nowUnix: number;
};

/** Defensive copy: callers never mutate a stored intent in place. */
export function cloneIntent(intent: BolivarPayoutIntent): BolivarPayoutIntent {
  return { ...intent, appliedEventIds: [...intent.appliedEventIds] };
}

/** A fresh intent. In pilot mode it is born terminal: nothing will ever move. */
export function createIntent(input: CreateIntentInput): BolivarPayoutIntent {
  return {
    orderRef: input.orderRef,
    idempotencyKey: null,
    mode: input.mode,
    state: input.mode === "piloto" ? "piloto" : "draft",
    usdBaseUnits: input.usdBaseUnits,
    quoteId: null,
    deliverBsMinor: null,
    spendBsMinor: null,
    feeBsMinor: null,
    rateValue: null,
    quoteExpiresAt: null,
    paymentId: null,
    providerStatus: null,
    providerReason: null,
    institutionReference: null,
    providerReference: null,
    beneficiary: input.beneficiary,
    settlementSource: null,
    appliedEventIds: [],
    errorCode: null,
    createdAtUnix: input.nowUnix,
    updatedAtUnix: input.nowUnix,
    settledAtUnix: null,
  };
}

/** `draft` (or a re-quote) → `quoted`. Quoting is free, so re-quoting is normal. */
export function applyQuote(
  intent: BolivarPayoutIntent,
  quote: BolivarQuote,
  nowUnix: number,
): BolivarPayoutIntent {
  if (intent.state === "settled" || intent.state === "piloto") return cloneIntent(intent);
  const next = cloneIntent(intent);
  next.state = "quoted";
  next.quoteId = quote.id;
  next.deliverBsMinor = requireMinorUnits(quote.deliver.amount, "quote deliver.amount");
  next.spendBsMinor = requireMinorUnits(quote.spend.amount, "quote spend.amount");
  next.feeBsMinor = requireMinorUnits(quote.fee.amount, "quote fee.amount");
  next.rateValue = quote.rate?.value ?? null;
  next.quoteExpiresAt = quote.expires_at ?? null;
  next.errorCode = null;
  next.updatedAtUnix = nowUnix;
  return next;
}

/**
 * Record the answer of `POST /payouts`. It never settles: the provider's status is
 * stored verbatim in `providerStatus`, and only `failed`/`returned`/`reversed`
 * change the state, because those are the outcomes that moved nothing.
 */
export function applyPayoutResult(
  intent: BolivarPayoutIntent,
  result: BolivarPayoutResult,
  nowUnix: number,
  idempotencyKey?: string,
): BolivarPayoutIntent {
  if (intent.state === "settled" || intent.state === "piloto") return cloneIntent(intent);

  const status = readProviderStatus(result.status);
  if (status === null) {
    throw new BolivarRailError("PROVIDER_ERROR", "unknown provider status in the payout response");
  }
  if (typeof result.id !== "string" || result.id.trim() === "") {
    throw new BolivarRailError("PROVIDER_ERROR", "the payout response has no payment id");
  }

  const next = cloneIntent(intent);
  next.paymentId = result.id;
  next.providerStatus = status;
  next.providerReference = typeof result.reference === "string" ? result.reference : null;
  next.institutionReference =
    typeof result.institutionReference === "string" ? result.institutionReference : null;
  if (idempotencyKey !== undefined) next.idempotencyKey = idempotencyKey;
  next.updatedAtUnix = nowUnix;

  const delivered = Number.parseInt(String(result.amount ?? ""), 10);
  if (Number.isSafeInteger(delivered) && delivered > 0) next.deliverBsMinor = delivered;
  const fee = Number.parseInt(String(result.feeAmount ?? ""), 10);
  if (Number.isSafeInteger(fee) && fee >= 0) next.feeBsMinor = fee;

  if (status === "failed" || status === "returned") {
    next.state = "failed";
    next.providerReason = typeof result.reason === "string" && result.reason !== "" ? result.reason : status;
    next.errorCode = "PROVIDER_REJECTED";
    return next;
  }

  if (status === "reversed") {
    // The institution returned an already-settled payout: the funds go back.
    next.state = "reversed";
    next.providerReason = typeof result.reason === "string" && result.reason !== "" ? result.reason : status;
    next.errorCode = "PROVIDER_REJECTED";
    return next;
  }

  if (status === "unknown") {
    // The network did not confirm. NEVER retried here: it resolves through the
    // webhook or the provider's own re-query.
    next.state = "unknown";
    next.providerReason = null;
    next.errorCode = "NETWORK_UNCERTAIN";
    return next;
  }

  // submitted / pending / created / settled-as-answered: accepted work, not a
  // settlement. `settlementSource` stays null and the webhook (or the documented
  // sandbox resolve helper) is what closes it.
  next.state = "submitted";
  next.providerReason = null;
  next.errorCode = null;
  return next;
}

export type ApplyEventOutcome = { intent: BolivarPayoutIntent; applied: boolean };

/**
 * Apply one verified webhook event. At-least-once delivery means the same event can
 * arrive twice, so the event id is remembered and a replay is a no-op. An event
 * for another payment, or for an intent that is not `submitted`, changes nothing.
 */
export function applyPayoutEvent(
  intent: BolivarPayoutIntent,
  event: BolivarPayoutEvent,
  nowUnix: number,
): ApplyEventOutcome {
  if (intent.appliedEventIds.includes(event.id)) return { intent: cloneIntent(intent), applied: false };
  if (intent.paymentId !== null && intent.paymentId !== event.paymentId) {
    return { intent: cloneIntent(intent), applied: false };
  }
  if (intent.state !== "submitted" && intent.state !== "unknown" && intent.state !== "quoted") {
    return { intent: cloneIntent(intent), applied: false };
  }

  const next = cloneIntent(intent);
  next.paymentId = event.paymentId;
  next.appliedEventIds.push(event.id);
  next.updatedAtUnix = nowUnix;
  if (event.institutionReference !== null) next.institutionReference = event.institutionReference;

  if (event.eventType === "payment.settled") {
    next.state = "settled";
    next.settlementSource = "webhook";
    next.settledAtUnix = nowUnix;
    next.providerReason = null;
    next.errorCode = null;
  } else if (event.eventType === "payment.reversed") {
    // A return from the receiving institution, after the money had settled: the
    // bolívares come back, so this is not a success and not a plain rejection.
    next.state = "reversed";
    next.providerReason = event.reason ?? "payment_reversed";
    next.errorCode = "PROVIDER_REJECTED";
  } else {
    // payment.failed: nothing was credited to the supplier. The provider's reason
    // is kept verbatim.
    next.state = "failed";
    next.providerReason = event.reason ?? "payment_failed";
    next.errorCode = "PROVIDER_REJECTED";
  }
  return { intent: next, applied: true };
}

/**
 * Apply the documented sandbox settle helper (`POST /test-helpers/payments/{id}/
 * resolve`). It is the second legitimate settlement source of the pilot, and it
 * only settles when the provider itself answers `settled`: the helper is a
 * request, the payment status is the fact.
 */
export function applySandboxResolution(
  intent: BolivarPayoutIntent,
  result: BolivarPayoutResult,
  nowUnix: number,
): BolivarPayoutIntent {
  const recorded = applyPayoutResult(intent, result, nowUnix);
  if (recorded.state !== "submitted") return recorded;
  if (readProviderStatus(result.status) !== "settled") return recorded;

  const next = cloneIntent(recorded);
  next.state = "settled";
  next.settlementSource = "sandbox_resolve" satisfies BolivarSettlementSource;
  next.settledAtUnix = nowUnix;
  next.updatedAtUnix = nowUnix;
  return next;
}

/** Park an intent with a typed refusal (`PILOT_NO_KEY`, `AMOUNT_ABOVE_LIMIT`, …). */
export function failIntent(
  intent: BolivarPayoutIntent,
  errorCode: BolivarErrorCode,
  nowUnix: number,
): BolivarPayoutIntent {
  const next = cloneIntent(intent);
  next.errorCode = errorCode;
  if (intent.state !== "settled") next.state = "failed";
  next.updatedAtUnix = nowUnix;
  return next;
}

/** Smallest store a route needs. Implementations: memory (tests) and file (route). */
export interface BolivarIntentStore {
  get(orderRef: string): BolivarPayoutIntent | null;
  /** Lookup by provider payment id, for a webhook that only carries that. */
  findByPaymentId(paymentId: string): BolivarPayoutIntent | null;
  put(intent: BolivarPayoutIntent): void;
  list(): BolivarPayoutIntent[];
}

export function createMemoryIntentStore(seed: readonly BolivarPayoutIntent[] = []): BolivarIntentStore {
  const byOrder = new Map<string, BolivarPayoutIntent>();
  for (const intent of seed) byOrder.set(intent.orderRef, cloneIntent(intent));
  return {
    get(orderRef) {
      const found = byOrder.get(orderRef);
      return found ? cloneIntent(found) : null;
    },
    findByPaymentId(paymentId) {
      for (const intent of byOrder.values()) {
        if (intent.paymentId === paymentId) return cloneIntent(intent);
      }
      return null;
    },
    put(intent) {
      byOrder.set(intent.orderRef, cloneIntent(intent));
    },
    list() {
      return [...byOrder.values()].map(cloneIntent);
    },
  };
}

/**
 * `unknown` is deliberately NOT terminal: it resolves on its own through the
 * webhook, so it is parked rather than closed, and never retried.
 */
export function isTerminalState(state: BolivarIntentState): boolean {
  return state === "settled" || state === "failed" || state === "reversed" || state === "piloto";
}
