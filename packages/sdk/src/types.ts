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

/** state::ListingUnit, by variant index. Committed by G13. Append-only. */
export const LISTING_UNITS = [
  "unit",
  "pack",
  "kg",
  "box",
  "seat",
  "hour",
] as const;

export type ListingUnit = (typeof LISTING_UNITS)[number];

/**
 * state::FreezeAction, by variant index. Committed by WU-1a.
 *
 * `freeze` stops new draws, `release` clears both `frozen` and `locked` (spec 003
 * execution review §3.3), and `writeOff` records the loss.
 */
export const FREEZE_ACTIONS = ["freeze", "release", "writeOff"] as const;

export type FreezeAction = (typeof FREEZE_ACTIONS)[number];

export type SupplierCategory = (typeof SUPPLIER_CATEGORIES)[number];

/** state::OrderOrigin, by variant index. Committed with WU-2. Append-only. */
export const ORDER_ORIGINS = ["borrower", "restockAgent"] as const;

/** state::OrderState, by variant index. Committed with WU-2. Append-only. */
export const ORDER_STATES = [
  "draft",
  "escrowed",
  "shipped",
  "released",
  "disputed",
  "refunded",
  "split",
  "cancelled",
] as const;

/** state::DisputeReason, by variant index. Committed with WU-2. Append-only. */
export const DISPUTE_REASONS = [
  "notAsDescribed",
  "damaged",
  "notDelivered",
  "wrongItem",
  "other",
] as const;

/**
 * state::DisputeResolution, by variant index. Committed with WU-2.
 *
 * `supplier_bps` decides the money (`0` refunds the funder, `10000` releases to the
 * supplier); this enum records which of the two outcomes was applied.
 */
export const DISPUTE_RESOLUTIONS = ["none", "refunded", "released"] as const;

export type OrderOrigin = (typeof ORDER_ORIGINS)[number];
export type OrderState = (typeof ORDER_STATES)[number];
export type DisputeReason = (typeof DISPUTE_REASONS)[number];
export type DisputeResolution = (typeof DISPUTE_RESOLUTIONS)[number];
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
 * name and carries the v4 borrower fields. Read `merchant` as `borrower`; the
 * retired `kyb_hash`, `attested_gmv` and `cap_per_pact` are gone (WU-1a layout
 * freeze), and the v5 catalog counters are appended here.
 */
export interface MerchantProfileAccount {
  owner: PubkeyString;
  attestor: PubkeyString;
  tier: number;
  level: number;
  frozen: boolean;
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
  // ---- v5 counters (spec 003 §5.8, appended by the layout freeze) ----
  /** Deliveries the borrower confirmed on a catalog Pact. */
  confirmedDeliveries: number;
  disputesOpened: number;
  disputesLost: number;
  /** Purchase orders created; also the `["po", borrower, index]` seed. */
  poCount: number;
  /** Set on default; blocks new Pacts until an officer review. */
  locked: boolean;
  /** SHA-256 of the off-chain history export (the retired `Score` account). */
  historyHash: Uint8Array;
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
  /** `Some` when the Pact is bound to a purchase order (catalog Pact). */
  order: PubkeyString | null;
  /** Set by `daily_close` when a close lands after its Caracas day ends. */
  hasLateClose: boolean;
  /** Set by `evaluate_pact` once the terminal state has been scored. */
  evaluated: boolean;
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
  /** Whether the close settled by the end of its Caracas business day. */
  onTime: boolean;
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
  /** True when the receipt was assigned to a `record_sku_sale` line. */
  skuTagged: boolean;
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


