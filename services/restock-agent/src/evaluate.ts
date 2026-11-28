/**
 * The deterministic policy engine (spec 003 section 11.2).
 *
 * This module is PURE: same context in, same decisions out. It reads no clock,
 * no network, no filesystem, holds no key and builds no transaction. Every
 * number it uses comes from an on-chain projection or from the policy itself,
 * so an auditor can replay a decision from account data alone.
 *
 * The agent's whole authority is `agent_place_order` into an order escrow. That
 * is why the output of this module is called an INTENT: it names a policy line,
 * a listing, a quantity and a supplier that the policy already fixed. It has no
 * recipient field, no free-form address field and no amount-to-anywhere field,
 * and it must never grow one.
 */

import { totalFor } from "./money.ts";
import type {
  BaseUnits,
  EvaluationContext,
  LineContext,
  Pubkey,
} from "./types.ts";

/** Why a line or a whole policy produced no order. */
export type SkipCode =
  // policy-level
  | "PolicyRevoked"
  | "PolicyInactive"
  | "AgentNotDelegate"
  | "UnsupportedFundingSource"
  | "TooManyPolicyLines"
  | "BorrowerNotAttested"
  | "BorrowerFrozen"
  | "BorrowerLocked"
  | "BorrowerLevelZero"
  | "BorrowerKindNotAllowed"
  | "MaxOpenOrdersReached"
  // line-level
  | "ListingNotActive"
  | "SupplierFrozen"
  | "SupplierOffboarded"
  | "SupplierKybExpired"
  | "InvalidPolicyLine"
  | "OrderInFlight"
  | "AboveReorderPoint"
  | "VerifiedSalesUnknown"
  | "NothingSoldSinceRestock"
  | "OutOfStock"
  | "QtyBelowMinOrder"
  | "PerOrderCapExceeded"
  | "DailyCapExceeded"
  | "LevelLimitExceeded"
  | "InsufficientReserve";

/** The numbers behind a decision, so the explanation never recomputes them. */
export interface DecisionFacts {
  level?: number;
  levelLimit?: BaseUnits;
  reserveBalance?: BaseUnits;
  perOrderCap?: BaseUnits;
  dailyCap?: BaseUnits;
  spentToday?: BaseUnits;
  spentTodayAfter?: BaseUnits;
  openOrders?: number;
  maxOpenOrders?: number;
  onHand?: number;
  reorderPoint?: number;
  soldSinceRestock?: number;
  effectiveSold?: number;
  unitsPerSaleMilli?: number;
  maxQty?: number;
  minOrderQty?: number;
  qtyAvailable?: number;
  openOrderQty?: number;
  qty?: number;
  unitPrice?: BaseUnits;
  total?: BaseUnits;
  oversold?: number;
  today?: number;
  dayIndex?: number;
}

/** A proposed `agent_place_order`. Note what it does NOT contain. */
export interface OrderIntent {
  kind: "order";
  policy: Pubkey;
  borrower: Pubkey;
  /** Argument for `agent_place_order`: index inside `policy.lines`. */
  lineIndex: number;
  /** The listing the policy line pins. The program re-checks it. */
  listing: Pubkey;
  /** Fixed by the listing: the agent can never choose a supplier freely. */
  supplier: Pubkey;
  skuCode: string;
  qty: number;
  unitPrice: BaseUnits;
  total: BaseUnits;
  facts: DecisionFacts;
}

/** A refusal to order, with the exact reason code for the log/audit trail. */
export interface SkipDecision {
  kind: "skip";
  policy: Pubkey;
  borrower: Pubkey;
  /** `null` when the whole policy was skipped, not one line. */
  lineIndex: number | null;
  code: SkipCode;
  facts: DecisionFacts;
}

export type Decision = OrderIntent | SkipDecision;

export interface Evaluation {
  policy: Pubkey;
  borrower: Pubkey;
  /** One decision per policy line, in policy order, or one policy-level skip. */
  decisions: readonly Decision[];
  /** Working counters the caller may surface (never writes them anywhere). */
  working: {
    /** `spentToday` after a Caracas day rollover. */
    spentToday: BaseUnits;
    /** True when `policy.dayIndex` did not match today. */
    dayRolled: boolean;
  };
}

/** Policy-level checks, in spec order. Returns the first blocking reason. */
function policyBlock(context: EvaluationContext): { code: SkipCode; facts: DecisionFacts } | null {
  const { policy, borrower, config, agent } = context;

  if (policy.revoked) {
    return { code: "PolicyRevoked", facts: { openOrders: policy.openOrders } };
  }
  if (!policy.active) {
    return { code: "PolicyInactive", facts: { openOrders: policy.openOrders } };
  }
  // The delegate key is the only key this service holds; another agent's
  // policy is not ours to reason about.
  if (policy.agent !== agent) {
    return { code: "AgentNotDelegate", facts: {} };
  }
  if (policy.fundingSource !== "SalesReserve") {
    // `PactLine` is roadmap (section 11.6) and is not implemented anywhere.
    return { code: "UnsupportedFundingSource", facts: {} };
  }
  if (policy.lines.length === 0 || policy.lines.length > config.maxOrderLines) {
    return {
      code: "TooManyPolicyLines",
      facts: { maxOpenOrders: policy.maxOpenOrders },
    };
  }
  if (!borrower.attested) {
    return { code: "BorrowerNotAttested", facts: { level: borrower.level } };
  }
  if (borrower.frozen) {
    // Edge case 6: a shipped order still resolves, but the agent stops.
    return { code: "BorrowerFrozen", facts: { level: borrower.level } };
  }
  if (borrower.locked) {
    return { code: "BorrowerLocked", facts: { level: borrower.level } };
  }
  if (borrower.level <= 0) {
    return {
      code: "BorrowerLevelZero",
      facts: { level: borrower.level, levelLimit: config.levelLimits[0] ?? 0n },
    };
  }
  if (borrower.kind === "Individual") {
    // Section 11.5: the individual profile is not agent-eligible in the MVP.
    return { code: "BorrowerKindNotAllowed", facts: { level: borrower.level } };
  }
  if (policy.openOrders >= policy.maxOpenOrders) {
    return {
      code: "MaxOpenOrdersReached",
      facts: { openOrders: policy.openOrders, maxOpenOrders: policy.maxOpenOrders },
    };
  }
  return null;
}

/** Quantity from sold units, line factor, ordering rules and stock. */
function planQty(
  context: EvaluationContext,
  entry: LineContext,
  base: DecisionFacts,
): { qty: number; facts: DecisionFacts } | { code: SkipCode; facts: DecisionFacts } {
  const { line, listing, inventory } = entry;
  const facts: DecisionFacts = {
    ...base,
    soldSinceRestock: inventory.soldSinceRestock,
    unitsPerSaleMilli: line.unitsPerSaleMilli,
    maxQty: line.maxQty,
    minOrderQty: listing.minOrderQty,
    qtyAvailable: listing.qtyAvailable,
    openOrderQty: inventory.openOrderQty,
    oversold: inventory.oversold,
  };

  if (!Number.isInteger(line.unitsPerSaleMilli) || line.unitsPerSaleMilli <= 0) {
    return { code: "InvalidPolicyLine", facts };
  }

  // Section 11.2: with `require_verified_sales`, only rail-A sales count.
  const effectiveSold = context.policy.requireVerifiedSales
    ? inventory.soldSinceRestockVerified
    : inventory.soldSinceRestock;

  if (effectiveSold === null) {
    // Conservative: an unknown verified count is not a licence to order.
    return { code: "VerifiedSalesUnknown", facts };
  }

  const soldFacts: DecisionFacts = { ...facts, effectiveSold };

  // This is the program's own ceiling: qty <= sold_since_restock x factor.
  // Nothing the agent rounds afterwards may cross it (section 11.3.5).
  const allowed = Math.floor((effectiveSold * line.unitsPerSaleMilli) / 1000);
  if (allowed <= 0) {
    return { code: "NothingSoldSinceRestock", facts: soldFacts };
  }

  if (listing.qtyAvailable < listing.minOrderQty) {
    return { code: "OutOfStock", facts: soldFacts };
  }

  const ceiling = Math.min(allowed, line.maxQty, listing.qtyAvailable);
  let qty = ceiling;
  // Below the supplier's minimum: lift to the MOQ, then re-cap to the ceiling.
  if (qty < listing.minOrderQty) {
    qty = Math.min(listing.minOrderQty, ceiling);
  }
  if (qty < listing.minOrderQty) {
    return { code: "QtyBelowMinOrder", facts: soldFacts };
  }

  return { qty, facts: soldFacts };
}

/** One policy line → one decision. */
function decideLine(
  context: EvaluationContext,
  entry: LineContext,
  spentToday: BaseUnits,
): Decision {
  const { policy, borrower, config, reserveBalance } = context;
  const { line, listing, inventory, supplier } = entry;

  const base: DecisionFacts = {
    level: borrower.level,
    levelLimit: config.levelLimits[borrower.level] ?? 0n,
    reserveBalance,
    perOrderCap: policy.perOrderCap,
    dailyCap: policy.dailyCap,
    spentToday,
    openOrders: policy.openOrders,
    maxOpenOrders: policy.maxOpenOrders,
    onHand: inventory.onHand,
    reorderPoint: line.reorderPoint,
    qtyAvailable: listing.qtyAvailable,
    minOrderQty: listing.minOrderQty,
    unitPrice: listing.unitPrice,
    oversold: inventory.oversold,
    today: context.today,
    dayIndex: policy.dayIndex,
  };

  const skip = (code: SkipCode, facts: DecisionFacts = base): SkipDecision => ({
    kind: "skip",
    policy: policy.address,
    borrower: policy.borrower,
    lineIndex: line.lineIndex,
    code,
    facts,
  });

  // §11.3.3: the listing and its supplier must still be good.
  if (!listing.active) return skip("ListingNotActive");
  if (supplier.status === "Offboarded") return skip("SupplierOffboarded");
  if (supplier.status === "Frozen" || !supplier.kybAttested) return skip("SupplierFrozen");
  if (supplier.expiresAt <= context.nowSecs) return skip("SupplierKybExpired");

  // §11.2: one restock in flight per SKU, then the stock threshold.
  if (inventory.openOrderQty > 0) return skip("OrderInFlight");
  if (inventory.onHand > line.reorderPoint) return skip("AboveReorderPoint");

  const planned = planQty(context, entry, base);
  if ("code" in planned) return skip(planned.code, planned.facts);

  const qty = planned.qty;
  const total = totalFor(listing.unitPrice, qty);
  const capped: DecisionFacts = { ...planned.facts, qty, total };

  // §11.3.6: the three caps, then the reserve, then the level limit.
  if (total > policy.perOrderCap) return skip("PerOrderCapExceeded", capped);
  if (spentToday + total > policy.dailyCap) return skip("DailyCapExceeded", capped);
  const levelLimit = config.levelLimits[borrower.level] ?? 0n;
  if (total > levelLimit) return skip("LevelLimitExceeded", capped);
  // §11.3.7: the reserve must cover the whole order; the program funds the
  // order vault from it in the same instruction.
  if (total > reserveBalance) return skip("InsufficientReserve", capped);

  return {
    kind: "order",
    policy: policy.address,
    borrower: policy.borrower,
    lineIndex: line.lineIndex,
    listing: listing.address,
    supplier: supplier.address,
    skuCode: listing.skuCode,
    qty,
    unitPrice: listing.unitPrice,
    total,
    facts: { ...capped, spentTodayAfter: spentToday + total },
  };
}

/**
 * Evaluate one policy. Pure and total: it always returns a decision set, and
 * it never throws for a policy that is merely ineligible.
 */
export function evaluatePolicy(context: EvaluationContext): Evaluation {
  const { policy, borrower, today, config } = context;

  const dayRolled = policy.dayIndex !== today;
  const spentToday = dayRolled ? 0n : policy.spentToday;

  const working = { spentToday, dayRolled };

  const blocked = policyBlock(context);
  if (blocked) {
    return {
      policy: policy.address,
      borrower: policy.borrower,
      decisions: [
        {
          kind: "skip",
          policy: policy.address,
          borrower: policy.borrower,
          lineIndex: null,
          code: blocked.code,
          facts: {
            ...blocked.facts,
            level: blocked.facts.level ?? borrower.level,
            levelLimit: blocked.facts.levelLimit ?? config.levelLimits[borrower.level] ?? 0n,
            perOrderCap: policy.perOrderCap,
            dailyCap: policy.dailyCap,
            spentToday,
            maxOpenOrders: policy.maxOpenOrders,
            today,
            dayIndex: policy.dayIndex,
          },
        },
      ],
      working,
    };
  }

  return {
    policy: policy.address,
    borrower: policy.borrower,
    decisions: context.lines.map((entry) => decideLine(context, entry, spentToday)),
    working,
  };
}
