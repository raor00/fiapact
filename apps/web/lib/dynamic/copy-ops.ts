/**
 * Ops feedback copy (spec 009 §5): funder, supplier, officer and audit.
 *
 * Same honesty rule as the borrower table: an amount only appears when the event
 * carried one. These surfaces may name the canonical event through the gloss in
 * `lib/chain/event-labels`, but the sentence itself stays plain.
 */

import { eventGloss } from "../chain/event-labels";
import { PILOT_LC } from "../honesty-labels";
import type { UiEvent } from "./events";
import type { ToastLine } from "./copy-borrower";

const SUPPLIER = "Distribuidora Aurora";

export function opsToast(event: UiEvent): ToastLine | null {
  const amount = event.amount;
  switch (event.name) {
    case "PactCreated":
      return { message: "Pact creado.", tone: "neutral" };

    case "TermsConfirmed":
      return { message: "Términos confirmados por el comercio.", tone: "neutral" };

    case "PactFunded":
      return {
        message: amount
          ? `Pact fondeado · ${amount} en dólares digitales de prueba.`
          : "Pact fondeado en dólares digitales de prueba.",
        tone: "ok",
      };

    case "OrderPlaced":
      return { message: "Pedido creado.", tone: "neutral" };

    case "OrderEscrowed":
      return {
        message: amount
          ? `Pedido en custodia · ${amount} esperan el envío.`
          : "Pedido en custodia, esperando el envío.",
        tone: "neutral",
      };

    case "OrderShipped":
      return { message: `${SUPPLIER} marcó el pedido como enviado.`, tone: "neutral" };

    case "DeliveryConfirmed":
      return { message: "Entrega confirmada por el comercio.", tone: "neutral" };

    case "EscrowReleased":
      return {
        message: amount
          ? `Custodia liberada · ${amount} pagados a ${SUPPLIER}.`
          : `Custodia liberada a favor de ${SUPPLIER}.`,
        tone: "ok",
      };

    case "OrderRefunded":
      return {
        message: amount
          ? `Pedido reembolsado por no envío · ${amount} devueltos al fondeador.`
          : "Pedido reembolsado por no envío; el dinero volvió al fondeador.",
        tone: "warn",
      };

    case "DisputeOpened":
      return { message: "Disputa abierta · el oficial debe resolver todo o nada.", tone: "warn" };

    case "DisputeResolved":
      return { message: "Disputa resuelta por el oficial.", tone: "neutral" };

    case "SaleSplit":
    case "SaleRecorded":
      return null;

    case "DayClosed":
      return { message: "Cierre del día registrado.", tone: "ok" };

    case "LineFrozen":
    case "LineLocked":
      return { message: "Línea congelada · se siguen aceptando pagos.", tone: "warn" };

    case "LineReleased":
      return { message: "Línea reactivada por el oficial.", tone: "ok" };

    case "PactDefaulted":
      return { message: "Pact marcado como incumplido.", tone: "warn" };

    case "LevelChanged":
    case "LevelUpdated":
      return { message: "Nivel actualizado.", tone: "ok" };

    case "PactEvaluated":
      return { message: "Pact evaluado por el programa.", tone: "neutral" };

    case "SupplierPaid":
      return {
        message: amount ? `Pago al proveedor registrado · ${amount}.` : "Pago al proveedor registrado.",
        tone: "neutral",
      };

    case "SupplierStatusChanged":
      return { message: "Estado del proveedor actualizado.", tone: "neutral" };

    case "restock-policy-set":
      return { message: `Política de reposición activada (${PILOT_LC}).`, tone: "neutral" };

    case "restock-policy-revoked":
      return { message: `Política de reposición apagada (${PILOT_LC}).`, tone: "warn" };

    case "agents-paused":
      return { message: `Todos los agentes están en pausa (${PILOT_LC}).`, tone: "warn" };

    case "reserve-funded":
      return { message: `Reserva de ventas propias fondeada (${PILOT_LC}).`, tone: "neutral" };

    default:
      return { message: eventGloss(event.name), tone: "neutral" };
  }
}
