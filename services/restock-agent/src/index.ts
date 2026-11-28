/**
 * `@fiapact/restock-agent` — public surface.
 *
 * Read spec 003 section 11 before touching this. The one sentence that matters:
 * the agent's entire authority is `agent_place_order` into an order escrow, and
 * every decision below is deterministic, explainable and replayable from
 * on-chain data plus the policy.
 */

export type {
  BaseUnits,
  BorrowerKind,
  BorrowerProfile,
  EvaluationContext,
  InventoryPosition,
  LineContext,
  Listing,
  ListingUnit,
  MarketConfig,
  PolicyLine,
  Pubkey,
  RestockFunding,
  RestockPolicy,
  SupplierProfile,
  SupplierStatus,
} from "./types.ts";

export {
  caracasDayIndex,
  formatUsd,
  minAmount,
  minCount,
  ONE_UNIT,
  roundUpTo,
  splitUnits,
  totalFor,
  U64_MAX,
} from "./money.ts";

export { evaluatePolicy } from "./evaluate.ts";
export type {
  Decision,
  DecisionFacts,
  Evaluation,
  OrderIntent,
  SkipCode,
  SkipDecision,
} from "./evaluate.ts";

export { describeDecision, explainOrder, explainSkip, SKIP_COPY } from "./explain.ts";
export type { DisplayNames } from "./explain.ts";

export {
  assertEscrowOnlyIntent,
  ConsoleLogger,
  FixedClock,
  FORBIDDEN_INTENT_KEYS,
  MemoryLogger,
  NotWiredError,
  SystemClock,
  UnwiredOrderSubmitter,
} from "./adapter.ts";
export type {
  Clock,
  Logger,
  MarketReader,
  OrderSimulator,
  OrderSubmitter,
  SimulationResult,
} from "./adapter.ts";

export { runLoop, runOnce } from "./engine.ts";
export type {
  EngineDeps,
  EngineMode,
  IterationReport,
  LineOutcome,
  LoopOptions,
  OrderOutcome,
  PolicyOutcome,
} from "./engine.ts";

export { lineKey, ReferenceOrderSimulator, SnapshotGapError, SnapshotMarketReader } from "./memory.ts";
export type { MarketSnapshot, ProgramErrorCode } from "./memory.ts";

export {
  AURORA,
  buildFixtureMarket,
  CARMEN,
  EMPAQUES,
  FIXTURE_AGENT,
  FIXTURE_LEVEL_LIMITS,
  FIXTURE_MINT,
  FIXTURE_NAMES,
  FIXTURE_NOW_SECS,
  fixtureConfig,
  LISTING_CAKE_BOXES,
  LISTING_CASES,
  POLICY_CARMEN,
  POLICY_YUSMARY,
  YUSMARY,
} from "./fixtures.ts";
export type { FixtureOptions } from "./fixtures.ts";

// ---------------------------------------------------------------------------
// Chain/RPC boundary (WU-4 preparation). Every ungrounded WU-3 assumption in
// this block is an interface with an explicit TODO and a failing default.
// ---------------------------------------------------------------------------
export * from "./chain/index.ts";
