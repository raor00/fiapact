/**
 * Fiapact SDK — shared types (SKELETON).
 *
 * These mirror `programs/fiapact/src/state.rs`. If one changes, change both in
 * the same commit: the SDK is the only place the panel and the mini app read
 * account shapes from.
 */

export type PubkeyString = string;

/** Mirrors state::PactState. */
export type PactState =
  | "draft"
  | "listed"
  | "funded"
  | "supplierPaid"
  | "repaying"
  | "repaid"
  | "frozen"
  | "defaulted";

/** Mirrors state::CloseState. */
export type CloseState = "open" | "settled" | "overdue";

/** Mirrors state::SaleMethod. */
export type SaleMethod = "solanaPay" | "pagoMovil" | "cash";

/** Mirrors state::Grade. */
export type Grade = "A" | "B" | "C" | "D";

/** Mirrors state::Config. */
export interface ConfigAccount {
  authority: PubkeyString;
  complianceAuthority: PubkeyString;
  usdcMint: PubkeyString;
  paused: boolean;
  /** Base units (6 decimals). */
  globalPactCap: bigint;
  platformFeeBps: number;
  bump: number;
}

/** Mirrors state::MerchantProfile. */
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
  /** yyyymmdd in America/Caracas. Must be today. */
  closeDate: number;
  /** PagoMovil or cash only; Solana Pay belongs to repay_split. */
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
