/**
 * Chain adapter seam (spec 004 §6, WU-6).
 *
 * The UI depends on `ChainAdapter` only. Three implementations exist:
 *
 *  - FixtureAdapter — the labelled demo snapshot. It answers every read and
 *    answers every write with `status: "simulated"`. It never claims a confirmed
 *    chain write, and it never mutates a balance.
 *  - LiveAdapter (lib/chain/live/live-adapter.ts) — reads the configured cluster
 *    through the committed `@fiapact/sdk` surface and *prepares* the SDK
 *    instructions for each action. It has no signer, so it never sends anything:
 *    actions come back as `unsigned`.
 *  - LocalnetAdapter — the old fail-closed placeholder, kept for the mode where
 *    the live client cannot even load. It throws `NotWiredError` with the exact
 *    wiring step that is missing.
 *
 * Selection happens once, from `NEXT_PUBLIC_FIAPACT_MODE` (default `fixture`).
 */

import { getConfig } from "./cluster";
import {
  AGENT_ACTIVITY,
  ANDREINA_SCREEN_ONLY,
  AUDIT_EVENTS,
  BORROWER_PROFILE,
  DAILY_CLOSE,
  FIXTURE_CLOCK_UNIX,
  FUNDER_PROFILE,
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
  AuditEvent,
  AuditFilters,
  BorrowerProfileView,
  ChainAction,
  ClusterInfo,
  DailyCloseView,
  DataSource,
  FunderProfileView,
  Listing,
  PactDetail,
  PactSummary,
  PurchaseOrderView,
  RestockPolicyView,
  ScreenOnlyPreview,
  SupplierProfileView,
  SurfaceProvenance,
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

  /** Borrower-facing profile; the screens never read the fixture directly. */
  getBorrowerProfile(): Promise<BorrowerProfileView>;
  getFunderProfile(): Promise<FunderProfileView>;
  /** Product copy for the roadmap card; never presented as an account. */
  getScreenOnlyPreview(): Promise<ScreenOnlyPreview>;

  /** Where each surface's numbers came from, for the provenance bar. */
  getProvenance(): Promise<SurfaceProvenance[]>;

  submit(action: ChainAction): Promise<ActionResult>;
}

/* ------------------------------------------------------------- mapping ---- */

/**
 * Program instructions a live adapter prepares for each UI action, in execution
 * order. `repay_split` comes first because it creates the `SaleReceipt` that
 * `record_sku_sale` then tags (spec 003 §3.6 #2).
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
      return ["repay_split", "record_sku_sale"];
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

export function filterEvents(events: AuditEvent[], filters?: AuditFilters): AuditEvent[] {
  if (!filters) return events;
  return events.filter((event) => {
    if (filters.pactRef && event.pactRef !== filters.pactRef) return false;
    // Both actor columns are checked against their own field: a single shared
    // column made a two-filter query return zero rows (spec 006 M3).
    if (filters.borrowerRef && event.borrowerRef !== filters.borrowerRef) return false;
    if (filters.supplierRef && event.supplierRef !== filters.supplierRef) return false;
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

  async getBorrowerProfile(): Promise<BorrowerProfileView> {
    return BORROWER_PROFILE;
  }

  async getFunderProfile(): Promise<FunderProfileView> {
    return FUNDER_PROFILE;
  }

  async getScreenOnlyPreview(): Promise<ScreenOnlyPreview> {
    return ANDREINA_SCREEN_ONLY;
  }

  async getProvenance(): Promise<SurfaceProvenance[]> {
    return [
      {
        surface: "audit",
        source: "fixture",
        detail: "Eventos del fixture etiquetado; ninguna firma es una transacción real.",
      },
    ];
  }

  /**
   * Fixture writes are simulation only. The UI shows the instructions that the
   * live adapter would prepare, plus this explicit refusal to pretend.
   */
  async submit(action: ChainAction): Promise<ActionResult> {
    return {
      action,
      status: "simulated",
      simulated: true,
      signingRequired: false,
      instructions: instructionsFor(action),
      prepared: [],
      message:
        "Simulación de pantalla: no se escribió nada en la cadena. Esta acción se conecta al programa en el siguiente paso de integración.",
    };
  }
}

/* --------------------------------------------------------- live fallback --- */

export class NotWiredError extends Error {
  constructor(what: string) {
    super(
      `${what} is not wired yet. Implement the live adapter against @fiapact/sdk and the configured RPC after the explicit dependency-pin GO.`,
    );
    this.name = "NotWiredError";
  }
}

/**
 * Fail-closed placeholder for `NEXT_PUBLIC_FIAPACT_MODE=live` when the live
 * client cannot load at all (no `@solana/web3.js`, bad program id, mainnet RPC).
 * The real live implementation lives in lib/chain/live/live-adapter.ts.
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

  async getBorrowerProfile(): Promise<BorrowerProfileView> {
    throw new NotWiredError("Merchant profile reads");
  }

  async getFunderProfile(): Promise<FunderProfileView> {
    throw new NotWiredError("Funder profile reads");
  }

  async getScreenOnlyPreview(): Promise<ScreenOnlyPreview> {
    return ANDREINA_SCREEN_ONLY;
  }

  async getProvenance(): Promise<SurfaceProvenance[]> {
    return [];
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
  borrowerLabel: BORROWER_PROFILE.businessLabel,
  restockOrder: fixtureRestockOrder().poRef,
} as const;
