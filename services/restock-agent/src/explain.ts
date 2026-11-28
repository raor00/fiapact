/**
 * Plain-language explanations (spec 003 section 11.2, last line of the loop).
 *
 * Two audiences, two texts, one source of numbers:
 *   - the BORROWER text is product copy: plain Venezuelan Spanish, no wallet,
 *     no blockchain, no hash, no PDA, no transaction. It only says what was
 *     restocked and why, with the real amounts.
 *   - the OPERATOR text is a one-line English diagnostic for logs and tests.
 *
 * Everything here is derived from the decision's own facts. Nothing is
 * recomputed and nothing is invented: if a number is missing, the sentence
 * drops it instead of guessing.
 */

import { formatUsd } from "./money.ts";
import type { Decision, OrderIntent, SkipDecision, SkipCode } from "./evaluate.ts";

/** Optional off-chain display names (the chain stores only hashes/codes). */
export interface DisplayNames {
  /** Human name of the SKU from the catalog, e.g. "forros para iPhone". */
  skuName?: string;
  /** Human name of the supplier from the catalog, e.g. "Distribuidora Aurora". */
  supplierName?: string;
}

function skuLabel(intent: OrderIntent, names?: DisplayNames): string {
  return names?.skuName ?? intent.skuCode;
}

function supplierLabel(intent: OrderIntent, names?: DisplayNames): string {
  return names?.supplierName ?? "tu proveedor verificado";
}

/**
 * Borrower-facing explanation of one order the agent just placed (or, in
 * dry-run, would place). Spanish, plain, amounts only.
 */
export function explainOrder(intent: OrderIntent, names?: DisplayNames): string {
  const f = intent.facts;
  const sold = f.effectiveSold ?? f.soldSinceRestock;
  const leftover = f.reserveBalance === undefined ? undefined : f.reserveBalance - intent.total;

  const parts: string[] = [];
  parts.push(
    `Repuse ${intent.qty} ${skuLabel(intent, names)} de ${supplierLabel(intent, names)}: ` +
      `vendiste ${sold ?? "?"} desde la última reposición y te quedaban ${f.onHand ?? "?"} ` +
      `(repongo cuando te quedan ${f.reorderPoint ?? "?"} o menos).`,
  );
  parts.push(
    `Costo ${formatUsd(intent.total)}; tu tope por pedido es ${formatUsd(f.perOrderCap ?? 0n)} ` +
      `y el de hoy ${formatUsd(f.dailyCap ?? 0n)}.`,
  );
  if (leftover !== undefined && leftover >= 0n) {
    parts.push(`Te quedan ${formatUsd(leftover)} en tu saldo de reposición.`);
  }
  parts.push("El dinero queda en custodia hasta que confirmes que llegó bien.");
  return parts.join(" ");
}

/** Borrower-facing reason why nothing was ordered for this line. */
const SKIP_COPY: Record<SkipCode, string> = {
  // policy-level
  PolicyRevoked: "Apagaste la reposición automática, así que no pido nada.",
  PolicyInactive: "Tu reposición automática está en pausa, así que no pido nada.",
  AgentNotDelegate: "Esta política no está asignada a este agente.",
  UnsupportedFundingSource: "Esta forma de financiar la reposición todavía no está disponible.",
  TooManyPolicyLines: "La política tiene más productos de los permitidos; no pido nada.",
  BorrowerNotAttested: "Tu cuenta todavía no está verificada, así que no puedo reponer.",
  BorrowerFrozen: "Tu línea está congelada por un cierre atrasado; hay que resolverlo antes de reponer.",
  BorrowerLocked: "Tu línea está bloqueada; hablá con el equipo antes de reponer.",
  BorrowerLevelZero: "Todavía no tenés nivel, así que no hay tope disponible para reponer.",
  BorrowerKindNotAllowed: "Este tipo de cuenta no usa reposición automática.",
  MaxOpenOrdersReached: "Ya tenés un pedido abierto; espero a que llegue antes de pedir otro.",
  // line-level
  ListingNotActive: "El producto no está disponible en el catálogo ahora mismo.",
  SupplierFrozen: "El proveedor está congelado; no le compro nada hasta que se resuelva.",
  SupplierOffboarded: "El proveedor ya no trabaja con nosotros.",
  SupplierKybExpired: "La verificación del proveedor venció; no le compro nada.",
  InvalidPolicyLine: "La configuración de este producto está mal; no pido nada.",
  OrderInFlight: "Ya hay un pedido de este producto en camino.",
  AboveReorderPoint: "Todavía te queda suficiente mercancía.",
  VerifiedSalesUnknown: "No tengo el dato de ventas verificadas de este producto; no pido nada.",
  NothingSoldSinceRestock: "No registraste ventas de este producto desde la última reposición.",
  OutOfStock: "El proveedor no tiene cantidad suficiente para el mínimo de compra.",
  QtyBelowMinOrder: "La cantidad que puedo reponer no llega al mínimo del proveedor.",
  PerOrderCapExceeded: "El pedido supera el tope que pusiste por pedido.",
  DailyCapExceeded: "Ya usaste el tope de hoy; repongo mañana.",
  LevelLimitExceeded: "El pedido supera el tope de tu nivel actual.",
  InsufficientReserve: "Falta saldo en tu reserva de reposición para pagar este pedido.",
};

export function explainSkip(decision: SkipDecision): string {
  return SKIP_COPY[decision.code];
}

/** One-line English diagnostic for logs: never the borrower-facing text. */
export function describeDecision(decision: Decision, names?: DisplayNames): string {
  if (decision.kind === "order") {
    return (
      `order line=${decision.lineIndex} sku=${decision.skuCode} qty=${decision.qty} ` +
      `unit=${formatUsd(decision.unitPrice)} total=${formatUsd(decision.total)} ` +
      `supplier=${names?.supplierName ?? decision.supplier}`
    );
  }
  const where = decision.lineIndex === null ? "policy" : `line=${decision.lineIndex}`;
  return `skip ${where} code=${decision.code}`;
}

export { SKIP_COPY };
