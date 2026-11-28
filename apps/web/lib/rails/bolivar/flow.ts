/**
 * The payout flow: verify → quote → payout → status → settlement (spec 014 §3, 014a).
 *
 * Trust boundary (refutation B-05). The browser sends an **action and an order
 * reference**, nothing else: the order's state, the released amount and the
 * supplier's eligibility are read server-side from the chain adapter, and the
 * destination is the provider's documented fictional sandbox beneficiary. A POST
 * that claims `orderState: "Released"` buys nothing, and an amount typed into a
 * form can never become a quote.
 *
 * The four actions:
 *  - `quote` takes a fresh quote (free, single-use, ~60 s). Which shape is legal
 *    depends on the tenant's funding model: a rate-locked prefund refuses a
 *    conversion quote, so the bolívar amount is quoted directly using the
 *    provider's indicative rate.
 *  - `payout` sends `POST /payouts` with an `Idempotency-Key` derived from
 *    (order, quote) and the fictional pilot sender, so a retry of the same quote
 *    replays it and a retry after an expiry may use a fresh quote instead of
 *    bricking the order for a day.
 *  - `status` re-reads `GET /payments/{id}`.
 *  - `sandbox-resolve` calls the documented resolve helper, because a local demo has
 *    no public HTTPS receiver to receive the real webhook.
 *
 * Finality: `submitted`, `unknown` and even a `settled` answer never settle an
 * intent — only a verified webhook or the provider's own settled status does.
 * `unknown` is parked, never retried: the network may have paid.
 *
 * Pilot mode short-circuits everything before the mode check on the client: zero
 * network calls, zero chain writes, an intent in state `piloto`.
 */

import {
  assertDeliverWithinLimits,
  minimumDeliverBsMinor,
  parseMinorUnits,
  usdBaseUnitsToInteger,
} from "./amounts";
import { PILOT_PAYOUT_BENEFICIARY, PILOT_PAYOUT_SENDER, maskBeneficiary } from "./beneficiary";
import { BolivarClient } from "./client";
import type { BolivarConfig } from "./config";
import { payoutIdempotencyKey } from "./idempotency";
import {
  applyPayoutResult,
  applyQuote,
  applySandboxResolution,
  createIntent,
  failIntent,
  type BolivarIntentStore,
} from "./intents";
import type { OrderLookup, VerifiedOrder } from "./order-verification";
import {
  BolivarRailError,
  type BolivarErrorCode,
  type BolivarPayoutIntent,
  type BolivarQuote,
} from "./types";

/** The instrument this pilot pays with, documented (`pago_movil`). */
export const PAYOUT_METHOD = "pago_movil" as const;

/**
 * The `reference` sent to the provider. It is the concept the beneficiary sees —
 * and in the sandbox it selects the outcome scenario, documented in
 * <https://bolivarconnect.com/docs/empezar/entorno-de-pruebas/>: `TEST:SUBMITTED`
 * leaves the payment in flight until it is resolved, which is exactly the honest
 * `Enviado · pendiente de confirmación` path this demo has to show. Without a
 * scenario the sandbox often answers `settled` immediately, and this lane refuses
 * to call that a settlement (refutation B-03 #1).
 */
export const SANDBOX_SCENARIO_REFERENCE = "TEST:SUBMITTED";

export type PayoutAction = "quote" | "payout" | "status" | "sandbox-resolve";

/**
 * What the browser may ask for. Note what is NOT here: no amount, no order state,
 * no beneficiary, no destination. Those are server facts (refutation B-05).
 */
export type PayoutActionInput = {
  action: PayoutAction;
  /** Solana order code, e.g. "PO-1042-1". */
  orderRef: string;
};

export type PayoutFlowDeps = {
  config: BolivarConfig;
  store: BolivarIntentStore;
  /** Server-side order + supplier read. Required whenever the rail is sandbox. */
  orderLookup?: OrderLookup;
  /** Injected so a test never builds a real client. */
  clientFor?: (config: BolivarConfig) => BolivarClient;
  nowUnix?: () => number;
};

export type PayoutFlowResult =
  | { ok: true; intent: BolivarPayoutIntent; notes: string[] }
  | {
      ok: false;
      errorCode: BolivarErrorCode;
      detail: string;
      intent: BolivarPayoutIntent | null;
      notes: string[];
    };

function currentUnix(deps: PayoutFlowDeps): number {
  return (deps.nowUnix ?? (() => Math.floor(Date.now() / 1000)))();
}

function refuse(
  errorCode: BolivarErrorCode,
  detail: string,
  intent: BolivarPayoutIntent | null,
  notes: string[] = [],
): PayoutFlowResult {
  return { ok: false, errorCode, detail, intent, notes };
}

function buildClient(
  deps: PayoutFlowDeps,
): { ok: true; client: BolivarClient } | { ok: false; detail: string; errorCode: BolivarErrorCode } {
  try {
    const client = deps.clientFor ? deps.clientFor(deps.config) : new BolivarClient(deps.config);
    return { ok: true, client };
  } catch (error) {
    if (error instanceof BolivarRailError) {
      return { ok: false, detail: error.message, errorCode: error.code };
    }
    return { ok: false, detail: "the bolívar client could not be built", errorCode: "PROVIDER_ERROR" };
  }
}

/**
 * Refutation B-09: a `sk_test_` prefix is not enough. A test key from a production
 * account still touches production accounting, so `GET /tenant/me` has to answer
 * `mode: "test"` **and** `environment: "sandbox"` before any payout. The check is
 * cached per client, so it costs one call per process, not one per action.
 */
async function ensureSandboxKey(
  client: BolivarClient,
): Promise<{ ok: true } | { ok: false; detail: string; errorCode: BolivarErrorCode }> {
  const context = await client.keyContext();
  if (!context.ok) {
    return { ok: false, detail: context.providerCode ?? context.detail, errorCode: "PROVIDER_ERROR" };
  }
  if (context.value.mode !== "test" || context.value.environment !== "sandbox") {
    return {
      ok: false,
      detail: `the key reports mode "${context.value.mode}" and environment "${context.value.environment ?? "unknown"}"`,
      errorCode: "LIVE_KEY_REFUSED",
    };
  }
  return { ok: true };
}

/**
 * Verify the order and the supplier from the chain adapter. Fails closed: no
 * lookup, no order, no released figure, wrong state, or an ineligible supplier all
 * stop the payout before a network call.
 */
async function verify(
  deps: PayoutFlowDeps,
  orderRef: string,
  existing: BolivarPayoutIntent | null,
): Promise<{ ok: true; order: VerifiedOrder } | { ok: false; result: PayoutFlowResult }> {
  if (deps.orderLookup === undefined) {
    return {
      ok: false,
      result: refuse(
        "ORDER_VERIFICATION_UNAVAILABLE",
        "no server-side order source is wired for this rail",
        existing,
      ),
    };
  }
  const order = await deps.orderLookup(orderRef);
  if (order === null) {
    return {
      ok: false,
      result: refuse("ORDER_NOT_RELEASED", `no order ${orderRef} on the chain view`, existing),
    };
  }
  if (order.releasedBaseUnits === null) {
    return {
      ok: false,
      result: refuse(
        "ORDER_VERIFICATION_UNAVAILABLE",
        `the released amount of ${orderRef} is not representable in the chain view`,
        existing,
      ),
    };
  }
  if (order.state !== "Released") {
    return {
      ok: false,
      result: refuse("ORDER_NOT_RELEASED", `the order is ${order.state}, not Released`, existing),
    };
  }
  const supplier = order.supplier;
  const eligible =
    supplier.kybVerified && supplier.status === "active" && supplier.verificationExpiresAtUnix > currentUnix(deps);
  if (!eligible) {
    return {
      ok: false,
      result: refuse(
        "SUPPLIER_NOT_VERIFIED",
        `the supplier is ${supplier.status}, kyb ${supplier.kybVerified ? "verified" : "pending"}, expiry ${supplier.verificationExpiresAtUnix}`,
        existing,
      ),
    };
  }
  return { ok: true, order };
}

/**
 * Take one quote for a verified released amount, in the shape the tenant's funding
 * model accepts. Returns the quote and the notes the card may show.
 */
async function takeQuote(
  client: BolivarClient,
  releasedBaseUnits: string,
): Promise<
  | { ok: true; quote: BolivarQuote; notes: string[] }
  | { ok: false; errorCode: BolivarErrorCode; detail: string }
> {
  const notes: string[] = [];

  // Best effort: the conditions call supplies the live floor (minimoUsdt) and the
  // indicative rate the rate-locked funding model requires.
  const conditions = await client.prefundingConditions();
  const minimoUsdtMicro = conditions.ok ? conditions.value.minimoUsdt : null;
  const indicativeRate = conditions.ok ? conditions.value.tasaIndicativa : null;

  const capabilities = await client.capabilities();
  const fundingModel = capabilities.ok ? capabilities.value.fundingModel : null;
  const rateLocked = fundingModel === "rate_locked_prefunding";

  let quoteResult;
  if (rateLocked) {
    // Documented: with a rate-locked prefund, a conversion quote is refused
    // (`tenant_prefondeo_usa_payout_bs`) and the bolívar amount is what you quote.
    const rate = indicativeRate === null ? null : Number(indicativeRate);
    if (rate === null || !Number.isFinite(rate) || rate <= 0) {
      return {
        ok: false,
        errorCode: "PROVIDER_ERROR",
        detail:
          "the tenant uses a rate-locked prefund and the indicative rate could not be read, so the bolívar amount cannot be quoted",
      };
    }
    const deliverBsMinor = Math.round((usdBaseUnitsToInteger(releasedBaseUnits) / 1_000_000) * rate * 100);
    notes.push("El monto en bolívares se calculó con la tasa indicativa del proveedor y se cotizó exacto.");
    quoteResult = await client.createQuote({ deliverBsMinor });
  } else {
    quoteResult = await client.createQuote({ spendUsdcBaseUnits: releasedBaseUnits });
    if (!quoteResult.ok && quoteResult.providerCode === "tenant_prefondeo_usa_payout_bs" && indicativeRate !== null) {
      // Documented fallback when the capability read is unavailable or stale.
      const rate = Number(indicativeRate);
      const deliverBsMinor = Math.round((usdBaseUnitsToInteger(releasedBaseUnits) / 1_000_000) * rate * 100);
      notes.push("El monto en bolívares se calculó con la tasa indicativa del proveedor y se cotizó exacto.");
      quoteResult = await client.createQuote({ deliverBsMinor });
    }
  }

  if (!quoteResult.ok) {
    return {
      ok: false,
      errorCode: quoteResult.errorCode,
      detail: quoteResult.providerCode ?? quoteResult.detail,
    };
  }

  const quote = quoteResult.value;
  const deliverBsMinor = parseMinorUnits(quote.deliver.amount);
  if (deliverBsMinor === null) {
    return { ok: false, errorCode: "PROVIDER_ERROR", detail: "the quote has no integer delivered amount" };
  }

  // The floor is fixed in tokens and moves with the rate, so it is computed from the
  // provider's own numbers, never hardcoded.
  const rateForFloor = quote.rate?.value ?? indicativeRate;
  if (rateForFloor !== null) {
    const floorMinor = minimumDeliverBsMinor({ rateBsPerUsdt: rateForFloor, minimoUsdtMicro });
    if (deliverBsMinor < floorMinor) {
      return {
        ok: false,
        errorCode: "AMOUNT_BELOW_MINIMUM",
        detail: `the delivered amount is below the live floor of ${floorMinor} céntimos`,
      };
    }
  }

  try {
    assertDeliverWithinLimits(deliverBsMinor, PAYOUT_METHOD);
  } catch (error) {
    if (error instanceof BolivarRailError) {
      return { ok: false, errorCode: error.code, detail: error.message };
    }
    return { ok: false, errorCode: "AMOUNT_INVALID", detail: "the delivered amount was refused" };
  }

  return { ok: true, quote, notes };
}

function quoteExpired(intent: BolivarPayoutIntent, nowUnix: number): boolean {
  if (intent.quoteExpiresAt === null) return false;
  const expires = Date.parse(intent.quoteExpiresAt);
  if (!Number.isFinite(expires)) return false;
  return nowUnix * 1000 >= expires;
}

/** States where a new quote would race a payout that may already have moved money. */
function hasActivePayout(intent: BolivarPayoutIntent): boolean {
  return intent.state === "submitted" || intent.state === "unknown" || intent.state === "settled";
}

/** Run one payout action. Every path returns an intent, or a typed refusal. */
export async function runPayoutAction(
  input: PayoutActionInput,
  deps: PayoutFlowDeps,
): Promise<PayoutFlowResult> {
  const orderRef = (input.orderRef ?? "").trim();
  if (orderRef === "") {
    return refuse("ORDER_REF_REQUIRED", "the payout needs an order reference", null);
  }
  const now = currentUnix(deps);
  const notes: string[] = [];
  const existing = deps.store.get(orderRef);

  // ── Pilot mode: no key, no host, no request. ────────────────────────────────
  if (deps.config.mode === "piloto") {
    const intent =
      existing !== null
        ? existing
        : createIntent({
            orderRef,
            usdBaseUnits: "0",
            mode: "piloto",
            beneficiary: maskBeneficiary(PILOT_PAYOUT_BENEFICIARY),
            nowUnix: now,
          });
    deps.store.put(intent);
    return { ok: true, intent, notes: ["Modo piloto: no se hizo ninguna llamada al proveedor."] };
  }

  const built = buildClient(deps);
  if (!built.ok) return refuse(built.errorCode, built.detail, existing);
  const client = built.client;

  if (input.action === "status") {
    if (existing === null) return refuse("QUOTE_REQUIRED", "there is no payout for this order", null);
    if (existing.paymentId === null) {
      return refuse("NO_PAYMENT_ID", "there is no payment id to query yet", existing);
    }
    const result = await client.getPayment(existing.paymentId);
    if (!result.ok) return refuse(result.errorCode, result.providerCode ?? result.detail, existing);
    const intent = applyPayoutResult(existing, result.value, now);
    deps.store.put(intent);
    return { ok: true, intent, notes };
  }

  // Every remaining action starts from the verified order, never from the request.
  const verified = await verify(deps, orderRef, existing);
  if (!verified.ok) {
    // A quote attempt that cannot be verified is recorded as failed, so a screen can
    // show why; a status/payout attempt keeps the previous intent untouched.
    if (existing !== null && input.action === "quote") {
      const failed = failIntent(existing, verified.result.ok ? "PROVIDER_ERROR" : verified.result.errorCode, now);
      deps.store.put(failed);
      return { ...verified.result, intent: failed } as PayoutFlowResult;
    }
    return verified.result;
  }
  const releasedBaseUnits = verified.order.releasedBaseUnits as string;

  if (input.action === "quote") {
    if (existing !== null && hasActivePayout(existing)) {
      return refuse("DUPLICATE_INTENT", "this order already has a payout in flight", existing);
    }
    const keyCheck = await ensureSandboxKey(client);
    if (!keyCheck.ok) return refuse(keyCheck.errorCode, keyCheck.detail, existing);

    const quoted = await takeQuote(client, releasedBaseUnits);
    if (!quoted.ok) {
      const failed = existing === null ? null : failIntent(existing, quoted.errorCode, now);
      if (failed !== null) deps.store.put(failed);
      return refuse(quoted.errorCode, quoted.detail, failed);
    }

    const base = existing !== null ? existing : createIntent({
      orderRef,
      usdBaseUnits: releasedBaseUnits,
      mode: "sandbox",
      beneficiary: maskBeneficiary(PILOT_PAYOUT_BENEFICIARY),
      nowUnix: now,
    });
    const intent = applyQuote({ ...base, usdBaseUnits: releasedBaseUnits }, quoted.quote, now);
    deps.store.put(intent);
    return { ok: true, intent, notes: [...notes, ...quoted.notes] };
  }

  if (input.action === "payout") {
    if (existing === null) return refuse("QUOTE_REQUIRED", "there is no quote for this order", null);
    if (hasActivePayout(existing)) {
      return refuse("DUPLICATE_INTENT", "this order already has a payout in flight", existing);
    }
    if (existing.state !== "quoted" || existing.quoteId === null) {
      return refuse("QUOTE_REQUIRED", "the quote has to be taken before paying out", existing);
    }
    if (quoteExpired(existing, now)) {
      const failed = failIntent(existing, "QUOTE_EXPIRED", now);
      deps.store.put(failed);
      return refuse("QUOTE_EXPIRED", "the quote expired; take a fresh one (quoting is free)", failed);
    }

    const keyCheck = await ensureSandboxKey(client);
    if (!keyCheck.ok) return refuse(keyCheck.errorCode, keyCheck.detail, existing);

    // (order, quote): stable across retries of this quote, new after a re-quote.
    const idempotencyKey = payoutIdempotencyKey(orderRef, existing.quoteId);
    const result = await client.createPayout(
      {
        quoteId: existing.quoteId,
        beneficiary: PILOT_PAYOUT_BENEFICIARY,
        sender: PILOT_PAYOUT_SENDER,
        reference: SANDBOX_SCENARIO_REFERENCE,
      },
      idempotencyKey,
    );

    if (!result.ok) {
      if (result.errorCode === "NETWORK_UNCERTAIN") {
        // The key makes the retry of this quote safe, so the intent stays quoted and
        // the screen can offer a retry instead of guessing.
        return refuse(
          "NETWORK_UNCERTAIN",
          "the payout call did not answer; retrying with the same key is safe",
          existing,
        );
      }
      const failed = failIntent(
        existing,
        result.errorCode === "QUOTE_EXPIRED" ? "QUOTE_EXPIRED" : "PROVIDER_ERROR",
        now,
      );
      deps.store.put(failed);
      return refuse(failed.errorCode ?? "PROVIDER_ERROR", result.providerCode ?? result.detail, failed);
    }

    const intent = applyPayoutResult(existing, result.value, now, idempotencyKey);
    deps.store.put(intent);
    if (intent.state === "failed" || intent.state === "reversed") {
      return {
        ok: false,
        errorCode: "PROVIDER_REJECTED",
        detail: intent.providerReason ?? "the provider rejected the payout",
        intent,
        notes,
      };
    }
    return { ok: true, intent, notes };
  }

  // ── sandbox-resolve: the documented settle helper. ──────────────────────────
  if (existing === null || existing.paymentId === null) {
    return refuse("NO_PAYMENT_ID", "there is no payment id to resolve", existing);
  }
  const resolved = await client.resolveTestPayment(existing.paymentId, "settled");
  if (!resolved.ok) return refuse(resolved.errorCode, resolved.providerCode ?? resolved.detail, existing);
  const intent = applySandboxResolution(existing, resolved.value, now);
  deps.store.put(intent);
  notes.push("Liquidación confirmada por el ayudante de pruebas del proveedor.");
  return { ok: true, intent, notes };
}
