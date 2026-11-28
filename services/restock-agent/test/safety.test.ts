import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { FORBIDDEN_INTENT_KEYS } from "../src/adapter.ts";
import { evaluatePolicy } from "../src/evaluate.ts";
import { buildFixtureMarket, FIXTURE_AGENT } from "../src/fixtures.ts";
import { ONE_UNIT } from "../src/money.ts";
import { carmenContext } from "./support.ts";

const SRC_DIR = fileURLToPath(new URL("../src/", import.meta.url));

/** Strip comments so a doc comment mentioning a banned call cannot mask it. */
function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/.*$/gm, "$1");
}

function sourceFiles(): string[] {
  return readdirSync(SRC_DIR).filter((name) => name.endsWith(".ts"));
}

/**
 * Section 11.4: the agent can never send funds to any address. A unit test
 * cannot prove absence of every future code path, but it can prove that this
 * service has no signing, no RPC and no transaction-building surface at all.
 */
test("the service carries no signing, no RPC and no transaction code", () => {
  const banned = [
    "sendTransaction",
    "signTransaction",
    "signMessage",
    "signAllTransactions",
    "Keypair",
    "@solana/web3.js",
    "@coral-xyz/anchor",
    "new Connection",
    "Connection(",
    "fetch(",
    "axios",
  ];

  for (const file of sourceFiles()) {
    const body = stripComments(readFileSync(`${SRC_DIR}${file}`, "utf8"));
    for (const pattern of banned) {
      assert.ok(
        !body.includes(pattern),
        `${file} must not contain "${pattern}": the restock agent holds no key and speaks to no cluster`,
      );
    }
  }
});

test("the service exposes no money verb other than placing an order", () => {
  const banned = ["transfer", "withdraw", "release", "confirm", "dispute", "refund", "deploy"];
  for (const file of sourceFiles()) {
    const body = stripComments(readFileSync(`${SRC_DIR}${file}`, "utf8"));
    for (const verb of banned) {
      const call = new RegExp(`\\b${verb}[A-Z]\\w*\\s*\\(`);
      assert.ok(
        !call.test(body),
        `${file} must not define or call a "${verb}" operation: agent_place_order is the whole authority`,
      );
    }
  }
});

test("an intent can never name a recipient, a vault or an amount to anywhere", () => {
  const context = carmenContext();
  const decision = evaluatePolicy(context).decisions[0]!;
  assert.equal(decision.kind, "order");

  const serialized = JSON.stringify(
    decision,
    (_key, value) => (typeof value === "bigint" ? value.toString() : value),
  ).toLowerCase();

  for (const forbidden of FORBIDDEN_INTENT_KEYS) {
    assert.ok(!serialized.includes(`"${forbidden}"`), `intent must not carry "${forbidden}"`);
  }
  // The supplier settlement ATA, the vault and the refund destination are all
  // program-derived; none of them may be passed in by the agent.
  assert.ok(!serialized.includes("fixture-ata-aurora"));
  assert.ok(!serialized.includes("order-vault"));
  assert.ok(!serialized.includes("restock-vault"));
});

test("the agent cannot raise its own caps: caps are read, never written", () => {
  const market = buildFixtureMarket();
  const before = structuredClone(market.policies);
  evaluatePolicy(carmenContext());
  assert.deepEqual(market.policies, before);
});

test("policy caps below the level limit still bind, and the level limit is not a target", () => {
  // A level-2 borrower could carry 250 USDC, but the policy cap is 100.
  const decision = evaluatePolicy(
    carmenContext({ policy: { perOrderCap: 100n * ONE_UNIT }, borrower: { level: 2 } }),
  ).decisions[0]!;
  assert.equal(decision.kind, "order");
  assert.equal(decision.kind === "order" ? decision.total : 0n, 60n * ONE_UNIT);
});

test("a non-delegate key can never act, even with a perfect policy", () => {
  const decision = evaluatePolicy(carmenContext({ agent: `${FIXTURE_AGENT}-impostor` })).decisions[0]!;
  assert.equal(decision.kind, "skip");
  assert.equal(decision.kind === "skip" ? decision.code : "", "AgentNotDelegate");
});
