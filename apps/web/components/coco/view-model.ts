/**
 * View model for the /coco shells and the embedded checkout rail (spec 008 §5.1).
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
  customer_checkout_pm: "Cobro al cliente por Pago Móvil",
  borrower_daily_close: "Cierre del día",
  funder_funding_ramp: "Fondeo de un Pact",
  supplier_payout_bs: "Liquidación del proveedor",
};

export const STATE_LABEL: Record<CocoPreviewState, string> = {
  draft: "Borrador",
  quoted: "Listo para simular",
  awaiting_coco_approval: "Esperando tu aprobación en Coco",
  submitted_to_coco: "Enviado a Coco",
  processing: "En proceso en Coco",
  reconciliation_required: "Falta confirmar",
  settled: "Completado",
  simulated_processing: "En proceso (simulado)",
  simulated_reconciled: "Conciliado en el piloto",
  no_bridge_blocked: "Sin la app de Coco",
  rejected_by_user: "Cancelado por ti",
  quote_expired: "Referencia vencida",
  refunded_verified: "Devuelto por Coco",
  failed_retryable: "No se pudo completar",
  failed_terminal: "No se pudo completar",
  blocked_unverified: "Bloqueado · sin verificar",
};

/** True only for the pilot states: nothing real moved in either of them. */
export function isSimulatedState(state: CocoPreviewState): boolean {
  return state === "simulated_processing" || state === "simulated_reconciled";
}

/**
 * True while the leg is still open. `processing` is deliberately included: the
 * documented call has no finality channel, so an accepted request is not an
 * ending (spec 008 §5.2).
 */
export function isPendingState(state: CocoPreviewState): boolean {
  return (
    state === "processing" ||
    state === "reconciliation_required" ||
    state === "simulated_processing" ||
    state === "awaiting_coco_approval" ||
    state === "submitted_to_coco"
  );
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
