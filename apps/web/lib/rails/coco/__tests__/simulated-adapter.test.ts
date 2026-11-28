import assert from "node:assert/strict";
import test from "node:test";

import { maskBeneficiary } from "../beneficiary";
import { readCocoConfig, COCO_BENEFICIARY_HASH_SALT_ENV } from "../config";
import {
  CHECKOUT_ACTIVITY_NOTE,
  SIMULATED_RECONCILED_BADGE,
  SIMULATED_RECEIPT_BADGE,
} from "../copy";
import { applyTransition, formatBsMinorUnits } from "../intents";
import {
  caracasDateFor,
  createCocoRailAdapter,
  indicativeBsMinorUnits,
  PILOT_FIXTURE_QUOTE,
  QUOTE_TTL_SECONDS,
  SimulatedCocoRailAdapter,
  type SimulatedAdapterOptions,
} from "../simulated-adapter";
import type { CustomerCheckoutRequest, SupplierPayoutRequest } from "../adapter";
import type { PaymentIntent } from "../types";

// 2026-11-28T12:00:00 in Caracas (UTC-4), so every fixture date agrees with the clock.
const NOW = 1_795_881_600;

const CONFIG = readCocoConfig({
  NEXT_PUBLIC_COCO_RAIL_MODE: "simulated",
  [COCO_BENEFICIARY_HASH_SALT_ENV]: "unit-test-salt",
});

/** The primary path: a customer paying this sale inside Fiapact. */
const CHECKOUT: CustomerCheckoutRequest = {
  saleRef: "PO-1042-1",
  solanaEntityRef: "order:PO-1042-1",
  amountUsdBaseUnits: "80000000",
  caracasDate: "20261128",
  nowUnix: NOW,
};

/** The blocked path. Released, so only the capability gate is left to refuse it. */
const PAYOUT: SupplierPayoutRequest = {
  orderRef: "PO-1042-1",
  orderState: "Released",
  solanaEntityRef: "order:PO-1042-1",
  amountUsdBaseUnits: "80000000",
  beneficiary: { phone: "0412-123-4567", document: "J-12345678-9", institutionCode: "0102" },
  caracasDate: "20261128",
  nowUnix: NOW,
};

function adapter(overrides: Partial<SimulatedAdapterOptions> = {}): SimulatedCocoRailAdapter {
  return new SimulatedCocoRailAdapter({ config: CONFIG, now: () => NOW + 1, ...overrides });
}

function quotedCheckout(rail = adapter()): PaymentIntent {
  const created = rail.createCustomerCheckout(CHECKOUT);
  assert.equal(created.ok, true, "a well formed checkout must be accepted");
  return created.ok ? created.value : (undefined as unknown as PaymentIntent);
}

test("the primary rail is a customer checkout inside Fiapact", () => {
  const result = adapter().createCustomerCheckout(CHECKOUT);
  assert.equal(result.ok, true);
  if (!result.ok) return;

  const intent = result.value;
  assert.equal(intent.kind, "customer_checkout_pm");
  assert.equal(intent.state, "quoted");
  assert.equal(intent.mode, "simulated");
  assert.equal(intent.simulated, true);
  assert.equal(intent.amountUsdBaseUnits, "80000000");
  assert.equal(intent.fxQuoteSource, "fixture_indicative");
  assert.equal(intent.indicativeBsMinorUnits, "294000");
  assert.equal(formatBsMinorUnits(intent.indicativeBsMinorUnits), "2940.00");
  assert.equal(intent.quoteExpiresAtUnix, NOW + QUOTE_TTL_SECONDS);
  assert.equal(intent.opaqueReference, "FP-PO-1042-1");
  assert.equal(intent.cocoPayoutRef, null);
});

test("the checkout path carries no beneficiary and therefore no personal data", () => {
  const quoted = quotedCheckout();
  assert.equal(quoted.beneficiary, null);
  assert.equal(quoted.lastRailReceipt, null);

  const persisted = JSON.stringify(quoted);
  assert.equal(persisted.includes("0412"), false);
  assert.equal(persisted.includes("institutionCode"), false);
  assert.equal(persisted.includes("phoneMasked"), false);
});

test("a checkout in a plain browser reaches processing, never settlement", () => {
  const rail = adapter();
  assert.equal(rail.bridgeStatus, "no_bridge");
  assert.equal(rail.mode, "simulated");

  const result = rail.submit(quotedCheckout(rail));
  assert.equal(result.ok, true);
  if (!result.ok) return;

  // Pilot mirror of the documented answer: the leg is in process, not delivered.
  assert.equal(result.value.intent.state, "simulated_processing");
  assert.equal(result.value.simulated, true);
  assert.equal(result.value.finalized, false);
  assert.equal(result.value.reconciliationRequired, true);
  assert.equal(result.value.receiptBadge, SIMULATED_RECEIPT_BADGE);
  assert.match(result.value.intent.cocoPayoutRef ?? "", /^sim-coco-[0-9a-f]{12}$/);
  assert.equal(result.value.intent.cocoAnnotationRef, "FP-PO-1042-1");
  assert.equal(result.value.activityNote, CHECKOUT_ACTIVITY_NOTE);

  // The receipt mirrors the documented shape and pins finality to false.
  const receipt = result.value.processingReceipt;
  assert.equal(receipt.status, "processing");
  assert.equal(receipt.finalityVerified, false);
  assert.equal(receipt.reference, "FP-PO-1042-1");
  assert.equal(receipt.amountUsdBaseUnits, "80000000");
  assert.equal(receipt.amountBsMinorUnits, "294000");
  assert.match(receipt.transactionId, /^sim-coco-tx-[0-9a-f]{12}$/);
  assert.match(receipt.escrowOrderId, /^sim-coco-escrow-[0-9a-f]{12}$/);
  assert.deepEqual(result.value.intent.lastRailReceipt, receipt);
});

test("the explicit pilot reconciliation step closes the demo, not a payment", () => {
  const rail = adapter();
  const processing = rail.submit(quotedCheckout(rail));
  assert.equal(processing.ok, true);
  if (!processing.ok) return;

  const reconciled = rail.reconcile(processing.value.intent);
  assert.equal(reconciled.ok, true);
  if (!reconciled.ok) return;

  assert.equal(reconciled.value.intent.state, "simulated_reconciled");
  // Still no money movement, so still not a settled payment.
  assert.equal(reconciled.value.finalized, false);
  assert.equal(reconciled.value.reconciliationRequired, false);
  assert.equal(reconciled.value.receiptBadge, SIMULATED_RECONCILED_BADGE);

  // A second reconciliation is not a legal edge.
  const again = rail.reconcile(reconciled.value.intent);
  assert.equal(again.ok, false);

  // A quoted intent cannot skip the processing step.
  const skipped = rail.reconcile(quotedCheckout(rail));
  assert.equal(skipped.ok, false);
});

test("a live processing leg cannot be reconciled by a pilot step", () => {
  const rail = adapter();
  const quoted = quotedCheckout(rail);
  const awaiting = applyTransition(quoted, "awaiting_coco_approval", NOW + 2);
  const submitted = applyTransition(awaiting, "submitted_to_coco", NOW + 3);
  const processing = applyTransition(submitted, "processing", NOW + 4);

  const result = rail.reconcile(processing);
  assert.equal(result.ok, false);
  assert.equal(result.ok === false ? result.errorCode : null, "FINALITY_UNAVAILABLE");
});

test("a simulated receipt never claims the payment was delivered", () => {
  const rail = adapter();
  const submitted = rail.submit(quotedCheckout(rail));
  assert.equal(submitted.ok, true);
  if (!submitted.ok) return;

  for (const text of [submitted.value.receiptBadge, submitted.value.activityNote]) {
    assert.equal(/\benviado\b|\bpagado\b/i.test(text), false, "no delivery claim");
  }
  assert.equal(/\benviado\b|\bpagado\b/i.test(SIMULATED_RECONCILED_BADGE), false);
});

test("a duplicate checkout is refused instead of charged twice", () => {
  const rail = adapter();
  const submitted = rail.submit(quotedCheckout(rail));
  assert.equal(submitted.ok, true);
  if (!submitted.ok) return;

  const committed = submitted.value.intent;
  const again = rail.createCustomerCheckout(CHECKOUT, [committed]);
  assert.equal(again.ok, false);
  assert.equal(again.ok === false ? again.errorCode : null, "DUPLICATE_INTENT");

  // The in-process leg is already committed, so re-submitting is a duplicate too.
  const resubmit = rail.submit(committed, [committed]);
  assert.equal(resubmit.ok, false);
  assert.equal(resubmit.ok === false ? resubmit.errorCode : null, "DUPLICATE_INTENT");
  assert.equal(rail.submit(committed).ok, false, "a processing leg is never re-submitted");

  const reconcile = rail.reconcile(committed, [committed]);
  assert.equal(reconcile.ok, false);
  assert.equal(reconcile.ok === false ? reconcile.errorCode : null, "DUPLICATE_INTENT");

  // A second leg of the same sale is a different intent, so it is not blocked.
  const secondLeg = rail.createCustomerCheckout({ ...CHECKOUT, legIndex: 1 }, [committed]);
  assert.equal(secondLeg.ok, true);
});

test("a stale indicative quote cannot settle", () => {
  const rail = adapter({ now: () => NOW + QUOTE_TTL_SECONDS + 1 });
  const result = rail.submit(quotedCheckout(adapter()));
  assert.equal(result.ok, false);
  assert.equal(result.ok === false ? result.errorCode : null, "QUOTE_EXPIRED");
});

test("an uncertain network parks the checkout and forbids a blind retry", () => {
  const rail = adapter();
  const quoted = quotedCheckout(rail);
  const awaiting = applyTransition(quoted, "awaiting_coco_approval", NOW + 2);
  const submitted = applyTransition(awaiting, "submitted_to_coco", NOW + 3);

  const retry = rail.submit(submitted);
  assert.equal(retry.ok, false);
  assert.equal(retry.ok === false ? retry.errorCode : null, "NETWORK_UNCERTAIN");

  const parked = rail.markNetworkUncertain(submitted);
  assert.equal(parked.state, "reconciliation_required");
  assert.equal(parked.errorCode, "NETWORK_UNCERTAIN");
  assert.equal(parked.cocoPayoutRef, null);

  const afterParking = rail.submit(parked);
  assert.equal(afterParking.ok, false);
  assert.equal(afterParking.ok === false ? afterParking.errorCode : null, "NETWORK_UNCERTAIN");
});

test("every supplier payout is blocked: customer charging is proven, settlement is not", () => {
  const result = adapter().createSupplierPayout(PAYOUT);
  assert.equal(result.ok, false, "the pilot must not prepare a platform-to-business payout");
  if (result.ok) return;

  assert.equal(result.errorCode, "BLOCKED_UNVERIFIED_FLOW");
  // The demoted leg is parked in its refusal state, and it carries no destination.
  assert.equal(result.blockedIntent?.state, "blocked_unverified");
  assert.equal(result.blockedIntent?.errorCode, "BLOCKED_UNVERIFIED_FLOW");
  assert.equal(result.blockedIntent?.beneficiary, null);
  // The destination in the request must never appear in the refusal.
  assert.equal(result.detail.includes("0412"), false);
  assert.equal(result.detail.includes("12345678"), false);
  assert.equal(JSON.stringify(result).includes("0412"), false);
  assert.equal(JSON.stringify(result).includes("J-12345678-9"), false);
});

test("the supplier gate still reports the Solana precondition first", () => {
  for (const orderState of ["Draft", "Escrowed", "Shipped", "Disputed", "Refunded"] as const) {
    const result = adapter().createSupplierPayout({ ...PAYOUT, orderState });
    assert.equal(result.ok, false, `${orderState} must not create an intent`);
    assert.equal(result.ok === false ? result.errorCode : null, "SOLANA_NOT_RELEASED");
  }
});

test("off mode refuses every path with RAIL_OFF", () => {
  const rail = adapter({ config: readCocoConfig({ NEXT_PUBLIC_COCO_RAIL_MODE: "off" }) });
  assert.equal(rail.mode, "off");

  const checkout = rail.createCustomerCheckout(CHECKOUT);
  assert.equal(checkout.ok, false);
  assert.equal(checkout.ok === false ? checkout.errorCode : null, "RAIL_OFF");

  const payout = rail.createSupplierPayout(PAYOUT);
  assert.equal(payout.ok, false);
  assert.equal(payout.ok === false ? payout.errorCode : null, "RAIL_OFF");

  const submitted = rail.submit(quotedCheckout(adapter()));
  assert.equal(submitted.ok, false);
  assert.equal(submitted.ok === false ? submitted.errorCode : null, "RAIL_OFF");

  const note = rail.activityNotePreview(quotedCheckout(adapter()));
  assert.equal(note.ok, false);
  assert.equal(note.ok === false ? note.errorCode : null, "RAIL_OFF");
});

test("bridge-readonly reports a transport but never moves value", () => {
  const config = readCocoConfig({
    NEXT_PUBLIC_COCO_RAIL_MODE: "bridge-readonly",
    [COCO_BENEFICIARY_HASH_SALT_ENV]: "unit-test-salt",
  });

  const withoutTransport = new SimulatedCocoRailAdapter({ config, bridgeStatus: "no_bridge" });
  assert.equal(withoutTransport.mode, "bridge-readonly");
  const blocked = withoutTransport.createCustomerCheckout(CHECKOUT);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.ok === false ? blocked.errorCode : null, "NO_BRIDGE");

  const withTransport = new SimulatedCocoRailAdapter({ config, bridgeStatus: "available" });
  const reviewed = withTransport.createCustomerCheckout(CHECKOUT);
  assert.equal(reviewed.ok, true);
  if (!reviewed.ok) return;
  assert.equal(reviewed.value.state, "draft", "a read-only probe never quotes");
  assert.equal(reviewed.value.indicativeBsMinorUnits, null);

  const submitted = withTransport.submit(reviewed.value);
  assert.equal(submitted.ok, false);
  assert.equal(submitted.ok === false ? submitted.errorCode : null, "NO_BRIDGE");
  assert.equal(
    submitted.ok === false ? submitted.detail : "",
    "bridge-readonly mode never moves value",
  );
});

test("a malformed checkout is refused without echoing it", () => {
  const rail = adapter();

  for (const bad of [
    { ...CHECKOUT, amountUsdBaseUnits: "80.00" },
    { ...CHECKOUT, amountUsdBaseUnits: "-1" },
    { ...CHECKOUT, saleRef: "" },
    { ...CHECKOUT, caracasDate: "28/11/2026" },
    { ...CHECKOUT, caracasDate: "" },
    { ...CHECKOUT, caracasDate: "20261340" },
  ]) {
    const result = rail.createCustomerCheckout(bad);
    assert.equal(result.ok, false, `${JSON.stringify(bad.amountUsdBaseUnits)} must be refused`);
  }
});

test("the activity note preview is non-PII for every pilot kind", () => {
  const rail = adapter();
  const intent = quotedCheckout(rail);

  const checkout = rail.activityNotePreview(intent);
  assert.equal(checkout.ok, true);
  assert.equal(checkout.ok ? checkout.value : "", CHECKOUT_ACTIVITY_NOTE);

  const close = rail.activityNotePreview({
    ...intent,
    kind: "borrower_daily_close",
    caracasDate: "20261128",
  });
  assert.equal(close.ok, true);
  assert.equal(close.ok ? close.value : "", "Fiapact · Cierre del día 20261128");

  const payout = rail.activityNotePreview({ ...intent, kind: "supplier_payout_bs" });
  assert.equal(payout.ok, true);
  assert.equal(payout.ok ? payout.value : "", "Fiapact · Liquidación pedido FP-PO-1042-1");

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
  const created = rail.createCustomerCheckout(CHECKOUT);
  assert.equal(created.ok, true);
  if (!created.ok) return;

  assert.equal(created.value.state, "quoted");
  assert.equal(created.value.indicativeBsMinorUnits, null);
  assert.equal(created.value.fxQuoteSource, "unavailable");
  assert.equal(created.value.quoteExpiresAtUnix, null);

  const submitted = rail.submit(created.value);
  assert.equal(submitted.ok, true);
  if (!submitted.ok) return;
  assert.equal(submitted.value.intent.state, "simulated_processing");
  assert.equal(submitted.value.intent.indicativeBsMinorUnits, null);
  // No quote means no invented figure, not even inside the receipt.
  assert.equal(submitted.value.processingReceipt.amountBsMinorUnits, "0");
});

test("the factory ships exactly one adapter, and it is the simulated one", () => {
  const rail = createCocoRailAdapter({ config: CONFIG });
  assert.equal(rail.mode, "simulated");
  assert.equal(rail.bridgeStatus, "no_bridge");
  assert.equal(maskBeneficiary(PAYOUT.beneficiary, CONFIG.beneficiaryHashSalt).institutionCode, "0102");
});

test("the Caracas business date helper is the app-wide one", () => {
  // 2026-11-28T12:00:00Z is still 2026-11-28 in Caracas (UTC-4).
  assert.equal(caracasDateFor(NOW), "20261128");
});
