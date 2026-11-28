/**
 * Borrower feedback copy (spec 009 §5), plain Venezuelan Spanish.
 *
 * Rules this table exists to enforce:
 *  - no technical vocabulary: no keys, no network names, no proof references;
 *  - no invented figures: an amount only appears when the event carried one;
 *  - green only for a state the borrower actually reached (released, paid,
 *    closed, level up). A refund is amber, never green.
 *
 * `null` means "no toast": counters that only drive a row flash stay silent so
 * two events of the same action never stack two sentences.
 */

import { AGENT_OFF_STATE, FROZEN_NOTICE } from "../borrower-copy";
import type { UiEvent } from "./events";

export type ToastTone = "neutral" | "ok" | "warn" | "alert";

export type ToastLine = { message: string; tone: ToastTone };

const SUPPLIER = "Distribuidora Aurora";

export function borrowerToast(event: UiEvent): ToastLine | null {
  const amount = event.amount;
  switch (event.name) {
    case "PactCreated":
    case "TermsConfirmed":
      return { message: "Tu pedido quedó anotado con sus condiciones.", tone: "neutral" };

    case "PactFunded":
      return { message: "Tu Pact ya tiene fondeo.", tone: "ok" };

    case "OrderPlaced":
      return { message: "Pedido creado. Falta que lo paguen para guardarlo.", tone: "neutral" };

    case "OrderEscrowed":
      return {
        message:
          "Pagado y en custodia. El dinero está en custodia del programa hasta que confirmes.",
        tone: "neutral",
      };

    case "OrderShipped":
      return {
        message: `${SUPPLIER} avisó que despachó tu pedido. Revísalo al recibirlo.`,
        tone: "neutral",
      };

    case "DeliveryConfirmed":
      return { message: "Anotamos que el pedido llegó.", tone: "neutral" };

    case "EscrowReleased":
      return {
        message: amount
          ? `Listo: confirmaste la entrega. ${SUPPLIER} ya cobró ${amount}.`
          : `Listo: confirmaste la entrega. El dinero guardado ya se le pagó a ${SUPPLIER}.`,
        tone: "ok",
      };

    case "OrderRefunded":
      return {
        message: `${SUPPLIER} no envió a tiempo. El dinero volvió a quien lo fondeó.`,
        tone: "warn",
      };

    case "DisputeOpened":
      return {
        message: "Avisamos al oficial. El dinero sigue guardado hasta que decida.",
        tone: "warn",
      };

    case "DisputeResolved":
      return { message: "El oficial ya resolvió tu caso.", tone: "neutral" };

    case "SaleSplit":
      return {
        message: "Venta cobrada. Una parte ya se fue a devolver tu Pact.",
        tone: "ok",
      };

    case "SaleRecorded":
      return null;

    case "DayClosed":
      return { message: "Cerraste el día. Estás al día.", tone: "ok" };

    case "LineFrozen":
    case "LineLocked":
      return { message: FROZEN_NOTICE, tone: "warn" };

    case "LineReleased":
      return { message: "El oficial reactivó tu línea.", tone: "ok" };

    case "LevelChanged":
    case "LevelUpdated":
      return {
        message: "¡Subiste de nivel! Ya puedes pedir más por Pact.",
        tone: "ok",
      };

    case "PactDefaulted":
      return { message: "El oficial cerró este Pact. Revisa con él qué sigue.", tone: "warn" };

    case "restock-policy-set":
      return { message: "La reposición automática quedó activada.", tone: "neutral" };

    case "restock-policy-revoked":
    case "agents-paused":
      return { message: AGENT_OFF_STATE, tone: "warn" };

    case "reserve-funded":
      return { message: "Guardaste plata en tu reserva de ventas.", tone: "neutral" };

    default:
      return null;
  }
}
