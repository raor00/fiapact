/**
 * Bolívar Connect client for the supplier payout lane (spec 014 §3).
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * DOCUMENTED API FACTS USED BY THIS FILE — public pages, read 2026-11-28.
 * Every field name below comes from one of these pages; nothing here is guessed.
 *
 * 1. Sandbox host and prefix
 *    "En QA (https://qa.bolivarconnect.com) y con la key sk_test_ de tu cuenta de
 *    pruebas (environment: "sandbox" en GET /v1/tenant/me)".
 *    <https://bolivarconnect.com/docs/empezar/entorno-de-pruebas/>
 *    The marketing page prints the same host with the API prefix:
 *    "Simulation · sandbox qa.bolivarconnect.com/v1" <https://bolivarconnect.com/en>
 *    ⇒ BASE = https://qa.bolivarconnect.com/v1  (every path below is relative to it)
 *
 * 2. Authentication and version headers
 *    "Manda tu API key en el header x-api-key" —
 *    <https://bolivarconnect.com/docs/referencia/autenticacion/>
 *    "Versión 2026-11-03: la API en inglés que documenta este contrato … prueba
 *    con el header BC-Version: 2026-11-03" — <https://bolivarconnect.com/docs/api/>
 *    ⇒ x-api-key, Content-Type: application/json, BC-Version: 2026-11-03
 *
 * 3. Idempotency
 *    "Toda operación que mueve dinero acepta —y debe llevar— Idempotency-Key",
 *    scope = account + key mode, 24 h; same key + same body replays the original
 *    response with `Idempotent-Replayed: true`. —
 *    <https://bolivarconnect.com/docs/referencia/idempotencia/> and
 *    <https://bolivarconnect.com/docs/api/operations/create-payout/>
 *
 * 4. Quote — POST /quotes, scope quotes:write
 *    Request: fix ONE side — `deliver: {asset, amount}` (recommended) or
 *    `spend: {asset, amount}` plus `deliver.asset`; assets are
 *    BS | USD | USDC | VESC plus the provider's own reference token; amounts are
 *    integer minor units (≥ 100).
 *    Response 201: `id`, `fixed`, `spend{asset,amount}`, `deliver{asset,amount}`,
 *    `fee{asset,amount}`, `rate{value,market,spread_bps}|null`, `status`,
 *    `expires_at`, `created_at`. Single use, TTL ≈ 60 s; reuse answers
 *    409 quote_already_consumed, expiry 422 quote_expired; quoting is free.
 *    <https://bolivarconnect.com/docs/api/operations/create-quote/>
 *    <https://bolivarconnect.com/docs/guias/cotizar/>
 *
 * 5. Payout — POST /payouts, scope payments:write, header Idempotency-Key
 *    Request: `quoteId`, `method: "pago_movil" | "transferencia"`,
 *    `methodPolicy?: "preferred" | "strict"`, `beneficiaryId` OR inline
 *    `beneficiary: {fullName, nationalId, bankCode, phone?, accountNumber?, asset?}`,
 *    optional `reference` (3–30 chars, the concept the beneficiary sees).
 *    Response 201: `id`, `status` (created|pending|submitted|unknown|settled|
 *    failed|returned|reversed), `asset`, `amount`, `feeAmount`, `totalDebited`,
 *    `method`, `methodRequested`, `methodChanged`, `message`, `reason`,
 *    `bankReference` ("SIM-" + 12 hex in sandbox), `beneficiaryId`, `reference`.
 *    "submitted es el desenlace HABITUAL … no settled"; on `failed` the entry is
 *    already reverted (feeAmount "0") and `reason` holds a taxonomy that is NOT
 *    `error.code` (amount_below_minimum, amount_above_limit, beneficiary_mismatch,
 *    bank_unreachable, payout_insufficient_balance, …). `unknown` is never retried.
 *    <https://bolivarconnect.com/docs/api/operations/create-payout/>
 *
 * 6. Status — GET /payments/{id}, scope payments:read: the same payment object
 *    plus `events` with each transition and its `actor`.
 *    <https://bolivarconnect.com/docs/api/operations/get-payment/>
 *
 * 7. Sandbox helpers (only an sk_test_ key of a test account; 403
 *    test_account_required otherwise, 404 in production)
 *    POST /test-helpers/seed — registers the fictitious beneficiaries.
 *    POST /test-helpers/payments/{id}/resolve — body `{"outcome":"settled"|
 *    "failed"|"returned"}` settles/rejects/returns a test payment and fires the
 *    outcome webhook. The `reference` of the payout selects the scenario:
 *    TEST:SETTLED | TEST:SUBMITTED | TEST:UNKNOWN | TEST:TIMEOUT_AFTER_SUBMIT.
 *    <https://bolivarconnect.com/docs/api/operations/resolve-test-payment/>
 *    <https://bolivarconnect.com/docs/empezar/entorno-de-pruebas/>
 *
 * 8. Prefunding conditions — GET /prefondeos/condiciones, scope treasury:read:
 *    `red`/`direccion` are null in a test account, `simulado: true`,
 *    `prefondeoPruebas{saldoBs, bsCargado, tasa, caducaEn}` is the prefunded Bs
 *    test balance, `tasaIndicativa` is Bs per 1 reference token (8 decimals),
 *    `minimoUsdt` (micro-token) is the live floor. "no mandes <token>, cotiza
 *    payout_bs y dispersa".
 *    <https://bolivarconnect.com/docs/api/operations/condiciones-del-prefondeo/>
 *
 * 9. Errors: `{error:{type, code, message, request_id}}`; "programa contra
 *    error.code, nunca contra el mensaje". <https://bolivarconnect.com/docs/api/>
 *
 * 10. Webhook signature (implemented in `webhook.ts`, documented here because it
 *     is the same integration): headers `x-signature:
 *     sha256=<hex HMAC-SHA256(whsec, "<x-timestamp>.<raw body>")>`,
 *     `x-timestamp` (ms), `x-event-type`, `x-event-id`, `x-delivery-attempt`;
 *     HMAC over the raw bytes (never the re-serialised object), ±5 min anti-replay,
 *     at-least-once delivery, dedupe by `id`, body `{id, eventType, attempt,
 *     payload{paymentId, …}}`.
 *     <https://bolivarconnect.com/docs/referencia/webhooks/>
 *
 * NOT documented, therefore NOT invented here (kept in `piloto` instead):
 *  - no public statement of a Solana/crypto funding network for the prefund
 *    (`red`/`direccion` are "the network and address our team fixes"), so this
 *    lane never claims a bridge from the Solana custody;
 *  - no documented `enabled`/scope introspection beyond `GET /tenant/me`, which is
 *    what `keyContext()` uses;
 *  - no documented card/webhook retry recipe beyond `GET /events?status=dead`.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { BC_API_VERSION, assertSandboxBaseUrl, type BolivarConfig } from "./config";
import { BolivarRailError } from "./types";
import type {
  BolivarKeyContext,
  BolivarPaymentView,
  BolivarPayoutResult,
  BolivarPrefundingConditions,
  BolivarProviderStatus,
  BolivarQuote,
} from "./types";

/** The minimal `fetch` surface this client needs, so tests inject a stub. */
export type BolivarFetchResponse = {
  status: number;
  ok: boolean;
  text(): Promise<string>;
  headers?: { get(name: string): string | null };
};

export type BolivarFetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string },
) => Promise<BolivarFetchResponse>;

export type BolivarSuccess<T> = { ok: true; value: T };

export type BolivarFailure = {
  ok: false;
  errorCode:
    | "HOST_NOT_SANDBOX"
    | "LIVE_KEY_REFUSED"
    | "PILOT_NO_KEY"
    | "QUOTE_EXPIRED"
    | "AMOUNT_ABOVE_LIMIT"
    | "PROVIDER_REJECTED"
    | "PROVIDER_ERROR"
    | "NETWORK_UNCERTAIN";
  /** Stable provider code when there is one; never a free-text message. */
  providerCode: string | null;
  /** Short machine detail safe to render next to a Spanish sentence. */
  detail: string;
};

export type BolivarResult<T> = BolivarSuccess<T> | BolivarFailure;

const DEFAULT_HEADERS: Record<string, string> = {
  "content-type": "application/json",
  "bc-version": BC_API_VERSION,
};

function fail(
  errorCode: BolivarFailure["errorCode"],
  detail: string,
  providerCode: string | null = null,
): BolivarFailure {
  return { ok: false, errorCode, providerCode, detail };
}

/** Provider `error.code` → this lane's typed refusal. Stable strings, never text. */
function mapProviderError(code: string): BolivarFailure["errorCode"] {
  if (code === "quote_expired" || code === "quote_already_consumed") return "QUOTE_EXPIRED";
  if (code === "limit_exceeded") return "AMOUNT_ABOVE_LIMIT";
  return "PROVIDER_ERROR";
}

function readErrorEnvelope(body: unknown): { code: string } | null {
  if (typeof body !== "object" || body === null) return null;
  const error = (body as { error?: unknown }).error;
  if (typeof error !== "object" || error === null) return null;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" && code !== "" ? { code } : null;
}

export type CreateQuoteInput =
  /** Fix what the beneficiary receives (recommended by the provider). */
  | { deliver: { asset: "BS"; amount: number } }
  /** Fix what we spend, and name the asset delivered (a conversion quote). */
  | { spend: { asset: "USDC" | "USD"; amount: number }; deliver: { asset: "BS" } };

export type CreatePayoutInput = {
  quoteId: string;
  method: "pago_movil" | "transferencia";
  /** `strict` never silently switches instrument. */
  methodPolicy?: "preferred" | "strict";
  beneficiary: {
    fullName: string;
    nationalId: string;
    bankCode: string;
    phone?: string;
    asset?: "BS";
  };
  /** 3–30 chars. In the sandbox it also selects the outcome scenario. */
  reference?: string;
};

/**
 * Typed calls against the documented sandbox. It cannot be constructed without a
 * sandbox key and the sandbox host: both locks live in `config.ts` and are
 * re-checked here, because this is the object that actually holds the key.
 */
export class BolivarClient {
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly fetchImpl: BolivarFetchLike;

  constructor(config: BolivarConfig, fetchImpl?: BolivarFetchLike) {
    if (config.mode !== "sandbox" || config.apiKey === null) {
      throw new BolivarRailError("PILOT_NO_KEY", "the bolívar client needs a sandbox key");
    }
    this.baseUrl = assertSandboxBaseUrl(config.baseUrl);
    this.apiKey = config.apiKey;
    const scope = globalThis as { fetch?: BolivarFetchLike };
    const fallback = fetchImpl ?? scope.fetch;
    if (typeof fallback !== "function") {
      throw new BolivarRailError("NETWORK_UNCERTAIN", "no fetch implementation available");
    }
    this.fetchImpl = fallback;
  }

  /** The public tail of the URL, for the trail. Never includes the key. */
  get endpointHost(): string {
    return new URL(this.baseUrl).host;
  }

  private async request<T>(
    path: string,
    init: { method: "GET" | "POST"; body?: unknown; idempotencyKey?: string },
  ): Promise<BolivarResult<T>> {
    const headers: Record<string, string> = { ...DEFAULT_HEADERS, "x-api-key": this.apiKey };
    if (init.idempotencyKey !== undefined) headers["idempotency-key"] = init.idempotencyKey;

    let response: BolivarFetchResponse;
    try {
      response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method: init.method,
        headers,
        ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
      });
    } catch {
      // A transport failure is an uncertain outcome, never a retryable one.
      return fail("NETWORK_UNCERTAIN", `${init.method} ${path} did not answer`);
    }

    const raw = await response.text().catch(() => "");
    let parsed: unknown = null;
    if (raw !== "") {
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = null;
      }
    }

    if (!response.ok) {
      const envelope = readErrorEnvelope(parsed);
      if (envelope === null) {
        return fail("PROVIDER_ERROR", `${init.method} ${path} answered ${response.status}`);
      }
      return fail(mapProviderError(envelope.code), envelope.code, envelope.code);
    }

    if (parsed === null || typeof parsed !== "object") {
      return fail("PROVIDER_ERROR", `${init.method} ${path} answered an empty body`);
    }
    return { ok: true, value: parsed as T };
  }

  /**
   * POST /quotes. Free and repeatable, so the flow can always take a fresh one:
   * a quote is single-use and expires in about 60 seconds.
   */
  async createQuote(input: CreateQuoteInput): Promise<BolivarResult<BolivarQuote>> {
    return this.request<BolivarQuote>("/quotes", { method: "POST", body: input });
  }

  /**
   * POST /payouts. The only money-moving call, so the `Idempotency-Key` is a
   * required argument of the method rather than an option a caller can forget.
   */
  async createPayout(
    input: CreatePayoutInput,
    idempotencyKey: string,
  ): Promise<BolivarResult<BolivarPayoutResult>> {
    if (idempotencyKey.trim() === "") {
      throw new BolivarRailError("DUPLICATE_INTENT", "a payout needs an Idempotency-Key");
    }
    return this.request<BolivarPayoutResult>("/payouts", {
      method: "POST",
      body: input,
      idempotencyKey,
    });
  }

  /** GET /payments/{id}: the full state plus each transition. Never settles by itself. */
  async getPayment(paymentId: string): Promise<BolivarResult<BolivarPaymentView>> {
    return this.request<BolivarPaymentView>(`/payments/${encodeURIComponent(paymentId)}`, {
      method: "GET",
    });
  }

  /**
   * POST /test-helpers/payments/{id}/resolve — sandbox only, documented for an
   * sk_test_ key of a test account. It is the second legitimate settlement
   * source of this pilot, next to the signed webhook.
   */
  async resolveTestPayment(
    paymentId: string,
    outcome: "settled" | "failed" | "returned",
  ): Promise<BolivarResult<BolivarPayoutResult>> {
    return this.request<BolivarPayoutResult>(
      `/test-helpers/payments/${encodeURIComponent(paymentId)}/resolve`,
      { method: "POST", body: { outcome } },
    );
  }

  /** GET /prefondeos/condiciones: the sandbox test balance, the rate and the floor. */
  async prefundingConditions(): Promise<BolivarResult<BolivarPrefundingConditions>> {
    return this.request<BolivarPrefundingConditions>("/prefondeos/condiciones", { method: "GET" });
  }

  /** GET /tenant/me: confirms the key's mode and scopes. No scope required. */
  async keyContext(): Promise<BolivarResult<BolivarKeyContext>> {
    return this.request<BolivarKeyContext>("/tenant/me", { method: "GET" });
  }
}

/**
 * Narrow a provider status to the one thing an intent may record. Kept explicit so
 * a new provider status cannot silently become a settlement: anything unknown
 * reads as `submitted`, which is the documented usual outcome.
 */
export function readProviderStatus(value: unknown): BolivarProviderStatus | null {
  if (typeof value !== "string") return null;
  const known: BolivarProviderStatus[] = [
    "created",
    "pending",
    "submitted",
    "unknown",
    "settled",
    "failed",
    "returned",
    "reversed",
  ];
  return (known as string[]).includes(value) ? (value as BolivarProviderStatus) : null;
}
