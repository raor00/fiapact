/**
 * Fiapact SDK — v5 market types (spec 003): supplier catalog, delivery escrow
 * and the restock agent.
 *
 * Mixed status, and the split is per account, not per file. Committed by the core
 * lane and verified by `check:fixtures` against the generated IDL:
 *
 *   - `MarketConfig` (G11, created by `initialize_market`);
 *   - `SupplierProfile` (seeds `["supplier", owner]`).
 *
 * Still spec-only, so PROVISIONAL: `Listing`, `PurchaseOrder`, `InventoryPosition`
 * and `RestockPolicy`. Their layouts come from
 * `specs/003-supplier-marketplace-escrow-agent.md` §5, which is still a design
 * document, and no compiler has seen them.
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

// Supplier enums and the order-lines cap are grounded (G12), so they live in
// `types.ts` and are re-exported here for the market surface.
// Committed market enums live in `types.ts` (the leaf module) and are re-exported
// here so the market surface stays importable from one place.
import type {
  DisputeReason,
  DisputeResolution,
  ListingUnit,
  OrderOrigin,
  OrderState,
  SupplierCategory,
  SupplierStatus,
} from "./types";
export type {
  DisputeReason,
  DisputeResolution,
  ListingUnit,
  OrderOrigin,
  OrderState,
  SupplierCategory,
  SupplierStatus,
} from "./types";

/** state::RestockFunding (spec 003 §5.6 / §11.6). Append-only. */
export type RestockFunding = "salesReserve" | "pactLine";

/**
 * Mirrors state::MarketConfig (spec 003 §5.1).
 *
 * Grounded since the core lane committed the struct (G11): it holds the five
 * documented fields and a bump, and **no `authority`** — the program validates the
 * caller against `Config.authority` and keeps nothing else. Created by
 * `initialize_market`, seeds `["market-config"]`.
 */
export interface MarketConfigAccount {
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

/**
 * Mirrors state::SupplierProfile (spec 003 §5.2). Grounded: the struct and its
 * `["supplier", owner]` seed are committed, and the decoder is checked against the
 * IDL the compiler emitted.
 */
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

/**
 * Dispute record embedded in a purchase order (spec 003 §5.4). Committed with WU-2.
 *
 * `openedBy` is 0 (none) or 1 (borrower): supplier-opened disputes were cut, so the
 * only opener is the borrower. `supplierBps` is all-or-nothing: 0 refunds the funder,
 * 10000 releases to the supplier.
 */
export interface DisputeRecord {
  openedBy: number;
  reason: DisputeReason;
  evidenceHash: Uint8Array;
  openedAt: number;
  resolution: DisputeResolution;
  supplierBps: number;
  /** Officer that resolved it; all zeroes while the dispute is open. */
  resolver: PubkeyString;
  resolutionHash: Uint8Array;
}

/**
 * Mirrors state::PurchaseOrder. Committed with WU-2, **single line** by design
 * (spec 003 §3.5 cut the four-line version): one order is one listing, one quantity.
 *
 * Seeds `["po", merchant, po_index]`, where `po_index` is the borrower's
 * `MerchantProfile.po_count`. The order vault is `["order-vault", po]`, owned by
 * `["order-authority", po]`.
 */
export interface PurchaseOrderAccount {
  merchant: PubkeyString;
  supplier: PubkeyString;
  /** Copied from `SupplierProfile.settlement` at creation: the only release target. */
  supplierSettlement: PubkeyString;
  /** `Some` for a catalog Pact, `null` for a restock-agent order. */
  pact: PubkeyString | null;
  origin: OrderOrigin;
  /** Pact vault or the restock reserve: the only refund destination. */
  sourceVault: PubkeyString;
  listing: PubkeyString;
  /** The listing version this order was priced at. */
  listingVersion: number;
  qty: number;
  unitPrice: bigint;
  /** Equals `Pact.invoiceHash` for a catalog Pact. */
  linesHash: Uint8Array;
  total: bigint;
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
  releasedAmount: bigint;
  refundedAmount: bigint;
  /** True only when the borrower itself confirmed delivery (spec review §3.5). */
  releasedByConfirmation: boolean;
  /** The `["po", merchant, po_index]` seed value. */
  poIndex: number;
  dispute: DisputeRecord;
  bump: number;
  vaultBump: number;
}

/**
 * Mirrors state::InventoryPosition. Committed with WU-2.
 *
 * Seeds `["inventory", merchant, listing]`, created on first confirmation.
 */
export interface InventoryPositionAccount {
  borrower: PubkeyString;
  listing: PubkeyString;
  /** `+qty` on confirmation, `-qty` on a tagged SKU sale. */
  onHand: number;
  soldSinceRestock: number;
  soldVerifiedSinceRestock: number;
  /** Lifetime units sold through rail A (QR / Solana Pay receipt). */
  soldVerified: bigint;
  /** Lifetime units declared through rail B (Pago Movil / cash / transfer). */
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

/**
 * Max order lines per PO in the MVP. Grounded: `args.ts` owns the constant because
 * `MAX_ORDER_LINES` now exists in `state.rs`; this re-export keeps the market
 * surface importable from one place.
 */
export { MAX_ORDER_LINES } from "./types";

/**
 * Max policy lines per restock policy (spec 003 §5.6).
 *
 * PROVISIONAL: the restock slice is not committed yet.
 */
export const MAX_POLICY_LINES = 4;
