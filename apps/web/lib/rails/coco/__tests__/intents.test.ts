import assert from "node:assert/strict";
import test from "node:test";

import { maskBeneficiary } from "../beneficiary";
import {
  addBaseUnits,
  applyAcceptedProcessing,
  applyBlockedUnverified,
  applyFinalityUnavailable,
  applyNetworkUncertain,
  applySimulatedProcessing,
  applyTransition,
  assertBaseUnits,
  assertNoDuplicateIntent,
  buildIdempotencyKey,
  canTransition,
  confirmReconciledSettlement,
  confirmSimulatedReconciled,
  createPaymentIntent,
  DUPLICATE_BLOCKING_STATES,
  findDuplicateIntent,
  formatBsMinorUnits,
  formatUsdBaseUnits,
  guardSupplierPayoutReleased,
  IllegalIntentTransitionError,
  INTENT_TRANSITIONS,
  interpretLivePayoutOutcome,
  isBlindRetryForbidden,
  isFinalizedSettlement,
  isTerminalState,
  makeOpaqueReference,
  refreshQuote,
  type CreateIntentInput,
} from "../intents";
import {
  CocoRailError,
  PAYMENT_INTENT_KINDS,
  PAYMENT_INTENT_STATES,
  type PaymentIntent,
} from "../types";

// 2026-11-28T12:00:00 in Caracas (UTC-4): fixture dates and clock agree.
const NOW = 1_795_881_600;

const BENEFICIARY = maskBeneficiary(
  { phone: "0412-123-4567", document: "J-12345678-9", institutionCode: "0102" },
  "unit-test-salt",
);

const INPUT: CreateIntentInput = {
  kind: "supplier_payout_bs",
  mode: "simulated",
  amountUsdBaseUnits: "80000000",
  orderRef: "PO-1042-1",
  solanaEntityRef: "order:PO-1042-1",
  beneficiary: BENEFICIARY,
  caracasDate: "20261128",
  nowUnix: NOW,
  simulated: true,
};

function newIntent(overrides: Partial<CreateIntentInput> = {}): PaymentIntent {
  return createPaymentIntent({ ...INPUT, ...overrides });
}

/** Walk an intent to a state through legal edges only. */
function toQuoted(): PaymentIntent {
  const intent = newIntent();
  return refreshQuote(intent, { indicativeBsMinorUnits: "294000", quoteExpiresAtUnix: NOW + 120 }, NOW);
}

function toSubmittedToCoco(): PaymentIntent {
  const quoted = toQuoted();
  const awaiting = applyTransition(quoted, "awaiting_coco_approval", NOW);
  return applyTransition(awaiting, "submitted_to_coco", NOW);
}

function toProcessing(): PaymentIntent {
  return applyTransition(toSubmittedToCoco(), "processing", NOW + 1);
}

function toReconciliationRequired(): PaymentIntent {
  return applyFinalityUnavailable(toProcessing(), NOW + 2);
}

test("customer checkout by Pago Movil is the primary intent kind", () => {
  // Product constraint: the MVP runs inside Fiapact, so the first kind is the
  // customer paying a merchant there — not a payout to a business.
  assert.equal(PAYMENT_INTENT_KINDS[0], "customer_checkout_pm");
  assert.equal(PAYMENT_INTENT_KINDS.includes("supplier_payout_bs"), true);
  assert.equal(PAYMENT_INTENT_KINDS.indexOf("supplier_payout_bs") > 0, true);
  assert.deepEqual([...PAYMENT_INTENT_KINDS], [
    "customer_checkout_pm",
    "borrower_daily_close",
    "funder_funding_ramp",
    "supplier_payout_bs",
  ]);
});

test("the state union keeps processing and simulation apart", () => {
  // Spec 008 §5.1: honest live processing, an explicit reconciliation state, and a
  // pilot mirror that never reuses the live names.
  for (const state of [
    "processing",
    "reconciliation_required",
    "simulated_processing",
    "simulated_reconciled",
    "blocked_unverified",
  ] as const) {
    assert.equal(PAYMENT_INTENT_STATES.includes(state), true, `${state} must exist`);
  }
  for (const retired of [
    "simulated_settled",
    "coco_escrowed",
    "reconciliation_mismatch",
    "awaiting_bridge_approval",
    "coco_escrow_refunded",
  ]) {
    assert.equal(
      (PAYMENT_INTENT_STATES as readonly string[]).includes(retired),
      false,
      `${retired} must not exist any more`,
    );
  }
});

test("an intent starts in draft with a deterministic identity", () => {
  const intent = newIntent();
  assert.equal(intent.state, "draft");
  assert.equal(intent.amountUsdBaseUnits, "80000000");
  assert.equal(intent.simulated, true);
  assert.equal(intent.fxQuoteSource, "unavailable");
  assert.equal(intent.indicativeBsMinorUnits, null);
  assert.equal(intent.opaqueReference, "FP-PO-1042-1");
  assert.equal(intent.intentId, `intent_${intent.idempotencyKey.slice(0, 16)}`);
  assert.match(intent.idempotencyKey, /^[0-9a-f]{64}$/);
  assert.equal(intent.errorCode, null);
  assert.equal(intent.createdAtUnix, NOW);
  assert.equal(intent.updatedAtUnix, NOW);
});

test("the idempotency key depends on the leg, never on the click", () => {
  const first = buildIdempotencyKey({
    kind: "supplier_payout_bs",
    solanaEntityRef: "order:PO-1042-1",
    legIndex: 0,
  });
  const again = buildIdempotencyKey({
    kind: "supplier_payout_bs",
    solanaEntityRef: "order:PO-1042-1",
    legIndex: 0,
  });
  const secondLeg = buildIdempotencyKey({
    kind: "supplier_payout_bs",
    solanaEntityRef: "order:PO-1042-1",
    legIndex: 1,
  });
  const otherKind = buildIdempotencyKey({
    kind: "borrower_daily_close",
    solanaEntityRef: "order:PO-1042-1",
    legIndex: 0,
  });

  assert.equal(first, again);
  assert.notEqual(first, secondLeg);
  assert.notEqual(first, otherKind);
  assert.equal(newIntent().idempotencyKey, first);
  assert.equal(newIntent({ nowUnix: NOW + 5000 }).idempotencyKey, first);
});

test("the idempotency key refuses meaningless inputs", () => {
  assert.throws(
    () => buildIdempotencyKey({ kind: "supplier_payout_bs", solanaEntityRef: "x", legIndex: -1 }),
    /legIndex/,
  );
  assert.throws(
    () => buildIdempotencyKey({ kind: "supplier_payout_bs", solanaEntityRef: "  ", legIndex: 0 }),
    /solanaEntityRef/,
  );
});

test("the transition table is exhaustive and terminal states are terminal", () => {
  for (const state of PAYMENT_INTENT_STATES) {
    assert.ok(Array.isArray(INTENT_TRANSITIONS[state]), `${state} must declare its edges`);
  }
  for (const state of [
    "settled",
    "simulated_reconciled",
    "no_bridge_blocked",
    "rejected_by_user",
    "refunded_verified",
    "failed_terminal",
    "blocked_unverified",
  ] as const) {
    assert.deepEqual(INTENT_TRANSITIONS[state], []);
    assert.equal(isTerminalState(state), true);
  }
  assert.equal(isTerminalState("quoted"), false);
});

test("every declared edge applies, and the diagram's happy path walks", () => {
  const quoted = toQuoted();
  assert.equal(quoted.state, "quoted");
  assert.equal(quoted.fxQuoteSource, "fixture_indicative");
  assert.equal(quoted.indicativeBsMinorUnits, "294000");

  // Pilot mirror: quoted -> simulated_processing -> simulated_reconciled, and the
  // second edge is only taken by an explicit reconciliation step.
  const simulated = applySimulatedProcessing(quoted, NOW + 10);
  assert.equal(simulated.state, "simulated_processing");
  assert.equal(confirmSimulatedReconciled(simulated, NOW + 11).state, "simulated_reconciled");

  // Live mirror: no edge from `processing` to `settled`.
  const awaiting = applyTransition(quoted, "awaiting_coco_approval", NOW + 10);
  const submitted = applyTransition(awaiting, "submitted_to_coco", NOW + 11);
  const processing = applyAcceptedProcessing(submitted, NOW + 12);
  assert.equal(processing.state, "processing");
  const parked = applyFinalityUnavailable(processing, NOW + 13);
  assert.equal(parked.state, "reconciliation_required");
  assert.equal(parked.errorCode, "FINALITY_UNAVAILABLE");

  const retryable = applyTransition(awaiting, "failed_retryable", NOW + 12);
  assert.equal(
    applyTransition(retryable, "awaiting_coco_approval", NOW + 13).state,
    "awaiting_coco_approval",
  );

  const blocked = applyTransition(newIntent(), "no_bridge_blocked", NOW + 1, "NO_BRIDGE");
  assert.equal(blocked.state, "no_bridge_blocked");
  assert.equal(blocked.errorCode, "NO_BRIDGE");

  const demoted = applyBlockedUnverified(newIntent(), NOW + 1);
  assert.equal(demoted.state, "blocked_unverified");
  assert.equal(demoted.errorCode, "BLOCKED_UNVERIFIED_FLOW");

  const expired = applyTransition(quoted, "quote_expired", NOW + 200, "QUOTE_EXPIRED");
  assert.equal(
    refreshQuote(expired, { indicativeBsMinorUnits: "1", quoteExpiresAtUnix: NOW + 400 }, NOW + 201)
      .state,
    "quoted",
  );
  assert.equal(applyTransition(parked, "refunded_verified", NOW + 20).state, "refunded_verified");
  assert.equal(applyTransition(awaiting, "rejected_by_user", NOW + 20).state, "rejected_by_user");
  assert.equal(applyTransition(parked, "failed_terminal", NOW + 21).state, "failed_terminal");
});

test("processing can never be read as settled", () => {
  const processing = toProcessing();
  assert.equal(canTransition("processing", "settled"), false);
  assert.equal(canTransition("submitted_to_coco", "settled"), false);
  assert.equal(canTransition("processing", "simulated_reconciled"), false);
  assert.throws(() => applyTransition(processing, "settled", NOW + 5), IllegalIntentTransitionError);
  assert.throws(
    () => applyTransition(toSubmittedToCoco(), "settled", NOW + 5),
    /illegal PaymentIntent transition: submitted_to_coco -> settled/,
  );
  assert.throws(
    () => applyTransition(processing, "simulated_reconciled", NOW + 5),
    IllegalIntentTransitionError,
  );
});

test("illegal edges throw instead of silently doing nothing", () => {
  const draft = newIntent();
  assert.equal(canTransition("draft", "settled"), false);
  assert.throws(() => applyTransition(draft, "settled", NOW), IllegalIntentTransitionError);
  assert.throws(
    () => applyTransition(draft, "simulated_reconciled", NOW),
    IllegalIntentTransitionError,
  );

  const simulated = confirmSimulatedReconciled(
    applySimulatedProcessing(toQuoted(), NOW),
    NOW + 1,
  );
  assert.throws(
    () => applyTransition(simulated, "submitted_to_coco", NOW),
    IllegalIntentTransitionError,
  );
  assert.throws(
    () => confirmReconciledSettlement(simulated, { railReference: "coco-payout-1", verifiedAtUnix: NOW }, NOW + 2),
    IllegalIntentTransitionError,
  );
});

test("a live answer never settles, not even when it says confirmed", () => {
  // Mapping a live answer never claims a settlement, not even for "confirmed".
  for (const raw of ["processing", "pending", "in_progress", "confirmed", "success", "completed"]) {
    const reading = interpretLivePayoutOutcome(raw);
    assert.equal(reading.final, false, `"${raw}" must not read as final`);
    assert.equal(reading.reconciliationRequired, true, `"${raw}" still needs a check`);
    assert.notEqual(reading.state, "settled", `"${raw}" must not propose a settlement`);
  }

  assert.equal(interpretLivePayoutOutcome("processing").reading, "still_processing");
  assert.equal(interpretLivePayoutOutcome("processing").state, "processing");
  assert.equal(interpretLivePayoutOutcome("confirmed").reading, "accepted_not_confirmed");
  assert.equal(interpretLivePayoutOutcome("confirmed").state, "reconciliation_required");
  assert.equal(interpretLivePayoutOutcome("refunded").reading, "no_money_moved");
  assert.equal(interpretLivePayoutOutcome("refunded").state, "refunded_verified");
  assert.equal(interpretLivePayoutOutcome("wat").reading, "unrecognized");
  assert.equal(interpretLivePayoutOutcome("wat").state, "reconciliation_required");
});

test("only a reconciled reference finalizes a settlement", () => {
  const parked = toReconciliationRequired();
  assert.equal(isFinalizedSettlement(parked), false);
  assert.equal(isFinalizedSettlement({ state: "simulated_reconciled" }), false);
  assert.equal(isFinalizedSettlement({ state: "processing" }), false);

  const settled = confirmReconciledSettlement(
    parked,
    { railReference: "coco-payout-9f2c11", verifiedAtUnix: NOW + 3 },
    NOW + 4,
  );
  assert.equal(settled.state, "settled");
  assert.equal(settled.cocoPayoutRef, "coco-payout-9f2c11");
  assert.equal(isFinalizedSettlement(settled), true);

  // A process that dropped the connection parks in the same place.
  const networkParked = applyNetworkUncertain(toSubmittedToCoco(), NOW + 3);
  assert.equal(
    confirmReconciledSettlement(
      networkParked,
      { railReference: "coco-payout-9f2c11", verifiedAtUnix: NOW + 4 },
      NOW + 5,
    ).state,
    "settled",
  );

  // A status string, an empty reference or a future timestamp is not evidence.
  for (const bad of [
    { railReference: "", verifiedAtUnix: NOW },
    { railReference: "confirmed", verifiedAtUnix: NOW },
    { railReference: "0412-123-4567", verifiedAtUnix: NOW },
    { railReference: "coco-payout-9f2c11", verifiedAtUnix: NOW + 999 },
  ]) {
    assert.throws(
      () => confirmReconciledSettlement(parked, bad, NOW + 43),
      /rail reference|unix second|in the future|raw Pago Movil identifier/,
      `${JSON.stringify(bad)} must not settle anything`,
    );
  }

  // Neither `processing` nor a quote is a settlement starting point.
  assert.throws(
    () => confirmReconciledSettlement(toProcessing(), { railReference: "coco-payout-1", verifiedAtUnix: NOW }, NOW + 44),
    IllegalIntentTransitionError,
  );
  assert.throws(
    () => confirmReconciledSettlement(toQuoted(), { railReference: "coco-payout-1", verifiedAtUnix: NOW }, NOW + 44),
    IllegalIntentTransitionError,
  );
});

test("a released Solana order is the only authorisation for a supplier leg", () => {
  assert.doesNotThrow(() => guardSupplierPayoutReleased("Released"));
  for (const state of ["Draft", "Escrowed", "Shipped", "Disputed", "Refunded"] as const) {
    assert.throws(
      () => guardSupplierPayoutReleased(state),
      (error: unknown) => error instanceof CocoRailError && error.code === "SOLANA_NOT_RELEASED",
      `${state} must block the payout leg`,
    );
  }
});

test("a duplicate leg is refused while the first one is committed", () => {
  const committed = confirmSimulatedReconciled(
    applySimulatedProcessing(toQuoted(), NOW),
    NOW,
  );
  const candidate = newIntent();

  assert.equal(findDuplicateIntent([committed], candidate)?.intentId, committed.intentId);
  assert.throws(
    () => assertNoDuplicateIntent([committed], candidate),
    (error: unknown) => error instanceof CocoRailError && error.code === "DUPLICATE_INTENT",
  );

  for (const state of DUPLICATE_BLOCKING_STATES) {
    const existing = { ...committed, state };
    assert.notEqual(findDuplicateIntent([existing], candidate), null, `${state} must block`);
  }

  const draftPeer = { ...committed, state: "draft" as const };
  assert.equal(findDuplicateIntent([draftPeer], candidate), null);
  assert.equal(findDuplicateIntent([], candidate), null);

  const otherLeg = newIntent({ legIndex: 1 });
  assert.equal(findDuplicateIntent([committed], otherLeg), null);
});

test("a lost connection parks the intent and forbids a blind retry", () => {
  const submitted = toSubmittedToCoco();
  const uncertain = applyNetworkUncertain(submitted, NOW + 30);

  assert.equal(uncertain.state, "reconciliation_required");
  assert.equal(uncertain.errorCode, "NETWORK_UNCERTAIN");
  assert.equal(isBlindRetryForbidden(uncertain), true);
  assert.equal(isBlindRetryForbidden(submitted), true);
  assert.equal(isBlindRetryForbidden(toQuoted()), false);

  // A processing leg parks the same way, and the parking spot only resolves
  // through reconciliation, never back to a retry.
  assert.equal(applyNetworkUncertain(toProcessing(), NOW + 30).state, "reconciliation_required");
  assert.equal(canTransition("reconciliation_required", "quoted"), false);
  assert.equal(canTransition("reconciliation_required", "simulated_reconciled"), false);
  assert.throws(() => applyNetworkUncertain(uncertain, NOW + 31), IllegalIntentTransitionError);
  assert.throws(() => applyNetworkUncertain(toQuoted(), NOW + 31), IllegalIntentTransitionError);
});

test("opaque references are derived, sanitized and strictly shaped", () => {
  assert.equal(makeOpaqueReference("PO-1042-1"), "FP-PO-1042-1");
  assert.equal(makeOpaqueReference("po 1042 1"), "FP-PO-1042-1");
  assert.equal(makeOpaqueReference("FP-PO1042-1"), "FP-PO1042-1");
  assert.throws(() => makeOpaqueReference(""), /cannot form an opaque rail reference/);
  assert.throws(() => makeOpaqueReference("!!"), /cannot form an opaque rail reference/);
});

test("amounts stay integer decimal strings, never floats", () => {
  assert.equal(assertBaseUnits("80000000", "amount"), "80000000");
  assert.equal(assertBaseUnits(" 0 ", "amount"), "0");

  for (const value of ["80.00", "-1", "0.5", "1e6", "0080", "", " 12 34 "]) {
    assert.throws(() => assertBaseUnits(value, "amount"), RangeError, `"${value}" must be refused`);
  }
  assert.throws(() => assertBaseUnits("18446744073709551616", "amount"), /exceeds u64/);

  assert.equal(formatUsdBaseUnits("80000000"), "80.00");
  assert.equal(formatUsdBaseUnits("1", 6), "0.000001");
  assert.equal(formatUsdBaseUnits("123456789012", 6), "123456.789012");
  assert.equal(formatBsMinorUnits("294000"), "2940.00");

  // Truncation, not rounding: a shown amount never exceeds the stored one.
  assert.equal(formatUsdBaseUnits("1999999"), "1.99");
  assert.equal(addBaseUnits("1", "999999999"), "1000000000");
  assert.equal(addBaseUnits("80000000", "1500000"), "81500000");
  // The classic float trap would answer 0.30000000000000004 here.
  assert.equal(formatUsdBaseUnits(addBaseUnits("100000", "200000")), "0.30");
});
