/**
 * Fiapact SDK — v4/v5 instruction builders (spec 002 §4, spec 003 §7).
 *
 * PROVISIONAL, EVERY BUILDER IN THIS FILE.
 *
 * `programs/fiapact/src/lib.rs` declares the twelve v3 handlers plus
 * `initialize_market` (G11), which is promoted: it lives in `instructions.ts` with
 * its committed account order. The remaining instruction names and payloads below
 * come from the specs, and the
 * account lists are derived from the seed tables in spec 003 §5 plus the money
 * path in §6. No compiler has checked either yet, so:
 *
 *   - the discriminator preimages are the snake_case names the specs use, which is
 *     what Anchor will hash once the handlers exist;
 *   - the account ORDER below is this file's reading of the spec. Confirm it
 *     against each `#[derive(Accounts)]` struct before signing anything;
 *   - `check-discriminators.mjs` treats these names as *pending*: it fails if a
 *     name here stops being pending while still missing from `INSTRUCTION_NAMES`,
 *     so the moment the core lane lands a handler, the v3 map must adopt it.
 *
 * Nothing here replaces a grounded builder. `instructions.ts` keeps the grounded set,
 * and a v3 client that never imports this module is unaffected.
 */

import { PublicKey, SystemProgram, TransactionInstruction } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import type { AccountMeta } from "@solana/web3.js";

import { concatBytes } from "./borsh";
import { instructionDiscriminator } from "./discriminator";
import {
  encodeAgentPlaceOrderArgs,
  encodeCancelOrderArgs,
  encodeFundRestockReserveArgs,
  encodeInitReputationMintArgs,
  encodePayInstallmentArgs,
  encodeRecordSkuSaleArgs,
  encodeRevokeRestockPolicyArgs,
  encodeSetAgentsPausedArgs,
  encodeSetRestockPolicyArgs,
  encodeUpdateListingArgs,
  encodeWithdrawReserveArgs,
} from "./market-args";
import type { PolicyLinePayload } from "./market-args";
import { configPda } from "./pdas";
import {
  inventoryPositionPda,
  listingPda,
  marketConfigPda,
  orderAuthorityPda,
  orderVaultPda,
  purchaseOrderPda,
  restockAuthorityPda,
  restockPolicyPda,
  pointsAuthorityPda,
  restockVaultPda,
  supplierProfilePda,
} from "./market-pdas";
import {
  merchantProfilePda,
  pactEscrowPda,
  pactPda,
  pactVaultPda,
  vaultAuthorityPda,
} from "./pdas";
import type { DisputeReason } from "./market-types";

/**
 * Builder key -> discriminator preimage for the specs' remaining instructions.
 * Every value is snake_case, because Anchor hashes the Rust handler identifier.
 * These are PENDING: none of them exists in `programs/fiapact/src/lib.rs` yet.
 */
export const PENDING_INSTRUCTION_NAMES = {
  // v4 (spec 002 §4). `evaluate_pact` (WU-1c) is promoted and lives in
  // INSTRUCTION_NAMES with its committed account order.
  payInstallment: "pay_installment",
  initReputationMint: "init_reputation_mint",
  // v5 (spec 003 §7). The market, supplier, listing, order, dispute and expiry
  // instructions are all promoted now (G11-G13, WU-2): they live in
  // INSTRUCTION_NAMES with their committed account order and arguments.
  updateListing: "update_listing",
  cancelOrder: "cancel_order",
  recordSkuSale: "record_sku_sale",
  fundRestockReserve: "fund_restock_reserve",
  withdrawReserve: "withdraw_reserve",
  setRestockPolicy: "set_restock_policy",
  revokeRestockPolicy: "revoke_restock_policy",
  agentPlaceOrder: "agent_place_order",
  setAgentsPaused: "set_agents_paused",
} as const;

export interface MarketContext {
  programId: PublicKey;
}

const meta = (
  pubkey: PublicKey,
  isSigner: boolean,
  isWritable: boolean,
): AccountMeta => ({ pubkey, isSigner, isWritable });

const systemProgram = () => meta(SystemProgram.programId, false, false);
const tokenProgram = () => meta(TOKEN_PROGRAM_ID, false, false);

async function buildPending(
  ctx: MarketContext,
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

// ---------------------------------------------------------------------------
// v4 (spec 002 §4)
// ---------------------------------------------------------------------------

export interface PayInstallmentOptions {
  /** Must equal `Pact.merchant` (the borrower). */
  borrower: PublicKey;
  pact: PublicKey;
  amount: bigint;
  borrowerAta: PublicKey;
  funder: PublicKey;
  funderAta: PublicKey;
  feeAuthority: PublicKey;
  feeVault: PublicKey;
  usdcMint: PublicKey;
}

/**
 * `pay_installment(amount)` — spec 002 §4 #11, `FixedInstallments` only.
 * PROVISIONAL: the handler and this account order are not on chain yet.
 */
export function payInstallment(
  ctx: MarketContext,
  options: PayInstallmentOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [pactEscrow] = pactEscrowPda(ctx.programId, options.pact);
  return buildPending(
    ctx,
    PENDING_INSTRUCTION_NAMES.payInstallment,
    encodePayInstallmentArgs(options.amount),
    [
      meta(options.borrower, true, true),
      meta(config, false, false),
      meta(options.pact, false, true),
      meta(pactEscrow, false, true),
      meta(options.borrowerAta, false, true),
      meta(options.funder, false, false),
      meta(options.funderAta, false, true),
      meta(options.feeAuthority, false, false),
      meta(options.feeVault, false, true),
      meta(options.usdcMint, false, false),
      tokenProgram(),
    ],
  );
}

export interface InitReputationMintOptions {
  /** Must equal `Config.authority`. */
  authority: PublicKey;
  /** Token-2022 mint to create; the program sets the NonTransferable extension. */
  mint: PublicKey;
}

/** `init_reputation_mint()` — spec 002 §4 #14, optional. PROVISIONAL. */
export function initReputationMint(
  ctx: MarketContext,
  options: InitReputationMintOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [pointsAuthority] = pointsAuthorityPda(ctx.programId);
  return buildPending(
    ctx,
    PENDING_INSTRUCTION_NAMES.initReputationMint,
    encodeInitReputationMintArgs(),
    [
      meta(options.authority, true, true),
      meta(config, false, false),
      meta(options.mint, false, true),
      meta(pointsAuthority, false, false),
      systemProgram(),
    ],
  );
}

// ---------------------------------------------------------------------------
// v5 (spec 003 §7)
// ---------------------------------------------------------------------------

export interface UpdateListingOptions {
  supplierOwner: PublicKey;
  listing: PublicKey;
  unitPrice?: bigint | null;
  qtyDelta?: bigint | null;
  active?: boolean | null;
  titleHash?: Uint8Array | null;
}

/** `update_listing(...)` — spec 003 §7 #19, stretch. PROVISIONAL. */
export function updateListing(
  ctx: MarketContext,
  options: UpdateListingOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [supplierProfile] = supplierProfilePda(ctx.programId, options.supplierOwner);
  return buildPending(
    ctx,
    PENDING_INSTRUCTION_NAMES.updateListing,
    encodeUpdateListingArgs({
      unitPrice: options.unitPrice,
      qtyDelta: options.qtyDelta,
      active: options.active,
      titleHash: options.titleHash,
    }),
    [
      meta(config, false, false),
      meta(options.supplierOwner, true, false),
      meta(supplierProfile, false, false),
      meta(options.listing, false, true),
    ],
  );
}

export interface CancelOrderOptions {
  /** Borrower while `Draft`, supplier owner while `Escrowed`. */
  caller: PublicKey;
  purchaseOrder: PublicKey;
  /** Refund destination when the order already held money. */
  sourceVault?: PublicKey;
  sourceAuthority?: PublicKey;
  usdcMint: PublicKey;
}

/** `cancel_order()` — spec 003 §7 #27, stretch. PROVISIONAL. */
export function cancelOrder(
  ctx: MarketContext,
  options: CancelOrderOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [orderVault] = orderVaultPda(ctx.programId, options.purchaseOrder);
  const [orderAuthority] = orderAuthorityPda(ctx.programId, options.purchaseOrder);
  const keys: AccountMeta[] = [
    meta(options.caller, true, true),
    meta(config, false, false),
    meta(options.purchaseOrder, false, true),
    meta(orderVault, false, true),
    meta(orderAuthority, false, false),
  ];
  if (options.sourceVault) {
    keys.push(meta(options.sourceVault, false, true));
    if (options.sourceAuthority) {
      keys.push(meta(options.sourceAuthority, false, false));
    }
    keys.push(meta(options.usdcMint, false, false), tokenProgram());
  }
  return buildPending(ctx, PENDING_INSTRUCTION_NAMES.cancelOrder, encodeCancelOrderArgs(), keys);
}

export interface RecordSkuSaleOptions {
  /** `MerchantProfile.owner`. */
  borrower: PublicKey;
  listing: PublicKey;
  qty: number;
  /** A `SaleReceipt` PDA turns the sale into a verified one (spec 003 §7). */
  receipt?: PublicKey;
}

/** `record_sku_sale(listing, qty, receipt?)` — spec 003 §7 #28. PROVISIONAL. */
export function recordSkuSale(
  ctx: MarketContext,
  options: RecordSkuSaleOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [borrowerProfile] = merchantProfilePda(ctx.programId, options.borrower);
  const [inventory] = inventoryPositionPda(
    ctx.programId,
    options.borrower,
    options.listing,
  );
  const keys: AccountMeta[] = [
    meta(options.borrower, true, true),
    meta(config, false, false),
    meta(borrowerProfile, false, false),
    meta(options.listing, false, true),
    meta(inventory, false, true),
  ];
  if (options.receipt) {
    keys.push(meta(options.receipt, false, false));
  }
  keys.push(systemProgram());
  return buildPending(
    ctx,
    PENDING_INSTRUCTION_NAMES.recordSkuSale,
    encodeRecordSkuSaleArgs({
      listing: options.listing.toBytes(),
      qty: options.qty,
      receipt: options.receipt ? options.receipt.toBytes() : null,
    }),
    keys,
  );
}

export interface FundRestockReserveOptions {
  borrower: PublicKey;
  amount: bigint;
  borrowerAta: PublicKey;
  usdcMint: PublicKey;
}

/** `fund_restock_reserve(amount)` — spec 003 §7 #29. PROVISIONAL. */
export function fundRestockReserve(
  ctx: MarketContext,
  options: FundRestockReserveOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [restockVault] = restockVaultPda(ctx.programId, options.borrower);
  const [restockAuthority] = restockAuthorityPda(ctx.programId, options.borrower);
  return buildPending(
    ctx,
    PENDING_INSTRUCTION_NAMES.fundRestockReserve,
    encodeFundRestockReserveArgs(options.amount),
    [
      meta(options.borrower, true, true),
      meta(config, false, false),
      meta(options.borrowerAta, false, true),
      meta(restockVault, false, true),
      meta(restockAuthority, false, false),
      meta(options.usdcMint, false, false),
      tokenProgram(),
      systemProgram(),
    ],
  );
}

export interface WithdrawReserveOptions {
  borrower: PublicKey;
  amount: bigint;
  borrowerAta: PublicKey;
  usdcMint: PublicKey;
}

/** `withdraw_reserve(amount)` — spec 003 §7 #30, stretch. PROVISIONAL. */
export function withdrawReserve(
  ctx: MarketContext,
  options: WithdrawReserveOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [restockVault] = restockVaultPda(ctx.programId, options.borrower);
  const [restockAuthority] = restockAuthorityPda(ctx.programId, options.borrower);
  return buildPending(
    ctx,
    PENDING_INSTRUCTION_NAMES.withdrawReserve,
    encodeWithdrawReserveArgs(options.amount),
    [
      meta(options.borrower, true, true),
      meta(config, false, false),
      meta(options.borrowerAta, false, true),
      meta(restockVault, false, true),
      meta(restockAuthority, false, false),
      meta(options.usdcMint, false, false),
      tokenProgram(),
    ],
  );
}

export interface SetRestockPolicyOptions {
  borrower: PublicKey;
  /** The delegate public key `services/restock-agent` holds. */
  agent: PublicKey;
  lines: PolicyLinePayload[];
  perOrderCap: bigint;
  dailyCap: bigint;
  maxOpenOrders: number;
  requireVerifiedSales: boolean;
  reserveBps: number;
}

/** `set_restock_policy(...)` — spec 003 §7 #31. PROVISIONAL. */
export function setRestockPolicy(
  ctx: MarketContext,
  options: SetRestockPolicyOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [borrowerProfile] = merchantProfilePda(ctx.programId, options.borrower);
  const [policy] = restockPolicyPda(ctx.programId, options.borrower);
  return buildPending(
    ctx,
    PENDING_INSTRUCTION_NAMES.setRestockPolicy,
    encodeSetRestockPolicyArgs({
      agent: options.agent.toBytes(),
      lines: options.lines,
      perOrderCap: options.perOrderCap,
      dailyCap: options.dailyCap,
      maxOpenOrders: options.maxOpenOrders,
      requireVerifiedSales: options.requireVerifiedSales,
      reserveBps: options.reserveBps,
    }),
    [
      meta(options.borrower, true, true),
      meta(config, false, false),
      meta(borrowerProfile, false, true),
      meta(policy, false, true),
      systemProgram(),
    ],
  );
}

export interface RevokeRestockPolicyOptions {
  /** Borrower, or `Config.compliance_authority`. */
  caller: PublicKey;
  borrower: PublicKey;
  reasonCode: number;
}

/** `revoke_restock_policy(reason_code)` — spec 003 §7 #32. PROVISIONAL. */
export function revokeRestockPolicy(
  ctx: MarketContext,
  options: RevokeRestockPolicyOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [policy] = restockPolicyPda(ctx.programId, options.borrower);
  return buildPending(
    ctx,
    PENDING_INSTRUCTION_NAMES.revokeRestockPolicy,
    encodeRevokeRestockPolicyArgs(options.reasonCode),
    [
      meta(config, false, false),
      meta(options.caller, true, false),
      meta(policy, false, true),
    ],
  );
}

export interface AgentPlaceOrderOptions {
  /** `RestockPolicy.agent`: the only signer this delegate key may use. */
  agent: PublicKey;
  borrower: PublicKey;
  /** Index into `RestockPolicy.lines`, not into the listing array. */
  policyLineIndex: number;
  /** `BorrowerProfile.po_count`; the PO is created by this instruction. */
  poIndex: number;
  qty: number;
  listing: PublicKey;
  supplierOwner: PublicKey;
  usdcMint: PublicKey;
}

/**
 * `agent_place_order(policy_line_index, qty)` — spec 003 §7 #33. PROVISIONAL.
 * The restock agent may only ever sign this one instruction (spec 003 §11.4).
 */
export function agentPlaceOrder(
  ctx: MarketContext,
  options: AgentPlaceOrderOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [marketConfig] = marketConfigPda(ctx.programId);
  const [borrowerProfile] = merchantProfilePda(ctx.programId, options.borrower);
  const [policy] = restockPolicyPda(ctx.programId, options.borrower);
  const [restockVault] = restockVaultPda(ctx.programId, options.borrower);
  const [restockAuthority] = restockAuthorityPda(ctx.programId, options.borrower);
  const [supplierProfile] = supplierProfilePda(ctx.programId, options.supplierOwner);
  const [po] = purchaseOrderPda(ctx.programId, options.borrower, options.poIndex);
  const [orderVault] = orderVaultPda(ctx.programId, po);
  const [orderAuthority] = orderAuthorityPda(ctx.programId, po);
  return buildPending(
    ctx,
    PENDING_INSTRUCTION_NAMES.agentPlaceOrder,
    encodeAgentPlaceOrderArgs({
      policyLineIndex: options.policyLineIndex,
      qty: options.qty,
    }),
    [
      meta(options.agent, true, true),
      meta(config, false, false),
      meta(marketConfig, false, false),
      meta(borrowerProfile, false, false),
      meta(policy, false, true),
      meta(restockVault, false, true),
      meta(restockAuthority, false, false),
      meta(options.listing, false, true),
      meta(supplierProfile, false, false),
      meta(po, false, true),
      meta(orderVault, false, true),
      meta(orderAuthority, false, false),
      meta(options.usdcMint, false, false),
      tokenProgram(),
      systemProgram(),
    ],
  );
}

export interface SetAgentsPausedOptions {
  /** Platform authority or compliance authority. */
  authority: PublicKey;
  paused: boolean;
}

/** `set_agents_paused(paused)` — spec 003 §7 #34. PROVISIONAL. */
export function setAgentsPaused(
  ctx: MarketContext,
  options: SetAgentsPausedOptions,
): Promise<TransactionInstruction> {
  const [config] = configPda(ctx.programId);
  const [marketConfig] = marketConfigPda(ctx.programId);
  return buildPending(
    ctx,
    PENDING_INSTRUCTION_NAMES.setAgentsPaused,
    encodeSetAgentsPausedArgs(options.paused),
    [
      meta(options.authority, true, false),
      meta(config, false, false),
      meta(marketConfig, false, true),
    ],
  );
}
