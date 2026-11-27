/**
 * Fiapact SDK — PDA derivation (SKELETON).
 *
 * Seeds must match `programs/fiapact/src/lib.rs` exactly. Any mismatch is a
 * silent, expensive bug: derive once, here, and import everywhere else.
 */

import { PublicKey } from "@solana/web3.js";

/** Basis points denominator used by every split. */
export const BPS_DENOMINATOR = 10_000n;

/** Devnet USDC mint (Circle, test tokens, zero value). From proposal v3 §5. */
export const DEVNET_USDC_MINT = new PublicKey(
  "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU",
);

export const configPda = (programId: PublicKey) =>
  PublicKey.findProgramAddressSync([Buffer.from("config")], programId);

export const merchantProfilePda = (programId: PublicKey, merchant: PublicKey) =>
  PublicKey.findProgramAddressSync(
    [Buffer.from("merchant"), merchant.toBuffer()],
    programId,
  );

export const scorePda = (programId: PublicKey, merchant: PublicKey) =>
  PublicKey.findProgramAddressSync(
    [Buffer.from("score"), merchant.toBuffer()],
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
  const utcMinus4 = new Date(now.getTime() - 4 * 60 * 60 * 1000);
  const y = utcMinus4.getUTCFullYear();
  const m = utcMinus4.getUTCMonth() + 1;
  const d = utcMinus4.getUTCDate();
  return y * 10_000 + m * 100 + d;
}

/** Funder share of one sale, floored, capped at the outstanding principal. */
export function funderShareOf(amount: bigint, repayBps: number): bigint {
  const share = (amount * BigInt(repayBps)) / BPS_DENOMINATOR;
  return share > amount ? amount : share;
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
