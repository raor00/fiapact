/**
 * The HTTP seam of the bolívar lane (spec 014 §3), kept out of `route.ts`.
 *
 * Route files are three lines of Next glue; the decisions live here so a test can
 * call them with a plain string body and read a plain `{status, body}` back. That
 * is how the acceptance criteria of spec 014 §6 are observed: a bad HMAC answers
 * 401, a good one settles the intent, and pilot mode never touches the network.
 *
 * Security posture:
 *  - the webhook body is verified **before** it is parsed (the HMAC is over the raw
 *    bytes, so parsing first would already be too late);
 *  - any body over 16 KB is refused without being read into the flow;
 *  - no response ever echoes the API key, the webhook secret, a raw phone or a raw
 *    document; the intent is masked at creation.
 */

import type { BolivarConfig } from "./config";
import type { OrderLookup } from "./order-verification";
import { runPayoutAction, type PayoutActionInput, type PayoutFlowResult } from "./flow";
import { applyPayoutEvent, type BolivarIntentStore } from "./intents";
import type { BolivarClient } from "./client";
import {
  eventOutcome,
  readPayoutEvent,
  verifyWebhookSignature,
  type BolivarPayoutEvent,
} from "./webhook";
import { ERROR_COPY } from "./copy";
import type { BolivarErrorCode } from "./types";

/** 16 KB is far more than any documented payload and stops a body-flood early. */
export const MAX_BODY_BYTES = 16 * 1024;

export type BolivarHttpDeps = {
  config: BolivarConfig;
  store: BolivarIntentStore;
  /**
   * Server-side order/supplier source. The route passes the chain adapter, so the
   * amount and the state come from the program and never from the request body
   * (refutation B-05).
   */
  orderLookup?: OrderLookup;
  clientFor?: (config: BolivarConfig) => BolivarClient;
  /** Injected clock for the replay window and the intent timestamps. */
  nowMs?: () => number;
};

export type BolivarHttpResult = { status: number; body: Record<string, unknown> };

function errorBody(errorCode: BolivarErrorCode, detail: string): Record<string, unknown> {
  return { ok: false, errorCode, detail, message: ERROR_COPY[errorCode] };
}

function dataSource(config: BolivarConfig): "piloto" | "sandbox" {
  return config.mode;
}

/**
 * POST /api/bolivar/payout — one action per request. The card calls it four times
 * over the life of a payout, and each call returns the whole intent.
 */
export async function handlePayoutRequest(
  rawBody: string,
  deps: BolivarHttpDeps,
): Promise<BolivarHttpResult> {
  if (rawBody.length > MAX_BODY_BYTES) {
    return { status: 413, body: errorBody("PROVIDER_ERROR", "body too large") };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return { status: 400, body: errorBody("ORDER_REF_REQUIRED", "body is not JSON") };
  }
  if (typeof parsed !== "object" || parsed === null) {
    return { status: 400, body: errorBody("ORDER_REF_REQUIRED", "body is not an object") };
  }

  const body = parsed as Record<string, unknown>;
  const action = body.action;
  if (action !== "quote" && action !== "payout" && action !== "status" && action !== "sandbox-resolve") {
    return { status: 400, body: errorBody("ORDER_REF_REQUIRED", "unknown action") };
  }

  const nowMs = (deps.nowMs ?? (() => Date.now()))();
  // Only the action and the order reference are read from the body. An amount, an
  // order state or a destination in the request is ignored by construction.
  const input: PayoutActionInput = {
    action,
    orderRef: typeof body.orderRef === "string" ? body.orderRef : "",
  };

  const result: PayoutFlowResult = await runPayoutAction(input, {
    config: deps.config,
    store: deps.store,
    ...(deps.orderLookup === undefined ? {} : { orderLookup: deps.orderLookup }),
    ...(deps.clientFor === undefined ? {} : { clientFor: deps.clientFor }),
    nowUnix: () => Math.floor(nowMs / 1000),
  });

  const mode = dataSource(deps.config);
  const warnings = deps.config.warnings;

  if (!result.ok) {
    return {
      status: 200,
      body: {
        ok: false,
        mode,
        errorCode: result.errorCode,
        detail: result.detail,
        message: ERROR_COPY[result.errorCode],
        notes: result.notes,
        warnings,
        intent: result.intent,
      },
    };
  }

  return {
    status: 200,
    body: { ok: true, mode, intent: result.intent, notes: result.notes, warnings },
  };
}

/**
 * POST /api/bolivar/webhook — the provider's delivery, verified and applied.
 *
 * 401 for anything that is not a fresh, correctly signed delivery (including a
 * missing secret: an unverifiable body is a body we do not trust). 200 for a valid
 * delivery we cannot act on — retrying it would only repeat the same refusal.
 */
export async function handleWebhookDelivery(
  input: { rawBody: string; headers: Record<string, string | null> },
  deps: BolivarHttpDeps,
): Promise<BolivarHttpResult> {
  const nowMs = (deps.nowMs ?? (() => Date.now()))();

  const verification = verifyWebhookSignature({
    secret: deps.config.webhookSecret,
    signature: input.headers["x-signature"] ?? null,
    timestamp: input.headers["x-timestamp"] ?? null,
    rawBody: input.rawBody,
    nowMs,
  });
  if (!verification.ok) {
    return { status: 401, body: errorBody(verification.errorCode, verification.detail) };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(input.rawBody);
  } catch {
    return { status: 400, body: errorBody("WEBHOOK_INVALID_SIGNATURE", "body is not JSON") };
  }

  const event: BolivarPayoutEvent | null = readPayoutEvent(parsed);
  if (event === null) {
    return { status: 200, body: { ok: true, applied: false, reason: "ignored event type" } };
  }

  const intent = deps.store.findByPaymentId(event.paymentId);
  if (intent === null) {
    return { status: 200, body: { ok: true, applied: false, reason: "unknown payment" } };
  }

  const outcome = eventOutcome(event);
  const applied = applyPayoutEvent(intent, event, Math.floor(nowMs / 1000));
  if (!applied.applied) {
    // At-least-once delivery: a replay, a stale state, or an event for another leg.
    return { status: 200, body: { ok: true, applied: false, reason: "already applied" } };
  }
  deps.store.put(applied.intent);
  return {
    status: 200,
    body: { ok: true, applied: true, state: applied.intent.state, expected: outcome.state },
  };
}
