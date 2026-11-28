/**
 * Wire records and the decoder port (WU-3 boundary).
 *
 * A `*Record` is the **account as the program stores it**, field for field, in
 * plain TypeScript. It is intentionally NOT the domain type the engine consumes:
 * the domain uses `"SalesReserve"`, `"Merchant"`, `soldSinceRestockVerified`
 * and so on, while the chain speaks lowercase enums and account order. The
 * reader maps one to the other, explicitly, and throws on anything it cannot
 * represent.
 *
 * WHY AN INTERFACE AND NOT A DECODER TODAY: the exact `RestockPolicy`,
 * `InventoryPosition` and `PurchaseOrder` layouts belong to the program lane
 * (WU-3). Until those structs are committed and an IDL exists, any borsh reader
 * written here would be an invention. So the shapes are fixed (they mirror spec
 * 003 §5 and the SDK's account types) and the decoding itself is a port with an
 * explicit TODO per account.
 */

import { UndecodedLayoutError } from "./errors.ts";
import type { ChainAddress } from "./transport.ts";

/** `MarketConfig` (spec 003 §5.1). */
export interface MarketConfigRecord {
  agentsPaused: boolean;
  /** `level_limits[level]`, base units; index = level. */
  levelLimits: readonly bigint[];
  maxOrderLines: number;
  mint: ChainAddress;
}

/** `RestockPolicy` (spec 003 §5.6). */
export interface RestockPolicyRecord {
  address: ChainAddress;
  borrower: ChainAddress;
  agent: ChainAddress;
  /** Wire enum: lowercase, as declared in the program. */
  fundingSource: "salesReserve" | "pactLine";
  lines: readonly PolicyLineRecord[];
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
  /** 0 none, 1 borrower, 2 officer. */
  revokedBy: number;
}

export interface PolicyLineRecord {
  lineIndex: number;
  listing: ChainAddress;
  reorderPoint: number;
  maxQty: number;
  unitsPerSaleMilli: number;
}

/** `SupplierProfile` (spec 003 §5.2). */
export interface SupplierRecord {
  address: ChainAddress;
  owner: ChainAddress;
  settlement: ChainAddress;
  kybAttested: boolean;
  status: "active" | "frozen" | "offboarded";
  expiresAt: number;
}

/** `Listing` (spec 003 §5.3). */
export interface ListingRecord {
  address: ChainAddress;
  supplier: ChainAddress;
  skuCode: string;
  unit: "unit" | "pack" | "kg" | "box" | "seat" | "hour";
  unitPrice: bigint;
  qtyAvailable: number;
  minOrderQty: number;
  leadTimeHours: number;
  active: boolean;
  version: number;
}

/** `BorrowerProfile` (spec 002 §7.1 / 003 §5.8). */
export interface BorrowerRecord {
  address: ChainAddress;
  kind: "merchant" | "entrepreneur" | "individual";
  level: number;
  frozen: boolean;
  locked: boolean;
  /** `kyc_attested`: flag only, never PII. */
  attested: boolean;
}

/** `InventoryPosition` (spec 003 §5.5). */
export interface InventoryRecord {
  borrower: ChainAddress;
  listing: ChainAddress;
  onHand: number;
  soldSinceRestock: number;
  /**
   * Verified (rail A) share of `sold_since_restock`, maintained by the off-chain
   * indexer. `null` = unknown, and the engine then refuses to order.
   *
   * AMBIGUITY carried from spec 003 §5.5: the struct defines only the LIFETIME
   * `sold_verified` / `sold_declared`, while §11.2 needs the verified part since
   * the last restock. Whoever owns the indexer owns this field.
   */
  soldVerifiedSinceRestock: number | null;
  soldVerified: number;
  soldDeclared: number;
  deliveredTotal: number;
  oversold: number;
  openOrderQty: number;
}

/** `PurchaseOrder` (spec 003 §5.4), the subset the agent may look at. */
export interface PurchaseOrderRecord {
  merchant: ChainAddress;
  supplier: ChainAddress;
  supplierSettlement: ChainAddress;
  /** `null` for an agent order; `Some` for a catalog Pact. */
  pact: ChainAddress | null;
  /** Pact vault or restock reserve: the only refund destination. */
  sourceVault: ChainAddress;
  listing: ChainAddress;
  listingVersion: number;
  qty: number;
  unitPrice: bigint;
  total: bigint;
  state:
    | "draft"
    | "escrowed"
    | "shipped"
    | "released"
    | "disputed"
    | "refunded"
    | "split"
    | "cancelled";
  shipBy: number;
  confirmBy: number;
  /** 0 none, 1 borrower. Agent orders never carry a confirmation here. */
  releasedByConfirmation: boolean;
  poIndex: number;
}

/** Token-account balance of the restock reserve. */
export interface ReserveRecord {
  borrower: ChainAddress;
  balance: bigint;
}

/**
 * Decoder port: raw bytes -> wire record.
 *
 * A real implementation is a borsh reader per account, written against the
 * committed struct and checked against the IDL. Nothing else in this service
 * reads bytes.
 */
export interface ChainRecordDecoders {
  readonly marketConfig: (data: Uint8Array) => MarketConfigRecord;
  readonly restockPolicy: (data: Uint8Array) => RestockPolicyRecord;
  readonly supplier: (data: Uint8Array) => SupplierRecord;
  readonly listing: (data: Uint8Array) => ListingRecord;
  readonly borrower: (data: Uint8Array) => BorrowerRecord;
  readonly inventory: (data: Uint8Array) => InventoryRecord;
  readonly purchaseOrder: (data: Uint8Array) => PurchaseOrderRecord;
  /** Decoded SPL token-account amount, in base units. */
  readonly tokenAccountAmount: (data: Uint8Array) => bigint;
}

const TODO_FOR: Readonly<Record<keyof ChainRecordDecoders, string>> = {
  marketConfig: "write the borsh reader against the committed MarketConfig struct and check it with the IDL",
  restockPolicy: "write the borsh reader against the committed RestockPolicy struct and check it with the IDL",
  supplier: "write the borsh reader against the committed SupplierProfile struct and check it with the IDL",
  listing: "write the borsh reader against the committed Listing struct and check it with the IDL",
  borrower: "write the borsh reader against the committed MerchantProfile/BorrowerProfile struct and check it with the IDL",
  inventory: "write the borsh reader against the committed InventoryPosition struct and check it with the IDL",
  purchaseOrder: "write the borsh reader against the committed PurchaseOrder struct and check it with the IDL",
  tokenAccountAmount:
    "the reserve is an SPL token account: decode its amount with @solana/spl-token once the adapter installs it",
};

function notWired(account: keyof ChainRecordDecoders): never {
  throw new UndecodedLayoutError(account, TODO_FOR[account]);
}

/**
 * The default decoders: every one of them refuses, loudly.
 *
 * This is the honest state of the repository. It is also why the engine can keep
 * running offline through the fixture adapters while the real adapter fails
 * closed instead of producing decisions from misread bytes.
 */
export const UNWIRED_DECODERS: ChainRecordDecoders = {
  marketConfig: () => notWired("marketConfig"),
  restockPolicy: () => notWired("restockPolicy"),
  supplier: () => notWired("supplier"),
  listing: () => notWired("listing"),
  borrower: () => notWired("borrower"),
  inventory: () => notWired("inventory"),
  purchaseOrder: () => notWired("purchaseOrder"),
  tokenAccountAmount: () => notWired("tokenAccountAmount"),
};

/** Build a decoder set where an absent decoder throws with its WU-3 TODO. */
export function decodersWith(
  overrides: Partial<ChainRecordDecoders>,
): ChainRecordDecoders {
  const refuse = (key: keyof ChainRecordDecoders) => () => {
    throw new UndecodedLayoutError(key, TODO_FOR[key]);
  };
  return {
    marketConfig: overrides.marketConfig ?? refuse("marketConfig"),
    restockPolicy: overrides.restockPolicy ?? refuse("restockPolicy"),
    supplier: overrides.supplier ?? refuse("supplier"),
    listing: overrides.listing ?? refuse("listing"),
    borrower: overrides.borrower ?? refuse("borrower"),
    inventory: overrides.inventory ?? refuse("inventory"),
    purchaseOrder: overrides.purchaseOrder ?? refuse("purchaseOrder"),
    tokenAccountAmount: overrides.tokenAccountAmount ?? refuse("tokenAccountAmount"),
  };
}
