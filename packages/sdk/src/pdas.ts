/**
 * Fiapact SDK — PDA derivation (SKELETON).
 *
 * Seeds must match `programs/fiapact/src/lib.rs` exactly. Any mismatch is a
 * silent, expensive bug: derive once, here, and import everywhere else.
 */

import { PublicKey } from "@solana/web3.js";

import type { ClosePeriod } from "./types";

/** Basis points denominator used by every split. */
export const BPS_DENOMINATOR = 10_000n;

/** Devnet USDC mint (Circle, test tokens, zero value). From proposal v3 §5. */
export const DEVNET_USDC_MINT = new PublicKey(
  "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU",
);

export const configPda = (programId: PublicKey) =>
  PublicKey.findProgramAddressSync([Buffer.from("config")], programId);

/**
 * `MarketConfig`, seeds `["market-config"]` (spec 003 §5.1).
 *
 * Grounded since the core lane committed `initialize_market`, which creates it.
 */
export const marketConfigPda = (programId: PublicKey) =>
  PublicKey.findProgramAddressSync([Buffer.from("market-config")], programId);

/**
 * `SupplierProfile`, seeds `["supplier", owner]` (spec 003 §5.2).
 *
 * Grounded since the core lane committed the seed and `register_supplier` (G12).
 */
export const supplierProfilePda = (programId: PublicKey, owner: PublicKey) =>
  PublicKey.findProgramAddressSync(
    [Buffer.from("supplier"), owner.toBuffer()],
    programId,
  );

/**
 * `Listing`, seeds `["listing", supplier, listing_index]` (spec 003 §5.3).
 *
 * Grounded since G13 committed `create_listing`; `listing_index` is
 * `SupplierProfile.listing_count`, a `u16`.
 */
export const listingPda = (
  programId: PublicKey,
  supplier: PublicKey,
  listingIndex: number,
) => {
  const indexBuf = Buffer.alloc(2);
  indexBuf.writeUInt16LE(listingIndex);
  return PublicKey.findProgramAddressSync(
    [Buffer.from("listing"), supplier.toBuffer(), indexBuf],
    programId,
  );
};

/**
 * `PurchaseOrder`, seeds `["po", merchant, po_index]` (spec 003 §5.4).
 *
 * Committed with WU-2: `po_index` is `MerchantProfile.po_count`, a `u32`.
 */
export const purchaseOrderPda = (
  programId: PublicKey,
  merchant: PublicKey,
  poIndex: number,
) => {
  const indexBuf = Buffer.alloc(4);
  indexBuf.writeUInt32LE(poIndex);
  return PublicKey.findProgramAddressSync(
    [Buffer.from("po"), merchant.toBuffer(), indexBuf],
    programId,
  );
};

/** Order escrow vault token account, seeds `["order-vault", po]`. Committed. */
export const orderVaultPda = (programId: PublicKey, purchaseOrder: PublicKey) =>
  PublicKey.findProgramAddressSync(
    [Buffer.from("order-vault"), purchaseOrder.toBuffer()],
    programId,
  );

/** Order vault authority, seeds `["order-authority", po]`. Committed. */
export const orderAuthorityPda = (
  programId: PublicKey,
  purchaseOrder: PublicKey,
) =>
  PublicKey.findProgramAddressSync(
    [Buffer.from("order-authority"), purchaseOrder.toBuffer()],
    programId,
  );

/**
 * `InventoryPosition`, seeds `["inventory", merchant, listing]`. Committed: created
 * on the first `confirm_delivery` with `init_if_needed`.
 */
export const inventoryPositionPda = (
  programId: PublicKey,
  merchant: PublicKey,
  listing: PublicKey,
) =>
  PublicKey.findProgramAddressSync(
    [Buffer.from("inventory"), merchant.toBuffer(), listing.toBuffer()],
    programId,
  );

export const merchantProfilePda = (programId: PublicKey, merchant: PublicKey) =>
  PublicKey.findProgramAddressSync(
    [Buffer.from("merchant"), merchant.toBuffer()],
    programId,
  );

export const funderProfilePda = (programId: PublicKey, funder: PublicKey) =>
  PublicKey.findProgramAddressSync(
    [Buffer.from("funder"), funder.toBuffer()],
    programId,
  );

export const pactPda = (
  programId: PublicKey,
  merchant: PublicKey,
  pactId: bigint,
) => {
  const idBuf = Buffer.alloc(8);
  idBuf.writeBigUInt64LE(pactId);
  return PublicKey.findProgramAddressSync(
    [Buffer.from("pact"), merchant.toBuffer(), idBuf],
    programId,
  );
};

export const pactEscrowPda = (programId: PublicKey, pact: PublicKey) =>
  PublicKey.findProgramAddressSync(
    [Buffer.from("pact-escrow"), pact.toBuffer()],
    programId,
  );

/**
 * Escrow vault token account, seeds `["pact-vault", pact]`. Created by
 * `create_pact`; never an externally creatable ATA.
 */
export const pactVaultPda = (programId: PublicKey, pact: PublicKey) =>
  PublicKey.findProgramAddressSync(
    [Buffer.from("pact-vault"), pact.toBuffer()],
    programId,
  );

/**
 * Authority of the escrow vault, seeds `["pact-authority", pact]`. The only
 * signer for a vault transfer; the funder never holds it.
 */
export const vaultAuthorityPda = (programId: PublicKey, pact: PublicKey) =>
  PublicKey.findProgramAddressSync(
    [Buffer.from("pact-authority"), pact.toBuffer()],
    programId,
  );

export const dailyClosePda = (
  programId: PublicKey,
  pact: PublicKey,
  closeDate: number,
) => {
  const dateBuf = Buffer.alloc(4);
  dateBuf.writeUInt32LE(closeDate);
  return PublicKey.findProgramAddressSync(
    [Buffer.from("daily-close"), pact.toBuffer(), dateBuf],
    programId,
  );
};

export const saleReceiptPda = (
  programId: PublicKey,
  pact: PublicKey,
  nonce: bigint,
) => {
  const nonceBuf = Buffer.alloc(8);
  nonceBuf.writeBigUInt64LE(nonce);
  return PublicKey.findProgramAddressSync(
    [Buffer.from("sale-receipt"), pact.toBuffer(), nonceBuf],
    programId,
  );
};

/**
 * Caracas business date as yyyymmdd. America/Caracas is UTC-4 with no DST, so
 * a fixed offset is correct here; do not "improve" it with a timezone library.
 */
export function caracasBusinessDate(now: Date = new Date()): number {
  return civilDateFromDays(caracasDays(now));
}

/**
 * Day number since the Unix epoch in America/Caracas, mirroring
 * `caracas_days()` in `lib.rs`. Negative timestamps floor, like Rust's
 * `div_euclid`, so the helper stays correct for dates before 1970 too.
 */
export function caracasDays(now: Date = new Date()): number {
  const seconds = Math.floor(now.getTime() / 1000);
  return Math.floor((seconds - 4 * 60 * 60) / 86_400);
}

/**
 * Close-period date a rail-B entry belongs to, mirroring `caracas_period_date()`
 * in `lib.rs` (spec 002 §3):
 *
 * - `daily` -> today in Caracas;
 * - `weekly` -> the Monday that opens the week containing today.
 *
 * `record_offchain_sale` rejects any other `close_date` with `WrongCloseDate`, so
 * pass this value (not `caracasBusinessDate`) whenever the profile's
 * `closePeriod` is `weekly`.
 */
export function caracasPeriodDate(
  now: Date,
  period: ClosePeriod,
): number {
  const days = caracasDays(now);
  if (period === "daily") return civilDateFromDays(days);
  // 1970-01-01 was a Thursday: with 0 = Monday, Thursday is 3.
  const mondayIndex = (((days + 3) % 7) + 7) % 7;
  return civilDateFromDays(days - mondayIndex);
}

/** `yyyymmdd` for a day number since the Unix epoch. */
function civilDateFromDays(days: number): number {
  const date = new Date(days * 86_400_000);
  return (
    date.getUTCFullYear() * 10_000 +
    (date.getUTCMonth() + 1) * 100 +
    date.getUTCDate()
  );
}

/**
 * One rail-A sale split, mirroring `repay_split`. All values are floored on the
 * program and the funder share is capped by the unreserved obligation.
 */
export interface SaleSplitAmounts {
  toFunder: bigint;
  fee: bigint;
  toMerchant: bigint;
}

/**
 * Mirrors the `repay_split` math exactly: funder share floored from `repayBps`
 * and capped at `outstanding - pendingRepayment`, platform fee floored from
 * `platformFeeBps`, and the merchant receiving the rest. The program guarantees
 * `repayBps + platformFeeBps <= 10_000` at `create_pact`, so the remainder never
 * goes negative.
 */
export function splitSaleOf(
  amount: bigint,
  repayBps: number,
  platformFeeBps: number,
  outstanding: bigint,
  pendingRepayment: bigint = 0n,
): SaleSplitAmounts {
  const available =
    outstanding > pendingRepayment ? outstanding - pendingRepayment : 0n;
  const requested = (amount * BigInt(repayBps)) / BPS_DENOMINATOR;
  const toFunder = requested < available ? requested : available;
  const fee = (amount * BigInt(platformFeeBps)) / BPS_DENOMINATOR;
  return { toFunder, fee, toMerchant: amount - toFunder - fee };
}

/** Platform fee of one sale, floored. Pilot value comes from Config, not code. */
export function platformFeeOf(amount: bigint, feeBps: number): bigint {
  return (amount * BigInt(feeBps)) / BPS_DENOMINATOR;
}

/**
 * Fixed factoring fee embedded in the Pact terms, floored. This is a credit
 * cost, not yield: it is what the funder is owed on top of the principal.
 */
export function factoringFeeOf(amount: bigint, discountBps: number): bigint {
  return (amount * BigInt(discountBps)) / BPS_DENOMINATOR;
}

/** Funder obligation at funding, mirroring `PactEscrow.outstanding`. */
export function totalRepayableOf(amount: bigint, discountBps: number): bigint {
  return amount + factoringFeeOf(amount, discountBps);
}
