/**
 * In-memory reference implementations of the ports.
 *
 * Two purposes, both honest:
 *   1. they let the whole loop run with zero network calls (dry-run, tests,
 *      the fixture script), and
 *   2. `ReferenceOrderSimulator` re-checks the program's own rules
 *      (spec 003 section 11.3) INDEPENDENTLY of the off-chain evaluator. Two
 *      implementations of one rule set is not duplication for its own sake: if
 *      they ever disagree, one of them has drifted from the spec, and the dry
 *      run says so before a transaction exists.
 *
 * This file sends nothing. There is no RPC client here and no key material.
 */

import { totalFor } from "./money.ts";
import type { MarketReader, OrderSimulator, SimulationResult } from "./adapter.ts";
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

/** A frozen read of the market: everything the loop may look at. */
export interface MarketSnapshot {
  readonly nowSecs: number;
  readonly config: MarketConfig;
  readonly borrowers: Readonly<Record<Pubkey, BorrowerProfile>>;
  readonly policies: Readonly<Record<Pubkey, RestockPolicy>>;
  /** Keyed by `policyAddress:lineIndex`. */
  readonly lines: Readonly<Record<string, LineContext>>;
  readonly reserves: Readonly<Record<Pubkey, BaseUnits>>;
}

/** Stable key for a policy line inside a snapshot. */
export function lineKey(policy: Pubkey, lineIndex: number): string {
  return `${policy}:${lineIndex}`;
}

/** Thrown when a snapshot is missing something the loop needs. */
export class SnapshotGapError extends Error {
  constructor(what: string) {
    super(`fixture snapshot is missing ${what}`);
    this.name = "SnapshotGapError";
  }
}

function requireLine(snapshot: MarketSnapshot, policy: Pubkey, index: number): LineContext {
  const found = snapshot.lines[lineKey(policy, index)];
  if (!found) throw new SnapshotGapError(`line ${lineKey(policy, index)}`);
  return found;
}

/** `MarketReader` over a snapshot. Deterministic, offline, read-only. */
export class SnapshotMarketReader implements MarketReader {
  readonly #snapshot: MarketSnapshot;

  constructor(snapshot: MarketSnapshot) {
    this.#snapshot = snapshot;
  }

  async readMarketConfig(): Promise<MarketConfig> {
    return this.#snapshot.config;
  }

  async listPoliciesForAgent(agent: Pubkey): Promise<readonly RestockPolicy[]> {
    return Object.values(this.#snapshot.policies).filter((policy) => policy.agent === agent);
  }

  async readBorrowerProfile(borrower: Pubkey): Promise<BorrowerProfile> {
    const profile = this.#snapshot.borrowers[borrower];
    if (!profile) throw new SnapshotGapError(`borrower profile ${borrower}`);
    return profile;
  }

  async readLineContext(policy: RestockPolicy, line: PolicyLine): Promise<LineContext> {
    const found = requireLine(this.#snapshot, policy.address, line.lineIndex);
    if (found.line.listing !== line.listing) {
      throw new SnapshotGapError(
        `line ${lineKey(policy.address, line.lineIndex)} pins ${line.listing}, snapshot has ${found.line.listing}`,
      );
    }
    return found;
  }

  async readRestockReserveBalance(borrower: Pubkey): Promise<BaseUnits> {
    return this.#snapshot.reserves[borrower] ?? 0n;
  }
}

/** Program error name, as spec 003 section 7.1 names them. */
export type ProgramErrorCode =
  | "AgentsPaused"
  | "PolicyRevoked"
  | "PolicyInactive"
  | "AgentNotDelegate"
  | "BorrowerNotVerified"
  | "LineFrozen"
  | "LineLocked"
  | "KindNotAllowedForAgent"
  | "ListingNotActive"
  | "SupplierFrozen"
  | "SupplierKybExpired"
  | "ListingNotInPolicy"
  | "AboveReorderPoint"
  | "OrderInFlight"
  | "MaxOpenOrdersReached"
  | "RestockExceedsSold"
  | "OrderQtyBelowMin"
  | "OrderQtyAboveMax"
  | "OutOfStock"
  | "CapExceeded"
  | "DailyCapExceeded"
  | "InsufficientReserve"
  | "UnknownPolicyLine";

function reject(code: ProgramErrorCode, message: string): SimulationResult {
  return { ok: false, code, message };
}

/**
 * Reference mirror of `agent_place_order` (spec 003 section 11.3).
 *
 * It validates the intent against the snapshot using the SNAPSHOT's numbers,
 * never the intent's own claims: a stale or optimistic intent is exactly what
 * a simulation is for.
 */
export class ReferenceOrderSimulator implements OrderSimulator {
  readonly #snapshot: MarketSnapshot;
  readonly #agent: Pubkey;

  constructor(snapshot: MarketSnapshot, agent: Pubkey) {
    this.#snapshot = snapshot;
    this.#agent = agent;
  }

  async simulateAgentOrder(intent: OrderIntent): Promise<SimulationResult> {
    const snapshot = this.#snapshot;
    const { config } = snapshot;

    if (config.agentsPaused) return reject("AgentsPaused", "MarketConfig.agents_paused is set");

    const policy = snapshot.policies[intent.policy];
    if (!policy) return reject("PolicyInactive", `no policy at ${intent.policy}`);
    if (policy.revoked) return reject("PolicyRevoked", "policy is revoked (terminal)");
    if (!policy.active) return reject("PolicyInactive", "policy is not active");
    if (policy.agent !== this.#agent) {
      return reject("AgentNotDelegate", `signer ${this.#agent} is not policy.agent ${policy.agent}`);
    }
    if (policy.fundingSource !== "SalesReserve") {
      return reject("PolicyInactive", `funding source ${policy.fundingSource} is not supported`);
    }

    const borrower = snapshot.borrowers[policy.borrower];
    if (!borrower) return reject("BorrowerNotVerified", `no profile for ${policy.borrower}`);
    if (!borrower.attested) return reject("BorrowerNotVerified", "borrower KYC is not attested");
    if (borrower.frozen) return reject("LineFrozen", "borrower line is frozen");
    if (borrower.locked) return reject("LineLocked", "borrower line is locked");
    if (borrower.kind === "Individual") {
      return reject("KindNotAllowedForAgent", "individual borrowers cannot use the restock agent");
    }

    const entry = snapshot.lines[lineKey(policy.address, intent.lineIndex)];
    if (!entry) return reject("UnknownPolicyLine", `policy has no line ${intent.lineIndex}`);
    if (entry.line.listing !== intent.listing) {
      return reject("ListingNotInPolicy", `line ${intent.lineIndex} does not pin ${intent.listing}`);
    }
    const { listing, inventory, supplier } = entry;

    if (!listing.active) return reject("ListingNotActive", `listing ${listing.address} is inactive`);
    if (supplier.status !== "Active") {
      return reject("SupplierFrozen", `supplier ${supplier.address} is ${supplier.status}`);
    }
    if (!supplier.kybAttested) return reject("SupplierFrozen", "supplier KYB is not attested");
    if (supplier.expiresAt <= snapshot.nowSecs) {
      return reject("SupplierKybExpired", `KYB expired at ${supplier.expiresAt}`);
    }

    if (inventory.openOrderQty > 0) {
      return reject("OrderInFlight", `${inventory.openOrderQty} units already in flight`);
    }
    if (inventory.onHand > entry.line.reorderPoint) {
      return reject(
        "AboveReorderPoint",
        `on_hand ${inventory.onHand} > reorder_point ${entry.line.reorderPoint}`,
      );
    }
    if (policy.openOrders >= policy.maxOpenOrders) {
      return reject("MaxOpenOrdersReached", `open_orders ${policy.openOrders} >= ${policy.maxOpenOrders}`);
    }

    const qty = intent.qty;
    if (!Number.isInteger(qty) || qty <= 0) return reject("OrderQtyBelowMin", `bad qty ${qty}`);
    if (qty < listing.minOrderQty) {
      return reject("OrderQtyBelowMin", `qty ${qty} < min_order_qty ${listing.minOrderQty}`);
    }
    if (qty > entry.line.maxQty) {
      return reject("OrderQtyAboveMax", `qty ${qty} > line max_qty ${entry.line.maxQty}`);
    }
    if (qty > listing.qtyAvailable) {
      return reject("OutOfStock", `qty ${qty} > qty_available ${listing.qtyAvailable}`);
    }

    const sold = policy.requireVerifiedSales
      ? inventory.soldSinceRestockVerified
      : inventory.soldSinceRestock;
    if (sold === null) {
      return reject("RestockExceedsSold", "verified sales since restock are unknown");
    }
    const allowed = Math.floor((sold * entry.line.unitsPerSaleMilli) / 1000);
    if (qty > allowed) {
      return reject("RestockExceedsSold", `qty ${qty} > allowed ${allowed} (sold ${sold})`);
    }

    const total = totalFor(listing.unitPrice, qty);
    if (total > policy.perOrderCap) {
      return reject("CapExceeded", `total ${total} > per_order_cap ${policy.perOrderCap}`);
    }
    const today = caracasDayOf(snapshot.nowSecs);
    const spentToday = policy.dayIndex === today ? policy.spentToday : 0n;
    if (spentToday + total > policy.dailyCap) {
      return reject(
        "DailyCapExceeded",
        `spent_today ${spentToday} + ${total} > daily_cap ${policy.dailyCap}`,
      );
    }
    const levelLimit = config.levelLimits[borrower.level] ?? 0n;
    if (total > levelLimit) {
      return reject("CapExceeded", `total ${total} > level limit ${levelLimit} (level ${borrower.level})`);
    }

    const reserve = snapshot.reserves[policy.borrower] ?? 0n;
    if (total > reserve) {
      return reject("InsufficientReserve", `total ${total} > reserve ${reserve}`);
    }

    return { ok: true };
  }
}

/** Local copy of the Caracas day rule, so the mirror does not share a bug. */
function caracasDayOf(unixSeconds: number): number {
  const shifted = new Date((unixSeconds - 4 * 60 * 60) * 1000);
  return (
    shifted.getUTCFullYear() * 10_000 + (shifted.getUTCMonth() + 1) * 100 + shifted.getUTCDate()
  );
}
