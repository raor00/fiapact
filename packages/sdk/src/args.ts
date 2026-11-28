/**
 * Fiapact SDK — instruction argument payloads, dependency-free.
 *
 * Every encoder returns the Borsh struct the program expects, without the 8-byte
 * discriminator (that lives in `instructions.ts`). Pubkeys arrive as raw 32-byte
 * arrays so this file imports nothing and can be exercised with plain Node.
 *
 * Layout source of truth: `programs/fiapact/src/lib.rs` argument structs.
 */

import {
  concatBytes,
  encodeBool,
  encodeFixedBytes,
  encodeI64,
  encodeU16,
  encodeU32,
  encodeU64,
  encodeU8,
} from "./borsh";
import {
  BORROWER_KINDS,
  CLOSE_PERIODS,
  FREEZE_ACTIONS,
  GRADES,
  INCOME_SOURCES,
  PURPOSE_KINDS,
  REPAY_MODES,
  SALE_METHODS,
  VERIFICATION_KINDS,
  DISPUTE_REASONS,
} from "./account-codec";
import {
  enumIndexTable,
  LEVEL_LIMITS_LENGTH,
  LISTING_UNITS,
  MAX_ORDER_LINES,
  SUPPLIER_CATEGORIES,
  SUPPLIER_STATUSES,
} from "./types";

/** Anchor serialises fieldless enums by variant index. Never reorder these. */
export const GRADE_INDEX = enumIndexTable(GRADES);
export const SALE_METHOD_INDEX = enumIndexTable(SALE_METHODS);
export const BORROWER_KIND_INDEX = enumIndexTable(BORROWER_KINDS);
export const VERIFICATION_KIND_INDEX = enumIndexTable(VERIFICATION_KINDS);
export const INCOME_SOURCE_INDEX = enumIndexTable(INCOME_SOURCES);
export const REPAY_MODE_INDEX = enumIndexTable(REPAY_MODES);
export const CLOSE_PERIOD_INDEX = enumIndexTable(CLOSE_PERIODS);
export const SUPPLIER_CATEGORY_INDEX = enumIndexTable(SUPPLIER_CATEGORIES);
export const SUPPLIER_STATUS_INDEX = enumIndexTable(SUPPLIER_STATUSES);
export const LISTING_UNIT_INDEX = enumIndexTable(LISTING_UNITS);
export const FREEZE_ACTION_INDEX = enumIndexTable(FREEZE_ACTIONS);
export const PURPOSE_KIND_INDEX = enumIndexTable(PURPOSE_KINDS);
export const DISPUTE_REASON_INDEX = enumIndexTable(DISPUTE_REASONS);

export interface InitializePlatformPayload {
  complianceAuthority: Uint8Array;
  usdcMint: Uint8Array;
  globalPactCap: bigint;
  platformFeeBps: number;
  /**
   * Per-Pact limit for each level, USDC base units (spec 002 §7.2). The program
   * stores `[u64; 6]`, so this must be exactly `LEVEL_LIMITS_LENGTH` entries and
   * `levelLimits[0]` is the locked level 0.
   */
  levelLimits: readonly bigint[];
}

export function encodeInitializePlatformArgs(
  args: InitializePlatformPayload,
): Uint8Array {
  const { levelLimits } = args;
  if (levelLimits.length !== LEVEL_LIMITS_LENGTH) {
    throw new RangeError(
      `fiapact: levelLimits must have ${LEVEL_LIMITS_LENGTH} entries, received ${levelLimits.length}`,
    );
  }
  return concatBytes(
    encodeFixedBytes(args.complianceAuthority, 32),
    encodeFixedBytes(args.usdcMint, 32),
    encodeU64(args.globalPactCap),
    encodeU16(args.platformFeeBps),
    ...levelLimits.map((limit) => encodeU64(limit)),
  );
}

/**
 * `register_merchant` arguments, v4 set (spec 002 §4 #2, landed in the program).
 *
 * `cap_per_pact` and `initial_level` are gone: the program sets `level = 1` and
 * `limit = Config.level_limits[1]`, so the attestor cannot name a limit.
 */
export interface RegisterMerchantPayload {
  merchantOwner: Uint8Array;
  kindIndex: number;
  verificationIndex: number;
  incomeSourceIndex: number;
  repayModeIndex: number;
  closePeriodIndex: number;
  /** SHA-256 of the KYC **or** KYB file, salted. */
  verificationHash: Uint8Array;
  /** Attested incoming volume over the review window, USDC base units. */
  attestedIncome: bigint;
  tier: number;
  expiresAt: bigint;
}

export function encodeRegisterMerchantArgs(
  args: RegisterMerchantPayload,
): Uint8Array {
  return concatBytes(
    encodeFixedBytes(args.merchantOwner, 32),
    encodeU8(args.kindIndex),
    encodeU8(args.verificationIndex),
    encodeU8(args.incomeSourceIndex),
    encodeU8(args.repayModeIndex),
    encodeU8(args.closePeriodIndex),
    encodeFixedBytes(args.verificationHash, 32),
    encodeU64(args.attestedIncome),
    encodeU8(args.tier),
    encodeI64(args.expiresAt),
  );
}

/**
 * `initialize_market(ship_window_secs, confirm_window_secs, dispute_window_secs,
 * max_order_lines)` — spec 003 §7 #15, committed by the core lane (G11).
 *
 * The program rejects `max_order_lines` outside `1..=4`, so the encoder checks the
 * same bound instead of letting the transaction fail on chain.
 */
export interface InitializeMarketPayload {
  shipWindowSecs: bigint;
  confirmWindowSecs: bigint;
  disputeWindowSecs: bigint;
  /** 1..=4 (`MAX_ORDER_LINES` in `state.rs`). */
  maxOrderLines: number;
}

export function encodeInitializeMarketArgs(
  args: InitializeMarketPayload,
): Uint8Array {
  if (!Number.isInteger(args.maxOrderLines)) {
    throw new RangeError(
      `fiapact: maxOrderLines must be an integer, received ${args.maxOrderLines}`,
    );
  }
  if (args.maxOrderLines < 1 || args.maxOrderLines > MAX_ORDER_LINES) {
    throw new RangeError(
      `fiapact: maxOrderLines must be 1..=${MAX_ORDER_LINES}, received ${args.maxOrderLines}`,
    );
  }
  return concatBytes(
    encodeI64(args.shipWindowSecs),
    encodeI64(args.confirmWindowSecs),
    encodeI64(args.disputeWindowSecs),
    encodeU8(args.maxOrderLines),
  );
}

export interface RegisterFunderPayload {
  funderOwner: Uint8Array;
  kycHash: Uint8Array;
  screeningHash: Uint8Array;
  tier: number;
  sanctioned: boolean;
  limitPerPact: bigint;
  screenedAt: bigint;
  expiresAt: bigint;
}

export function encodeRegisterFunderArgs(
  args: RegisterFunderPayload,
): Uint8Array {
  return concatBytes(
    encodeFixedBytes(args.funderOwner, 32),
    encodeFixedBytes(args.kycHash, 32),
    encodeFixedBytes(args.screeningHash, 32),
    encodeU8(args.tier),
    encodeBool(args.sanctioned),
    encodeU64(args.limitPerPact),
    encodeI64(args.screenedAt),
    encodeI64(args.expiresAt),
  );
}

/**
 * `register_supplier` arguments, transcribed from the committed
 * `RegisterSupplierArgs` (G12): the supplier owner and the settlement account travel
 * in the arguments, not as account metas.
 */
export interface RegisterSupplierPayload {
  /** Supplier's signing wallet and profile owner. */
  supplierOwner: Uint8Array;
  /** Supplier's token account on `Config.usdcMint`: the only release target. */
  settlement: Uint8Array;
  /** SHA-256 of the KYB file, salted. No PII. */
  verificationHash: Uint8Array;
  /** SHA-256 of the sanctions / PEP / wallet screening record. */
  screeningHash: Uint8Array;
  /** Index of `SupplierCategory`; the program starts the profile as `Active`. */
  categoryIndex: number;
  expiresAt: bigint;
}

export function encodeRegisterSupplierArgs(
  args: RegisterSupplierPayload,
): Uint8Array {
  return concatBytes(
    encodeFixedBytes(args.supplierOwner, 32),
    encodeFixedBytes(args.settlement, 32),
    encodeFixedBytes(args.verificationHash, 32),
    encodeFixedBytes(args.screeningHash, 32),
    encodeU8(args.categoryIndex),
    encodeI64(args.expiresAt),
  );
}

export interface SetSupplierStatusPayload {
  /** Index of `SupplierStatus`: active, frozen or offboarded. */
  statusIndex: number;
  reasonCode: number;
}

/** `set_supplier_status(status, reason_code)` — G12, two positional arguments. */
export function encodeSetSupplierStatusArgs(
  args: SetSupplierStatusPayload,
): Uint8Array {
  return concatBytes(encodeU8(args.statusIndex), encodeU8(args.reasonCode));
}

/**
 * `create_listing` arguments, transcribed from the committed `CreateListingArgs`
 * (G13). The supplier and its profile travel as accounts, not as arguments.
 */
export interface CreateListingPayload {
  /** Short public ASCII code, `[u8; 16]`. */
  skuCode: Uint8Array;
  /** SHA-256 of the off-chain title, photo and description. */
  titleHash: Uint8Array;
  /** Index of `ListingUnit`. */
  unitIndex: number;
  unitPrice: bigint;
  qtyAvailable: number;
  minOrderQty: number;
  leadTimeHours: number;
}

export function encodeCreateListingArgs(args: CreateListingPayload): Uint8Array {
  return concatBytes(
    encodeFixedBytes(args.skuCode, 16),
    encodeFixedBytes(args.titleHash, 32),
    encodeU8(args.unitIndex),
    encodeU64(args.unitPrice),
    encodeU32(args.qtyAvailable),
    encodeU32(args.minOrderQty),
    encodeU16(args.leadTimeHours),
  );
}

/**
 * `create_pact` arguments, post-WU-1d. The purpose and the installment terms sit
 * between `repay_bps` and `level`, exactly as `CreatePactArgs` declares them.
 *
 * The program requires the installment fields to be zero unless the borrower's
 * `repay_mode` is `fixedInstallments`, and non-zero when it is.
 */
export interface CreatePactPayload {
  pactId: bigint;
  invoiceHash: Uint8Array;
  supplier: Uint8Array;
  amount: bigint;
  termDays: number;
  discountBps: number;
  repayBps: number;
  /** Index of `PurposeKind`: closedOrder, invoice, quote or catalogOrder. */
  purposeKindIndex: number;
  /** 0 unless the borrower repays in fixed installments. */
  installmentAmount: bigint;
  /** 0 unless the borrower repays in fixed installments. */
  installmentEveryDays: number;
  level: number;
  gradeIndex: number;
  termsAttestor: Uint8Array;
}

export function encodeCreatePactArgs(args: CreatePactPayload): Uint8Array {
  return concatBytes(
    encodeU64(args.pactId),
    encodeFixedBytes(args.invoiceHash, 32),
    encodeFixedBytes(args.supplier, 32),
    encodeU64(args.amount),
    encodeU16(args.termDays),
    encodeU16(args.discountBps),
    encodeU16(args.repayBps),
    encodeU8(args.purposeKindIndex),
    encodeU64(args.installmentAmount),
    encodeU16(args.installmentEveryDays),
    encodeU8(args.level),
    encodeU8(args.gradeIndex),
    encodeFixedBytes(args.termsAttestor, 32),
  );
}

/** `evaluate_pact()` — WU-1c: permissionless, idempotent, no arguments. */
export function encodeEvaluatePactArgs(): Uint8Array {
  return new Uint8Array();
}

export function encodeConfirmTermsArgs(): Uint8Array {
  return new Uint8Array();
}

export function encodeFundPactArgs(amount: bigint): Uint8Array {
  return encodeU64(amount);
}

export function encodePaySupplierArgs(): Uint8Array {
  return new Uint8Array();
}

// ---------------------------------------------------------------------------
// v5 catalog order instructions (committed with WU-2). One order is one line
// (spec 003 §3.5), so `create_order` takes a quantity, not a list.
// ---------------------------------------------------------------------------

/** `create_order(qty)` — the committed single-line order. */
export function encodeCreateOrderArgs(qty: number): Uint8Array {
  return encodeU32(qty);
}

/** `escrow_order()` — no arguments; the amount is `PurchaseOrder.total`. */
export function encodeEscrowOrderArgs(): Uint8Array {
  return new Uint8Array();
}

/** `mark_shipped(shipment_hash)`. */
export function encodeMarkShippedArgs(shipmentHash: Uint8Array): Uint8Array {
  return encodeFixedBytes(shipmentHash, 32);
}

/** `confirm_delivery(evidence_hash)`. */
export function encodeConfirmDeliveryArgs(evidenceHash: Uint8Array): Uint8Array {
  return encodeFixedBytes(evidenceHash, 32);
}

export interface OpenDisputePayload {
  /** Index of `DisputeReason`: notAsDescribed, damaged, notDelivered, wrongItem, other. */
  reasonIndex: number;
  evidenceHash: Uint8Array;
}

/** `open_dispute(reason, evidence_hash)` — the borrower is the only opener. */
export function encodeOpenDisputeArgs(args: OpenDisputePayload): Uint8Array {
  return concatBytes(
    encodeU8(args.reasonIndex),
    encodeFixedBytes(args.evidenceHash, 32),
  );
}

export interface ResolveDisputePayload {
  /** `0` refunds the funder, `10000` releases to the supplier. Nothing in between. */
  supplierBps: number;
  resolutionHash: Uint8Array;
}

/** `resolve_dispute(supplier_bps, resolution_hash)` — all-or-nothing. */
export function encodeResolveDisputeArgs(
  args: ResolveDisputePayload,
): Uint8Array {
  if (args.supplierBps !== 0 && args.supplierBps !== 10_000) {
    throw new RangeError(
      `fiapact: resolve_dispute accepts supplierBps 0 or 10000, received ${args.supplierBps}`,
    );
  }
  return concatBytes(
    encodeU16(args.supplierBps),
    encodeFixedBytes(args.resolutionHash, 32),
  );
}

/** `expire_order()` — no arguments; the windows decide the outcome. */
export function encodeExpireOrderArgs(): Uint8Array {
  return new Uint8Array();
}

export interface RepaySplitPayload {
  nonce: bigint;
  amount: bigint;
}

export function encodeRepaySplitArgs(args: RepaySplitPayload): Uint8Array {
  return concatBytes(encodeU64(args.nonce), encodeU64(args.amount));
}

export interface RecordOffchainSalePayload {
  nonce: bigint;
  amount: bigint;
  closeDate: number;
  methodIndex: number;
}

export function encodeRecordOffchainSaleArgs(
  args: RecordOffchainSalePayload,
): Uint8Array {
  return concatBytes(
    encodeU64(args.nonce),
    encodeU64(args.amount),
    encodeU32(args.closeDate),
    encodeU8(args.methodIndex),
  );
}

export function encodeDailyCloseArgs(closeDate: number): Uint8Array {
  return encodeU32(closeDate);
}

/**
 * `freeze_line(action, reason_code)` — WU-1a turned the single `reason_code`
 * argument into an action plus a reason, so a release is possible without a second
 * instruction.
 */
export function encodeFreezeLineArgs(
  actionIndex: number,
  reasonCode: number,
): Uint8Array {
  return concatBytes(encodeU8(actionIndex), encodeU8(reasonCode));
}

