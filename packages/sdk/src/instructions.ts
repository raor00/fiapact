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
  encodeConfirmDeliveryArgs,
  encodeCreateOrderArgs,
  encodeDailyCloseArgs,
  encodeEscrowOrderArgs,
  encodeEvaluatePactArgs,
  encodeExpireOrderArgs,
  encodeFreezeLineArgs,
  encodeMarkShippedArgs,
  encodeOpenDisputeArgs,
  encodeResolveDisputeArgs,
  encodeFundPactArgs,
  encodeInitializeMarketArgs,
  encodeInitializePlatformArgs,
  encodePaySupplierArgs,
  encodeRecordOffchainSaleArgs,
  encodeRegisterFunderArgs,
  encodeRegisterMerchantArgs,
  encodeRegisterSupplierArgs,
  encodeRepaySplitArgs,
  encodeSetSupplierStatusArgs,
  BORROWER_KIND_INDEX,
  CLOSE_PERIOD_INDEX,
  DISPUTE_REASON_INDEX,
  FREEZE_ACTION_INDEX,
  GRADE_INDEX,
  INCOME_SOURCE_INDEX,
  LISTING_UNIT_INDEX,
  PURPOSE_KIND_INDEX,
  REPAY_MODE_INDEX,
  SALE_METHOD_INDEX,
  SUPPLIER_CATEGORY_INDEX,
  SUPPLIER_STATUS_INDEX,
  VERIFICATION_KIND_INDEX,
  encodeCreateListingArgs,
} from "./args";
import type { RepaySplitPayload } from "./args";
import {
  configPda,
  dailyClosePda,
  funderProfilePda,
  inventoryPositionPda,
  listingPda,
  marketConfigPda,
  merchantProfilePda,
  orderAuthorityPda,
  orderVaultPda,
  pactEscrowPda,
  pactPda,
  pactVaultPda,
  purchaseOrderPda,
  saleReceiptPda,
  supplierProfilePda,
  vaultAuthorityPda,
} from "./pdas";
import { instructionDiscriminator } from "./discriminator";
import { concatBytes } from "./borsh";
import type {
  BorrowerKind,
  ClosePeriod,
  DisputeReason,
  FreezeAction,
  Grade,
  IncomeSource,
  ListingUnit,
  PurposeKind,
  RepayMode,
  SaleMethod,
  SupplierCategory,
  SupplierStatus,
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
  initializeMarket: "initialize_market",
  registerSupplier: "register_supplier",
  setSupplierStatus: "set_supplier_status",
  createListing: "create_listing",
  registerMerchant: "register_merchant",
  registerFunder: "register_funder",
  createPact: "create_pact",
  confirmTerms: "confirm_terms",
  fundPact: "fund_pact",
  paySupplier: "pay_supplier",
  repaySplit: "repay_split",
  recordOffchainSale: "record_offchain_sale",
  dailyClose: "daily_close",
  evaluatePact: "evaluate_pact",
  createOrder: "create_order",
  escrowOrder: "escrow_order",
  markShipped: "mark_shipped",
  confirmDelivery: "confirm_delivery",
  openDispute: "open_dispute",
  resolveDispute: "resolve_dispute",
  expireOrder: "expire_order",
  freezeLine: "freeze_line",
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

export interface InitializeMarketOptions {
  /** Must equal `Config.authority`; the only signer and the fee payer. */
  authority: PublicKey;
  /** Default time a supplier has to ship after escrow. Design value TBD. */
  shipWindowSecs: bigint;
  /** Time the borrower has to confirm or dispute after `mark_shipped`. TBD. */
  confirmWindowSecs: bigint;
  /** Time after shipping in which a dispute may be opened. TBD. */
  disputeWindowSecs: bigint;
  /** Lines per purchase order, 1..=4 (`MAX_ORDER_LINES`). */
  maxOrderLines: number;
}

/**
 * initialize_market — creates the `MarketConfig` PDA once per deployment.
 *
 * Committed by the core lane (G11). Account order from `InitializeMarket` in
 * `lib.rs`: config, authority, market_config, system_program. `MarketConfig` stores
 * no authority of its own; the program compares `authority` with `Config.authority`.
 */
export function initializeMarket(
  ctx: ProgramContext,
  options: InitializeMarketOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [marketConfig] = marketConfigPda(ctx.programId);
  return build(
    ctx,
    INSTRUCTION_NAMES.initializeMarket,
    encodeInitializeMarketArgs({
      shipWindowSecs: options.shipWindowSecs,
      confirmWindowSecs: options.confirmWindowSecs,
      disputeWindowSecs: options.disputeWindowSecs,
      maxOrderLines: options.maxOrderLines,
    }),
    [
      meta(config, false, false),
      meta(options.authority, true, true),
      meta(marketConfig, false, true),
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

/**
 * register_merchant — issues the v4 borrower attestation and profile.
 *
 * `Score` is retired (spec 003 execution review §3.1), so the instruction no longer
 * carries a score account: `MerchantProfile` is the single source of truth.
 */
export function registerMerchant(
  ctx: ProgramContext,
  options: RegisterMerchantOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [merchantProfile] = merchantProfilePda(
    ctx.programId,
    options.merchantOwner,
  );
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
      systemProgram(),
    ],
  );
}

export interface RegisterSupplierOptions {
  /** Must equal `Config.compliance_authority`; pays for the profile. */
  attestor: PublicKey;
  /** Supplier's signing wallet and the `["supplier", owner]` seed. */
  supplierOwner: PublicKey;
  /** Supplier's token account on `Config.usdcMint`: the only release target. */
  settlement: PublicKey;
  /** SHA-256 of the KYB file, salted. No PII. */
  verificationHash: Uint8Array;
  /** SHA-256 of the sanctions / PEP / wallet screening record. */
  screeningHash: Uint8Array;
  category: SupplierCategory;
  expiresAt: bigint;
}

/**
 * register_supplier — issues the supplier KYB attestation (G12, F-04).
 *
 * Account order from `RegisterSupplier` in `lib.rs`: config, attestor,
 * supplier_profile, settlement, token_program, system_program. The program sets
 * `status = Active`, `kyb_attested = true` and every counter to zero, and stores the
 * settlement account read from the account, not from the arguments.
 */
export function registerSupplier(
  ctx: ProgramContext,
  options: RegisterSupplierOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [supplierProfile] = supplierProfilePda(
    ctx.programId,
    options.supplierOwner,
  );
  return build(
    ctx,
    INSTRUCTION_NAMES.registerSupplier,
    encodeRegisterSupplierArgs({
      supplierOwner: options.supplierOwner.toBytes(),
      verificationHash: options.verificationHash,
      screeningHash: options.screeningHash,
      categoryIndex: SUPPLIER_CATEGORY_INDEX[options.category],
      expiresAt: options.expiresAt,
    }),
    [
      meta(config, false, false),
      meta(options.attestor, true, true),
      meta(supplierProfile, false, true),
      meta(options.settlement, false, false),
      tokenProgram(),
      systemProgram(),
    ],
  );
}

export interface SetSupplierStatusOptions {
  /** `Config.compliance_authority`: the only account allowed to change a status. */
  attestor: PublicKey;
  supplierOwner: PublicKey;
  status: SupplierStatus;
  reasonCode: number;
}

/**
 * set_supplier_status — compliance freezes or offboards a supplier (G12).
 *
 * Account order from `SetSupplierStatus` in `lib.rs`: config, attestor,
 * supplier_profile. The program emits the previous status in its event only.
 */
export function setSupplierStatus(
  ctx: ProgramContext,
  options: SetSupplierStatusOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [supplierProfile] = supplierProfilePda(
    ctx.programId,
    options.supplierOwner,
  );
  return build(
    ctx,
    INSTRUCTION_NAMES.setSupplierStatus,
    encodeSetSupplierStatusArgs({
      statusIndex: SUPPLIER_STATUS_INDEX[options.status],
      reasonCode: options.reasonCode,
    }),
    [
      meta(config, false, false),
      meta(options.attestor, true, false),
      meta(supplierProfile, false, true),
    ],
  );
}

export interface CreateListingOptions {
  /** Must equal `SupplierProfile.owner`; pays for the listing account. */
  supplierOwner: PublicKey;
  /**
   * `SupplierProfile.listingCount` at creation time. The caller reads the profile
   * (this builder is pure and has no `Connection`) and passes the index, which is
   * also the listing PDA seed.
   */
  listingIndex: number;
  /** Short public ASCII code, `[u8; 16]`. */
  skuCode: Uint8Array;
  titleHash: Uint8Array;
  unit: ListingUnit;
  unitPrice: bigint;
  qtyAvailable: number;
  minOrderQty: number;
  leadTimeHours: number;
}

/**
 * create_listing — publishes one SKU for a verified supplier (G13).
 *
 * Account order from `CreateListing` in `lib.rs`: config, supplier,
 * supplier_profile, listing, system_program. The program requires an attested,
 * unexpired and `Active` supplier, and starts the listing `active` at version 0.
 */
export function createListing(
  ctx: ProgramContext,
  options: CreateListingOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [supplierProfile] = supplierProfilePda(
    ctx.programId,
    options.supplierOwner,
  );
  const [listing] = listingPda(
    ctx.programId,
    options.supplierOwner,
    options.listingIndex,
  );
  return build(
    ctx,
    INSTRUCTION_NAMES.createListing,
    encodeCreateListingArgs({
      skuCode: options.skuCode,
      titleHash: options.titleHash,
      unitIndex: LISTING_UNIT_INDEX[options.unit],
      unitPrice: options.unitPrice,
      qtyAvailable: options.qtyAvailable,
      minOrderQty: options.minOrderQty,
      leadTimeHours: options.leadTimeHours,
    }),
    [
      meta(config, false, false),
      meta(options.supplierOwner, true, true),
      meta(supplierProfile, false, true),
      meta(listing, false, true),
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
  /** What the Pact is for (WU-1d). A catalog Pact is linked later by `create_order`. */
  purposeKind: PurposeKind;
  /** 0 unless the borrower repays in fixed installments. */
  installmentAmount: bigint;
  /** 0 unless the borrower repays in fixed installments. */
  installmentEveryDays: number;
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
      purposeKindIndex: PURPOSE_KIND_INDEX[options.purposeKind],
      installmentAmount: options.installmentAmount,
      installmentEveryDays: options.installmentEveryDays,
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

export interface EvaluatePactOptions {
  /** Permissionless crank: any wallet may pay for the evaluation. */
  caller: PublicKey;
  /** The borrower profile the deterministic level rules are written to. */
  merchant: PublicKey;
  pact: PublicKey;
  /**
   * The open `DailyClose` to audit, when the caller has one. The program marks it
   * `Overdue`, sets `pact.has_late_close`, freezes the Pact and the line when the
   * close is still open past its Caracas day end. Absent, `evaluate_pact` only
   * scores a terminal Pact.
   */
  dailyClose?: PublicKey;
  /**
   * The order of a catalog Pact, when the caller has one. Without it a catalog Pact
   * can never level up: the program fails closed (spec review §3.2).
   */
  purchaseOrder?: PublicKey;
}

/**
 * evaluate_pact — WU-1c, deterministic and idempotent.
 *
 * Account order from `EvaluatePact` in `lib.rs`: config, merchant_profile, pact,
 * optional daily_close, optional purchase_order. No signers: the caller only pays
 * the fee, and the outcome depends on chain state alone. Optional accounts use
 * Anchor's convention, so an absent one is passed as the program id.
 */
export function evaluatePact(
  ctx: ProgramContext,
  options: EvaluatePactOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [merchantProfile] = merchantProfilePda(ctx.programId, options.merchant);
  const optionalDailyClose = options.dailyClose ?? ctx.programId;
  const optionalOrder = options.purchaseOrder ?? ctx.programId;
  return build(
    ctx,
    INSTRUCTION_NAMES.evaluatePact,
    encodeEvaluatePactArgs(),
    [
      meta(config, false, false),
      meta(merchantProfile, false, true),
      meta(options.pact, false, true),
      meta(optionalDailyClose, false, Boolean(options.dailyClose)),
      meta(optionalOrder, false, Boolean(options.purchaseOrder)),
    ],
  );
}

export interface FreezeLineOptions {
  /** Must equal `Config.compliance_authority`. */
  authority: PublicKey;
  merchant: PublicKey;
  /** `freeze`, `release` or `writeOff` (spec 003 execution review §3.3). */
  action: FreezeAction;
  reasonCode: number;
  /** Optional active Pact. When absent the line is frozen on its own. */
  pact?: PublicKey;
}

/**
 * freeze_line — the officer freezes, releases or writes off a line, and optionally
 * one active Pact.
 */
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
    encodeFreezeLineArgs(
      FREEZE_ACTION_INDEX[options.action],
      options.reasonCode,
    ),
    [
      meta(config, false, false),
      meta(options.authority, true, false),
      meta(merchantProfile, false, true),
      meta(optionalPact, false, Boolean(options.pact)),
    ],
  );
}

// ---------------------------------------------------------------------------
// v5 catalog order instructions (WU-2). Account order and flags are the IDL's,
// cross-checked with the `#[derive(Accounts)]` structs in `lib.rs`.
//
// Money path, for the reviewer:
//   create_order     reserves listing qty, moves nothing
//   escrow_order     pact_vault -> order_vault, `total`
//   mark_shipped     records a hash and the confirm deadline, moves nothing
//   confirm_delivery order_vault -> supplier_settlement, all of it
//   open_dispute     records the reason and evidence, moves nothing, stops the clock
//   resolve_dispute  order_vault -> supplier settlement (10000) or -> source vault
//                    and the Pact vault (0), all-or-nothing
//   expire_order     same two destinations, decided by the ship/confirm windows
// ---------------------------------------------------------------------------

export interface CreateOrderOptions {
  /** `MerchantProfile.owner`: the borrower signs and pays. */
  merchant: PublicKey;
  /** `MerchantProfile.po_count`, which is also the `["po", merchant, index]` seed. */
  poIndex: number;
  /** The Draft catalog Pact this order is linked to. */
  pact: PublicKey;
  supplierOwner: PublicKey;
  listing: PublicKey;
  /** Units ordered; the program prices them from the listing version it stores. */
  qty: number;
  usdcMint: PublicKey;
}

/** create_order — opens the single-line order and reserves listing quantity. */
export function createOrder(
  ctx: ProgramContext,
  options: CreateOrderOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [marketConfig] = marketConfigPda(ctx.programId);
  const [merchantProfile] = merchantProfilePda(ctx.programId, options.merchant);
  const [supplierProfile] = supplierProfilePda(
    ctx.programId,
    options.supplierOwner,
  );
  const [purchaseOrder] = purchaseOrderPda(
    ctx.programId,
    options.merchant,
    options.poIndex,
  );
  const [orderVault] = orderVaultPda(ctx.programId, purchaseOrder);
  const [orderAuthority] = orderAuthorityPda(ctx.programId, purchaseOrder);
  return build(
    ctx,
    INSTRUCTION_NAMES.createOrder,
    encodeCreateOrderArgs(options.qty),
    [
      meta(options.merchant, true, true),
      meta(config, false, false),
      meta(marketConfig, false, false),
      meta(merchantProfile, false, true),
      meta(options.pact, false, true),
      meta(supplierProfile, false, false),
      meta(options.listing, false, true),
      meta(purchaseOrder, false, true),
      meta(orderVault, false, true),
      meta(orderAuthority, false, false),
      meta(options.usdcMint, false, false),
      tokenProgram(),
      systemProgram(),
    ],
  );
}

export interface EscrowOrderOptions {
  pact: PublicKey;
  purchaseOrder: PublicKey;
  listing: PublicKey;
  usdcMint: PublicKey;
}

/**
 * escrow_order — moves `PurchaseOrder.total` from the Pact vault into the order vault.
 *
 * Permissionless since 722ef75 (F-01): there is **no signer**, so a funder can bundle
 * `fund_pact` and `escrow_order` in one transaction and a silent borrower can never
 * park funder money in the Pact vault. The vault is moved by its own PDA, which the
 * program signs for.
 */
export function escrowOrder(
  ctx: ProgramContext,
  options: EscrowOrderOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [marketConfig] = marketConfigPda(ctx.programId);
  const [pactVault] = pactVaultPda(ctx.programId, options.pact);
  const [pactVaultAuthority] = vaultAuthorityPda(ctx.programId, options.pact);
  const [orderVault] = orderVaultPda(ctx.programId, options.purchaseOrder);
  const [orderAuthority] = orderAuthorityPda(
    ctx.programId,
    options.purchaseOrder,
  );
  return build(
    ctx,
    INSTRUCTION_NAMES.escrowOrder,
    encodeEscrowOrderArgs(),
    [
      meta(config, false, false),
      meta(marketConfig, false, false),
      meta(options.pact, false, false),
      meta(options.purchaseOrder, false, true),
      meta(options.listing, false, false),
      meta(pactVault, false, true),
      meta(pactVaultAuthority, false, false),
      meta(orderVault, false, true),
      meta(orderAuthority, false, false),
      meta(options.usdcMint, false, false),
      tokenProgram(),
    ],
  );
}

export interface MarkShippedOptions {
  /** `SupplierProfile.owner`: only the supplier may ship. */
  supplierOwner: PublicKey;
  purchaseOrder: PublicKey;
  /** Hash of the shipment evidence; the only proof that reaches the chain. */
  shipmentHash: Uint8Array;
}

/** mark_shipped — starts the confirm window. Moves no tokens. */
export function markShipped(
  ctx: ProgramContext,
  options: MarkShippedOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [marketConfig] = marketConfigPda(ctx.programId);
  return build(
    ctx,
    INSTRUCTION_NAMES.markShipped,
    encodeMarkShippedArgs(options.shipmentHash),
    [
      meta(config, false, false),
      meta(marketConfig, false, false),
      meta(options.supplierOwner, true, false),
      meta(options.purchaseOrder, false, true),
    ],
  );
}

export interface ConfirmDeliveryOptions {
  /** The order borrower: the only account that may confirm. */
  merchant: PublicKey;
  purchaseOrder: PublicKey;
  pact: PublicKey;
  supplierOwner: PublicKey;
  /** `SupplierProfile.settlement`: the only release destination. */
  supplierSettlement: PublicKey;
  listing: PublicKey;
  evidenceHash: Uint8Array;
  usdcMint: PublicKey;
}

/**
 * confirm_delivery — releases the whole order vault to the supplier settlement and
 * marks the order released by confirmation, which is what lets a catalog Pact level up.
 */
export function confirmDelivery(
  ctx: ProgramContext,
  options: ConfirmDeliveryOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [pactEscrow] = pactEscrowPda(ctx.programId, options.pact);
  const [orderVault] = orderVaultPda(ctx.programId, options.purchaseOrder);
  const [orderAuthority] = orderAuthorityPda(
    ctx.programId,
    options.purchaseOrder,
  );
  const [supplierProfile] = supplierProfilePda(
    ctx.programId,
    options.supplierOwner,
  );
  const [inventoryPosition] = inventoryPositionPda(
    ctx.programId,
    options.merchant,
    options.listing,
  );
  return build(
    ctx,
    INSTRUCTION_NAMES.confirmDelivery,
    encodeConfirmDeliveryArgs(options.evidenceHash),
    [
      meta(config, false, false),
      meta(options.merchant, true, true),
      meta(options.purchaseOrder, false, true),
      meta(options.pact, false, true),
      meta(pactEscrow, false, true),
      meta(orderVault, false, true),
      meta(orderAuthority, false, false),
      meta(supplierProfile, false, true),
      meta(options.supplierSettlement, false, true),
      meta(inventoryPosition, false, true),
      meta(options.usdcMint, false, false),
      tokenProgram(),
      systemProgram(),
    ],
  );
}

export interface OpenDisputeOptions {
  /** The order borrower: the only opener (supplier-opened disputes are cut). */
  merchant: PublicKey;
  purchaseOrder: PublicKey;
  supplierOwner: PublicKey;
  reason: DisputeReason;
  evidenceHash: Uint8Array;
}

/** open_dispute — stops the auto-release clock. Moves no tokens. */
export function openDispute(
  ctx: ProgramContext,
  options: OpenDisputeOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [marketConfig] = marketConfigPda(ctx.programId);
  const [merchantProfile] = merchantProfilePda(ctx.programId, options.merchant);
  const [supplierProfile] = supplierProfilePda(
    ctx.programId,
    options.supplierOwner,
  );
  return build(
    ctx,
    INSTRUCTION_NAMES.openDispute,
    encodeOpenDisputeArgs({
      reasonIndex: DISPUTE_REASON_INDEX[options.reason],
      evidenceHash: options.evidenceHash,
    }),
    [
      meta(config, false, false),
      meta(marketConfig, false, false),
      meta(options.merchant, true, true),
      meta(options.purchaseOrder, false, true),
      meta(merchantProfile, false, true),
      meta(supplierProfile, false, true),
    ],
  );
}

export interface ResolveDisputeOptions {
  /** Must equal `Config.compliance_authority`: the human arbiter. */
  authority: PublicKey;
  purchaseOrder: PublicKey;
  merchant: PublicKey;
  supplierOwner: PublicKey;
  listing: PublicKey;
  pact: PublicKey;
  /** `SupplierProfile.settlement`: release destination for `supplierBps = 10000`. */
  supplierSettlement: PublicKey;
  /** The Pact funder, whose token account receives a `supplierBps = 0` refund. */
  funder: PublicKey;
  funderAta: PublicKey;
  /** `0` refunds the funder, `10000` releases to the supplier. Nothing in between. */
  supplierBps: number;
  resolutionHash: Uint8Array;
  usdcMint: PublicKey;
}

/**
 * resolve_dispute — the officer's all-or-nothing award.
 *
 * `supplierBps = 10000` releases the order vault to the supplier settlement;
 * `supplierBps = 0` sends it back through the Pact vault to the funder. A catalog
 * Pact closes `Cancelled` on a refund, so the borrower never owes for goods it did
 * not receive.
 */
export function resolveDispute(
  ctx: ProgramContext,
  options: ResolveDisputeOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [merchantProfile] = merchantProfilePda(ctx.programId, options.merchant);
  const [supplierProfile] = supplierProfilePda(
    ctx.programId,
    options.supplierOwner,
  );
  const [pactEscrow] = pactEscrowPda(ctx.programId, options.pact);
  const [orderVault] = orderVaultPda(ctx.programId, options.purchaseOrder);
  const [orderAuthority] = orderAuthorityPda(
    ctx.programId,
    options.purchaseOrder,
  );
  const [pactVault] = pactVaultPda(ctx.programId, options.pact);
  const [pactVaultAuthority] = vaultAuthorityPda(ctx.programId, options.pact);
  const [inventoryPosition] = inventoryPositionPda(
    ctx.programId,
    options.merchant,
    options.listing,
  );
  return build(
    ctx,
    INSTRUCTION_NAMES.resolveDispute,
    encodeResolveDisputeArgs({
      supplierBps: options.supplierBps,
      resolutionHash: options.resolutionHash,
    }),
    [
      meta(config, false, false),
      meta(options.authority, true, true),
      meta(options.purchaseOrder, false, true),
      meta(merchantProfile, false, true),
      meta(supplierProfile, false, true),
      meta(options.listing, false, true),
      meta(options.pact, false, true),
      meta(pactEscrow, false, true),
      meta(orderVault, false, true),
      meta(orderAuthority, false, false),
      meta(pactVault, false, true),
      meta(pactVaultAuthority, false, false),
      meta(options.supplierSettlement, false, true),
      meta(options.funder, false, false),
      meta(options.funderAta, false, true),
      meta(inventoryPosition, false, true),
      meta(options.usdcMint, false, false),
      tokenProgram(),
      systemProgram(),
    ],
  );
}

export interface ExpireOrderOptions {
  /** Permissionless crank: any wallet may pay to settle an expired order. */
  caller: PublicKey;
  purchaseOrder: PublicKey;
  merchant: PublicKey;
  listing: PublicKey;
  supplierOwner: PublicKey;
  pact: PublicKey;
  supplierSettlement: PublicKey;
  funder: PublicKey;
  funderAta: PublicKey;
  usdcMint: PublicKey;
}

/**
 * expire_order — the deadline decides: past `ship_by` refunds the funder, past
 * `confirm_by` with no dispute releases to the supplier.
 */
export function expireOrder(
  ctx: ProgramContext,
  options: ExpireOrderOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [supplierProfile] = supplierProfilePda(
    ctx.programId,
    options.supplierOwner,
  );
  const [pactEscrow] = pactEscrowPda(ctx.programId, options.pact);
  const [orderVault] = orderVaultPda(ctx.programId, options.purchaseOrder);
  const [orderAuthority] = orderAuthorityPda(
    ctx.programId,
    options.purchaseOrder,
  );
  const [pactVault] = pactVaultPda(ctx.programId, options.pact);
  const [pactVaultAuthority] = vaultAuthorityPda(ctx.programId, options.pact);
  const [inventoryPosition] = inventoryPositionPda(
    ctx.programId,
    options.merchant,
    options.listing,
  );
  return build(
    ctx,
    INSTRUCTION_NAMES.expireOrder,
    encodeExpireOrderArgs(),
    [
      meta(config, false, false),
      meta(options.caller, true, true),
      meta(options.purchaseOrder, false, true),
      meta(options.listing, false, true),
      meta(supplierProfile, false, true),
      meta(options.pact, false, true),
      meta(pactEscrow, false, true),
      meta(orderVault, false, true),
      meta(orderAuthority, false, false),
      meta(pactVault, false, true),
      meta(pactVaultAuthority, false, false),
      meta(options.supplierSettlement, false, true),
      meta(options.funder, false, false),
      meta(options.funderAta, false, true),
      meta(inventoryPosition, false, true),
      meta(options.usdcMint, false, false),
      tokenProgram(),
      systemProgram(),
    ],
  );
}
