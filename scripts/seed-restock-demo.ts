/**
 * Seed / demo fixtures for the supplier catalog and the restock agent.
 *
 *   node scripts/seed-restock-demo.ts            # print the fixture market + a dry run
 *   node scripts/seed-restock-demo.ts --json     # machine-readable
 *   node scripts/seed-restock-demo.ts --paused   # show the kill switch
 *   node scripts/seed-restock-demo.ts --on-chain # REFUSED, exit 2
 *
 * Runner: plain `node`. This file is ESM TypeScript with explicit `.ts`
 * specifiers, so it runs on Node's native type stripping without a loader. It is
 * typechecked by `services/restock-agent/tsconfig.json`, and it is deliberately
 * excluded from `scripts/tsconfig.json`, which is the CommonJS project the
 * SDK-facing scripts compile under.
 *
 * It writes NOTHING: no account is created, no transaction is built, no key is
 * read, no cluster is contacted. The fixtures live in
 * `services/restock-agent/src/fixtures.ts` as pure data, which is why this file
 * can be honest about "seeding": the seed IS the data.
 *
 * Actually writing those accounts on devnet needs `set_restock_policy`,
 * `register_supplier`, `create_listing` and a funded reserve, i.e. a deploy plus
 * test tokens. That is a GO gate, so `--on-chain` refuses explicitly instead of
 * half-doing it.
 *
 * All values are test data. Carmen, Yusmary, Distribuidora Aurora and Empaques
 * del Valle are fictional pilot personas/products (AGENTS.md section 5).
 */

import {
  buildFixtureMarket,
  FIXTURE_AGENT,
  FIXTURE_NAMES,
  MemoryLogger,
  ONE_UNIT,
  ReferenceOrderSimulator,
  SnapshotMarketReader,
  FixedClock,
  UnwiredOrderSubmitter,
  formatUsd,
  runOnce,
} from "../services/restock-agent/src/index.ts";
import type { EngineDeps, IterationReport, MarketSnapshot } from "../services/restock-agent/src/index.ts";

interface Options {
  json: boolean;
  paused: boolean;
  onChain: boolean;
}

function parseArgs(argv: readonly string[]): Options {
  const options: Options = { json: false, paused: false, onChain: false };
  for (const arg of argv) {
    if (arg === "--json") options.json = true;
    else if (arg === "--paused") options.paused = true;
    else if (arg === "--on-chain") options.onChain = true;
    else throw new Error(`unknown argument: ${arg}`);
  }
  return options;
}

function describeMarket(snapshot: MarketSnapshot): string[] {
  const lines: string[] = [];
  lines.push("Fixture market (TEST DATA, devnet/localnet only, no real money):");
  lines.push(`  agent delegate : ${FIXTURE_AGENT}  (label, not a key; nothing is signed)`);
  lines.push(`  agents_paused  : ${snapshot.config.agentsPaused}`);
  lines.push(
    `  level limits   : ${snapshot.config.levelLimits.map((limit) => formatUsd(limit, 0)).join(" / ")}`,
  );
  lines.push("");

  for (const policy of Object.values(snapshot.policies)) {
    const borrower = snapshot.borrowers[policy.borrower];
    lines.push(`policy ${policy.address}`);
    lines.push(
      `  borrower ${borrower?.address ?? "?"} (${borrower?.kind ?? "?"}, level ${borrower?.level ?? "?"}), ` +
        `reserve ${formatUsd(snapshot.reserves[policy.borrower] ?? 0n)}`,
    );
    lines.push(
      `  caps: ${formatUsd(policy.perOrderCap)} per order, ${formatUsd(policy.dailyCap)} per day, ` +
        `max ${policy.maxOpenOrders} open, verified sales ${policy.requireVerifiedSales ? "required" : "optional"}`,
    );
    for (const line of policy.lines) {
      const entry = snapshot.lines[`${policy.address}:${line.lineIndex}`];
      if (!entry) continue;
      const names = FIXTURE_NAMES[entry.listing.address];
      lines.push(
        `  line ${line.lineIndex}: ${entry.listing.skuCode} (${names?.skuName ?? "?"}) from ` +
          `${names?.supplierName ?? entry.supplier.address}: ${formatUsd(entry.listing.unitPrice)} each, ` +
          `min ${entry.listing.minOrderQty}, stock ${entry.listing.qtyAvailable}, ` +
          `reorder at ${line.reorderPoint}, max ${line.maxQty}, factor ${line.unitsPerSaleMilli}/1000`,
      );
      lines.push(
        `    inventory: on hand ${entry.inventory.onHand}, sold since restock ${entry.inventory.soldSinceRestock} ` +
          `(verified ${entry.inventory.soldSinceRestockVerified ?? "unknown"}), in flight ${entry.inventory.openOrderQty}`,
      );
    }
    lines.push("");
  }
  return lines;
}

function describeReport(report: IterationReport): string[] {
  const lines: string[] = [];
  lines.push(`Dry run at Caracas day ${report.today} — mode ${report.mode}, submitted ${report.submitted}:`);
  if (report.paused) {
    lines.push("  MarketConfig.agents_paused is set: every restock agent is stopped.");
    return lines;
  }
  for (const policy of report.policies) {
    for (const line of policy.lines) {
      const qty = line.decision.kind === "order" ? `qty ${line.decision.qty}` : "no order";
      lines.push(`  ${policy.policy} line ${line.lineIndex}: ${line.diagnostic} (${qty})`);
      lines.push(`    ${line.explanation}`);
    }
    for (const order of policy.orders) {
      const destination = order.intent.listing;
      lines.push(
        `    would send agent_place_order(line_index=${order.intent.lineIndex}, qty=${order.intent.qty}) ` +
          `for ${formatUsd(order.intent.total)} against listing ${destination} — escrow only, no recipient address`,
      );
    }
  }
  return lines;
}

async function main(): Promise<number> {
  let options: Options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`[seed-restock-demo] ${(error as Error).message}`);
    console.error("Usage: node scripts/seed-restock-demo.ts [--json] [--paused] [--on-chain]");
    return 2;
  }

  if (options.onChain) {
    console.error(
      "[seed-restock-demo] --on-chain is refused: writing these accounts needs a deploy, a " +
        "`set_restock_policy`/`create_listing` transaction and test tokens. Those are GO gates. " +
        "Nothing was written, nothing was signed.",
    );
    return 2;
  }

  const snapshot = buildFixtureMarket({ paused: options.paused });
  const logger = new MemoryLogger();
  const deps: EngineDeps = {
    reader: new SnapshotMarketReader(snapshot),
    simulator: new ReferenceOrderSimulator(snapshot, FIXTURE_AGENT),
    submitter: new UnwiredOrderSubmitter(),
    clock: new FixedClock({ atSecs: snapshot.nowSecs }),
    logger,
    agent: FIXTURE_AGENT,
    mode: "dry-run",
    names: FIXTURE_NAMES,
  };

  const report = await runOnce(deps);

  if (options.json) {
    console.log(
      JSON.stringify(
        {
          generatedBy: "scripts/seed-restock-demo.ts",
          writesOnChain: false,
          network: "none",
          fixtureNowSecs: snapshot.nowSecs,
          agent: FIXTURE_AGENT,
          policies: Object.values(snapshot.policies).map((policy) => ({
            policy: policy.address,
            borrower: policy.borrower,
            perOrderCap: policy.perOrderCap.toString(),
            dailyCap: policy.dailyCap.toString(),
            reserve: (snapshot.reserves[policy.borrower] ?? 0n).toString(),
            lines: policy.lines.map((line) => ({
              lineIndex: line.lineIndex,
              listing: line.listing,
              reorderPoint: line.reorderPoint,
              maxQty: line.maxQty,
              unitsPerSaleMilli: line.unitsPerSaleMilli,
            })),
          })),
          dryRun: {
            today: report.today,
            planned: report.planned,
            submitted: report.submitted,
          },
        },
        null,
        2,
      ),
    );
    return 0;
  }

  for (const line of describeMarket(snapshot)) console.log(line);
  for (const line of describeReport(report)) console.log(line);
  console.log("");
  console.log(`Reserve scale reminder: 1 unit = ${ONE_UNIT} base units = US$1.00 of test tokens.`);
  console.log("Wrote nothing. Devnet/localnet test data only; no keys, no deploy, no transactions.");
  return 0;
}

process.exitCode = await main();
