/**
 * Approved user-facing copy for the Coco rail (spec 008 §8.2).
 *
 * Plain Venezuelan Spanish, no crypto vocabulary, no promise of a real payment.
 * The copy gate bans the borrowing and finance words this file must never use, so
 * the four-digit receiving code is "Código de entidad" here, and amounts are
 * "dólares digitales de prueba".
 *
 * Every string below is exported as a constant (or a pure builder over a
 * non-PII reference) so a screen can only render approved text, and the
 * activity-note builders refuse anything that looks like a raw destination.
 */

import { assertNoRawBeneficiaryPii } from "./beneficiary";
import type { CocoErrorCode } from "./types";

/** Top pilot bar on every Coco surface. */
export const PILOT_BADGE = "MODO PILOTO · PAGO MÓVIL SIMULADO · DATOS DE PRUEBA";

/** Mandatory footer disclosure. */
export const PILOT_FOOTER_DISCLOSURE =
  "Los montos de esta pantalla son dólares digitales de prueba. No es dinero real. Personas y negocios ficticios del piloto.";

/** Shown when the page is opened outside the mobile app (desk, CI, server render). */
export const NO_BRIDGE_NOTICE =
  "Estás viendo la vista previa fuera de Coco. En el piloto puedes probar el flujo en modo simulado; el cobro o envío real solo funciona dentro de la app de Coco cuando el equipo lo active.";

/** Supplier payout, after the Solana order is released. */
export const SUPPLIER_PAYOUT_CTA = "Pasar liquidación a bolívares por Pago Móvil (simulado)";

/** Supplier payout while the money is still held by the program. */
export const SUPPLIER_PAYOUT_BLOCKED =
  "Todavía no se puede pasar a bolívares: el dinero sigue en custodia del programa hasta que el comercio confirme la entrega.";

export const BENEFICIARY_LABELS = {
  phone: "Teléfono Pago Móvil",
  document: "Cédula o RIF",
  institutionCode: "Código de entidad (4 dígitos)",
} as const;

/** Indicative Bs figure: a test reference, never a binding rate. */
export const QUOTE_DISCLAIMER = "Monto referencial en bolívares (solo demostración, no vinculante).";

/** Receipt badge for the simulated payout. Never "Enviado" or "Pagado" alone. */
export const SIMULATED_RECEIPT_BADGE = "Simulado en piloto · No se movieron bolívares reales";

/** Borrower daily-close button. */
export const DAILY_CLOSE_CTA = "Cerrar el día desde Coco (simulado)";

export const DAILY_CLOSE_PENDING_LABEL = "Pendiente del cierre del día (datos de prueba)";

/** Rail off: the operator switched the whole surface off. */
export const RAIL_OFF_NOTICE =
  "El modo Coco está apagado en este entorno. Puedes revisar la demostración simulada aquí.";

/** Non-PII activity notes handed to the edge rail. */
export function supplierActivityNote(opaqueReference: string): string {
  assertNoRawBeneficiaryPii(opaqueReference, "supplier activity note");
  return `Fiapact · Liquidación pedido ${opaqueReference}`;
}

export function borrowerCloseActivityNote(caracasDate: string): string {
  if (!/^\d{8}$/.test(caracasDate)) {
    throw new RangeError(`caracasDate must be yyyymmdd: ${JSON.stringify(caracasDate)}`);
  }
  return `Fiapact · Cierre del día ${caracasDate}`;
}

export function funderActivityNote(pactReference: string): string {
  assertNoRawBeneficiaryPii(pactReference, "funder activity note");
  return `Fiapact · Fondeo Pact ${pactReference}`;
}

/** One honest sentence per deterministic failure (spec 008 §10). */
export const ERROR_COPY: Readonly<Record<CocoErrorCode, string>> = {
  NO_BRIDGE: "Estás fuera de la app de Coco. Puedes revisar la demostración simulada aquí.",
  MAINNET_BLOCKED_IN_PILOT: "Los pagos reales están apagados en este piloto. Solo funciona el modo simulado.",
  SOLANA_NOT_RELEASED:
    "Este pedido todavía está en custodia del programa. Solo puedes pasarlo a bolívares cuando se libere.",
  INVALID_BENEFICIARY:
    "Revisa los datos de Pago Móvil: teléfono (04XX), cédula o RIF y código de 4 dígitos.",
  QUOTE_EXPIRED: "La referencia en bolívares venció. Actualízala antes de confirmar.",
  USER_REJECTED: "Cancelaste la operación en Coco. No se movió ningún monto.",
  INSUFFICIENT_FUNDS_OR_SWAP_FAILED: "No hubo saldo suficiente en Coco para completar este pago.",
  PAYMASTER_UNAVAILABLE:
    "Coco no pudo procesar la solicitud en este momento. Intenta de nuevo en unos minutos.",
  COCO_ESCROW_REFUNDED:
    "El Pago Móvil no se completó y Coco devolvió el monto en dólares a tu cuenta.",
  DUPLICATE_INTENT: "Este pedido ya tiene un envío en curso o completado. No se hará un cobro doble.",
  NETWORK_UNCERTAIN:
    "Se perdió la conexión mientras se enviaba. Estamos verificando el estado antes de reintentar.",
  RAIL_OFF: RAIL_OFF_NOTICE,
};
