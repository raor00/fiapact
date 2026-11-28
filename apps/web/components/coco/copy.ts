/**
 * Copy surface for the /coco shells (spec 008 §8.2).
 *
 * The approved rail strings have exactly one owner: `lib/rails/coco/copy.ts`,
 * which the rail lane ships with the domain. This module re-exports them so the
 * screens import from one place, and adds only the strings that belong to the
 * WebView shell itself (a sale label, the roadmap notice, one guardrail).
 *
 * Nothing here is a fallback or a paraphrase: if the rail changes a disclosure,
 * every screen below /coco changes with it.
 */

export {
  BENEFICIARY_LABELS,
  DAILY_CLOSE_CTA,
  DAILY_CLOSE_PENDING_LABEL,
  ERROR_COPY,
  NO_BRIDGE_NOTICE,
  PILOT_BADGE,
  PILOT_FOOTER_DISCLOSURE,
  QUOTE_DISCLAIMER,
  RAIL_OFF_NOTICE,
  SIMULATED_RECEIPT_BADGE,
  SUPPLIER_PAYOUT_BLOCKED,
  SUPPLIER_PAYOUT_CTA,
  supplierActivityNote,
  borrowerCloseActivityNote,
  funderActivityNote,
} from "../../lib/rails/coco/copy";

/** Counter/QR sale label (spec 008 §6.2 #2). Shell-owned: the rail has no sale label. */
export const CHECKOUT_SIMULATED = "Pago simulado · datos de prueba";

/** Extra beneficiary label for the routing entity. */
export const ENTITY_LABEL = "Entidad receptora";

/** Screen-only roadmap notice for Andreína (spec 008 §6.2 #5). */
export const SCREEN_ONLY_NOTICE = "SOLO PANTALLA · HOJA DE RUTA — REQUIERE REVISIÓN LEGAL";

/** Nobody receives Pact credit money in cash; the payout leg is supplier-only. */
export const SUPPLIER_ONLY_NOTE =
  "Este paso es solo para el proveedor que ya entregó. El dinero del Pact nunca se entrega en efectivo a quien pide el fiado.";

/** Non-PII activity note for a sale paid at the counter (shell-owned). */
export function checkoutActivityNote(): string {
  return "Fiapact · Venta y abono a tu Pact";
}
