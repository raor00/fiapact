import assert from "node:assert/strict";
import test from "node:test";

import { maskBeneficiary } from "../beneficiary";
import { readCocoConfig, COCO_BENEFICIARY_HASH_SALT_ENV } from "../config";
import { SIMULATED_RECEIPT_BADGE } from "../copy";
import { applyTransition, formatBsMinorUnits } from "../intents";
import {
  createCocoRailAdapter,
  indicativeBsMinorUnits,
  PILOT_FIXTURE_QUOTE,
  QUOTE_TTL_SECONDS,
  SimulatedCocoRailAdapter,
} from "../simulated-adapter";
import type { SupplierPayoutRequest } from "../adapter";
import type { PaymentIntent } from "../types";

const NOW = 1_764_000_000;

const CONFIG = readCocoConfig({
  NEXT_PUBLIC_COCO_RAIL_MODE: "simulated",
  [COCO_BENEFICIARY_HASH_SALT_ENV]: "unit-test-salt",
});

const REQUEST: SupplierPayoutRequest = {
  orderRef: "PO-1042-1",
  orderState: "Released",
  solanaEntityRef: "order:PO-1042-1",
  amountUsdBaseUnits: "80000000",
  beneficiary: { phone: "0412-123-4567", document: "J-12345678-9", institutionCode: "0102" },
  caracasDate: "20261128",
  nowUnix: NOW,
};

function adapter(overrides: Partial<ConstructorParameters<typeof SimulatedCocoRailAdapter>[0]> = {}) {
  return new SimulatedCocoRailAdapter({ config: CONFIG, now: () => NOW + 1, ...overrides });
}

function quotedIntent(rail = adapter()): PaymentIntent {
  const created = rail.createSupplierPayout(REQUEST);
  assert.equal(created.ok, true, "fixture request must be accepted");
  return created.ok ? created.value : (undefined as unknown as PaymentIntent);
}

test("a payout leg is refused until Solana releases the order", () => {
  const rail = adapter();
  for (const orderState of ["Draft", "Escrowed", "Shipped", "Disputed", "Refunded"] as const) {
    const result = rail.createSupplierPayout({ ...REQUEST, orderState });
    assert.equal(result.ok, false, `${orderState} must not create an intent`);
    assert.equal(result.ok === false ? result.errorCode : null, "SOLANA_NOT_RELEASED");
  }
});

test("a released order produces a quoted, labelled, masked intent", () => {
  const result = adapter().createSupplierPayout(REQUEST);
  assert.equal(result.ok, true);
  if (!result.ok) return;

  const intent = result.value;
  assert.equal(intent.state, "quoted");
  assert.equal(intent.kind, "supplier_payout_bs");
  assert.equal(intent.mode, "simulated");
  assert.equal(intent.simulated, true);
  assert.equal(intent.amountUsdBaseUnits, "80000000");
  assert.equal(intent.fxQuoteSource, "fixture_indicative");
  assert.equal(intent.indicativeBsMinorUnits, "294000");
  assert.equal(formatBsMinorUnits(intent.indicativeBsMinorUnits), "2940.00");
  assert.equal(intent.quoteExpiresAtUnix, NOW + QUOTE_TTL_SECONDS);
  assert.equal(intent.opaqueReference, "FP-PO-1042-1");
  assert.equal(intent.cocoPayoutRef, null);

  const persisted = JSON.stringify(intent);
  assert.equal(persisted.includes("04121234567"), false);
  assert.equal(persisted.includes("12345678"), false);
  assert.equal(intent.beneficiary?.phoneMasked, "0412-***-4567");
});

test("desk, CI and a server render still settle in simulated mode", () => {
  // No browser here: the probe answered no_bridge, and simulation must not care.
  const rail = adapter();
  assert.equal(rail.bridgeStatus, "no_bridge");
  assert.equal(rail.mode, "simulated");

  const result = rail.submit(quotedIntent(rail));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.intent.state, "simulated_settled");
});

test("a simulated settlement says so and carries no real receipt id", () => {
  const rail = adapter();
  const result = rail.submit(quotedIntent(rail));
  assert.equal(result.ok, true);
  if (!result.ok) return;

  const settlement = result.value;
  assert.equal(settlement.simulated, true);
  assert.equal(settlement.receiptBadge, SIMULATED_RECEIPT_BADGE);
  assert.match(settlement.intent.cocoPayoutRef ?? "", /^sim-coco-[0-9a-f]{12}$/);
  assert.equal(settlement.intent.cocoAnnotationRef, "FP-PO-1042-1");
  assert.equal(settlement.activityNote, "Fiapact · Liquidación pedido FP-PO-1042-1");

  for (const text of [settlement.receiptBadge, settlement.activityNote]) {
    assert.equal(/\benviado\b|\bpagado\b/i.test(text), false, "a simulated receipt never claims delivery");
    assert.equal(text.includes("0412"), false);
    assert.equal(text.includes("12345678"), false);
  }
});

test("an invalid destination is refused without echoing it", () => {
  const result = adapter().createSupplierPayout({
    ...REQUEST,
    beneficiary: { phone: "0400-999-9999", document: "Z-1", institutionCode: "12" },
  });
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.equal(result.errorCode, "INVALID_BENEFICIARY");
  assert.equal(result.detail.includes("0400"), false);
  assert.equal(result.detail.includes("999"), false);
});

test("a duplicated leg is refused instead of paid twice", () => {
  const rail = adapter();
  const settled = rail.submit(quotedIntent(rail));
  assert.equal(settled.ok, true);
  if (!settled.ok) return;

  const again = rail.createSupplierPayout(REQUEST, [settled.value.intent]);
  assert.equal(again.ok, false);
  assert.equal(again.ok === false ? again.errorCode : null, "DUPLICATE_INTENT");

  const secondSubmit = rail.submit(settled.value.intent, [settled.value.intent]);
  assert.equal(secondSubmit.ok, false);
  assert.equal(secondSubmit.ok === false ? secondSubmit.errorCode : null, "DUPLICATE_INTENT");
});

test("a stale indicative quote cannot settle", () => {
  const rail = adapter({ now: () => NOW + QUOTE_TTL_SECONDS + 1 });
  const result = rail.submit(quotedIntent(adapter()));
  assert.equal(result.ok, false);
  assert.equal(result.ok === false ? result.errorCode : null, "QUOTE_EXPIRED");
});

test("an uncertain network parks the intent and forbids a blind retry", () => {
  const rail = adapter();
  const quoted = quotedIntent(rail);
  const awaiting = applyTransition(quoted, "awaiting_bridge_approval", NOW + 2);
  const submitted = applyTransition(awaiting, "submitted_to_coco", NOW + 3);

  const retry = rail.submit(submitted);
  assert.equal(retry.ok, false);
  assert.equal(retry.ok === false ? retry.errorCode : null, "NETWORK_UNCERTAIN");

  const parked = rail.markNetworkUncertain(submitted);
  assert.equal(parked.state, "reconciliation_mismatch");
  assert.equal(parked.errorCode, "NETWORK_UNCERTAIN");

  const afterParking = rail.submit(parked);
  assert.equal(afterParking.ok, false);
  assert.equal(afterParking.ok === false ? afterParking.errorCode : null, "NETWORK_UNCERTAIN");
  // Nothing was invented on the way out: no receipt id was minted by a retry.
  assert.equal(parked.cocoPayoutRef, null);
});

test("a live-only state is either blocked or parked, never simulated", () => {
  const rail = adapter();
  const quoted = quotedIntent(rail);
  const awaiting = applyTransition(quoted, "awaiting_bridge_approval", NOW + 2);
  const submitted = applyTransition(awaiting, "submitted_to_coco", NOW + 3);
  const escrowed = applyTransition(submitted, "coco_escrowed", NOW + 4);

  const awaitingResult = rail.submit(awaiting);
  assert.equal(awaitingResult.ok, false);
  assert.equal(
    awaitingResult.ok === false ? awaitingResult.errorCode : null,
    "MAINNET_BLOCKED_IN_PILOT",
  );

  for (const intent of [submitted, escrowed]) {
    const result = rail.submit(intent);
    assert.equal(result.ok, false);
    assert.equal(
      result.ok === false ? result.errorCode : null,
      "NETWORK_UNCERTAIN",
      `${intent.state} may already have moved value; it must park, not settle`,
    );
  }
});

test("off mode refuses everything with RAIL_OFF", () => {
  const rail = adapter({ config: readCocoConfig({ NEXT_PUBLIC_COCO_RAIL_MODE: "off" }) });
  assert.equal(rail.mode, "off");

  const created = rail.createSupplierPayout(REQUEST);
  assert.equal(created.ok, false);
  assert.equal(created.ok === false ? created.errorCode : null, "RAIL_OFF");

  const submitted = rail.submit(quotedIntent(adapter()));
  assert.equal(submitted.ok, false);
  assert.equal(submitted.ok === false ? submitted.errorCode : null, "RAIL_OFF");

  const note = rail.activityNotePreview(quotedIntent(adapter()));
  assert.equal(note.ok, false);
  assert.equal(note.ok === false ? note.errorCode : null, "RAIL_OFF");
});

test("bridge-readonly reports the bridge but never moves value", () => {
  const config = readCocoConfig({
    NEXT_PUBLIC_COCO_RAIL_MODE: "bridge-readonly",
    [COCO_BENEFICIARY_HASH_SALT_ENV]: "unit-test-salt",
  });

  const withoutBridge = new SimulatedCocoRailAdapter({ config, bridgeStatus: "no_bridge" });
  assert.equal(withoutBridge.mode, "bridge-readonly");
  const blocked = withoutBridge.createSupplierPayout(REQUEST);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.ok === false ? blocked.errorCode : null, "NO_BRIDGE");

  const withBridge = new SimulatedCocoRailAdapter({ config, bridgeStatus: "available" });
  const reviewed = withBridge.createSupplierPayout(REQUEST);
  assert.equal(reviewed.ok, true);
  if (!reviewed.ok) return;
  assert.equal(reviewed.value.state, "draft", "a read-only probe never quotes");
  assert.equal(reviewed.value.indicativeBsMinorUnits, null);

  const submitted = withBridge.submit(reviewed.value);
  assert.equal(submitted.ok, false);
  assert.equal(submitted.ok === false ? submitted.errorCode : null, "NO_BRIDGE");
  assert.equal(
    submitted.ok === false ? submitted.detail : "",
    "bridge-readonly mode never moves value",
  );
});

test("the activity note preview is non-PII for every pilot kind", () => {
  const rail = adapter();
  const intent = quotedIntent(rail);

  const supplier = rail.activityNotePreview(intent);
  assert.equal(supplier.ok, true);
  assert.equal(supplier.ok ? supplier.value : "", "Fiapact · Liquidación pedido FP-PO-1042-1");

  const close = rail.activityNotePreview({
    ...intent,
    kind: "borrower_daily_close",
    caracasDate: "20261128",
  });
  assert.equal(close.ok, true);
  assert.equal(close.ok ? close.value : "", "Fiapact · Cierre del día 20261128");

  const unsupported = rail.activityNotePreview({ ...intent, kind: "funder_funding_ramp" });
  assert.equal(unsupported.ok, false);
});

test("the indicative conversion is integer-only and rounds down", () => {
  assert.equal(indicativeBsMinorUnits("1000000", PILOT_FIXTURE_QUOTE), "3675");
  assert.equal(indicativeBsMinorUnits("80000000", PILOT_FIXTURE_QUOTE), "294000");
  assert.equal(indicativeBsMinorUnits("1", PILOT_FIXTURE_QUOTE), "0");
  assert.equal(indicativeBsMinorUnits("1500000", { bsMinorUnits: "1", perUsdBaseUnits: "3" }), "500000");
  assert.throws(
    () => indicativeBsMinorUnits("1000000", { bsMinorUnits: "1", perUsdBaseUnits: "0" }),
    /must not be zero/,
  );
});

test("an adapter with no quote rate still settles, without inventing a figure", () => {
  const rail = adapter({ indicativeQuote: null });
  const created = rail.createSupplierPayout(REQUEST);
  assert.equal(created.ok, true);
  if (!created.ok) return;

  assert.equal(created.value.state, "quoted");
  assert.equal(created.value.indicativeBsMinorUnits, null);
  assert.equal(created.value.fxQuoteSource, "unavailable");
  assert.equal(created.value.quoteExpiresAtUnix, null);

  const settled = rail.submit(created.value);
  assert.equal(settled.ok, true);
  if (!settled.ok) return;
  assert.equal(settled.value.intent.state, "simulated_settled");
  // No Bs figure is shown, and none is made up on the way out.
  assert.equal(settled.value.intent.indicativeBsMinorUnits, null);
});

test("the factory ships exactly one adapter, and it is the simulated one", () => {
  const rail = createCocoRailAdapter({ config: CONFIG });
  assert.equal(rail.mode, "simulated");
  assert.equal(rail.bridgeStatus, "no_bridge");
  assert.equal(maskBeneficiary(REQUEST.beneficiary, CONFIG.beneficiaryHashSalt).institutionCode, "0102");
});
