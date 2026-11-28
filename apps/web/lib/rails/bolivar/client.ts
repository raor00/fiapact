/**
 * Bolívar Connect client for the supplier payout lane (spec 014 §3, 014a).
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * DOCUMENTED API FACTS USED BY THIS LANE — public pages, read 2026-11-28.
 * Field names live only in `wire.ts`; this file speaks the app's own vocabulary.
 *
 * 1. Sandbox host and prefix
 *    "En QA (https://qa.bolivarconnect.com) y con la key sk_test_ de tu cuenta de
 *    pruebas (environment: "sandbox" en GET /v1/tenant/me)".
 *    <https://bolivarconnect.com/docs/empezar/entorno-de-pruebas/>
 *    The marketing page prints "Simulation · sandbox qa.bolivarconnect.com/v1"
 *    <https://bolivarconnect.com/en>
 *    ⇒ BASE = https://qa.bolivarconnect.com/v1
 *
 * 2. Authentication and version
 *    "Manda tu API key en el header x-api-key"
 *    <https://bolivarconnect.com/docs/referencia/autenticacion/>
 *    "Versión 2026-11-03 … prueba con el header BC-Version: 2026-11-03"
 *    <https://bolivarconnect.com/docs/api/>
 *
 * 3. Provider identity: "Bolívar Connect es una plataforma de orquestación de pagos
 *    operada por Coco." <https://bolivarconnect.com/docs/seguridad/> — the same
 *    company as the customer-side rail of spec 008, not a second independent vendor.
 *
 * 4. Idempotency: "Toda operación que mueve dinero acepta —y debe llevar—
 *    Idempotency-Key", fingerprint = method + path + serialized body, 24 h, same
 *    key + same body replays the original answer, same key + different body is
 *    409 idempotency_key_reused.
 *    <https://bolivarconnect.com/docs/referencia/idempotencia/>
 *
 * 5. Quote — POST /quotes (free, single use, TTL ≈ 60 s; reuse 409
 *    quote_already_consumed, expiry 422 quote_expired). Fix ONE side: `deliver`
 *    (recommended) or `spend` + `deliver.asset`. Request amounts are JSON integers
 *    ≥ 100; response amounts are JSON strings; BS and USD have 2 decimals, USDC 6.
 *    <https://bolivarconnect.com/docs/api/operations/create-quote/>
 *    <https://bolivarconnect.com/docs/referencia/importes/>
 *
 * 6. Payout — POST /payouts with Idempotency-Key. Body: `quoteId`, `method`,
 *    `methodPolicy`, `beneficiaryId` or inline `beneficiary`, optional `reference`
 *    (3–30 chars), optional `sender`. Response 201 status: created | pending |
 *    submitted | unknown | settled | failed | returned | reversed; `reason` (a
 *    taxonomy that is NOT `error.code`) only on `failed`. `submitted` is the usual
 *    outcome; `unknown` is never retried; the response echoes the raw beneficiary,
 *    which this lane drops.
 *    <https://bolivarconnect.com/docs/api/operations/create-payout/>
 *
 * 7. Status — GET /payments/{id}: the payment plus its transition `events`.
 *    <https://bolivarconnect.com/docs/api/operations/get-payment/>
 *
 * 8. Key context and capabilities — GET /tenant/me (mode test|live, environment,
 *    scopes; no scope required) and GET /tenant/capabilities (`funding.model`, e.g.
 *    `own_account` vs `rate_locked_prefunding`).
 *    <https://bolivarconnect.com/docs/api/operations/get-key-context/>
 *    <https://bolivarconnect.com/docs/api/operations/get-capabilities/>
 *
 * 9. Sandbox helpers, only for an sk_test_ key of a test account (403
 *    test_account_required otherwise, 404 in production): POST /test-helpers/seed
 *    and POST /test-helpers/payments/{id}/resolve with
 *    `{"outcome":"settled"|"failed"|"returned"}`, which fires the outcome webhook.
 *    The payout `reference` selects the scenario: TEST:SETTLED | TEST:SUBMITTED |
 *    TEST:UNKNOWN | TEST:TIMEOUT_AFTER_SUBMIT.
 *    <https://bolivarconnect.com/docs/empezar/entorno-de-pruebas/>
 *
 * 10. Prefunding conditions — GET /prefondeos/condiciones: `red`/`direccion` are
 *    null in a test account, `simulado: true`, `prefondeoPruebas` is the prefunded
 *    Bs test balance, `tasaIndicativa`/`tasa` are Bs per 1 reference token (8
 *    decimals), `minimoUsdt` (micro-token) is the live floor. It answers 422
 *    tenant_sin_prefondeo_con_tasa unless the tenant has a rate-locked prefund, so
 *    it is read as best effort.
 *    <https://bolivarconnect.com/docs/api/operations/condiciones-del-prefondeo/>
 *
 * 11. Webhook: `x-signature: sha256=<hex HMAC-SHA256(whsec, "<x-timestamp>.<raw
 *    body>")>`, `x-timestamp` in unix ms, ±5 min anti-replay applied by the
 *    receiver, at-least-once delivery, dedupe by `id`, `x-event-type: webhook.test`
 *    for the `POST /v1/tenant/webhook/test` probe.
 *    <https://bolivarconnect.com/docs/referencia/webhooks/>
 *
 * 12. Funding networks (refutation B-08). Documented programmatic crypto prefunding
 *    is the reference token on TRC20/TRON or an EVM network (ERC20, BEP20, Polygon…)
 *    from self-custody source wallets approved by the provider:
 *    <https://bolivarconnect.com/docs/api/operations/registrar-wallet-origen/>
 *    On-chain USDC deposit networks are NOT documented, and Solana appears nowhere
 *    in the public documentation (the prefunding flow lowercases transaction hashes,
 *    which is incompatible with case-sensitive Base58 signatures). The real bridge
 *    from the Solana custody to this provider is therefore out of scope and stays
 *    `no verificado` here — never claimed, never coded as if it existed.
 *
 * NOT documented, therefore never invented: a Solana rail, an on-chain USDC deposit
 * network, a delivery-fee schedule, or anything about the exchange house beyond the
 * provider's own self-attestation (entity documents are NDA-gated).
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { BC_API_VERSION, assertSandboxBaseUrl, type BolivarConfig } from "./config";
import { BolivarRailError } from "./types";
import type { PilotBeneficiaryInput, PilotSenderInput } from "./beneficiary";
import {
  payoutFromWire,
  payoutWire,
  quoteFromWire,
  quoteWireForDeliverBs,
  quoteWireForSpendUsdcBaseUnits,
} from "./wire";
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
  | { deliverBsMinor: number }
  | { spendUsdcBaseUnits: string };

export type CreatePayoutInput = {
  quoteId: string;
  beneficiary: PilotBeneficiaryInput;
  sender: PilotSenderInput;
  /** 3–30 chars. In the sandbox it also selects the outcome scenario. */
  reference: string;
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
  /** Cached `GET /tenant/me`, so a payout never re-probes the key per action. */
  private keyContextCache: BolivarKeyContext | null = null;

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
    init: { method: "GET" | "POST" | "PUT"; body?: unknown; idempotencyKey?: string },
    parse: (raw: unknown) => T | null,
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

    const value = parse(parsed);
    if (value === null) {
      return fail("PROVIDER_ERROR", `${init.method} ${path} answered an unexpected body`);
    }
    return { ok: true, value };
  }

  /**
   * POST /quotes. Free and repeatable, so the flow can always take a fresh one:
   * a quote is single-use and expires in about 60 seconds.
   */
  async createQuote(input: CreateQuoteInput): Promise<BolivarResult<BolivarQuote>> {
    const body = "deliverBsMinor" in input
      ? quoteWireForDeliverBs(input.deliverBsMinor)
      : quoteWireForSpendUsdcBaseUnits(input.spendUsdcBaseUnits);
    return this.request("/quotes", { method: "POST", body }, quoteFromWire);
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
    return this.request(
      "/payouts",
      { method: "POST", body: payoutWire(input), idempotencyKey },
      payoutFromWire,
    );
  }

  /** GET /payments/{id}: the full state plus each transition. Never settles by itself. */
  async getPayment(paymentId: string): Promise<BolivarResult<BolivarPaymentView>> {
    return this.request(`/payments/${encodeURIComponent(paymentId)}`, { method: "GET" }, payoutFromWire);
  }

  /**
   * POST /test-helpers/payments/{id}/resolve — sandbox only, documented for an
   * sk_test_ key of a test account. It is the second legitimate settlement source
   * of this pilot, next to the signed webhook.
   */
  async resolveTestPayment(
    paymentId: string,
    outcome: "settled" | "failed" | "returned",
  ): Promise<BolivarResult<BolivarPayoutResult>> {
    return this.request(
      `/test-helpers/payments/${encodeURIComponent(paymentId)}/resolve`,
      { method: "POST", body: { outcome } },
      payoutFromWire,
    );
  }

  /** GET /prefondeos/condiciones: the sandbox test balance, the rate and the floor. */
  async prefundingConditions(): Promise<BolivarResult<BolivarPrefundingConditions>> {
    return this.request("/prefondeos/condiciones", { method: "GET" }, (raw) =>
      typeof raw === "object" && raw !== null ? (raw as BolivarPrefundingConditions) : null,
    );
  }

  /** GET /tenant/me: confirms the key's mode and scopes. No scope required. */
  async keyContext(): Promise<BolivarResult<BolivarKeyContext>> {
    if (this.keyContextCache !== null) return { ok: true, value: this.keyContextCache };
    const result = await this.request("/tenant/me", { method: "GET" }, (raw) => {
      if (typeof raw !== "object" || raw === null) return null;
      const body = raw as Record<string, unknown>;
      if (typeof body.tenantId !== "string") return null;
      if (body.mode !== "test" && body.mode !== "live") return null;
      return {
        tenantId: body.tenantId,
        mode: body.mode,
        ...(body.environment === "sandbox" || body.environment === "production"
          ? { environment: body.environment }
          : {}),
        scopes: Array.isArray(body.scopes) ? body.scopes.filter((scope) => typeof scope === "string") : [],
      } as BolivarKeyContext;
    });
    if (result.ok) this.keyContextCache = result.value;
    return result;
  }

  /**
   * GET /tenant/capabilities: the funding model decides which quote shape is legal
   * (`rate_locked_prefunding` refuses a conversion quote, refutation B-03 #5).
   * Best effort: a tenant without the capability still quotes.
   */
  async capabilities(): Promise<BolivarResult<{ fundingModel: string | null }>> {
    return this.request("/tenant/capabilities", { method: "GET" }, (raw) => {
      if (typeof raw !== "object" || raw === null) return null;
      const funding = (raw as Record<string, unknown>).funding;
      const model =
        typeof funding === "object" && funding !== null
          ? (funding as Record<string, unknown>).model
          : null;
      return { fundingModel: typeof model === "string" ? model : null };
    });
  }
}

/**
 * Narrow a provider status to the one thing an intent may record. Kept explicit so
 * a new provider status cannot silently become a settlement.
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
