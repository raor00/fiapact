/**
 * Webhook verification and event reading (spec 014 §3).
 *
 * Everything below is the provider's own published recipe
 * (<https://bolivarconnect.com/docs/referencia/webhooks/>), not an invention:
 *
 *   POST /webhooks/dispersion HTTP/1.1
 *   content-type: application/json
 *   x-signature:        sha256=<HMAC-SHA256(whsec, "<x-timestamp>.<cuerpo crudo>")>
 *   x-timestamp:        1785270095123
 *   x-event-type:       payment.settled
 *   x-event-id:         40545
 *   x-delivery-attempt: 1
 *
 *   - the HMAC is over the **raw bytes** of the body: "Si parseas el JSON y lo
 *     reserializas para calcular el HMAC, el hash no va a coincidir";
 *   - hexadecimal, compared in constant time (`timingSafeEqual`), never `===`;
 *   - anti-replay window ±5 minutes, applied by the receiver;
 *   - delivery is at-least-once: "Deduplica por id";
 *   - events: `payment.settled`, `payment.failed`, `payment.reversed`;
 *   - body: `{id, eventType, attempt, payload{paymentId, …}}`, and
 *     `payload.reason` on a failure.
 *
 * Because delivery is at-least-once, a valid signature is not enough: the caller
 * also deduplicates by event id before touching an intent.
 */

import { createHmac, timingSafeEqual } from "node:crypto";

import type { BolivarErrorCode } from "./types";

/** The documented replay window, in milliseconds (±5 min). */
export const WEBHOOK_TOLERANCE_MS = 300_000;

export type WebhookVerification =
  | { ok: true }
  | { ok: false; errorCode: Extract<BolivarErrorCode, "WEBHOOK_INVALID_SIGNATURE" | "WEBHOOK_STALE_TIMESTAMP">; detail: string };

export type VerifyWebhookInput = {
  /** `BOLIVAR_CONNECT_WEBHOOK_SECRET`. A missing secret never verifies. */
  secret: string | null;
  /** `x-signature`, with or without the `sha256=` prefix. */
  signature: string | null;
  /** `x-timestamp`, milliseconds since the epoch, as the provider sends it. */
  timestamp: string | null;
  /** The exact bytes received, decoded as UTF-8. Never a re-serialised object. */
  rawBody: string;
  /** Injected clock, so the test is not time-dependent. */
  nowMs: number;
  toleranceMs?: number;
};

/** The expected hex digest for one delivery. Exported for the receiver's own logs. */
export function expectedSignature(secret: string, timestamp: string, rawBody: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
}

function normalizeSignature(signature: string): string {
  return signature.trim().replace(/^sha256=/i, "");
}

/** Constant-time hex comparison that also refuses a length mismatch. */
function hexMatches(expectedHex: string, receivedHex: string): boolean {
  if (!/^[0-9a-f]+$/i.test(receivedHex)) return false;
  const expected = Buffer.from(expectedHex, "hex");
  const received = Buffer.from(receivedHex, "hex");
  if (expected.length === 0 || expected.length !== received.length) return false;
  return timingSafeEqual(expected, received);
}

/**
 * Verify freshness first, then the signature — the provider's own receiver rules
 * — so a stale replay never reaches the HMAC and a missing header is a rejection
 * rather than an exception.
 */
export function verifyWebhookSignature(input: VerifyWebhookInput): WebhookVerification {
  const { secret, signature, timestamp, rawBody, nowMs } = input;
  const toleranceMs = input.toleranceMs ?? WEBHOOK_TOLERANCE_MS;

  if (secret === null || secret.trim() === "") {
    return {
      ok: false,
      errorCode: "WEBHOOK_INVALID_SIGNATURE",
      detail: "no webhook secret configured",
    };
  }
  if (signature === null || signature.trim() === "") {
    return { ok: false, errorCode: "WEBHOOK_INVALID_SIGNATURE", detail: "missing x-signature" };
  }
  if (timestamp === null || !/^\d+$/.test(timestamp.trim())) {
    return { ok: false, errorCode: "WEBHOOK_INVALID_SIGNATURE", detail: "missing x-timestamp" };
  }

  const sentAt = Number(timestamp.trim());
  if (!Number.isFinite(sentAt) || Math.abs(nowMs - sentAt) > toleranceMs) {
    return {
      ok: false,
      errorCode: "WEBHOOK_STALE_TIMESTAMP",
      detail: "delivery outside the ±5 minute replay window",
    };
  }

  const expected = expectedSignature(secret, timestamp.trim(), rawBody);
  if (!hexMatches(expected, normalizeSignature(signature))) {
    return { ok: false, errorCode: "WEBHOOK_INVALID_SIGNATURE", detail: "signature mismatch" };
  }
  return { ok: true };
}

/** The documented event types of a payout, and nothing else. */
export const PAYOUT_EVENT_TYPES = ["payment.settled", "payment.failed", "payment.reversed"] as const;

export type PayoutEventType = (typeof PAYOUT_EVENT_TYPES)[number];

export type BolivarPayoutEvent = {
  /** Delivery id: the dedupe key. `x-event-id` is the header twin. */
  id: string;
  eventType: PayoutEventType;
  paymentId: string;
  /** Only `payment.settled` and captured amounts carry it. */
  bankReference: string | null;
  /** `payment.failed` / `payment.reversed` carry the provider's stable reason. */
  reason: string | null;
  attempt: number | null;
};

function readString(source: Record<string, unknown>, key: string): string | null {
  const value = source[key];
  return typeof value === "string" && value !== "" ? value : null;
}

/**
 * Read one delivery. Returns null when the body is not a payout event this lane
 * can act on, which the route acknowledges with 200 and ignores: retrying a body
 * we cannot read would only repeat the same failure.
 */
export function readPayoutEvent(parsed: unknown): BolivarPayoutEvent | null {
  if (typeof parsed !== "object" || parsed === null) return null;
  const body = parsed as Record<string, unknown>;
  const id = readString(body, "id");
  const eventType = readString(body, "eventType");
  if (id === null || eventType === null) return null;
  if (!(PAYOUT_EVENT_TYPES as readonly string[]).includes(eventType)) return null;

  const payload =
    typeof body.payload === "object" && body.payload !== null
      ? (body.payload as Record<string, unknown>)
      : null;
  if (payload === null) return null;
  const paymentId = readString(payload, "paymentId");
  if (paymentId === null) return null;

  const attemptValue = body.attempt;
  return {
    id,
    eventType: eventType as PayoutEventType,
    paymentId,
    bankReference: readString(payload, "bankReference"),
    reason: readString(payload, "reason"),
    attempt: typeof attemptValue === "number" && Number.isSafeInteger(attemptValue) ? attemptValue : null,
  };
}

/**
 * What one event means for an intent. `payment.reversed` is a return from the
 * receiving institution after a settlement, so the bolívares came back: the intent
 * ends `failed` with the
 * provider's reason, never `settled`.
 */
export function eventOutcome(event: BolivarPayoutEvent): {
  state: "settled" | "failed";
  reason: string | null;
} {
  if (event.eventType === "payment.settled") return { state: "settled", reason: null };
  if (event.eventType === "payment.reversed") {
    return { state: "failed", reason: event.reason ?? "payment_reversed" };
  }
  return { state: "failed", reason: event.reason ?? "payment_failed" };
}
