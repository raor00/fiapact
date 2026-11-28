/**
 * Fiapact — Anchor integration tests.
 *
 * DEVNET/LOCALNET ONLY. Test data only. No mainnet fixtures, no funded keys, no
 * committed keypairs, no real money. "Carmen" is a fictional pilot merchant
 * persona, and every invoice hash below is a random placeholder buffer.
 *
 * STATUS, stated plainly: these tests have **never executed** in this repository.
 * There is no Rust toolchain on the machine and dependency installation is not
 * authorized, so `anchor test` could not run (`docs/STATUS.md` lists the
 * blockers). They are written as real assertions rather than skipped TODO shells,
 * and every one of them is expected to pass or fail on its own merits the first
 * time they run. Nothing here was observed green, and nothing is claimed to be.
 *
 * Harness: `anchor test --provider.cluster localnet` → ts-mocha → the ephemeral
 * local validator Anchor spawns. The TypeScript client for Anchor 1.2.2 is
 * `@anchor-lang/core`, not the retired `@coral-xyz/anchor`.
 * Instructions are built with `@fiapact/sdk`, which mirrors the program without a
 * generated IDL, and state is read back with the same SDK's account readers.
 */

import * as anchor from "@anchor-lang/core";
import { assert } from "chai";
import {
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import {
  createMint,
  getAccount,
  getOrCreateAssociatedTokenAccount,
  mintTo,
} from "@solana/spl-token";

import * as sdk from "../packages/sdk/src";
import { createHash } from "node:crypto";

// The v4 argument layout of these two instructions is ahead of the SDK builders
// (packages/sdk is another lane). Encoding them here keeps the suite executable and
// is the only duplication: remove it when the SDK mirrors the new args.
const disc = (name: string) =>
  createHash("sha256").update(`global:${name}`).digest().subarray(0, 8);
const u64le = (v: bigint) => {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(v);
  return b;
};
const u16le = (v: number) => {
  const b = Buffer.alloc(2);
  b.writeUInt16LE(v);
  return b;
};
const i64le = (v: bigint) => {
  const b = Buffer.alloc(8);
  b.writeBigInt64LE(v);
  return b;
};

/** Variant indexes of the v4 enums (append-only, mirrors state.rs). */
const KIND = { merchant: 0, entrepreneur: 1, individual: 2 } as const;
const VERIFICATION = { kyb: 0, kyc: 1 } as const;
const INCOME = {
  posHistory: 0,
  paymentLinkHistory: 1,
  salesRecords: 2,
  paymentStatements: 3,
  payroll: 4,
  recurringTransfers: 5,
} as const;
const REPAY = { percentOfIncoming: 0, fixedInstallments: 1 } as const;
const CLOSE = { daily: 0, weekly: 1 } as const;

const SALE_METHOD = { solanaPay: 0, pagoMovil: 1, cash: 2, bankTransfer: 3 } as const;

const recordOffchainSaleIx = (args: {
  merchant: PublicKey;
  pact: PublicKey;
  nonce: bigint;
  amount: bigint;
  closeDate: number;
  method: keyof typeof SALE_METHOD;
}) => {
  const u32le = (v: number) => {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(v);
    return b;
  };
  return new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: sdk.configPda(PROGRAM_ID)[0], isSigner: false, isWritable: false },
      { pubkey: args.pact, isSigner: false, isWritable: true },
      { pubkey: args.merchant, isSigner: true, isWritable: true },
      {
        pubkey: sdk.merchantProfilePda(PROGRAM_ID, args.merchant)[0],
        isSigner: false,
        isWritable: false,
      },
      { pubkey: sdk.pactEscrowPda(PROGRAM_ID, args.pact)[0], isSigner: false, isWritable: true },
      {
        pubkey: sdk.dailyClosePda(PROGRAM_ID, args.pact, args.closeDate)[0],
        isSigner: false,
        isWritable: true,
      },
      {
        pubkey: sdk.saleReceiptPda(PROGRAM_ID, args.pact, args.nonce)[0],
        isSigner: false,
        isWritable: true,
      },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: Buffer.concat([
      disc("record_offchain_sale"),
      u64le(args.nonce),
      u64le(args.amount),
      u32le(args.closeDate),
      Buffer.from([SALE_METHOD[args.method]]),
    ]),
  });
};

/**
 * Fixture windows (design values TBD; test data here). They are short so the
 * timeout paths of `expire_order` can be observed inside one test run: a ship
 * window long enough for the normal flow, a confirm window long enough to
 * confirm or dispute right after shipping.
 */
const SHIP_WINDOW = 20n;
const CONFIRM_WINDOW = 40n;
const DISPUTE_WINDOW = 40n;
// Single-line MVP (spec review §3.5): the market accepts exactly one line.
const MAX_ORDER_LINES = 1;

const marketConfigPda = () =>
  PublicKey.findProgramAddressSync([Buffer.from("market-config")], PROGRAM_ID)[0];

const supplierPda = (owner: PublicKey) =>
  PublicKey.findProgramAddressSync(
    [Buffer.from("supplier"), owner.toBuffer()],
    PROGRAM_ID,
  )[0];

const registerSupplierIx = (args: {
  attestor: PublicKey;
  supplierOwner: PublicKey;
  /** The supplier's settlement token account; the program validates it. */
  settlement: PublicKey;
  usdcMint: PublicKey;
  verificationHash: Uint8Array;
  screeningHash: Uint8Array;
  category: number;
  expiresAt: bigint;
}) =>
  new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: sdk.configPda(PROGRAM_ID)[0], isSigner: false, isWritable: false },
      { pubkey: args.attestor, isSigner: true, isWritable: true },
      { pubkey: supplierPda(args.supplierOwner), isSigner: false, isWritable: true },
      { pubkey: args.settlement, isSigner: false, isWritable: false },
      {
        pubkey: new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"),
        isSigner: false,
        isWritable: false,
      },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: Buffer.concat([
      disc("register_supplier"),
      args.supplierOwner.toBuffer(),
      Buffer.from(args.verificationHash),
      Buffer.from(args.screeningHash),
      Buffer.from([args.category]),
      i64le(args.expiresAt),
    ]),
  });

const setSupplierStatusIx = (
  attestor: PublicKey,
  supplierOwner: PublicKey,
  status: number,
  reasonCode: number,
) =>
  new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: sdk.configPda(PROGRAM_ID)[0], isSigner: false, isWritable: false },
      { pubkey: attestor, isSigner: true, isWritable: false },
      { pubkey: supplierPda(supplierOwner), isSigner: false, isWritable: true },
    ],
    data: Buffer.concat([
      disc("set_supplier_status"),
      Buffer.from([status]),
      Buffer.from([reasonCode]),
    ]),
  });

const listingPda = (supplier: PublicKey, index: number) => {
  const b = Buffer.alloc(2);
  b.writeUInt16LE(index);
  return PublicKey.findProgramAddressSync(
    [Buffer.from("listing"), supplier.toBuffer(), b],
    PROGRAM_ID,
  )[0];
};

const createListingIx = (args: {
  supplier: PublicKey;
  skuCode: string;
  titleHash: Uint8Array;
  unit: number;
  unitPrice: bigint;
  qtyAvailable: number;
  minOrderQty: number;
  leadTimeHours: number;
  listingIndex: number;
}) => {
  const sku = Buffer.alloc(16);
  sku.write(args.skuCode, 0, "ascii");
  const u32 = (v: number) => {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(v);
    return b;
  };
  const u16 = (v: number) => {
    const b = Buffer.alloc(2);
    b.writeUInt16LE(v);
    return b;
  };
  return new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: sdk.configPda(PROGRAM_ID)[0], isSigner: false, isWritable: false },
      { pubkey: args.supplier, isSigner: true, isWritable: true },
      { pubkey: supplierPda(args.supplier), isSigner: false, isWritable: true },
      {
        pubkey: listingPda(args.supplier, args.listingIndex),
        isSigner: false,
        isWritable: true,
      },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: Buffer.concat([
      disc("create_listing"),
      sku,
      Buffer.from(args.titleHash),
      Buffer.from([args.unit]),
      u64le(args.unitPrice),
      u32(args.qtyAvailable),
      u32(args.minOrderQty),
      u16(args.leadTimeHours),
    ]),
  });
};

// ---------------------------------------------------------------------------
// v5 catalog + delivery escrow: raw builders
//
// The SDK lane has not mirrored the single-line order yet, so the exact account
// order of programs/fiapact/src/lib.rs is encoded here, one builder per
// instruction, with no shared helper that could hide a mismatched account.
// ---------------------------------------------------------------------------

const u32le = (v: number) => {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(v);
  return b;
};

const TOKEN_PROGRAM_ID = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");

const poPda = (merchant: PublicKey, index: number) =>
  PublicKey.findProgramAddressSync(
    [Buffer.from("po"), merchant.toBuffer(), u32le(index)],
    PROGRAM_ID,
  )[0];

const orderVaultPda = (po: PublicKey) =>
  PublicKey.findProgramAddressSync([Buffer.from("order-vault"), po.toBuffer()], PROGRAM_ID)[0];

const orderAuthorityPda = (po: PublicKey) =>
  PublicKey.findProgramAddressSync([Buffer.from("order-authority"), po.toBuffer()], PROGRAM_ID)[0];

const inventoryPda = (merchant: PublicKey, listing: PublicKey) =>
  PublicKey.findProgramAddressSync(
    [Buffer.from("inventory"), merchant.toBuffer(), listing.toBuffer()],
    PROGRAM_ID,
  )[0];

const ix = (name: string, keys: { pubkey: PublicKey; isSigner?: boolean; isWritable?: boolean }[], data: Buffer[]) =>
  new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: keys.map((k) => ({ pubkey: k.pubkey, isSigner: !!k.isSigner, isWritable: !!k.isWritable })),
    data: Buffer.concat([disc(name), ...data]),
  });

const createOrderIx = (args: {
  merchant: PublicKey;
  pact: PublicKey;
  supplier: PublicKey;
  listing: PublicKey;
  poIndex: number;
  qty: number;
  usdcMint: PublicKey;
}) => {
  const po = poPda(args.merchant, args.poIndex);
  return ix(
    "create_order",
    [
      { pubkey: args.merchant, isSigner: true, isWritable: true },
      { pubkey: sdk.configPda(PROGRAM_ID)[0] },
      { pubkey: marketConfigPda() },
      { pubkey: sdk.merchantProfilePda(PROGRAM_ID, args.merchant)[0], isWritable: true },
      { pubkey: args.pact, isWritable: true },
      { pubkey: supplierPda(args.supplier) },
      { pubkey: args.listing, isWritable: true },
      { pubkey: po, isWritable: true },
      { pubkey: orderVaultPda(po), isWritable: true },
      { pubkey: orderAuthorityPda(po) },
      { pubkey: args.usdcMint },
      { pubkey: TOKEN_PROGRAM_ID },
      { pubkey: SystemProgram.programId },
    ],
    [u32le(args.qty)],
  );
};

/** escrow_order is permissionless: no signer at all. */
const escrowOrderIx = (args: {
  pact: PublicKey;
  merchant: PublicKey;
  poIndex: number;
  listing: PublicKey;
  usdcMint: PublicKey;
}) => {
  const po = poPda(args.merchant, args.poIndex);
  return ix(
    "escrow_order",
    [
      { pubkey: sdk.configPda(PROGRAM_ID)[0] },
      { pubkey: marketConfigPda() },
      { pubkey: args.pact },
      { pubkey: po, isWritable: true },
      { pubkey: args.listing },
      { pubkey: sdk.pactVaultPda(PROGRAM_ID, args.pact)[0], isWritable: true },
      { pubkey: sdk.vaultAuthorityPda(PROGRAM_ID, args.pact)[0] },
      { pubkey: orderVaultPda(po), isWritable: true },
      { pubkey: orderAuthorityPda(po) },
      { pubkey: args.usdcMint },
      { pubkey: TOKEN_PROGRAM_ID },
    ],
    [],
  );
};

const markShippedIx = (args: {
  supplier: PublicKey;
  merchant: PublicKey;
  poIndex: number;
  shipmentHash: Uint8Array;
}) =>
  ix(
    "mark_shipped",
    [
      { pubkey: sdk.configPda(PROGRAM_ID)[0] },
      { pubkey: marketConfigPda() },
      { pubkey: args.supplier, isSigner: true },
      { pubkey: poPda(args.merchant, args.poIndex), isWritable: true },
    ],
    [Buffer.from(args.shipmentHash)],
  );

const confirmDeliveryIx = (args: {
  merchant: PublicKey;
  /** Owner of the order, when the signer is deliberately the wrong account. */
  poMerchant?: PublicKey;
  supplierOwner: PublicKey;
  pact: PublicKey;
  poIndex: number;
  listing: PublicKey;
  settlement: PublicKey;
  evidenceHash: Uint8Array;
  usdcMint: PublicKey;
}) => {
  const owner = args.poMerchant ?? args.merchant;
  const po = poPda(owner, args.poIndex);
  return ix(
    "confirm_delivery",
    [
      { pubkey: sdk.configPda(PROGRAM_ID)[0] },
      { pubkey: args.merchant, isSigner: true, isWritable: true },
      { pubkey: po, isWritable: true },
      { pubkey: args.pact, isWritable: true },
      { pubkey: sdk.pactEscrowPda(PROGRAM_ID, args.pact)[0], isWritable: true },
      { pubkey: orderVaultPda(po), isWritable: true },
      { pubkey: orderAuthorityPda(po) },
      { pubkey: supplierPda(args.supplierOwner), isWritable: true },
      { pubkey: args.settlement, isWritable: true },
      { pubkey: inventoryPda(owner, args.listing), isWritable: true },
      { pubkey: args.usdcMint },
      { pubkey: TOKEN_PROGRAM_ID },
      { pubkey: SystemProgram.programId },
    ],
    [Buffer.from(args.evidenceHash)],
  );
};

const expireOrderIx = (args: {
  caller: PublicKey;
  merchant: PublicKey;
  supplierOwner: PublicKey;
  pact: PublicKey;
  poIndex: number;
  listing: PublicKey;
  settlement: PublicKey;
  funder: PublicKey;
  funderAta: PublicKey;
  usdcMint: PublicKey;
}) => {
  const po = poPda(args.merchant, args.poIndex);
  return ix(
    "expire_order",
    [
      { pubkey: sdk.configPda(PROGRAM_ID)[0] },
      { pubkey: args.caller, isSigner: true, isWritable: true },
      { pubkey: po, isWritable: true },
      { pubkey: args.listing, isWritable: true },
      { pubkey: supplierPda(args.supplierOwner), isWritable: true },
      { pubkey: args.pact, isWritable: true },
      { pubkey: sdk.pactEscrowPda(PROGRAM_ID, args.pact)[0], isWritable: true },
      { pubkey: orderVaultPda(po), isWritable: true },
      { pubkey: orderAuthorityPda(po) },
      { pubkey: sdk.pactVaultPda(PROGRAM_ID, args.pact)[0], isWritable: true },
      { pubkey: sdk.vaultAuthorityPda(PROGRAM_ID, args.pact)[0] },
      { pubkey: args.settlement, isWritable: true },
      { pubkey: args.funder },
      { pubkey: args.funderAta, isWritable: true },
      { pubkey: inventoryPda(args.merchant, args.listing), isWritable: true },
      { pubkey: args.usdcMint },
      { pubkey: TOKEN_PROGRAM_ID },
      { pubkey: SystemProgram.programId },
    ],
    [],
  );
};

const openDisputeIx = (args: {
  merchant: PublicKey;
  supplierOwner: PublicKey;
  poIndex: number;
  reason: number;
  evidenceHash: Uint8Array;
}) =>
  ix(
    "open_dispute",
    [
      { pubkey: sdk.configPda(PROGRAM_ID)[0] },
      { pubkey: marketConfigPda() },
      { pubkey: args.merchant, isSigner: true, isWritable: true },
      { pubkey: poPda(args.merchant, args.poIndex), isWritable: true },
      { pubkey: sdk.merchantProfilePda(PROGRAM_ID, args.merchant)[0], isWritable: true },
      { pubkey: supplierPda(args.supplierOwner), isWritable: true },
    ],
    [Buffer.from([args.reason]), Buffer.from(args.evidenceHash)],
  );

const resolveDisputeIx = (args: {
  authority: PublicKey;
  merchant: PublicKey;
  supplierOwner: PublicKey;
  pact: PublicKey;
  poIndex: number;
  listing: PublicKey;
  settlement: PublicKey;
  funder: PublicKey;
  funderAta: PublicKey;
  supplierBps: number;
  resolutionHash: Uint8Array;
  usdcMint: PublicKey;
}) => {
  const po = poPda(args.merchant, args.poIndex);
  return ix(
    "resolve_dispute",
    [
      { pubkey: sdk.configPda(PROGRAM_ID)[0] },
      { pubkey: args.authority, isSigner: true, isWritable: true },
      { pubkey: po, isWritable: true },
      { pubkey: sdk.merchantProfilePda(PROGRAM_ID, args.merchant)[0], isWritable: true },
      { pubkey: supplierPda(args.supplierOwner), isWritable: true },
      { pubkey: args.listing, isWritable: true },
      { pubkey: args.pact, isWritable: true },
      { pubkey: sdk.pactEscrowPda(PROGRAM_ID, args.pact)[0], isWritable: true },
      { pubkey: orderVaultPda(po), isWritable: true },
      { pubkey: orderAuthorityPda(po) },
      { pubkey: sdk.pactVaultPda(PROGRAM_ID, args.pact)[0], isWritable: true },
      { pubkey: sdk.vaultAuthorityPda(PROGRAM_ID, args.pact)[0] },
      { pubkey: args.settlement, isWritable: true },
      { pubkey: args.funder },
      { pubkey: args.funderAta, isWritable: true },
      { pubkey: inventoryPda(args.merchant, args.listing), isWritable: true },
      { pubkey: args.usdcMint },
      { pubkey: TOKEN_PROGRAM_ID },
      { pubkey: SystemProgram.programId },
    ],
    [u16le(args.supplierBps), Buffer.from(args.resolutionHash)],
  );
};

/** The canonical 48-byte line hash the program computes (spec review §3.5). */
const linesHash = (listing: PublicKey, version: number, qty: number, unitPrice: bigint) =>
  createHash("sha256")
    .update(
      Buffer.concat([
        listing.toBuffer(),
        u32le(version),
        u32le(qty),
        u64le(unitPrice),
      ]),
    )
    .digest();

const initializeMarketIx = (
  authority: PublicKey,
  shipWindow: bigint,
  confirmWindow: bigint,
  disputeWindow: bigint,
  maxOrderLines: number,
) =>
  new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: sdk.configPda(PROGRAM_ID)[0], isSigner: false, isWritable: false },
      { pubkey: authority, isSigner: true, isWritable: true },
      { pubkey: marketConfigPda(), isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: Buffer.concat([
      disc("initialize_market"),
      i64le(shipWindow),
      i64le(confirmWindow),
      i64le(disputeWindow),
      Buffer.from([maxOrderLines]),
    ]),
  });

const initializePlatformIx = (
  authority: PublicKey,
  complianceAuthority: PublicKey,
  usdcMint: PublicKey,
  globalPactCap: bigint,
  platformFeeBps: number,
  levelLimits: bigint[],
) =>
  new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: authority, isSigner: true, isWritable: true },
      { pubkey: sdk.configPda(PROGRAM_ID)[0], isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: Buffer.concat([
      disc("initialize_platform"),
      complianceAuthority.toBuffer(),
      usdcMint.toBuffer(),
      u64le(globalPactCap),
      u16le(platformFeeBps),
      ...levelLimits.map(u64le),
    ]),
  });

interface RegisterMerchantV4 {
  attestor: PublicKey;
  merchantOwner: PublicKey;
  kind: keyof typeof KIND;
  verification: keyof typeof VERIFICATION;
  incomeSource: keyof typeof INCOME;
  repayMode: keyof typeof REPAY;
  closePeriod: keyof typeof CLOSE;
  verificationHash: Uint8Array;
  attestedIncome: bigint;
  tier: number;
  expiresAt: bigint;
}

const registerMerchantIx = (args: RegisterMerchantV4) =>
  new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: sdk.configPda(PROGRAM_ID)[0], isSigner: false, isWritable: false },
      { pubkey: args.attestor, isSigner: true, isWritable: true },
      {
        pubkey: sdk.merchantProfilePda(PROGRAM_ID, args.merchantOwner)[0],
        isSigner: false,
        isWritable: true,
      },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: Buffer.concat([
      disc("register_merchant"),
      args.merchantOwner.toBuffer(),
      Buffer.from([KIND[args.kind]]),
      Buffer.from([VERIFICATION[args.verification]]),
      Buffer.from([INCOME[args.incomeSource]]),
      Buffer.from([REPAY[args.repayMode]]),
      Buffer.from([CLOSE[args.closePeriod]]),
      Buffer.from(args.verificationHash),
      u64le(args.attestedIncome),
      Buffer.from([args.tier]),
      i64le(args.expiresAt),
    ]),
  });

// Must equal `declare_id!` in programs/fiapact/src/lib.rs and the address in
// Anchor.toml. It is the address of the build keypair Anchor generated under
// target/deploy/, synced with `anchor keys sync`, because a placeholder string can
// never match a real program account.
const PROGRAM_ID = new PublicKey("2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G");

const USDC = 1_000_000; // 6 decimals
const PACT_AMOUNT = BigInt(100 * USDC);
const GLOBAL_CAP = BigInt(1_000 * USDC);
// Level ladder fixture. The prompt's example ladder is L1 100 / L2 250 / L3 500
// USDC (design values, L4-L5 TBD); here it is test data passed to the program.
const LEVEL_LIMITS = [
  0n,
  BigInt(100 * USDC),
  BigInt(250 * USDC),
  BigInt(500 * USDC),
  BigInt(500 * USDC),
  BigInt(500 * USDC),
];
const FUNDER_LIMIT = BigInt(500 * USDC);
const PLATFORM_FEE_BPS = 500; // 5 %, a test value, not a design fact
const DISCOUNT_BPS = 500; // 5 % fixed factoring cost
const REPAY_BPS = 6_000; // 60 % of every sale goes to the funder

describe("fiapact", () => {
  // The URL and wallet come from the harness environment (ANCHOR_PROVIDER_URL /
  // ANCHOR_WALLET). The commitment is pinned here: with the provider default
  // ("processed") a young local validator can hand out a blockhash its own
  // preflight bank does not know yet, and every send dies with "Blockhash not
  // found" before the program is even reached. "confirmed" is what the rest of
  // this suite asserts on anyway.
  const env = anchor.AnchorProvider.env();
  const provider = new anchor.AnchorProvider(env.connection, env.wallet, {
    commitment: "confirmed",
    preflightCommitment: "confirmed",
  });
  anchor.setProvider(provider);
  const connection = provider.connection;

/** Minimal raw decode of SupplierProfile (SDK lane has not mirrored it yet). */
const readSupplierRaw = async (owner: PublicKey) => {
  const info = await connection.getAccountInfo(supplierPda(owner), "confirmed");
  if (!info) return null;
  const d = info.data.subarray(8);
  let o = 0;
  const pkAt = () => {
    const v = new Uint8Array(d.subarray(o, o + 32));
    o += 32;
    return v;
  };
  const u8 = () => d[o++];
  const bool = () => d[o++] === 1;
  const u32v = () => {
    const v = Buffer.from(d.subarray(o, o + 4)).readUInt32LE(0);
    o += 4;
    return v;
  };
  const u16v = () => {
    const v = Buffer.from(d.subarray(o, o + 2)).readUInt16LE(0);
    o += 2;
    return v;
  };
  const i64v = () => {
    const v = Buffer.from(d.subarray(o, o + 8)).readBigInt64LE(0);
    o += 8;
    return v;
  };
  const owner_ = pkAt();
  const settlement = pkAt();
  pkAt(); // attestor
  const verificationHash = pkAt();
  const screeningHash = pkAt();
  const kybAttested = bool();
  const category = u8();
  const status = u8();
  const ordersReleased = u32v();
  const ordersRefunded = u32v();
  const cancellations = u32v();
  const disputesAgainst = u32v();
  const disputesLost = u32v();
  const listingCount = u16v();
  const expiresAt = i64v();
  return {
    owner: owner_,
    settlement,
    verificationHash,
    screeningHash,
    kybAttested,
    category,
    status,
    ordersReleased,
    ordersRefunded,
    cancellations,
    disputesAgainst,
    disputesLost,
    listingCount,
    expiresAt,
  };
};


/** Raw read + minimal decode of Config (layout changed in Phase 1.2). */
const readConfigRaw = async () => {
  const [pda] = sdk.configPda(PROGRAM_ID);
  const info = await connection.getAccountInfo(pda, "confirmed");
  if (!info) return null;
  const d = info.data.subarray(8);
  let o = 0;
  const key = () => new PublicKey(d.subarray((o += 32) - 32, o)).toBase58();
  const u64at = (off: number) => {
    const b = Buffer.from(d.subarray(off, off + 8));
    return b.readBigUInt64LE(0);
  };
  const authority = key();
  const complianceAuthority = key();
  const usdcMint = key();
  const paused = d[o] === 1;
  o += 1;
  const globalPactCap = u64at(o);
  o += 8;
  const platformFeeBps = Buffer.from(d.subarray(o, o + 2)).readUInt16LE(0);
  o += 2;
  const levelLimits: bigint[] = [];
  for (let i = 0; i < 6; i += 1) {
    levelLimits.push(u64at(o));
    o += 8;
  }
  const bump = d[o];
  return { authority, complianceAuthority, usdcMint, paused, globalPactCap, platformFeeBps, levelLimits, bump };
};

/** Raw read + minimal decode of MerchantProfile (layout changed in Phase 1.2). */
const readProfileRaw = async (owner: PublicKey) => {
  const [pda] = sdk.merchantProfilePda(PROGRAM_ID, owner);
  const info = await connection.getAccountInfo(pda, "confirmed");
  if (!info) return null;
  const d = info.data.subarray(8);
  let o = 0;
  const pkAt = () => {
    const v = new Uint8Array(d.subarray(o, o + 32));
    o += 32;
    return v;
  };
  const u8 = () => d[o++];
  const bool = () => d[o++] === 1;
  const u64v = () => {
    const v = Buffer.from(d.subarray(o, o + 8)).readBigUInt64LE(0);
    o += 8;
    return v;
  };
  const i64v = () => {
    const v = Buffer.from(d.subarray(o, o + 8)).readBigInt64LE(0);
    o += 8;
    return v;
  };
  const u32v = () => {
    const v = Buffer.from(d.subarray(o, o + 4)).readUInt32LE(0);
    o += 4;
    return v;
  };
  const owner_ = new PublicKey(pkAt()).toBase58();
  const attestor = new PublicKey(pkAt()).toBase58();
  const tier = u8();
  const level = u8();
  const frozen = bool();
  const expiresAt = i64v();
  const kind = u8();
  const verification = u8();
  const verificationHash = pkAt();
  const kycAttested = bool();
  const incomeSource = u8();
  const attestedIncome = u64v();
  const repayMode = u8();
  const closePeriod = u8();
  const limit = u64v();
  const onTimePayments = u32v();
  const latePayments = u32v();
  const closedPacts = u32v();
  const defaults = u32v();
  const confirmedDeliveries = u32v();
  const disputesOpened = u32v();
  const disputesLost = u32v();
  const poCount = u32v();
  const locked = bool();
  const historyHash = pkAt();
  const bump = d[o];
  return {
    owner: owner_, attestor, tier, level, frozen, expiresAt, kind, verification,
    verificationHash, kycAttested, incomeSource, attestedIncome, repayMode,
    closePeriod, limit, onTimePayments, latePayments, closedPacts, defaults,
    confirmedDeliveries, disputesOpened, disputesLost, poCount, locked,
    historyHash, bump,
  };
};


  const ctx: sdk.ProgramContext = { programId: PROGRAM_ID };
  const reader: sdk.ReaderContext = { connection, programId: PROGRAM_ID };

  // Distinct keypairs on purpose: no constraint is relaxed for an alias.
  const governance = Keypair.generate();
  const compliance = Keypair.generate();
  const merchant = Keypair.generate();
  const funder = Keypair.generate();
  const supplier = Keypair.generate();
  const customer = Keypair.generate();

  const kybHash = Buffer.alloc(32, 11);
  const kycHash = Buffer.alloc(32, 12);
  const screeningHash = Buffer.alloc(32, 13);
  const historyHash = Buffer.alloc(32, 14);

  let usdcMint: PublicKey;
  let configPda: PublicKey;
  const tokenAccounts = new Map<string, PublicKey>();
  let nextPactId = 1n;

  const account = (owner: Keypair) => {
    const found = tokenAccounts.get(owner.publicKey.toBase58());
    assert.isDefined(found, `missing token account for ${owner.publicKey.toBase58()}`);
    return found as PublicKey;
  };

  /**
   * Send one signed transaction and wait for *that signature*.
   *
   * Never resend: on a young local validator the websocket confirmation can
   * time out after the transaction already landed, and a resend of a
   * non-idempotent instruction would then fail with a confusing "already in
   * use". Polling the signature status is exact and cannot double-execute.
   */
  const sendTx = async (tx: Transaction, signers: Keypair[]) => {
    const providerWallet = provider.wallet as unknown as { payer?: Keypair };
    if (!tx.feePayer) tx.feePayer = provider.wallet.publicKey;
    const blockhash = await connection.getLatestBlockhash("confirmed");
    tx.recentBlockhash = blockhash.blockhash;
    const seen = new Set<string>();
    const unique = [...signers, ...(providerWallet.payer ? [providerWallet.payer] : [])].filter(
      (signer) => {
        const key = signer.publicKey.toBase58();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      },
    );
    tx.sign(...unique);

    const signature = await connection.sendRawTransaction(tx.serialize(), {
      skipPreflight: false,
      preflightCommitment: "confirmed",
    });

    const deadline = Date.now() + 60_000;
    for (;;) {
      const { value } = await connection.getSignatureStatuses([signature]);
      const status = value[0];
      if (status) {
        if (status.err) {
          const detail = await connection.getTransaction(signature, {
            maxSupportedTransactionVersion: 0,
          });
          throw new Error(
            `transaction ${signature} failed: ${JSON.stringify(status.err)}\n` +
              (detail?.meta?.logMessages ?? []).join("\n"),
          );
        }
        if (status.confirmationStatus === "confirmed" || status.confirmationStatus === "finalized") {
          return signature;
        }
      }
      if (Date.now() > deadline) {
        throw new Error(`transaction ${signature} was not confirmed in 60s`);
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  };

  const send = async (instruction: TransactionInstruction, ...signers: Keypair[]) =>
    sendTx(new Transaction().add(instruction), signers);

  /**
   * Fund a fresh signer from the provider wallet. The local faucet drops requests
   * under load and a dropped airdrop looks exactly like a hung transaction, so
   * the suite moves lamports with a normal system transfer instead.
   */
  const airdrop = async (who: Keypair) => {
    const tx = new Transaction().add(
      SystemProgram.transfer({
        fromPubkey: provider.wallet.publicKey,
        toPubkey: who.publicKey,
        lamports: 2 * LAMPORTS_PER_SOL,
      }),
    );
    await sendTx(tx, []);
  };

  /**
   * Wait until a just-created account is visible to the preflight bank. A young
   * local validator can confirm an account at `confirmed` while the bank its
   * preflight uses still starts before it, and then the program sees a
   * non-existent account. `finalized` is always behind preflight.
   */
  const waitForAccount = async (address: PublicKey) => {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (await connection.getAccountInfo(address, "finalized")) return;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.fail(`account ${address.toBase58()} never became visible`);
  };

  /**
   * Wait until an amount is visible to the preflight bank, for the same reason as
   * `waitForAccount`: a token balance minted a moment ago is not yet visible.
   */
  const waitForBalance = async (address: PublicKey, minimum: bigint) => {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (await connection.getAccountInfo(address, "finalized")) {
        const account = await getAccount(connection, address, "finalized");
        if (account.amount >= minimum) return;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.fail(`balance of ${address.toBase58()} never reached ${minimum}`);
  };

  /** The validator's own clock, which is what the program compares against. */
  const chainNow = async () => {
    const slot = await connection.getSlot("confirmed");
    const blockTime = await connection.getBlockTime(slot);
    assert.isNotNull(blockTime, "the validator has no block time yet");
    return blockTime!;
  };

  /** Wait until the on-chain clock is past a deadline the program enforces. */
  const waitPast = async (deadline: number, label: string) => {
    for (let attempt = 0; attempt < 120; attempt += 1) {
      if ((await chainNow()) > deadline) return;
      await new Promise((resolve) => setTimeout(resolve, 1_000));
    }
    assert.fail(`the on-chain clock never passed ${label} (${deadline})`);
  };

  /** Stable snapshot of a decoded account, BigInt included. */
  const snapshotOf = (value: unknown) =>
    JSON.stringify(value, (_key, inner) =>
      typeof inner === "bigint" ? inner.toString() : inner,
    );

  /** Assert the transaction fails and the message names the expected error. */
  const expectFailure = async (action: Promise<unknown>, expected: string) => {
    try {
      await action;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      assert.match(
        message,
        new RegExp(expected),
        `expected ${expected}, received: ${message}`,
      );
      return;
    }
    assert.fail(`expected the transaction to fail with ${expected}`);
  };

  before(async () => {
    for (const who of [governance, compliance, merchant, funder, supplier, customer]) {
      await airdrop(who);
    }

    usdcMint = await createMint(connection, governance, governance.publicKey, null, 6);
    for (const who of [governance, compliance, merchant, funder, supplier, customer]) {
      const ata = await getOrCreateAssociatedTokenAccount(
        connection,
        governance,
        usdcMint,
        who.publicKey,
      );
      tokenAccounts.set(who.publicKey.toBase58(), ata.address);
    }
    for (const who of [funder, merchant, customer]) {
      await mintTo(
        connection,
        governance,
        usdcMint,
        account(who),
        governance,
        BigInt(1_000 * USDC),
      );
    }

    configPda = sdk.configPda(PROGRAM_ID)[0];
    await send(
      initializePlatformIx(
        governance.publicKey,
        compliance.publicKey,
        usdcMint,
        GLOBAL_CAP,
        PLATFORM_FEE_BPS,
        LEVEL_LIMITS,
      ),
      governance,
    );
    await send(
      initializeMarketIx(
        governance.publicKey,
        SHIP_WINDOW,
        CONFIRM_WINDOW,
        DISPUTE_WINDOW,
        MAX_ORDER_LINES,
      ),
      governance,
    );
  });

  /** Register Carmen (fictional merchant) if she is not registered yet. */
  const ensureMerchant = async () => {
    const existing = await readProfileRaw(merchant.publicKey);
    if (existing) return existing;
    await send(
      registerMerchantIx({
        attestor: compliance.publicKey,
        merchantOwner: merchant.publicKey,
        kind: "merchant",
        verification: "kyb",
        incomeSource: "posHistory",
        repayMode: "percentOfIncoming",
        closePeriod: "daily",
        verificationHash: kybHash,
        attestedIncome: BigInt(50 * USDC),
        tier: 1,
        expiresAt: BigInt(Math.floor(Date.now() / 1000) + 86_400 * 30),
      }),
      compliance,
    );
    const created = await readProfileRaw(merchant.publicKey);
    assert.isNotNull(created);
    return created!;
  };

  const ensureFunder = async () => {
    const existing = await sdk.fetchFunderProfile(reader, funder.publicKey);
    if (existing) return existing;
    await send(
      await sdk.registerFunder(ctx, {
        attestor: compliance.publicKey,
        funderOwner: funder.publicKey,
        kycHash,
        screeningHash,
        tier: 1,
        sanctioned: false,
        limitPerPact: FUNDER_LIMIT,
        screenedAt: BigInt(Math.floor(Date.now() / 1000)),
        expiresAt: BigInt(Math.floor(Date.now() / 1000) + 86_400 * 90),
      }),
      compliance,
    );
    const created = await sdk.fetchFunderProfile(reader, funder.publicKey);
    assert.isNotNull(created);
    return created!;
  };

  /**
   * Create and confirm one Pact as Carmen and return its address.
   * `amount` is the principal, `pactId` is unique per merchant.
   */
  const openPact = async (amount: bigint = PACT_AMOUNT) => {
    const pactId = nextPactId;
    nextPactId += 1n;
    await send(
      await sdk.createPact(ctx, {
        merchant: merchant.publicKey,
        pactId,
        invoiceHash: Buffer.alloc(32, Number(pactId)),
        supplier: supplier.publicKey,
        amount,
        termDays: 30,
        discountBps: DISCOUNT_BPS,
        repayBps: REPAY_BPS,
        purposeKind: "closedOrder" as const,
        installmentAmount: 0n,
        installmentEveryDays: 0,
        level: 1,
        grade: "A",
        termsAttestor: compliance.publicKey,
        usdcMint,
      }),
      merchant,
    );
    const pact = sdk.pactPda(PROGRAM_ID, merchant.publicKey, pactId)[0];
    await send(
      await sdk.confirmTerms(ctx, { attestor: compliance.publicKey, pact }),
      compliance,
    );
    return { pact, pactId };
  };

  const fundAndPay = async (pact: PublicKey, amount: bigint = PACT_AMOUNT) => {
    await send(
      await sdk.fundPact(ctx, {
        funder: funder.publicKey,
        pact,
        funderAta: account(funder),
        usdcMint,
        amount,
      }),
      funder,
    );
    await send(
      await sdk.paySupplier(ctx, {
        caller: funder.publicKey,
        pact,
        supplier: supplier.publicKey,
        supplierAta: account(supplier),
        usdcMint,
      }),
      funder,
    );
  };

  const today = () => sdk.caracasBusinessDate();

  /** `yyyymmdd` of the Monday that opens the week containing `yyyymmdd`. */
  const weekStart = (yyyymmdd: number) => {
    const y = Math.floor(yyyymmdd / 10_000);
    const m = Math.floor((yyyymmdd % 10_000) / 100);
    const d = yyyymmdd % 100;
    const date = new Date(Date.UTC(y, m - 1, d));
    const mondayIndex = (date.getUTCDay() + 6) % 7; // 0 = Monday
    date.setUTCDate(date.getUTCDate() - mondayIndex);
    return (
      date.getUTCFullYear() * 10_000 +
      (date.getUTCMonth() + 1) * 100 +
      date.getUTCDate()
    );
  };

  // -------------------------------------------------------------------------
  // 1. platform bootstrap
  // -------------------------------------------------------------------------

  it("initialize_platform creates Config with the deployed parameters", async () => {
    const config = await readConfigRaw();
    assert.isNotNull(config);
    assert.equal(config!.authority, governance.publicKey.toBase58());
    assert.equal(config!.complianceAuthority, compliance.publicKey.toBase58());
    assert.equal(config!.usdcMint, usdcMint.toBase58());
    assert.isFalse(config!.paused);
    assert.equal(config!.globalPactCap, GLOBAL_CAP);
    assert.equal(config!.platformFeeBps, PLATFORM_FEE_BPS);
    assert.deepEqual(config!.levelLimits, LEVEL_LIMITS);
  });

  it("initialize_platform refuses a second initialization", async () => {
    // `Config` is a single PDA, so once it exists the account constraint fails
    // before the handler runs. That is deliberate: the platform bootstrap is
    // one-shot. The handler-side checks (fee above 10_000 bps, default pubkeys)
    // can only be exercised on a fresh deployment, which this shared fixture is
    // not; they stay covered by the negative cases documented in the spec.
    await expectFailure(
      send(
        initializePlatformIx(
          governance.publicKey,
          compliance.publicKey,
          usdcMint,
          GLOBAL_CAP,
          10_001,
          LEVEL_LIMITS,
        ),
        governance,
      ),
      "already in use",
    );
  });

  // -------------------------------------------------------------------------
  // 2. attestations
  // -------------------------------------------------------------------------

  it("initialize_market creates MarketConfig once, for the platform authority only", async () => {
    const info = await connection.getAccountInfo(marketConfigPda(), "confirmed");
    assert.isNotNull(info);
    const d = info!.data.subarray(8);
    const readI64 = (o: number) => Buffer.from(d.subarray(o, o + 8)).readBigInt64LE(0);
    assert.equal(readI64(0), SHIP_WINDOW);
    assert.equal(readI64(8), CONFIRM_WINDOW);
    assert.equal(readI64(16), DISPUTE_WINDOW);
    assert.isFalse(d[24] === 1, "agents start unpaused");
    assert.equal(d[25], MAX_ORDER_LINES);

    // A second initialization fails on the PDA.
    await expectFailure(
      send(
        initializeMarketIx(governance.publicKey, 1n, 1n, 1n, MAX_ORDER_LINES),
        governance,
      ),
      "already in use",
    );
  });

  it("initialize_market is one-shot, whoever signs", async () => {
    // The PDA exists, so the init constraint fires before the authority check:
    // the observable rule is that the market config cannot be created twice.
    // The line-cap and authority checks can only be observed on a fresh
    // deployment, which this shared fixture is not; they stay documented.
    await expectFailure(
      send(
        initializeMarketIx(compliance.publicKey, 1n, 1n, 1n, MAX_ORDER_LINES),
        compliance,
      ),
      "already in use",
    );
  });

  it("register_supplier attests a catalog supplier with hashes only", async () => {
    const aurora = Keypair.generate();
    await airdrop(aurora);
    const auroraSettlement = await getOrCreateAssociatedTokenAccount(
      connection,
      governance,
      usdcMint,
      aurora.publicKey,
    );
    await waitForAccount(auroraSettlement.address);
    await send(
      registerSupplierIx({
        attestor: compliance.publicKey,
        supplierOwner: aurora.publicKey,
        settlement: auroraSettlement.address,
        usdcMint,
        verificationHash: Buffer.alloc(32, 41),
        screeningHash: Buffer.alloc(32, 42),
        category: 0, // Accessories: Distribuidora Aurora, fictional
        expiresAt: BigInt(Math.floor(Date.now() / 1000) + 86_400 * 30),
      }),
      compliance,
    );

    const profile = await readSupplierRaw(aurora.publicKey);
    assert.isNotNull(profile);
    assert.equal(new PublicKey(profile!.settlement).toBase58(), auroraSettlement.address.toBase58());
    assert.isTrue(profile!.kybAttested);
    assert.equal(profile!.status, 0, "Active");
    assert.equal(profile!.listingCount, 0);
    assert.deepEqual(Buffer.from(profile!.verificationHash), Buffer.alloc(32, 41));

    // Only the compliance authority may attest.
    const otra = Keypair.generate();
    await expectFailure(
      send(
        registerSupplierIx({
          attestor: merchant.publicKey,
          supplierOwner: otra.publicKey,
          settlement: auroraSettlement.address,
          usdcMint,
          verificationHash: Buffer.alloc(32, 43),
          screeningHash: Buffer.alloc(32, 44),
          category: 2,
          expiresAt: BigInt(Math.floor(Date.now() / 1000) + 86_400),
        }),
        merchant,
      ),
      "UnauthorizedCompliance",
    );

    // Freezing a supplier is the officer's call and is recorded.
    await send(
      setSupplierStatusIx(compliance.publicKey, aurora.publicKey, 1, 7),
      compliance,
    );
    const frozen = await readSupplierRaw(aurora.publicKey);
    assert.equal(frozen!.status, 1, "Frozen");
  });

  it("create_listing publishes a listing and advances the supplier counter", async () => {
    const aurora = Keypair.generate();
    await airdrop(aurora);
    const ata = await getOrCreateAssociatedTokenAccount(connection, governance, usdcMint, aurora.publicKey);
    await waitForAccount(ata.address);
    await send(
      registerSupplierIx({
        attestor: compliance.publicKey,
        supplierOwner: aurora.publicKey,
        settlement: ata.address,
        usdcMint,
        verificationHash: Buffer.alloc(32, 51),
        screeningHash: Buffer.alloc(32, 52),
        category: 0,
        expiresAt: BigInt(Math.floor(Date.now() / 1000) + 86_400 * 30),
      }),
      compliance,
    );

    await send(
      createListingIx({
        supplier: aurora.publicKey,
        skuCode: "CASE-A01", // fixture SKU, test data
        titleHash: Buffer.alloc(32, 53),
        unit: 0, // Unit
        unitPrice: BigInt(2 * USDC),
        qtyAvailable: 200,
        minOrderQty: 10,
        leadTimeHours: 24,
        listingIndex: 0,
      }),
      aurora,
    );

    const listing = listingPda(aurora.publicKey, 0);
    const info = await connection.getAccountInfo(listing, "confirmed");
    assert.isNotNull(info);
    // Layout: supplier 32 | sku 16 | title_hash 32 | unit 1 | unit_price 8 |
    // qty 4 | min_qty 4 | lead_time 2 | active 1 | version 4 | bump 1.
    const d = info!.data.subarray(8);
    const price = Buffer.from(d.subarray(81, 89)).readBigUInt64LE(0);
    assert.equal(price, BigInt(2 * USDC));
    const qty = Buffer.from(d.subarray(89, 93)).readUInt32LE(0);
    assert.equal(qty, 200);
    assert.equal(d[99], 1, "active");

    const profile = await readSupplierRaw(aurora.publicKey);
    assert.equal(profile!.listingCount, 1);

    // The seeded index is taken: a second listing must use index 1.
    await expectFailure(
      send(
        createListingIx({
          supplier: aurora.publicKey,
          skuCode: "CASE-A01",
          titleHash: Buffer.alloc(32, 53),
          unit: 0,
          unitPrice: BigInt(2 * USDC),
          qtyAvailable: 200,
          minOrderQty: 10,
          leadTimeHours: 24,
          listingIndex: 0,
        }),
        aurora,
      ),
      // Anchor raises 2006 (0x7d6) for the already-initialized seeded PDA.
      "0x7d6",
    );
  });

  it("register_merchant stores the profile, the score and the cap", async () => {
    const profile = await ensureMerchant();
    assert.equal(profile.owner, merchant.publicKey.toBase58());
    assert.equal(profile.attestor, compliance.publicKey.toBase58());
    assert.deepEqual(Buffer.from(profile.verificationHash), kybHash);
    assert.equal(profile.level, 1);
    assert.isFalse(profile.frozen);
    assert.equal(profile.limit, LEVEL_LIMITS[1]);
  });

  it("register_merchant only accepts the compliance authority and valid ranges", async () => {
    const owner = Keypair.generate();
    const valid: RegisterMerchantV4 = {
      attestor: compliance.publicKey,
      merchantOwner: owner.publicKey,
      kind: "entrepreneur",
      verification: "kyc",
      incomeSource: "paymentLinkHistory",
      repayMode: "percentOfIncoming",
      closePeriod: "weekly",
      verificationHash: Buffer.alloc(32, 21),
      attestedIncome: 0n,
      tier: 1,
      expiresAt: BigInt(Math.floor(Date.now() / 1000) + 86_400),
    };

    await expectFailure(
      send(registerMerchantIx({ ...valid, attestor: merchant.publicKey }), merchant),
      "UnauthorizedCompliance",
    );
    await expectFailure(
      send(registerMerchantIx({ ...valid, tier: 3 }), compliance),
      "InvalidTier",
    );
    await expectFailure(
      send(registerMerchantIx({ ...valid, expiresAt: 1n }), compliance),
      "InvalidExpiry",
    );

    // A second registration for the same owner fails on the init PDA.
    await send(registerMerchantIx(valid), compliance);
    await expectFailure(
      send(registerMerchantIx(valid), compliance),
      "already in use",
    );
  });

  it("register_merchant starts a new borrower at level 1 with the Config limit", async () => {
    const owner = Keypair.generate();
    await send(
      registerMerchantIx({
        attestor: compliance.publicKey,
        merchantOwner: owner.publicKey,
        kind: "individual",
        verification: "kyc",
        incomeSource: "payroll",
        repayMode: "fixedInstallments",
        closePeriod: "daily",
        verificationHash: Buffer.alloc(32, 22),
        attestedIncome: BigInt(80 * USDC),
        tier: 1,
        expiresAt: BigInt(Math.floor(Date.now() / 1000) + 86_400),
      }),
      compliance,
    );
    const profile = await readProfileRaw(owner.publicKey);
    assert.isNotNull(profile);
    assert.equal(profile!.level, 1);
    // Level 1 limit comes from Config.level_limits[1], not from the attestor.
    assert.equal(profile!.limit, LEVEL_LIMITS[1]);
    assert.isTrue(profile!.kycAttested);
    assert.deepEqual(Buffer.from(profile!.verificationHash), Buffer.alloc(32, 22));
  });

  it("register_funder records the verdict and rejects zero limit or past expiry", async () => {
    const profile = await ensureFunder();
    assert.equal(profile.owner, funder.publicKey.toBase58());
    assert.isFalse(profile.sanctioned);
    assert.equal(profile.limitPerPact, FUNDER_LIMIT);

    const owner = Keypair.generate();
    const valid = {
      attestor: compliance.publicKey,
      funderOwner: owner.publicKey,
      kycHash,
      screeningHash,
      tier: 1,
      sanctioned: false,
      limitPerPact: FUNDER_LIMIT,
      screenedAt: BigInt(Math.floor(Date.now() / 1000)),
      expiresAt: BigInt(Math.floor(Date.now() / 1000) + 86_400),
    };
    await expectFailure(
      send(
        await sdk.registerFunder(ctx, { ...valid, limitPerPact: 0n }),
        compliance,
      ),
      "InvalidCap",
    );
    await expectFailure(
      send(await sdk.registerFunder(ctx, { ...valid, expiresAt: 1n }), compliance),
      "InvalidExpiry",
    );
  });

  // -------------------------------------------------------------------------
  // 3. Pact creation, human confirmation, funding, disbursement
  // -------------------------------------------------------------------------

  it("create_pact stores a Draft Pact, an empty escrow and a program-derived vault", async () => {
    await ensureMerchant();
    const { pact, pactId } = await openPact();

    const stored = await sdk.fetchPact(reader, merchant.publicKey, pactId);
    assert.isNotNull(stored);
    assert.equal(stored!.state, "listed"); // openPact also confirms terms
    assert.equal(stored!.merchant, merchant.publicKey.toBase58());
    assert.equal(stored!.supplier, supplier.publicKey.toBase58());
    assert.equal(stored!.amount, PACT_AMOUNT);
    assert.equal(stored!.nextSaleNonce, 1n);
    assert.equal(stored!.funder, PublicKey.default.toBase58());

    const escrow = await sdk.fetchPactEscrow(reader, pact);
    assert.isNotNull(escrow);
    assert.equal(escrow!.deposited, 0n);
    assert.equal(escrow!.outstanding, 0n);
    assert.equal(escrow!.pendingRepayment, 0n);
    assert.equal(escrow!.mint, usdcMint.toBase58());

    // The vault is the PDA, not an ATA the funder could choose.
    const vault = sdk.pactVaultPda(PROGRAM_ID, pact)[0];
    const vaultAccount = await getAccount(connection, vault);
    assert.equal(vaultAccount.mint.toBase58(), usdcMint.toBase58());
    assert.equal(
      vaultAccount.owner.toBase58(),
      sdk.vaultAuthorityPda(PROGRAM_ID, pact)[0].toBase58(),
    );
    assert.equal(vaultAccount.amount, 0n);
  });

  it("create_pact enforces cap, supplier, level, term and discount rules", async () => {
    await ensureMerchant();
    const base = {
      merchant: merchant.publicKey,
      invoiceHash: Buffer.alloc(32, 3),
      supplier: supplier.publicKey,
      amount: PACT_AMOUNT,
      termDays: 30,
      discountBps: DISCOUNT_BPS,
      repayBps: REPAY_BPS,
      purposeKind: "closedOrder" as const,
      installmentAmount: 0n,
      installmentEveryDays: 0,
      level: 1,
      grade: "A" as const,
      termsAttestor: compliance.publicKey,
      usdcMint,
    };

    await expectFailure(
      send(await sdk.createPact(ctx, { ...base, pactId: 900n, amount: LEVEL_LIMITS[1] + 1n }), merchant),
      "CapExceeded",
    );
    await expectFailure(
      send(
        await sdk.createPact(ctx, { ...base, pactId: 901n, supplier: merchant.publicKey }),
        merchant,
      ),
      "WrongSupplier",
    );
    await expectFailure(
      send(await sdk.createPact(ctx, { ...base, pactId: 902n, level: 2 }), merchant),
      "CapExceeded",
    );
    await expectFailure(
      send(await sdk.createPact(ctx, { ...base, pactId: 903n, termDays: 0 }), merchant),
      "InvalidTerm",
    );
    await expectFailure(
      send(await sdk.createPact(ctx, { ...base, pactId: 904n, discountBps: 10_001 }), merchant),
      "InvalidDiscountBps",
    );
    await expectFailure(
      send(await sdk.createPact(ctx, { ...base, pactId: 905n, repayBps: 9_600 }), merchant),
      "InvalidRepayTerms",
    );
    await expectFailure(
      send(await sdk.createPact(ctx, { ...base, pactId: 906n, amount: 0n }), merchant),
      "ZeroAmount",
    );
  });

  it("confirm_terms moves Draft to Listed once, and only for the terms attestor", async () => {
    await ensureMerchant();
    const pactId = 500n;
    await send(
      await sdk.createPact(ctx, {
        merchant: merchant.publicKey,
        pactId,
        invoiceHash: Buffer.alloc(32, 5),
        supplier: supplier.publicKey,
        amount: PACT_AMOUNT,
        termDays: 30,
        discountBps: DISCOUNT_BPS,
        repayBps: REPAY_BPS,
        purposeKind: "closedOrder" as const,
        installmentAmount: 0n,
        installmentEveryDays: 0,
        level: 1,
        grade: "A",
        termsAttestor: compliance.publicKey,
        usdcMint,
      }),
      merchant,
    );
    const pact = sdk.pactPda(PROGRAM_ID, merchant.publicKey, pactId)[0];
    assert.equal((await sdk.fetchPact(reader, merchant.publicKey, pactId))!.state, "draft");

    await expectFailure(
      send(await sdk.confirmTerms(ctx, { attestor: merchant.publicKey, pact }), merchant),
      "UnauthorizedAuthority",
    );
    await send(
      await sdk.confirmTerms(ctx, { attestor: compliance.publicKey, pact }),
      compliance,
    );
    assert.equal((await sdk.fetchPact(reader, merchant.publicKey, pactId))!.state, "listed");

    await expectFailure(
      send(await sdk.confirmTerms(ctx, { attestor: compliance.publicKey, pact }), compliance),
      "InvalidPactState",
    );
  });

  it("fund_pact moves exactly the principal and sets the funder obligation", async () => {
    await ensureMerchant();
    await ensureFunder();
    const pactId = 510n;
    await send(
      await sdk.createPact(ctx, {
        merchant: merchant.publicKey,
        pactId,
        invoiceHash: Buffer.alloc(32, 6),
        supplier: supplier.publicKey,
        amount: PACT_AMOUNT,
        termDays: 30,
        discountBps: DISCOUNT_BPS,
        repayBps: REPAY_BPS,
        purposeKind: "closedOrder" as const,
        installmentAmount: 0n,
        installmentEveryDays: 0,
        level: 1,
        grade: "A",
        termsAttestor: compliance.publicKey,
        usdcMint,
      }),
      merchant,
    );
    const pact = sdk.pactPda(PROGRAM_ID, merchant.publicKey, pactId)[0];
    await send(await sdk.confirmTerms(ctx, { attestor: compliance.publicKey, pact }), compliance);

    const vault = sdk.pactVaultPda(PROGRAM_ID, pact)[0];
    const before = await getAccount(connection, account(funder));
    const merchantBefore = await getAccount(connection, account(merchant));

    // Partial funding is not allowed on this build.
    await expectFailure(
      send(
        await sdk.fundPact(ctx, {
          funder: funder.publicKey,
          pact,
          funderAta: account(funder),
          usdcMint,
          amount: PACT_AMOUNT - 1n,
        }),
        funder,
      ),
      "InvalidFundingAmount",
    );

    await send(
      await sdk.fundPact(ctx, {
        funder: funder.publicKey,
        pact,
        funderAta: account(funder),
        usdcMint,
        amount: PACT_AMOUNT,
      }),
      funder,
    );

    const after = await getAccount(connection, account(funder));
    const vaultAccount = await getAccount(connection, vault);
    const merchantAfter = await getAccount(connection, account(merchant));
    assert.equal(before.amount - after.amount, PACT_AMOUNT);
    assert.equal(vaultAccount.amount, PACT_AMOUNT);
    assert.equal(merchantAfter.amount, merchantBefore.amount, "the merchant is not paid here");

    const stored = await sdk.fetchPact(reader, merchant.publicKey, pactId);
    assert.equal(stored!.state, "funded");
    assert.equal(stored!.funder, funder.publicKey.toBase58());

    const escrow = await sdk.fetchPactEscrow(reader, pact);
    assert.equal(escrow!.deposited, PACT_AMOUNT);
    assert.equal(escrow!.outstanding, sdk.totalRepayableOf(PACT_AMOUNT, DISCOUNT_BPS));
  });

  it("pay_supplier pays the supplier and rejects any other caller", async () => {
    await ensureMerchant();
    await ensureFunder();
    const { pact } = await openPact();
    await send(
      await sdk.fundPact(ctx, {
        funder: funder.publicKey,
        pact,
        funderAta: account(funder),
        usdcMint,
        amount: PACT_AMOUNT,
      }),
      funder,
    );

    await expectFailure(
      send(
        await sdk.paySupplier(ctx, {
          caller: merchant.publicKey,
          pact,
          supplier: supplier.publicKey,
          supplierAta: account(supplier),
          usdcMint,
        }),
        merchant,
      ),
      "UnauthorizedAuthority",
    );

    const supplierBefore = await getAccount(connection, account(supplier));
    const merchantBefore = await getAccount(connection, account(merchant));
    await send(
      await sdk.paySupplier(ctx, {
        caller: funder.publicKey,
        pact,
        supplier: supplier.publicKey,
        supplierAta: account(supplier),
        usdcMint,
      }),
      funder,
    );
    const supplierAfter = await getAccount(connection, account(supplier));
    const merchantAfter = await getAccount(connection, account(merchant));
    const vaultAccount = await getAccount(connection, sdk.pactVaultPda(PROGRAM_ID, pact)[0]);

    assert.equal(supplierAfter.amount - supplierBefore.amount, PACT_AMOUNT);
    assert.equal(merchantAfter.amount, merchantBefore.amount, "capital never reaches the merchant");
    assert.equal(vaultAccount.amount, 0n);
    assert.equal(
      (await sdk.fetchPactByAddress(reader, pact))!.state,
      "supplierPaid",
    );
    const escrow = await sdk.fetchPactEscrow(reader, pact);
    assert.equal(escrow!.releasedToSupplier, PACT_AMOUNT);
  });

  // -------------------------------------------------------------------------
  // 4. rail A: atomic split
  // -------------------------------------------------------------------------

  it("repay_split splits one sale atomically and burns the nonce", async () => {
    await ensureMerchant();
    await ensureFunder();
    const { pact } = await openPact();
    await fundAndPay(pact);

    const escrowBefore = await sdk.fetchPactEscrow(reader, pact);
    const sale = BigInt(10 * USDC);
    const expected = sdk.splitSaleOf(
      sale,
      REPAY_BPS,
      PLATFORM_FEE_BPS,
      escrowBefore!.outstanding,
      escrowBefore!.pendingRepayment,
    );
    assert.isTrue(expected.toFunder > 0n && expected.fee > 0n && expected.toMerchant > 0n);

    const funderBefore = await getAccount(connection, account(funder));
    const merchantBefore = await getAccount(connection, account(merchant));
    const feeBefore = await getAccount(connection, account(governance));
    const customerBefore = await getAccount(connection, account(customer));

    await send(
      await sdk.repaySplit(ctx, {
        payer: customer.publicKey,
        pact,
        nonce: 1n,
        amount: sale,
        payerAta: account(customer),
        funder: funder.publicKey,
        funderAta: account(funder),
        merchant: merchant.publicKey,
        merchantAta: account(merchant),
        feeAuthority: governance.publicKey,
        feeVault: account(governance),
        usdcMint,
      }),
      customer,
    );

    assert.equal(
      (await getAccount(connection, account(funder))).amount - funderBefore.amount,
      expected.toFunder,
    );
    assert.equal(
      (await getAccount(connection, account(merchant))).amount - merchantBefore.amount,
      expected.toMerchant,
    );
    assert.equal(
      (await getAccount(connection, account(governance))).amount - feeBefore.amount,
      expected.fee,
    );
    assert.equal(
      customerBefore.amount - (await getAccount(connection, account(customer))).amount,
      sale,
    );

    const stored = await sdk.fetchPactByAddress(reader, pact);
    assert.equal(stored!.state, "repaying");
    assert.equal(stored!.nextSaleNonce, 2n);
    const escrowAfter = await sdk.fetchPactEscrow(reader, pact);
    assert.equal(escrowAfter!.outstanding, escrowBefore!.outstanding - expected.toFunder);
    assert.equal(escrowAfter!.repaid, expected.toFunder);

    const receiptAccount = await sdk.fetchSaleReceipt(reader, pact, 1n);
    assert.isNotNull(receiptAccount);
    assert.equal(receiptAccount!.nonce, 1n);
    assert.equal(receiptAccount!.amount, sale);
    assert.equal(receiptAccount!.method, "solanaPay");
    assert.equal(receiptAccount!.repayAmount, expected.toFunder);
    assert.equal(receiptAccount!.feeAmount, expected.fee);
  });

  it("repay_split rejects a replayed nonce, a future nonce and a zero amount", async () => {
    await ensureMerchant();
    await ensureFunder();
    const { pact } = await openPact();
    await fundAndPay(pact);

    const args = {
      payer: customer.publicKey,
      pact,
      amount: BigInt(5 * USDC),
      payerAta: account(customer),
      funder: funder.publicKey,
      funderAta: account(funder),
      merchant: merchant.publicKey,
      merchantAta: account(merchant),
      feeAuthority: governance.publicKey,
      feeVault: account(governance),
      usdcMint,
    };

    await expectFailure(
      send(await sdk.repaySplit(ctx, { ...args, nonce: 2n }), customer),
      "SaleNonceOutOfOrder",
    );
    await expectFailure(
      send(await sdk.repaySplit(ctx, { ...args, nonce: 1n, amount: 0n }), customer),
      "ZeroAmount",
    );

    await send(await sdk.repaySplit(ctx, { ...args, nonce: 1n }), customer);
    await expectFailure(
      send(await sdk.repaySplit(ctx, { ...args, nonce: 1n }), customer),
      "already in use",
    );
  });

  // -------------------------------------------------------------------------
  // 5. rail B: booking and daily close
  // -------------------------------------------------------------------------

  it("record_offchain_sale books the obligation and moves no tokens", async () => {
    await ensureMerchant();
    await ensureFunder();
    const { pact } = await openPact();
    await fundAndPay(pact);

    const escrowBefore = await sdk.fetchPactEscrow(reader, pact);
    const merchantBefore = await getAccount(connection, account(merchant));
    const funderBefore = await getAccount(connection, account(funder));

    const sale = BigInt(8 * USDC);
    const expected = sdk.splitSaleOf(
      sale,
      REPAY_BPS,
      PLATFORM_FEE_BPS,
      escrowBefore!.outstanding,
      escrowBefore!.pendingRepayment,
    );

    await send(
      recordOffchainSaleIx({
        merchant: merchant.publicKey,
        pact,
        nonce: 1n,
        amount: sale,
        closeDate: today(),
        method: "pagoMovil",
      }),
      merchant,
    );

    assert.equal(
      (await getAccount(connection, account(merchant))).amount,
      merchantBefore.amount,
      "booking must not move tokens",
    );
    assert.equal(
      (await getAccount(connection, account(funder))).amount,
      funderBefore.amount,
    );

    const close = await sdk.fetchDailyClose(reader, pact, today());
    assert.isNotNull(close);
    assert.equal(close!.state, "open");
    assert.equal(close!.saleCount, 1);
    assert.equal(close!.pendingAmount, sale);
    assert.equal(close!.pendingFunderAmount, expected.toFunder);
    assert.equal(close!.pendingFeeAmount, expected.fee);

    const escrowAfter = await sdk.fetchPactEscrow(reader, pact);
    assert.equal(escrowAfter!.pendingRepayment, expected.toFunder);
    assert.equal(
      escrowAfter!.outstanding,
      escrowBefore!.outstanding,
      "outstanding drops only when the cash settles",
    );
    assert.equal(
      (await sdk.fetchPactByAddress(reader, pact))!.nextSaleNonce,
      2n,
    );

    // v4: an incoming bank transfer belongs to rail B as well (spec 002 §3).
    await send(
      recordOffchainSaleIx({
        merchant: merchant.publicKey,
        pact,
        nonce: 2n,
        amount: sale,
        closeDate: today(),
        method: "bankTransfer",
      }),
      merchant,
    );
    const withTransfer = await sdk.fetchDailyClose(reader, pact, today());
    assert.equal(withTransfer!.saleCount, 2);
    assert.equal(withTransfer!.pendingAmount, sale * 2n);
    assert.equal(
      (await sdk.fetchPactByAddress(reader, pact))!.nextSaleNonce,
      3n,
    );
  });

  it("record_offchain_sale rejects another date, Solana Pay and a zero amount", async () => {
    await ensureMerchant();
    await ensureFunder();
    const { pact } = await openPact();
    await fundAndPay(pact);

    const base = {
      merchant: merchant.publicKey,
      pact,
      amount: BigInt(USDC),
      closeDate: today(),
      method: "cash" as const,
    };

    await expectFailure(
      send(
        recordOffchainSaleIx({
          ...base,
          nonce: 1n,
          closeDate: today() - 1,
        }),
        merchant,
      ),
      "WrongCloseDate",
    );
    await expectFailure(
      send(
        recordOffchainSaleIx({
          ...base,
          nonce: 1n,
          method: "solanaPay" as unknown as "cash",
        }),
        merchant,
      ),
      "InvalidSaleMethod",
    );
    await expectFailure(
      send(
        recordOffchainSaleIx({ ...base, nonce: 1n, amount: 0n }),
        merchant,
      ),
      "ZeroAmount",
    );
    await expectFailure(
      send(
        recordOffchainSaleIx({ ...base, nonce: 5n }),
        merchant,
      ),
      "SaleNonceOutOfOrder",
    );
  });

  it("a weekly borrower still books rail B into today, never into Monday", async () => {
    const semanal = Keypair.generate();
    await airdrop(semanal);
    await send(
      registerMerchantIx({
        attestor: compliance.publicKey,
        merchantOwner: semanal.publicKey,
        kind: "entrepreneur",
        verification: "kyc",
        incomeSource: "paymentLinkHistory",
        repayMode: "percentOfIncoming",
        closePeriod: "weekly",
        verificationHash: Buffer.alloc(32, 23),
        attestedIncome: BigInt(40 * USDC),
        tier: 1,
        expiresAt: BigInt(Math.floor(Date.now() / 1000) + 86_400),
      }),
      compliance,
    );

    const pactId = 700n;
    await send(
      await sdk.createPact(ctx, {
        merchant: semanal.publicKey,
        pactId,
        invoiceHash: Buffer.alloc(32, 31),
        supplier: supplier.publicKey,
        amount: PACT_AMOUNT,
        termDays: 30,
        discountBps: DISCOUNT_BPS,
        repayBps: REPAY_BPS,
        purposeKind: "closedOrder" as const,
        installmentAmount: 0n,
        installmentEveryDays: 0,
        level: 1,
        grade: "A",
        termsAttestor: compliance.publicKey,
        usdcMint,
      }),
      semanal,
    );
    const pact = sdk.pactPda(PROGRAM_ID, semanal.publicKey, pactId)[0];
    await send(await sdk.confirmTerms(ctx, { attestor: compliance.publicKey, pact }), compliance);
    await send(
      await sdk.fundPact(ctx, {
        funder: funder.publicKey,
        pact,
        funderAta: account(funder),
        usdcMint,
        amount: PACT_AMOUNT,
      }),
      funder,
    );
    await send(
      await sdk.paySupplier(ctx, {
        caller: funder.publicKey,
        pact,
        supplier: supplier.publicKey,
        supplierAta: account(supplier),
        usdcMint,
      }),
      funder,
    );

    const monday = weekStart(today());
    // Rail B is daily-only on chain (spec review §3.2, spec 005 F-03): a weekly
    // close_period is UI copy, so a Monday date that is not today is rejected
    // instead of being booked under a deadline that already passed.
    const pastMonday = today() === monday ? monday - 7 : monday;
    await expectFailure(
      send(
        recordOffchainSaleIx({
          merchant: semanal.publicKey,
          pact,
          nonce: 1n,
          amount: BigInt(USDC),
          closeDate: pastMonday,
          method: "cash",
        }),
        semanal,
      ),
      "WrongCloseDate",
    );

    await send(
      recordOffchainSaleIx({
        merchant: semanal.publicKey,
        pact,
        nonce: 1n,
        amount: BigInt(USDC),
        closeDate: today(),
        method: "bankTransfer",
      }),
      semanal,
    );
    const close = await sdk.fetchDailyClose(reader, pact, today());
    assert.isNotNull(close);
    assert.equal(close!.closeDate, today());
    assert.equal(close!.saleCount, 1);
  });

  it("daily_close transfers exactly the reserved legs and settles once", async () => {
    await ensureMerchant();
    await ensureFunder();
    const { pact } = await openPact();
    await fundAndPay(pact);

    const sale = BigInt(12 * USDC);
    await send(
      recordOffchainSaleIx({
        merchant: merchant.publicKey,
        pact,
        nonce: 1n,
        amount: sale,
        closeDate: today(),
        method: "cash",
      }),
      merchant,
    );
    const close = await sdk.fetchDailyClose(reader, pact, today());
    assert.isNotNull(close);

    const merchantBefore = await getAccount(connection, account(merchant));
    const funderBefore = await getAccount(connection, account(funder));
    const feeBefore = await getAccount(connection, account(governance));

    await send(
      await sdk.dailyClose(ctx, {
        merchant: merchant.publicKey,
        pact,
        closeDate: today(),
        merchantAta: account(merchant),
        funder: funder.publicKey,
        funderAta: account(funder),
        feeAuthority: governance.publicKey,
        feeVault: account(governance),
        usdcMint,
      }),
      merchant,
    );

    const paidFunder = close!.pendingFunderAmount;
    const paidFee = close!.pendingFeeAmount;
    assert.equal(
      (await getAccount(connection, account(funder))).amount - funderBefore.amount,
      paidFunder,
    );
    assert.equal(
      (await getAccount(connection, account(governance))).amount - feeBefore.amount,
      paidFee,
    );
    assert.equal(
      merchantBefore.amount - (await getAccount(connection, account(merchant))).amount,
      paidFunder + paidFee,
      "the merchant remainder is never transferred",
    );

    const settled = await sdk.fetchDailyClose(reader, pact, today());
    assert.equal(settled!.state, "settled");
    assert.equal(settled!.settledAmount, paidFunder + paidFee);
    assert.isAbove(settled!.settledAt, 0);

    const escrow = await sdk.fetchPactEscrow(reader, pact);
    assert.equal(escrow!.pendingRepayment, 0n);
    assert.equal(escrow!.repaid, paidFunder);

    await expectFailure(
      send(
        await sdk.dailyClose(ctx, {
          merchant: merchant.publicKey,
          pact,
          closeDate: today(),
          merchantAta: account(merchant),
          funder: funder.publicKey,
          funderAta: account(funder),
          feeAuthority: governance.publicKey,
          feeVault: account(governance),
          usdcMint,
        }),
        merchant,
      ),
      "CloseAlreadySettled",
    );
  });

  // -------------------------------------------------------------------------
  // 6. freeze and score
  // -------------------------------------------------------------------------

  it("rejects a wrong mint on every token account", async () => {
    const otherMint = await createMint(connection, governance, governance.publicKey, null, 6);
    const wrongAta = await getOrCreateAssociatedTokenAccount(
      connection,
      governance,
      otherMint,
      funder.publicKey,
    );
    await mintTo(
      connection,
      governance,
      otherMint,
      wrongAta.address,
      governance,
      BigInt(PACT_AMOUNT),
    );

    await ensureMerchant();
    const { pact } = await openPact();
    // The funder_ata is on another mint, so Anchor's `token::mint` constraint
    // rejects it before the handler: `ConstraintTokenMint` (2014), not the
    // handler's own `WrongMint`, which guards the escrow record instead.
    await expectFailure(
      send(
        await sdk.fundPact(ctx, {
          funder: funder.publicKey,
          pact,
          funderAta: wrongAta.address,
          usdcMint,
          amount: PACT_AMOUNT,
        }),
        funder,
      ),
      "ConstraintTokenMint",
    );
  });

  it("freeze_line freezes the line and one Pact, and cashflow still lands", async () => {
    await ensureMerchant();
    await ensureFunder();
    const { pact } = await openPact();
    await fundAndPay(pact);

    const vaultBefore = await getAccount(connection, sdk.pactVaultPda(PROGRAM_ID, pact)[0]);
    await send(
      await sdk.freezeLine(ctx, {
        authority: compliance.publicKey,
        merchant: merchant.publicKey,
        action: "freeze",
        reasonCode: 7,
        pact,
      }),
      compliance,
    );
    assert.equal(
      (await getAccount(connection, sdk.pactVaultPda(PROGRAM_ID, pact)[0])).amount,
      vaultBefore.amount,
      "freezing never moves tokens",
    );
    assert.isTrue((await readProfileRaw(merchant.publicKey))!.frozen);
    assert.equal((await sdk.fetchPactByAddress(reader, pact))!.state, "frozen");

    // New draws are blocked.
    await expectFailure(
      send(
        await sdk.createPact(ctx, {
          merchant: merchant.publicKey,
          pactId: 800n,
          invoiceHash: Buffer.alloc(32, 8),
          supplier: supplier.publicKey,
          amount: PACT_AMOUNT,
          termDays: 30,
          discountBps: DISCOUNT_BPS,
          repayBps: REPAY_BPS,
          purposeKind: "closedOrder" as const,
          installmentAmount: 0n,
          installmentEveryDays: 0,
          level: 1,
          grade: "A",
          termsAttestor: compliance.publicKey,
          usdcMint,
        }),
        merchant,
      ),
      "LineFrozen",
    );

    // Cashflow still lands, and it does not lift the freeze.
    await send(
      await sdk.repaySplit(ctx, {
        payer: customer.publicKey,
        pact,
        nonce: 1n,
        amount: BigInt(5 * USDC),
        payerAta: account(customer),
        funder: funder.publicKey,
        funderAta: account(funder),
        merchant: merchant.publicKey,
        merchantAta: account(merchant),
        feeAuthority: governance.publicKey,
        feeVault: account(governance),
        usdcMint,
      }),
      customer,
    );
    assert.equal((await sdk.fetchPactByAddress(reader, pact))!.state, "frozen");

    // A non-compliance signer cannot freeze, and a settled Pact is never frozen.
    await expectFailure(
      send(
        await sdk.freezeLine(ctx, {
          authority: merchant.publicKey,
          merchant: merchant.publicKey,
          action: "freeze",
          reasonCode: 7,
        }),
        merchant,
      ),
      "UnauthorizedCompliance",
    );
  });

  // -------------------------------------------------------------------------
  // v5 catalog + delivery escrow (specs/003-execution-review.md §8 items 6-11)
  //
  // Every test below runs against the real program on a local validator: the
  // single-line order, the 48-byte lines hash, the order vault, the two-hop
  // refund through the Pact vault, and the borrower-only confirmation.
  // -------------------------------------------------------------------------
  describe("catalog and delivery escrow", () => {
    // Fresh actors: the earlier blocks leave Carmen frozen and reuse pact ids.
    const shop = Keypair.generate();
    const vendor = Keypair.generate();
    const backer = Keypair.generate();

    const UNIT_PRICE = BigInt(2_500_000); // 2.50 USDC per phone case (test data)
    const QTY = 40; // "Carmen's 40 phone cases", fictional pilot merchant
    const ORDER_TOTAL = BigInt(QTY) * UNIT_PRICE; // 100.00 USDC

    let listing: PublicKey;
    let vendorSettlement: PublicKey;
    let backerAta: PublicKey;
    let catalogPactId = 1n;

    const evaluatePactIx = (args: {
      merchant: PublicKey;
      pact: PublicKey;
      dailyClose?: PublicKey;
      purchaseOrder?: PublicKey;
    }) =>
      ix(
        "evaluate_pact",
        [
          { pubkey: sdk.configPda(PROGRAM_ID)[0] },
          { pubkey: sdk.merchantProfilePda(PROGRAM_ID, args.merchant)[0], isWritable: true },
          { pubkey: args.pact, isWritable: true },
          { pubkey: args.dailyClose ?? PROGRAM_ID, isWritable: !!args.dailyClose },
          { pubkey: args.purchaseOrder ?? PROGRAM_ID, isWritable: !!args.purchaseOrder },
        ],
        [],
      );

    const freshBuyer = async () => {
      const buyer = Keypair.generate();
      await airdrop(buyer);
      const buyerAta = await getOrCreateAssociatedTokenAccount(
        connection,
        governance,
        usdcMint,
        buyer.publicKey,
      );
      await mintTo(connection, governance, usdcMint, buyerAta.address, governance, BigInt(500 * USDC));
      await waitForBalance(buyerAta.address, BigInt(500 * USDC));
      return { buyer, buyerAta: buyerAta.address };
    };

    /** Open a catalog Pact for this shop and this listing, without an order. */
    const openCatalogPact = async (opts: {
      qty?: number;
      invoiceHash?: Uint8Array;
      amount?: bigint;
    } = {}) => {
      const qty = opts.qty ?? QTY;
      const pactId = catalogPactId;
      catalogPactId += 1n;
      const amount = opts.amount ?? BigInt(qty) * UNIT_PRICE;
      await send(
        await sdk.createPact(ctx, {
          merchant: shop.publicKey,
          pactId,
          invoiceHash: opts.invoiceHash ?? linesHash(listing, 1, qty, UNIT_PRICE),
          supplier: vendor.publicKey,
          amount,
          termDays: 30,
          discountBps: DISCOUNT_BPS,
          repayBps: REPAY_BPS,
          purposeKind: "catalogOrder" as const,
          installmentAmount: 0n,
          installmentEveryDays: 0,
          level: 1,
          grade: "A",
          termsAttestor: compliance.publicKey,
          usdcMint,
        }),
        shop,
      );
      return sdk.pactPda(PROGRAM_ID, shop.publicKey, pactId)[0];
    };

    /** Open the single-line order on a catalog Pact and return its address. */
    const placeOrder = async (pact: PublicKey, qty = QTY) => {
      const poIndex = (await readProfileRaw(shop.publicKey))!.poCount;
      await send(
        createOrderIx({
          merchant: shop.publicKey,
          pact,
          supplier: vendor.publicKey,
          listing,
          poIndex,
          qty,
          usdcMint,
        }),
        shop,
      );
      const po = poPda(shop.publicKey, poIndex);
      // The order vault read by the next instruction must be visible to preflight.
      await waitForAccount(orderVaultPda(po));
      return { po, poIndex };
    };

    /** Confirm, fund and escrow one order that is already linked to a Pact. */
    const fundAndEscrow = async (pact: PublicKey, poIndex: number) => {
      await send(await sdk.fundPact(ctx, {
        funder: backer.publicKey,
        pact,
        funderAta: backerAta,
        usdcMint,
        amount: ORDER_TOTAL,
      }), backer);
      await send(escrowOrderIx({
        pact,
        merchant: shop.publicKey,
        poIndex,
        listing,
        usdcMint,
      }));
    };

    /** Create, link, confirm, fund and escrow in one call. */
    const readyOrder = async (qty = QTY) => {
      const pact = await openCatalogPact({ qty });
      const { po, poIndex } = await placeOrder(pact, qty);
      await send(await sdk.confirmTerms(ctx, { attestor: compliance.publicKey, pact }), compliance);
      await fundAndEscrow(pact, poIndex);
      const total = BigInt(qty) * UNIT_PRICE;
      return { pact, po, poIndex, total };
    };

    /** Pay the whole obligation so `evaluate_pact` can score a terminal Repaid. */
    const repayFully = async (pact: PublicKey) => {
      const escrow = await sdk.fetchPactEscrow(reader, pact);
      assert.isNotNull(escrow);
      const needed = escrow!.outstanding;
      // repay_bps = 6000, so a sale of needed / 0.6 clears the whole obligation.
      const amount = (needed * 10_000n) / BigInt(REPAY_BPS) + 1n;
      const { buyer, buyerAta } = await freshBuyer();
      await send(await sdk.repaySplit(ctx, {
        payer: buyer.publicKey,
        payerAta: buyerAta,
        pact,
        nonce: 1n,
        amount,
        funder: backer.publicKey,
        funderAta: backerAta,
        merchant: shop.publicKey,
        merchantAta: account(shop),
        feeAuthority: governance.publicKey,
        feeVault: account(governance),
        usdcMint,
      }), buyer);
      const settled = await sdk.fetchPactByAddress(reader, pact);
      assert.equal(settled!.state, "repaid");
    };

    const settlementBalance = async () => (await getAccount(connection, vendorSettlement)).amount;
    const funderBalance = async () => (await getAccount(connection, backerAta)).amount;
    const listingQty = async () =>
      // Layout: supplier 32 | sku 16 | title_hash 32 | unit 1 | unit_price 8 |
      // qty_available 4 | ...
      Buffer.from(
        (await connection.getAccountInfo(listing, "confirmed"))!.data.subarray(8 + 89, 8 + 93),
      ).readUInt32LE(0);

    before(async () => {
      for (const who of [shop, vendor, backer]) await airdrop(who);

      await send(
        registerMerchantIx({
          attestor: compliance.publicKey,
          merchantOwner: shop.publicKey,
          kind: "merchant",
          verification: "kyb",
          incomeSource: "posHistory",
          repayMode: "percentOfIncoming",
          closePeriod: "daily",
          verificationHash: Buffer.alloc(32, 61),
          attestedIncome: BigInt(60 * USDC),
          tier: 1,
          expiresAt: BigInt(Math.floor(Date.now() / 1000) + 86_400 * 30),
        }),
        compliance,
      );

      const shopAta = await getOrCreateAssociatedTokenAccount(
        connection,
        governance,
        usdcMint,
        shop.publicKey,
      );
      tokenAccounts.set(shop.publicKey.toBase58(), shopAta.address);

      vendorSettlement = (
        await getOrCreateAssociatedTokenAccount(connection, governance, usdcMint, vendor.publicKey)
      ).address;
      await waitForAccount(vendorSettlement);
      await waitForAccount(shopAta.address);
      await send(
        registerSupplierIx({
          attestor: compliance.publicKey,
          supplierOwner: vendor.publicKey,
          settlement: vendorSettlement,
          usdcMint,
          verificationHash: Buffer.alloc(32, 62),
          screeningHash: Buffer.alloc(32, 63),
          category: 1, // Accessories
          expiresAt: BigInt(Math.floor(Date.now() / 1000) + 86_400 * 30),
        }),
        compliance,
      );

      await send(
        await sdk.registerFunder(ctx, {
          attestor: compliance.publicKey,
          funderOwner: backer.publicKey,
          kycHash: Buffer.alloc(32, 64),
          screeningHash: Buffer.alloc(32, 65),
          tier: 1,
          sanctioned: false,
          limitPerPact: BigInt(500 * USDC),
          screenedAt: BigInt(Math.floor(Date.now() / 1000)),
          expiresAt: BigInt(Math.floor(Date.now() / 1000) + 86_400 * 90),
        }),
        compliance,
      );
      backerAta = (
        await getOrCreateAssociatedTokenAccount(connection, governance, usdcMint, backer.publicKey)
      ).address;
      await mintTo(connection, governance, usdcMint, backerAta, governance, BigInt(1_000 * USDC));
      await waitForBalance(backerAta, BigInt(1_000 * USDC));

      listing = listingPda(vendor.publicKey, 0);
      await send(
        createListingIx({
          supplier: vendor.publicKey,
          skuCode: "PHONE-CASE", // fixture SKU, test data
          titleHash: Buffer.alloc(32, 66),
          unit: 0, // Unit
          unitPrice: UNIT_PRICE,
          qtyAvailable: 1_000,
          minOrderQty: 10,
          leadTimeHours: 1,
          listingIndex: 0,
        }),
        vendor,
      );
    });

    it("catalog Pact full path: order, escrow, ship, confirm, release, level up", async () => {
      assert.equal((await readProfileRaw(shop.publicKey))!.level, 1);
      const qtyBefore = await listingQty();

      const pact = await openCatalogPact();
      const { po, poIndex } = await placeOrder(pact);
      const order = await sdk.fetchPurchaseOrderByAddress(reader, po);
      assert.isNotNull(order);
      assert.equal(order!.state, "draft");
      assert.equal(order!.qty, QTY);
      assert.equal(order!.unitPrice, UNIT_PRICE);
      assert.equal(order!.total, ORDER_TOTAL);
      assert.deepEqual(Buffer.from(order!.linesHash), linesHash(listing, 1, QTY, UNIT_PRICE));

      const linked = await sdk.fetchPactByAddress(reader, pact);
      assert.equal(linked!.order, po.toBase58());
      assert.equal(linked!.state, "draft");
      assert.equal(await listingQty(), qtyBefore - QTY, "the order reserves the stock");

      await send(await sdk.confirmTerms(ctx, { attestor: compliance.publicKey, pact }), compliance);
      await send(await sdk.fundPact(ctx, {
        funder: backer.publicKey,
        pact,
        funderAta: backerAta,
        usdcMint,
        amount: ORDER_TOTAL,
      }), backer);
      assert.equal(
        (await getAccount(connection, sdk.pactVaultPda(PROGRAM_ID, pact)[0])).amount,
        ORDER_TOTAL,
      );

      // escrow_order is permissionless: the provider wallet alone sends it.
      await send(escrowOrderIx({ pact, merchant: shop.publicKey, poIndex, listing, usdcMint }));
      const escrowed = await sdk.fetchPurchaseOrderByAddress(reader, po);
      assert.equal(escrowed!.state, "escrowed");
      assert.isAbove(escrowed!.shipBy, Math.floor(Date.now() / 1000));
      assert.equal(
        (await getAccount(connection, sdk.pactVaultPda(PROGRAM_ID, pact)[0])).amount,
        0n,
        "the Pact vault is emptied into the order vault",
      );
      assert.equal((await getAccount(connection, orderVaultPda(po))).amount, ORDER_TOTAL);

      await send(markShippedIx({
        supplier: vendor.publicKey,
        merchant: shop.publicKey,
        poIndex,
        shipmentHash: Buffer.alloc(32, 67),
      }), vendor);
      assert.equal((await sdk.fetchPurchaseOrderByAddress(reader, po))!.state, "shipped");

      const paidBefore = await settlementBalance();
      await send(confirmDeliveryIx({
        merchant: shop.publicKey,
        supplierOwner: vendor.publicKey,
        pact,
        poIndex,
        listing,
        settlement: vendorSettlement,
        evidenceHash: Buffer.alloc(32, 68),
        usdcMint,
      }), shop);

      const delivered = await sdk.fetchPurchaseOrderByAddress(reader, po);
      assert.equal(delivered!.state, "released");
      assert.isTrue(delivered!.releasedByConfirmation);
      assert.equal(delivered!.releasedAmount, ORDER_TOTAL);
      assert.equal(await settlementBalance(), paidBefore + ORDER_TOTAL, "the supplier is paid");

      const released = await sdk.fetchPactByAddress(reader, pact);
      assert.equal(released!.state, "supplierPaid");
      const escrow = await sdk.fetchPactEscrow(reader, pact);
      assert.equal(escrow!.releasedToSupplier, ORDER_TOTAL);
      assert.equal((await getAccount(connection, orderVaultPda(po))).amount, 0n);

      const inventory = await sdk.fetchInventoryPosition(reader, shop.publicKey, listing);
      assert.isNotNull(inventory);
      assert.equal(inventory!.onHand, QTY);
      assert.equal(inventory!.deliveredTotal, BigInt(QTY));

      await repayFully(pact);
      const levelBefore = (await readProfileRaw(shop.publicKey))!.level;
      await send(evaluatePactIx({
        merchant: shop.publicKey,
        pact,
        purchaseOrder: po,
      }));
      const leveled = await readProfileRaw(shop.publicKey);
      assert.equal(leveled!.level, levelBefore + 1, "an on-time confirmed delivery levels up");
      assert.equal(leveled!.limit, LEVEL_LIMITS[leveled!.level]);
      assert.equal(leveled!.confirmedDeliveries, 1);

      // Idempotent: a second evaluation changes nothing.
      const snapshot = snapshotOf(await readProfileRaw(shop.publicKey));
      await send(evaluatePactIx({ merchant: shop.publicKey, pact, purchaseOrder: po }));
      assert.equal(snapshotOf(await readProfileRaw(shop.publicKey)), snapshot);
    });

    it("confirm_terms rejects an unlinked catalog Pact and pay_supplier rejects a catalog Pact", async () => {
      const unlinked = await openCatalogPact();
      await expectFailure(
        send(await sdk.confirmTerms(ctx, { attestor: compliance.publicKey, pact: unlinked }), compliance),
        "InvalidPactState",
      );

      const pact = await openCatalogPact();
      const { poIndex } = await placeOrder(pact);
      await send(await sdk.confirmTerms(ctx, { attestor: compliance.publicKey, pact }), compliance);
      await send(await sdk.fundPact(ctx, {
        funder: backer.publicKey,
        pact,
        funderAta: backerAta,
        usdcMint,
        amount: ORDER_TOTAL,
      }), backer);

      await expectFailure(
        send(await sdk.paySupplier(ctx, {
          caller: backer.publicKey,
          pact,
          supplier: vendor.publicKey,
          supplierAta: vendorSettlement,
          usdcMint,
        }), backer),
        "UseOrderEscrow",
      );

      // A second order on the same Pact is impossible.
      const poIndexNext = (await readProfileRaw(shop.publicKey))!.poCount;
      await expectFailure(
        send(createOrderIx({
          merchant: shop.publicKey,
          pact,
          supplier: vendor.publicKey,
          listing,
          poIndex: poIndexNext,
          qty: 10,
          usdcMint,
        }), shop),
        // The Pact already left Draft, so the link is refused by the state
        // machine before the one-link rule is even reached.
        "InvalidPactState",
      );
      assert.isAbove(poIndex, -1);
    });

    it("create_order enforces the canonical hash, the total and the listing floor", async () => {
      const wrongHash = await openCatalogPact({ invoiceHash: Buffer.alloc(32, 9) });
      await expectFailure(
        send(createOrderIx({
          merchant: shop.publicKey,
          pact: wrongHash,
          supplier: vendor.publicKey,
          listing,
          poIndex: (await readProfileRaw(shop.publicKey))!.poCount,
          qty: QTY,
          usdcMint,
        }), shop),
        "OrderHashMismatch",
      );

      // A total that does not match the Pact amount is refused before any link.
      const wrongTotal = await openCatalogPact({ qty: 20 });
      await expectFailure(
        send(createOrderIx({
          merchant: shop.publicKey,
          pact: wrongTotal,
          supplier: vendor.publicKey,
          listing,
          poIndex: (await readProfileRaw(shop.publicKey))!.poCount,
          qty: 10,
          usdcMint,
        }), shop),
        "OrderTotalMismatch",
      );

      // Below the listing minimum.
      const tiny = await openCatalogPact({ qty: 5 });
      await expectFailure(
        send(createOrderIx({
          merchant: shop.publicKey,
          pact: tiny,
          supplier: vendor.publicKey,
          listing,
          poIndex: (await readProfileRaw(shop.publicKey))!.poCount,
          qty: 5,
          usdcMint,
        }), shop),
        "BelowMinOrderQty",
      );

      // Over the borrower's level limit: the level gate already refuses the Pact
      // that would fund it, so no order can ever be opened above the cap. The
      // ladder is read live because earlier tests legitimately level this shop up.
      const liveLimit = (await readProfileRaw(shop.publicKey))!.limit;
      const overCapUnits = Number(liveLimit / UNIT_PRICE) + 1;
      await expectFailure(
        send(await sdk.createPact(ctx, {
          merchant: shop.publicKey,
          pactId: 9_100n,
          invoiceHash: linesHash(listing, 1, overCapUnits, UNIT_PRICE),
          supplier: vendor.publicKey,
          amount: BigInt(overCapUnits) * UNIT_PRICE,
          termDays: 30,
          discountBps: DISCOUNT_BPS,
          repayBps: REPAY_BPS,
          purposeKind: "catalogOrder" as const,
          installmentAmount: 0n,
          installmentEveryDays: 0,
          level: 1,
          grade: "A",
          termsAttestor: compliance.publicKey,
          usdcMint,
        }), shop),
        "CapExceeded",
      );
    });

    it("not_shipped_refunds_funder through the Pact vault, and the level is untouched", async () => {
      const { pact, po, poIndex } = await readyOrder();
      const levelBefore = (await readProfileRaw(shop.publicKey))!.level;
      const funderBefore = await funderBalance();
      const qtyBefore = await listingQty();

      const shipBy = (await sdk.fetchPurchaseOrderByAddress(reader, po))!.shipBy;
      await waitPast(shipBy, "ship_by");

      await send(expireOrderIx({
        caller: customer.publicKey,
        merchant: shop.publicKey,
        supplierOwner: vendor.publicKey,
        pact,
        poIndex,
        listing,
        settlement: vendorSettlement,
        funder: backer.publicKey,
        funderAta: backerAta,
        usdcMint,
      }), customer);

      const refunded = await sdk.fetchPurchaseOrderByAddress(reader, po);
      assert.equal(refunded!.state, "refunded");
      assert.isFalse(refunded!.releasedByConfirmation);
      assert.equal(refunded!.refundedAmount, ORDER_TOTAL);
      assert.equal(await funderBalance(), funderBefore + ORDER_TOTAL, "the funder is made whole");
      assert.equal(await listingQty(), qtyBefore + QTY, "the stock comes back");

      const cancelled = await sdk.fetchPactByAddress(reader, pact);
      assert.equal(cancelled!.state, "cancelled");
      const escrow = await sdk.fetchPactEscrow(reader, pact);
      assert.equal(escrow!.outstanding, 0n);
      assert.equal((await getAccount(connection, orderVaultPda(po))).amount, 0n);
      assert.equal((await readProfileRaw(shop.publicKey))!.level, levelBefore);

      // A refunded Pact is terminal for the release paths.
      await expectFailure(
        send(expireOrderIx({
          caller: customer.publicKey,
          merchant: shop.publicKey,
          supplierOwner: vendor.publicKey,
          pact,
          poIndex,
          listing,
          settlement: vendorSettlement,
          funder: backer.publicKey,
          funderAta: backerAta,
          usdcMint,
        }), customer),
        "InvalidPactState",
      );
    });

    it("silent_borrower_auto_releases to the supplier and never levels up", async () => {
      const { pact, po, poIndex } = await readyOrder();
      const levelBefore = (await readProfileRaw(shop.publicKey))!.level;
      const paidBefore = await settlementBalance();

      await send(markShippedIx({
        supplier: vendor.publicKey,
        merchant: shop.publicKey,
        poIndex,
        shipmentHash: Buffer.alloc(32, 69),
      }), vendor);

      const confirmBy = (await sdk.fetchPurchaseOrderByAddress(reader, po))!.confirmBy;
      await waitPast(confirmBy, "confirm_by");

      await send(expireOrderIx({
        caller: customer.publicKey,
        merchant: shop.publicKey,
        supplierOwner: vendor.publicKey,
        pact,
        poIndex,
        listing,
        settlement: vendorSettlement,
        funder: backer.publicKey,
        funderAta: backerAta,
        usdcMint,
      }), customer);

      const released = await sdk.fetchPurchaseOrderByAddress(reader, po);
      assert.equal(released!.state, "released");
      assert.isFalse(released!.releasedByConfirmation, "a timeout is not a confirmation");
      assert.equal(await settlementBalance(), paidBefore + ORDER_TOTAL);
      assert.equal((await sdk.fetchPactByAddress(reader, pact))!.state, "supplierPaid");

      await repayFully(pact);
      await send(evaluatePactIx({ merchant: shop.publicKey, pact, purchaseOrder: po }));
      const after = await readProfileRaw(shop.publicKey);
      assert.equal(after!.level, levelBefore, "an auto-released order never levels up");

      // And the confirmation window really is closed.
      await expectFailure(
        send(confirmDeliveryIx({
          merchant: shop.publicKey,
          supplierOwner: vendor.publicKey,
          pact,
          poIndex,
          listing,
          settlement: vendorSettlement,
          evidenceHash: Buffer.alloc(32, 70),
          usdcMint,
        }), shop),
        "WrongOrderState",
      );
    });

    it("dispute_borrower_wins refunds, dispute_supplier_wins releases, both all-or-nothing", async () => {
      const supplierBefore = await readSupplierRaw(vendor.publicKey);

      // ---- the borrower wins: everything goes back to the funder ----
      const lost = await readyOrder();
      await send(markShippedIx({
        supplier: vendor.publicKey,
        merchant: shop.publicKey,
        poIndex: lost.poIndex,
        shipmentHash: Buffer.alloc(32, 71),
      }), vendor);
      const funderBefore = await funderBalance();
      await send(openDisputeIx({
        merchant: shop.publicKey,
        supplierOwner: vendor.publicKey,
        poIndex: lost.poIndex,
        reason: 1, // Damaged
        evidenceHash: Buffer.alloc(32, 72),
      }), shop);
      assert.equal((await sdk.fetchPurchaseOrderByAddress(reader, lost.po))!.state, "disputed");

      // Only an all-or-nothing award is accepted.
      await expectFailure(
        send(resolveDisputeIx({
          authority: compliance.publicKey,
          merchant: shop.publicKey,
          supplierOwner: vendor.publicKey,
          pact: lost.pact,
          poIndex: lost.poIndex,
          listing,
          settlement: vendorSettlement,
          funder: backer.publicKey,
          funderAta: backerAta,
          supplierBps: 5_000,
          resolutionHash: Buffer.alloc(32, 73),
          usdcMint,
        }), compliance),
        "InvalidAward",
      );

      await send(resolveDisputeIx({
        authority: compliance.publicKey,
        merchant: shop.publicKey,
        supplierOwner: vendor.publicKey,
        pact: lost.pact,
        poIndex: lost.poIndex,
        listing,
        settlement: vendorSettlement,
        funder: backer.publicKey,
        funderAta: backerAta,
        supplierBps: 0,
        resolutionHash: Buffer.alloc(32, 74),
        usdcMint,
      }), compliance);

      assert.equal(await funderBalance(), funderBefore + lost.total);
      const refundedOrder = await sdk.fetchPurchaseOrderByAddress(reader, lost.po);
      assert.equal(refundedOrder!.state, "refunded");
      assert.equal(refundedOrder!.dispute.supplierBps, 0);
      assert.equal((await sdk.fetchPactByAddress(reader, lost.pact))!.state, "cancelled");
      const afterLoss = await readSupplierRaw(vendor.publicKey);
      assert.equal(afterLoss!.disputesLost, supplierBefore!.disputesLost + 1);
      assert.equal(
        afterLoss!.ordersRefunded,
        supplierBefore!.ordersRefunded,
        "a shipped order is never counted as a not-shipped refund",
      );

      // ---- the supplier wins: everything goes to the settlement account ----
      const won = await readyOrder();
      await send(markShippedIx({
        supplier: vendor.publicKey,
        merchant: shop.publicKey,
        poIndex: won.poIndex,
        shipmentHash: Buffer.alloc(32, 75),
      }), vendor);
      await send(openDisputeIx({
        merchant: shop.publicKey,
        supplierOwner: vendor.publicKey,
        poIndex: won.poIndex,
        reason: 3, // Not delivered
        evidenceHash: Buffer.alloc(32, 76),
      }), shop);
      const paidBefore = await settlementBalance();
      const levelBefore = (await readProfileRaw(shop.publicKey))!.level;

      await send(resolveDisputeIx({
        authority: compliance.publicKey,
        merchant: shop.publicKey,
        supplierOwner: vendor.publicKey,
        pact: won.pact,
        poIndex: won.poIndex,
        listing,
        settlement: vendorSettlement,
        funder: backer.publicKey,
        funderAta: backerAta,
        supplierBps: 10_000,
        resolutionHash: Buffer.alloc(32, 77),
        usdcMint,
      }), compliance);

      assert.equal(await settlementBalance(), paidBefore + won.total);
      const releasedOrder = await sdk.fetchPurchaseOrderByAddress(reader, won.po);
      assert.equal(releasedOrder!.state, "released");
      assert.isFalse(releasedOrder!.releasedByConfirmation);
      assert.equal((await sdk.fetchPactByAddress(reader, won.pact))!.state, "supplierPaid");

      await repayFully(won.pact);
      await send(evaluatePactIx({ merchant: shop.publicKey, pact: won.pact, purchaseOrder: won.po }));
      assert.equal(
        (await readProfileRaw(shop.publicKey))!.level,
        levelBefore,
        "a dispute release never levels up",
      );
    });

    it("escrow safety: borrower-only confirmation and fixed destinations", async () => {
      const { pact, po, poIndex } = await readyOrder();

      // The supplier can never confirm its own delivery.
      await send(markShippedIx({
        supplier: vendor.publicKey,
        merchant: shop.publicKey,
        poIndex,
        shipmentHash: Buffer.alloc(32, 78),
      }), vendor);
      await expectFailure(
        send(confirmDeliveryIx({
          merchant: vendor.publicKey,
          poMerchant: shop.publicKey,
          supplierOwner: vendor.publicKey,
          pact,
          poIndex,
          listing,
          settlement: vendorSettlement,
          evidenceHash: Buffer.alloc(32, 79),
          usdcMint,
        }), vendor),
        "NotOrderBorrower",
      );

      // The release may only reach the settlement account fixed at creation.
      await expectFailure(
        send(confirmDeliveryIx({
          merchant: shop.publicKey,
          supplierOwner: vendor.publicKey,
          pact,
          poIndex,
          listing,
          settlement: backerAta,
          evidenceHash: Buffer.alloc(32, 80),
          usdcMint,
        }), shop),
        "WrongReleaseDestination",
      );

      // A different mint on the settlement account is refused.
      const forkMint = await createMint(connection, governance, governance.publicKey, null, 6);
      const forkAta = await getOrCreateAssociatedTokenAccount(
        connection,
        governance,
        forkMint,
        vendor.publicKey,
      );
      await waitForAccount(forkAta.address);
      await expectFailure(
        send(confirmDeliveryIx({
          merchant: shop.publicKey,
          supplierOwner: vendor.publicKey,
          pact,
          poIndex,
          listing,
          settlement: forkAta.address,
          evidenceHash: Buffer.alloc(32, 81),
          usdcMint,
        }), shop),
        "WrongReleaseDestination",
      );

      // The real confirmation still lands, and a second one cannot.
      await send(confirmDeliveryIx({
        merchant: shop.publicKey,
        supplierOwner: vendor.publicKey,
        pact,
        poIndex,
        listing,
        settlement: vendorSettlement,
        evidenceHash: Buffer.alloc(32, 82),
        usdcMint,
      }), shop);
      await expectFailure(
        send(confirmDeliveryIx({
          merchant: shop.publicKey,
          supplierOwner: vendor.publicKey,
          pact,
          poIndex,
          listing,
          settlement: vendorSettlement,
          evidenceHash: Buffer.alloc(32, 83),
          usdcMint,
        }), shop),
        "WrongOrderState",
      );
      assert.equal((await getAccount(connection, orderVaultPda(po))).amount, 0n);

      // ---- a refund may only reach an account the funder owns ----
      const stale = await readyOrder();
      const shipBy = (await sdk.fetchPurchaseOrderByAddress(reader, stale.po))!.shipBy;
      await waitPast(shipBy, "ship_by");
      await expectFailure(
        send(expireOrderIx({
          caller: customer.publicKey,
          merchant: shop.publicKey,
          supplierOwner: vendor.publicKey,
          pact: stale.pact,
          poIndex: stale.poIndex,
          listing,
          settlement: vendorSettlement,
          funder: backer.publicKey,
          funderAta: account(governance), // a real token account, not the funder's
          usdcMint,
        }), customer),
        "WrongRefundDestination",
      );
      // The same crank with the funder's own account succeeds.
      await send(expireOrderIx({
        caller: customer.publicKey,
        merchant: shop.publicKey,
        supplierOwner: vendor.publicKey,
        pact: stale.pact,
        poIndex: stale.poIndex,
        listing,
        settlement: vendorSettlement,
        funder: backer.publicKey,
        funderAta: backerAta,
        usdcMint,
      }), customer);
      assert.equal((await sdk.fetchPurchaseOrderByAddress(reader, stale.po))!.state, "refunded");
    });

    it("expire_order refuses to act before the window closes", async () => {
      const { pact, po, poIndex } = await readyOrder();
      await expectFailure(
        send(expireOrderIx({
          caller: customer.publicKey,
          merchant: shop.publicKey,
          supplierOwner: vendor.publicKey,
          pact,
          poIndex,
          listing,
          settlement: vendorSettlement,
          funder: backer.publicKey,
          funderAta: backerAta,
          usdcMint,
        }), customer),
        "ShipWindowOpen",
      );
      assert.equal((await sdk.fetchPurchaseOrderByAddress(reader, po))!.state, "escrowed");
    });
  });

});
