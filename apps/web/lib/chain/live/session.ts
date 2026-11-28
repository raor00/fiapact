/**
 * Lazily cached live reads for one render. The screens ask for the same few
 * accounts several times (a Pact, its order, its supplier, its listing), so this
 * session fetches each one once and keeps the map small and explicit.
 */

import type {
  ConfigAccount,
  DailyCloseAccount,
  InventoryPositionAccount,
  ListingAccount,
  MerchantProfileAccount,
  PactAccount,
  PactEscrowAccount,
  PurchaseOrderAccount,
  RawListing,
  RawRestockPolicy,
  RawSupplierProfile,
  RestockPolicyAccount,
  SupplierProfileAccount,
} from "@fiapact/sdk";
import type { PublicKey } from "@solana/web3.js";
import type { ChainIndex } from "./index-scan";
import { scanProgram } from "./index-scan";
import { liveContext, readAccountBytes, type LiveContext } from "./sdk";

export type Addressable<T> = { address: string; account: T };

export class LiveSession {
  private readonly cache = new Map<string, unknown>();

  constructor(
    private readonly ctx: LiveContext,
    readonly index: ChainIndex,
  ) {}

  static async open(): Promise<LiveSession> {
    const [ctx, index] = await Promise.all([liveContext(), scanProgram()]);
    return new LiveSession(ctx, index);
  }

  get web3() {
    return this.ctx.web3;
  }

  get programId(): PublicKey {
    return this.ctx.programId;
  }

  get sdk() {
    return this.ctx.sdk;
  }

  nowUnix(): number {
    return Math.floor(Date.now() / 1000);
  }

  key(value: string): PublicKey {
    return new this.ctx.web3.PublicKey(value);
  }

  encode(bytes: Uint8Array): string {
    return new this.ctx.web3.PublicKey(bytes).toBase58();
  }

  /** Memoize a read per render; the factory only runs on a miss. */
  private remember<T>(key: string, factory: () => Promise<T>): Promise<T> {
    const cached = this.cache.get(key);
    if (cached) return cached as Promise<T>;
    const promise = factory();
    this.cache.set(key, promise);
    return promise;
  }

  config(): Promise<ConfigAccount | null> {
    return this.remember("config", () => this.sdk.fetchConfig(this.ctx.reader));
  }

  pact(address: string): Promise<Addressable<PactAccount> | null> {
    return this.remember(`pact:${address}`, async () => {
      const account = await this.sdk.fetchPactByAddress(this.ctx.reader, this.key(address));
      return account ? { address, account } : null;
    });
  }

  escrow(pactAddress: string): Promise<PactEscrowAccount | null> {
    return this.remember(`escrow:${pactAddress}`, () =>
      this.sdk.fetchPactEscrow(this.ctx.reader, this.key(pactAddress)),
    );
  }

  order(address: string): Promise<Addressable<PurchaseOrderAccount> | null> {
    return this.remember(`order:${address}`, async () => {
      const account = await this.sdk.fetchPurchaseOrderByAddress(
        this.ctx.reader,
        this.key(address),
      );
      return account ? { address, account } : null;
    });
  }

  merchant(owner: string): Promise<MerchantProfileAccount | null> {
    return this.remember(`merchant:${owner}`, () =>
      this.sdk.fetchMerchantProfile(this.ctx.reader, this.key(owner)),
    );
  }

  inventory(borrower: string, listing: string): Promise<InventoryPositionAccount | null> {
    return this.remember(`inventory:${borrower}:${listing}`, () =>
      this.sdk.fetchInventoryPosition(this.ctx.reader, this.key(borrower), this.key(listing)),
    );
  }

  dailyClose(pactAddress: string, businessDate: number): Promise<DailyCloseAccount | null> {
    return this.remember(`close:${pactAddress}:${businessDate}`, () =>
      this.sdk.fetchDailyClose(this.ctx.reader, this.key(pactAddress), businessDate),
    );
  }

  supplier(owner: string): Promise<Addressable<SupplierProfileAccount> | null> {
    return this.remember(`supplier:${owner}`, async () => {
      const [profileAddress] = this.sdk.supplierProfilePda(this.ctx.programId, this.key(owner));
      const bytes = await readAccountBytes(this.ctx, profileAddress, "SupplierProfile");
      if (!bytes) return null;
      const raw: RawSupplierProfile = this.sdk.decodeSupplierProfile(bytes);
      return { address: profileAddress.toBase58(), account: this.toSupplier(raw) };
    });
  }

  listing(address: string): Promise<Addressable<ListingAccount> | null> {
    return this.remember(`listing:${address}`, async () => {
      const key = this.key(address);
      const bytes = await readAccountBytes(this.ctx, key, "Listing");
      if (!bytes) return null;
      const raw: RawListing = this.sdk.decodeListing(bytes);
      return { address, account: this.toListing(raw) };
    });
  }

  restockPolicy(borrower: string): Promise<Addressable<RestockPolicyAccount> | null> {
    return this.remember(`policy:${borrower}`, async () => {
      const [policyAddress] = this.sdk.restockPolicyPda(this.ctx.programId, this.key(borrower));
      const bytes = await readAccountBytes(this.ctx, policyAddress, "RestockPolicy");
      if (!bytes) return null;
      const raw: RawRestockPolicy = this.sdk.decodeRestockPolicy(bytes);
      return { address: policyAddress.toBase58(), account: this.toRestockPolicy(raw) };
    });
  }

  /**
   * Buyer orders discovered by the event scan, resolved to accounts. Bounded: only
   * addresses the scan already saw, and only the newest few per Pact.
   */
  async ordersByPact(
    pactAddress: string,
    limit = 4,
  ): Promise<Addressable<PurchaseOrderAccount>[]> {
    const candidates = this.index.addresses.orders.slice(0, 24);
    const resolved = await Promise.all(candidates.map((address) => this.order(address)));
    return resolved
      .filter((entry): entry is Addressable<PurchaseOrderAccount> => entry !== null)
      .filter((entry) => entry.account.pact === pactAddress)
      .slice(0, limit);
  }

  /* ---------------------------------------------- raw decoder -> typed view --- */

  /**
   * The market decoders return `Raw*` shapes (bytes and bigints). These adapters
   * copy field by field, so a decoder change becomes a type error here instead of
   * a silently zeroed screen.
   */
  private toSupplier(raw: RawSupplierProfile): SupplierProfileAccount {
    return {
      owner: this.encode(raw.owner),
      settlement: this.encode(raw.settlement),
      attestor: this.encode(raw.attestor),
      verificationHash: raw.verificationHash,
      screeningHash: raw.screeningHash,
      kybAttested: raw.kybAttested,
      category: raw.category,
      status: raw.status,
      ordersReleased: raw.ordersReleased,
      ordersRefundedNotShipped: raw.ordersRefundedNotShipped,
      cancellations: raw.cancellations,
      disputesAgainst: raw.disputesAgainst,
      disputesLost: raw.disputesLost,
      listingCount: raw.listingCount,
      expiresAt: Number(raw.expiresAt),
      bump: raw.bump,
    };
  }

  private toListing(raw: RawListing): ListingAccount {
    return {
      supplier: this.encode(raw.supplier),
      skuCode: raw.skuCode,
      titleHash: raw.titleHash,
      unit: raw.unit,
      unitPrice: raw.unitPrice,
      qtyAvailable: raw.qtyAvailable,
      minOrderQty: raw.minOrderQty,
      leadTimeHours: raw.leadTimeHours,
      active: raw.active,
      version: raw.version,
      bump: raw.bump,
    };
  }

  private toRestockPolicy(raw: RawRestockPolicy): RestockPolicyAccount {
    return {
      borrower: this.encode(raw.borrower),
      agent: this.encode(raw.agent),
      fundingSource: raw.fundingSource,
      lines: raw.lines.map((line) => ({
        listing: this.encode(line.listing),
        reorderPoint: line.reorderPoint,
        maxQty: line.maxQty,
        unitsPerSaleMilli: line.unitsPerSaleMilli,
      })),
      lineCount: raw.lineCount,
      perOrderCap: raw.perOrderCap,
      dailyCap: raw.dailyCap,
      maxOpenOrders: raw.maxOpenOrders,
      requireVerifiedSales: raw.requireVerifiedSales,
      reserveBps: raw.reserveBps,
      spentToday: raw.spentToday,
      dayIndex: raw.dayIndex,
      openOrders: raw.openOrders,
      active: raw.active,
      revoked: raw.revoked,
      revokedBy: raw.revokedBy,
      bump: raw.bump,
    };
  }
}
