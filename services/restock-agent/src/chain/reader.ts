/**
 * `RpcMarketReader`: the `MarketReader` port over a transport + address book.
 *
 * Two layers, deliberately separated:
 *
 *   1. **Reading** — ask the transport for bytes at an address, check the owner,
 *      hand the bytes to a decoder. Missing account -> typed error. Wrong owner
 *      -> typed error. Undecoded layout -> typed error. Nothing is ever guessed.
 *   2. **Mapping** — wire record -> domain record, field by field. This is where
 *      `"salesReserve"` becomes `"SalesReserve"`, `level` is validated against
 *      the limits array, and an unknown enum value throws instead of collapsing
 *      into a default.
 *
 * The mapping functions are exported on their own so they can be tested without
 * a transport, a cluster or a decoder.
 */

import type { MarketReader } from "../adapter.ts";
import type {
  BaseUnits,
  BorrowerKind,
  BorrowerProfile,
  InventoryPosition,
  LineContext,
  Listing,
  ListingUnit,
  MarketConfig,
  PolicyLine,
  Pubkey,
  RestockFunding,
  RestockPolicy,
  SupplierProfile,
  SupplierStatus,
} from "../types.ts";
import type { AddressBook, PolicySource } from "./address-book.ts";
import {
  AccountMissingError,
  AccountOwnerMismatchError,
  RecordMappingError,
} from "./errors.ts";
import type {
  BorrowerRecord,
  ChainRecordDecoders,
  InventoryRecord,
  ListingRecord,
  MarketConfigRecord,
  PurchaseOrderRecord,
  RestockPolicyRecord,
  SupplierRecord,
} from "./records.ts";
import type { AccountSnapshot, ChainAddress, RpcTransport } from "./transport.ts";

// ---------------------------------------------------------------------------
// Mapping: wire record -> domain
// ---------------------------------------------------------------------------

const BORROWER_KINDS: Readonly<Record<BorrowerRecord["kind"], BorrowerKind>> = {
  merchant: "Merchant",
  entrepreneur: "Entrepreneur",
  individual: "Individual",
};

const SUPPLIER_STATUSES: Readonly<Record<SupplierRecord["status"], SupplierStatus>> = {
  active: "Active",
  frozen: "Frozen",
  offboarded: "Offboarded",
};

const LISTING_UNITS: Readonly<Record<ListingRecord["unit"], ListingUnit>> = {
  unit: "Unit",
  pack: "Pack",
  kg: "Kg",
  box: "Box",
  seat: "Seat",
  hour: "Hour",
};

const FUNDING_SOURCES: Readonly<Record<RestockPolicyRecord["fundingSource"], RestockFunding>> = {
  salesReserve: "SalesReserve",
  pactLine: "PactLine",
};

function lookup<K extends string, V>(table: Readonly<Record<K, V>>, field: string, value: K): V {
  const mapped = table[value];
  if (mapped === undefined) {
    throw new RecordMappingError(field, value, `unknown value; expected one of ${Object.keys(table).join(", ")}`);
  }
  return mapped;
}

function nonNegativeInteger(field: string, value: number): number {
  if (!Number.isInteger(value) || value < 0) {
    throw new RecordMappingError(field, value, "expected a non-negative integer");
  }
  return value;
}

export function mapMarketConfig(record: MarketConfigRecord): MarketConfig {
  if (record.levelLimits.length === 0) {
    throw new RecordMappingError("levelLimits", record.levelLimits, "the level table cannot be empty");
  }
  for (const limit of record.levelLimits) {
    if (limit < 0n) throw new RecordMappingError("levelLimits", limit, "a cap cannot be negative");
  }
  return {
    agentsPaused: record.agentsPaused,
    levelLimits: record.levelLimits,
    maxOrderLines: nonNegativeInteger("maxOrderLines", record.maxOrderLines),
    mint: record.mint,
  };
}

function mapPolicyLine(record: RestockPolicyRecord["lines"][number]): PolicyLine {
  return {
    lineIndex: nonNegativeInteger("lineIndex", record.lineIndex),
    listing: record.listing,
    reorderPoint: nonNegativeInteger("reorderPoint", record.reorderPoint),
    maxQty: nonNegativeInteger("maxQty", record.maxQty),
    unitsPerSaleMilli: nonNegativeInteger("unitsPerSaleMilli", record.unitsPerSaleMilli),
  };
}

export function mapPolicy(record: RestockPolicyRecord): RestockPolicy {
  if (record.revokedBy !== 0 && record.revokedBy !== 1 && record.revokedBy !== 2) {
    throw new RecordMappingError("revokedBy", record.revokedBy, "expected 0 (none), 1 (borrower) or 2 (officer)");
  }
  if (record.perOrderCap < 0n || record.dailyCap < 0n || record.spentToday < 0n) {
    throw new RecordMappingError("caps", record.perOrderCap, "caps and spend cannot be negative");
  }
  return {
    address: record.address,
    borrower: record.borrower,
    agent: record.agent,
    fundingSource: lookup(FUNDING_SOURCES, "fundingSource", record.fundingSource),
    lines: record.lines.map(mapPolicyLine),
    perOrderCap: record.perOrderCap,
    dailyCap: record.dailyCap,
    maxOpenOrders: nonNegativeInteger("maxOpenOrders", record.maxOpenOrders),
    requireVerifiedSales: record.requireVerifiedSales,
    reserveBps: nonNegativeInteger("reserveBps", record.reserveBps),
    spentToday: record.spentToday,
    dayIndex: nonNegativeInteger("dayIndex", record.dayIndex),
    openOrders: nonNegativeInteger("openOrders", record.openOrders),
    active: record.active,
    revoked: record.revoked,
    revokedBy: record.revokedBy,
  };
}

export function mapBorrower(record: BorrowerRecord): BorrowerProfile {
  return {
    address: record.address,
    kind: lookup(BORROWER_KINDS, "kind", record.kind),
    level: nonNegativeInteger("level", record.level),
    frozen: record.frozen,
    locked: record.locked,
    attested: record.attested,
  };
}

export function mapSupplier(record: SupplierRecord): SupplierProfile {
  return {
    address: record.address,
    owner: record.owner,
    settlement: record.settlement,
    kybAttested: record.kybAttested,
    status: lookup(SUPPLIER_STATUSES, "status", record.status),
    expiresAt: record.expiresAt,
  };
}

export function mapListing(record: ListingRecord): Listing {
  return {
    address: record.address,
    supplier: record.supplier,
    skuCode: record.skuCode,
    unit: lookup(LISTING_UNITS, "unit", record.unit),
    unitPrice: record.unitPrice,
    qtyAvailable: nonNegativeInteger("qtyAvailable", record.qtyAvailable),
    minOrderQty: nonNegativeInteger("minOrderQty", record.minOrderQty),
    leadTimeHours: nonNegativeInteger("leadTimeHours", record.leadTimeHours),
    active: record.active,
    version: nonNegativeInteger("version", record.version),
  };
}

export function mapInventory(record: InventoryRecord): InventoryPosition {
  return {
    borrower: record.borrower,
    listing: record.listing,
    onHand: nonNegativeInteger("onHand", record.onHand),
    soldSinceRestock: nonNegativeInteger("soldSinceRestock", record.soldSinceRestock),
    soldSinceRestockVerified:
      record.soldVerifiedSinceRestock === null
        ? null
        : nonNegativeInteger("soldVerifiedSinceRestock", record.soldVerifiedSinceRestock),
    soldVerified: nonNegativeInteger("soldVerified", record.soldVerified),
    soldDeclared: nonNegativeInteger("soldDeclared", record.soldDeclared),
    deliveredTotal: nonNegativeInteger("deliveredTotal", record.deliveredTotal),
    oversold: nonNegativeInteger("oversold", record.oversold),
    openOrderQty: nonNegativeInteger("openOrderQty", record.openOrderQty),
  };
}

/** Kept for the audit/verification path; the engine itself does not need it. */
export function mapPurchaseOrderState(
  record: PurchaseOrderRecord,
): { state: string; total: BaseUnits; shipBy: number; releasedByConfirmation: boolean } {
  return {
    state: record.state,
    total: record.total,
    shipBy: record.shipBy,
    releasedByConfirmation: record.releasedByConfirmation,
  };
}

// ---------------------------------------------------------------------------
// Reader
// ---------------------------------------------------------------------------

export interface RpcMarketReaderOptions {
  transport: RpcTransport;
  addressBook: AddressBook;
  decoders: ChainRecordDecoders;
  policySource: PolicySource;
}

export class RpcMarketReader implements MarketReader {
  readonly #transport: RpcTransport;
  readonly #addressBook: AddressBook;
  readonly #decoders: ChainRecordDecoders;
  readonly #policySource: PolicySource;

  constructor(options: RpcMarketReaderOptions) {
    this.#transport = options.transport;
    this.#addressBook = options.addressBook;
    this.#decoders = options.decoders;
    this.#policySource = options.policySource;
  }

  /** Read one program account, or fail with the address and the reason. */
  async readSnapshot(what: string, address: ChainAddress): Promise<AccountSnapshot> {
    const snapshot = await this.#transport.readAccount(address);
    if (!snapshot) throw new AccountMissingError(what, address);

    const programId = this.#addressBook.programId();
    if (snapshot.owner !== programId) {
      throw new AccountOwnerMismatchError(address, snapshot.owner, programId);
    }
    return snapshot;
  }

  async readMarketConfig(): Promise<MarketConfig> {
    const snapshot = await this.readSnapshot("MarketConfig", this.#addressBook.marketConfig());
    return mapMarketConfig(this.#decoders.marketConfig(snapshot.data));
  }

  async listPoliciesForAgent(agent: Pubkey): Promise<readonly RestockPolicy[]> {
    const addresses = await this.#policySource.listPolicyAddresses(agent);
    const policies: RestockPolicy[] = [];
    for (const address of addresses) {
      const snapshot = await this.readSnapshot("RestockPolicy", address);
      const policy = mapPolicy(this.#decoders.restockPolicy(snapshot.data));
      if (policy.agent !== agent) {
        // The index returned a policy that is not ours. That is a broken index,
        // not a policy to act on.
        throw new RecordMappingError(
          "policy.agent",
          policy.agent,
          `the policy index for ${agent} returned ${policy.address}, whose agent is ${policy.agent}`,
        );
      }
      policies.push(policy);
    }
    return policies;
  }

  async readBorrowerProfile(borrower: Pubkey): Promise<BorrowerProfile> {
    const snapshot = await this.readSnapshot(
      "BorrowerProfile",
      this.#addressBook.borrowerProfile(borrower),
    );
    return mapBorrower(this.#decoders.borrower(snapshot.data));
  }

  async readLineContext(policy: RestockPolicy, line: PolicyLine): Promise<LineContext> {
    const listingAddress = line.listing;
    const listingSnapshot = await this.readSnapshot("Listing", listingAddress);
    const listing = mapListing(this.#decoders.listing(listingSnapshot.data));

    const inventorySnapshot = await this.readSnapshot(
      "InventoryPosition",
      this.#addressBook.inventory(policy.borrower, listingAddress),
    );
    const inventory = mapInventory(this.#decoders.inventory(inventorySnapshot.data));

    // `Listing.supplier` is `SupplierProfile.owner`, so the profile seed is the
    // owner, exactly as `register_supplier` created it.
    const supplierSnapshot = await this.readSnapshot(
      "SupplierProfile",
      this.#addressBook.supplierProfile(listing.supplier),
    );
    const supplier = mapSupplier(this.#decoders.supplier(supplierSnapshot.data));

    if (inventory.listing !== listing.address) {
      throw new RecordMappingError(
        "inventory.listing",
        inventory.listing,
        `the inventory position for ${listing.address} says it tracks ${inventory.listing}`,
      );
    }

    return { line, listing, inventory, supplier };
  }

  async readRestockReserveBalance(borrower: Pubkey): Promise<BaseUnits> {
    // The reserve is an SPL token account, not a program account, so it is read
    // without the owner check: its owner is the token program.
    const address = this.#addressBook.restockReserve(borrower);
    const snapshot = await this.#transport.readAccount(address);
    if (!snapshot) throw new AccountMissingError("RestockReserve", address);
    return this.#decoders.tokenAccountAmount(snapshot.data);
  }
}
