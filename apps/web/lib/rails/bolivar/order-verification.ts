/**
 * Server-side truth for the payout decision (spec 014 §2: "For an order whose
 * escrow is **released**").
 *
 * The browser is not allowed to say which order is released or how much was
 * released: the card's values are a display hint, and a POST can carry anything.
 * This module reads the order from the adapter the rest of the app reads — the
 * fixture adapter in the demo, the live adapter when the cluster is wired — and
 * returns the state and the released amount that the program actually holds.
 *
 * Two consequences worth naming:
 *
 *  - the released amount comes from `PactDetail.releasedToSupplierBaseUnits`, the
 *    same figure the supplier portal prints, so a quote can never be built on a
 *    number someone typed into a form;
 *  - an order the adapter cannot resolve, or whose released amount is not
 *    representable (the agent's restock order has no Pact detail), is refused
 *    instead of guessed. Nothing here touches the network: the fixture adapter is
 *    in memory, and the live adapter is the app's own RPC read.
 */

import type { ChainAdapter } from "../../chain/adapter-core";
import type { OrderState } from "../../chain/types";

/**
 * Supplier eligibility, read from the same adapter. `docs/compliance.md` §11.1
 * restricts disbursement to a KYB-verified, active, unexpired supplier, and the
 * provider does no KYB at all: that check is ours or it does not happen.
 */
export type VerifiedSupplier = {
  label: string;
  status: "active" | "frozen" | "offboarded";
  kybVerified: boolean;
  verificationExpiresAtUnix: number;
};

/** What the server is willing to believe about one order. */
export type VerifiedOrder = {
  orderRef: string;
  /** Program state, from the adapter. */
  state: OrderState;
  /** KYB/status/expiry of the supplier the order pays. */
  supplier: VerifiedSupplier;
  /**
   * Integer USDC base units released to the supplier, or null when the adapter
   * has no released figure for this order (it then cannot be quoted at all).
   */
  releasedBaseUnits: string | null;
};

/** Resolve an order by its human reference, e.g. "PO-1042-1". */
export type OrderLookup = (orderRef: string) => Promise<VerifiedOrder | null>;

/**
 * Adapter-backed lookup. It reads the same `getPact`/`getRestockOrder` calls the
 * supplier portal already makes, so there is one definition of "released" in the
 * app and it is not the caller's.
 */
export function createChainOrderLookup(adapter: ChainAdapter): OrderLookup {
  return async (orderRef: string) => {
    const ref = orderRef.trim();
    if (ref === "") return null;

    const profile = await adapter.getSupplier();
    const supplier: VerifiedSupplier = {
      label: profile.supplierLabel,
      status: profile.status,
      kybVerified: profile.kybVerified,
      verificationExpiresAtUnix: profile.verificationExpiresAtUnix,
    };

    // The agent-originated restock order carries no Pact, so no released figure.
    const restock = await adapter.getRestockOrder();
    if (restock !== null && restock.poRef === ref) {
      return { orderRef: ref, state: restock.state, releasedBaseUnits: null, supplier };
    }

    const pacts = await adapter.listPacts();
    for (const summary of pacts) {
      const detail = await adapter.getPact(summary.pactRef);
      const order = detail?.order ?? null;
      if (order === null || order.poRef !== ref) continue;
      return {
        orderRef: ref,
        state: order.state,
        releasedBaseUnits: detail?.releasedToSupplierBaseUnits ?? null,
        supplier,
      };
    }
    return null;
  };
}
