/**
 * Fiapact SDK — shared types (SKELETON).
 *
 * These mirror `programs/fiapact/src/state.rs`. If one changes, change both in
 * the same commit: the SDK is the only place the panel and the mini app read
 * account shapes from.
 */

export type PubkeyString = string;

/** Mirrors state::PactState. Append-only: `cancelled` is spec 003 §5.7. */
export type PactState =
  | "draft"
  | "listed"
  | "funded"
  | "supplierPaid"
  | "repaying"
  | "repaid"
  | "frozen"
  | "defaulted"
  | "cancelled";

/** Mirrors state::CloseState. */
export type CloseState = "open" | "settled" | "overdue";

/** Mirrors state::SaleMethod. Append-only: `bankTransfer` was appended in v4. */
export type SaleMethod = "solanaPay" | "pagoMovil" | "cash" | "bankTransfer";

/** Mirrors state::Grade. */
export type Grade = "A" | "B" | "C" | "D";

/** Number of entries in `Config.level_limits` (levels 0..=5). */
export const LEVEL_LIMITS_LENGTH = 6;

/** Highest line count `initialize_market` accepts (`MAX_ORDER_LINES` in state.rs). */
export const MAX_ORDER_LINES = 4 as const;
export type MaxOrderLines = typeof MAX_ORDER_LINES;

/** state::SupplierCategory, by variant index. Committed by G12. Append-only. */
export const SUPPLIER_CATEGORIES = [
  "accessories",
  "groceries",
  "packaging",
  "ingredients",
  "tools",
  "education",
  "parts",
  "other",
] as const;

/** state::SupplierStatus, by variant index. Committed by G12. Append-only. */
export const SUPPLIER_STATUSES = ["active", "frozen", "offboarded"] as const;

export type SupplierCategory = (typeof SUPPLIER_CATEGORIES)[number];
export type SupplierStatus = (typeof SUPPLIER_STATUSES)[number];

/**
 * Variant-name -> index table for a fieldless enum.
 *
 * Anchor serializes such an enum by variant index, so a caller that builds an
 * argument from a name must use the same order the program declares. Building the
 * table from the single array of variants keeps the two sides in step.
 */
export function enumIndexTable<T extends string>(
  variants: readonly T[],
): Readonly<Record<T, number>> {
  const table = {} as Record<T, number>;
  variants.forEach((variant, index) => {
    table[variant] = index;
  });
  return table;
}

/** Mirrors state::Config. */
export interface ConfigAccount {
  authority: PubkeyString;
  complianceAuthority: PubkeyString;
  usdcMint: PubkeyString;
  paused: boolean;
  /** Base units (6 decimals). */
  globalPactCap: bigint;
  platformFeeBps: number;
  /**
   * Per-Pact limit for each level, USDC base units (spec 002 §7.2). Always
   * `LEVEL_LIMITS_LENGTH` entries; index is the level and `levelLimits[0]` is 0.
   */
  levelLimits: bigint[];
  bump: number;
}

/** Mirrors state::BorrowerKind. Append-only. */
export type BorrowerKind = "merchant" | "entrepreneur" | "individual";

/** Mirrors state::VerificationKind. Append-only. */
export type VerificationKind = "kyb" | "kyc";

/** Mirrors state::IncomeSource. Append-only. */
export type IncomeSource =
  | "posHistory"
  | "paymentLinkHistory"
  | "salesRecords"
  | "paymentStatements"
  | "payroll"
  | "recurringTransfers";

/** Mirrors state::RepayMode. Append-only. */
export type RepayMode = "percentOfIncoming" | "fixedInstallments";

/** Mirrors state::PurposeKind. Append-only: `catalogOrder` is spec 003 §5.7. */
export type PurposeKind =
  | "closedOrder"
  | "invoice"
  | "quote"
  | "catalogOrder";

/** Mirrors state::ClosePeriod. Append-only. */
export type ClosePeriod = "daily" | "weekly";

/**
 * Mirrors state::MerchantProfile, which under option B (spec 002 §6) keeps the v3
 * name and carries the v4 borrower fields. Read `merchant` as `borrower` and
 * `kybHash` as the KYB/KYC hash.
 */
export interface MerchantProfileAccount {
  owner: PubkeyString;
  attestor: PubkeyString;
  /** SHA-256 of the KYB file. Never the raw RIF. */
  kybHash: Uint8Array;
  tier: number;
  level: number;
  frozen: boolean;
  attestedGmv: bigint;
  /** Per-Pact cap granted by the attestor. Enforced with `min(cap, globalPactCap)`. */
  capPerPact: bigint;
  expiresAt: number;
  // ---- v4 borrower fields (spec 002 §3 / §7.1) ----
  kind: BorrowerKind;
  verification: VerificationKind;
  /** SHA-256 of the KYC **or** KYB file, salted. Never the ID in the clear. */
  verificationHash: Uint8Array;
  /** True only after the off-chain KYC/KYB passed. Flag only, never PII. */
  kycAttested: boolean;
  incomeSource: IncomeSource;
  /** Attested incoming volume over the review window, USDC base units. */
  attestedIncome: bigint;
  repayMode: RepayMode;
  /** Ignored when `repayMode` is `fixedInstallments`. */
  closePeriod: ClosePeriod;
  /** Current per-Pact limit, always `Config.levelLimits[level]` (cached). */
  limit: bigint;
  onTimePayments: number;
  latePayments: number;
  closedPacts: number;
  defaults: number;
  /** Set on default; blocks new Pacts until an officer review. */
  locked: boolean;
  /** SHA-256 of the off-chain history export (moved from the retired `Score`). */
  historyHash: Uint8Array;
  bump: number;
}

/** Mirrors state::Score. */
export interface ScoreAccount {
  merchant: PubkeyString;
  level: number;
  onTimePayments: number;
  closedPacts: number;
  historyHash: Uint8Array;
  updatedAt: number;
  bump: number;
}

/** Mirrors state::FunderProfile. */
export interface FunderProfileAccount {
  owner: PubkeyString;
  attestor: PubkeyString;
  kycHash: Uint8Array;
  screeningHash: Uint8Array;
  tier: number;
  sanctioned: boolean;
  limitPerPact: bigint;
  screenedAt: number;
  expiresAt: number;
  bump: number;
}

/** Mirrors state::Pact — the central object. */
export interface PactAccount {
  pactId: bigint;
  merchant: PubkeyString;
  funder: PubkeyString;
  supplier: PubkeyString;
  /** SHA-256 of the invoice. No PII, no line items. */
  invoiceHash: Uint8Array;
  amount: bigint;
  termDays: number;
  discountBps: number;
  repayBps: number;
  level: number;
  grade: Grade;
  state: PactState;
  createdAt: number;
  fundedAt: number;
  closedAt: number;
  // ---- v4 fields (spec 002 §3) ----
  /** What this Pact is for: closed order, invoice, quote or catalog order. */
  purposeKind: PurposeKind;
  /** Installment size in base units; 0 unless `fixedInstallments`. */
  installmentAmount: bigint;
  /** Days between installments; 0 unless `fixedInstallments`. */
  installmentEveryDays: number;
  /** Next installment due, unix seconds; 0 unless `fixedInstallments`. */
  nextDueAt: number;
  termsAttestor: PubkeyString;
  /** Next sale nonce. Starts at 1 and increments on every recorded sale. */
  nextSaleNonce: bigint;
  bump: number;
}

/** Mirrors state::PactEscrow. */
export interface PactEscrowAccount {
  pact: PubkeyString;
  mint: PubkeyString;
  deposited: bigint;
  releasedToSupplier: bigint;
  repaid: bigint;
  /**
   * Remaining funder obligation: principal plus the fixed factoring fee
   * (`amount + floor(amount * discountBps / 10_000)` at funding).
   */
  outstanding: bigint;
  /**
   * Obligation already reserved by recorded-but-unsettled rail-B sales. Rail A
   * caps its funder share at `outstanding - pendingRepayment`.
   */
  pendingRepayment: bigint;
  bump: number;
}

/** Mirrors state::DailyClose. */
export interface DailyCloseAccount {
  pact: PubkeyString;
  /** yyyymmdd in America/Caracas. */
  closeDate: number;
  /** Gross rail-B sales recorded for this date. */
  pendingAmount: bigint;
  /** Funder obligation reserved by those sales; transferred at close. */
  pendingFunderAmount: bigint;
  /** Platform fee accrued on those sales; transferred at close. */
  pendingFeeAmount: bigint;
  /** USDC actually transferred at close: funder + fee legs. */
  settledAmount: bigint;
  state: CloseState;
  saleCount: number;
  openedAt: number;
  settledAt: number;
  bump: number;
}

/** Mirrors state::SaleReceipt. */
export interface SaleReceiptAccount {
  pact: PubkeyString;
  nonce: bigint;
  amount: bigint;
  method: SaleMethod;
  repayAmount: bigint;
  feeAmount: bigint;
  recordedAt: number;
  bump: number;
}

/** Args for create_pact. Mirrors instruction CreatePactArgs. */
export interface CreatePactArgs {
  pactId: bigint;
  invoiceHash: Uint8Array;
  supplier: PubkeyString;
  amount: bigint;
  termDays: number;
  discountBps: number;
  repayBps: number;
  level: number;
  grade: Grade;
  termsAttestor: PubkeyString;
}

/** Args for record_offchain_sale. Mirrors instruction RecordOffchainSaleArgs. */
export interface RecordOffchainSaleArgs {
  nonce: bigint;
  amount: bigint;
  /**
   * The open period the entry belongs to, in America/Caracas: today for a daily
   * close, the Monday that opens the week for a weekly one. Use
   * `caracasPeriodDate(now, profile.closePeriod)`; the program rejects anything
   * else with `WrongCloseDate`.
   */
  closeDate: number;
  /** PagoMovil, cash or bankTransfer only; Solana Pay belongs to repay_split. */
  method: Exclude<SaleMethod, "solanaPay">;
}

/** Args for repay_split. Mirrors instruction RepaySplitArgs. */
export interface RepaySplitArgs {
  nonce: bigint;
  amount: bigint;
}

/** Args for freeze_line. The target Pact, when present, is an account, not an arg. */
export interface FreezeLineArgs {
  reasonCode: number;
}

/** Args for update_score. Mirrors instruction UpdateScoreArgs. */
export interface UpdateScoreArgs {
  newLevel: number;
  onTimePayments: number;
  closedPacts: number;
  historyHash: Uint8Array;
}
