/**
 * Fiapact SDK — account readers.
 *
 * `fetch*` helpers read the account, verify the Anchor discriminator, and decode
 * with `account-codec.ts` (layout mirrored from `programs/fiapact/src/state.rs`).
 * A missing account returns `null`; a wrong account type throws, because decoding
 * the wrong layout silently is worse than failing.
 *
 * These are plain `Connection` reads: no IDL, no generated code, no extra package.
 */

import { Connection, PublicKey } from "@solana/web3.js";

import {
  decodeConfig,
  decodeDailyClose,
  decodeFunderProfile,
  decodeMerchantProfile,
  decodePact,
  decodePactEscrow,
  decodeSaleReceipt,
} from "./account-codec";
import { accountDiscriminator } from "./discriminator";
import { decodeInventoryPosition, decodePurchaseOrder } from "./market-codec";
import {
  configPda,
  dailyClosePda,
  funderProfilePda,
  inventoryPositionPda,
  merchantProfilePda,
  pactEscrowPda,
  pactPda,
  purchaseOrderPda,
  saleReceiptPda,
} from "./pdas";
import type { InventoryPositionAccount, PurchaseOrderAccount } from "./market-types";
import type {
  ConfigAccount,
  DailyCloseAccount,
  FunderProfileAccount,
  MerchantProfileAccount,
  PactAccount,
  PactEscrowAccount,
  SaleReceiptAccount,
} from "./types";

export interface ReaderContext {
  connection: Connection;
  programId: PublicKey;
}

/** Read raw account data and require the discriminator of `accountName`. */
async function read(
  ctx: ReaderContext,
  address: PublicKey,
  accountName: string,
): Promise<Uint8Array | null> {
  const info = await ctx.connection.getAccountInfo(address, "confirmed");
  if (!info) return null;
  if (!info.owner.equals(ctx.programId)) {
    throw new Error(
      `fiapact: ${address.toBase58()} is owned by ${info.owner.toBase58()}, not this program`,
    );
  }
  const expected = await accountDiscriminator(accountName);
  const actual = info.data.subarray(0, expected.length);
  if (!bytesEqual(actual, expected)) {
    throw new Error(
      `fiapact: ${address.toBase58()} is not a ${accountName} account`,
    );
  }
  return new Uint8Array(info.data);
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
}

const base58 = (bytes: Uint8Array): string =>
  new PublicKey(bytes).toBase58();

async function readConfig(
  ctx: ReaderContext,
  address: PublicKey,
): Promise<ConfigAccount | null> {
  const data = await read(ctx, address, "Config");
  if (!data) return null;
  const raw = decodeConfig(data);
  return {
    authority: base58(raw.authority),
    complianceAuthority: base58(raw.complianceAuthority),
    usdcMint: base58(raw.usdcMint),
    paused: raw.paused,
    globalPactCap: raw.globalPactCap,
    platformFeeBps: raw.platformFeeBps,
    levelLimits: raw.levelLimits,
    bump: raw.bump,
  };
}

/** Config PDA of this program. */
export function fetchConfig(ctx: ReaderContext): Promise<ConfigAccount | null> {
  return readConfig(ctx, configPda(ctx.programId)[0]);
}

async function readMerchantProfile(
  ctx: ReaderContext,
  address: PublicKey,
): Promise<MerchantProfileAccount | null> {
  const data = await read(ctx, address, "MerchantProfile");
  if (!data) return null;
  const raw = decodeMerchantProfile(data);
  return {
    owner: base58(raw.owner),
    attestor: base58(raw.attestor),
    tier: raw.tier,
    level: raw.level,
    frozen: raw.frozen,
    expiresAt: Number(raw.expiresAt),
    kind: raw.kind,
    verification: raw.verification,
    verificationHash: raw.verificationHash,
    kycAttested: raw.kycAttested,
    incomeSource: raw.incomeSource,
    attestedIncome: raw.attestedIncome,
    repayMode: raw.repayMode,
    closePeriod: raw.closePeriod,
    limit: raw.limit,
    onTimePayments: raw.onTimePayments,
    latePayments: raw.latePayments,
    closedPacts: raw.closedPacts,
    defaults: raw.defaults,
    confirmedDeliveries: raw.confirmedDeliveries,
    disputesOpened: raw.disputesOpened,
    disputesLost: raw.disputesLost,
    poCount: raw.poCount,
    locked: raw.locked,
    historyHash: raw.historyHash,
    bump: raw.bump,
  };
}

export function fetchMerchantProfile(
  ctx: ReaderContext,
  merchant: PublicKey,
): Promise<MerchantProfileAccount | null> {
  return readMerchantProfile(ctx, merchantProfilePda(ctx.programId, merchant)[0]);
}

async function readFunderProfile(
  ctx: ReaderContext,
  address: PublicKey,
): Promise<FunderProfileAccount | null> {
  const data = await read(ctx, address, "FunderProfile");
  if (!data) return null;
  const raw = decodeFunderProfile(data);
  return {
    owner: base58(raw.owner),
    attestor: base58(raw.attestor),
    kycHash: raw.kycHash,
    screeningHash: raw.screeningHash,
    tier: raw.tier,
    sanctioned: raw.sanctioned,
    limitPerPact: raw.limitPerPact,
    screenedAt: Number(raw.screenedAt),
    expiresAt: Number(raw.expiresAt),
    bump: raw.bump,
  };
}

export function fetchFunderProfile(
  ctx: ReaderContext,
  funder: PublicKey,
): Promise<FunderProfileAccount | null> {
  return readFunderProfile(ctx, funderProfilePda(ctx.programId, funder)[0]);
}

async function readPact(
  ctx: ReaderContext,
  address: PublicKey,
): Promise<PactAccount | null> {
  const data = await read(ctx, address, "Pact");
  if (!data) return null;
  const raw = decodePact(data);
  return {
    pactId: raw.pactId,
    merchant: base58(raw.merchant),
    funder: base58(raw.funder),
    supplier: base58(raw.supplier),
    invoiceHash: raw.invoiceHash,
    amount: raw.amount,
    termDays: raw.termDays,
    discountBps: raw.discountBps,
    repayBps: raw.repayBps,
    level: raw.level,
    grade: raw.grade,
    state: raw.state,
    createdAt: Number(raw.createdAt),
    fundedAt: Number(raw.fundedAt),
    closedAt: Number(raw.closedAt),
    purposeKind: raw.purposeKind,
    installmentAmount: raw.installmentAmount,
    installmentEveryDays: raw.installmentEveryDays,
    nextDueAt: Number(raw.nextDueAt),
    order: raw.order === null ? null : base58(raw.order),
    hasLateClose: raw.hasLateClose,
    evaluated: raw.evaluated,
    termsAttestor: base58(raw.termsAttestor),
    nextSaleNonce: raw.nextSaleNonce,
    bump: raw.bump,
  };
}

export function fetchPact(
  ctx: ReaderContext,
  merchant: PublicKey,
  pactId: bigint,
): Promise<PactAccount | null> {
  return readPact(ctx, pactPda(ctx.programId, merchant, pactId)[0]);
}

/** Read any Pact by its own address, when the caller already has it. */
export function fetchPactByAddress(
  ctx: ReaderContext,
  address: PublicKey,
): Promise<PactAccount | null> {
  return readPact(ctx, address);
}

async function readPactEscrow(
  ctx: ReaderContext,
  address: PublicKey,
): Promise<PactEscrowAccount | null> {
  const data = await read(ctx, address, "PactEscrow");
  if (!data) return null;
  const raw = decodePactEscrow(data);
  return {
    pact: base58(raw.pact),
    mint: base58(raw.mint),
    deposited: raw.deposited,
    releasedToSupplier: raw.releasedToSupplier,
    repaid: raw.repaid,
    outstanding: raw.outstanding,
    pendingRepayment: raw.pendingRepayment,
    bump: raw.bump,
  };
}

export function fetchPactEscrow(
  ctx: ReaderContext,
  pact: PublicKey,
): Promise<PactEscrowAccount | null> {
  return readPactEscrow(ctx, pactEscrowPda(ctx.programId, pact)[0]);
}

async function readDailyClose(
  ctx: ReaderContext,
  address: PublicKey,
): Promise<DailyCloseAccount | null> {
  const data = await read(ctx, address, "DailyClose");
  if (!data) return null;
  const raw = decodeDailyClose(data);
  return {
    pact: base58(raw.pact),
    closeDate: raw.closeDate,
    pendingAmount: raw.pendingAmount,
    pendingFunderAmount: raw.pendingFunderAmount,
    pendingFeeAmount: raw.pendingFeeAmount,
    settledAmount: raw.settledAmount,
    state: raw.state,
    onTime: raw.onTime,
    saleCount: raw.saleCount,
    openedAt: Number(raw.openedAt),
    settledAt: Number(raw.settledAt),
    bump: raw.bump,
  };
}

export function fetchDailyClose(
  ctx: ReaderContext,
  pact: PublicKey,
  closeDate: number,
): Promise<DailyCloseAccount | null> {
  return readDailyClose(ctx, dailyClosePda(ctx.programId, pact, closeDate)[0]);
}

async function readSaleReceipt(
  ctx: ReaderContext,
  address: PublicKey,
): Promise<SaleReceiptAccount | null> {
  const data = await read(ctx, address, "SaleReceipt");
  if (!data) return null;
  const raw = decodeSaleReceipt(data);
  return {
    pact: base58(raw.pact),
    nonce: raw.nonce,
    amount: raw.amount,
    method: raw.method,
    repayAmount: raw.repayAmount,
    feeAmount: raw.feeAmount,
    recordedAt: Number(raw.recordedAt),
    skuTagged: raw.skuTagged,
    bump: raw.bump,
  };
}

export function fetchSaleReceipt(
  ctx: ReaderContext,
  pact: PublicKey,
  nonce: bigint,
): Promise<SaleReceiptAccount | null> {
  return readSaleReceipt(ctx, saleReceiptPda(ctx.programId, pact, nonce)[0]);
}

async function readPurchaseOrder(
  ctx: ReaderContext,
  address: PublicKey,
): Promise<PurchaseOrderAccount | null> {
  const data = await read(ctx, address, "PurchaseOrder");
  if (!data) return null;
  const raw = decodePurchaseOrder(data);
  return {
    merchant: base58(raw.merchant),
    supplier: base58(raw.supplier),
    supplierSettlement: base58(raw.supplierSettlement),
    pact: raw.pact === null ? null : base58(raw.pact),
    origin: raw.origin,
    sourceVault: base58(raw.sourceVault),
    listing: base58(raw.listing),
    listingVersion: raw.listingVersion,
    qty: raw.qty,
    unitPrice: raw.unitPrice,
    linesHash: raw.linesHash,
    total: raw.total,
    state: raw.state,
    createdAt: Number(raw.createdAt),
    escrowedAt: Number(raw.escrowedAt),
    shippedAt: Number(raw.shippedAt),
    closedAt: Number(raw.closedAt),
    shipBy: Number(raw.shipBy),
    confirmBy: Number(raw.confirmBy),
    shipmentHash: raw.shipmentHash,
    evidenceHash: raw.evidenceHash,
    releasedAmount: raw.releasedAmount,
    refundedAmount: raw.refundedAmount,
    releasedByConfirmation: raw.releasedByConfirmation,
    poIndex: raw.poIndex,
    dispute: {
      openedBy: raw.dispute.openedBy,
      reason: raw.dispute.reason,
      evidenceHash: raw.dispute.evidenceHash,
      openedAt: Number(raw.dispute.openedAt),
      resolution: raw.dispute.resolution,
      supplierBps: raw.dispute.supplierBps,
      resolver: base58(raw.dispute.resolver),
      resolutionHash: raw.dispute.resolutionHash,
    },
    bump: raw.bump,
    vaultBump: raw.vaultBump,
  };
}

/**
 * Read a purchase order by its seeds. `poIndex` is the borrower's
 * `MerchantProfile.poCount` at creation, so a caller usually gets it from the profile
 * or from the order's own address.
 */
export function fetchPurchaseOrder(
  ctx: ReaderContext,
  merchant: PublicKey,
  poIndex: number,
): Promise<PurchaseOrderAccount | null> {
  return readPurchaseOrder(
    ctx,
    purchaseOrderPda(ctx.programId, merchant, poIndex)[0],
  );
}

/** Read a purchase order by its own address, when the caller already has it. */
export function fetchPurchaseOrderByAddress(
  ctx: ReaderContext,
  address: PublicKey,
): Promise<PurchaseOrderAccount | null> {
  return readPurchaseOrder(ctx, address);
}

async function readInventoryPosition(
  ctx: ReaderContext,
  address: PublicKey,
): Promise<InventoryPositionAccount | null> {
  const data = await read(ctx, address, "InventoryPosition");
  if (!data) return null;
  const raw = decodeInventoryPosition(data);
  return {
    borrower: base58(raw.borrower),
    listing: base58(raw.listing),
    onHand: raw.onHand,
    soldSinceRestock: raw.soldSinceRestock,
    soldVerifiedSinceRestock: raw.soldVerifiedSinceRestock,
    soldVerified: raw.soldVerified,
    soldDeclared: raw.soldDeclared,
    deliveredTotal: raw.deliveredTotal,
    oversold: raw.oversold,
    openOrderQty: raw.openOrderQty,
    bump: raw.bump,
  };
}

/** Read the stock position of one listing for one borrower. */
export function fetchInventoryPosition(
  ctx: ReaderContext,
  merchant: PublicKey,
  listing: PublicKey,
): Promise<InventoryPositionAccount | null> {
  return readInventoryPosition(
    ctx,
    inventoryPositionPda(ctx.programId, merchant, listing)[0],
  );
}
