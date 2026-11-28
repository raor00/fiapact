/**
 * Chain-facing domain types for the consolidated demo app (spec 004).
 *
 * These types are the seam between the UI and the Fiapact Anchor program. The
 * UI never talks to RPC directly: it consumes a `ChainAdapter`, and today the
 * only adapter that answers is the labelled fixture adapter.
 *
 * Money is always an integer amount of USDC base units (6 decimals) carried as
 * a decimal string so a u64 survives JSON, React props and snapshots without
 * floating point. Never format with `Number()` arithmetic on the amount itself.
 */

/** Clusters this app is allowed to talk to. mainnet is not representable. */
export type ClusterName = "localnet" | "devnet";

/** Whether a value came from the labelled fixture or from a live cluster. */
export type DataSource = "fixture" | "live";

export type ClusterInfo = {
  cluster: ClusterName;
  /** RPC endpoint shown to the user; localnet is the default demo target. */
  rpcUrl: string;
  programId: string;
};

export type BorrowerKind = "Merchant" | "Entrepreneur" | "Individual";

export type PurposeKind = "CashLine" | "Invoice" | "CatalogOrder";

export type PactState =
  | "Draft"
  | "Listed"
  | "Funded"
  | "SupplierPaid"
  | "Repaying"
  | "Repaid"
  | "Frozen"
  | "Defaulted"
  | "Cancelled";

export type OrderState = "Draft" | "Escrowed" | "Shipped" | "Released" | "Refunded" | "Disputed";

export type OrderOrigin = "Borrower" | "RestockAgent";

export type DisputeReason = "ShortQuantity" | "WrongItem" | "Damaged";

/** All-or-nothing arbitration: 100% to the supplier or 100% back to origin. */
export type DisputeDecision = "supplier" | "origin";

export type FreezeAction = "Freeze" | "Release" | "WriteOff";

export type CatalogCategory = "Accesorios" | "Empaques" | "Cursos";

/** A listing as the borrower catalog and the funder both need it. */
export type Listing = {
  listingRef: string;
  sku: string;
  title: string;
  supplierLabel: string;
  supplierVerified: boolean;
  category: CatalogCategory;
  unitPriceBaseUnits: string;
  qtyAvailable: number;
  minOrderQty: number;
  /** Listing version used in the canonical single-line hash preimage. */
  listingVersion: number;
  /** Fictional pilot data, never a market figure. */
  fixture: true;
};

/** One single-line purchase order (MVP: max_order_lines = 1). */
export type PurchaseOrderView = {
  poRef: string;
  pactRef: string;
  listingRef: string;
  sku: string;
  qty: number;
  unitPriceBaseUnits: string;
  totalBaseUnits: string;
  state: OrderState;
  origin: OrderOrigin;
  releasedByConfirmation: boolean;
  escrowedAtUnix: number | null;
  shipByUnix: number | null;
  confirmByUnix: number | null;
  dispute: DisputeView | null;
  /**
   * Canonical single-line hash recorded on the order account
   * (`sha256(listing || listing_version_u32le || qty_u32le || unit_price_u64le)`).
   * The audit verifier recomputes it from the fields above and compares.
   */
  linesHash: string;
};

export type DisputeView = {
  reason: DisputeReason;
  openedAtUnix: number;
  /** Off-chain fixture previews for the human arbiter; hashes stay on chain. */
  evidenceRef: string | null;
  shipmentRef: string | null;
  /** Truncated on-chain references the arbiter compares. */
  titleHashRef: string;
  shipmentHashRef: string | null;
  evidenceHashRef: string | null;
  decision: DisputeDecision | null;
};

export type PactSummary = {
  pactRef: string;
  borrowerLabel: string;
  borrowerKind: BorrowerKind;
  level: number;
  limitBaseUnits: string;
  supplierLabel: string;
  sku: string;
  qty: number;
  unitPriceBaseUnits: string;
  amountBaseUnits: string;
  state: PactState;
  orderState: OrderState | null;
  purposeKind: PurposeKind;
  /** Screen-only personas never carry a live order. */
  screenOnly: boolean;
};

export type InventoryRow = {
  sku: string;
  orderedQty: number;
  deliveredQty: number;
  releasedByTimeoutQty: number;
  soldVerifiedQty: number;
  soldDeclaredQty: number;
  onHandQty: number;
  openOrderQty: number;
  oversoldQty: number;
};

export type MoneyTrailLeg = {
  stage: string;
  from: string;
  to: string;
  amountBaseUnits: string | null;
  events: string[];
  /** Opaque reference for an explorer link; null when the leg moves no funds. */
  signatureRef: string | null;
  origin: "quien-pide" | "proveedor" | "fondeador" | "oficial" | "agente";
  detail: string;
};

export type PactDetail = {
  summary: PactSummary;
  order: PurchaseOrderView | null;
  fundedAtUnix: number | null;
  repaidBaseUnits: string;
  outstandingBaseUnits: string;
  releasedToSupplierBaseUnits: string;
  refundedToFunderBaseUnits: string;
  inventory: InventoryRow;
  trail: MoneyTrailLeg[];
  fixture: true;
};

export type SupplierProfileView = {
  supplierLabel: string;
  kybVerified: boolean;
  verificationExpiresAtUnix: number;
  screeningRefTruncated: string;
  ordersReleased: number;
  ordersRefundedNotShipped: number;
  disputesAgainst: number;
  disputesLost: number;
  activeListing: Listing;
  fixture: true;
};

export type DailyCloseView = {
  pactRef: string;
  businessDate: string;
  declaredCashBaseUnits: string;
  pendingSplitBaseUnits: string;
  onTime: boolean;
  state: "Open" | "Closed" | "Overdue";
  overdue: boolean;
  fixture: true;
};

export type RestockPolicyView = {
  sku: string;
  supplierLabel: string;
  reorderPoint: number;
  maxPerOrderQty: number;
  dailyCapBaseUnits: string;
  requireVerifiedSales: boolean;
  reserveBaseUnits: string;
  openOrders: number;
  active: boolean;
  revoked: boolean;
  recentlySoldQty: number;
  onHandQty: number;
  agentPaused: boolean;
  fixture: true;
};

export type AgentActivityItem = {
  atUnix: number;
  explanation: string;
  orderRef: string | null;
  qty: number | null;
  amountBaseUnits: string | null;
};

export type AuditEvent = {
  id: string;
  atUnix: number;
  event: string;
  origin: MoneyTrailLeg["origin"];
  pactRef: string | null;
  poRef: string | null;
  amountBaseUnits: string | null;
  actorRef: string;
  signatureRef: string;
};

export type AuditFilters = {
  pactRef?: string;
  borrowerRef?: string;
  supplierRef?: string;
  origin?: MoneyTrailLeg["origin"] | "todos";
};

/* ------------------------------------------------------------- actions --- */

/**
 * Every mutation the demo UI can request. Shapes mirror the program
 * instruction names so the live adapter can map them one-to-one.
 */
export type ChainAction =
  | { type: "request-catalog-order"; sku: string; qty: number }
  | { type: "confirm-terms"; pactRef: string }
  | { type: "fund-and-escrow"; pactRef: string }
  | { type: "mark-shipped"; pactRef: string; shipmentNote: string | null }
  | { type: "confirm-delivery"; pactRef: string }
  | { type: "open-dispute"; pactRef: string; reason: DisputeReason; evidenceNote: string | null }
  | { type: "resolve-dispute"; pactRef: string; decision: DisputeDecision }
  | { type: "freeze-line"; action: FreezeAction; pactRef: string | null; reasonCode: number }
  | { type: "expire-order"; pactRef: string }
  | { type: "record-sku-sale"; sku: string; qty: number }
  | { type: "record-offchain-sale"; qty: number; sku: string | null }
  | { type: "daily-close" }
  | { type: "fund-restock-reserve"; amountBaseUnits: string }
  | { type: "set-restock-policy"; sku: string; reorderPoint: number; maxPerOrderQty: number }
  | { type: "revoke-restock-policy" }
  | { type: "set-agents-paused"; paused: boolean }
  | { type: "set-supplier-status"; status: "active" | "suspended" };

/**
 * Result of a requested action.
 *
 * `simulated: true` means nothing was written anywhere: the fixture adapter
 * never claims a confirmed chain write (spec 004 §6, WU-6 honesty rule).
 */
export type ActionResult = {
  action: ChainAction;
  status: "simulated" | "submitted" | "rejected";
  simulated: boolean;
  /** Program instructions the live adapter would submit for this action. */
  instructions: string[];
  message: string;
};

/* ------------------------------------------------------------- verifier --- */

export type IntegrityProof = {
  id: "lines-hash" | "level-replay";
  label: string;
  ok: boolean;
  expected: string;
  actual: string;
  note: string;
};

export type IntegrityReport = {
  checkedAtUnix: number;
  proofs: IntegrityProof[];
  allOk: boolean;
};
