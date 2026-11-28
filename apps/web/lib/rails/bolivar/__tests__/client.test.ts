import assert from "node:assert/strict";
import test from "node:test";

import { BC_API_VERSION, SANDBOX_BASE_URL } from "../config";
import { BolivarClient } from "../client";
import { BolivarRailError } from "../types";
import {
  PLACEHOLDER_SANDBOX_KEY,
  conditionsBody,
  createFakeFetch,
  errorBody,
  payoutBody,
  pilotConfig,
  quoteBody,
  sandboxConfig,
} from "./fixtures";

test("a client cannot be built without a sandbox key", () => {
  assert.throws(
    () => new BolivarClient(pilotConfig(), createFakeFetch(() => ({ status: 200 })).fetchImpl),
    (error: unknown) => error instanceof BolivarRailError && error.code === "PILOT_NO_KEY",
  );
});

test("a quote is a documented POST with the key and the contract version, and no idempotency key", async () => {
  const { fetchImpl, calls } = createFakeFetch(() => ({ status: 201, body: quoteBody() }));
  const client = new BolivarClient(sandboxConfig(), fetchImpl);

  const result = await client.createQuote({ deliver: { asset: "BS", amount: 5_000_000 } });
  assert.equal(result.ok, true);
  assert.equal(calls.length, 1);

  const [call] = calls;
  assert.equal(call?.url, `${SANDBOX_BASE_URL}/quotes`);
  assert.equal(call?.method, "POST");
  assert.equal(call?.headers["x-api-key"], PLACEHOLDER_SANDBOX_KEY);
  assert.equal(call?.headers["bc-version"], BC_API_VERSION);
  assert.equal(call?.headers["content-type"], "application/json");
  assert.equal(call?.headers["idempotency-key"], undefined);
  assert.deepEqual(JSON.parse(call?.body ?? "{}"), { deliver: { asset: "BS", amount: 5_000_000 } });
});

test("a payout always carries the Idempotency-Key it was given", async () => {
  const { fetchImpl, calls } = createFakeFetch(() => ({ status: 201, body: payoutBody() }));
  const client = new BolivarClient(sandboxConfig(), fetchImpl);

  const result = await client.createPayout(
    {
      quoteId: "70ec44b5-c1df-45b1-86fe-8f92c3959689",
      method: "pago_movil",
      methodPolicy: "strict",
      beneficiary: { fullName: "Prueba Pago Movil", nationalId: "V10000001", bankCode: "0102", phone: "04140000001" },
      reference: "TEST:SUBMITTED",
    },
    "stable-key",
  );

  assert.equal(result.ok, true);
  assert.equal(calls[0]?.url, `${SANDBOX_BASE_URL}/payouts`);
  assert.equal(calls[0]?.headers["idempotency-key"], "stable-key");
  // A payout without a key is exactly how you pay twice.
  await assert.rejects(
    client.createPayout(
      { quoteId: "x", method: "pago_movil", beneficiary: { fullName: "a", nationalId: "V1", bankCode: "0102" } },
      "  ",
    ),
    (error: unknown) => error instanceof BolivarRailError && error.code === "DUPLICATE_INTENT",
  );
});

test("status, resolve and conditions use the documented paths", async () => {
  const { fetchImpl, calls } = createFakeFetch((call) => {
    if (call.url.endsWith("/prefondeos/condiciones")) return { status: 200, body: conditionsBody() };
    if (call.url.includes("/resolve")) return { status: 200, body: payoutBody({ status: "settled" }) };
    return { status: 200, body: payoutBody() };
  });
  const client = new BolivarClient(sandboxConfig(), fetchImpl);

  await client.getPayment("89920401-26da-4f69-b57d-bc20e0366ce2");
  await client.resolveTestPayment("89920401-26da-4f69-b57d-bc20e0366ce2", "settled");
  await client.prefundingConditions();

  assert.deepEqual(
    calls.map((call) => [call.method, call.url.replace(SANDBOX_BASE_URL, "")]),
    [
      ["GET", "/payments/89920401-26da-4f69-b57d-bc20e0366ce2"],
      ["POST", "/test-helpers/payments/89920401-26da-4f69-b57d-bc20e0366ce2/resolve"],
      ["GET", "/prefondeos/condiciones"],
    ],
  );
  assert.deepEqual(JSON.parse(calls[1]?.body ?? "{}"), { outcome: "settled" });
});

test("a provider error envelope becomes a typed refusal, never prose", async () => {
  const expired = createFakeFetch(() => errorBody("quote_expired"));
  const expiredClient = new BolivarClient(sandboxConfig(), expired.fetchImpl);
  const expiredResult = await expiredClient.createQuote({ deliver: { asset: "BS", amount: 5_000_000 } });
  assert.equal(expiredResult.ok, false);
  if (!expiredResult.ok) {
    assert.equal(expiredResult.errorCode, "QUOTE_EXPIRED");
    assert.equal(expiredResult.providerCode, "quote_expired");
  }

  const limited = createFakeFetch(() => errorBody("limit_exceeded"));
  const limitedClient = new BolivarClient(sandboxConfig(), limited.fetchImpl);
  const limitedResult = await limitedClient.createQuote({ deliver: { asset: "BS", amount: 10_000_001 } });
  assert.equal(limitedResult.ok, false);
  if (!limitedResult.ok) assert.equal(limitedResult.errorCode, "AMOUNT_ABOVE_LIMIT");

  const broken = createFakeFetch(() => errorBody("tenant_prefondeo_usa_payout_bs"));
  const brokenClient = new BolivarClient(sandboxConfig(), broken.fetchImpl);
  const brokenResult = await brokenClient.createQuote({ deliver: { asset: "BS", amount: 5_000_000 } });
  assert.equal(brokenResult.ok, false);
  if (!brokenResult.ok) {
    assert.equal(brokenResult.errorCode, "PROVIDER_ERROR");
    assert.equal(brokenResult.providerCode, "tenant_prefondeo_usa_payout_bs");
  }
});

test("a transport failure is uncertain, not retryable-shaped", async () => {
  const client = new BolivarClient(
    sandboxConfig(),
    createFakeFetch(() => {
      throw new Error("socket hang up");
    }).fetchImpl,
  );
  const result = await client.createPayout(
    { quoteId: "x", method: "pago_movil", beneficiary: { fullName: "a", nationalId: "V1", bankCode: "0102" } },
    "stable-key",
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.errorCode, "NETWORK_UNCERTAIN");
});
