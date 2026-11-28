/**
 * View model for the /coco shells (spec 008 §7.2).
 *
 * The domain contract lives in `lib/rails/coco/types.ts` and the projection here
 * is derived from it with `Pick`: same field names, same unions, only the fields
 * a screen renders. A real `PaymentIntent` is assignable to `CocoIntentPreview`,
 * so a page can pass one straight to a card when the flow is wired — and no
 * screen can invent a field the domain does not have.
 *
 * Money stays an integer decimal string end to end (spec 008 §7.1). Formatting
 * uses the app-wide Venezuelan rules in `lib/chain/format.ts` (comma decimals) so
 * /coco and /borrower read the same; the rail's own arithmetic replaces nothing
 * here, it only computes the numbers.
 */

import type {
  MaskedBeneficiary,
  PaymentIntent,
  PaymentIntentKind,
  PaymentIntentState,
} from "../../lib/rails/coco/types";
import { formatAmountPlain, formatUsdc } from "../../lib/chain/format";

/** Intent kinds the pilot surface can show. */
export type CocoPreviewKind = PaymentIntentKind;

/** Every state the rail can report, including the ones the pilot never reaches. */
export type CocoPreviewState = PaymentIntentState;

/**
 * Masked destination, narrowed to the three fields a screen may print. The
 * salted digest stays in the rail store and has no representation here.
 */
export type CocoMaskedBeneficiary = Pick<
  MaskedBeneficiary,
  "phoneMasked" | "documentMasked" | "institutionCode"
>;

/** Fields the projection shares with the domain, verbatim. */
type ProjectedFields = Pick<
  PaymentIntent,
  | "intentId"
  | "kind"
  | "state"
  | "simulated"
  | "amountUsdBaseUnits"
  | "indicativeBsMinorUnits"
  | "fxQuoteSource"
  | "opaqueReference"
  | "solanaEntityRef"
  | "caracasDate"
>;

/** A rendered payment intent: domain fields plus the previewed activity note. */
export type CocoIntentPreview = ProjectedFields & {
  /** Non-PII note previewed for the edge activity feed; never sent while simulated. */
  activityNote: string;
  /** Masked destination, or null for the legs that have none (sale, daily close). */
  beneficiary: CocoMaskedBeneficiary | null;
};

export const KIND_LABEL: Record<CocoPreviewKind, string> = {
  supplier_payout_bs: "Liquidación del proveedor",
  borrower_daily_close: "Cierre del día",
  borrower_qr_sale: "Venta cobrada",
  customer_checkout: "Cobro al cliente",
  funder_funding_ramp: "Fondeo de un Pact",
};

export const STATE_LABEL: Record<CocoPreviewState, string> = {
  draft: "Borrador",
  quoted: "Listo para simular",
  awaiting_bridge_approval: "Esperando tu aprobación en Coco",
  submitted_to_coco: "Enviado a Coco",
  coco_escrowed: "En custodia de Coco",
  settled: "Completado",
  simulated_settled: "Simulado",
  no_bridge_blocked: "Sin la app de Coco",
  rejected_by_user: "Cancelado por ti",
  quote_expired: "Referencia vencida",
  coco_escrow_refunded: "Devuelto por Coco",
  failed_retryable: "No se pudo completar",
  failed_terminal: "No se pudo completar",
  reconciliation_mismatch: "En verificación",
};

/** True only for the states that never represent a real payment in the pilot. */
export function isSimulatedState(state: CocoPreviewState): boolean {
  return state === "simulated_settled";
}

/**
 * Fictional test destination for the pilot screens (spec 008 §9): obviously
 * dummy values, mask-shaped, and never stored, logged or sent anywhere.
 */
export const FIXTURE_BENEFICIARY: CocoMaskedBeneficiary = {
  phoneMasked: "0412-***-0000",
  documentMasked: "J-0000****-0",
  institutionCode: "0102",
};

/** `"288000"` -> `"Bs 2.880,00"`. */
export function formatBsMinor(bsMinorUnits: string): string {
  return `Bs ${formatAmountPlain(bsMinorUnits, { decimals: 2, displayDecimals: 2 })}`;
}

/** `"80000000"` -> `"US$80,00"`, the pilot's test-dollar amount. */
export function formatUsdAmount(amountUsdBaseUnits: string): string {
  return formatUsdc(amountUsdBaseUnits);
}
