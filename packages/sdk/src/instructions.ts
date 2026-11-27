/**
 * Fiapact SDK — instruction builders (SKELETON).
 *
 * One function per program instruction. Every body throws `NotImplementedError`
 * on purpose: a stub that silently returns a made-up transaction is worse than
 * an honest failure.
 *
 * TODO(impl): replace each body with the real Anchor method call
 * (`program.methods.createPact(...).accounts({...}).instruction()`), and keep
 * the account order identical to programs/fiapact/src/lib.rs.
 */

import { PublicKey, TransactionInstruction } from "@solana/web3.js";
import type {
  CreatePactArgs,
  RepaySplitArgs,
  UpdateScoreArgs,
} from "./types";

/** Thrown by every stubbed builder until the implementation lands. */
export class NotImplementedError extends Error {
  constructor(instruction: string) {
    super(
      `fiapact: ${instruction} is not implemented yet (pre-hackathon skeleton)`,
    );
    this.name = "NotImplementedError";
  }
}

export interface ProgramContext {
  programId: PublicKey;
  /** Devnet only. Guarded by the caller's config; never a mainnet RPC. */
  connection: unknown;
}

/** create_pact — merchant creates the Pact with proposed terms. */
export async function createPact(
  _ctx: ProgramContext,
  _args: CreatePactArgs,
): Promise<TransactionInstruction> {
  throw new NotImplementedError("create_pact");
}

/** fund_pact — one named, verified funder deposits devnet USDC into escrow. */
export async function fundPact(
  _ctx: ProgramContext,
  _pact: PublicKey,
  _amount: bigint,
): Promise<TransactionInstruction> {
  throw new NotImplementedError("fund_pact");
}

/** pay_supplier — release the escrow to the supplier wallet in the Pact. */
export async function paySupplier(
  _ctx: ProgramContext,
  _pact: PublicKey,
): Promise<TransactionInstruction> {
  throw new NotImplementedError("pay_supplier");
}

/** repay_split — rail A: split one Solana Pay sale atomically. */
export async function repaySplit(
  _ctx: ProgramContext,
  _pact: PublicKey,
  _args: RepaySplitArgs,
): Promise<TransactionInstruction> {
  throw new NotImplementedError("repay_split");
}

/** daily_close — settle (or fail to settle) one Caracas business day. */
export async function dailyClose(
  _ctx: ProgramContext,
  _pact: PublicKey,
  _closeDate: number,
  _settledAmount: bigint,
): Promise<TransactionInstruction> {
  throw new NotImplementedError("daily_close");
}

/**
 * freeze_line — compliance officer freezes a merchant line and optionally a Pact.
 * The Pact, when present, travels as an optional account, not as an argument, so
 * the account frozen is always the account supplied.
 */
export async function freezeLine(
  _ctx: ProgramContext,
  _merchant: PublicKey,
  _reasonCode: number,
  _pact?: PublicKey,
): Promise<TransactionInstruction> {
  throw new NotImplementedError("freeze_line");
}

/** update_score — attestor updates level, on-time payments and history hash. */
export async function updateScore(
  _ctx: ProgramContext,
  _merchant: PublicKey,
  _args: UpdateScoreArgs,
): Promise<TransactionInstruction> {
  throw new NotImplementedError("update_score");
}
