/**
 * What a requested action means once the adapter answered (spec 009 §3 D1).
 *
 * Fixture mode has no chain to listen to, so the bus is fed from the one place
 * that already knows an action happened: the adapter result. Only
 * `status: "simulated"` travels — `unsigned` and `rejected` change no state and
 * must not produce a toast, a dock move or a stepper step (spec 006 C1).
 *
 * The names come from `CanonicalEvent` where the program really emits one, and
 * from a kebab-case local key where the pilot only simulates (restock, agents).
 */

import type { ActionResult, ChainAction } from "../chain/types";
import { uiEventBus } from "./event-bus";
import type { UiEventName, UiOrigin } from "./events";

type Feedback = { name: UiEventName; origin: UiOrigin };

/** The events one action produces, in the order the program emits them. */
export function feedbackFor(action: ChainAction): Feedback[] {
  switch (action.type) {
    case "request-catalog-order":
      return [
        { name: "PactCreated", origin: "quien-pide" },
        { name: "OrderPlaced", origin: "quien-pide" },
      ];
    case "confirm-terms":
      return [{ name: "TermsConfirmed", origin: "quien-pide" }];
    case "fund-and-escrow":
      return [
        { name: "PactFunded", origin: "fondeador" },
        { name: "OrderEscrowed", origin: "fondeador" },
      ];
    case "mark-shipped":
      return [{ name: "OrderShipped", origin: "proveedor" }];
    case "confirm-delivery":
      return [
        { name: "DeliveryConfirmed", origin: "quien-pide" },
        { name: "EscrowReleased", origin: "proveedor" },
      ];
    case "open-dispute":
      return [{ name: "DisputeOpened", origin: "quien-pide" }];
    case "resolve-dispute":
      return [{ name: "DisputeResolved", origin: "oficial" }];
    case "freeze-line":
      if (action.action === "Release") return [{ name: "LineReleased", origin: "oficial" }];
      if (action.action === "WriteOff") return [{ name: "PactDefaulted", origin: "oficial" }];
      return [{ name: "LineFrozen", origin: "oficial" }];
    case "expire-order":
      return [{ name: "OrderRefunded", origin: "proveedor" }];
    case "record-sku-sale":
      return [
        { name: "SaleSplit", origin: "quien-pide" },
        { name: "SaleRecorded", origin: "quien-pide" },
      ];
    case "record-offchain-sale":
      return [{ name: "SaleRecorded", origin: "quien-pide" }];
    case "daily-close":
      return [{ name: "DayClosed", origin: "quien-pide" }];
    case "fund-restock-reserve":
      return [{ name: "reserve-funded", origin: "quien-pide" }];
    case "set-restock-policy":
      return [{ name: "restock-policy-set", origin: "agente" }];
    case "revoke-restock-policy":
      return [{ name: "restock-policy-revoked", origin: "agente" }];
    case "set-agents-paused":
      return [{ name: "agents-paused", origin: "oficial" }];
    case "set-supplier-status":
      return [{ name: "SupplierStatusChanged", origin: "oficial" }];
    default:
      return [];
  }
}

function pactRefOf(action: ChainAction): string | undefined {
  if (!("pactRef" in action)) return undefined;
  const value = (action as { pactRef?: string | null }).pactRef;
  return typeof value === "string" ? value : undefined;
}

/**
 * Broadcast the feedback of a simulated result. Returns the events it accepted,
 * which is what the dock and the stepper read; an `unsigned` or `rejected`
 * result returns an empty list and moves nothing.
 */
export function emitSimulatedResult(result: ActionResult): readonly string[] {
  if (result.status !== "simulated") return [];
  const accepted: string[] = [];
  for (const feedback of feedbackFor(result.action)) {
    const event = uiEventBus.emit({
      name: feedback.name,
      origin: feedback.origin,
      source: "simulated",
      pactRef: pactRefOf(result.action),
    });
    if (event) accepted.push(event.id);
  }
  return accepted;
}
