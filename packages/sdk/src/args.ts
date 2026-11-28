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
  INCOME_SOURCES,
  REPAY_MODES,
  VERIFICATION_KINDS,
} from "./account-codec";
import { enumIndexTable, LEVEL_LIMITS_LENGTH } from "./types";

/** Anchor serialises fieldless enums by variant index. Never reorder these. */
export const GRADE_INDEX = { A: 0, B: 1, C: 2, D: 3 } as const;
export const SALE_METHOD_INDEX = { solanaPay: 0, pagoMovil: 1, cash: 2 } as const;
export const BORROWER_KIND_INDEX = enumIndexTable(BORROWER_KINDS);
export const VERIFICATION_KIND_INDEX = enumIndexTable(VERIFICATION_KINDS);
export const INCOME_SOURCE_INDEX = enumIndexTable(INCOME_SOURCES);
export const REPAY_MODE_INDEX = enumIndexTable(REPAY_MODES);
export const CLOSE_PERIOD_INDEX = enumIndexTable(CLOSE_PERIODS);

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

export interface CreatePactPayload {
  pactId: bigint;
  invoiceHash: Uint8Array;
  supplier: Uint8Array;
  amount: bigint;
  termDays: number;
  discountBps: number;
  repayBps: number;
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
    encodeU8(args.level),
    encodeU8(args.gradeIndex),
    encodeFixedBytes(args.termsAttestor, 32),
  );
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

export function encodeFreezeLineArgs(reasonCode: number): Uint8Array {
  return encodeU8(reasonCode);
}

export interface UpdateScorePayload {
  newLevel: number;
  onTimePayments: number;
  closedPacts: number;
  historyHash: Uint8Array;
}

export function encodeUpdateScoreArgs(args: UpdateScorePayload): Uint8Array {
  return concatBytes(
    encodeU8(args.newLevel),
    encodeU32(args.onTimePayments),
    encodeU32(args.closedPacts),
    encodeFixedBytes(args.historyHash, 32),
  );
}
