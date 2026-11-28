/**
 * Dry-run CLI (spec 003 section 11.2).
 *
 *   node src/cli.ts                 # one iteration over the fixtures, dry-run
 *   node src/cli.ts --loop          # every 10 s (default), prints each pass
 *   node src/cli.ts --iterations 3  # bounded loop, same interval
 *   node src/cli.ts --paused        # simulate MarketConfig.agents_paused
 *   node src/cli.ts --json          # machine-readable report
 *   node src/cli.ts --live          # REFUSED: no chain adapter is wired yet
 *
 * `--live` is refused before anything happens. This repository has no keypair,
 * no RPC endpoint configured for the agent and no submit port implementation:
 * the only honest answer to a live request is "not wired".
 */

import {
  ConsoleLogger,
  FixedClock,
  MemoryLogger,
  NotWiredError,
  UnwiredOrderSubmitter,
} from "./adapter.ts";
import { runLoop, runOnce } from "./engine.ts";
import type { EngineDeps, IterationReport } from "./engine.ts";
import { formatUsd } from "./money.ts";
import { buildFixtureMarket, FIXTURE_AGENT, FIXTURE_NAMES, FIXTURE_NOW_SECS } from "./fixtures.ts";
import { ReferenceOrderSimulator, SnapshotMarketReader } from "./memory.ts";
import type { MarketSnapshot } from "./memory.ts";

interface CliOptions {
  mode: "dry-run" | "live";
  loop: boolean;
  intervalMs: number;
  iterations: number;
  paused: boolean;
  json: boolean;
}

function parseArgs(argv: readonly string[]): CliOptions {
  const options: CliOptions = {
    mode: "dry-run",
    loop: false,
    intervalMs: 10_000,
    iterations: 1,
    paused: false,
    json: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    switch (arg) {
      case "--dry-run":
        options.mode = "dry-run";
        break;
      case "--live":
        options.mode = "live";
        break;
      case "--loop":
        options.loop = true;
        break;
      case "--iterations": {
        const raw = argv[index + 1];
        const parsed = Number(raw);
        if (!Number.isInteger(parsed) || parsed <= 0) {
          throw new Error(`--iterations needs a positive integer, got ${raw ?? "(nothing)"}`);
        }
        options.iterations = parsed;
        options.loop = true;
        index += 1;
        break;
      }
      case "--interval": {
        const raw = argv[index + 1];
        const parsed = Number(raw);
        if (!Number.isFinite(parsed) || parsed <= 0) {
          throw new Error(`--interval needs seconds, got ${raw ?? "(nothing)"}`);
        }
        options.intervalMs = Math.round(parsed * 1000);
        index += 1;
        break;
      }
      case "--paused":
        options.paused = true;
        break;
      case "--json":
        options.json = true;
        break;
      default:
        throw new Error(`unknown argument: ${arg}`);
    }
  }

  return options;
}

function serialize(report: IterationReport): unknown {
  return {
    nowSecs: report.nowSecs,
    today: report.today,
    mode: report.mode,
    paused: report.paused,
    submitted: report.submitted,
    planned: report.planned,
    policies: report.policies.map((policy) => ({
      policy: policy.policy,
      borrower: policy.borrower,
      spentToday: policy.spentToday.toString(),
      dayRolled: policy.dayRolled,
      lines: policy.lines.map((line) => ({
        line: line.lineIndex,
        code: line.decision.kind === "skip" ? line.decision.code : "Order",
        diagnostic: line.diagnostic,
        explanation: line.explanation,
        qty: line.decision.kind === "order" ? line.decision.qty : null,
        total: line.decision.kind === "order" ? line.decision.total.toString() : null,
        status: line.decision.kind === "order" ? line.simulation : null,
      })),
      orders: policy.orders.map((order) => ({
        line: order.intent.lineIndex,
        listing: order.intent.listing,
        qty: order.intent.qty,
        total: order.intent.total.toString(),
        status: order.status,
        signature: order.signature ?? null,
        explanation: order.explanation,
      })),
    })),
  };
}

function printReport(report: IterationReport, options: CliOptions): void {
  if (options.json) {
    console.log(JSON.stringify(serialize(report), null, 2));
    return;
  }

  if (report.paused) {
    console.log(
      "Kill switch: MarketConfig.agents_paused is set. Every restock agent is stopped. Nothing was evaluated.",
    );
    return;
  }

  const day = `Caracas day ${report.today}`;
  console.log(`\n=== restock agent, ${report.mode}, ${day} ===`);
  if (report.policies.length === 0) {
    console.log("No policy points at this delegate key.");
    return;
  }

  for (const policy of report.policies) {
    console.log(`\npolicy ${policy.policy} / borrower ${policy.borrower}`);
    console.log(
      `  spent today: ${formatUsd(policy.spentToday)}${policy.dayRolled ? " (new day, counter reset)" : ""}`,
    );
    for (const line of policy.lines) {
      console.log(`  - line ${line.lineIndex}: ${line.diagnostic}`);
      console.log(`    ${line.explanation}`);
    }
    for (const order of policy.orders) {
      const where = order.status === "submitted" ? `signature ${order.signature}` : "dry-run, nothing sent";
      console.log(
        `  => would call agent_place_order(line_index=${order.intent.lineIndex}, qty=${order.intent.qty}) ` +
          `for ${formatUsd(order.intent.total)} — ${where}`,
      );
    }
  }

  console.log(
    `\nsummary: ${report.planned} order(s) simulated, ${report.submitted} submitted. ` +
      "Devnet/localnet test data only.",
  );
}

async function main(): Promise<number> {
  let options: CliOptions;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`[restock-agent] ${(error as Error).message}`);
    console.error("Usage: node src/cli.ts [--dry-run] [--loop] [--iterations N] [--interval S] [--paused] [--json]");
    return 2;
  }

  if (options.mode === "live") {
    console.error(
      "[restock-agent] --live is refused: no chain adapter, no signer and no RPC endpoint is wired in this repository state. " +
        "Dry-run is the only supported mode. Keygen, deploy and devnet transactions are separate GO gates.",
    );
    return 2;
  }

  const snapshot: MarketSnapshot = buildFixtureMarket({
    paused: options.paused,
    nowSecs: FIXTURE_NOW_SECS,
  });

  // `--json` must print one JSON document and nothing else, so the human log
  // lines go to a buffer instead of stdout.
  const logger = options.json ? new MemoryLogger() : new ConsoleLogger();
  const deps: EngineDeps = {
    reader: new SnapshotMarketReader(snapshot),
    simulator: new ReferenceOrderSimulator(snapshot, FIXTURE_AGENT),
    // Kept on purpose: a stray "live" path would throw instead of sending.
    submitter: new UnwiredOrderSubmitter(),
    clock: new FixedClock({ atSecs: FIXTURE_NOW_SECS }),
    logger,
    agent: FIXTURE_AGENT,
    mode: "dry-run",
    names: FIXTURE_NAMES,
  };

  try {
    if (!options.loop) {
      printReport(await runOnce(deps), options);
      return 0;
    }

    await runLoop(deps, {
      intervalMs: options.intervalMs,
      maxIterations: options.iterations,
      onIteration: (report) => printReport(report, options),
    });
    return 0;
  } catch (error) {
    if (error instanceof NotWiredError) {
      console.error(`[restock-agent] ${error.message}`);
      return 2;
    }
    console.error(`[restock-agent] ${(error as Error).message}`);
    return 1;
  }
}

const exitCode = await main();
process.exitCode = exitCode;
