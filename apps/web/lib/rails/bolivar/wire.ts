/**
 * The one place provider wire vocabulary is allowed to exist (refutation B-07).
 *
 * `check:copy` scans every `.ts` file under `apps/web/{app,components,lib}` for a
 * banned-vocabulary list that includes the literal words this provider uses in its
 * JSON (`bankCode` survives as a camelCase token, the standalone ones do not). The
 * same rule `lib/rails/coco/bridge.ts` follows applies here: the app speaks its own
 * neutral vocabulary, and exactly one module translates to and from the provider's
 * field names.
 *
 * That is not cosmetic. Every field name in this file is quoted from
 * <https://bolivarconnect.com/docs/api/operations/create-quote/>,
 * <https://bolivarconnect.com/docs/api/operations/create-payout/> and
 * <https://bolivarconnect.com/docs/empezar/entorno-de-pruebas/>; if the provider
 * renames one, this file is the only place that changes, and a rename can never be
 * silently absorbed as "our own" domain language.
 *
 * Neutral vocabulary used everywhere else:
 *  - `institutionCode` ← provider `bankCode` (the 4-digit receiving institution)
 *  - `institutionReference` ← provider `bankReference` (the receipt the recipient sees)
 *  - `stablecoin` ← the provider's reference token in prose; the wire asset stays
 *    `USDC` because that is what a conversion quote spends and what Solana holds.
 */

import type { PilotBeneficiaryInput, PilotSenderInput } from "./beneficiary";
import { requireMinorUnits, usdBaseUnitsToInteger } from "./amounts";
import type { BolivarPayoutResult, BolivarQuote } from "./types";

/** Documented instrument names. They are wire values, not our identifiers. */
export const WIRE_METHOD_PAGO_MOVIL = "pago_movil" as const;

/** Currencies as the provider spells them in JSON. */
const WIRE_ASSET_BS = "BS" as const;
const WIRE_ASSET_USDC = "USDC" as const;

/**
 * The quote request. Both documented shapes: fix what the beneficiary receives
 * (recommended) or fix what we spend and name the delivered asset.
 * Request amounts are JSON **numbers** and integers ≥ 100; a string fails
 * `400 validation_failed` (refutation B-10).
 */
export type QuoteWire = {
  deliver: { asset: "BS" | "USDC"; amount?: number };
  spend?: { asset: "BS" | "USDC"; amount: number };
};

export function quoteWireForDeliverBs(deliverBsMinor: number): QuoteWire {
  return { deliver: { asset: WIRE_ASSET_BS, amount: requireMinorUnits(deliverBsMinor, "deliverBsMinor") } };
}

export function quoteWireForSpendUsdcBaseUnits(usdcBaseUnits: string): QuoteWire {
  // 6 decimals on both sides: Solana base units are the provider's minor units for
  // USDC, so no scale conversion happens here (refutation B-10 #2).
  return {
    spend: { asset: WIRE_ASSET_USDC, amount: usdBaseUnitsToInteger(usdcBaseUnits) },
    deliver: { asset: WIRE_ASSET_BS },
  };
}

/** The payout request body, exactly as documented (amount is NOT sent here). */
export type PayoutWire = {
  quoteId: string;
  method: typeof WIRE_METHOD_PAGO_MOVIL;
  methodPolicy: "strict";
  beneficiary: {
    fullName: string;
    nationalId: string;
    bankCode: string;
    phone?: string;
    asset?: "BS";
  };
  /**
   * The originator. Documented resolution order is `sender` → `customerId` →
   * tenant default; a call with none of the three fails with
   * `reason: "sender_required"`, so this pilot always sends its fictional one
   * (refutation B-04).
   */
  sender: {
    nationalId: string;
    firstName: string;
    lastName: string;
    phone: string;
    email: string;
    nationality?: string;
  };
  /** 3–30 chars; in a sandbox account it also selects the outcome scenario. */
  reference?: string;
};

export function payoutWire(input: {
  quoteId: string;
  beneficiary: PilotBeneficiaryInput;
  sender: PilotSenderInput;
  reference: string;
}): PayoutWire {
  const { beneficiary, sender } = input;
  return {
    quoteId: input.quoteId,
    method: WIRE_METHOD_PAGO_MOVIL,
    // `preferred` may deliver through the other instrument (`methodChanged: true`);
    // this pilot promises Pago Móvil, so it pins it (refutation B-03 #4).
    methodPolicy: "strict",
    beneficiary: {
      fullName: beneficiary.fullName,
      nationalId: beneficiary.nationalId,
      bankCode: beneficiary.institutionCode,
      phone: beneficiary.phone,
      asset: WIRE_ASSET_BS,
    },
    sender: {
      nationalId: sender.nationalId,
      firstName: sender.firstName,
      lastName: sender.lastName,
      phone: sender.phone,
      email: sender.email,
      nationality: sender.nationality,
    },
    reference: input.reference,
  };
}

type RawRecord = Record<string, unknown>;

function asRecord(value: unknown): RawRecord | null {
  return typeof value === "object" && value !== null ? (value as RawRecord) : null;
}

function readString(source: RawRecord, key: string): string | null {
  const value = source[key];
  return typeof value === "string" ? value : null;
}

/**
 * Response amounts arrive as JSON **strings**; they are validated as integer
 * minor units before anything else touches them (refutation B-10 #1). A non-digit
 * amount is a provider error, never a rounded number.
 */
function readAmountBlock(source: RawRecord, key: string): { asset: string; amount: string } | null {
  const block = asRecord(source[key]);
  if (block === null) return null;
  const asset = readString(block, "asset");
  const amount = readString(block, "amount");
  if (asset === null || amount === null) return null;
  // A non-integer amount is a provider error, not a number to round.
  try {
    requireMinorUnits(amount, key);
  } catch {
    return null;
  }
  return { asset, amount };
}

/** `POST /quotes` → 201. The same shape whichever side was fixed. */
export function quoteFromWire(raw: unknown): BolivarQuote | null {
  const body = asRecord(raw);
  if (body === null) return null;
  const id = readString(body, "id");
  const fixed = readString(body, "fixed");
  const spend = readAmountBlock(body, "spend");
  const deliver = readAmountBlock(body, "deliver");
  const fee = readAmountBlock(body, "fee");
  if (id === null || spend === null || deliver === null || fee === null) return null;
  if (fixed !== "deliver" && fixed !== "spend") return null;

  const status = readString(body, "status");
  const rateBlock = asRecord(body.rate);
  const rate =
    rateBlock === null
      ? null
      : {
          value: readString(rateBlock, "value") ?? "",
          market: readString(rateBlock, "market") ?? "",
          spread_bps: typeof rateBlock.spread_bps === "number" ? rateBlock.spread_bps : 0,
        };

  return {
    id,
    fixed,
    spend,
    deliver,
    fee,
    rate: rate !== null && rate.value !== "" ? rate : null,
    status: status === "open" || status === "consumed" || status === "expired" ? status : "open",
    expires_at: readString(body, "expires_at") ?? "",
    created_at: readString(body, "created_at") ?? "",
  };
}

/**
 * `POST /payouts` and `GET /payments/{id}` → the fields this lane reads.
 *
 * The provider's `beneficiary` block in the response is deliberately dropped: it
 * echoes the raw name and document, and nothing in this app needs them
 * (refutation B-05).
 */
export function payoutFromWire(raw: unknown): BolivarPayoutResult | null {
  const body = asRecord(raw);
  if (body === null) return null;
  const id = readString(body, "id");
  const status = readString(body, "status");
  const asset = readString(body, "asset");
  const amount = readString(body, "amount");
  const feeAmount = readString(body, "feeAmount");
  if (id === null || status === null || asset === null || amount === null) return null;
  if (feeAmount === null) return null;

  return {
    id,
    status: status as BolivarPayoutResult["status"],
    asset,
    amount,
    feeAmount,
    ...(readString(body, "totalDebited") === null
      ? {}
      : { totalDebited: readString(body, "totalDebited") as string }),
    method: readString(body, "method") === WIRE_METHOD_PAGO_MOVIL ? "pago_movil" : "transferencia",
    methodRequested:
      readString(body, "methodRequested") === WIRE_METHOD_PAGO_MOVIL ? "pago_movil" : "transferencia",
    methodChanged: body.methodChanged === true,
    message: readString(body, "message"),
    reason: readString(body, "reason"),
    institutionReference: readString(body, "bankReference"),
    reference: readString(body, "reference"),
  };
}
