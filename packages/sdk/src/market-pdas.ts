/**
 * Fiapact SDK — v5 market PDA derivation (spec 003).
 *
 * Every seed below the re-exports is grounded: `market-config`, `supplier`,
 * `listing`, `po`, `order-vault`, `order-authority` and `inventory` are all
 * committed in `lib.rs` and owned by `pdas.ts`. What remains are the PROVISIONAL
 * restock-agent seeds, taken from the tables in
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
 * `Listing`, seeds `["listing", supplier, listing_index]`.
 *
 * Grounded and therefore owned by `pdas.ts`; re-exported here so the market surface
 * stays importable from one module.
 */
export {
  inventoryPositionPda,
  listingPda,
  orderAuthorityPda,
  orderVaultPda,
  purchaseOrderPda,
} from "./pdas";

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
