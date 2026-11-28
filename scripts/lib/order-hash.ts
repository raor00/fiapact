/**
 * Canonical single-line order hash, mirrored from the program.
 *
 * `programs/fiapact/src/state.rs::order_lines_hash` is
 *
 *     sha256(listing || listing_version_le || qty_le || unit_price_le)
 *
 * a 48-byte preimage, and `create_order` rejects the transaction with
 * `OrderHashMismatch` unless `Pact.invoice_hash` equals it. A catalog Pact
 * therefore proves, from the hash alone, which line it funds.
 *
 * WHY THIS IS COPIED HERE (cross-lane dependency, reported, not hidden):
 * `packages/sdk/src` does not export `orderLinesHash` yet. The SDK lane owns that
 * helper, and the audit reader must share it. Until it exports one, the demo
 * scripts mirror the four-field layout and self-check against the Rust vector
 * (`listing = [7u8; 32]`, version 3, qty 40, unit price 2_500_000). When the SDK
 * exports the helper, delete this file and import theirs.
 */

import { createHash } from "node:crypto";

import { PublicKey } from "@solana/web3.js";

/** 48-byte preimage: pubkey(32) + u32 LE + u32 LE + u64 LE. */
export function orderLinesPreimage(
  listing: PublicKey,
  listingVersion: number,
  qty: number,
  unitPrice: bigint,
): Uint8Array {
  if (!Number.isInteger(listingVersion) || listingVersion < 0) {
    throw new RangeError(`listingVersion must be a non-negative integer: ${listingVersion}`);
  }
  if (!Number.isInteger(qty) || qty < 0) {
    throw new RangeError(`qty must be a non-negative integer: ${qty}`);
  }
  if (unitPrice < 0n) {
    throw new RangeError(`unitPrice must be non-negative: ${unitPrice}`);
  }

  const data = Buffer.alloc(48);
  Buffer.from(listing.toBytes()).copy(data, 0);
  data.writeUInt32LE(listingVersion, 32);
  data.writeUInt32LE(qty, 36);
  data.writeBigUInt64LE(unitPrice, 40);
  return Uint8Array.from(data);
}

/** `sha256(listing || listing_version_le || qty_le || unit_price_le)`. */
export function orderLinesHash(
  listing: PublicKey,
  listingVersion: number,
  qty: number,
  unitPrice: bigint,
): Uint8Array {
  const digest = createHash("sha256")
    .update(orderLinesPreimage(listing, listingVersion, qty, unitPrice))
    .digest();
  return Uint8Array.from(digest);
}
