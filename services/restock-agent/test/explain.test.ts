import assert from "node:assert/strict";
import test from "node:test";

import { describeDecision, explainOrder, explainSkip, SKIP_COPY } from "../src/explain.ts";
import { evaluatePolicy } from "../src/evaluate.ts";
import type { OrderIntent, SkipCode, SkipDecision } from "../src/evaluate.ts";
import { carmenContext } from "./support.ts";

/** Words the borrower-facing copy must never say (AGENTS.md section 4). */
const FORBIDDEN_BORROWER_WORDS = [
  "wallet",
  "blockchain",
  "on-chain",
  "onchain",
  "pda",
  "transaction",
  "hash",
  "solana",
  "firma",
  "keypair",
];

function borrowerIntent(): OrderIntent {
  const decision = evaluatePolicy(carmenContext()).decisions[0]!;
  assert.equal(decision.kind, "order");
  return decision as OrderIntent;
}

test("the order explanation states what sold, what is left and what it cost", () => {
  const text = explainOrder(borrowerIntent());
  assert.match(text, /Repuse 30 forros para iPhone|Repuse 30 FORRO-IP15/);
  assert.match(text, /vendiste 30/);
  assert.match(text, /te quedaban 10/);
  assert.match(text, /US\$60,00/);
  assert.match(text, /custodia/);
});

test("the explanation keeps no technical vocabulary in borrower copy", () => {
  const text = explainOrder(borrowerIntent()).toLowerCase();
  for (const word of FORBIDDEN_BORROWER_WORDS) {
    assert.ok(!text.includes(word), `borrower copy must not say "${word}": ${text}`);
  }
});

test("display names replace the raw SKU and supplier labels", () => {
  const text = explainOrder(borrowerIntent(), {
    skuName: "forros para iPhone",
    supplierName: "Distribuidora Aurora (ficticio)",
  });
  assert.match(text, /forros para iPhone/);
  assert.match(text, /Distribuidora Aurora/);
  assert.ok(!text.includes("FORRO-IP15"));
});

test("the explanation reports the remaining reserve when it is known", () => {
  const text = explainOrder(borrowerIntent());
  // 80 reserved - 60 spent = 20 left.
  assert.match(text, /Te quedan US\$20,00 en tu saldo de reposición/);
});

test("every skip code has borrower-facing copy with no jargon", () => {
  const codes = Object.keys(SKIP_COPY) as SkipCode[];
  assert.ok(codes.length >= 25, `expected the full code set, got ${codes.length}`);
  for (const code of codes) {
    const text = SKIP_COPY[code];
    assert.ok(text.length > 10, `code ${code} has no real sentence`);
    const lower = text.toLowerCase();
    for (const word of FORBIDDEN_BORROWER_WORDS) {
      assert.ok(!lower.includes(word), `code ${code} leaks "${word}": ${text}`);
    }
  }
});

test("a skip explains itself in plain language", () => {
  const decision = evaluatePolicy(carmenContext({ inventory: { onHand: 25 } })).decisions[0]! as SkipDecision;
  assert.equal(decision.code, "AboveReorderPoint");
  assert.match(explainSkip(decision), /suficiente mercancía/);
});

test("the operator diagnostic is English, one line and carries the numbers", () => {
  const diagnostic = describeDecision(borrowerIntent());
  assert.match(diagnostic, /^order line=0 sku=FORRO-IP15 qty=30/);
  assert.match(diagnostic, /total=US\$60,00/);

  const skip = evaluatePolicy(carmenContext({ policy: { revoked: true } })).decisions[0]!;
  assert.match(describeDecision(skip), /^skip policy code=PolicyRevoked$/);
});
