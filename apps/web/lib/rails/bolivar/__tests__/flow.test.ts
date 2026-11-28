import assert from "node:assert/strict";
import test from "node:test";

import { BolivarClient } from "../client";
import type { BolivarConfig } from "../config";
import { runPayoutAction, SANDBOX_SCENARIO_REFERENCE, type PayoutFlowDeps } from "../flow";
import { createMemoryIntentStore, type BolivarIntentStore } from "../intents";
import {
  conditionsBody,
  createFakeFetch,
  errorBody,
  payoutBody,
  pilotConfig,
  quoteBody,
  sandboxConfig,
  type FakeAnswer,
  type RecordedCall,
} from "./fixtures";

const NOW = 1_764_374_400; // 2026-11-28T00:00:00Z, fixed so nothing depends on a clock.

function deps(
  router: (call: RecordedCall) => FakeAnswer,
  options: { config?: BolivarConfig; store?: BolivarIntentStore } = {},
): { deps: PayoutFlowDeps; calls: RecordedCall[]; store: BolivarIntentStore } {
  const store = options.store ?? createMemoryIntentStore();
  const { fetchImpl, calls } = createFakeFetch(router);
  const config = options.config ?? sandboxConfig();
  return {
    deps: {
      config,
      store,
      clientFor: (resolved: BolivarConfig) => new BolivarClient(resolved, fetchImpl),
      nowUnix: () => NOW,
    },
    calls,
    store,
  };
}

/** Conditions first, then whatever the test wants for the money calls. */
function router(quote: FakeAnswer, payout: FakeAnswer = { status: 201, body: payoutBody() }) {
  return (call: RecordedCall): FakeAnswer => {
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
    { action: "quote", orderRef: "PO-1042", usdBaseUnits: "15000000", orderState: "Released" },
    {
      config: pilotConfig(),
      store,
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
  assert.equal(store.get("PO-1042")?.state, "piloto");
});

test("a quote records the provider figures and stays quoted", async () => {
  const { deps: flowDeps, calls } = deps(router({ status: 201, body: quoteBody() }));
  const result = await runPayoutAction(
    { action: "quote", orderRef: "PO-1042", usdBaseUnits: "10000000", orderState: "Released" },
    flowDeps,
  );

  assert.equal(result.ok, true);
  const intent = result.intent;
  assert.equal(intent?.state, "quoted");
  assert.equal(intent?.deliverBsMinor, 378_100);
  assert.equal(intent?.feeBsMinor, 3_781);
  assert.equal(intent?.rateValue, "37.81");
  assert.equal(intent?.settlementSource, null);
  // The released amount travels as an integer of USDC base units, as `spend`.
  const quoteCall = calls.find((call) => call.url.endsWith("/quotes"));
  assert.deepEqual(JSON.parse(quoteCall?.body ?? "{}"), {
    spend: { asset: "USDC", amount: 10_000_000 },
    deliver: { asset: "BS" },
  });
});

test("a quote below the live floor is refused before any payout", async () => {
  const { deps: flowDeps, calls } = deps(
    router({ status: 201, body: quoteBody({ deliver: { asset: "BS", amount: "500" } }) }),
  );
  const result = await runPayoutAction(
    { action: "quote", orderRef: "PO-1042", usdBaseUnits: "10000000", orderState: "Released" },
    flowDeps,
  );

  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.errorCode, "AMOUNT_BELOW_MINIMUM");
  assert.equal(calls.some((call) => call.url.endsWith("/payouts")), false);
});

test("a quote above the pago móvil cap is refused before any payout", async () => {
  const { deps: flowDeps, calls } = deps(
    router({ status: 201, body: quoteBody({ deliver: { asset: "BS", amount: "20000000" } }) }),
  );
  const result = await runPayoutAction(
    { action: "quote", orderRef: "PO-1042", usdBaseUnits: "10000000", orderState: "Released" },
    flowDeps,
  );

  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.errorCode, "AMOUNT_ABOVE_LIMIT");
  assert.equal(calls.some((call) => call.url.endsWith("/payouts")), false);
});

test("payout reaches submitted and never settles on its own answer", async () => {
  const { deps: flowDeps, calls } = deps(router({ status: 201, body: quoteBody() }));
  const quoted = await runPayoutAction(
    { action: "quote", orderRef: "PO-1042", usdBaseUnits: "10000000", orderState: "Released" },
    flowDeps,
  );
  assert.equal(quoted.ok, true);

  const paid = await runPayoutAction({ action: "payout", orderRef: "PO-1042" }, flowDeps);
  assert.equal(paid.ok, true);
  assert.equal(paid.intent?.state, "submitted");
  assert.equal(paid.intent?.providerStatus, "submitted");
  assert.equal(paid.intent?.settlementSource, null);
  assert.equal(paid.intent?.settledAtUnix, null);

  const payoutCall = calls.find((call) => call.url.endsWith("/payouts"));
  assert.equal(payoutCall?.headers["idempotency-key"], paid.intent?.idempotencyKey);
  const body = JSON.parse(payoutCall?.body ?? "{}") as Record<string, unknown>;
  assert.equal(body.quoteId, "70ec44b5-c1df-45b1-86fe-8f92c3959689");
  assert.equal(body.method, "pago_movil");
  assert.equal(body.methodPolicy, "strict");
  assert.equal(body.reference, SANDBOX_SCENARIO_REFERENCE);
});

test("a provider status of settled on the payout answer is still not a settlement", async () => {
  const { deps: flowDeps } = deps(
    router({ status: 201, body: quoteBody() }, { status: 201, body: payoutBody({ status: "settled" }) }),
  );
  await runPayoutAction(
    { action: "quote", orderRef: "PO-1042", usdBaseUnits: "10000000", orderState: "Released" },
    flowDeps,
  );
  const paid = await runPayoutAction({ action: "payout", orderRef: "PO-1042" }, flowDeps);

  assert.equal(paid.ok, true);
  assert.equal(paid.intent?.providerStatus, "settled");
  assert.equal(paid.intent?.state, "submitted");
  assert.equal(paid.intent?.settlementSource, null);
});

test("a provider rejection becomes a failed intent with the provider's reason", async () => {
  const { deps: flowDeps } = deps(
    router(
      { status: 201, body: quoteBody() },
      { status: 201, body: payoutBody({ status: "failed", reason: "beneficiary_mismatch", feeAmount: "0", totalDebited: "0" }) },
    ),
  );
  await runPayoutAction(
    { action: "quote", orderRef: "PO-1042", usdBaseUnits: "10000000", orderState: "Released" },
    flowDeps,
  );
  const paid = await runPayoutAction({ action: "payout", orderRef: "PO-1042" }, flowDeps);

  assert.equal(paid.ok, false);
  if (!paid.ok) assert.equal(paid.errorCode, "PROVIDER_REJECTED");
  assert.equal(paid.intent?.state, "failed");
  assert.equal(paid.intent?.providerReason, "beneficiary_mismatch");
  assert.equal(paid.intent?.feeBsMinor, 0);
});

test("a second payout for the same order is refused and makes no second call", async () => {
  const { deps: flowDeps, calls } = deps(router({ status: 201, body: quoteBody() }));
  await runPayoutAction(
    { action: "quote", orderRef: "PO-1042", usdBaseUnits: "10000000", orderState: "Released" },
    flowDeps,
  );
  await runPayoutAction({ action: "payout", orderRef: "PO-1042" }, flowDeps);
  const again = await runPayoutAction({ action: "payout", orderRef: "PO-1042" }, flowDeps);

  assert.equal(again.ok, false);
  if (!again.ok) assert.equal(again.errorCode, "DUPLICATE_INTENT");
  assert.equal(calls.filter((call) => call.url.endsWith("/payouts")).length, 1);
});

test("a status read cannot settle either", async () => {
  const { deps: flowDeps } = deps(
    router({ status: 201, body: quoteBody() }),
  );
  await runPayoutAction(
    { action: "quote", orderRef: "PO-1042", usdBaseUnits: "10000000", orderState: "Released" },
    flowDeps,
  );
  await runPayoutAction({ action: "payout", orderRef: "PO-1042" }, flowDeps);

  // From now on, every status read answers `settled`: still not a settlement.
  const settledRead = deps(
    router({ status: 201, body: quoteBody() }, { status: 200, body: payoutBody({ status: "settled" }) }),
    { store: flowDeps.store },
  );
  const status = await runPayoutAction({ action: "status", orderRef: "PO-1042" }, settledRead.deps);

  assert.equal(status.ok, true);
  assert.equal(status.intent?.state, "submitted");
  assert.equal(status.intent?.settlementSource, null);
});

test("the documented sandbox resolve helper is what settles, and it says so", async () => {
  const { deps: flowDeps } = deps(router({ status: 201, body: quoteBody() }));
  await runPayoutAction(
    { action: "quote", orderRef: "PO-1042", usdBaseUnits: "10000000", orderState: "Released" },
    flowDeps,
  );
  await runPayoutAction({ action: "payout", orderRef: "PO-1042" }, flowDeps);

  const resolved = deps(
    router({ status: 201, body: quoteBody() }, { status: 200, body: payoutBody({ status: "settled", bankReference: "SIM-0123456789ab" }) }),
    { store: flowDeps.store },
  );
  const settled = await runPayoutAction({ action: "sandbox-resolve", orderRef: "PO-1042" }, resolved.deps);

  assert.equal(settled.ok, true);
  assert.equal(settled.intent?.state, "settled");
  assert.equal(settled.intent?.settlementSource, "sandbox_resolve");
  assert.equal(settled.intent?.settledAtUnix, NOW);
  assert.equal(settled.intent?.bankReference, "SIM-0123456789ab");
  const resolveCall = resolved.calls.find((call) => call.url.includes("/resolve"));
  assert.deepEqual(JSON.parse(resolveCall?.body ?? "{}"), { outcome: "settled" });
});

test("a ticket-prefunded account falls back to the indicative rate and quotes bolívares", async () => {
  let quoteAttempts = 0;
  const { deps: flowDeps, calls } = deps((call) => {
    if (call.url.endsWith("/prefondeos/condiciones")) return { status: 200, body: conditionsBody() };
    if (call.url.endsWith("/quotes")) {
      quoteAttempts += 1;
      if (quoteAttempts === 1) return errorBody("tenant_prefondeo_usa_payout_bs");
      return { status: 201, body: quoteBody({ fixed: "deliver", rate: null }) };
    }
    throw new Error(`unexpected path ${call.url}`);
  });

  const result = await runPayoutAction(
    { action: "quote", orderRef: "PO-1042", usdBaseUnits: "15000000", orderState: "Released" },
    flowDeps,
  );

  assert.equal(result.ok, true);
  assert.equal(result.intent?.state, "quoted");
  const quotes = calls.filter((call) => call.url.endsWith("/quotes"));
  assert.equal(quotes.length, 2);
  const second = JSON.parse(quotes[1]?.body ?? "{}") as { deliver: { asset: string; amount: number } };
  assert.equal(second.deliver.asset, "BS");
  // 15 tokens at the documented sandbox rate of 924,5231 Bs: 13.867,85 Bs.
  assert.equal(second.deliver.amount, 1_386_785);
});

test("an order that is not released may not be quoted", async () => {
  const { deps: flowDeps, calls } = deps(router({ status: 201, body: quoteBody() }));
  const result = await runPayoutAction(
    { action: "quote", orderRef: "PO-1042", usdBaseUnits: "10000000", orderState: "Escrowed" },
    flowDeps,
  );

  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.errorCode, "ORDER_NOT_RELEASED");
  assert.equal(calls.length, 0);
});
