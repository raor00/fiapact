/**
 * Fiapact SDK — v5 market account codecs (spec 003).
 *
 * `MarketConfig` and `SupplierProfile` are grounded now: their structs are committed
 * in `state.rs`, so `check:fixtures` verifies these decoders against the IDL
 * `anchor build` emitted. `Listing`, `PurchaseOrder`, `InventoryPosition` and
 * `RestockPolicy` remain PROVISIONAL, transcribed from
 * `specs/003-supplier-marketplace-escrow-agent.md` §5 before `state.rs` declares
 * them. The v3 decoders live in `account-codec.ts`; this file is additive and
 * follows the same rules (discriminator skipped, declaration order, throw instead
 * of truncate).
 *
 * The `account:<StructName>` discriminator preimages below are the names spec 003
 * uses. If the core lane names a struct differently, both this file and the
 * `check:fixtures` descriptor must change in the same commit.
 */

import { accountReader, enumAt } from "./account-codec";
import type { BorshReader } from "./borsh";
import { SUPPLIER_CATEGORIES, SUPPLIER_STATUSES } from "./types";
import {
  MAX_ORDER_LINES,
  MAX_POLICY_LINES,
  type DisputeReason,
  type DisputeRecord,
  type DisputeResolution,
  type ListingUnit,
  type OrderLine,
  type OrderOrigin,
  type OrderState,
  type PolicyLine,
  type RestockFunding,
  type SupplierCategory,
  type SupplierStatus,
} from "./market-types";

/** Name Anchor hashes for `account:<name>`; also the IDL account name. */
export const MARKET_ACCOUNT_NAMES = {
  marketConfig: "MarketConfig",
  supplierProfile: "SupplierProfile",
  listing: "Listing",
  purchaseOrder: "PurchaseOrder",
  inventoryPosition: "InventoryPosition",
  restockPolicy: "RestockPolicy",
} as const;

export {
  SUPPLIER_CATEGORIES,
  SUPPLIER_STATUSES,
} from "./types";

export const LISTING_UNITS = [
  "unit",
  "pack",
  "kg",
  "box",
  "seat",
  "hour",
] as const satisfies readonly ListingUnit[];

export const ORDER_ORIGINS = [
  "borrower",
  "restockAgent",
] as const satisfies readonly OrderOrigin[];

export const ORDER_STATES = [
  "draft",
  "escrowed",
  "shipped",
  "released",
  "disputed",
  "refunded",
  "split",
  "cancelled",
] as const satisfies readonly OrderState[];

/** PROVISIONAL: the order is the order spec 003 §8 lists the reasons in. */
export const DISPUTE_REASONS = [
  "notReceived",
  "wrongItem",
  "shortQuantity",
  "damaged",
  "notAsDescribed",
  "supplierClaimsDelivered",
  "other",
] as const satisfies readonly DisputeReason[];

/** PROVISIONAL AND UNRESOLVED: spec 003 §8 never enumerates this enum. */
export const DISPUTE_RESOLUTIONS = [
  "none",
  "supplierFavor",
  "borrowerFavor",
  "split",
] as const satisfies readonly DisputeResolution[];

export const RESTOCK_FUNDINGS = [
  "salesReserve",
  "pactLine",
] as const satisfies readonly RestockFunding[];

export interface RawMarketConfig {
  shipWindowSecs: bigint;
  confirmWindowSecs: bigint;
  disputeWindowSecs: bigint;
  agentsPaused: boolean;
  maxOrderLines: number;
  bump: number;
}

export interface RawSupplierProfile {
  owner: Uint8Array;
  settlement: Uint8Array;
  attestor: Uint8Array;
  verificationHash: Uint8Array;
  screeningHash: Uint8Array;
  kybAttested: boolean;
  category: SupplierCategory;
  status: SupplierStatus;
  ordersReleased: number;
  ordersRefundedNotShipped: number;
  cancellations: number;
  disputesAgainst: number;
  disputesLost: number;
  listingCount: number;
  expiresAt: bigint;
  bump: number;
}

export interface RawListing {
  supplier: Uint8Array;
  skuCode: Uint8Array;
  titleHash: Uint8Array;
  unit: ListingUnit;
  unitPrice: bigint;
  qtyAvailable: number;
  minOrderQty: number;
  leadTimeHours: number;
  active: boolean;
  version: number;
  bump: number;
}

/** Raw order line: the pubkey stays bytes so the codec imports no web3. */
export interface RawOrderLine {
  listing: Uint8Array;
  listingVersion: number;
  qty: number;
  unitPrice: bigint;
}

export interface RawDisputeRecord {
  openedBy: number;
  reason: DisputeReason;
  evidenceHash: Uint8Array;
  openedAt: bigint;
  resolution: DisputeResolution;
  supplierBps: number;
  resolver: Uint8Array;
  resolutionHash: Uint8Array;
}

export interface RawPurchaseOrder {
  borrower: Uint8Array;
  supplier: Uint8Array;
  supplierSettlement: Uint8Array;
  pact: Uint8Array | null;
  origin: OrderOrigin;
  sourceVault: Uint8Array;
  lines: RawOrderLine[];
  lineCount: number;
  total: bigint;
  linesHash: Uint8Array;
  state: OrderState;
  createdAt: bigint;
  escrowedAt: bigint;
  shippedAt: bigint;
  closedAt: bigint;
  shipBy: bigint;
  confirmBy: bigint;
  shipmentHash: Uint8Array;
  evidenceHash: Uint8Array;
  dispute: RawDisputeRecord;
  releasedAmount: bigint;
  refundedAmount: bigint;
  bump: number;
  vaultBump: number;
}

export interface RawInventoryPosition {
  borrower: Uint8Array;
  listing: Uint8Array;
  onHand: number;
  soldSinceRestock: number;
  soldVerified: bigint;
  soldDeclared: bigint;
  deliveredTotal: bigint;
  oversold: number;
  openOrderQty: number;
  bump: number;
}

export interface RawPolicyLine {
  listing: Uint8Array;
  reorderPoint: number;
  maxQty: number;
  unitsPerSaleMilli: number;
}

export interface RawRestockPolicy {
  borrower: Uint8Array;
  agent: Uint8Array;
  fundingSource: RestockFunding;
  lines: RawPolicyLine[];
  lineCount: number;
  perOrderCap: bigint;
  dailyCap: bigint;
  maxOpenOrders: number;
  requireVerifiedSales: boolean;
  reserveBps: number;
  spentToday: bigint;
  dayIndex: number;
  openOrders: number;
  active: boolean;
  revoked: boolean;
  revokedBy: number;
  bump: number;
}

function readOrderLine(r: BorshReader): RawOrderLine {
  return {
    listing: r.fixed(32),
    listingVersion: r.u32(),
    qty: r.u32(),
    unitPrice: r.u64(),
  };
}

function readDisputeRecord(r: BorshReader): RawDisputeRecord {
  return {
    openedBy: r.u8(),
    reason: enumAt(DISPUTE_REASONS, r.u8(), "DisputeReason"),
    evidenceHash: r.fixed(32),
    openedAt: r.i64(),
    resolution: enumAt(DISPUTE_RESOLUTIONS, r.u8(), "DisputeResolution"),
    supplierBps: r.u16(),
    resolver: r.fixed(32),
    resolutionHash: r.fixed(32),
  };
}

/**
 * decode MarketConfig (spec 003 §5.1).
 *
 * Grounded: the struct is committed, so `check:fixtures` compares this decoder with
 * the IDL `anchor build` emitted, not only with the spec table.
 */
export function decodeMarketConfig(data: Uint8Array): RawMarketConfig {
  const r = accountReader(data);
  return {
    shipWindowSecs: r.i64(),
    confirmWindowSecs: r.i64(),
    disputeWindowSecs: r.i64(),
    agentsPaused: r.bool(),
    maxOrderLines: r.u8(),
    bump: r.u8(),
  };
}

/**
 * decode SupplierProfile (spec 003 §5.2).
 *
 * Grounded: the committed struct is verified field by field against the IDL.
 */
export function decodeSupplierProfile(data: Uint8Array): RawSupplierProfile {
  const r = accountReader(data);
  return {
    owner: r.fixed(32),
    settlement: r.fixed(32),
    attestor: r.fixed(32),
    verificationHash: r.fixed(32),
    screeningHash: r.fixed(32),
    kybAttested: r.bool(),
    category: enumAt(SUPPLIER_CATEGORIES, r.u8(), "SupplierCategory"),
    status: enumAt(SUPPLIER_STATUSES, r.u8(), "SupplierStatus"),
    ordersReleased: r.u32(),
    ordersRefundedNotShipped: r.u32(),
    cancellations: r.u32(),
    disputesAgainst: r.u32(),
    disputesLost: r.u32(),
    listingCount: r.u16(),
    expiresAt: r.i64(),
    bump: r.u8(),
  };
}

/** decode Listing (spec 003 §5.3). PROVISIONAL. */
export function decodeListing(data: Uint8Array): RawListing {
  const r = accountReader(data);
  return {
    supplier: r.fixed(32),
    skuCode: r.fixed(16),
    titleHash: r.fixed(32),
    unit: enumAt(LISTING_UNITS, r.u8(), "ListingUnit"),
    unitPrice: r.u64(),
    qtyAvailable: r.u32(),
    minOrderQty: r.u32(),
    leadTimeHours: r.u16(),
    active: r.bool(),
    version: r.u32(),
    bump: r.u8(),
  };
}

/**
 * decode PurchaseOrder (spec 003 §5.4). PROVISIONAL.
 *
 * `lines` is a fixed `[OrderLine; 4]` on chain; the decoder returns the whole
 * array plus `lineCount`, so a caller never has to guess how many entries are
 * meaningful.
 */
export function decodePurchaseOrder(data: Uint8Array): RawPurchaseOrder {
  const r = accountReader(data);
  const borrower = r.fixed(32);
  const supplier = r.fixed(32);
  const supplierSettlement = r.fixed(32);
  const pact = r.option(() => r.fixed(32));
  const origin = enumAt(ORDER_ORIGINS, r.u8(), "OrderOrigin");
  const sourceVault = r.fixed(32);
  const lines: RawOrderLine[] = [];
  for (let i = 0; i < MAX_ORDER_LINES; i += 1) lines.push(readOrderLine(r));
  const lineCount = r.u8();
  return {
    borrower,
    supplier,
    supplierSettlement,
    pact,
    origin,
    sourceVault,
    lines,
    lineCount,
    total: r.u64(),
    linesHash: r.fixed(32),
    state: enumAt(ORDER_STATES, r.u8(), "OrderState"),
    createdAt: r.i64(),
    escrowedAt: r.i64(),
    shippedAt: r.i64(),
    closedAt: r.i64(),
    shipBy: r.i64(),
    confirmBy: r.i64(),
    shipmentHash: r.fixed(32),
    evidenceHash: r.fixed(32),
    dispute: readDisputeRecord(r),
    releasedAmount: r.u64(),
    refundedAmount: r.u64(),
    bump: r.u8(),
    vaultBump: r.u8(),
  };
}

/** decode InventoryPosition (spec 003 §5.5). PROVISIONAL. */
export function decodeInventoryPosition(data: Uint8Array): RawInventoryPosition {
  const r = accountReader(data);
  return {
    borrower: r.fixed(32),
    listing: r.fixed(32),
    onHand: r.u32(),
    soldSinceRestock: r.u32(),
    soldVerified: r.u64(),
    soldDeclared: r.u64(),
    deliveredTotal: r.u64(),
    oversold: r.u32(),
    openOrderQty: r.u32(),
    bump: r.u8(),
  };
}

/** decode RestockPolicy (spec 003 §5.6). PROVISIONAL. */
export function decodeRestockPolicy(data: Uint8Array): RawRestockPolicy {
  const r = accountReader(data);
  const borrower = r.fixed(32);
  const agent = r.fixed(32);
  const fundingSource = enumAt(RESTOCK_FUNDINGS, r.u8(), "RestockFunding");
  const lines: RawPolicyLine[] = [];
  for (let i = 0; i < MAX_POLICY_LINES; i += 1) {
    lines.push({
      listing: r.fixed(32),
      reorderPoint: r.u32(),
      maxQty: r.u32(),
      unitsPerSaleMilli: r.u32(),
    });
  }
  return {
    borrower,
    agent,
    fundingSource,
    lines,
    lineCount: r.u8(),
    perOrderCap: r.u64(),
    dailyCap: r.u64(),
    maxOpenOrders: r.u8(),
    requireVerifiedSales: r.bool(),
    reserveBps: r.u16(),
    spentToday: r.u64(),
    dayIndex: r.u32(),
    openOrders: r.u8(),
    active: r.bool(),
    revoked: r.bool(),
    revokedBy: r.u8(),
    bump: r.u8(),
  };
}

/** Convenience view of a purchase order's meaningful lines. */
export function orderLinesOf(order: RawPurchaseOrder): RawOrderLine[] {
  return order.lines.slice(0, Math.min(order.lineCount, order.lines.length));
}

/** Convenience view of a restock policy's meaningful lines. */
export function policyLinesOf(policy: RawRestockPolicy): RawPolicyLine[] {
  return policy.lines.slice(0, Math.min(policy.lineCount, policy.lines.length));
}

/** Re-exported for callers that shape their own line arrays. */
export type { DisputeRecord, OrderLine, PolicyLine };
