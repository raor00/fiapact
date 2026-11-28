/**
 * Fiapact SDK — instruction builders.
 *
 * One builder per program instruction, with the account order copied from
 * `programs/fiapact/src/lib.rs`. Two deliberate choices:
 *
 * 1. Account metas are built explicitly instead of being resolved from an IDL.
 *    Anchor's resolution needs a generated IDL, and there is none in this repo
 *    (no `anchor build` has run). Explicit metas also keep signer/read-only flags
 *    reviewable next to the program.
 * 2. Instruction data is `sha256("global:<name>")[0..8] || borsh(args)`, assembled
 *    by `args.ts`. No IDL, no code generation, no new dependency.
 *
 * The discriminator preimage is the **snake_case Rust handler name**, not the
 * camelCase name the generated IDL exposes. anchor-syn 0.30.1 builds the on-chain
 * constant as `sighash("global", ix.raw_method.sig.ident.to_string())`
 * (`codegen/program/instruction.rs`) and dispatch matches on that constant
 * (`codegen/program/dispatch.rs`); the camelCase form only names the generated
 * `instruction::<Camel>` struct. So `create_pact` is `sha256("global:create_pact")`,
 * and hashing `global:createPact` would make the program answer
 * `InstructionFallbackNotFound`.
 *
 * `packages/sdk/scripts/check-discriminators.mjs` fails the build (or the review)
 * if these names ever drift from the program's own `pub fn` names.
 *
 * DEVNET ONLY. A wrong RPC or a wrong mint is a defect, not a workaround.
 */

import { PublicKey, SystemProgram, TransactionInstruction } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import type { AccountMeta } from "@solana/web3.js";

import {
  encodeConfirmTermsArgs,
  encodeCreatePactArgs,
  encodeDailyCloseArgs,
  encodeFreezeLineArgs,
  encodeFundPactArgs,
  encodeInitializePlatformArgs,
  encodePaySupplierArgs,
  encodeRecordOffchainSaleArgs,
  encodeRegisterFunderArgs,
  encodeRegisterMerchantArgs,
  encodeRepaySplitArgs,
  encodeUpdateScoreArgs,
  BORROWER_KIND_INDEX,
  CLOSE_PERIOD_INDEX,
  GRADE_INDEX,
  INCOME_SOURCE_INDEX,
  REPAY_MODE_INDEX,
  SALE_METHOD_INDEX,
  VERIFICATION_KIND_INDEX,
} from "./args";
import type { RepaySplitPayload } from "./args";
import {
  configPda,
  dailyClosePda,
  funderProfilePda,
  merchantProfilePda,
  pactEscrowPda,
  pactPda,
  pactVaultPda,
  saleReceiptPda,
  scorePda,
  vaultAuthorityPda,
} from "./pdas";
import { instructionDiscriminator } from "./discriminator";
import { concatBytes } from "./borsh";
import type {
  BorrowerKind,
  ClosePeriod,
  Grade,
  IncomeSource,
  RepayMode,
  SaleMethod,
  VerificationKind,
} from "./types";

/**
 * Builder key -> discriminator preimage. Every value is the exact snake_case
 * identifier of the handler in `programs/fiapact/src/lib.rs`, because that is what
 * Anchor hashes. Never camelCase these: `global:createPact` is a different digest
 * that the program does not dispatch.
 */
export const INSTRUCTION_NAMES = {
  initializePlatform: "initialize_platform",
  registerMerchant: "register_merchant",
  registerFunder: "register_funder",
  createPact: "create_pact",
  confirmTerms: "confirm_terms",
  fundPact: "fund_pact",
  paySupplier: "pay_supplier",
  repaySplit: "repay_split",
  recordOffchainSale: "record_offchain_sale",
  dailyClose: "daily_close",
  freezeLine: "freeze_line",
  updateScore: "update_score",
} as const;

export interface ProgramContext {
  programId: PublicKey;
  /** Unused while building; the caller sends through its own provider. */
  connection?: unknown;
}

// @solana/web3.js 1.x `AccountMeta` is { pubkey, isSigner, isWritable }; the
// `publicKey` spelling belongs to the message/JSON shape, not to instruction keys.
const meta = (
  pubkey: PublicKey,
  isSigner: boolean,
  isWritable: boolean,
): AccountMeta => ({ pubkey, isSigner, isWritable });

async function build(
  ctx: ProgramContext,
  name: string,
  payload: Uint8Array,
  keys: AccountMeta[],
): Promise<TransactionInstruction> {
  const discriminator = await instructionDiscriminator(name);
  return new TransactionInstruction({
    programId: ctx.programId,
    keys,
    data: Buffer.from(concatBytes(discriminator, payload)),
  });
}

const systemProgram = () => meta(SystemProgram.programId, false, false);
const tokenProgram = () => meta(TOKEN_PROGRAM_ID, false, false);

export interface InitializePlatformOptions {
  authority: PublicKey;
  complianceAuthority: PublicKey;
  usdcMint: PublicKey;
  globalPactCap: bigint;
  platformFeeBps: number;
  /** Six per-Pact limits by level (spec 002 §7.2); index 0 stays zero. */
  levelLimits: readonly bigint[];
}

/** initialize_platform — creates `Config` once per deployment. */
export function initializePlatform(
  ctx: ProgramContext,
  options: InitializePlatformOptions,
): Promise<TransactionInstruction> {
  const config = configPda(ctx.programId)[0];
  return build(
    ctx,
    INSTRUCTION_NAMES.initializePlatform,
    encodeInitializePlatformArgs({
      complianceAuthority: options.complianceAuthority.toBytes(),
      usdcMint: options.usdcMint.toBytes(),
      globalPactCap: options.globalPactCap,
      platformFeeBps: options.platformFeeBps,
      levelLimits: options.levelLimits,
    }),
    [
      meta(options.authority, true, true),
      meta(config, false, true),
      systemProgram(),
    ],
  );
}

export interface RegisterMerchantOptions {
  /** Must equal `Config.compliance_authority` and pays for the accounts. */
  attestor: PublicKey;
  merchantOwner: PublicKey;
  /** Who the borrower is (spec 002 §2). */
  kind: BorrowerKind;
  verification: VerificationKind;
  incomeSource: IncomeSource;
  repayMode: RepayMode;
  /** Ignored by the program when `repayMode` is `fixedInstallments`. */
  closePeriod: ClosePeriod;
  /** SHA-256 of the KYC **or** KYB file, salted. */
  verificationHash: Uint8Array;
  /** Attested incoming volume over the review window, USDC base units. */
  attestedIncome: bigint;
  tier: number;
  expiresAt: bigint;
}

/** register_merchant — issues the v4 borrower attestation, profile and score. */
export function registerMerchant(
  ctx: ProgramContext,
  options: RegisterMerchantOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [merchantProfile] = merchantProfilePda(
    ctx.programId,
    options.merchantOwner,
  );
  const [score] = scorePda(ctx.programId, options.merchantOwner);
  return build(
    ctx,
    INSTRUCTION_NAMES.registerMerchant,
    encodeRegisterMerchantArgs({
      merchantOwner: options.merchantOwner.toBytes(),
      kindIndex: BORROWER_KIND_INDEX[options.kind],
      verificationIndex: VERIFICATION_KIND_INDEX[options.verification],
      incomeSourceIndex: INCOME_SOURCE_INDEX[options.incomeSource],
      repayModeIndex: REPAY_MODE_INDEX[options.repayMode],
      closePeriodIndex: CLOSE_PERIOD_INDEX[options.closePeriod],
      verificationHash: options.verificationHash,
      attestedIncome: options.attestedIncome,
      tier: options.tier,
      expiresAt: options.expiresAt,
    }),
    [
      meta(config, false, false),
      meta(options.attestor, true, true),
      meta(merchantProfile, false, true),
      meta(score, false, true),
      systemProgram(),
    ],
  );
}

export interface RegisterFunderOptions {
  /** Must equal `Config.compliance_authority` and pays for the account. */
  attestor: PublicKey;
  funderOwner: PublicKey;
  kycHash: Uint8Array;
  screeningHash: Uint8Array;
  tier: number;
  sanctioned: boolean;
  limitPerPact: bigint;
  screenedAt: bigint;
  expiresAt: bigint;
}

/** register_funder — issues the KYC/AML attestation. */
export function registerFunder(
  ctx: ProgramContext,
  options: RegisterFunderOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [funderProfile] = funderProfilePda(ctx.programId, options.funderOwner);
  return build(
    ctx,
    INSTRUCTION_NAMES.registerFunder,
    encodeRegisterFunderArgs({
      funderOwner: options.funderOwner.toBytes(),
      kycHash: options.kycHash,
      screeningHash: options.screeningHash,
      tier: options.tier,
      sanctioned: options.sanctioned,
      limitPerPact: options.limitPerPact,
      screenedAt: options.screenedAt,
      expiresAt: options.expiresAt,
    }),
    [
      meta(config, false, false),
      meta(options.attestor, true, true),
      meta(funderProfile, false, true),
      systemProgram(),
    ],
  );
}

export interface CreatePactOptions {
  merchant: PublicKey;
  pactId: bigint;
  invoiceHash: Uint8Array;
  supplier: PublicKey;
  amount: bigint;
  termDays: number;
  discountBps: number;
  repayBps: number;
  level: number;
  grade: Grade;
  termsAttestor: PublicKey;
  usdcMint: PublicKey;
}

/** create_pact — creates the Pact, its escrow record and its token vault. */
export function createPact(
  ctx: ProgramContext,
  options: CreatePactOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [merchantProfile] = merchantProfilePda(
    ctx.programId,
    options.merchant,
  );
  const [pact] = pactPda(ctx.programId, options.merchant, options.pactId);
  const [pactEscrow] = pactEscrowPda(ctx.programId, pact);
  const [vault] = pactVaultPda(ctx.programId, pact);
  const [vaultAuthority] = vaultAuthorityPda(ctx.programId, pact);
  return build(
    ctx,
    INSTRUCTION_NAMES.createPact,
    encodeCreatePactArgs({
      pactId: options.pactId,
      invoiceHash: options.invoiceHash,
      supplier: options.supplier.toBytes(),
      amount: options.amount,
      termDays: options.termDays,
      discountBps: options.discountBps,
      repayBps: options.repayBps,
      level: options.level,
      gradeIndex: GRADE_INDEX[options.grade],
      termsAttestor: options.termsAttestor.toBytes(),
    }),
    [
      meta(options.merchant, true, true),
      meta(config, false, false),
      meta(merchantProfile, false, false),
      meta(pact, false, true),
      meta(pactEscrow, false, true),
      meta(vault, false, true),
      meta(vaultAuthority, false, false),
      meta(options.usdcMint, false, false),
      tokenProgram(),
      systemProgram(),
    ],
  );
}

export interface ConfirmTermsOptions {
  /** The Pact's terms attestor; for the pilot, `Config.compliance_authority`. */
  attestor: PublicKey;
  pact: PublicKey;
}

/** confirm_terms — the human Draft -> Listed step. */
export function confirmTerms(
  ctx: ProgramContext,
  options: ConfirmTermsOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  return build(
    ctx,
    INSTRUCTION_NAMES.confirmTerms,
    encodeConfirmTermsArgs(),
    [
      meta(config, false, false),
      meta(options.pact, false, true),
      meta(options.attestor, true, false),
    ],
  );
}

export interface FundPactOptions {
  funder: PublicKey;
  pact: PublicKey;
  /** Funder's USDC account; must be owned by `funder` on `Config.usdc_mint`. */
  funderAta: PublicKey;
  usdcMint: PublicKey;
  /** Must equal `Pact.amount`: this build is full funding only. */
  amount: bigint;
}

/** fund_pact — transfers the full principal into the Pact vault. */
export function fundPact(
  ctx: ProgramContext,
  options: FundPactOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [funderProfile] = funderProfilePda(ctx.programId, options.funder);
  const [pactEscrow] = pactEscrowPda(ctx.programId, options.pact);
  const [vault] = pactVaultPda(ctx.programId, options.pact);
  const [vaultAuthority] = vaultAuthorityPda(ctx.programId, options.pact);
  return build(
    ctx,
    INSTRUCTION_NAMES.fundPact,
    encodeFundPactArgs(options.amount),
    [
      meta(options.funder, true, true),
      meta(config, false, false),
      meta(funderProfile, false, false),
      meta(options.pact, false, true),
      meta(pactEscrow, false, true),
      meta(options.funderAta, false, true),
      meta(vault, false, true),
      meta(vaultAuthority, false, false),
      meta(options.usdcMint, false, false),
      tokenProgram(),
      systemProgram(),
    ],
  );
}

export interface PaySupplierOptions {
  /** The Pact funder, or `Config.authority` as a fallback operator. */
  caller: PublicKey;
  pact: PublicKey;
  /** Must equal `Pact.supplier`; the program rejects anything else. */
  supplier: PublicKey;
  /** Supplier USDC account, owned by `supplier`. */
  supplierAta: PublicKey;
  usdcMint: PublicKey;
}

/** pay_supplier — pays exactly `Pact.amount` from the vault to the supplier. */
export function paySupplier(
  ctx: ProgramContext,
  options: PaySupplierOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [pactEscrow] = pactEscrowPda(ctx.programId, options.pact);
  const [vault] = pactVaultPda(ctx.programId, options.pact);
  const [vaultAuthority] = vaultAuthorityPda(ctx.programId, options.pact);
  return build(
    ctx,
    INSTRUCTION_NAMES.paySupplier,
    encodePaySupplierArgs(),
    [
      meta(config, false, false),
      meta(options.pact, false, true),
      meta(options.caller, true, false),
      meta(pactEscrow, false, true),
      meta(vault, false, true),
      meta(options.supplier, false, false),
      meta(options.supplierAta, false, true),
      meta(vaultAuthority, false, false),
      meta(options.usdcMint, false, false),
      tokenProgram(),
    ],
  );
}

export interface RepaySplitOptions {
  payer: PublicKey;
  pact: PublicKey;
  nonce: bigint;
  amount: bigint;
  /** Payer's USDC account, owned by `payer`. */
  payerAta: PublicKey;
  /** Must equal `Pact.funder`. */
  funder: PublicKey;
  funderAta: PublicKey;
  /** Must equal `Pact.merchant`. */
  merchant: PublicKey;
  merchantAta: PublicKey;
  /** Must equal `Config.authority`. */
  feeAuthority: PublicKey;
  feeVault: PublicKey;
  usdcMint: PublicKey;
}

/** repay_split — rail A: one sale split atomically in a single transaction. */
export function repaySplit(
  ctx: ProgramContext,
  options: RepaySplitOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [pactEscrow] = pactEscrowPda(ctx.programId, options.pact);
  const [saleReceipt] = saleReceiptPda(
    ctx.programId,
    options.pact,
    options.nonce,
  );
  const payload: RepaySplitPayload = {
    nonce: options.nonce,
    amount: options.amount,
  };
  return build(
    ctx,
    INSTRUCTION_NAMES.repaySplit,
    encodeRepaySplitArgs(payload),
    [
      meta(options.payer, true, true),
      meta(config, false, false),
      meta(options.pact, false, true),
      meta(pactEscrow, false, true),
      meta(saleReceipt, false, true),
      meta(options.payerAta, false, true),
      meta(options.funder, false, false),
      meta(options.funderAta, false, true),
      meta(options.merchant, false, false),
      meta(options.merchantAta, false, true),
      meta(options.feeAuthority, false, false),
      meta(options.feeVault, false, true),
      meta(options.usdcMint, false, false),
      tokenProgram(),
      systemProgram(),
    ],
  );
}

export interface RecordOffchainSaleOptions {
  /** Must equal `Pact.merchant`; also pays for the close and receipt accounts. */
  merchant: PublicKey;
  pact: PublicKey;
  nonce: bigint;
  amount: bigint;
  /**
   * The open period this entry belongs to, in Caracas: today for a daily close or
   * the Monday that opens the week for a weekly one. Use
   * `caracasPeriodDate(now, profile.closePeriod)`; the program reads the same rule
   * from `MerchantProfile.close_period` and rejects any other date.
   */
  closeDate: number;
  /** Pago Movil, cash or an incoming bank transfer. */
  method: Exclude<SaleMethod, "solanaPay">;
}

/**
 * record_offchain_sale — rail B booking; moves no tokens.
 *
 * Account order from `RecordOffchainSale` in `lib.rs`: the borrower profile sits
 * after `merchant`, because the program reads its close period to pick the open
 * period (daily today, weekly the Monday that opens it).
 */
export function recordOffchainSale(
  ctx: ProgramContext,
  options: RecordOffchainSaleOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [merchantProfile] = merchantProfilePda(ctx.programId, options.merchant);
  const [pactEscrow] = pactEscrowPda(ctx.programId, options.pact);
  const [dailyClose] = dailyClosePda(
    ctx.programId,
    options.pact,
    options.closeDate,
  );
  const [saleReceipt] = saleReceiptPda(
    ctx.programId,
    options.pact,
    options.nonce,
  );
  return build(
    ctx,
    INSTRUCTION_NAMES.recordOffchainSale,
    encodeRecordOffchainSaleArgs({
      nonce: options.nonce,
      amount: options.amount,
      closeDate: options.closeDate,
      methodIndex: SALE_METHOD_INDEX[options.method],
    }),
    [
      meta(config, false, false),
      meta(options.pact, false, true),
      meta(options.merchant, true, true),
      meta(merchantProfile, false, false),
      meta(pactEscrow, false, true),
      meta(dailyClose, false, true),
      meta(saleReceipt, false, true),
      systemProgram(),
    ],
  );
}

export interface DailyCloseOptions {
  /** Must equal `Pact.merchant`. */
  merchant: PublicKey;
  pact: PublicKey;
  /** Caracas business date of the close to settle. */
  closeDate: number;
  /** Merchant USDC account, owned by `merchant`. */
  merchantAta: PublicKey;
  /** Must equal `Pact.funder`. */
  funder: PublicKey;
  funderAta: PublicKey;
  /** Must equal `Config.authority`. */
  feeAuthority: PublicKey;
  feeVault: PublicKey;
  usdcMint: PublicKey;
}

/** daily_close — settles exactly what rail B reserved; no amount argument. */
export function dailyClose(
  ctx: ProgramContext,
  options: DailyCloseOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [pactEscrow] = pactEscrowPda(ctx.programId, options.pact);
  const [dailyCloseAccount] = dailyClosePda(
    ctx.programId,
    options.pact,
    options.closeDate,
  );
  return build(
    ctx,
    INSTRUCTION_NAMES.dailyClose,
    encodeDailyCloseArgs(options.closeDate),
    [
      meta(config, false, false),
      meta(options.pact, false, true),
      meta(options.merchant, true, true),
      meta(pactEscrow, false, true),
      meta(dailyCloseAccount, false, true),
      meta(options.merchantAta, false, true),
      meta(options.funder, false, false),
      meta(options.funderAta, false, true),
      meta(options.feeAuthority, false, false),
      meta(options.feeVault, false, true),
      meta(options.usdcMint, false, false),
      tokenProgram(),
    ],
  );
}

export interface FreezeLineOptions {
  /** Must equal `Config.compliance_authority`. */
  authority: PublicKey;
  merchant: PublicKey;
  reasonCode: number;
  /** Optional active Pact. When absent the line is frozen on its own. */
  pact?: PublicKey;
}

/** freeze_line — officer freezes the line, and optionally one active Pact. */
export function freezeLine(
  ctx: ProgramContext,
  options: FreezeLineOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [merchantProfile] = merchantProfilePda(ctx.programId, options.merchant);
  // Anchor's optional-account convention: the program id means "no account".
  const optionalPact = options.pact ?? ctx.programId;
  return build(
    ctx,
    INSTRUCTION_NAMES.freezeLine,
    encodeFreezeLineArgs(options.reasonCode),
    [
      meta(config, false, false),
      meta(options.authority, true, false),
      meta(merchantProfile, false, true),
      meta(optionalPact, false, Boolean(options.pact)),
    ],
  );
}

export interface UpdateScoreOptions {
  /** Must equal `MerchantProfile.attestor`. */
  attestor: PublicKey;
  merchant: PublicKey;
  newLevel: number;
  onTimePayments: number;
  closedPacts: number;
  historyHash: Uint8Array;
}

/** update_score — attestor writes the score; a frozen line cannot be raised. */
export function updateScore(
  ctx: ProgramContext,
  options: UpdateScoreOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [merchantProfile] = merchantProfilePda(ctx.programId, options.merchant);
  const [score] = scorePda(ctx.programId, options.merchant);
  return build(
    ctx,
    INSTRUCTION_NAMES.updateScore,
    encodeUpdateScoreArgs({
      newLevel: options.newLevel,
      onTimePayments: options.onTimePayments,
      closedPacts: options.closedPacts,
      historyHash: options.historyHash,
    }),
    [
      meta(config, false, false),
      meta(merchantProfile, false, true),
      meta(options.attestor, true, false),
      meta(score, false, true),
      meta(options.merchant, false, false),
    ],
  );
}
