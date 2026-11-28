/**
 * Domain types for the restock agent (spec 003 section 11).
 *
 * These are the READ SHAPES of the on-chain accounts. They are deliberately
 * plain data: the service never derives an address, never holds a key, and
 * never builds a transaction. A future SDK/program adapter fills these structs
 * from account data; today they are filled from fixtures.
 *
 * Amounts are u64 base units of the pilot stablecoin (6 decimals) and stay
 * `bigint` end to end: no float ever touches money.
 * Quantities and counts are u32 and stay `number` (integers only).
 */

/** Base58 public key. Opaque: this service compares, never constructs. */
export type Pubkey = string;

/** u64 base units, 6 decimals for the pilot stablecoin. Integer math only. */
export type BaseUnits = bigint;

/** Mirrors `BorrowerKind` (spec 002). MVP: `Individual` cannot use the agent. */
export type BorrowerKind = "Merchant" | "Entrepreneur" | "Individual";

/** Mirrors `RestockFunding`. MVP is `SalesReserve` only; `PactLine` is roadmap. */
export type RestockFunding = "SalesReserve" | "PactLine";

/** Mirrors `SupplierStatus`. */
export type SupplierStatus = "Active" | "Frozen" | "Offboarded";

/** Mirrors `ListingUnit`. */
export type ListingUnit = "Unit" | "Pack" | "Kg" | "Box" | "Seat" | "Hour";

/** `SupplierProfile` (spec 003 section 5.2), read-only projection. */
export interface SupplierProfile {
  address: Pubkey;
  owner: Pubkey;
  /** The supplier's settlement token account: the ONLY release destination. */
  settlement: Pubkey;
  /** Flag only: the KYB file itself never leaves the compliance store. */
  kybAttested: boolean;
  status: SupplierStatus;
  /** KYB expiry, unix seconds. */
  expiresAt: number;
}

/** `Listing` (spec 003 section 5.3), read-only projection. */
export interface Listing {
  address: Pubkey;
  supplier: Pubkey;
  /** Short public code, ASCII, no PII (e.g. "FORRO-IP15"). */
  skuCode: string;
  unit: ListingUnit;
  /** Price per unit, base units. A PO copies it; a later change never moves it. */
  unitPrice: BaseUnits;
  qtyAvailable: number;
  minOrderQty: number;
  /** Shown to the borrower; the program derives `ship_by` from it. */
  leadTimeHours: number;
  active: boolean;
  /** Bumped by `update_listing`; a PO stores the version it was priced at. */
  version: number;
}

/** `InventoryPosition` (spec 003 section 5.5), read-only projection. */
export interface InventoryPosition {
  borrower: Pubkey;
  listing: Pubkey;
  /** `+qty` on confirm_delivery, `-qty` on record_sku_sale (saturating). */
  onHand: number;
  /** Sales recorded since the last agent restock; drives the reorder qty. */
  soldSinceRestock: number;
  /**
   * Verified (rail A) share of `soldSinceRestock`, maintained by the off-chain
   * indexer. `null` means "not available".
   *
   * AMBIGUITY (reported, not invented): spec 003 section 5.5 only defines the
   * LIFETIME counters `sold_verified` / `sold_declared`, while section 11.2
   * needs the verified part of `sold_since_restock`. Until the indexer owns
   * that field, this projection is the only honest source; when it is `null`
   * and the policy requires verified sales, the agent SKIPS instead of guessing.
   */
  soldSinceRestockVerified: number | null;
  /** Lifetime rail-A (QR / Solana Pay receipt) units. */
  soldVerified: number;
  /** Lifetime rail-B (Pago Movil / cash at the close) units, declared. */
  soldDeclared: number;
  /** Lifetime confirmed deliveries. */
  deliveredTotal: number;
  /** Sales recorded beyond what was delivered: a red flag on the audit page. */
  oversold: number;
  /** Units in orders that are escrowed or shipped. Prevents double reorders. */
  openOrderQty: number;
}

/** `PolicyLine` (spec 003 section 5.6): one SKU the agent may restock. */
export interface PolicyLine {
  /** Index inside `RestockPolicy.lines`; the argument `agent_place_order` takes. */
  lineIndex: number;
  listing: Pubkey;
  /** Reorder only when `onHand <= reorderPoint`. */
  reorderPoint: number;
  /** Hard ceiling for one order of this line. */
  maxQty: number;
  /** 1000 = 1 unit reordered per unit sold. Recipe factors are stretch. */
  unitsPerSaleMilli: number;
}

/** `RestockPolicy` (spec 003 section 5.6), read-only projection. */
export interface RestockPolicy {
  address: Pubkey;
  /** Owner of the policy; signs set/revoke. The agent never becomes this. */
  borrower: Pubkey;
  /** Delegate public key held by this service, outside the repo. */
  agent: Pubkey;
  fundingSource: RestockFunding;
  lines: readonly PolicyLine[];
  /** Base units. Checked at set time AND at every order. */
  perOrderCap: BaseUnits;
  /** Base units, per Caracas calendar day. */
  dailyCap: BaseUnits;
  maxOpenOrders: number;
  requireVerifiedSales: boolean;
  /** Stretch field: share of the borrower's split leg routed to the reserve. */
  reserveBps: number;
  /** Base units already spent on `dayIndex`. */
  spentToday: BaseUnits;
  /** Caracas day (`yyyymmdd`) that `spentToday` belongs to. */
  dayIndex: number;
  openOrders: number;
  active: boolean;
  /** Terminal: a new policy needs a new `set_restock_policy`. */
  revoked: boolean;
  /** 0 none, 1 borrower, 2 officer. */
  revokedBy: 0 | 1 | 2;
}

/** `BorrowerProfile` (spec 002 section 7.1 / 003 section 5.8), projection. */
export interface BorrowerProfile {
  address: Pubkey;
  kind: BorrowerKind;
  level: number;
  /** Late close or installment: the agent stops, the human resolves it. */
  frozen: boolean;
  /** Default written off by the officer: the agent stops until unlock. */
  locked: boolean;
  /** Flag only: `attested == false` means no policy can legally exist. */
  attested: boolean;
}

/** `MarketConfig` (spec 003 section 5.1 / spec 002 section 7.2), projection. */
export interface MarketConfig {
  /** Global kill switch: every restock agent stops, whoever owns it. */
  agentsPaused: boolean;
  /** `level_limits[level]`, base units, index = level (0..5). */
  levelLimits: readonly BaseUnits[];
  maxOrderLines: number;
  mint: Pubkey;
}

/** Everything the pure evaluator needs for one policy line. */
export interface LineContext {
  line: PolicyLine;
  listing: Listing;
  inventory: InventoryPosition;
  supplier: SupplierProfile;
}

/** Everything the pure evaluator needs for one policy. */
export interface EvaluationContext {
  /** This service's delegate key. Compared, never used to sign here. */
  agent: Pubkey;
  /** Unix seconds, from the injected clock. */
  nowSecs: number;
  /** Caracas calendar day (`yyyymmdd`) for `nowSecs`. */
  today: number;
  config: MarketConfig;
  policy: RestockPolicy;
  borrower: BorrowerProfile;
  /** Restock reserve balance in base units (the borrower's own money). */
  reserveBalance: BaseUnits;
  lines: readonly LineContext[];
}
