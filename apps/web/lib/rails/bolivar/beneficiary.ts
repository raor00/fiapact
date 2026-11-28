/**
 * The payout destination (spec 014 §3, §5).
 *
 * Rule 5 of this repo: fictional pilot data only. The provider documents exactly
 * one set of test destinations, so this lane uses that one and nothing else
 * (<https://bolivarconnect.com/docs/empezar/entorno-de-pruebas/>, section
 * "Beneficiarios de prueba"):
 *
 *   - pago móvil:    Prueba Pago Movil, V10000001, routing 0102, 04140000001
 *   - transferencia: Prueba Transferencia, V10000002, routing 0134, 04140000002
 *   - third fixture: V10000003, routing 0105, 04240000003 (unused by this lane)
 *
 * "Ficticios: no son de nadie." They are the sandbox's own fixtures, not a store,
 * not a client, and not personal data. `POST /v1/test-helpers/seed` registers
 * them, but the payout also accepts the beneficiary inline, which is why this
 * lane needs no registration round trip.
 *
 * Masking is not cosmetic: a persisted intent carries the masked phone and the
 * masked document, never the raw ones, so a log line or a JSON snapshot cannot
 * leak them.
 */

import type { MaskedPayoutBeneficiary } from "./types";

/** One documented sandbox destination, exactly as the provider publishes it. */
export type PilotBeneficiaryInput = {
  fullName: string;
  nationalId: string;
  bankCode: string;
  phone: string;
  method: "pago_movil" | "transferencia";
};

/**
 * The destination this pilot pays: the provider's documented pago móvil test
 * beneficiary. Chosen over the other two because pago móvil is the instrument the
 * card offers.
 */
export const PILOT_PAYOUT_BENEFICIARY: PilotBeneficiaryInput = {
  fullName: "Prueba Pago Movil",
  nationalId: "V10000001",
  bankCode: "0102",
  phone: "04140000001",
  method: "pago_movil",
};

/**
 * `"04140000001"` → `"0414-***-0001"`. Keeps the operator code and the last four
 * digits, which is what a person needs to recognise the destination; the middle
 * never leaves the server.
 */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 8) return "****";
  return `${digits.slice(0, 4)}-***-${digits.slice(-4)}`;
}

/**
 * `"V10000001"` → `"V-1000****-1"`: the letter, four digits, a masked middle and
 * the check digit. A RIF (`J123456789`) keeps its letter the same way.
 */
export function maskNationalId(nationalId: string): string {
  const raw = nationalId.replace(/[^0-9A-Za-z]/g, "").toUpperCase();
  if (raw.length < 6) return "****";
  const letter = /^[A-Z]$/.test(raw[0] as string) ? (raw[0] as string) : "";
  const digits = letter ? raw.slice(1) : raw;
  return `${letter ? `${letter}-` : ""}${digits.slice(0, 4)}****-${digits.slice(-1)}`;
}

/** The only form of a destination that this lane persists or renders. */
export function maskBeneficiary(input: Pick<PilotBeneficiaryInput, "fullName" | "nationalId" | "phone" | "bankCode">): MaskedPayoutBeneficiary {
  return {
    fullName: input.fullName,
    documentMasked: maskNationalId(input.nationalId),
    phoneMasked: maskPhone(input.phone),
    bankCode: input.bankCode,
  };
}

/**
 * The inline `beneficiary` block of `POST /v1/payouts`. Field names are the
 * provider's (`fullName`, `nationalId`, `bankCode`, `phone`, `asset`), not ours:
 * a rename here is a 400 from the API.
 */
export function toInlineBeneficiary(input: PilotBeneficiaryInput): {
  fullName: string;
  nationalId: string;
  bankCode: string;
  phone: string;
  asset: "BS";
} {
  return {
    fullName: input.fullName,
    nationalId: input.nationalId,
    bankCode: input.bankCode,
    phone: input.phone,
    asset: "BS",
  };
}

/**
 * Guard for anything that renders or logs: refuses a string that still looks
 * like a raw phone or a raw document. Used by the copy builders, so a future
 * edit cannot paste a raw destination into a screen.
 */
export function assertNoRawBeneficiary(spoken: string): string {
  if (/(^|\D)0?4(12|14|16|24|26)\d{7}(\D|$)/.test(spoken)) {
    throw new Error("refusing to render a raw phone number");
  }
  if (/(^|\D)[VJEGP]-?\d{6,9}(\D|$)/i.test(spoken)) {
    throw new Error("refusing to render a raw identity document");
  }
  return spoken;
}
