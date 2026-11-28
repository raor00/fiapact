/**
 * Fiapact SDK — v5 market PDA derivation (spec 003).
 *
 * `marketConfigPda` and `supplierProfilePda` are grounded: their seeds are committed
 * in `lib.rs` (re-exported here from `pdas.ts` / implemented below). The rest are
 * PROVISIONAL, taken from the seed tables in
 * `specs/003-supplier-marketplace-escrow-agent.md` §5 before the Rust
 * `#[account(seeds = ...)]` definitions exist. When the core lane lands one, this
 * file must match it byte for byte: a seed mismatch is a silent, expensive bug,
 * exactly as the v3 note in `pdas.ts` says.
 *
 * Every helper returns the same `[PublicKey, bump]` tuple as `pdas.ts`, so call
 * sites look identical whether they build a v3 or a v5 account.
 */

import { PublicKey } from "@solana/web3.js";

/**
 * `MarketConfig`, seeds `["market-config"]`.
 *
 * Grounded and therefore owned by `pdas.ts`; re-exported here so the market surface
 * stays importable from one module.
 */
export { marketConfigPda } from "./pdas";

/**
 * `SupplierProfile`, seeds `["supplier", owner]`.
 *
 * Grounded and therefore owned by `pdas.ts`; re-exported here so the market surface
 * stays importable from one module.
 */
export { supplierProfilePda } from "./pdas";

/**
 * `Listing`, seeds `["listing", supplier, listing_index]` (spec 003 §5.3).
 * PROVISIONAL: `listing_index` is `SupplierProfile.listing_count`, a `u16`.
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
 * `PurchaseOrder`, seeds `["po", borrower, po_index]` (spec 003 §5.4).
 * PROVISIONAL: `po_index` is the borrower's `po_count`, a `u32`.
 */
export const purchaseOrderPda = (
  programId: PublicKey,
  borrower: PublicKey,
  poIndex: number,
) => {
  const indexBuf = Buffer.alloc(4);
  indexBuf.writeUInt32LE(poIndex);
  return PublicKey.findProgramAddressSync(
    [Buffer.from("po"), borrower.toBuffer(), indexBuf],
    programId,
  );
};

/** Order escrow vault token account, seeds `["order-vault", po]`. PROVISIONAL. */
export const orderVaultPda = (programId: PublicKey, purchaseOrder: PublicKey) =>
  PublicKey.findProgramAddressSync(
    [Buffer.from("order-vault"), purchaseOrder.toBuffer()],
    programId,
  );

/** Order vault authority, seeds `["order-authority", po]`. PROVISIONAL. */
export const orderAuthorityPda = (
  programId: PublicKey,
  purchaseOrder: PublicKey,
) =>
  PublicKey.findProgramAddressSync(
    [Buffer.from("order-authority"), purchaseOrder.toBuffer()],
    programId,
  );

/**
 * `InventoryPosition`, seeds `["inventory", borrower, listing]` (spec 003 §5.5).
 * PROVISIONAL.
 */
export const inventoryPositionPda = (
  programId: PublicKey,
  borrower: PublicKey,
  listing: PublicKey,
) =>
  PublicKey.findProgramAddressSync(
    [Buffer.from("inventory"), borrower.toBuffer(), listing.toBuffer()],
    programId,
  );

/** `RestockPolicy`, seeds `["restock-policy", borrower]`. PROVISIONAL. */
export const restockPolicyPda = (programId: PublicKey, borrower: PublicKey) =>
  PublicKey.findProgramAddressSync(
    [Buffer.from("restock-policy"), borrower.toBuffer()],
    programId,
  );

/** Restock reserve vault, seeds `["restock-vault", borrower]`. PROVISIONAL. */
export const restockVaultPda = (programId: PublicKey, borrower: PublicKey) =>
  PublicKey.findProgramAddressSync(
    [Buffer.from("restock-vault"), borrower.toBuffer()],
    programId,
  );

/** Restock reserve authority, seeds `["restock-authority", borrower]`. PROVISIONAL. */
export const restockAuthorityPda = (
  programId: PublicKey,
  borrower: PublicKey,
) =>
  PublicKey.findProgramAddressSync(
    [Buffer.from("restock-authority"), borrower.toBuffer()],
    programId,
  );

/**
 * `BorrowerMarket`, seeds `["borrower-market", borrower]` (spec 003 §5.4 / §5.8).
 * PROVISIONAL: only exists if the borrower profile layout must stay frozen.
 */
export const borrowerMarketPda = (programId: PublicKey, borrower: PublicKey) =>
  PublicKey.findProgramAddressSync(
    [Buffer.from("borrower-market"), borrower.toBuffer()],
    programId,
  );

/**
 * Reputation points mint authority, seeds `["points-authority"]`
 * (spec 002 §7.4). PROVISIONAL.
 */
export const pointsAuthorityPda = (programId: PublicKey) =>
  PublicKey.findProgramAddressSync([Buffer.from("points-authority")], programId);
