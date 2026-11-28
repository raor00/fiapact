/**
 * Test helpers. Not a test file: no `test()` calls here.
 *
 * The default context is Carmen's fixture line, so every test starts from the
 * exact demo scenario (30 sold, stock 10, reorder point 10, US$2.00 each) and
 * changes ONE thing. That keeps a failing assertion readable.
 */

import { caracasDayIndex } from "../src/money.ts";
import type { EvaluationContext } from "../src/types.ts";
import type {
  BaseUnits,
  BorrowerProfile,
  InventoryPosition,
  Listing,
  MarketConfig,
  PolicyLine,
  RestockPolicy,
  SupplierProfile,
} from "../src/types.ts";
import {
  buildFixtureMarket,
  CARMEN,
  FIXTURE_AGENT,
  FIXTURE_NOW_SECS,
  POLICY_CARMEN,
} from "../src/fixtures.ts";
import { lineKey } from "../src/memory.ts";

export interface ContextPatch {
  agent?: string;
  nowSecs?: number;
  policy?: Partial<RestockPolicy>;
  borrower?: Partial<BorrowerProfile>;
  config?: Partial<MarketConfig>;
  listing?: Partial<Listing>;
  inventory?: Partial<InventoryPosition>;
  supplier?: Partial<SupplierProfile>;
  line?: Partial<PolicyLine>;
  reserveBalance?: BaseUnits;
}

/** Carmen's line with the fixture values, plus the requested patches. */
export function carmenContext(patch: ContextPatch = {}): EvaluationContext {
  const nowSecs = patch.nowSecs ?? FIXTURE_NOW_SECS;
  const snapshot = buildFixtureMarket({ nowSecs });
  const entry = snapshot.lines[lineKey(POLICY_CARMEN, 0)]!;
  const policy = snapshot.policies[POLICY_CARMEN]!;
  const borrower = snapshot.borrowers[CARMEN]!;

  return {
    agent: patch.agent ?? FIXTURE_AGENT,
    nowSecs,
    today: caracasDayIndex(nowSecs),
    config: { ...snapshot.config, ...patch.config },
    policy: { ...policy, ...patch.policy },
    borrower: { ...borrower, ...patch.borrower },
    reserveBalance: patch.reserveBalance ?? snapshot.reserves[CARMEN]!,
    lines: [
      {
        line: { ...entry.line, ...patch.line },
        listing: { ...entry.listing, ...patch.listing },
        inventory: { ...entry.inventory, ...patch.inventory },
        supplier: { ...entry.supplier, ...patch.supplier },
      },
    ],
  };
}
