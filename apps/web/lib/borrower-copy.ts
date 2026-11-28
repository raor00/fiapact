/**
 * Exact mandated borrower copy (spec 004 §5.1 and §5.3).
 *
 * One file, one line per phrase, so an automated grep can prove the wording
 * without parsing JSX. Screens import these constants instead of retyping the
 * sentences, which keeps every surface saying the same thing.
 *
 * Plain Venezuelan Spanish. English comments, as usual.
 */

/** Delivery escrow, required on the catalog proposal, the Pact banner and the supplier view. */
export const CUSTODY = "custodia del programa hasta que confirmes";

/** Supplier catalog, required as the catalog subtitle and the funder catalog badge. */
export const CATALOG_SUBTITLE = "catálogo de proveedores verificados";

/** Restock agent, required as the restock subtitle and policy summary. */
export const RESTOCK_SUBTITLE = "reposición automática dentro de tus topes; tú confirmas lo que llega";

/** Confirmation guardrail, required right above the release button. */
export const CONFIRM_GUARDRAIL = "Confirma solo si revisaste la mercancía.";

/** Test currency, required on funding, reserve and footer disclosures. */
export const TEST_CURRENCY = "dólares digitales de prueba";

/**
 * The catalog proposal sentence, exactly as approved in spec 004 §5.3, with the
 * product noun and the pronoun agreement parameterized: the catalog also sells
 * boxes and course seats, so a hardcoded "forros" was wrong for every other SKU.
 */
export function proposalText(qty: number, supplierLabel: string, itemNoun: string): string {
  const subject = qty === 1 ? "lo" : "los";
  return `Te pagamos ${subject} ${qty} ${itemNoun} directo a ${supplierLabel}. El dinero queda en custodia del programa hasta que confirmes que llegaron bien. Lo devuelves con un porcentaje de cada venta.`;
}

/** Escrowed order status sentence (hour is filled by the caller). */
export function escrowedStatusText(supplierLabel: string, shipByTime: string): string {
  return `Pagado y en custodia · El dinero está en custodia del programa hasta que confirmes. ${supplierLabel} tiene hasta las ${shipByTime} para enviar.`;
}

/** Shipped order status sentence. */
export function shippedStatusText(supplierLabel: string): string {
  return `Enviado · ${supplierLabel} avisó que despachó tu pedido. Revísalo al recibirlo.`;
}

/** Frozen line notice. */
export const FROZEN_NOTICE =
  "Tu línea está pausada porque quedó un cierre pendiente. Aún puedes pagar lo que debes; cuando estés al día, el oficial la reactiva.";

/** Agent reserve label. */
export const RESERVE_LABEL =
  "Tu reserva de ventas (solo tu propio dinero; nunca dinero del fondeador)";

/** Agent off confirmation. */
export const AGENT_OFF_STATE = "Reposición automática apagada. No se hará ningún pedido nuevo.";
