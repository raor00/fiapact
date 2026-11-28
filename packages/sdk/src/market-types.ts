/**
 * Fiapact SDK — v5 market types (spec 003): supplier catalog, delivery escrow
 * and the restock agent.
 *
 * PROVISIONAL. These layouts come from `specs/003-supplier-marketplace-escrow-agent.md`
 * §5, which is still a design document: none of these accounts exists in
 * `programs/fiapact/src/state.rs` yet, and no IDL has been generated for them.
 * They are additive on purpose — every v3 name and layout above stays exactly as
 * it is, so a v3 client keeps working while this module lands.
 *
 * The `check:fixtures` script cannot validate these layouts against the compiler
 * yet, so each decoder here says PROVISIONAL and the market fixture test only
 * proves the encoder and the decoder agree with each other, never with an
 * on-chain account. Do not ship a reader for money-moving UI without the core
 * lane landing the corresponding `state.rs` structs first.
 *
 * Naming: `borrower` = `merchant` in v3 code, per spec 002 option B.
 */

import type { PubkeyString } from "./types";

/** state::SupplierCategory (spec 003 §5.2). Append-only. */
export type SupplierCategory =
  | "accessories"
  | "groceries"
  | "packaging"
  | "ingredients"
  | "tools"
  | "education"
  | "parts"
  | "other";

/** state::SupplierStatus (spec 003 §5.2). Append-only. */
export type SupplierStatus = "active" | "frozen" | "offboarded";

/** state::ListingUnit (spec 003 §5.3). Append-only. */
export type ListingUnit = "unit" | "pack" | "kg" | "box" | "seat" | "hour";

/** state::OrderOrigin (spec 003 §5.4). Append-only. */
export type OrderOrigin = "borrower" | "restockAgent";

/** state::OrderState (spec 003 §6). Append-only. */
export type OrderState =
  | "draft"
  | "escrowed"
  | "shipped"
  | "released"
  | "disputed"
  | "refunded"
  | "split"
  | "cancelled";

/**
 * state::DisputeReason (spec 003 §8). Append-only.
 *
 * PROVISIONAL: the spec lists the variant names but no struct, so the order is
 * the order the spec lists them in and must be confirmed by the core lane.
 */
export type DisputeReason =
  | "notReceived"
  | "wrongItem"
  | "shortQuantity"
  | "damaged"
  | "notAsDescribed"
  | "supplierClaimsDelivered"
  | "other";

/**
 * state::DisputeResolution (spec 003 §8).
 *
 * PROVISIONAL AND UNRESOLVED: the spec only defines the outcomes through
 * `supplier_bps` (10000 supplier, 0 borrower, 1..9999 split) and never enumerates
 * this enum's variants. Values below are a local stand-in until the core lane
 * writes `state.rs`; do not treat them as an on-chain contract.
 */
export type DisputeResolution = "none" | "supplierFavor" | "borrowerFavor" | "split";

/** state::RestockFunding (spec 003 §5.6 / §11.6). Append-only. */
export type RestockFunding = "salesReserve" | "pactLine";

/** Mirrors state::MarketConfig (spec 003 §5.1). PROVISIONAL. */
export interface MarketConfigAccount {
  authority: PubkeyString;
  /** Time a supplier has to ship after escrow. Design value TBD. */
  shipWindowSecs: number;
  /** Time the borrower has to confirm or dispute after `mark_shipped`. TBD. */
  confirmWindowSecs: number;
  /** Window in which a dispute may be opened. TBD. */
  disputeWindowSecs: number;
  /** Global kill switch for every restock agent. */
  agentsPaused: boolean;
  /** 4 in the MVP. */
  maxOrderLines: number;
  bump: number;
}

/** Mirrors state::SupplierProfile (spec 003 §5.2). PROVISIONAL. */
export interface SupplierProfileAccount {
  owner: PubkeyString;
  /** Supplier ATA for `Config.mint`; the only release destination. */
  settlement: PubkeyString;
  attestor: PubkeyString;
  /** Salted hash of the KYB file. Never the raw business ID. */
  verificationHash: Uint8Array;
  /** Hash of the sanctions / PEP / wallet screening record. */
  screeningHash: Uint8Array;
  kybAttested: boolean;
  category: SupplierCategory;
  status: SupplierStatus;
  ordersReleased: number;
  ordersRefundedNotShipped: number;
  cancellations: number;
  disputesAgainst: number;
  disputesLost: number;
  /** Used as the listing seed index. */
  listingCount: number;
  expiresAt: number;
  bump: number;
}

/** Mirrors state::Listing (spec 003 §5.3). PROVISIONAL. */
export interface ListingAccount {
  supplier: PubkeyString;
  /** Short public ASCII code, no PII. */
  skuCode: Uint8Array;
  /** Hash of the off-chain title, photo and description. */
  titleHash: Uint8Array;
  unit: ListingUnit;
  /** Stablecoin base units. */
  unitPrice: bigint;
  qtyAvailable: number;
  minOrderQty: number;
  leadTimeHours: number;
  active: boolean;
  /** Bumped by `update_listing`; a PO stores the version it was priced at. */
  version: number;
  bump: number;
}

/** One line of a purchase order (spec 003 §5.4). PROVISIONAL. */
export interface OrderLine {
  listing: PubkeyString;
  listingVersion: number;
  qty: number;
  unitPrice: bigint;
}

/** Dispute record embedded in a purchase order (spec 003 §5.4). PROVISIONAL. */
export interface DisputeRecord {
  /** 0 = none, 1 = borrower, 2 = supplier. */
  openedBy: number;
  reason: DisputeReason;
  evidenceHash: Uint8Array;
  openedAt: number;
  resolution: DisputeResolution;
  supplierBps: number;
  resolver: PubkeyString;
  resolutionHash: Uint8Array;
}

/** Mirrors state::PurchaseOrder (spec 003 §5.4). PROVISIONAL. */
export interface PurchaseOrderAccount {
  borrower: PubkeyString;
  supplier: PubkeyString;
  supplierSettlement: PubkeyString;
  /** `Some` for a catalog Pact, `null` for an agent order. */
  pact: PubkeyString | null;
  origin: OrderOrigin;
  /** Pact vault or restock reserve; the only refund destination. */
  sourceVault: PubkeyString;
  /** Fixed-size array on chain; read `lineCount` entries. */
  lines: OrderLine[];
  lineCount: number;
  total: bigint;
  /** Equals `Pact.purposeHash` for a catalog Pact. */
  linesHash: Uint8Array;
  state: OrderState;
  createdAt: number;
  escrowedAt: number;
  shippedAt: number;
  closedAt: number;
  shipBy: number;
  confirmBy: number;
  /** All zeroes when the supplier did not send one. */
  shipmentHash: Uint8Array;
  /** All zeroes when the borrower did not send one. */
  evidenceHash: Uint8Array;
  dispute: DisputeRecord;
  releasedAmount: bigint;
  refundedAmount: bigint;
  bump: number;
  vaultBump: number;
}

/** Mirrors state::InventoryPosition (spec 003 §5.5). PROVISIONAL. */
export interface InventoryPositionAccount {
  borrower: PubkeyString;
  listing: PubkeyString;
  onHand: number;
  soldSinceRestock: number;
  /** Lifetime units sold through rail A (QR / Solana Pay receipt). */
  soldVerified: bigint;
  /** Lifetime units declared through rail B (Pago Movil / cash). */
  soldDeclared: bigint;
  deliveredTotal: bigint;
  /** Sales recorded beyond what was delivered: a red flag on the audit page. */
  oversold: number;
  /** Units in orders that are escrowed or shipped; prevents double reorders. */
  openOrderQty: number;
  bump: number;
}

/** One line of a restock policy (spec 003 §5.6). PROVISIONAL. */
export interface PolicyLine {
  listing: PubkeyString;
  reorderPoint: number;
  maxQty: number;
  /** 1000 = 1 unit per unit sold. */
  unitsPerSaleMilli: number;
}

/** Mirrors state::RestockPolicy (spec 003 §5.6). PROVISIONAL. */
export interface RestockPolicyAccount {
  borrower: PubkeyString;
  /** Delegate public key held by `services/restock-agent`. */
  agent: PubkeyString;
  fundingSource: RestockFunding;
  /** Fixed-size array on chain; read `lineCount` entries. */
  lines: PolicyLine[];
  lineCount: number;
  perOrderCap: bigint;
  dailyCap: bigint;
  maxOpenOrders: number;
  requireVerifiedSales: boolean;
  reserveBps: number;
  spentToday: bigint;
  /** Caracas calendar day as `yyyymmdd`, same rule as the close date. */
  dayIndex: number;
  openOrders: number;
  active: boolean;
  /** Terminal: a new policy needs a new `set_restock_policy`. */
  revoked: boolean;
  /** 0 = none, 1 = borrower, 2 = officer. */
  revokedBy: number;
  bump: number;
}

/** Max order lines per PO in the MVP, matching `MarketConfig.maxOrderLines`. */
export const MAX_ORDER_LINES = 4;

/** Max policy lines per restock policy (spec 003 §5.6). */
export const MAX_POLICY_LINES = 4;
