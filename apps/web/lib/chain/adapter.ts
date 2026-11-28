/**
 * Chain adapter seam (spec 004 §6, WU-6).
 *
 * The UI depends on `ChainAdapter` only. Two implementations exist:
 *
 *  - FixtureAdapter — the labelled demo snapshot. It answers every read and
 *    answers every write with `status: "simulated"`. It never claims a confirmed
 *    chain write, and it never mutates a balance.
 *  - LocalnetAdapter — the seam for the live wiring. It fails closed with a
 *    precise `NotWiredError` until the program instructions and the pinned SDK
 *    exist. Dropping in the real implementation means implementing this class,
 *    not redesigning a screen.
 *
 * Selection happens once, from `NEXT_PUBLIC_FIAPACT_MODE` (default `fixture`).
 */

import { getConfig } from "./cluster";
import {
  AGENT_ACTIVITY,
  ANDREINA_SCREEN_ONLY,
  AUDIT_EVENTS,
  CAST,
  DAILY_CLOSE,
  FIXTURE_CLOCK_UNIX,
  LISTINGS,
  PACTS,
  RESTOCK_POLICY,
  SUPPLIER,
  getRestockOrder as fixtureRestockOrder,
  pactDetail,
} from "./fixtures";
import type {
  ActionResult,
  AgentActivityItem,
  PurchaseOrderView,
  AuditEvent,
  AuditFilters,
  ChainAction,
  ClusterInfo,
  DailyCloseView,
  DataSource,
  Listing,
  PactDetail,
  PactSummary,
  RestockPolicyView,
  SupplierProfileView,
} from "./types";
import type { AppMode } from "./cluster";

export type { AppMode };

export interface ChainAdapter {
  readonly mode: AppMode;
  readonly dataSource: DataSource;

  /** One line the UI shows so nobody mistakes fixture values for live ones. */
  readonly disclosure: string;

  getClusterInfo(): Promise<ClusterInfo>;
  /** Fixture clock, or the cluster clock for the live wiring. */
  now(): Promise<number>;

  listListings(): Promise<Listing[]>;
  listPacts(): Promise<PactSummary[]>;
  getPact(pactRef: string): Promise<PactDetail | null>;
  getSupplier(): Promise<SupplierProfileView>;
  getDailyClose(): Promise<DailyCloseView>;
  getRestockPolicy(): Promise<RestockPolicyView>;
  getAgentActivity(): Promise<AgentActivityItem[]>;
  /** The agent-originated order, when the policy produced one. */
  getRestockOrder(): Promise<PurchaseOrderView | null>;
  getAuditEvents(filters?: AuditFilters): Promise<AuditEvent[]>;

  submit(action: ChainAction): Promise<ActionResult>;
}

/* ------------------------------------------------------------- mapping ---- */

/**
 * Program instructions a live adapter would submit for each UI action. Used by
 * the fixture adapter to be explicit about what is *not* being sent.
 */
export function instructionsFor(action: ChainAction): string[] {
  switch (action.type) {
    case "request-catalog-order":
      return ["create_pact(CatalogOrder)", "create_order"];
    case "confirm-terms":
      return ["confirm_terms"];
    case "fund-and-escrow":
      return ["fund_pact", "escrow_order"];
    case "mark-shipped":
      return ["mark_shipped"];
    case "confirm-delivery":
      return ["confirm_delivery"];
    case "open-dispute":
      return ["open_dispute"];
    case "resolve-dispute":
      return ["resolve_dispute"];
    case "freeze-line":
      return ["freeze_line"];
    case "expire-order":
      return ["expire_order"];
    case "record-sku-sale":
      return ["record_sku_sale", "repay_split"];
    case "record-offchain-sale":
      return ["record_offchain_sale"];
    case "daily-close":
      return ["daily_close"];
    case "fund-restock-reserve":
      return ["fund_restock_reserve"];
    case "set-restock-policy":
      return ["set_restock_policy"];
    case "revoke-restock-policy":
      return ["revoke_restock_policy"];
    case "set-agents-paused":
      return ["set_agents_paused"];
    case "set-supplier-status":
      return ["set_supplier_status"];
    default: {
      const exhaustive: never = action;
      return exhaustive;
    }
  }
}

function filterEvents(events: AuditEvent[], filters?: AuditFilters): AuditEvent[] {
  if (!filters) return events;
  return events.filter((event) => {
    if (filters.pactRef && event.pactRef !== filters.pactRef) return false;
    if (filters.borrowerRef && event.actorRef !== filters.borrowerRef) return false;
    if (filters.supplierRef && event.actorRef !== filters.supplierRef) return false;
    if (filters.origin && filters.origin !== "todos" && event.origin !== filters.origin) {
      return false;
    }
    return true;
  });
}

/* -------------------------------------------------------- fixture adapter --- */

export class FixtureAdapter implements ChainAdapter {
  readonly mode = "fixture" as const;
  readonly dataSource = "fixture" as const;
  readonly disclosure =
    "Modo fixture: valores de prueba con etiqueta. Ninguna acción de esta pantalla se envía al programa todavía.";

  async getClusterInfo(): Promise<ClusterInfo> {
    const config = getConfig();
    return { cluster: config.cluster, rpcUrl: config.rpcUrl, programId: config.programId };
  }

  async now(): Promise<number> {
    return FIXTURE_CLOCK_UNIX;
  }

  async listListings(): Promise<Listing[]> {
    return LISTINGS;
  }

  async listPacts(): Promise<PactSummary[]> {
    return PACTS;
  }

  async getPact(pactRef: string): Promise<PactDetail | null> {
    return pactDetail(pactRef);
  }

  async getSupplier(): Promise<SupplierProfileView> {
    return SUPPLIER;
  }

  async getDailyClose(): Promise<DailyCloseView> {
    return DAILY_CLOSE;
  }

  async getRestockPolicy(): Promise<RestockPolicyView> {
    return RESTOCK_POLICY;
  }

  async getAgentActivity(): Promise<AgentActivityItem[]> {
    return AGENT_ACTIVITY;
  }

  async getRestockOrder(): Promise<PurchaseOrderView | null> {
    return fixtureRestockOrder();
  }

  async getAuditEvents(filters?: AuditFilters): Promise<AuditEvent[]> {
    return filterEvents(AUDIT_EVENTS, filters);
  }

  /**
   * Fixture writes are simulation only. The UI shows the instructions that the
   * live adapter would submit, plus this explicit refusal to pretend.
   */
  async submit(action: ChainAction): Promise<ActionResult> {
    return {
      action,
      status: "simulated",
      simulated: true,
      instructions: instructionsFor(action),
      message:
        "Simulación de pantalla: no se escribió nada en la cadena. Esta acción se conecta al programa en el siguiente paso de integración.",
    };
  }

}

/* --------------------------------------------------------- live adapter ---- */

export class NotWiredError extends Error {
  constructor(what: string) {
    super(
      `${what} is not wired yet. Implement LocalnetAdapter against @fiapact/sdk and the localnet RPC after the explicit dependency-pin GO.`,
    );
    this.name = "NotWiredError";
  }
}

/**
 * The live seam. Implementation checklist (do not redesign the screens):
 *
 * 1. Pin Next/React/TypeScript and add `@solana/web3.js` + `@coral-xyz/anchor`
 *    to apps/web/package.json (needs the explicit GO).
 * 2. `Connection(rpcUrl)` from the cluster config; program id from
 *    `NEXT_PUBLIC_FIAPACT_PROGRAM_ID`.
 * 3. Reads: fetch accounts with `program.account.<name>.fetch` and decode
 *    events with `program.addEventListener` / `getSignaturesForAddress` +
 *    Anchor event parsing. Map them into the exact types in ./types.ts.
 * 4. Writes: map `ChainAction` to the instruction sequence returned by
 *    `instructionsFor`, sign with the server-side session signer (never in the
 *    browser), and return `status: "submitted"` with the real signature.
 * 5. Only then flip `NEXT_PUBLIC_FIAPACT_MODE=live`.
 */
export class LocalnetAdapter implements ChainAdapter {
  readonly mode = "live" as const;
  readonly dataSource = "live" as const;
  readonly disclosure =
    "Modo en vivo: los valores vienen del clúster configurado. Los montos son dólares digitales de prueba.";

  async getClusterInfo(): Promise<ClusterInfo> {
    const config = getConfig();
    return { cluster: config.cluster, rpcUrl: config.rpcUrl, programId: config.programId };
  }

  async now(): Promise<number> {
    throw new NotWiredError("Cluster clock");
  }

  async listListings(): Promise<Listing[]> {
    throw new NotWiredError("Listing reads");
  }

  async listPacts(): Promise<PactSummary[]> {
    throw new NotWiredError("Pact reads");
  }

  async getPact(): Promise<PactDetail | null> {
    throw new NotWiredError("Pact detail reads");
  }

  async getSupplier(): Promise<SupplierProfileView> {
    throw new NotWiredError("Supplier profile reads");
  }

  async getDailyClose(): Promise<DailyCloseView> {
    throw new NotWiredError("Daily close reads");
  }

  async getRestockPolicy(): Promise<RestockPolicyView> {
    throw new NotWiredError("Restock policy reads");
  }

  async getAgentActivity(): Promise<AgentActivityItem[]> {
    throw new NotWiredError("Agent activity reads");
  }

  async getRestockOrder(): Promise<PurchaseOrderView | null> {
    throw new NotWiredError("Restock order reads");
  }

  async getAuditEvents(): Promise<AuditEvent[]> {
    throw new NotWiredError("Signature scan and event decoding");
  }

  async submit(): Promise<ActionResult> {
    throw new NotWiredError("Transaction submission");
  }
}

/* ------------------------------------------------------------ selection ---- */

let adapter: ChainAdapter | null = null;

export function getChainAdapter(): ChainAdapter {
  if (adapter) return adapter;
  adapter = getConfig().mode === "live" ? new LocalnetAdapter() : new FixtureAdapter();
  return adapter;
}

/** Exported for tests and for the audit page header. */
export const DEMO_DISCLOSURE = {
  demoBarOps: "PILOTO MVP · DATOS DE PRUEBA",
  borrowerBar: "MODO PILOTO · DATOS DE PRUEBA",
  castNote: "Personas y negocios ficticios del piloto; datos de prueba.",
  screenOnly: ANDREINA_SCREEN_ONLY.banner,
  borrowerLabel: CAST.borrower.business,
  restockOrder: fixtureRestockOrder().poRef,
} as const;
