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

/*
 * Level ladder (spec 011 §4 A). The borrower's own ladder, in plain Spanish:
 * no network names, no keys, no proofs, no figures beyond the pilot's design
 * values. It lives here because this file is covered by the jargon and address
 * gates of `scripts/check-copy.mjs`.
 */

/** Ladder title, mounted inside Carmen's "negocio" tab only. */
export const LEVEL_LADDER_TITLE = "Tu camino de niveles";

export const LEVEL_LADDER_SUBTITLE =
  "Tu nivel sube solo cuando confirmas tus entregas y devuelves a tiempo. Nadie lo negocia ni se compra.";

/** Tag on every figure that is a pilot design value, not a market one. */
export const LEVEL_DESIGN_TAG = "Valores de diseño";

/** Rung states, in the borrower's words. */
export const LEVEL_RUNG_ONE = "Inicio verificado";
export const LEVEL_RUNG_TWO = "Al completar un Pact a tiempo con entrega confirmada";
export const LEVEL_RUNG_THREE = "Historial constante sin atrasos ni disputas perdidas";
export const LEVEL_RUNG_TOP = "Por definir (TBD)";
export const LEVEL_RUNG_TOP_NOTE =
  "En este piloto repite US$500; condiciones adicionales por definir.";

/** The three rules, as approved. */
export const LEVEL_RULE_UP =
  "Cómo subes: confirma que tu mercancía llegó bien, cierra tus ventas a tiempo y devuelve tu Pact completo.";
export const LEVEL_RULE_FREEZE =
  "Qué te frena: un cierre atrasado pausa tu línea y detiene el avance hasta ponerte al día.";
export const LEVEL_RULE_DROP =
  "Qué te baja: un incumplimiento baja tu nivel en uno y bloquea la línea.";

/** Line-state badges. Unsoftened on purpose. */
export const LEVEL_BADGE_PAUSED = "Pausado por cierre pendiente";
export const LEVEL_BADGE_LOCKED = "Línea bloqueada";

/** Counters, in plain words. */
export const LEVEL_COUNTER_CLOSED = "Pacts pagados completos";
export const LEVEL_COUNTER_ON_TIME = "Pagos a tiempo";
export const LEVEL_COUNTER_DELIVERIES = "Entregas confirmadas por ti";
export const LEVEL_COUNTER_LATE = "Cierres atrasados";
export const LEVEL_COUNTER_DISPUTES = "Disputas perdidas";
export const LEVEL_COUNTERS_UNAVAILABLE =
  "Todavía no pudimos leer tus contadores. Tu nivel es el que ves arriba.";

/** Closing disclosure, exact wording. */
export const LEVEL_DISCLOSURE =
  "Los topes son valores de diseño del piloto en dólares digitales de prueba. Personas y negocios ficticios.";

