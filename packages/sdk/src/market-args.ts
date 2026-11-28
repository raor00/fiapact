/**
 * Fiapact SDK — v4/v5 instruction arguments (spec 002 §4, spec 003 §7).
 *
 * Status is per instruction:
 *
 *   - `initialize_market` is grounded and lives in `args.ts`; it left this file when
 *     the core lane committed the handler (G11);
 *   - `register_supplier` arguments are transcribed from the committed
 *     `RegisterSupplierArgs`, so the widths and the order are compiler-confirmed even
 *     though the handler itself is not committed;
 *   - everything else is PROVISIONAL: argument lists transcribed from the specs with
 *     no handler in `lib.rs` to confirm them.
 *
 * The v3 encoders in `args.ts` are the grounded ones; these are additive and live in
 * their own file so the grounded surface stays reviewable.
 *
 * Two shapes are explicitly unresolved and marked on the encoder:
 *   - `create_order` / `set_restock_policy` send a variable list of lines. The
 *     spec fixes the *account* layouts (`[OrderLine; 4]` + `line_count`) but not
 *     the instruction argument shape (fixed array vs. counted list). This module
 *     encodes a counted list: `line_count: u8` followed by that many lines.
 *   - `update_listing` sends four optionals. The spec lists them as
 *     `unit_price?, qty_delta?, active?, title_hash?`, with `qty_delta` typed as
 *     TBD here (`i64` below); the core lane must confirm both the order and the
 *     width before anyone signs one.
 *
 * Every encoder returns the Borsh payload without the 8-byte discriminator; the
 * builders in `market-instructions.ts` prepend it.
 */

import {
  concatBytes,
  encodeBool,
  encodeFixedBytes,
  encodeI64,
  encodeOption,
  encodeU16,
  encodeU32,
  encodeU64,
  encodeU8,
} from "./borsh";
import { MAX_ORDER_LINES } from "./types";
import { MAX_POLICY_LINES } from "./market-types";
import { enumIndexTable } from "./types";
import type { RawPolicyLine } from "./market-codec";

// ---------------------------------------------------------------------------
// v4 (spec 002 §4), additive to the current v3 builders
// ---------------------------------------------------------------------------

/**
 * create_pact v4 extras: `purpose_kind` and the installment fields (spec 002 §4).
 *
 * PROVISIONAL: the current `CreatePactArgs` on chain is still the v3 struct
 * (`args.ts` encodes exactly that). This encoder exists so the core lane can flip
 * one function instead of rewriting the client, and it is exported here rather
 * than replacing `encodeCreatePactArgs`.
 */
export interface CreatePactV4Extras {
  purposeKindIndex: number;
  installmentAmount: bigint;
  installmentEveryDays: number;
}

export function encodeCreatePactV4Extras(
  extras: CreatePactV4Extras,
): Uint8Array {
  return concatBytes(
    encodeU8(extras.purposeKindIndex),
    encodeU64(extras.installmentAmount),
    encodeU16(extras.installmentEveryDays),
  );
}

/** `pay_installment(amount)` — spec 002 §4 #11. PROVISIONAL (not on chain yet). */
export function encodePayInstallmentArgs(amount: bigint): Uint8Array {
  return encodeU64(amount);
}

/** `init_reputation_mint()` — spec 002 §4 #14, optional, no arguments. */
export function encodeInitReputationMintArgs(): Uint8Array {
  return new Uint8Array();
}

// ---------------------------------------------------------------------------
// v5 (spec 003 §7)
// ---------------------------------------------------------------------------

/**
 * `update_listing(unit_price?, qty_delta?, active?, title_hash?)` — spec 003 §7 #19.
 * PROVISIONAL: order and the `qty_delta` width are unconfirmed; see the header.
 */
export interface UpdateListingPayload {
  unitPrice?: bigint | null;
  qtyDelta?: bigint | null;
  active?: boolean | null;
  titleHash?: Uint8Array | null;
}

export function encodeUpdateListingArgs(args: UpdateListingPayload): Uint8Array {
  return concatBytes(
    encodeOption(args.unitPrice, (value) => encodeU64(value)),
    encodeOption(args.qtyDelta, (value) => encodeI64(value)),
    encodeOption(args.active, (value) => encodeBool(value)),
    encodeOption(args.titleHash, (value) => encodeFixedBytes(value, 32)),
  );
}

export interface RecordSkuSalePayload {
  listing: Uint8Array;
  qty: number;
  /** `Some(IncomeReceipt)` counts as verified; `None` is a declared rail-B sale. */
  receipt?: Uint8Array | null;
}

/** `record_sku_sale(listing, qty, receipt?)` — spec 003 §7 #28. PROVISIONAL. */
export function encodeRecordSkuSaleArgs(
  args: RecordSkuSalePayload,
): Uint8Array {
  return concatBytes(
    encodeFixedBytes(args.listing, 32),
    encodeU32(args.qty),
    encodeOption(args.receipt, (value) => encodeFixedBytes(value, 32)),
  );
}

/**
 * `cancel_order()` — spec 003 §7 #27, stretch. PROVISIONAL: the handler is not
 * committed, so this encoder only keeps the builder from inventing an argument.
 */
export function encodeCancelOrderArgs(): Uint8Array {
  return new Uint8Array();
}

/** `fund_restock_reserve(amount)` — spec 003 §7 #29. PROVISIONAL. */
export function encodeFundRestockReserveArgs(amount: bigint): Uint8Array {
  return encodeU64(amount);
}

/** `withdraw_reserve(amount)` — spec 003 §7 #30. PROVISIONAL. */
export function encodeWithdrawReserveArgs(amount: bigint): Uint8Array {
  return encodeU64(amount);
}

export interface PolicyLinePayload {
  listing: Uint8Array;
  reorderPoint: number;
  maxQty: number;
  unitsPerSaleMilli: number;
}

export interface SetRestockPolicyPayload {
  agent: Uint8Array;
  lines: PolicyLinePayload[];
  perOrderCap: bigint;
  dailyCap: bigint;
  maxOpenOrders: number;
  requireVerifiedSales: boolean;
  reserveBps: number;
}

/**
 * `set_restock_policy(...)` — spec 003 §7 #31. PROVISIONAL.
 *
 * Same counted-list encoding as `create_order`: `line_count: u8`, then the lines,
 * then the caps. Max 4 lines (`MAX_POLICY_LINES`).
 */
export function encodeSetRestockPolicyArgs(
  args: SetRestockPolicyPayload,
): Uint8Array {
  if (args.lines.length === 0) {
    throw new RangeError("fiapact: a restock policy needs at least one line");
  }
  if (args.lines.length > MAX_POLICY_LINES) {
    throw new RangeError(
      `fiapact: a restock policy accepts at most ${MAX_POLICY_LINES} lines, received ${args.lines.length}`,
    );
  }
  const chunks = [encodeFixedBytes(args.agent, 32), encodeU8(args.lines.length)];
  for (const line of args.lines) {
    chunks.push(
      encodeFixedBytes(line.listing, 32),
      encodeU32(line.reorderPoint),
      encodeU32(line.maxQty),
      encodeU32(line.unitsPerSaleMilli),
    );
  }
  chunks.push(
    encodeU64(args.perOrderCap),
    encodeU64(args.dailyCap),
    encodeU8(args.maxOpenOrders),
    encodeBool(args.requireVerifiedSales),
    encodeU16(args.reserveBps),
  );
  return concatBytes(...chunks);
}

/** `revoke_restock_policy(reason_code)` — spec 003 §7 #32. PROVISIONAL. */
export function encodeRevokeRestockPolicyArgs(reasonCode: number): Uint8Array {
  return encodeU8(reasonCode);
}

export interface AgentPlaceOrderPayload {
  policyLineIndex: number;
  qty: number;
}

/** `agent_place_order(policy_line_index, qty)` — spec 003 §7 #33. PROVISIONAL. */
export function encodeAgentPlaceOrderArgs(
  args: AgentPlaceOrderPayload,
): Uint8Array {
  return concatBytes(encodeU8(args.policyLineIndex), encodeU32(args.qty));
}

/** `set_agents_paused(paused)` — spec 003 §7 #34. PROVISIONAL. */
export function encodeSetAgentsPausedArgs(paused: boolean): Uint8Array {
  return encodeBool(paused);
}

// ---------------------------------------------------------------------------
// Enum index tables for the args above. Never reorder: Anchor serializes a
// fieldless enum by variant index, and the program keeps these append-only.
// ---------------------------------------------------------------------------


/** Re-exported so a caller can encode a line without importing the codec. */
export type { RawPolicyLine };
