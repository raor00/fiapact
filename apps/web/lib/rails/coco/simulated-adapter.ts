/**
 * The pilot rail: simulated by default, honest by construction (spec 008 §5).
 *
 * Priorities (product constraint, Rafael 2026-11-28):
 *
 *  - **Primary: `createCustomerCheckout`.** A customer pays a merchant for a sale
 *    inside Fiapact's own app. It validates and quotes that payment and settles it
 *    as `simulated_settled` whose receipt says `Simulado en piloto`. No redirect,
 *    no second product surface, and no beneficiary data on the path at all.
 *  - **Blocked: `createSupplierPayout`.** Public documentation proves a
 *    customer-to-merchant charge; it proves nothing about a platform paying a
 *    business. The leg therefore refuses with `SOLANA_NOT_RELEASED` while the
 *    order is not released, and with `RAIL_CAPABILITY_UNVERIFIED` in every other
 *    case. It never quotes, never masks a destination into a record, and never
 *    pretends a payout was prepared.
 *
 * What it never does: call a transport client, move value, or claim a payment
 * happened. The reference is `sim-coco-<hash prefix>`, so a simulated receipt can
 * never be mistaken for a real one in a screen, a log or a demo transcript.
 *
 * A mode that is not `simulated` cannot settle here. `off` refuses everything,
 * `bridge-readonly` may report a transport but never moves value, and a live mode
 * is not even a value that exists in this build (spec 008 §3.1 #3).
 */

import { caracasBusinessDate } from "../../chain/format";
import {
  railFail,
  railOk,
  type CocoRailAdapter,
  type CocoRailResult,
  type CocoSettlement,
  type CustomerCheckoutRequest,
  type SupplierPayoutRequest,
} from "./adapter";
import { probeEdgeTransport } from "./bridge";
import {
  borrowerCloseActivityNote,
  CHECKOUT_ACTIVITY_NOTE,
  SIMULATED_RECEIPT_BADGE,
  supplierActivityNote,
} from "./copy";
import { getCocoConfig, type CocoConfig } from "./config";
import {
  applyNetworkUncertain,
  applyTransition,
  assertBaseUnits,
  createPaymentIntent,
  findDuplicateIntent,
  guardSupplierPayoutReleased,
  isBlindRetryForbidden,
  refreshQuote,
} from "./intents";
import { CocoRailError, type CocoBridgeStatus, type PaymentIntent } from "./types";

/**
 * A conversion rate for arithmetic only. It is **not** a market quote and must
 * never be described as one: it exists so the integer path (no float, ever) is
 * exercised, and a real quote replaces it after G-2.
 */
export const PILOT_FIXTURE_QUOTE = {
  /** Bs minor units (2 decimals) per one USD base unit (6 decimals). */
  bsMinorUnits: "3675",
  perUsdBaseUnits: "1000000",
} as const;

/** How long an indicative quote is presented as current. */
export const QUOTE_TTL_SECONDS = 120;

export type IndicativeQuoteRate = {
  bsMinorUnits: string;
  perUsdBaseUnits: string;
};

export type SimulatedAdapterOptions = {
  /** Config to use. Defaults to the cached process config. */
  config?: CocoConfig;
  /** Transport status override for tests; default is a real probe. */
  bridgeStatus?: CocoBridgeStatus;
  /** Rate used for the indicative figure; null renders "no quote". */
  indicativeQuote?: IndicativeQuoteRate | null;
  /** Clock, injected so tests are deterministic. */
  now?: () => number;
};

/**
 * Integer conversion, rounding down: a shown Bs amount is never larger than the
 * exact product (same rule as the USDC display helpers).
 */
export function indicativeBsMinorUnits(
  amountUsdBaseUnits: string,
  rate: IndicativeQuoteRate,
): string {
  const amount = BigInt(assertBaseUnits(amountUsdBaseUnits, "amountUsdBaseUnits"));
  const numerator = BigInt(assertBaseUnits(rate.bsMinorUnits, "rate.bsMinorUnits"));
  const denominator = BigInt(assertBaseUnits(rate.perUsdBaseUnits, "rate.perUsdBaseUnits"));
  if (denominator === 0n) throw new RangeError("rate.perUsdBaseUnits must not be zero");
  return ((amount * numerator) / denominator).toString();
}

export class SimulatedCocoRailAdapter implements CocoRailAdapter {
  readonly mode: CocoRailAdapter["mode"];
  readonly bridgeStatus: CocoBridgeStatus;

  private readonly config: CocoConfig;
  private readonly indicativeQuote: IndicativeQuoteRate | null;
  private readonly now: () => number;

  constructor(options: SimulatedAdapterOptions = {}) {
    this.config = options.config ?? getCocoConfig();
    this.bridgeStatus =
      options.bridgeStatus ?? probeEdgeTransport({ mode: this.config.mode }).status;
    this.indicativeQuote =
      options.indicativeQuote === undefined ? PILOT_FIXTURE_QUOTE : options.indicativeQuote;
    this.now = options.now ?? (() => Math.floor(Date.now() / 1000));
    this.mode = this.config.mode;
  }

  /** Primary rail: a customer pays this sale, here, inside Fiapact. */
  createCustomerCheckout(    request: CustomerCheckoutRequest,
    existing: readonly PaymentIntent[] = [],
  ): CocoRailResult<PaymentIntent> {
    if (this.mode === "off") {
      return railFail("RAIL_OFF", "the rail is switched off in this environment");
    }

    let intent: PaymentIntent;
    try {
      intent = createPaymentIntent({
        kind: "customer_checkout",
        mode: this.mode,
        amountUsdBaseUnits: request.amountUsdBaseUnits,
        orderRef: request.saleRef,
        solanaEntityRef: request.solanaEntityRef,
        // The payer is whoever holds the phone: there is nothing to mask.
        beneficiary: null,
        caracasDate: request.caracasDate,
        legIndex: request.legIndex,
        nowUnix: request.nowUnix,
        simulated: this.config.simulated,
      });
    } catch (error) {
      if (error instanceof RangeError) {
        return railFail("INVALID_BENEFICIARY", "amount, reference or date is not well formed");
      }
      throw error;
    }

    if (findDuplicateIntent(existing, intent)) {
      return railFail("DUPLICATE_INTENT", "this payment leg already has a committed intent");
    }

    return this.quoteOrPark(intent, request.nowUnix);
  }

  /**
   * Blocked rail. The gate order is deliberate: the Solana precondition is real
   * and stays first, and the capability gap is reported as its own code instead of
   * being disguised as a transient failure.
   */
  createSupplierPayout(
    request: SupplierPayoutRequest,
    existing: readonly PaymentIntent[] = [],
  ): CocoRailResult<PaymentIntent> {
    void existing;

    if (this.mode === "off") {
      return railFail("RAIL_OFF", "the rail is switched off in this environment");
    }

    try {
      guardSupplierPayoutReleased(request.orderState);
    } catch (error) {
      if (error instanceof CocoRailError && error.code === "SOLANA_NOT_RELEASED") {
        return railFail("SOLANA_NOT_RELEASED", `order state is ${request.orderState}`);
      }
      throw error;
    }

    // Released is necessary and not sufficient: the rail itself is unproven for
    // platform-to-business settlement, so nothing is created and nothing is read.
    return railFail(
      "RAIL_CAPABILITY_UNVERIFIED",
      "public documentation proves customer-to-merchant charging only; platform-to-business settlement is unverified",
    );
  }

  submit(
    intent: PaymentIntent,
    existing: readonly PaymentIntent[] = [],
  ): CocoRailResult<CocoSettlement> {
    if (this.mode === "off") {
      return railFail("RAIL_OFF", "the rail is switched off in this environment");
    }

    if (isBlindRetryForbidden(intent)) {
      return railFail(
        "NETWORK_UNCERTAIN",
        `state ${intent.state} forbids a blind retry; reconcile by reference first`,
      );
    }

    if (findDuplicateIntent(existing, intent)) {
      return railFail("DUPLICATE_INTENT", "this payment leg already has a committed intent");
    }

    if (this.mode === "bridge-readonly") {
      return railFail("NO_BRIDGE", "bridge-readonly mode never moves value");
    }

    if (intent.state === "no_bridge_blocked") {
      return railFail("NO_BRIDGE", "the intent was blocked because there is no transport");
    }

    if (intent.state === "quote_expired") {
      return railFail("QUOTE_EXPIRED", "the indicative quote expired before confirmation");
    }

    if (intent.state !== "quoted") {
      // Live states have no simulated path: say so instead of pretending.
      return railFail("MAINNET_BLOCKED_IN_PILOT", `state ${intent.state} has no simulated path`);
    }

    const nowUnix = this.now();
    if (intent.quoteExpiresAtUnix !== null && nowUnix > intent.quoteExpiresAtUnix) {
      // The caller applies `quoted -> quote_expired` and refreshes with the same
      // idempotency key; nothing is settled from a stale figure.
      return railFail("QUOTE_EXPIRED", "the indicative quote expired before confirmation");
    }

    const settled = {
      ...applyTransition(intent, "simulated_settled", nowUnix),
      cocoPayoutRef: `sim-coco-${intent.idempotencyKey.slice(0, 12)}`,
      cocoAnnotationRef: intent.opaqueReference,
    };

    return railOk({
      intent: settled,
      simulated: true,
      // A simulation moves nothing, so it is not a settled payment and there is
      // nothing to reconcile. Both flags are what a receipt needs to stay honest.
      finalized: false,
      reconciliationRequired: false,
      receiptBadge: SIMULATED_RECEIPT_BADGE,
      activityNote: this.noteFor(settled) ?? CHECKOUT_ACTIVITY_NOTE,
    });
  }

  activityNotePreview(intent: PaymentIntent): CocoRailResult<string> {
    if (this.mode === "off") {
      return railFail("RAIL_OFF", "the rail is switched off in this environment");
    }
    const note = this.noteFor(intent);
    if (note === null) return railFail("MAINNET_BLOCKED_IN_PILOT", `no pilot note for ${intent.kind}`);
    return railOk(note);
  }

  private noteFor(intent: PaymentIntent): string | null {
    if (intent.kind === "customer_checkout" || intent.kind === "borrower_qr_sale") {
      return CHECKOUT_ACTIVITY_NOTE;
    }
    if (intent.kind === "supplier_payout_bs") return supplierActivityNote(intent.opaqueReference);
    if (intent.kind === "borrower_daily_close") {
      return borrowerCloseActivityNote(intent.caracasDate);
    }
    return null;
  }

  /**
   * The lost-connection path. It parks the intent for reconciliation and hands
   * back the state; nothing here retries the payment, by design.
   */
  markNetworkUncertain(intent: PaymentIntent): PaymentIntent {
    return applyNetworkUncertain(intent, this.now());
  }

  /**
   * A quote is optional. Without one the intent still reaches `quoted`, with an
   * explicit "unavailable" provenance, so a screen can say "no reference yet"
   * instead of inventing a figure or dead-ending in `draft`.
   */
  private quoteOrPark(intent: PaymentIntent, nowUnix: number): CocoRailResult<PaymentIntent> {
    if (this.mode !== "simulated") {
      if (this.bridgeStatus !== "available") {
        return railFail("NO_BRIDGE", `no transport in ${this.mode} mode (${this.bridgeStatus})`);
      }
      // Read-only probe: the intent exists so the screen can show the review, but
      // it is never quoted and never settled here.
      return railOk(intent);
    }

    const quoted: PaymentIntent = this.indicativeQuote
      ? refreshQuote(
          intent,
          {
            indicativeBsMinorUnits: indicativeBsMinorUnits(
              intent.amountUsdBaseUnits,
              this.indicativeQuote,
            ),
            quoteExpiresAtUnix: nowUnix + QUOTE_TTL_SECONDS,
          },
          nowUnix,
        )
      : { ...applyTransition(intent, "quoted", nowUnix), fxQuoteSource: "unavailable" };

    return railOk(quoted);
  }
}

/** Factory for the only adapter this build ships. */
export function createCocoRailAdapter(options: SimulatedAdapterOptions = {}): CocoRailAdapter {
  return new SimulatedCocoRailAdapter(options);
}

/** Convenience for callers that already have an instant: the Caracas business date. */
export function caracasDateFor(nowUnix: number): string {
  return caracasBusinessDate(nowUnix);
}
