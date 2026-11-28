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
  /** On-chain `Listing` account key; used only for explorer links. */
  accountRef: string;
  sku: string;
  title: string;
  /** Spanish plural used by the proposal sentence ("forros", "cajas"). */
  itemNoun: string;
  supplierLabel: string;
  supplierVerified: boolean;
  category: CatalogCategory;
  unitPriceBaseUnits: string;
  qtyAvailable: number;
  minOrderQty: number;
  /** Listing version used in the canonical single-line hash preimage. */
  listingVersion: number;
  /** Label used by the UI; never a market figure. */
  fixture: boolean;
};

/** One single-line purchase order (MVP: max_order_lines = 1). */
export type PurchaseOrderView = {
  poRef: string;
  /** On-chain `PurchaseOrder` account key; used only for explorer links. */
  accountRef: string;
  /** `null` for a restock-agent order: it is not linked to a Pact. */
  pactRef: string | null;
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
  /** On-chain `Pact` account key; used only for explorer links. */
  accountRef: string;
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
  /** `Pact.invoice_hash`; for a catalog Pact it must equal the order's lines hash. */
  invoiceHashHex: string;
  order: PurchaseOrderView | null;
  fundedAtUnix: number | null;
  repaidBaseUnits: string;
  outstandingBaseUnits: string;
  releasedToSupplierBaseUnits: string;
  refundedToFunderBaseUnits: string;
  inventory: InventoryRow;
  trail: MoneyTrailLeg[];
  fixture: boolean;
};

export type SupplierProfileView = {
  supplierLabel: string;
  /** On-chain `SupplierProfile` account key; used only for explorer links. */
  accountRef: string;
  /** `SupplierStatus`: active | frozen | offboarded (spec 003 §5.2). */
  status: "active" | "frozen" | "offboarded";
  kybVerified: boolean;
  verificationExpiresAtUnix: number;
  screeningRefTruncated: string;
  ordersReleased: number;
  ordersRefundedNotShipped: number;
  disputesAgainst: number;
  disputesLost: number;
  activeListing: Listing;
  fixture: boolean;
};

export type DailyCloseView = {
  pactRef: string;
  businessDate: string;
  declaredCashBaseUnits: string;
  pendingSplitBaseUnits: string;
  onTime: boolean;
  state: "Open" | "Closed" | "Overdue";
  overdue: boolean;
  fixture: boolean;
};

export type RestockPolicyView = {
  sku: string;
  supplierLabel: string;
  reorderPoint: number;
  maxPerOrderQty: number;
  dailyCapBaseUnits: string;
  requireVerifiedSales: boolean;
  reserveBaseUnits: string;
  /** Reserve already moved into an open order vault. */
  reserveInCustodyBaseUnits: string;
  openOrders: number;
  active: boolean;
  revoked: boolean;
  recentlySoldQty: number;
  onHandQty: number;
  agentPaused: boolean;
  fixture: boolean;
};

export type AgentActivityItem = {
  atUnix: number;
  explanation: string;
  orderRef: string | null;
  qty: number | null;
  amountBaseUnits: string | null;
};

/**
 * Payload facts the audit verifier needs from an event. Only the fields that
 * actually move the level or prove a transfer are carried: everything else is
 * visible in the ledger row itself.
 */
export type AuditEventFacts = {
  /** `PurchaseOrder` the event belongs to, when it has one. */
  orderRef?: string | null;
  /** `DisputeResolved.supplier_bps`: 0 refunds to origin, 10000 pays the supplier. */
  supplierBps?: number;
  /** `DayClosed.on_time`. */
  onTime?: boolean;
  /** `EscrowReleased.by_confirmation`: only the buyer's own tap levels a Pact up. */
  byConfirmation?: boolean;
  /** `LevelChanged.from_level` / `to_level`. */
  levelFrom?: number;
  levelTo?: number;
  /** `PactEvaluated`: whether this evaluation was allowed to move the level. */
  eligible?: boolean;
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
  /** Borrower account ref for this event, when one is involved. */
  borrowerRef: string | null;
  /** Supplier account ref for this event, when one is involved. */
  supplierRef: string | null;
  facts: AuditEventFacts;
};

export type AuditFilters = {
  pactRef?: string;
  borrowerRef?: string;
  supplierRef?: string;
  origin?: MoneyTrailLeg["origin"] | "todos";
};

/* ------------------------------------------------------- borrower views --- */

/**
 * What a borrower screen is allowed to know. In live mode it comes from
 * `MerchantProfile` plus the level-transition event; in fixture mode it comes
 * from the labelled fixture. Either way the screens never import the fixture.
 */
export type BorrowerProfileView = {
  label: string;
  businessLabel: string;
  verified: boolean;
  level: number;
  limitBaseUnits: string;
  incomeSource: string;
  onHandQty: number;
  repaidBaseUnits: string;
  outstandingBaseUnits: string;
  /** Present only when a corroborated level transition exists. */
  levelUp: { fromLevel: number; toLevel: number; limitBaseUnits: string } | null;
  /** Personas are fictional labels in the pilot; live mode says so explicitly. */
  personaNote: string;
  /**
   * Raw `MerchantProfile` counters (spec 011 §7). Additive and optional: the
   * level ladder renders them, and a surface that does not have them says so
   * instead of showing a zero it cannot prove.
   */
  counters?: MerchantProfileCounters | null;
  /** `MerchantProfile` account key; used only for Explorer links. */
  accountRef?: string | null;
  /** Owner key the profile belongs to; the verifier derives the PDA from it. */
  ownerRef?: string | null;
};

/**
 * The `MerchantProfile` counters, exactly as the account carries them. No PII:
 * numbers, booleans and salted hashes only.
 */
export type MerchantProfileCounters = {
  onTimePayments: number;
  latePayments: number;
  closedPacts: number;
  defaults: number;
  confirmedDeliveries: number;
  disputesOpened: number;
  disputesLost: number;
  poCount: number;
  frozen: boolean;
  locked: boolean;
  kycAttested: boolean;
  tier: number;
  /** `MerchantProfile.verification`: `kyb` for a business, `kyc` for a person. */
  verification: "kyb" | "kyc";
  verificationHashHex: string;
  historyHashHex: string;
  expiresAtUnix: number;
  incomeSourceLabel: string;
  attestedIncomeBaseUnits: string;
  kind: BorrowerKind;
};

/** One underwriting input row on `/profile`: value, effect and its proof. */
export type ProfileAnalysisFactor = {
  id: string;
  label: string;
  value: string;
  effect: string;
  /** Text of the proof link, or of the honest "no proof" note. */
  proofLabel: string;
  proofHref: string | null;
  proofNote: string | null;
  tone: "neutral" | "ok" | "warn" | "alert";
};

/**
 * Everything `/profile` renders above the verifier (spec 011 §4 B). Built by the
 * server from the adapter, so the client component never guesses a number.
 */
export type ProfileAnalysisView = {
  borrowerLabel: string;
  personaNote: string;
  kindLabel: string;
  level: number;
  limitBaseUnits: string;
  lineState: "activa" | "congelada" | "bloqueada";
  counters: MerchantProfileCounters | null;
  factors: ProfileAnalysisFactor[];
  /** `Config.level_limits`, index = level; `null` when Config was not read. */
  levelLimitsBaseUnits: string[] | null;
  configHref: string | null;
  profileHref: string | null;
  /** Owner key for the browser verifier; `null` when the mode cannot know it. */
  ownerRef: string | null;
  screeningLabel: string;
};

export type FunderProfileView = {
  label: string;
  kycVerified: boolean;
  screeningNote: string;
  accountRef: string | null;
};

/**
 * Product copy for the screen-only roadmap card. This is not chain data and is
 * never presented as an account: Andreína has no on-chain representation.
 */
export type ScreenOnlyPreview = {
  label: string;
  issuerLabel: string;
  banner: string;
  purpose: string;
  itemLabel: string;
  unitPriceBaseUnits: string;
  level: number;
  limitBaseUnits: string;
  installments: { label: string; amountBaseUnits: string }[];
  installmentNote: string;
  disabledCaption: string;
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
  | { type: "set-supplier-status"; status: "active" | "frozen" | "offboarded" };

/**
 * One instruction the live adapter prepared from the committed SDK builders.
 * It is a descriptor, never a signed transaction: the pilot has no browser or
 * server signer, so nothing is sent.
 */
export type PreparedInstructionView = {
  name: string;
  programId: string;
  accountCount: number;
  dataBytes: number;
};

/**
 * Result of a requested action.
 *
 * - `simulated`  — fixture mode: nothing was built and nothing was written.
 * - `unsigned`   — live mode: real SDK instructions were built for this action,
 *                  but no signer exists, so nothing was signed or sent.
 * - `submitted`  — reserved for a future signing session; never returned today.
 * - `rejected`   — the action could not be prepared (missing account, guard).
 */
export type ActionResult = {
  action: ChainAction;
  status: "simulated" | "unsigned" | "submitted" | "rejected";
  simulated: boolean;
  signingRequired: boolean;
  /** Instruction names for the action, fixture or live. */
  instructions: string[];
  /** Live mode only: the instructions actually built from the SDK. */
  prepared: PreparedInstructionView[];
  message: string;
};

/* ----------------------------------------------------------- provenance --- */

export type ProvenanceSurface =
  | "audit"
  | "pacts"
  | "catalog"
  | "restock"
  | "supplier"
  | "officer"
  | "daily-close"
  | "actions";

/**
 * Where one surface's numbers came from. Live reads that had to fall back carry
 * the reason, so no screen can quietly present fixture data as chain truth.
 */
export type SurfaceProvenance = {
  surface: ProvenanceSurface;
  source: "live" | "fixture";
  detail: string;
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
