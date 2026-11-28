import assert from "node:assert/strict";
import test from "node:test";

import { BolivarClient } from "../client";
import type { BolivarConfig } from "../config";
import { runPayoutAction, SANDBOX_SCENARIO_REFERENCE, type PayoutFlowDeps } from "../flow";
import { payoutIdempotencyKey } from "../idempotency";
import { createMemoryIntentStore, type BolivarIntentStore } from "../intents";
import type { OrderLookup, VerifiedOrder } from "../order-verification";
import {
  capabilitiesBody,
  conditionsBody,
  createFakeFetch,
  errorBody,
  keyContextBody,
  payoutBody,
  pilotConfig,
  quoteBody,
  sandboxConfig,
  type FakeAnswer,
  type RecordedCall,
} from "./fixtures";

const NOW = 1_764_374_400; // 2026-11-28T00:00:00Z, fixed so nothing depends on a clock.
const ORDER = "PO-1042-1";

/** The server-side truth the flow is supposed to use. */
function lookup(overrides: Partial<VerifiedOrder> = {}): OrderLookup {
  return async (orderRef) =>
    orderRef === ORDER
      ? {
          orderRef,
          state: "Released",
          releasedBaseUnits: "80000000",
          supplier: {
            label: "Distribuidora Aurora",
            status: "active",
            kybVerified: true,
            verificationExpiresAtUnix: NOW + 86_400,
          },
          ...overrides,
        }
      : null;
}

function deps(
  router: (call: RecordedCall) => FakeAnswer,
  options: {
    config?: BolivarConfig;
    store?: BolivarIntentStore;
    orderLookup?: OrderLookup | undefined;
  } = {},
): { deps: PayoutFlowDeps; calls: RecordedCall[]; store: BolivarIntentStore } {
  const store = options.store ?? createMemoryIntentStore();
  const { fetchImpl, calls } = createFakeFetch(router);
  return {
    deps: {
      config: options.config ?? sandboxConfig(),
      store,
      orderLookup: "orderLookup" in options ? options.orderLookup : lookup(),
      clientFor: (resolved: BolivarConfig) => new BolivarClient(resolved, fetchImpl),
      nowUnix: () => NOW,
    },
    calls,
    store,
  };
}

/** Key context and funding capabilities first, then the money calls. */
function router(
  quote: FakeAnswer,
  payout: FakeAnswer = { status: 201, body: payoutBody() },
  capabilities: FakeAnswer = { status: 200, body: capabilitiesBody() },
) {
  return (call: RecordedCall): FakeAnswer => {
    if (call.url.endsWith("/tenant/me")) return { status: 200, body: keyContextBody() };
    if (call.url.endsWith("/tenant/capabilities")) return capabilities;
    if (call.url.endsWith("/prefondeos/condiciones")) return { status: 200, body: conditionsBody() };
    if (call.url.endsWith("/quotes")) return quote;
    if (call.url.endsWith("/payouts")) return payout;
    if (call.url.includes("/test-helpers/payments/")) return payout;
    if (call.url.includes("/payments/")) return payout;
    throw new Error(`unexpected path ${call.url}`);
  };
}

test("pilot mode: state piloto and zero network calls", async () => {
  let clientBuilt = 0;
  const store = createMemoryIntentStore();
  const result = await runPayoutAction(
    { action: "quote", orderRef: ORDER },
    {
      config: pilotConfig(),
      store,
      // No order lookup either: pilot mode answers before it is needed.
      orderLookup: undefined,
      clientFor: () => {
        clientBuilt += 1;
        throw new Error("pilot mode must not build a client");
      },
      nowUnix: () => NOW,
    },
  );

  assert.equal(result.ok, true);
  assert.equal(clientBuilt, 0);
  assert.equal(result.intent?.state, "piloto");
  assert.equal(result.intent?.mode, "piloto");
  assert.equal(result.intent?.settlementSource, null);
  assert.equal(store.get(ORDER)?.state, "piloto");
});

test("a quote uses the released amount the chain reports, not one from the request", async () => {
  const { deps: flowDeps, calls } = deps(router({ status: 201, body: quoteBody() }));
  const result = await runPayoutAction({ action: "quote", orderRef: ORDER }, flowDeps);

  assert.equal(result.ok, true);
  const intent = result.intent;
  assert.equal(intent?.state, "quoted");
  assert.equal(intent?.usdBaseUnits, "80000000");
  assert.equal(intent?.deliverBsMinor, 378_100);
  assert.equal(intent?.feeBsMinor, 3_781);
  assert.equal(intent?.rateValue, "37.81");
  assert.equal(intent?.settlementSource, null);

  const quoteCall = calls.find((call) => call.url.endsWith("/quotes"));
  assert.deepEqual(JSON.parse(quoteCall?.body ?? "{}"), {
    spend: { asset: "USDC", amount: 80_000_000 },
    deliver: { asset: "BS" },
  });
  // The key's mode and environment are checked before any payout happens.
  assert.equal(calls.some((call) => call.url.endsWith("/tenant/me")), true);
});

test("an ineligible supplier stops the payout before any provider call", async () => {
  const { deps: flowDeps, calls } = deps(router({ status: 201, body: quoteBody() }), {
    orderLookup: lookup({
      supplier: {
        label: "Distribuidora Aurora",
        status: "frozen",
        kybVerified: true,
        verificationExpiresAtUnix: NOW + 86_400,
      },
    }),
  });
  const result = await runPayoutAction({ action: "quote", orderRef: ORDER }, flowDeps);

  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.errorCode, "SUPPLIER_NOT_VERIFIED");
  assert.equal(calls.filter((call) => call.url.endsWith("/quotes")).length, 0);
});

test("an expired KYB stops the payout", async () => {
  const { deps: flowDeps, calls } = deps(router({ status: 201, body: quoteBody() }), {
    orderLookup: lookup({
      supplier: {
        label: "Distribuidora Aurora",
        status: "active",
        kybVerified: true,
        verificationExpiresAtUnix: NOW - 60,
      },
    }),
  });
  const result = await runPayoutAction({ action: "quote", orderRef: ORDER }, flowDeps);

  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.errorCode, "SUPPLIER_NOT_VERIFIED");
  assert.equal(calls.length, 0);
});

test("an order that is not released may not be quoted", async () => {
  const { deps: flowDeps, calls } = deps(router({ status: 201, body: quoteBody() }), {
    orderLookup: lookup({ state: "Escrowed" }),
  });
  const result = await runPayoutAction({ action: "quote", orderRef: ORDER }, flowDeps);

  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.errorCode, "ORDER_NOT_RELEASED");
  assert.equal(calls.length, 0);
});

test("an unknown order, or no order source at all, fails closed", async () => {
  const unknown = await runPayoutAction(
    { action: "quote", orderRef: "PO-9999-1" },
    deps(router({ status: 201, body: quoteBody() })).deps,
  );
  assert.equal(unknown.ok, false);
  if (!unknown.ok) assert.equal(unknown.errorCode, "ORDER_NOT_RELEASED");

  const noSource = await runPayoutAction(
    { action: "quote", orderRef: ORDER },
    deps(router({ status: 201, body: quoteBody() }), { orderLookup: undefined }).deps,
  );
  assert.equal(noSource.ok, false);
  if (!noSource.ok) assert.equal(noSource.errorCode, "ORDER_VERIFICATION_UNAVAILABLE");
});

test("the released amount of a restock order is not representable, so it is refused", async () => {
  const { deps: flowDeps, calls } = deps(router({ status: 201, body: quoteBody() }), {
    orderLookup: lookup({ releasedBaseUnits: null }),
  });
  const result = await runPayoutAction({ action: "quote", orderRef: ORDER }, flowDeps);

  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.errorCode, "ORDER_VERIFICATION_UNAVAILABLE");
  assert.equal(calls.length, 0);
});

test("a key that reports a live environment is refused before any payout", async () => {
  const { deps: flowDeps, calls } = deps((call) => {
    if (call.url.endsWith("/tenant/me")) {
      return { status: 200, body: keyContextBody({ mode: "live", environment: "production" }) };
    }
    throw new Error(`unexpected path ${call.url}`);
  });
  const result = await runPayoutAction({ action: "quote", orderRef: ORDER }, flowDeps);

  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.errorCode, "LIVE_KEY_REFUSED");
  assert.equal(calls.filter((call) => call.url.endsWith("/quotes")).length, 0);
});

test("a quote below the live floor is refused before any payout", async () => {
  const { deps: flowDeps, calls } = deps(
    router({ status: 201, body: quoteBody({ deliver: { asset: "BS", amount: "500" } }) }),
  );
  const result = await runPayoutAction({ action: "quote", orderRef: ORDER }, flowDeps);

  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.errorCode, "AMOUNT_BELOW_MINIMUM");
  assert.equal(calls.some((call) => call.url.endsWith("/payouts")), false);
});

test("a quote above the pago móvil cap is refused before any payout", async () => {
  const { deps: flowDeps, calls } = deps(
    router({ status: 201, body: quoteBody({ deliver: { asset: "BS", amount: "20000000" } }) }),
  );
  const result = await runPayoutAction({ action: "quote", orderRef: ORDER }, flowDeps);

  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.errorCode, "AMOUNT_ABOVE_LIMIT");
  assert.equal(calls.some((call) => call.url.endsWith("/payouts")), false);
});

test("payout reaches submitted with the (order, quote) key and never settles on its answer", async () => {
  const { deps: flowDeps, calls } = deps(router({ status: 201, body: quoteBody() }));
  const quoted = await runPayoutAction({ action: "quote", orderRef: ORDER }, flowDeps);
  assert.equal(quoted.ok, true);

  const paid = await runPayoutAction({ action: "payout", orderRef: ORDER }, flowDeps);
  assert.equal(paid.ok, true);
  assert.equal(paid.intent?.state, "submitted");
  assert.equal(paid.intent?.providerStatus, "submitted");
  assert.equal(paid.intent?.settlementSource, null);
  assert.equal(paid.intent?.settledAtUnix, null);

  const payoutCall = calls.find((call) => call.url.endsWith("/payouts"));
  const expectedKey = payoutIdempotencyKey(ORDER, "70ec44b5-c1df-45b1-86fe-8f92c3959689");
  assert.equal(payoutCall?.headers["idempotency-key"], expectedKey);
  assert.equal(paid.intent?.idempotencyKey, expectedKey);

  const body = JSON.parse(payoutCall?.body ?? "{}") as Record<string, unknown>;
  assert.equal(body.quoteId, "70ec44b5-c1df-45b1-86fe-8f92c3959689");
  assert.equal(body.method, "pago_movil");
  assert.equal(body.methodPolicy, "strict");
  assert.equal(body.reference, SANDBOX_SCENARIO_REFERENCE);
  // The originator travels with the payout, because the provider answers
  // `reason: "sender_required"` when it cannot resolve one.
  const sender = body.sender as Record<string, unknown>;
  assert.equal(typeof sender.nationalId, "string");
  assert.equal(typeof sender.email, "string");
  // The raw destination is never echoed back into our intent.
  assert.equal(JSON.stringify(paid.intent).includes("V10000001"), false);
  assert.equal(JSON.stringify(paid.intent).includes("04140000001"), false);
});

test("a provider status of settled on the payout answer is still not a settlement", async () => {
  const { deps: flowDeps } = deps(
    router({ status: 201, body: quoteBody() }, { status: 201, body: payoutBody({ status: "settled" }) }),
  );
  await runPayoutAction({ action: "quote", orderRef: ORDER }, flowDeps);
  const paid = await runPayoutAction({ action: "payout", orderRef: ORDER }, flowDeps);

  assert.equal(paid.ok, true);
  assert.equal(paid.intent?.providerStatus, "settled");
  assert.equal(paid.intent?.state, "submitted");
  assert.equal(paid.intent?.settlementSource, null);
});

test("an unknown outcome is parked and never retried", async () => {
  const unknownDeps = deps(
    router({ status: 201, body: quoteBody() }, { status: 201, body: payoutBody({ status: "unknown" }) }),
  );
  await runPayoutAction({ action: "quote", orderRef: ORDER }, unknownDeps.deps);
  const paid = await runPayoutAction({ action: "payout", orderRef: ORDER }, unknownDeps.deps);

  assert.equal(paid.ok, true);
  assert.equal(paid.intent?.state, "unknown");
  assert.equal(paid.intent?.settlementSource, null);

  // A new payout and a new quote are both refused while the outcome is unknown.
  const again = await runPayoutAction({ action: "payout", orderRef: ORDER }, unknownDeps.deps);
  assert.equal(again.ok, false);
  if (!again.ok) assert.equal(again.errorCode, "DUPLICATE_INTENT");
  const requote = await runPayoutAction({ action: "quote", orderRef: ORDER }, unknownDeps.deps);
  assert.equal(requote.ok, false);
  if (!requote.ok) assert.equal(requote.errorCode, "DUPLICATE_INTENT");
  assert.equal(unknownDeps.calls.filter((call) => call.url.endsWith("/payouts")).length, 1);
});

test("a provider rejection becomes failed, and a fresh quote gets a fresh key", async () => {
  let quoteCount = 0;
  const rejected = deps((call) => {
    if (call.url.endsWith("/tenant/me")) return { status: 200, body: keyContextBody() };
    if (call.url.endsWith("/tenant/capabilities")) return { status: 200, body: capabilitiesBody() };
    if (call.url.endsWith("/prefondeos/condiciones")) return { status: 200, body: conditionsBody() };
    if (call.url.endsWith("/quotes")) {
      quoteCount += 1;
      return { status: 201, body: quoteBody(quoteCount === 1 ? {} : { id: "second-quote-id" }) };
    }
    if (call.url.endsWith("/payouts")) {
      return {
        status: 201,
        body: payoutBody({ status: "failed", reason: "beneficiary_mismatch", feeAmount: "0", totalDebited: "0" }),
      };
    }
    throw new Error(`unexpected path ${call.url}`);
  });

  await runPayoutAction({ action: "quote", orderRef: ORDER }, rejected.deps);
  const paid = await runPayoutAction({ action: "payout", orderRef: ORDER }, rejected.deps);
  assert.equal(paid.ok, false);
  assert.equal(paid.intent?.state, "failed");
  assert.equal(paid.intent?.providerReason, "beneficiary_mismatch");
  assert.equal(paid.intent?.feeBsMinor, 0);

  const requoted = await runPayoutAction({ action: "quote", orderRef: ORDER }, rejected.deps);
  assert.equal(requoted.ok, true);
  assert.equal(requoted.intent?.state, "quoted");
  assert.equal(requoted.intent?.quoteId, "second-quote-id");

  await runPayoutAction({ action: "payout", orderRef: ORDER }, rejected.deps);
  const keys = rejected.calls
    .filter((call) => call.url.endsWith("/payouts"))
    .map((call) => call.headers["idempotency-key"]);
  assert.equal(keys.length, 2);
  // Same order, different quote: a different key, or the provider would answer
  // 409 idempotency_key_reused for the next 24 hours.
  assert.notEqual(keys[0], keys[1]);
});

test("a second payout for the same order is refused and makes no second call", async () => {
  const { deps: flowDeps, calls } = deps(router({ status: 201, body: quoteBody() }));
  await runPayoutAction({ action: "quote", orderRef: ORDER }, flowDeps);
  await runPayoutAction({ action: "payout", orderRef: ORDER }, flowDeps);
  const again = await runPayoutAction({ action: "payout", orderRef: ORDER }, flowDeps);

  assert.equal(again.ok, false);
  if (!again.ok) assert.equal(again.errorCode, "DUPLICATE_INTENT");
  assert.equal(calls.filter((call) => call.url.endsWith("/payouts")).length, 1);
});

test("a status read cannot settle either", async () => {
  const first = deps(router({ status: 201, body: quoteBody() }));
  await runPayoutAction({ action: "quote", orderRef: ORDER }, first.deps);
  await runPayoutAction({ action: "payout", orderRef: ORDER }, first.deps);

  const settledRead = deps(
    router({ status: 201, body: quoteBody() }, { status: 200, body: payoutBody({ status: "settled" }) }),
    { store: first.deps.store },
  );
  const status = await runPayoutAction({ action: "status", orderRef: ORDER }, settledRead.deps);

  assert.equal(status.ok, true);
  assert.equal(status.intent?.state, "submitted");
  assert.equal(status.intent?.settlementSource, null);
});

test("the documented sandbox resolve helper is what settles, and it says so", async () => {
  const first = deps(router({ status: 201, body: quoteBody() }));
  await runPayoutAction({ action: "quote", orderRef: ORDER }, first.deps);
  await runPayoutAction({ action: "payout", orderRef: ORDER }, first.deps);

  const resolved = deps(
    router(
      { status: 201, body: quoteBody() },
      { status: 200, body: payoutBody({ status: "settled", bankReference: "SIM-0123456789ab" }) },
    ),
    { store: first.deps.store },
  );
  const settled = await runPayoutAction({ action: "sandbox-resolve", orderRef: ORDER }, resolved.deps);

  assert.equal(settled.ok, true);
  assert.equal(settled.intent?.state, "settled");
  assert.equal(settled.intent?.settlementSource, "sandbox_resolve");
  assert.equal(settled.intent?.settledAtUnix, NOW);
  assert.equal(settled.intent?.institutionReference, "SIM-0123456789ab");
  const resolveCall = resolved.calls.find((call) => call.url.includes("/resolve"));
  assert.deepEqual(JSON.parse(resolveCall?.body ?? "{}"), { outcome: "settled" });
});

test("a rate-locked prefund quotes bolívares directly, from the indicative rate", async () => {
  const { deps: flowDeps, calls } = deps(
    router(
      { status: 201, body: quoteBody({ fixed: "deliver", rate: null }) },
      { status: 201, body: payoutBody() },
      { status: 200, body: capabilitiesBody({ funding: { model: "rate_locked_prefunding" } }) },
    ),
  );

  const result = await runPayoutAction({ action: "quote", orderRef: ORDER }, flowDeps);

  assert.equal(result.ok, true);
  const quotes = calls.filter((call) => call.url.endsWith("/quotes"));
  assert.equal(quotes.length, 1);
  const body = JSON.parse(quotes[0]?.body ?? "{}") as {
    deliver: { asset: string; amount: number };
    spend?: unknown;
  };
  assert.equal(body.deliver.asset, "BS");
  assert.equal(body.spend, undefined);
  // 80 tokens at the documented sandbox rate of 924,5231 Bs: 73.961,85 Bs.
  assert.equal(body.deliver.amount, 7_396_185);
});

test("the documented 422 fallback also quotes bolívares when the capability is unknown", async () => {
  let attempts = 0;
  const { deps: flowDeps, calls } = deps((call) => {
    if (call.url.endsWith("/tenant/me")) return { status: 200, body: keyContextBody() };
    if (call.url.endsWith("/tenant/capabilities")) return { status: 200, body: capabilitiesBody() };
    if (call.url.endsWith("/prefondeos/condiciones")) return { status: 200, body: conditionsBody() };
    if (call.url.endsWith("/quotes")) {
      attempts += 1;
      if (attempts === 1) return errorBody("tenant_prefondeo_usa_payout_bs");
      return { status: 201, body: quoteBody({ fixed: "deliver", rate: null }) };
    }
    throw new Error(`unexpected path ${call.url}`);
  });

  const result = await runPayoutAction({ action: "quote", orderRef: ORDER }, flowDeps);

  assert.equal(result.ok, true);
  assert.equal(result.intent?.state, "quoted");
  assert.equal(calls.filter((call) => call.url.endsWith("/quotes")).length, 2);
});
