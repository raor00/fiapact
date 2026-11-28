/**
 * Fiapact SDK — account layouts, dependency-free.
 *
 * Mirrors `programs/fiapact/src/state.rs` field by field. Each decoder expects the
 * full account data (8-byte Anchor discriminator included), skips it, and reads
 * fields in declaration order. Pubkeys come back as raw 32-byte arrays so this
 * file imports nothing; `accounts.ts` wraps them into `PublicKey`.
 *
 * If one side changes, change both in the same commit.
 */

import { BorshReader } from "./borsh";
import { DISPUTE_REASONS, FREEZE_ACTIONS, LEVEL_LIMITS_LENGTH } from "./types";

export const ACCOUNT_DISCRIMINATOR_LENGTH = 8;

export const PACT_STATES = [
  "draft",
  "listed",
  "funded",
  "supplierPaid",
  "repaying",
  "repaid",
  "frozen",
  "defaulted",
  // spec 003 §5.7, appended: the supplier never shipped and the money went back.
  "cancelled",
] as const;

export const CLOSE_STATES = ["open", "settled", "overdue"] as const;

export const SALE_METHODS = [
  "solanaPay",
  "pagoMovil",
  "cash",
  // v4: incoming bank transfer, appended by spec 002 §3. No index moves.
  "bankTransfer",
] as const;

export const GRADES = ["A", "B", "C", "D"] as const;

/** state::BorrowerKind, by variant index. Append-only. */
export const BORROWER_KINDS = ["merchant", "entrepreneur", "individual"] as const;

/** state::VerificationKind, by variant index. Append-only. */
export const VERIFICATION_KINDS = ["kyb", "kyc"] as const;

/** state::IncomeSource, by variant index. Append-only. */
export const INCOME_SOURCES = [
  "posHistory",
  "paymentLinkHistory",
  "salesRecords",
  "paymentStatements",
  "payroll",
  "recurringTransfers",
] as const;

/** state::RepayMode, by variant index. Append-only. */
export const REPAY_MODES = ["percentOfIncoming", "fixedInstallments"] as const;

/** state::PurposeKind, by variant index. Append-only (`catalogOrder` appended). */
export const PURPOSE_KINDS = [
  "closedOrder",
  "invoice",
  "quote",
  "catalogOrder",
] as const;

/** state::ClosePeriod, by variant index. Append-only. */
export const CLOSE_PERIODS = ["daily", "weekly"] as const;

// FreezeAction lives in `types.ts` (the leaf module); re-exported for callers that
// import every enum table from here.
export { FREEZE_ACTIONS } from "./types";

/** state::DisputeReason, by variant index. Committed with WU-2. */
export { DISPUTE_REASONS } from "./types";

export type DecodedPactState = (typeof PACT_STATES)[number];
export type DecodedCloseState = (typeof CLOSE_STATES)[number];
export type DecodedSaleMethod = (typeof SALE_METHODS)[number];
export type DecodedGrade = (typeof GRADES)[number];
export type DecodedBorrowerKind = (typeof BORROWER_KINDS)[number];
export type DecodedVerificationKind = (typeof VERIFICATION_KINDS)[number];
export type DecodedIncomeSource = (typeof INCOME_SOURCES)[number];
export type DecodedRepayMode = (typeof REPAY_MODES)[number];
export type DecodedPurposeKind = (typeof PURPOSE_KINDS)[number];
export type DecodedClosePeriod = (typeof CLOSE_PERIODS)[number];

export interface RawConfig {
  authority: Uint8Array;
  complianceAuthority: Uint8Array;
  usdcMint: Uint8Array;
  paused: boolean;
  globalPactCap: bigint;
  platformFeeBps: number;
  /** Exactly `LEVEL_LIMITS_LENGTH` entries, index = level. */
  levelLimits: bigint[];
  bump: number;
}

export interface RawMerchantProfile {
  owner: Uint8Array;
  attestor: Uint8Array;
  tier: number;
  level: number;
  frozen: boolean;
  expiresAt: bigint;
  kind: DecodedBorrowerKind;
  verification: DecodedVerificationKind;
  verificationHash: Uint8Array;
  kycAttested: boolean;
  incomeSource: DecodedIncomeSource;
  attestedIncome: bigint;
  repayMode: DecodedRepayMode;
  closePeriod: DecodedClosePeriod;
  limit: bigint;
  onTimePayments: number;
  latePayments: number;
  closedPacts: number;
  defaults: number;
  /** Lifetimes from the v5 catalog: confirmed deliveries and dispute counters. */
  confirmedDeliveries: number;
  disputesOpened: number;
  disputesLost: number;
  /** Purchase orders created by this borrower; also the `["po", ...]` seed index. */
  poCount: number;
  locked: boolean;
  historyHash: Uint8Array;
  bump: number;
}

export interface RawFunderProfile {
  owner: Uint8Array;
  attestor: Uint8Array;
  kycHash: Uint8Array;
  screeningHash: Uint8Array;
  tier: number;
  sanctioned: boolean;
  limitPerPact: bigint;
  screenedAt: bigint;
  expiresAt: bigint;
  bump: number;
}

export interface RawPact {
  pactId: bigint;
  merchant: Uint8Array;
  funder: Uint8Array;
  supplier: Uint8Array;
  invoiceHash: Uint8Array;
  amount: bigint;
  termDays: number;
  discountBps: number;
  repayBps: number;
  level: number;
  grade: DecodedGrade;
  state: DecodedPactState;
  createdAt: bigint;
  fundedAt: bigint;
  closedAt: bigint;
  purposeKind: DecodedPurposeKind;
  installmentAmount: bigint;
  installmentEveryDays: number;
  nextDueAt: bigint;
  /** `Some` when the Pact is bound to a purchase order (catalog Pact). */
  order: Uint8Array | null;
  /** Set by `daily_close` when a close lands after its Caracas day ends. */
  hasLateClose: boolean;
  /** Set by `evaluate_pact` once the terminal state has been scored. */
  evaluated: boolean;
  termsAttestor: Uint8Array;
  nextSaleNonce: bigint;
  bump: number;
}

export interface RawPactEscrow {
  pact: Uint8Array;
  mint: Uint8Array;
  deposited: bigint;
  releasedToSupplier: bigint;
  repaid: bigint;
  outstanding: bigint;
  pendingRepayment: bigint;
  bump: number;
}

export interface RawDailyClose {
  pact: Uint8Array;
  closeDate: number;
  pendingAmount: bigint;
  pendingFunderAmount: bigint;
  pendingFeeAmount: bigint;
  settledAmount: bigint;
  state: DecodedCloseState;
  /** Whether the close settled by the end of its Caracas business day. */
  onTime: boolean;
  saleCount: number;
  openedAt: bigint;
  settledAt: bigint;
  bump: number;
}

export interface RawSaleReceipt {
  pact: Uint8Array;
  nonce: bigint;
  amount: bigint;
  method: DecodedSaleMethod;
  repayAmount: bigint;
  feeAmount: bigint;
  recordedAt: bigint;
  /** True when the receipt was assigned to a `record_sku_sale` line. */
  skuTagged: boolean;
  bump: number;
}

/** Skip the discriminator and return a reader over the account body. */
export function accountReader(data: Uint8Array): BorshReader {
  if (data.length < ACCOUNT_DISCRIMINATOR_LENGTH) {
    throw new RangeError("fiapact: account data is shorter than a discriminator");
  }
  const r = new BorshReader(data);
  r.fixed(ACCOUNT_DISCRIMINATOR_LENGTH);
  return r;
}

const reader = accountReader;

/** Read one fieldless enum by variant index, throwing on an unknown index. */
export function enumAt<T extends string>(
  variants: readonly T[],
  index: number,
  label: string,
): T {
  const value = variants[index];
  if (value === undefined) {
    throw new RangeError(`fiapact: unknown ${label} variant ${index}`);
  }
  return value;
}

export function decodeConfig(data: Uint8Array): RawConfig {
  const r = reader(data);
  const levelLimits: bigint[] = [];
  const authority = r.fixed(32);
  const complianceAuthority = r.fixed(32);
  const usdcMint = r.fixed(32);
  const paused = r.bool();
  const globalPactCap = r.u64();
  const platformFeeBps = r.u16();
  for (let i = 0; i < LEVEL_LIMITS_LENGTH; i += 1) levelLimits.push(r.u64());
  return {
    authority,
    complianceAuthority,
    usdcMint,
    paused,
    globalPactCap,
    platformFeeBps,
    levelLimits,
    bump: r.u8(),
  };
}

export function decodeMerchantProfile(data: Uint8Array): RawMerchantProfile {
  const r = reader(data);
  return {
    owner: r.fixed(32),
    attestor: r.fixed(32),
    tier: r.u8(),
    level: r.u8(),
    frozen: r.bool(),
    expiresAt: r.i64(),
    kind: enumAt(BORROWER_KINDS, r.u8(), "BorrowerKind"),
    verification: enumAt(VERIFICATION_KINDS, r.u8(), "VerificationKind"),
    verificationHash: r.fixed(32),
    kycAttested: r.bool(),
    incomeSource: enumAt(INCOME_SOURCES, r.u8(), "IncomeSource"),
    attestedIncome: r.u64(),
    repayMode: enumAt(REPAY_MODES, r.u8(), "RepayMode"),
    closePeriod: enumAt(CLOSE_PERIODS, r.u8(), "ClosePeriod"),
    limit: r.u64(),
    onTimePayments: r.u32(),
    latePayments: r.u32(),
    closedPacts: r.u32(),
    defaults: r.u32(),
    confirmedDeliveries: r.u32(),
    disputesOpened: r.u32(),
    disputesLost: r.u32(),
    poCount: r.u32(),
    locked: r.bool(),
    historyHash: r.fixed(32),
    bump: r.u8(),
  };
}

export function decodeFunderProfile(data: Uint8Array): RawFunderProfile {
  const r = reader(data);
  return {
    owner: r.fixed(32),
    attestor: r.fixed(32),
    kycHash: r.fixed(32),
    screeningHash: r.fixed(32),
    tier: r.u8(),
    sanctioned: r.bool(),
    limitPerPact: r.u64(),
    screenedAt: r.i64(),
    expiresAt: r.i64(),
    bump: r.u8(),
  };
}

export function decodePact(data: Uint8Array): RawPact {
  const r = reader(data);
  return {
    pactId: r.u64(),
    merchant: r.fixed(32),
    funder: r.fixed(32),
    supplier: r.fixed(32),
    invoiceHash: r.fixed(32),
    amount: r.u64(),
    termDays: r.u16(),
    discountBps: r.u16(),
    repayBps: r.u16(),
    level: r.u8(),
    grade: enumAt(GRADES, r.u8(), "Grade"),
    state: enumAt(PACT_STATES, r.u8(), "PactState"),
    createdAt: r.i64(),
    fundedAt: r.i64(),
    closedAt: r.i64(),
    purposeKind: enumAt(PURPOSE_KINDS, r.u8(), "PurposeKind"),
    installmentAmount: r.u64(),
    installmentEveryDays: r.u16(),
    nextDueAt: r.i64(),
    order: r.option(() => r.fixed(32)),
    hasLateClose: r.bool(),
    evaluated: r.bool(),
    termsAttestor: r.fixed(32),
    nextSaleNonce: r.u64(),
    bump: r.u8(),
  };
}

export function decodePactEscrow(data: Uint8Array): RawPactEscrow {
  const r = reader(data);
  return {
    pact: r.fixed(32),
    mint: r.fixed(32),
    deposited: r.u64(),
    releasedToSupplier: r.u64(),
    repaid: r.u64(),
    outstanding: r.u64(),
    pendingRepayment: r.u64(),
    bump: r.u8(),
  };
}

export function decodeDailyClose(data: Uint8Array): RawDailyClose {
  const r = reader(data);
  return {
    pact: r.fixed(32),
    closeDate: r.u32(),
    pendingAmount: r.u64(),
    pendingFunderAmount: r.u64(),
    pendingFeeAmount: r.u64(),
    settledAmount: r.u64(),
    state: enumAt(CLOSE_STATES, r.u8(), "CloseState"),
    onTime: r.bool(),
    saleCount: r.u32(),
    openedAt: r.i64(),
    settledAt: r.i64(),
    bump: r.u8(),
  };
}

export function decodeSaleReceipt(data: Uint8Array): RawSaleReceipt {
  const r = reader(data);
  return {
    pact: r.fixed(32),
    nonce: r.u64(),
    amount: r.u64(),
    method: enumAt(SALE_METHODS, r.u8(), "SaleMethod"),
    repayAmount: r.u64(),
    feeAmount: r.u64(),
    recordedAt: r.i64(),
    skuTagged: r.bool(),
    bump: r.u8(),
  };
}
