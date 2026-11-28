import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";

import { maskBeneficiary, PILOT_PAYOUT_BENEFICIARY } from "../beneficiary";
import { BolivarClient } from "../client";
import { handlePayoutRequest, handleWebhookDelivery } from "../http";
import { applyQuote, applyPayoutResult, createIntent, createMemoryIntentStore } from "../intents";
import { WEBHOOK_TOLERANCE_MS, readPayoutEvent, verifyWebhookSignature } from "../webhook";
import type { BolivarPayoutIntent } from "../types";
import type { OrderLookup } from "../order-verification";
import {
  PLACEHOLDER_WEBHOOK_SECRET,
  capabilitiesBody,
  conditionsBody,
  createFakeFetch,
  keyContextBody,
  payoutBody,
  pilotConfig,
  quoteBody,
  sandboxConfig,
} from "./fixtures";

const NOW_MS = 1_764_374_400_000;
const PAYMENT_ID = "89920401-26da-4f69-b57d-bc20e0366ce2";

/** An intent that already reached `submitted`, built through the real transitions. */
function submittedIntent(): BolivarPayoutIntent {
  const base = createIntent({
    orderRef: "PO-1042",
    usdBaseUnits: "10000000",
    mode: "sandbox",
    beneficiary: maskBeneficiary(PILOT_PAYOUT_BENEFICIARY),
    nowUnix: Math.floor(NOW_MS / 1000),
  });
  const quoted = applyQuote(base, quoteBody() as never, Math.floor(NOW_MS / 1000));
  return applyPayoutResult(quoted, payoutBody() as never, Math.floor(NOW_MS / 1000));
}

/** The server-side truth used by the routed tests. */
function verifiedLookup(): OrderLookup {
  return async (orderRef) =>
    orderRef === "PO-1042-1"
      ? {
          orderRef,
          state: "Released",
          releasedBaseUnits: "80000000",
          supplier: {
            label: "Distribuidora Aurora",
            status: "active",
            kybVerified: true,
            verificationExpiresAtUnix: Math.floor(NOW_MS / 1000) + 86_400,
          },
        }
      : null;
}

function signed(rawBody: string, timestamp: number, secret = PLACEHOLDER_WEBHOOK_SECRET): Record<string, string> {
  const signature = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
  return {
    "x-signature": `sha256=${signature}`,
    "x-timestamp": String(timestamp),
    "x-event-type": "payment.settled",
    "x-event-id": "40545",
    "x-delivery-attempt": "1",
  };
}

function eventBody(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    id: "40545",
    eventType: "payment.settled",
    attempt: 1,
    payload: {
      paymentId: PAYMENT_ID,
      asset: "BS",
      amount: "378100",
      bankReference: "SIM-0123456789ab",
      method: "pago_movil",
    },
    ...overrides,
  });
}

test("a correct HMAC settles the intent and names the webhook as the source", async () => {
  const store = createMemoryIntentStore([submittedIntent()]);
  const rawBody = eventBody();

  const result = await handleWebhookDelivery(
    { rawBody, headers: signed(rawBody, NOW_MS) },
    { config: sandboxConfig(), store, nowMs: () => NOW_MS },
  );

  assert.equal(result.status, 200);
  assert.equal(result.body.applied, true);
  const settled = store.get("PO-1042");
  assert.equal(settled?.state, "settled");
  assert.equal(settled?.settlementSource, "webhook");
  assert.equal(settled?.institutionReference, "SIM-0123456789ab");
  assert.deepEqual(settled?.appliedEventIds, ["40545"]);
});

test("a bad HMAC is a 401 and changes nothing", async () => {
  const store = createMemoryIntentStore([submittedIntent()]);
  const rawBody = eventBody();
  const headers = signed(rawBody, NOW_MS);
  headers["x-signature"] = `sha256=${"0".repeat(64)}`;

  const result = await handleWebhookDelivery(
    { rawBody, headers },
    { config: sandboxConfig(), store, nowMs: () => NOW_MS },
  );

  assert.equal(result.status, 401);
  assert.equal(result.body.errorCode, "WEBHOOK_INVALID_SIGNATURE");
  assert.equal(store.get("PO-1042")?.state, "submitted");
});

test("an unsigned delivery and an unreadable one are refused", async () => {
  const store = createMemoryIntentStore([submittedIntent()]);
  const rawBody = eventBody();

  const unsigned = await handleWebhookDelivery(
    { rawBody, headers: {} },
    { config: sandboxConfig(), store, nowMs: () => NOW_MS },
  );
  assert.equal(unsigned.status, 401);
  assert.equal(unsigned.body.errorCode, "WEBHOOK_INVALID_SIGNATURE");

  // A signature computed over a re-serialised body (the documented trap) fails.
  const tampered = `${rawBody} `;
  const reserialised = await handleWebhookDelivery(
    { rawBody: tampered, headers: signed(rawBody, NOW_MS) },
    { config: sandboxConfig(), store, nowMs: () => NOW_MS },
  );
  assert.equal(reserialised.status, 401);
});

test("no webhook secret means no trust", async () => {
  const store = createMemoryIntentStore([submittedIntent()]);
  const rawBody = eventBody();

  const result = await handleWebhookDelivery(
    { rawBody, headers: signed(rawBody, NOW_MS) },
    { config: sandboxConfig({ webhookSecret: null }), store, nowMs: () => NOW_MS },
  );

  assert.equal(result.status, 401);
  assert.equal(store.get("PO-1042")?.state, "submitted");
});

test("a delivery outside the ±5 minute window is refused before the body is read", async () => {
  const store = createMemoryIntentStore([submittedIntent()]);
  const rawBody = eventBody();
  const staleTs = NOW_MS - WEBHOOK_TOLERANCE_MS - 1_000;

  const result = await handleWebhookDelivery(
    { rawBody, headers: signed(rawBody, staleTs) },
    { config: sandboxConfig(), store, nowMs: () => NOW_MS },
  );

  assert.equal(result.status, 401);
  assert.equal(result.body.errorCode, "WEBHOOK_STALE_TIMESTAMP");
  assert.equal(store.get("PO-1042")?.state, "submitted");

  const verification = verifyWebhookSignature({
    secret: PLACEHOLDER_WEBHOOK_SECRET,
    signature: `sha256=${createHmac("sha256", PLACEHOLDER_WEBHOOK_SECRET).update(`${staleTs}.${rawBody}`).digest("hex")}`,
    timestamp: String(staleTs),
    rawBody,
    nowMs: NOW_MS,
  });
  assert.equal(verification.ok, false);
});

test("at-least-once delivery is deduplicated by event id", async () => {
  const store = createMemoryIntentStore([submittedIntent()]);
  const rawBody = eventBody();
  const headers = signed(rawBody, NOW_MS);

  const first = await handleWebhookDelivery({ rawBody, headers }, { config: sandboxConfig(), store, nowMs: () => NOW_MS });
  const second = await handleWebhookDelivery({ rawBody, headers }, { config: sandboxConfig(), store, nowMs: () => NOW_MS });

  assert.equal(first.body.applied, true);
  assert.equal(second.status, 200);
  assert.equal(second.body.applied, false);
  assert.deepEqual(store.get("PO-1042")?.appliedEventIds, ["40545"]);
});

test("a failure event ends the intent as failed with the provider's reason", async () => {
  const store = createMemoryIntentStore([submittedIntent()]);
  const rawBody = eventBody({
    id: "40546",
    eventType: "payment.failed",
    payload: { paymentId: PAYMENT_ID, reason: "beneficiary_mismatch" },
  });

  const result = await handleWebhookDelivery(
    { rawBody, headers: signed(rawBody, NOW_MS) },
    { config: sandboxConfig(), store, nowMs: () => NOW_MS },
  );

  assert.equal(result.status, 200);
  assert.equal(result.body.applied, true);
  const failed = store.get("PO-1042");
  assert.equal(failed?.state, "failed");
  assert.equal(failed?.providerReason, "beneficiary_mismatch");
  assert.equal(failed?.settlementSource, null);
});

test("a reversal is its own state, never a settlement", async () => {
  const store = createMemoryIntentStore([submittedIntent()]);
  const rawBody = eventBody({
    id: "40547",
    eventType: "payment.reversed",
    payload: { paymentId: PAYMENT_ID, reason: "bank_returned" },
  });

  await handleWebhookDelivery(
    { rawBody, headers: signed(rawBody, NOW_MS) },
    { config: sandboxConfig(), store, nowMs: () => NOW_MS },
  );

  const intent = store.get("PO-1042");
  assert.equal(intent?.state, "reversed");
  assert.equal(intent?.providerReason, "bank_returned");
  assert.equal(intent?.settlementSource, null);
});

test("an unknown payment and an unrelated event are acknowledged without changes", async () => {
  const store = createMemoryIntentStore([submittedIntent()]);

  const unknownRaw = eventBody({ id: "1", payload: { paymentId: "not-ours" } });
  const unknown = await handleWebhookDelivery(
    { rawBody: unknownRaw, headers: signed(unknownRaw, NOW_MS) },
    { config: sandboxConfig(), store, nowMs: () => NOW_MS },
  );
  assert.equal(unknown.status, 200);
  assert.equal(unknown.body.applied, false);

  const otherRaw = eventBody({ id: "2", eventType: "payment.refunded" });
  const other = await handleWebhookDelivery(
    { rawBody: otherRaw, headers: signed(otherRaw, NOW_MS) },
    { config: sandboxConfig(), store, nowMs: () => NOW_MS },
  );
  assert.equal(other.status, 200);
  assert.equal(other.body.applied, false);
  assert.equal(store.get("PO-1042")?.state, "submitted");

  assert.equal(readPayoutEvent(JSON.parse(otherRaw)), null);
});

test("the payout route answers pilot mode without any network call", async () => {
  const store = createMemoryIntentStore();
  const forbidden = createFakeFetch(() => {
    throw new Error("pilot mode must not call the provider");
  });

  const result = await handlePayoutRequest(
    JSON.stringify({ action: "quote", orderRef: "PO-1042" }),
    {
      config: pilotConfig(),
      store,
      clientFor: () => {
        throw new Error("pilot mode must not build a client");
      },
      nowMs: () => NOW_MS,
    },
  );

  assert.equal(result.status, 200);
  assert.equal(result.body.ok, true);
  assert.equal(result.body.mode, "piloto");
  assert.equal((result.body.intent as BolivarPayoutIntent).state, "piloto");
  assert.equal(forbidden.calls.length, 0);
});

test("the payout route refuses a malformed request and an unknown action", async () => {
  const store = createMemoryIntentStore();
  const deps = { config: sandboxConfig(), store, nowMs: () => NOW_MS };

  const notJson = await handlePayoutRequest("not json", deps);
  assert.equal(notJson.status, 400);

  const unknownAction = await handlePayoutRequest(JSON.stringify({ action: "drain", orderRef: "PO-1" }), deps);
  assert.equal(unknownAction.status, 400);

  const noOrder = await handlePayoutRequest(JSON.stringify({ action: "quote" }), deps);
  assert.equal(noOrder.status, 200);
  assert.equal(noOrder.body.ok, false);
  assert.equal(noOrder.body.errorCode, "ORDER_REF_REQUIRED");
});

test("the route quotes through the real client, and a forged body buys nothing", async () => {
  const store = createMemoryIntentStore();
  const { fetchImpl, calls } = createFakeFetch((call) => {
    if (call.url.endsWith("/tenant/me")) return { status: 200, body: keyContextBody() };
    if (call.url.endsWith("/tenant/capabilities")) return { status: 200, body: capabilitiesBody() };
    if (call.url.endsWith("/prefondeos/condiciones")) return { status: 200, body: conditionsBody() };
    if (call.url.endsWith("/quotes")) return { status: 201, body: quoteBody() };
    throw new Error(`unexpected path ${call.url}`);
  });

  // The attacker-shaped body: a claimed released state and a claimed amount that is
  // four orders of magnitude smaller than the verified one.
  const result = await handlePayoutRequest(
    JSON.stringify({
      action: "quote",
      orderRef: "PO-1042-1",
      orderState: "Released",
      usdBaseUnits: "1",
      beneficiary: { fullName: "Atacante", nationalId: "V99999999", bankCode: "0102" },
    }),
    {
      config: sandboxConfig(),
      store,
      orderLookup: verifiedLookup(),
      clientFor: (config) => new BolivarClient(config, fetchImpl),
      nowMs: () => NOW_MS,
    },
  );

  assert.equal(result.body.ok, true);
  const intent = result.body.intent as BolivarPayoutIntent;
  assert.equal(intent.state, "quoted");
  // The amount is the chain's 80 USDC, not the 1 base unit that was sent.
  assert.equal(intent.usdBaseUnits, "80000000");
  const quoteCall = calls.find((call) => call.url.endsWith("/quotes"));
  assert.deepEqual(JSON.parse(quoteCall?.body ?? "{}"), {
    spend: { asset: "USDC", amount: 80_000_000 },
    deliver: { asset: "BS" },
  });
  assert.equal(JSON.stringify(result.body).includes("V99999999"), false);
  assert.equal(calls.every((call) => call.headers["x-api-key"] !== undefined), true);
});

test("the route refuses a quote when the server cannot verify the order", async () => {
  const store = createMemoryIntentStore();
  const { calls } = createFakeFetch(() => ({ status: 200, body: {} }));
  const result = await handlePayoutRequest(
    JSON.stringify({ action: "quote", orderRef: "PO-1042-1", usdBaseUnits: "80000000", orderState: "Released" }),
    { config: sandboxConfig(), store, nowMs: () => NOW_MS },
  );

  assert.equal(result.body.ok, false);
  assert.equal(result.body.errorCode, "ORDER_VERIFICATION_UNAVAILABLE");
  assert.equal(calls.length, 0);
});

test("a correctly signed webhook.test probe is acknowledged and changes nothing", async () => {
  const store = createMemoryIntentStore([submittedIntent()]);
  const rawBody = JSON.stringify({ id: "90001", eventType: "webhook.test", attempt: 1, payload: {} });
  const headers = signed(rawBody, NOW_MS);

  const result = await handleWebhookDelivery(
    { rawBody, headers },
    { config: sandboxConfig(), store, nowMs: () => NOW_MS },
  );

  assert.equal(result.status, 200);
  assert.equal(result.body.applied, false);
  assert.equal(store.get("PO-1042")?.state, "submitted");
});

test("a signature without the documented sha256= prefix is refused", async () => {
  const store = createMemoryIntentStore([submittedIntent()]);
  const rawBody = eventBody();
  const headers = signed(rawBody, NOW_MS);
  headers["x-signature"] = String(headers["x-signature"]).replace(/^sha256=/, "");

  const result = await handleWebhookDelivery(
    { rawBody, headers },
    { config: sandboxConfig(), store, nowMs: () => NOW_MS },
  );

  assert.equal(result.status, 401);
  assert.equal(result.body.errorCode, "WEBHOOK_INVALID_SIGNATURE");
});

test("a signature of the wrong length is a 401, never a 500", async () => {
  const store = createMemoryIntentStore([submittedIntent()]);
  const rawBody = eventBody();
  const headers = signed(rawBody, NOW_MS);
  headers["x-signature"] = `sha256=${"ab".repeat(8)}`;

  const result = await handleWebhookDelivery(
    { rawBody, headers },
    { config: sandboxConfig(), store, nowMs: () => NOW_MS },
  );

  assert.equal(result.status, 401);
});
