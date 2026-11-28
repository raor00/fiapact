/**
 * Approved user-facing copy for the edge rail (spec 008 §7).
 *
 * Plain Venezuelan Spanish, no crypto vocabulary, no promise of a real payment.
 * The copy gate bans the borrowing and finance words this file must never use, so
 * the four-digit receiving code is "Código de entidad" here, and amounts are
 * "dólares digitales de prueba".
 *
 * Surface rule (product constraint, Rafael 2026-11-28): the MVP lives entirely
 * inside Fiapact. Nothing here offers to send anyone to another application, and
 * `IN_APP_ONLY_NOTE` says so out loud.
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

/**
 * Supplier payout while the capability itself is unproven. The public docs cover
 * a customer paying a merchant; they do not cover a platform paying a business,
 * so this is the honest sentence until that changes.
 */
export const SUPPLIER_PAYOUT_UNVERIFIED =
  "Pago a proveedores en bolívares vía Coco: bloqueado hasta confirmar soporte empresarial. La liquidación al proveedor todavía no está verificada en este piloto: la información pública solo cubre el cobro de un cliente a un comercio. No se movió ningún monto.";

/** Supplier payout while the money is still held by the program. */
export const SUPPLIER_PAYOUT_BLOCKED =
  "Todavía no se puede pasar a bolívares: el dinero sigue en custodia del programa hasta que el comercio confirme la entrega.";

/** Primary rail: the customer pays this sale without leaving Fiapact. */
export const CUSTOMER_CHECKOUT_CTA = "Cobrar con Pago Móvil vía Coco (simulado)";

/** Rail pill on the checkout screen (spec 008 §7 approved copy). */
export const CUSTOMER_CHECKOUT_PILL = "Pago Móvil vía Coco · modo piloto simulado";

export const CUSTOMER_CHECKOUT_NOTE = "Pago simulado · datos de prueba";

/**
 * The whole flow stays inside Fiapact. If a future live integration needs a
 * confirmation, it opens and closes here — it is not a redirect to another app.
 */
export const IN_APP_ONLY_NOTE =
  "Este flujo vive dentro de Fiapact. Si una integración futura necesita una confirmación, se abre aquí mismo y se cierra; no te lleva a otra aplicación.";

export const BENEFICIARY_LABELS = {
  phone: "Teléfono Pago Móvil",
  document: "Cédula o RIF",
  institutionCode: "Código de entidad (4 dígitos)",
} as const;

/** Indicative Bs figure: a test reference, never a binding rate. */
export const QUOTE_DISCLAIMER = "Monto referencial en bolívares (solo demostración, no vinculante).";

/**
 * Receipt badge for a simulated payout that is only `simulated_processing`.
 * Never "Enviado" or "Pagado" alone, and never only "Simulado": it also says the
 * leg is still open.
 */
export const SIMULATED_RECEIPT_BADGE =
  "Simulado en piloto · En proceso (no se movieron bolívares reales)";

/** Badge for the demo after the explicit pilot reconciliation step. */
export const SIMULATED_RECONCILED_BADGE =
  "Simulado en piloto · Conciliado con datos de prueba (no se movieron bolívares reales)";

/** Rail status line: honest `processing`, live or simulated (spec 008 §7). */
export const PROCESSING_PENDING_LABEL = "En proceso en Coco · Pendiente de confirmación final";

/**
 * A rail that answered "processing" has accepted the request and nothing more.
 * This is what a screen says in that window, and it never says the payment is
 * done or confirmed.
 */
export const PROCESSING_NOTE =
  "La solicitud quedó en proceso en Coco. No la damos por cobrada ni por confirmada: falta la verificación final.";

/** What a screen says while the leg is waiting for reconciliation. */
export const RECONCILIATION_PENDING_NOTE =
  "Solicitud recibida por Coco. Falta confirmar la acreditación final en bolívares antes de marcarlo completo.";

/**
 * The one explicit step that closes the pilot demo. A person gives the final
 * confirmation; the screen never grants it by itself, and nothing real moves.
 */
export const RECONCILE_CTA = "Marcar como conciliado en el piloto";

export const RECONCILE_STEP_NOTE =
  "La confirmación final la da una persona, no la pantalla. Este paso cierra la demostración y no mueve bolívares reales.";

/** Receipt title once the pilot step is done. Still a demonstration. */
export const SIMULATED_RECONCILED_TITLE = "Conciliado en el piloto";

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

/** Merchant-side note for a customer payment taken inside Fiapact. */
export const CHECKOUT_ACTIVITY_NOTE = "Fiapact · Venta y abono a tu Pact";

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
  BLOCKED_UNVERIFIED_FLOW: SUPPLIER_PAYOUT_UNVERIFIED,
  MAINNET_BLOCKED_IN_PILOT: "Los pagos reales están apagados en este piloto. Solo funciona el modo simulado.",
  FINALITY_UNAVAILABLE:
    "Coco recibió la solicitud y está en proceso. Requiere confirmación antes de darla por cerrada.",
  SOLANA_NOT_RELEASED:
    "Este pedido todavía está en custodia del programa. Solo puedes pasarlo a bolívares cuando se libere.",
  INVALID_BENEFICIARY:
    "Revisa los datos de Pago Móvil: teléfono (04XX), cédula o RIF y código de 4 dígitos.",
  QUOTE_EXPIRED: "La referencia en bolívares venció. Actualízala antes de confirmar.",
  USER_REJECTED: "Cancelaste la operación en Coco. No se movió ningún monto.",
  INSUFFICIENT_FUNDS_OR_SWAP_FAILED: "No hubo saldo suficiente en Coco para completar este pago.",
  DUPLICATE_INTENT: "Este pedido ya tiene un envío en curso o completado. No se hará un cobro doble.",
  NETWORK_UNCERTAIN:
    "Se perdió la conexión mientras se enviaba. Estamos verificando el estado antes de reintentar.",
  RAIL_OFF: RAIL_OFF_NOTICE,
};
