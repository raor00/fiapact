/**
 * Fiapact SDK — canonical program error codes.
 *
 * Mirrors the `#[error_code]` enum in `programs/fiapact/src/errors.rs`. Anchor
 * reports a program failure as `6000 + index`, and the numbers are frozen: once a
 * released build uses one it is never renumbered (`specs/003-execution-review.md`
 * §4.3). The ranges are:
 *
 *   - `6000..=6046` and `6099`: v3 plus the bootstrap checks, frozen;
 *   - `6047..=6050`: v4 borrower/purpose/installment rules;
 *   - `6051..=6073`: v5 supplier catalog and delivery escrow;
 *   - `6074..=6088`: v5 restock agent;
 *   - `6089`: local code for the single-line MVP cut, outside the canonical table.
 *
 * Only the name and the code live here. The human-readable `#[msg]` text stays in
 * the program: it is English, and borrower-facing screens must never render it
 * verbatim. `check:fixtures` compares this table with `HEAD:errors.rs`, so a new
 * code cannot ship without the SDK naming it, and a renumbering fails loudly.
 */

/** Error name -> canonical code, in `errors.rs` declaration order. */
export const FIAPACT_ERROR_CODES = {
  PlatformPaused: 6000,
  UnauthorizedAuthority: 6001,
  UnauthorizedCompliance: 6002,
  WrongMint: 6003,
  MerchantNotVerified: 6010,
  FunderNotVerified: 6011,
  ScreeningRejected: 6012,
  LineFrozen: 6013,
  CapExceeded: 6014,
  InvalidPactState: 6020,
  AlreadyFunded: 6021,
  NotFunded: 6022,
  NotThePactFunder: 6023,
  NotThePactMerchant: 6024,
  WrongSupplier: 6025,
  TermsNotConfirmed: 6026,
  ZeroAmount: 6027,
  MathOverflow: 6028,
  PactClosed: 6029,
  DuplicateSaleNonce: 6030,
  SaleNonceOutOfOrder: 6031,
  InvalidRepayTerms: 6032,
  CloseAlreadySettled: 6033,
  WrongCloseDate: 6034,
  InsufficientEscrow: 6035,
  InvalidFeeBps: 6036,
  InvalidPubkey: 6037,
  InvalidTier: 6038,
  InvalidLevel: 6039,
  InvalidExpiry: 6040,
  InvalidCap: 6041,
  InvalidDiscountBps: 6042,
  InvalidTerm: 6043,
  InvalidFundingAmount: 6044,
  InvalidSaleMethod: 6045,
  LineLocked: 6046,
  KindNotAllowed: 6047,
  PurposeNotAllowed: 6048,
  InstallmentModeMismatch: 6049,
  InvalidLevelLimits: 6050,
  SupplierNotVerified: 6051,
  SupplierFrozen: 6052,
  ListingInactive: 6053,
  ListingSupplierMismatch: 6054,
  InsufficientListingQty: 6055,
  BelowMinOrderQty: 6056,
  OrderTotalMismatch: 6057,
  OrderHashMismatch: 6058,
  UseOrderEscrow: 6059,
  WrongOrderState: 6060,
  ShipWindowClosed: 6061,
  ShipWindowOpen: 6062,
  ConfirmWindowClosed: 6063,
  ConfirmWindowOpen: 6064,
  NotOrderBorrower: 6065,
  NotOrderSupplier: 6066,
  DisputeNotAllowed: 6067,
  InvalidAward: 6068,
  WrongRefundDestination: 6069,
  WrongReleaseDestination: 6070,
  SelfDealing: 6071,
  InvalidWindow: 6072,
  OrderAlreadyLinked: 6073,
  PolicyInactive: 6074,
  PolicyRevoked: 6075,
  AgentsPaused: 6076,
  NotPolicyAgent: 6077,
  ListingNotInPolicy: 6078,
  AboveReorderPoint: 6079,
  RestockExceedsSold: 6080,
  PerOrderCapExceeded: 6081,
  DailyCapExceeded: 6082,
  OpenOrdersExceeded: 6083,
  CapAboveLevelLimit: 6084,
  InsufficientReserve: 6085,
  ReceiptAlreadyTagged: 6086,
  UnverifiedSale: 6087,
  KindNotAllowedForAgent: 6088,
  TooManyOrderLines: 6089,
  NotImplemented: 6099,
} as const;

export type FiapactErrorName = keyof typeof FIAPACT_ERROR_CODES;

/** Lowest program error code; Anchor adds the enum index to this base. */
export const FIAPACT_ERROR_BASE = 6000;

/** Reverse lookup, name for a code, or `null` when the code is not ours. */
export function fiapactErrorNameOf(code: number): FiapactErrorName | null {
  for (const [name, value] of Object.entries(FIAPACT_ERROR_CODES)) {
    if (value === code) return name as FiapactErrorName;
  }
  return null;
}

/** Code for a known error name. */
export function fiapactErrorCodeOf(name: FiapactErrorName): number {
  return FIAPACT_ERROR_CODES[name];
}

/**
 * True when a code belongs to this program's range, whether or not it is named
 * yet. Use it to tell "the program rejected this" from an unrelated wallet error.
 */
export function isFiapactError(code: number): boolean {
  return Number.isInteger(code) && code >= FIAPACT_ERROR_BASE && code < 7000;
}
