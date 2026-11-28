/**
 * The loop (spec 003 section 11.2), one iteration at a time.
 *
 * Deterministic: no randomness, no model in the decision path, no hidden
 * network call outside the injected ports. The LLM, if somebody ever wires one,
 * may only reword `explainOrder`; it can never change a qty, a cap or a code.
 *
 * Dry-run is the default and the only mode implemented today: the engine still
 * simulates every intent and still prints the exact instruction it would send,
 * but it does not call the submitter. In `live` mode it calls exactly one
 * method, `placeAgentOrder`, after `assertEscrowOnlyIntent` and a successful
 * simulation.
 */

import {
  assertEscrowOnlyIntent,
  NotWiredError,
  SystemClock,
  ConsoleLogger,
} from "./adapter.ts";
import type {
  Clock,
  Logger,
  MarketReader,
  OrderSimulator,
  OrderSubmitter,
  SimulationResult,
} from "./adapter.ts";
import { describeDecision, explainOrder, explainSkip } from "./explain.ts";
import type { DisplayNames } from "./explain.ts";
import { evaluatePolicy } from "./evaluate.ts";
import type { Decision, OrderIntent, SkipDecision } from "./evaluate.ts";
import { caracasDayIndex } from "./money.ts";
import type { LineContext, Pubkey, RestockPolicy } from "./types.ts";

export type EngineMode = "dry-run" | "live";

export interface EngineDeps {
  reader: MarketReader;
  simulator: OrderSimulator;
  submitter: OrderSubmitter;
  clock?: Clock;
  logger?: Logger;
  /** This service's delegate key. Compared against `policy.agent`. */
  agent: Pubkey;
  mode?: EngineMode;
  /** Off-chain display names for the borrower-facing copy, keyed by address. */
  names?: Readonly<Record<Pubkey, DisplayNames>>;
}

export interface OrderOutcome {
  intent: OrderIntent;
  /** `dry-run` = simulated only; `submitted` = the submit port returned. */
  status: "dry-run" | "submitted";
  /** Present only when `status === "submitted"`. */
  signature?: string;
  /** Borrower-facing Spanish explanation. */
  explanation: string;
}

export interface LineOutcome {
  lineIndex: number;
  decision: Decision;
  /** Borrower-facing explanation for either branch. */
  explanation: string;
  /** English one-liner for logs. */
  diagnostic: string;
  simulation?: SimulationResult;
}

export interface PolicyOutcome {
  policy: Pubkey;
  borrower: Pubkey;
  /** `true` when a Caracas day rollover reset `spent_today` in this run. */
  dayRolled: boolean;
  spentToday: bigint;
  lines: LineOutcome[];
  orders: OrderOutcome[];
}

export interface IterationReport {
  nowSecs: number;
  today: number;
  mode: EngineMode;
  /** `MarketConfig.agents_paused` was set: nothing was even evaluated. */
  paused: boolean;
  policies: PolicyOutcome[];
  /** Orders actually submitted (0 in dry-run, by construction). */
  submitted: number;
  /** Intents that passed policy, caps and simulation. */
  planned: number;
}

function resolveDeps(deps: EngineDeps): Required<Pick<EngineDeps, "clock" | "logger" | "mode">> {
  return {
    clock: deps.clock ?? new SystemClock(),
    logger: deps.logger ?? new ConsoleLogger(),
    mode: deps.mode ?? "dry-run",
  };
}

async function loadLines(
  reader: MarketReader,
  policy: RestockPolicy,
): Promise<LineContext[]> {
  const lines: LineContext[] = [];
  for (const line of policy.lines) {
    lines.push(await reader.readLineContext(policy, line));
  }
  return lines;
}

async function submit(
  deps: EngineDeps,
  mode: EngineMode,
  intent: OrderIntent,
): Promise<OrderOutcome> {
  assertEscrowOnlyIntent(intent);
  const explanation = explainOrder(intent, deps.names?.[intent.supplier]);

  if (mode === "dry-run") {
    return { intent, status: "dry-run", explanation };
  }

  const { signature } = await deps.submitter.placeAgentOrder(intent);
  return { intent, status: "submitted", signature, explanation };
}

/** Run exactly one iteration. Never throws for a merely ineligible policy. */
export async function runOnce(deps: EngineDeps): Promise<IterationReport> {
  const { clock, logger, mode } = resolveDeps(deps);
  const nowSecs = clock.nowSecs();
  const today = caracasDayIndex(nowSecs);
  const config = await deps.reader.readMarketConfig();

  if (config.agentsPaused) {
    // Global kill switch: no evaluation, no simulation, no order. This is the
    // first check in the loop on purpose; a paused market is not a bug.
    logger.warn("agents_paused is set: every restock agent is stopped, sleeping");
    return { nowSecs, today, mode, paused: true, policies: [], submitted: 0, planned: 0 };
  }

  const policies = await deps.reader.listPoliciesForAgent(deps.agent);
  const outcomes: PolicyOutcome[] = [];
  let submitted = 0;
  let planned = 0;

  for (const policy of policies) {
    const borrower = await deps.reader.readBorrowerProfile(policy.borrower);
    const reserveBalance = await deps.reader.readRestockReserveBalance(policy.borrower);
    const lines = await loadLines(deps.reader, policy);

    const evaluation = evaluatePolicy({
      agent: deps.agent,
      nowSecs,
      today,
      config,
      policy,
      borrower,
      reserveBalance,
      lines,
    });

    if (evaluation.working.dayRolled) {
      logger.info(
        `policy=${policy.address} new Caracas day ${today}: spent_today resets (was ${policy.spentToday})`,
      );
    }

    const lineOutcomes: LineOutcome[] = [];
    const orders: OrderOutcome[] = [];

    for (const decision of evaluation.decisions) {
      const diagnostic = describeDecision(decision, deps.names?.[policy.borrower]);

      if (decision.kind === "skip") {
        logger.info(`policy=${policy.address} ${diagnostic} — ${explainSkip(decision as SkipDecision)}`);
        lineOutcomes.push({
          lineIndex: decision.lineIndex ?? -1,
          decision,
          explanation: explainSkip(decision),
          diagnostic,
        });
        continue;
      }

      // §11.2: simulate first, and skip on a program error instead of retrying
      // blindly. A rejected simulation never becomes a transaction.
      const simulation = await deps.simulator.simulateAgentOrder(decision);
      if (!simulation.ok) {
        logger.warn(
          `policy=${policy.address} ${diagnostic} — simulation rejected: ${simulation.code} (${simulation.message})`,
        );
        lineOutcomes.push({
          lineIndex: decision.lineIndex,
          decision,
          explanation: `No pude reponer ahora: el pedido fue rechazado (${simulation.code}).`,
          diagnostic: `${diagnostic} — simulation rejected ${simulation.code}`,
          simulation,
        });
        continue;
      }

      const outcome = await submit(deps, mode, decision);
      if (outcome.status === "submitted") {
        submitted += 1;
        logger.info(`policy=${policy.address} ${diagnostic} — sent signature=${outcome.signature}`);
      } else {
        planned += 1;
        logger.info(`policy=${policy.address} ${diagnostic} — dry-run, nothing sent`);
      }
      logger.info(outcome.explanation);

      lineOutcomes.push({
        lineIndex: decision.lineIndex,
        decision,
        explanation: outcome.explanation,
        diagnostic,
        simulation,
      });
      orders.push(outcome);
    }

    outcomes.push({
      policy: policy.address,
      borrower: policy.borrower,
      dayRolled: evaluation.working.dayRolled,
      spentToday: evaluation.working.spentToday,
      lines: lineOutcomes,
      orders,
    });
  }

  return { nowSecs, today, mode, paused: false, policies: outcomes, submitted, planned };
}

export interface LoopOptions {
  intervalMs: number;
  /** Stop after N iterations. `Infinity` (default) runs until stopped. */
  maxIterations?: number;
  /** Cooperative stop, checked between iterations. */
  shouldStop?: () => boolean;
  /** Called after every iteration, e.g. to print the report. */
  onIteration?: (report: IterationReport, iteration: number) => void;
}

/**
 * The `every N seconds` wrapper. Time and sleeping are injected, so a test can
 * run a hundred iterations in a millisecond and still see the same order.
 */
export async function runLoop(deps: EngineDeps, options: LoopOptions): Promise<IterationReport[]> {
  const { clock, logger } = resolveDeps(deps);
  const max = options.maxIterations ?? Number.POSITIVE_INFINITY;
  const reports: IterationReport[] = [];

  for (let iteration = 1; iteration <= max; iteration += 1) {
    if (options.shouldStop?.()) {
      logger.info(`loop stopped by request after ${iteration - 1} iteration(s)`);
      break;
    }

    let report: IterationReport;
    try {
      report = await runOnce(deps);
    } catch (error) {
      // A wiring/read failure must never be retried into a money action.
      if (error instanceof NotWiredError) throw error;
      logger.error(`iteration ${iteration} failed: ${(error as Error).message}`);
      break;
    }

    reports.push(report);
    options.onIteration?.(report, iteration);

    if (iteration < max && !options.shouldStop?.()) {
      await clock.sleep(options.intervalMs);
    }
  }

  return reports;
}
