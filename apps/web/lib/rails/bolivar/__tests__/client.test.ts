import assert from "node:assert/strict";
import test from "node:test";

import { BC_API_VERSION, SANDBOX_BASE_URL } from "../config";
import { BolivarClient } from "../client";
import { PILOT_PAYOUT_BENEFICIARY, PILOT_PAYOUT_SENDER } from "../beneficiary";
import { BolivarRailError } from "../types";
import {
  PLACEHOLDER_SANDBOX_KEY,
  capabilitiesBody,
  conditionsBody,
  createFakeFetch,
  errorBody,
  keyContextBody,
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

  const result = await client.createQuote({ deliverBsMinor: 5_000_000 });
  assert.equal(result.ok, true);
  assert.equal(calls.length, 1);

  const [call] = calls;
  assert.equal(call?.url, `${SANDBOX_BASE_URL}/quotes`);
  assert.equal(call?.method, "POST");
  assert.equal(call?.headers["x-api-key"], PLACEHOLDER_SANDBOX_KEY);
  assert.equal(call?.headers["bc-version"], BC_API_VERSION);
  assert.equal(call?.headers["content-type"], "application/json");
  assert.equal(call?.headers["idempotency-key"], undefined);
  // Request amounts are JSON integers, not strings.
  assert.deepEqual(JSON.parse(call?.body ?? "{}"), { deliver: { asset: "BS", amount: 5_000_000 } });
});

test("a conversion quote spends USDC base units as its own 6-decimal minor units", async () => {
  const { fetchImpl, calls } = createFakeFetch(() => ({ status: 201, body: quoteBody() }));
  const client = new BolivarClient(sandboxConfig(), fetchImpl);

  await client.createQuote({ spendUsdcBaseUnits: "80000000" });
  assert.deepEqual(JSON.parse(calls[0]?.body ?? "{}"), {
    spend: { asset: "USDC", amount: 80_000_000 },
    deliver: { asset: "BS" },
  });
});

test("response amounts are parsed as integers and a non-digit is refused", async () => {
  const good = new BolivarClient(
    sandboxConfig(),
    createFakeFetch(() => ({ status: 201, body: quoteBody() })).fetchImpl,
  );
  const parsed = await good.createQuote({ deliverBsMinor: 5_000_000 });
  assert.equal(parsed.ok, true);
  if (parsed.ok) assert.equal(parsed.value.deliver.amount, "378100");

  const bad = new BolivarClient(
    sandboxConfig(),
    createFakeFetch(() => ({ status: 201, body: quoteBody({ deliver: { asset: "BS", amount: "3781.00" } }) }))
      .fetchImpl,
  );
  const refused = await bad.createQuote({ deliverBsMinor: 5_000_000 });
  assert.equal(refused.ok, false);
  if (!refused.ok) assert.equal(refused.errorCode, "PROVIDER_ERROR");
});

test("a payout carries the Idempotency-Key, the strict policy and the sender", async () => {
  const { fetchImpl, calls } = createFakeFetch(() => ({ status: 201, body: payoutBody() }));
  const client = new BolivarClient(sandboxConfig(), fetchImpl);

  const result = await client.createPayout(
    {
      quoteId: "70ec44b5-c1df-45b1-86fe-8f92c3959689",
      beneficiary: PILOT_PAYOUT_BENEFICIARY,
      sender: PILOT_PAYOUT_SENDER,
      reference: "TEST:SUBMITTED",
    },
    "stable-key",
  );

  assert.equal(result.ok, true);
  assert.equal(calls[0]?.url, `${SANDBOX_BASE_URL}/payouts`);
  assert.equal(calls[0]?.headers["idempotency-key"], "stable-key");

  const body = JSON.parse(calls[0]?.body ?? "{}") as Record<string, unknown>;
  assert.equal(body.quoteId, "70ec44b5-c1df-45b1-86fe-8f92c3959689");
  assert.equal(body.method, "pago_movil");
  assert.equal(body.methodPolicy, "strict");
  assert.equal(body.reference, "TEST:SUBMITTED");
  assert.equal((body.sender as Record<string, unknown>).nationality, "VEN");
  assert.equal((body.beneficiary as Record<string, unknown>).phone, "04140000001");

  // A payout without a key is exactly how you pay twice.
  await assert.rejects(
    client.createPayout(
      {
        quoteId: "x",
        beneficiary: PILOT_PAYOUT_BENEFICIARY,
        sender: PILOT_PAYOUT_SENDER,
        reference: "TEST:SUBMITTED",
      },
      "  ",
    ),
    (error: unknown) => error instanceof BolivarRailError && error.code === "DUPLICATE_INTENT",
  );
});

test("the payout response fields land in our vocabulary and the raw destination is dropped", async () => {
  const { fetchImpl } = createFakeFetch(() => ({
    status: 201,
    body: payoutBody({
      bankReference: "SIM-0123456789ab",
      beneficiary: { fullName: "Prueba Pago Movil", nationalId: "V10000001", bankCode: "0102", instrument: "pago_movil" },
    }),
  }));
  const client = new BolivarClient(sandboxConfig(), fetchImpl);
  const result = await client.createPayout(
    {
      quoteId: "q",
      beneficiary: PILOT_PAYOUT_BENEFICIARY,
      sender: PILOT_PAYOUT_SENDER,
      reference: "TEST:SUBMITTED",
    },
    "key",
  );

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.value.institutionReference, "SIM-0123456789ab");
    const serialized = JSON.stringify(result.value);
    assert.equal(serialized.includes("V10000001"), false);
    assert.equal(serialized.includes("Prueba Pago Movil"), false);
  }
});

test("key context is read once and must report a test sandbox", async () => {
  const { fetchImpl, calls } = createFakeFetch(() => ({ status: 200, body: keyContextBody() }));
  const client = new BolivarClient(sandboxConfig(), fetchImpl);

  const first = await client.keyContext();
  const second = await client.keyContext();
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  if (first.ok) {
    assert.equal(first.value.mode, "test");
    assert.equal(first.value.environment, "sandbox");
  }
  assert.equal(calls.length, 1, "the key context is cached per client");

  const live = new BolivarClient(
    sandboxConfig(),
    createFakeFetch(() => ({ status: 200, body: keyContextBody({ mode: "live", environment: "production" }) }))
      .fetchImpl,
  );
  const liveContext = await live.keyContext();
  assert.equal(liveContext.ok, true);
  if (liveContext.ok) assert.equal(liveContext.value.mode, "live");

  const broken = new BolivarClient(
    sandboxConfig(),
    createFakeFetch(() => ({ status: 200, body: { tenantId: "x", mode: "surprise" } })).fetchImpl,
  );
  const brokenContext = await broken.keyContext();
  assert.equal(brokenContext.ok, false);
});

test("capabilities read the funding model", async () => {
  const { fetchImpl, calls } = createFakeFetch(() => ({ status: 200, body: capabilitiesBody() }));
  const client = new BolivarClient(sandboxConfig(), fetchImpl);
  const result = await client.capabilities();
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.value.fundingModel, "own_account");
  assert.equal(calls[0]?.url, `${SANDBOX_BASE_URL}/tenant/capabilities`);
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
  const expiredResult = await expiredClient.createQuote({ deliverBsMinor: 5_000_000 });
  assert.equal(expiredResult.ok, false);
  if (!expiredResult.ok) {
    assert.equal(expiredResult.errorCode, "QUOTE_EXPIRED");
    assert.equal(expiredResult.providerCode, "quote_expired");
  }

  const limited = createFakeFetch(() => errorBody("limit_exceeded"));
  const limitedClient = new BolivarClient(sandboxConfig(), limited.fetchImpl);
  const limitedResult = await limitedClient.createQuote({ deliverBsMinor: 10_000_001 });
  assert.equal(limitedResult.ok, false);
  if (!limitedResult.ok) assert.equal(limitedResult.errorCode, "AMOUNT_ABOVE_LIMIT");

  const broken = createFakeFetch(() => errorBody("tenant_prefondeo_usa_payout_bs"));
  const brokenClient = new BolivarClient(sandboxConfig(), broken.fetchImpl);
  const brokenResult = await brokenClient.createQuote({ deliverBsMinor: 5_000_000 });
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
    {
      quoteId: "x",
      beneficiary: PILOT_PAYOUT_BENEFICIARY,
      sender: PILOT_PAYOUT_SENDER,
      reference: "TEST:SUBMITTED",
    },
    "stable-key",
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.errorCode, "NETWORK_UNCERTAIN");
});
