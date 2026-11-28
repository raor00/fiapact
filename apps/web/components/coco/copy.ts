/**
 * Copy surface for the internal Coco integration harness (spec 008 §7).
 *
 * The approved rail strings have exactly one owner: `lib/rails/coco/copy.ts`,
 * which the rail lane ships with the domain. This module re-exports them so the
 * screens import from one place, and adds only the strings that belong to the
 * harness itself.
 *
 * Product constraint (Rafael, 2026-11-28): the MVP lives entirely inside
 * Fiapact. Nothing here sells a separate surface or a distribution story;
 * `/coco/*` is an internal test bench and every screen says so.
 */

export {
  BENEFICIARY_LABELS,
  CHECKOUT_ACTIVITY_NOTE,
  CUSTOMER_CHECKOUT_CTA,
  CUSTOMER_CHECKOUT_NOTE,
  CUSTOMER_CHECKOUT_PILL,
  DAILY_CLOSE_CTA,
  DAILY_CLOSE_PENDING_LABEL,
  ERROR_COPY,
  IN_APP_ONLY_NOTE,
  NO_BRIDGE_NOTICE,
  PILOT_BADGE,
  PILOT_FOOTER_DISCLOSURE,
  PROCESSING_NOTE,
  PROCESSING_PENDING_LABEL,
  QUOTE_DISCLAIMER,
  RAIL_OFF_NOTICE,
  RECONCILIATION_PENDING_NOTE,
  RECONCILE_CTA,
  RECONCILE_STEP_NOTE,
  SIMULATED_RECONCILED_BADGE,
  SIMULATED_RECONCILED_TITLE,
  SIMULATED_RECEIPT_BADGE,
  SUPPLIER_PAYOUT_BLOCKED,
  SUPPLIER_PAYOUT_CTA,
  SUPPLIER_PAYOUT_UNVERIFIED,
  borrowerCloseActivityNote,
  funderActivityNote,
  supplierActivityNote,
} from "../../lib/rails/coco/copy";

/** Top bar of the harness, above the pilot bar. Nothing here is a product. */
export const HARNESS_BANNER = "ENTORNO INTERNO DE INTEGRACIÓN · NO ES UN PRODUCTO · DATOS DE PRUEBA";

/** What the harness is, in one sentence, before any number on the screen. */
export const HARNESS_NOTE =
  "Esta pantalla es el entorno interno de pruebas de Fiapact para la integración del medio de pago. El producto es Fiapact: aquí no se entra a otra aplicación.";

/** The product statement, repeated where a screenshot could be misread. */
export const PRODUCT_IS_FIAPACT =
  "El producto es Fiapact. Coco es el medio de pago, no una pantalla aparte.";

/** Why these routes exist at all: they are a bench for embeddable pieces. */
export const HARNESS_EMBED_NOTE =
  "Estos componentes son los mismos que se usan dentro de las pantallas de Fiapact (cobro, Pact, proveedor y fondeo). Este recorrido existe solo para probarlos; no es un producto aparte.";

/** Badge for a capability the public documentation does not prove. */
export const UNVERIFIED_BADGE = "No verificado";

/** Extra beneficiary label for the receiving entity. */
export const ENTITY_LABEL = "Entidad receptora";

/** Screen-only roadmap notice for Andreína (spec 008 §6.2 #5). */
export const SCREEN_ONLY_NOTICE = "SOLO PANTALLA · HOJA DE RUTA — REQUIERE REVISIÓN LEGAL";

/** Nobody receives Pact credit money in cash; the settlement leg is supplier-only. */
export const SUPPLIER_ONLY_NOTE =
  "Este paso es solo para el proveedor que ya entregó. El dinero del Pact nunca se entrega en efectivo a quien pide el fiado.";
