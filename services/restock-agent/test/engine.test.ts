import assert from "node:assert/strict";
import test from "node:test";

import {
  FixedClock,
  MemoryLogger,
  NotWiredError,
  UnwiredOrderSubmitter,
  assertEscrowOnlyIntent,
  FORBIDDEN_INTENT_KEYS,
} from "../src/adapter.ts";
import type { OrderSimulator, OrderSubmitter, SimulationResult } from "../src/adapter.ts";
import { runLoop, runOnce } from "../src/engine.ts";
import { buildFixtureMarket, FIXTURE_AGENT, FIXTURE_NAMES, FIXTURE_NOW_SECS } from "../src/fixtures.ts";
import { ReferenceOrderSimulator, SnapshotMarketReader } from "../src/memory.ts";
import type { MarketSnapshot } from "../src/memory.ts";
import type { OrderIntent } from "../src/evaluate.ts";
import { ONE_UNIT } from "../src/money.ts";

interface Harness {
  deps: Parameters<typeof runOnce>[0];
  logger: MemoryLogger;
  submitted: OrderIntent[];
}

function harness(options: { snapshot?: MarketSnapshot; simulator?: OrderSimulator } = {}): Harness {
  const snapshot = options.snapshot ?? buildFixtureMarket();
  const logger = new MemoryLogger();
  const submitted: OrderIntent[] = [];

  const submitter: OrderSubmitter = {
    async placeAgentOrder(intent) {
      submitted.push(intent);
      return { signature: `fixture-signature-${submitted.length}` };
    },
  };

  return {
    logger,
    submitted,
    deps: {
      reader: new SnapshotMarketReader(snapshot),
      simulator: options.simulator ?? new ReferenceOrderSimulator(snapshot, FIXTURE_AGENT),
      submitter,
      clock: new FixedClock({ atSecs: snapshot.nowSecs }),
      logger,
      agent: FIXTURE_AGENT,
      mode: "dry-run",
      names: FIXTURE_NAMES,
    },
  };
}

test("the global kill switch stops everything before any evaluation", async () => {
  const test_ = harness({ snapshot: buildFixtureMarket({ paused: true }) });
  const report = await runOnce(test_.deps);

  assert.equal(report.paused, true);
  assert.equal(report.policies.length, 0);
  assert.equal(report.submitted, 0);
  assert.equal(test_.submitted.length, 0);
  assert.match(test_.logger.lines.join("\n"), /agents_paused is set/);
});

test("dry-run simulates both fixture orders and sends nothing", async () => {
  const test_ = harness();
  const report = await runOnce(test_.deps);

  assert.equal(report.paused, false);
  assert.equal(report.mode, "dry-run");
  assert.equal(report.policies.length, 2);
  assert.equal(report.planned, 2);
  assert.equal(report.submitted, 0);
  assert.equal(test_.submitted.length, 0, "dry-run must never touch the submit port");

  const carmen = report.policies[0]!;
  assert.equal(carmen.orders.length, 1);
  assert.equal(carmen.orders[0]!.intent.qty, 30);
  assert.equal(carmen.orders[0]!.intent.total, 60n * ONE_UNIT);
  assert.equal(carmen.orders[0]!.status, "dry-run");
  assert.equal(carmen.orders[0]!.signature, undefined);
  assert.match(carmen.orders[0]!.explanation, /custodia/);
  assert.match(test_.logger.lines.join("\n"), /dry-run, nothing sent/);
});

test("live mode submits exactly the intents the program would accept", async () => {
  const test_ = harness();
  const report = await runOnce({ ...test_.deps, mode: "live" });

  assert.equal(report.submitted, 2);
  assert.equal(test_.submitted.length, 2);
  assert.deepEqual(
    test_.submitted.map((intent) => intent.qty),
    [30, 16],
  );
  assert.deepEqual(
    test_.submitted.map((intent) => intent.total),
    [60n * ONE_UNIT, 12_800_000n],
  );
  assert.match(test_.logger.lines.join("\n"), /sent signature=fixture-signature-1/);
});

test("a rejected simulation never becomes a transaction", async () => {
  const rejecting: OrderSimulator = {
    async simulateAgentOrder(): Promise<SimulationResult> {
      return { ok: false, code: "DailyCapExceeded", message: "on-chain counter says no" };
    },
  };
  const test_ = harness({ simulator: rejecting });
  const report = await runOnce({ ...test_.deps, mode: "live" });

  assert.equal(report.submitted, 0);
  assert.equal(test_.submitted.length, 0);
  assert.match(report.policies[0]!.lines[0]!.explanation, /rechazado \(DailyCapExceeded\)/);
  assert.match(test_.logger.lines.join("\n"), /simulation rejected: DailyCapExceeded/);
});

test("a skipped policy produces no intent and one readable line in the log", async () => {
  const snapshot = buildFixtureMarket();
  const policy = snapshot.policies["fixture-restock-policy-carmen"]!;
  const revoked: MarketSnapshot = {
    ...snapshot,
    policies: { ...snapshot.policies, [policy.address]: { ...policy, revoked: true } },
  };
  const test_ = harness({ snapshot: revoked });
  const report = await runOnce(test_.deps);

  assert.equal(report.policies[0]!.orders.length, 0);
  assert.equal(report.policies[0]!.lines[0]!.decision.kind, "skip");
  assert.match(report.policies[0]!.lines[0]!.explanation, /Apagaste la reposición automática/);
});

test("the unwired submitter refuses to send, by construction", async () => {
  const submitter = new UnwiredOrderSubmitter();
  await assert.rejects(() => submitter.placeAgentOrder(), NotWiredError);
});

test("the loop is deterministic: three iterations, same verdicts", async () => {
  const test_ = harness();
  const reports = await runLoop(test_.deps, {
    intervalMs: 10_000,
    maxIterations: 3,
    shouldStop: undefined,
  });

  assert.equal(reports.length, 3);
  const quantities = reports.map((report) => report.policies[0]!.orders[0]!.intent.qty);
  assert.deepEqual(quantities, [30, 30, 30]);
  assert.equal(test_.submitted.length, 0);
});

test("the loop honours a cooperative stop", async () => {
  const test_ = harness();
  let passes = 0;
  const reports = await runLoop(test_.deps, {
    intervalMs: 1,
    maxIterations: 10,
    shouldStop: () => passes >= 2,
    onIteration: () => {
      passes += 1;
    },
  });
  assert.equal(reports.length, 2);
});

test("an order intent carries no free-form destination field", () => {
  const test_ = harness();
  return runOnce(test_.deps).then((report) => {
    const intent = report.policies[0]!.orders[0]!.intent;
    assertEscrowOnlyIntent(intent); // does not throw
    const keys = Object.keys(intent);
    for (const forbidden of FORBIDDEN_INTENT_KEYS) {
      assert.ok(!keys.includes(forbidden), `intent must not carry "${forbidden}"`);
    }
    // The supplier's settlement account is a program-derived release target and
    // must never appear in an agent intent.
    const serialized = JSON.stringify(intent, (_key, value) =>
      typeof value === "bigint" ? value.toString() : value,
    );
    assert.ok(!serialized.includes("fixture-ata-aurora"));
    assert.deepEqual(keys.sort(), [
      "borrower",
      "facts",
      "kind",
      "lineIndex",
      "listing",
      "policy",
      "qty",
      "skuCode",
      "supplier",
      "total",
      "unitPrice",
    ]);
  });
});

test("a tampered intent with a destination is refused before submission", () => {
  const tampered = {
    kind: "order",
    policy: "p",
    borrower: "b",
    lineIndex: 0,
    listing: "l",
    supplier: "s",
    skuCode: "SKU",
    qty: 1,
    unitPrice: ONE_UNIT,
    total: ONE_UNIT,
    facts: {},
    destination: "attacker-wallet",
  } as unknown as OrderIntent;

  assert.throws(() => assertEscrowOnlyIntent(tampered), /free-form destination field "destination"/);
});

test("a Caracas day rollover is logged and resets spent_today in the report", async () => {
  const snapshot = buildFixtureMarket();
  const policy = snapshot.policies["fixture-restock-policy-carmen"]!;
  const stale: MarketSnapshot = {
    ...snapshot,
    policies: {
      ...snapshot.policies,
      [policy.address]: { ...policy, spentToday: 150n * ONE_UNIT, dayIndex: 20260101 },
    },
  };
  const test_ = harness({ snapshot: stale });
  const report = await runOnce(test_.deps);

  assert.equal(report.policies[0]!.dayRolled, true);
  assert.equal(report.policies[0]!.spentToday, 0n);
  assert.match(test_.logger.lines.join("\n"), /spent_today resets/);
});

test("a fixed clock keeps the Caracas date stable across the loop", async () => {
  const test_ = harness();
  const reports = await runLoop(test_.deps, { intervalMs: 60_000, maxIterations: 2 });
  assert.equal(reports[0]!.today, 20261128);
  assert.equal(reports[1]!.today, 20261128);
  assert.equal(FIXTURE_NOW_SECS, test_.deps.clock!.nowSecs() - 60);
});
