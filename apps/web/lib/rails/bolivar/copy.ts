/**
 * Approved copy for the bolívar payout card (spec 014 §4, corrected by 014a B-06).
 *
 * Spanish, check:copy-clean, and honest about all three things that are true in this
 * pilot: the custody is released on chain, the payout is funded by the provider's
 * sandbox test balance, and the direct connection from the Solana custody to that
 * balance does not exist yet. The card never says "simulado", it never claims real
 * money moved, and amounts in digital dollars stay "dólares digitales de prueba".
 *
 * Two corrections the refutation forced:
 *  - the body must not imply that Devnet money itself pays out in bolívares, because
 *    it does not: the sandbox test balance does. The chain provenance of the order is
 *    rendered by `dataSourceLabel()`, never hardcoded as "Devnet" on fixture data;
 *  - a settled payout is `Liquidado · Piloto · sandbox` with the sandbox reference,
 *    because `bankReference` in this environment is `SIM-…` and no real bolívar moved.
 *
 * Bolívar Connect is operated by Coco (<https://bolivarconnect.com/docs/seguridad/>),
 * which is why the copy says so: it is the same company as the customer-side rail of
 * spec 008, not a second unknown vendor.
 */

import { formatBsMinor, formatRate } from "./amounts";
import { assertNoRawBeneficiary } from "./beneficiary";
import type { BolivarErrorCode, BolivarPayoutIntent } from "./types";

/** Card title (spec 014 §4). */
export const CARD_TITLE = "Cobrar en bolívares";

/** Body line (spec 014 §4 as corrected by 014a B-06). */
export const CARD_BODY =
  "Cuando la custodia se libera, Distribuidora Aurora puede cobrar en bolívares por Pago Móvil a través de Bolívar Connect (operado por Coco).";

/** Mode chip with a sandbox key present. */
export const MODE_CHIP_SANDBOX = "Piloto · sandbox Bolívar Connect";

/** Mode chip without a key: the honest minimum. */
export const MODE_CHIP_PILOT = "Piloto";

/** The funding truth, corrected by 014a B-06. No bridge is built, so none is implied. */
export const FUNDING_LINE =
  "En el piloto el pago sale del saldo de prueba (sandbox); la conexión directa desde la custodia está pendiente.";

/** Pilot mode: nothing is called, and the card says so instead of faking a payout. */
export const PILOT_MODE_LINE =
  "Sin clave del proveedor todavía: este botón no sale a la red. El flujo queda listo para el sandbox.";

/** Beneficiary disclosure. Masked values only, built by `beneficiary.ts`. */
export const BENEFICIARY_LABEL = "Destino de prueba del sandbox";
export const BENEFICIARY_NOTE = "Datos ficticios del proveedor; no son de ninguna persona ni negocio.";

/** Action labels. */
export const QUOTE_CTA = "Cotizar en bolívares";
export const PAYOUT_CTA = "Enviar el pago";
export const REFRESH_CTA = "Ver el estado";
export const SANDBOX_RESOLVE_CTA = "Confirmar liquidación en el sandbox";
export const RETRY_QUOTE_CTA = "Cotizar de nuevo";

/**
 * State labels (spec 014 §4 as corrected by 014a B-06). Green is reserved for a
 * settlement the provider confirmed, and it carries the sandbox qualifier.
 */
export const STATE_SUBMITTED = "Enviado · pendiente de confirmación";
export const STATE_SETTLED = "Liquidado · Piloto · sandbox";
export const STATE_REVERSED = "Devuelto por la entidad receptora";

/** The provider answered `unknown`: never retried, resolved by the provider. */
export const STATE_UNKNOWN = "En verificación · no reintentar";

/** The provider said settled on the payout answer itself: still not a settlement. */
export const STATE_SUBMITTED_PROVIDER_REPORTED =
  "Enviado · el proveedor informó liquidación; falta la confirmación firmada.";

/** `Cotizado · {Bs} a tasa {rate}`; the rate is omitted when there was no conversion. */
export function stateQuoted(deliverBsMinor: number, rateValue: string | null): string {
  const amount = formatBsMinor(deliverBsMinor);
  const rate = formatRate(rateValue);
  return rate === null ? `Cotizado · ${amount}` : `Cotizado · ${amount} a tasa ${rate}`;
}

/** `Falló: {reason}` — the provider's stable code, never a fabricated sentence. */
export function stateFailed(reason: string): string {
  return `Falló: ${reason}`;
}

/** Refusal copy by code. Every code has a sentence, so no screen prints a raw code. */
export const ERROR_COPY: Record<BolivarErrorCode, string> = {
  PILOT_NO_KEY: "Falta la clave del proveedor: el flujo queda en piloto y no sale a la red.",
  HOST_NOT_SANDBOX: "Solo se permite el entorno de pruebas del proveedor. El pago no se envió.",
  LIVE_KEY_REFUSED:
    "La clave configurada no es de una cuenta de pruebas. Este piloto no mueve dinero real, así que no se envía nada.",
  ORDER_NOT_RELEASED: "El pedido todavía no está liberado: no hay nada que cobrar en bolívares.",
  ORDER_REF_REQUIRED: "Falta la referencia del pedido.",
  ORDER_VERIFICATION_UNAVAILABLE:
    "No se pudo verificar en la cadena el monto liberado de este pedido, así que no se cotiza.",
  AMOUNT_MISMATCH: "El monto del pedido no coincide con el monto liberado verificado.",
  SUPPLIER_NOT_VERIFIED:
    "El proveedor no está verificado, activo y vigente. No se dispersa nada hasta que lo esté.",
  AMOUNT_INVALID: "El monto liberado no es un número válido de unidades enteras.",
  AMOUNT_BELOW_MINIMUM:
    "El monto queda por debajo del mínimo por operación del proveedor. Deja margen o agrupa pedidos.",
  AMOUNT_ABOVE_LIMIT:
    "El monto supera el tope por operación de Pago Móvil. Se necesita otra vía para el excedente.",
  QUOTE_REQUIRED: "Primero cotiza: el pago toma el monto de la cotización.",
  QUOTE_EXPIRED: "La cotización venció (dura alrededor de un minuto). Cotiza de nuevo, es gratis.",
  DUPLICATE_INTENT: "Este pedido ya tiene un pago en curso o liquidado.",
  PROVIDER_REJECTED: "El proveedor rechazó el pago; el monto no se debitó.",
  NETWORK_UNCERTAIN:
    "La llamada no respondió. Reintentar la misma cotización es seguro; no se paga dos veces.",
  PROVIDER_ERROR: "El proveedor respondió con un error. No se envió ningún pago nuevo.",
  NO_PAYMENT_ID: "Todavía no hay un identificador de pago que consultar.",
  WEBHOOK_INVALID_SIGNATURE: "La notificación no trae una firma válida; se descartó.",
  WEBHOOK_STALE_TIMESTAMP: "La notificación llegó fuera de la ventana de tiempo permitida.",
  WEBHOOK_UNKNOWN_PAYMENT: "La notificación no corresponde a ningún pago de este piloto.",
  SANDBOX_ONLY: "El ayudante de liquidación solo existe en el sandbox.",
};

/**
 * The one line that renders an intent. Reading order: what happened, then the
 * amount, then the reason. The green label exists only for `settled`, and it always
 * names the sandbox.
 */
export function intentHeadline(intent: BolivarPayoutIntent): string {
  switch (intent.state) {
    case "piloto":
      return MODE_CHIP_PILOT;
    case "draft":
      return "Sin cotizar todavía";
    case "quoted":
      return intent.deliverBsMinor === null
        ? "Cotizado"
        : stateQuoted(intent.deliverBsMinor, intent.rateValue);
    case "submitted":
      if (intent.providerStatus === "settled") return STATE_SUBMITTED_PROVIDER_REPORTED;
      return STATE_SUBMITTED;
    case "unknown":
      return STATE_UNKNOWN;
    case "settled":
      return STATE_SETTLED;
    case "reversed":
      return intent.providerReason === null
        ? STATE_REVERSED
        : `${STATE_REVERSED} · ${intent.providerReason}`;
    case "failed":
      return stateFailed(intent.providerReason ?? intent.errorCode ?? "rechazado");
    default:
      return STATE_SUBMITTED;
  }
}

/** Tone for the state pill: green is reserved for a verified settlement. */
export function intentTone(intent: BolivarPayoutIntent): "ok" | "warn" | "alert" | "neutral" {
  if (intent.state === "settled") return "ok";
  if (intent.state === "failed" || intent.state === "reversed") return "alert";
  if (intent.state === "submitted" || intent.state === "unknown") return "warn";
  return "neutral";
}

/** The masked destination line, guarded against a raw value ever appearing here. */
export function beneficiaryLine(intent: BolivarPayoutIntent): string {
  const { fullName, documentMasked, phoneMasked } = intent.beneficiary;
  return assertNoRawBeneficiary(`${fullName} · ${documentMasked} · ${phoneMasked}`);
}

/**
 * The sandbox receipt reference, when the provider gave one. It is `SIM-…` in this
 * environment, and saying so is the difference between a demo and a claim.
 */
export function settlementReferenceLine(intent: BolivarPayoutIntent): string | null {
  const reference = intent.institutionReference;
  if (reference === null || reference === "") return null;
  return `Referencia sandbox: ${reference}`;
}

/** Footer disclaimer of the card. Not a label: the mandatory disclosure stays. */
export const CARD_DISCLAIMER =
  "Montos en dólares digitales de prueba. No es dinero real y no se mueve dinero real.";
