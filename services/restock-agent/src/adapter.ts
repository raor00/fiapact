/**
 * Ports the SDK/program lane plugs into later.
 *
 * The agent owns exactly ONE money action: `agent_place_order`. So there is
 * exactly one submitting port, it takes exactly one kind of intent, and that
 * intent has no recipient field (see `assertEscrowOnlyIntent`). There is no
 * "transfer", "withdraw", "release", "settle" or "send" port here, and adding
 * one is a design change, not an implementation detail.
 */

import type { OrderIntent } from "./evaluate.ts";
import type {
  BaseUnits,
  BorrowerProfile,
  LineContext,
  MarketConfig,
  PolicyLine,
  Pubkey,
  RestockPolicy,
} from "./types.ts";

/** Injected time: tests use a fixed clock, the loop uses the real one. */
export interface Clock {
  nowSecs(): number;
  sleep(ms: number): Promise<void>;
}

/** Minimal logger port: a console logger, a silent logger, a test spy. */
export interface Logger {
  info(message: string): void;
  warn(message: string): void;
  error(message: string): void;
}

/** Read side. A future adapter maps these 1:1 to SDK account fetches. */
export interface MarketReader {
  readMarketConfig(): Promise<MarketConfig>;
  /** Policies whose `agent` is this delegate key (the RPC filtering is the adapter's job). */
  listPoliciesForAgent(agent: Pubkey): Promise<readonly RestockPolicy[]>;
  readBorrowerProfile(borrower: Pubkey): Promise<BorrowerProfile>;
  readLineContext(policy: RestockPolicy, line: PolicyLine): Promise<LineContext>;
  /** Restock reserve token-account balance, base units. */
  readRestockReserveBalance(borrower: Pubkey): Promise<BaseUnits>;
}

/** Result of a dry-run simulation: the program's own verdict, not ours. */
export type SimulationResult =
  | { ok: true }
  | {
      ok: false;
      /** Program error name, e.g. `AgentsPaused` (spec 003 section 7.1). */
      code: string;
      message: string;
    };

/** Simulation port. Must NOT send anything: a simulation is read-only. */
export interface OrderSimulator {
  simulateAgentOrder(intent: OrderIntent): Promise<SimulationResult>;
}

/**
 * The one and only submitting port. Its single method can only create an order
 * escrow: the program derives the order vault, the source vault (restock
 * reserve) and the supplier settlement account. The agent passes no address.
 */
export interface OrderSubmitter {
  placeAgentOrder(intent: OrderIntent): Promise<{ signature: string }>;
}

/** Thrown when a real chain port is asked for but has not been wired yet. */
export class NotWiredError extends Error {
  constructor(what: string) {
    super(
      `${what} is not wired: the SDK/program lane has not plugged in yet. ` +
        "Dry-run mode is the only supported mode in this repository state.",
    );
    this.name = "NotWiredError";
  }
}

/** A submitter that cannot send anything, by construction. */
export class UnwiredOrderSubmitter implements OrderSubmitter {
  async placeAgentOrder(): Promise<{ signature: string }> {
    throw new NotWiredError("agent_place_order submission");
  }
}

export interface FixedClockOptions {
  /** Unix seconds to freeze the clock at. */
  atSecs: number;
}

/** Deterministic clock for tests and dry runs. */
export class FixedClock implements Clock {
  #now: number;
  /** How much each `sleep` advances the clock. */
  readonly #stepSecs: number;

  constructor(options: FixedClockOptions, stepSecs = 0) {
    this.#now = options.atSecs;
    this.#stepSecs = stepSecs;
  }

  nowSecs(): number {
    return this.#now;
  }

  async sleep(ms: number): Promise<void> {
    // No real waiting: advance virtual time instead, so loops stay testable.
    this.#now += Math.max(0, Math.round((ms / 1000) * 1)) + this.#stepSecs;
  }
}

/** Real clock for the demo loop. */
export class SystemClock implements Clock {
  nowSecs(): number {
    return Math.floor(Date.now() / 1000);
  }

  async sleep(ms: number): Promise<void> {
    await new Promise<void>((resolve) => setTimeout(resolve, ms));
  }
}

/** Collects lines for tests and for the dry-run report. */
export class MemoryLogger implements Logger {
  readonly lines: string[] = [];

  info(message: string): void {
    this.lines.push(`INFO ${message}`);
  }

  warn(message: string): void {
    this.lines.push(`WARN ${message}`);
  }

  error(message: string): void {
    this.lines.push(`ERROR ${message}`);
  }
}

/** Console logger for the CLI. */
export class ConsoleLogger implements Logger {
  info(message: string): void {
    console.log(`[restock-agent] ${message}`);
  }

  warn(message: string): void {
    console.warn(`[restock-agent] WARN ${message}`);
  }

  error(message: string): void {
    console.error(`[restock-agent] ERROR ${message}`);
  }
}

/**
 * Fields that would let an intent name an arbitrary destination for money.
 *
 * `agent_place_order` never takes an address: the program derives the order
 * vault, the refund vault and the supplier settlement account from the policy
 * and the listing. If one of these keys ever appears on an intent, a future
 * adapter could be tempted to honour it, so the engine refuses to proceed.
 */
export const FORBIDDEN_INTENT_KEYS = [
  "recipient",
  "destination",
  "to",
  "payTo",
  "payoutAddress",
  "withdrawTo",
  "settlement",
  "vault",
  "ata",
  "tokenAccount",
  "memo",
] as const;

/** Throws if an intent carries a free-form money destination. */
export function assertEscrowOnlyIntent(intent: OrderIntent): void {
  const keys = new Set(Object.keys(intent));
  for (const forbidden of FORBIDDEN_INTENT_KEYS) {
    if (keys.has(forbidden)) {
      throw new Error(
        `refusing to act on an intent with a free-form destination field "${forbidden}": ` +
          "the agent may only create an order escrow",
      );
    }
  }
}
