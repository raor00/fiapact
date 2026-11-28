/**
 * The payout flow: quote → payout → status → settlement (spec 014 §3, §7).
 *
 * One entry point, four actions, all of them honest about what the provider
 * actually promised:
 *
 *  - `quote` takes a fresh quote (free, single-use, ~60 s). The released digital
 *    test dollars are the side we fix (`spend`, asset USDC), so the provider
 *    answers both figures and the rate it applied. If the account runs ticket
 *    prefunding, the provider refuses a conversion quote with
 *    `tenant_prefondeo_usa_payout_bs` — that is documented, and the fallback below
 *    is the documented one too: read `tasaIndicativa` from
 *    `GET /v1/prefondeos/condiciones` and quote `deliver` in bolívares.
 *  - `payout` sends `POST /v1/payouts` with the stable `Idempotency-Key` of the
 *    order. The provider's answer is recorded, never interpreted as a settlement.
 *  - `status` re-reads `GET /v1/payments/{id}` (the webhook may have moved it).
 *  - `sandbox-resolve` calls the documented resolve helper so the demo can reach
 *    `Liquidado` without a public HTTPS receiver. It only settles when the provider
 *    answers `settled`.
 *
 * Pilot mode short-circuits every one of these: the intent is created in state
 * `piloto` and this module makes zero network calls. That is the acceptance
 * criterion of spec 014 §6, and it is the reason `clientFor` is never invoked
 * before the mode check.
 */

import {
  assertDeliverWithinLimits,
  minimumDeliverBsMinor,
  parseMinorUnits,
  usdBaseUnitsToInteger,
} from "./amounts";
import { PILOT_PAYOUT_BENEFICIARY, maskBeneficiary, toInlineBeneficiary } from "./beneficiary";
import { BolivarClient } from "./client";
import type { BolivarConfig } from "./config";
import {
  applyPayoutResult,
  applyQuote,
  applySandboxResolution,
  createIntent,
  failIntent,
  type BolivarIntentStore,
} from "./intents";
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
 * and in the sandbox it also selects the outcome scenario, documented in
 * <https://bolivarconnect.com/docs/empezar/entorno-de-pruebas/>: `TEST:SUBMITTED`
 * leaves the payment in flight until somebody resolves it, which is exactly the
 * honest `Enviado · pendiente de confirmación` path this demo has to show. Without
 * a scenario the sandbox often settles instantly, and this lane refuses to call
 * that a settlement.
 */
export const SANDBOX_SCENARIO_REFERENCE = "TEST:SUBMITTED";

export type PayoutAction = "quote" | "payout" | "status" | "sandbox-resolve";

export type PayoutActionInput = {
  action: PayoutAction;
  /** Solana order code, e.g. "PO-1042". */
  orderRef: string;
  /** Integer USDC base units of the released escrow. Required for `quote`. */
  usdBaseUnits?: string;
  /** Solana order state, when the caller has it. Only `Released` may pay out. */
  orderState?: string;
};

export type PayoutFlowDeps = {
  config: BolivarConfig;
  store: BolivarIntentStore;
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

/** Build the client, mapping its own typed refusal into a flow failure. */
function buildClient(deps: PayoutFlowDeps): { ok: true; client: BolivarClient } | { ok: false; detail: string; errorCode: BolivarErrorCode } {
  try {
    const client = deps.clientFor
      ? deps.clientFor(deps.config)
      : new BolivarClient(deps.config);
    return { ok: true, client };
  } catch (error) {
    if (error instanceof BolivarRailError) {
      return { ok: false, detail: error.message, errorCode: error.code };
    }
    return { ok: false, detail: "the bolívar client could not be built", errorCode: "PROVIDER_ERROR" };
  }
}

/**
 * Take one quote for a released amount. Returns the quote plus the notes the card
 * may show (the rate provenance, the live floor it was checked against).
 */
async function takeQuote(
  client: BolivarClient,
  usdBaseUnits: string,
): Promise<
  | { ok: true; quote: BolivarQuote; notes: string[] }
  | { ok: false; errorCode: BolivarErrorCode; detail: string }
> {
  const microUsdc = usdBaseUnitsToInteger(usdBaseUnits);
  const notes: string[] = [];

  // Best effort: the conditions call supplies the live floor (`minimoUsdt`) and the
  // indicative rate used only by the documented ticket-prefunding fallback.
  const conditions = await client.prefundingConditions();
  const minimoUsdtMicro = conditions.ok ? conditions.value.minimoUsdt : null;
  const indicativeRate = conditions.ok ? conditions.value.tasaIndicativa : null;

  let quoteResult = await client.createQuote({
    spend: { asset: "USDC", amount: microUsdc },
    deliver: { asset: "BS" },
  });

  if (!quoteResult.ok && quoteResult.providerCode === "tenant_prefondeo_usa_payout_bs") {
    // Documented: a ticket-prefunded account quotes `deliver` in bolívares, and a
    // conversion quote is refused. The indicative rate is the documented source
    // for that conversion before the quote exists.
    const rate = indicativeRate === null ? null : Number(indicativeRate);
    if (rate === null || !Number.isFinite(rate) || rate <= 0) {
      return {
        ok: false,
        errorCode: "PROVIDER_ERROR",
        detail:
          "the account uses ticket prefunding and the indicative rate could not be read, so the bolívar amount cannot be quoted",
      };
    }
    const deliverBsMinor = Math.round((microUsdc / 1_000_000) * rate * 100);
    notes.push(
      "El monto en bolívares se calculó con la tasa indicativa del proveedor y luego se cotizó exacto.",
    );
    quoteResult = await client.createQuote({
      deliver: { asset: "BS", amount: deliverBsMinor },
    });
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

  // The floor is fixed in tokens and moves with the rate, so it is computed from
  // the provider's own numbers (`rate.value` when there is conversion, otherwise
  // the indicative rate), never hardcoded.
  const rateForFloor = quote.rate?.value ?? indicativeRate;
  if (rateForFloor !== null) {
    const floorMinor = minimumDeliverBsMinor({
      rateBsPerUsdt: rateForFloor,
      minimoUsdtMicro,
    });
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

/**
 * Run one payout action. Every path returns an intent (or a typed refusal with the
 * previous one), so a screen never has to guess what happened.
 */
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
            usdBaseUnits: input.usdBaseUnits ?? "0",
            mode: "piloto",
            beneficiary: maskBeneficiary(PILOT_PAYOUT_BENEFICIARY),
            nowUnix: now,
          });
    deps.store.put(intent);
    return { ok: true, intent, notes: ["Modo piloto: no se hizo ninguna llamada al proveedor."] };
  }

  if (input.orderState !== undefined && input.orderState !== "Released") {
    return refuse(
      "ORDER_NOT_RELEASED",
      `the order is ${input.orderState}, not Released`,
      existing,
    );
  }

  const built = buildClient(deps);
  if (!built.ok) return refuse(built.errorCode, built.detail, existing);
  const client = built.client;

  if (input.action === "quote") {
    if (existing !== null && (existing.state === "submitted" || existing.state === "settled")) {
      return refuse("DUPLICATE_INTENT", "this order already has a payout in flight", existing);
    }
    if ((input.usdBaseUnits ?? "").trim() === "") {
      return refuse("AMOUNT_INVALID", "the released amount is required to quote", existing);
    }

    const quoted = await takeQuote(client, input.usdBaseUnits ?? "");
    if (!quoted.ok) {
      const failed = existing === null ? null : failIntent(existing, quoted.errorCode, now);
      if (failed !== null) deps.store.put(failed);
      return refuse(quoted.errorCode, quoted.detail, failed);
    }

    const base =
      existing !== null
        ? existing
        : createIntent({
            orderRef,
            usdBaseUnits: input.usdBaseUnits ?? "0",
            mode: "sandbox",
            beneficiary: maskBeneficiary(PILOT_PAYOUT_BENEFICIARY),
            nowUnix: now,
          });
    const intent = applyQuote(base, quoted.quote, now);
    deps.store.put(intent);
    return { ok: true, intent, notes: [...notes, ...quoted.notes] };
  }

  if (input.action === "payout") {
    if (existing === null) return refuse("QUOTE_REQUIRED", "there is no quote for this order", null);
    if (existing.state === "submitted" || existing.state === "settled") {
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

    const result = await client.createPayout(
      {
        quoteId: existing.quoteId,
        method: PAYOUT_METHOD,
        // `strict`: never deliver through the other instrument behind our back, because the
        // pilot beneficiary has no account number and the copy promises pago móvil.
        methodPolicy: "strict",
        beneficiary: toInlineBeneficiary(PILOT_PAYOUT_BENEFICIARY),
        reference: SANDBOX_SCENARIO_REFERENCE,
      },
      // Stable per order: a double click or a retry replays the original answer.
      existing.idempotencyKey,
    );

    if (!result.ok) {
      if (result.errorCode === "NETWORK_UNCERTAIN") {
        // The key makes the retry safe, so the intent stays quoted and the screen
        // can offer "Reintentar" with the same key instead of guessing.
        return refuse(
          "NETWORK_UNCERTAIN",
          "the payout call did not answer; retrying with the same key is safe",
          existing,
        );
      }
      const failed = failIntent(existing, result.errorCode === "QUOTE_EXPIRED" ? "QUOTE_EXPIRED" : "PROVIDER_ERROR", now);
      deps.store.put(failed);
      return refuse(failed.errorCode ?? "PROVIDER_ERROR", result.providerCode ?? result.detail, failed);
    }

    const intent = applyPayoutResult(existing, result.value, now);
    deps.store.put(intent);
    if (intent.state === "failed") {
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

  if (input.action === "status") {
    if (existing === null) return refuse("QUOTE_REQUIRED", "there is no payout for this order", null);
    if (existing.paymentId === null) {
      return refuse("NO_PAYMENT_ID", "there is no payment id to query yet", existing);
    }
    const result = await client.getPayment(existing.paymentId);
    if (!result.ok) {
      return refuse(result.errorCode, result.providerCode ?? result.detail, existing);
    }
    const intent = applyPayoutResult(existing, result.value, now);
    deps.store.put(intent);
    return { ok: true, intent, notes };
  }

  // ── sandbox-resolve: the documented settle helper. ──────────────────────────
  if (existing === null || existing.paymentId === null) {
    return refuse("NO_PAYMENT_ID", "there is no payment id to resolve", existing);
  }
  const resolved = await client.resolveTestPayment(existing.paymentId, "settled");
  if (!resolved.ok) {
    return refuse(resolved.errorCode, resolved.providerCode ?? resolved.detail, existing);
  }
  const intent = applySandboxResolution(existing, resolved.value, now);
  deps.store.put(intent);
  notes.push("Liquidación confirmada por el ayudante de pruebas del proveedor.");
  return { ok: true, intent, notes };
}
