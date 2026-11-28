import assert from "node:assert/strict";
import test from "node:test";

import { evaluatePolicy } from "../src/evaluate.ts";
import type { Decision, OrderIntent, SkipDecision } from "../src/evaluate.ts";
import { ONE_UNIT, caracasDayIndex } from "../src/money.ts";
import { FIXTURE_NOW_SECS } from "../src/fixtures.ts";
import { carmenContext } from "./support.ts";

function only(decisions: readonly Decision[]): Decision {
  assert.equal(decisions.length, 1, `expected exactly one decision, got ${decisions.length}`);
  return decisions[0]!;
}

function expectOrder(context = carmenContext()): OrderIntent {
  const decision = only(evaluatePolicy(context).decisions);
  assert.equal(decision.kind, "order", `expected an order, got ${(decision as SkipDecision).code}`);
  return decision as OrderIntent;
}

function expectSkip(patch = {}, code?: string): SkipDecision {
  const decision = only(evaluatePolicy(carmenContext(patch)).decisions);
  assert.equal(decision.kind, "skip", `expected a skip, got an order of ${(decision as OrderIntent).qty}`);
  const skip = decision as SkipDecision;
  if (code) assert.equal(skip.code, code);
  return skip;
}

// ---------------------------------------------------------------- happy path

test("restocks exactly what sold: 30 cases for US$60.00", () => {
  const order = expectOrder();
  assert.equal(order.qty, 30);
  assert.equal(order.unitPrice, 2n * ONE_UNIT);
  assert.equal(order.total, 60n * ONE_UNIT);
  assert.equal(order.lineIndex, 0);
  assert.equal(order.skuCode, "FORRO-IP15");
  assert.equal(order.facts.spentTodayAfter, 60n * ONE_UNIT);
  assert.equal(order.facts.reserveBalance! - order.total, 20n * ONE_UNIT);
});

test("evaluatePolicy is pure: same context, same decisions, twice", () => {
  const context = carmenContext();
  const first = evaluatePolicy(context);
  const second = evaluatePolicy(context);
  assert.deepEqual(first, second);
  // The input is not mutated either.
  assert.equal(context.policy.spentToday, 0n);
});

test("stock exactly at the reorder point still reorders", () => {
  const order = expectOrder(carmenContext({ inventory: { onHand: 10 }, line: { reorderPoint: 10 } }));
  assert.equal(order.qty, 30);
});

// ------------------------------------------------------------ stock signals

test("stock above the reorder point does not reorder", () => {
  expectSkip({ inventory: { onHand: 11 } }, "AboveReorderPoint");
});

test("an order already in flight blocks a second one", () => {
  expectSkip({ inventory: { openOrderQty: 40 } }, "OrderInFlight");
});

test("no sales since the last restock means nothing to restock", () => {
  expectSkip({ inventory: { soldSinceRestock: 0, soldSinceRestockVerified: 0 } }, "NothingSoldSinceRestock");
});

test("verified-sales policies use only the verified count", () => {
  const order = expectOrder(
    carmenContext({
      policy: { requireVerifiedSales: true },
      inventory: { soldSinceRestock: 100, soldSinceRestockVerified: 12 },
    }),
  );
  assert.equal(order.qty, 12);
  assert.equal(order.facts.effectiveSold, 12);
});

test("a policy without verified-sales uses the declared total", () => {
  const order = expectOrder(
    carmenContext({
      policy: { requireVerifiedSales: false },
      inventory: { soldSinceRestock: 20, soldSinceRestockVerified: 5 },
    }),
  );
  assert.equal(order.qty, 20);
});

test("unknown verified sales are not a licence to order", () => {
  expectSkip(
    { policy: { requireVerifiedSales: true }, inventory: { soldSinceRestockVerified: null } },
    "VerifiedSalesUnknown",
  );
});

test("the order never exceeds the line max quantity", () => {
  const order = expectOrder(carmenContext({ line: { maxQty: 25 } }));
  assert.equal(order.qty, 25);
});

test("the order never exceeds the available stock", () => {
  // Only 15 in stock: the 30 sold cannot be covered, and 15 rounds up to the
  // MOQ 10 boundary, then the re-cap pins it at the 15 that actually exist.
  const order = expectOrder(carmenContext({ listing: { qtyAvailable: 15 } }));
  assert.equal(order.qty, 15);
});

test("a quantity below the minimum order quantity of the line is refused", () => {
  expectSkip({ line: { maxQty: 5 } }, "QtyBelowMinOrder");
});

test("out of stock, cannot reach the minimum order quantity", () => {
  expectSkip({ listing: { qtyAvailable: 4, minOrderQty: 10 } }, "OutOfStock");
});

test("the recipe factor scales units per sale (Yusmary stretch)", () => {
  // 20 cakes sold at 500 milli -> 10 kg of flour, MOQ 5 -> 10.
  const order = expectOrder(
    carmenContext({
      line: { unitsPerSaleMilli: 500, maxQty: 100 },
      listing: { minOrderQty: 5, qtyAvailable: 500 },
      inventory: { soldSinceRestock: 20, soldSinceRestockVerified: 20 },
    }),
  );
  assert.equal(order.qty, 10);
});

test("an oversold position is carried in the facts for the audit page", () => {
  const order = expectOrder(carmenContext({ inventory: { oversold: 3 } }));
  assert.equal(order.facts.oversold, 3);
});

// ---------------------------------------------------------------- money caps

test("the per-order cap blocks the order before anything is signed", () => {
  const skip = expectSkip({ policy: { perOrderCap: 50n * ONE_UNIT } }, "PerOrderCapExceeded");
  assert.equal(skip.facts.total, 60n * ONE_UNIT);
  assert.equal(skip.facts.level, 2);
});

test("the daily cap counts what was already spent today", () => {
  expectSkip(
    {
      policy: {
        dailyCap: 150n * ONE_UNIT,
        spentToday: 100n * ONE_UNIT,
        dayIndex: caracasDayIndex(FIXTURE_NOW_SECS),
      },
    },
    "DailyCapExceeded",
  );
});

test("the daily cap rolls over on a new Caracas day", () => {
  const context = carmenContext({
    policy: {
      dailyCap: 150n * ONE_UNIT,
      spentToday: 150n * ONE_UNIT,
      dayIndex: 20260101, // long gone
    },
  });
  const evaluation = evaluatePolicy(context);
  assert.equal(evaluation.working.dayRolled, true);
  assert.equal(evaluation.working.spentToday, 0n);
  const decision = only(evaluation.decisions);
  assert.equal(decision.kind, "order");
});

test("the level limit is re-checked at every order, not only at set time", () => {
  expectSkip(
    { config: { levelLimits: [0n, 0n, 40n * ONE_UNIT, 500n * ONE_UNIT, 0n, 0n] } },
    "LevelLimitExceeded",
  );
});

test("the restock reserve must cover the whole order", () => {
  expectSkip({ reserveBalance: 59n * ONE_UNIT }, "InsufficientReserve");
});

test("a reserve that covers the order exactly is enough", () => {
  const order = expectOrder(carmenContext({ reserveBalance: 60n * ONE_UNIT }));
  assert.equal(order.total, 60n * ONE_UNIT);
});

// ------------------------------------------------------------ kill switches

test("a revoked policy orders nothing, and the decision names the policy", () => {
  const skip = expectSkip({ policy: { revoked: true } }, "PolicyRevoked");
  assert.equal(skip.lineIndex, null);
});

test("an inactive policy orders nothing", () => {
  expectSkip({ policy: { active: false } }, "PolicyInactive");
});

test("another agent's policy is not ours to act on", () => {
  expectSkip({ agent: "fixture-someone-else" }, "AgentNotDelegate");
});

test("a paused policy with too many lines is refused", () => {
  expectSkip({ config: { maxOrderLines: 0 } }, "TooManyPolicyLines");
});

test("the PactLine funding source is roadmap only", () => {
  expectSkip({ policy: { fundingSource: "PactLine" } }, "UnsupportedFundingSource");
});

test("the max open orders is enforced off chain too", () => {
  expectSkip({ policy: { openOrders: 2, maxOpenOrders: 2 } }, "MaxOpenOrdersReached");
});

// --------------------------------------------------------- borrower gating

test("a frozen borrower stops the agent", () => {
  expectSkip({ borrower: { frozen: true } }, "BorrowerFrozen");
});

test("a locked borrower stops the agent", () => {
  expectSkip({ borrower: { locked: true } }, "BorrowerLocked");
});

test("a level-0 borrower cannot order anything", () => {
  expectSkip({ borrower: { level: 0 } }, "BorrowerLevelZero");
});

test("an unattested borrower cannot have a live policy", () => {
  expectSkip({ borrower: { attested: false } }, "BorrowerNotAttested");
});

test("Individual borrowers are not agent-eligible in the MVP", () => {
  expectSkip({ borrower: { kind: "Individual" } }, "BorrowerKindNotAllowed");
});

// ---------------------------------------------------------- supplier gating

test("an inactive listing stops the line", () => {
  expectSkip({ listing: { active: false } }, "ListingNotActive");
});

test("a frozen supplier stops the line", () => {
  expectSkip({ supplier: { status: "Frozen" } }, "SupplierFrozen");
});

test("an offboarded supplier stops the line", () => {
  expectSkip({ supplier: { status: "Offboarded" } }, "SupplierOffboarded");
});

test("a supplier without KYB attestation stops the line", () => {
  expectSkip({ supplier: { kybAttested: false } }, "SupplierFrozen");
});

test("an expired KYB stops the line", () => {
  expectSkip({ supplier: { expiresAt: 1 } }, "SupplierKybExpired");
});

test("a broken units-per-sale factor is refused, not guessed", () => {
  expectSkip({ line: { unitsPerSaleMilli: 0 } }, "InvalidPolicyLine");
});

// ------------------------------------------------------------ multi-line

test("each policy line is decided independently", () => {
  const context = carmenContext();
  const good = context.lines[0]!;
  const blocked = {
    ...good,
    line: { ...good.line, lineIndex: 1, listing: "fixture-listing-other" },
    listing: { ...good.listing, address: "fixture-listing-other", active: false },
  };
  const evaluation = evaluatePolicy({ ...context, lines: [good, blocked] });
  assert.equal(evaluation.decisions.length, 2);
  assert.equal(evaluation.decisions[0]!.kind, "order");
  assert.equal((evaluation.decisions[1] as SkipDecision).code, "ListingNotActive");
  assert.equal((evaluation.decisions[1] as SkipDecision).lineIndex, 1);
});
