/**
 * Labelled demo fixture (spec 004 §6, reconciled against spec 006).
 *
 * Everything here is fictional pilot test data. Nothing in this module is a
 * market figure, a live balance or a confirmed chain write: it is the snapshot
 * the fixture adapter replays so the whole demo renders before the SDK wiring is
 * switched on. Real chain accounts replace these values bucket by bucket once
 * `NEXT_PUBLIC_FIAPACT_MODE=live` is turned on.
 *
 * Cast (spec 004 §2): Carmen (Merchant, live), Luis (funder, live),
 * Distribuidora Aurora (supplier, live), Oficial de cumplimiento (live), and
 * Andreína (Individual, SCREEN ONLY). Yusmary stays an optional fixture.
 *
 * Level history (spec 003 §3.2): a level only moves on an *evaluated terminal*
 * Pact. That is why Carmen's level-up to 2 is carried by her completed boxes
 * Pact (#1030) and not by the still-`Repaying` cases Pact (#1042).
 *
 * Inventory note (spec 003 §5.4, `InventoryPosition`): `on_hand` grows by
 * `qty` on `confirm_delivery` and shrinks only on `record_sku_sale` (rail A).
 * Rail B declared sales (`record_offchain_sale`) never touch `on_hand`. So
 * `delivered 40 − soldVerified 30 = onHand 10` is correct even with 5 declared
 * units recorded, and the "stock math" is not out of balance.
 */

import type {
  AgentActivityItem,
  AuditEvent,
  AuditEventFacts,
  BorrowerProfileView,
  DailyCloseView,
  FunderProfileView,
  InventoryRow,
  Listing,
  PactDetail,
  PactSummary,
  PurchaseOrderView,
  RestockPolicyView,
  ScreenOnlyPreview,
  SupplierProfileView,
} from "./types";
import { caracasBusinessDate } from "./format";

/* ------------------------------------------------------------- the clock --- */

/**
 * The fixture runs on its own frozen clock so countdowns, business dates and
 * event times are stable in screenshots and rehearsals. The UI labels it as
 * fixture time; it is never presented as a live cluster clock.
 */
export const FIXTURE_CLOCK_UNIX = Math.floor(Date.UTC(2026, 10, 28, 18, 0, 0) / 1000);

const MINUTE = 60;
const HOUR = 3600;
const DAY = 24 * HOUR;

function at(secondsAgo: number): number {
  return FIXTURE_CLOCK_UNIX - secondsAgo;
}

/** Absolute helper for deadlines stated as "N seconds *before* the clock". */
function before(secondsAgo: number): number {
  return at(secondsAgo);
}

/* ----------------------------------------------------------- fake refs --- */

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function prng(seed: string): () => number {
  let state = 0;
  for (let i = 0; i < seed.length; i += 1) {
    state = (state * 31 + seed.charCodeAt(i)) % 2147483647;
  }
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state;
  };
}

/**
 * Deterministic pseudo-signature. NOT a real transaction signature: it exists so
 * every audit row has a stable, clickable-looking reference in fixture mode.
 */
export function fixtureSignature(seed: string): string {
  const next = prng(`sig:${seed}`);
  let out = "";
  for (let i = 0; i < 88; i += 1) out += B58[next() % B58.length];
  return out;
}

/**
 * Deterministic pseudo account reference, shaped like a base58 account key.
 * Used only where a fixture surface needs an explorer-address link that would
 * actually resolve on a live cluster; it is never rendered in borrower UI.
 */
export function fixtureAccountRef(seed: string): string {
  const next = prng(`acc:${seed}`);
  let out = "";
  for (let i = 0; i < 44; i += 1) out += B58[next() % B58.length];
  return out;
}

/* -------------------------------------------------------- cast & profile --- */

export const CAST = {
  borrower: {
    label: "Carmen",
    business: "Bodega Carmen",
    kind: "Merchant" as const,
    note: "Persona ficticia del piloto; datos de prueba.",
    level: 2,
    previousLevel: 1,
    limitBaseUnits: "250000000",
    previousLimitBaseUnits: "100000000",
    verified: true,
    incomeSource: "Ventas diarias de la bodega (declaradas y verificadas con QR)",
    accountRef: fixtureAccountRef("merchant-carmen"),
  },
  funder: {
    label: "Luis",
    note: "Fondeador ficticio del piloto; screening simulado.",
    kycVerified: true,
    email: "luis.demo@example.test",
    accountRef: fixtureAccountRef("funder-luis"),
  },
  supplier: {
    label: "Distribuidora Aurora",
    note: "Proveedor ficticio del piloto; KYB simulado.",
    accountRef: fixtureAccountRef("supplier-aurora"),
  },
  officer: {
    label: "Oficial de cumplimiento",
    note: "Rol humano del piloto; atestación simulada.",
    accountRef: fixtureAccountRef("officer-compliance"),
  },
  agent: {
    label: "Agente de reposición",
    note: "Llave delegada restringida a agent_place_order.",
    accountRef: fixtureAccountRef("agent-restock"),
  },
} as const;

/**
 * Product copy for the screen-only roadmap card. This is not an account and
 * performs zero writes; it exists so the roadmap is never faked as live.
 */
export const ANDREINA_SCREEN_ONLY: ScreenOnlyPreview = {
  label: "Andreína",
  issuerLabel: "Instituto Cardón",
  banner:
    "Solo pantalla · hoja de ruta (requiere revisión legal). Compra productiva pagada directo al instituto; cuotas fijas cada quincena. Sin agente automático.",
  purpose: "Puesto en un curso de contabilidad pagado directo al instituto",
  itemLabel: "Puesto en curso de contabilidad",
  unitPriceBaseUnits: "90000000",
  level: 1,
  limitBaseUnits: "100000000",
  installments: [
    { label: "Quincena 1", amountBaseUnits: "45000000" },
    { label: "Quincena 2", amountBaseUnits: "45000000" },
  ],
  installmentNote: "El curso se paga directo al instituto; tú pagas en cuotas fijas cada quincena.",
  disabledCaption: "Demostración visual · no activo en piloto",
};

/* -------------------------------------------------------------- listing --- */

export const LISTING_CASES: Listing = {
  listingRef: "lst-aurora-cases-v1",
  accountRef: fixtureAccountRef("listing-cases"),
  sku: "FRS-IP13-SIL",
  title: "Forro de silicona para iPhone 13",
  itemNoun: "forros",
  supplierLabel: CAST.supplier.label,
  supplierVerified: true,
  category: "Accesorios",
  unitPriceBaseUnits: "2000000",
  qtyAvailable: 160,
  minOrderQty: 10,
  listingVersion: 1,
  fixture: true,
};

export const LISTING_BOXES: Listing = {
  listingRef: "lst-aurora-boxes-v1",
  accountRef: fixtureAccountRef("listing-boxes"),
  sku: "EMP-CJ10-KRAFT",
  title: "Caja kraft para despacho (10 unidades)",
  itemNoun: "cajas",
  supplierLabel: CAST.supplier.label,
  supplierVerified: true,
  category: "Empaques",
  unitPriceBaseUnits: "1500000",
  qtyAvailable: 80,
  minOrderQty: 5,
  listingVersion: 1,
  fixture: true,
};

export const LISTING_COURSE: Listing = {
  listingRef: "lst-cardon-seat-v1",
  accountRef: fixtureAccountRef("listing-course"),
  sku: "CUR-CONT-SEAT",
  title: "Puesto en curso de contabilidad (Instituto Cardón)",
  itemNoun: "puestos",
  supplierLabel: "Instituto Cardón",
  supplierVerified: true,
  category: "Cursos",
  unitPriceBaseUnits: "90000000",
  qtyAvailable: 12,
  minOrderQty: 1,
  listingVersion: 1,
  fixture: true,
};

export const LISTINGS: Listing[] = [LISTING_CASES, LISTING_BOXES, LISTING_COURSE];

/* ------------------------------------------------------- orders & pacts --- */

/**
 * Canonical single-line hash recorded for each fixture order: the real sha256 of
 * the 48-byte preimage
 * `listingKey(32) || listingVersion(u32le) || qty(u32le) || unitPrice(u64le)`,
 * so the /audit verifier recomputes them instead of echoing them.
 */
export const FIXTURE_LISTING_KEY_HEX =
  "3f8a51d2c7b94e06a1d5f3b870c24e91d6a0b57c2e813f490ab6d5c1e27f0348";

const ORDER_1030: PurchaseOrderView = {
  poRef: "PO-1030-1",
  accountRef: fixtureAccountRef("po-1030"),
  pactRef: "1030",
  listingRef: LISTING_BOXES.listingRef,
  sku: LISTING_BOXES.sku,
  qty: 20,
  unitPriceBaseUnits: "1500000",
  totalBaseUnits: "30000000",
  state: "Released",
  origin: "Borrower",
  releasedByConfirmation: true,
  escrowedAtUnix: at(25 * HOUR),
  shipByUnix: at(24 * HOUR + 55 * MINUTE),
  confirmByUnix: at(24 * HOUR),
  dispute: null,
  linesHash: "965a5ce6b540206150f4ee0ab48d069d76c6c3414b92a516babb83e49a7ffeba",
};

const ORDER_1042: PurchaseOrderView = {
  poRef: "PO-1042-1",
  accountRef: fixtureAccountRef("po-1042"),
  pactRef: "1042",
  listingRef: LISTING_CASES.listingRef,
  sku: LISTING_CASES.sku,
  qty: 40,
  unitPriceBaseUnits: "2000000",
  totalBaseUnits: "80000000",
  state: "Released",
  origin: "Borrower",
  releasedByConfirmation: true,
  escrowedAtUnix: at(2 * HOUR + 3 * MINUTE),
  shipByUnix: at(1 * HOUR + 55 * MINUTE),
  confirmByUnix: at(55 * MINUTE),
  dispute: null,
  linesHash: "406810193e812a62f01ae8d5af2dab263d98cd792f846728526d3733cd81077b",
};

const ORDER_1043: PurchaseOrderView = {
  poRef: "PO-1043-1",
  accountRef: fixtureAccountRef("po-1043"),
  pactRef: "1043",
  listingRef: LISTING_CASES.listingRef,
  sku: LISTING_CASES.sku,
  qty: 20,
  unitPriceBaseUnits: "2000000",
  totalBaseUnits: "40000000",
  state: "Draft",
  origin: "Borrower",
  releasedByConfirmation: false,
  escrowedAtUnix: null,
  shipByUnix: null,
  confirmByUnix: null,
  dispute: null,
  linesHash: "c0901a871aa282f82948386d196123abdbaf8d770d16a37c63383b4083dd62bc",
};

const ORDER_1044: PurchaseOrderView = {
  poRef: "PO-1044-1",
  accountRef: fixtureAccountRef("po-1044"),
  pactRef: "1044",
  listingRef: LISTING_CASES.listingRef,
  sku: LISTING_CASES.sku,
  qty: 10,
  unitPriceBaseUnits: "2000000",
  totalBaseUnits: "20000000",
  state: "Draft",
  origin: "Borrower",
  releasedByConfirmation: false,
  escrowedAtUnix: null,
  shipByUnix: null,
  confirmByUnix: null,
  dispute: null,
  linesHash: "42da90990f7ab3dfa07f0c58985ba844d7847d72be2586da8ae2f33930096279",
};

const ORDER_1041: PurchaseOrderView = {
  poRef: "PO-1041-1",
  accountRef: fixtureAccountRef("po-1041"),
  pactRef: "1041",
  listingRef: LISTING_CASES.listingRef,
  sku: LISTING_CASES.sku,
  qty: 30,
  unitPriceBaseUnits: "2000000",
  totalBaseUnits: "60000000",
  state: "Disputed",
  origin: "Borrower",
  releasedByConfirmation: false,
  escrowedAtUnix: at(3 * HOUR + 50 * MINUTE),
  shipByUnix: at(3 * HOUR + 44 * MINUTE),
  confirmByUnix: at(2 * HOUR + 44 * MINUTE),
  dispute: {
    reason: "WrongItem",
    openedAtUnix: at(2 * HOUR + 40 * MINUTE),
    evidenceRef: "foto-prueba-1041.jpg (dato de prueba)",
    shipmentRef: "nota-despacho-1041.jpg (dato de prueba)",
    titleHashRef: "5c1e7a90b3d84f12e6a0c9d7f483b2510e6d7a9c4b8f3e12d507a6c9b41e8f03",
    shipmentHashRef: "ab27d4f1069c3e58b0d17a4f9c62e83015bd7c9a4e6f028db35c7e9a1f6048d2",
    evidenceHashRef: "e91f0c3a78b5d46209f1c7e8a3b5d61204c9f7a8e3b1d5026c8f4a9e7d3b105c",
    decision: null,
  },
  linesHash: "30a9019dbf010d8cc4ba410b8ad9700373bddf0b9049c0f151cee31acbd784e3",
};

const ORDER_1038: PurchaseOrderView = {
  poRef: "PO-1038-1",
  accountRef: fixtureAccountRef("po-1038"),
  pactRef: "1038",
  listingRef: LISTING_CASES.listingRef,
  sku: LISTING_CASES.sku,
  qty: 20,
  unitPriceBaseUnits: "2000000",
  totalBaseUnits: "40000000",
  state: "Refunded",
  origin: "Borrower",
  releasedByConfirmation: false,
  escrowedAtUnix: at(5 * HOUR + 48 * MINUTE),
  shipByUnix: at(5 * HOUR + 46 * MINUTE),
  confirmByUnix: null,
  dispute: null,
  linesHash: "c0901a871aa282f82948386d196123abdbaf8d770d16a37c63383b4083dd62bc",
};

/**
 * Restock-agent order: 30 units x US$2.00 = US$60.00 out of Carmen's reserve.
 * `shipBy` is *after* escrow: the deadline is computed from `escrowed_at`.
 */
export const ORDER_RESTOCK: PurchaseOrderView = {
  poRef: "PO-1042-R1",
  accountRef: fixtureAccountRef("po-1042-r1"),
  pactRef: null,
  listingRef: LISTING_CASES.listingRef,
  sku: LISTING_CASES.sku,
  qty: 30,
  unitPriceBaseUnits: "2000000",
  totalBaseUnits: "60000000",
  state: "Escrowed",
  origin: "RestockAgent",
  releasedByConfirmation: false,
  escrowedAtUnix: at(8 * MINUTE),
  shipByUnix: at(8 * MINUTE) + 2 * HOUR,
  confirmByUnix: null,
  dispute: null,
  linesHash: "30a9019dbf010d8cc4ba410b8ad9700373bddf0b9049c0f151cee31acbd784e3",
};

export const ORDERS: PurchaseOrderView[] = [
  ORDER_1042,
  ORDER_1043,
  ORDER_1044,
  ORDER_1041,
  ORDER_1038,
  ORDER_1030,
  ORDER_RESTOCK,
];

export function getOrderForPact(pactRef: string): PurchaseOrderView | null {
  return ORDERS.find((order) => order.pactRef === pactRef && order.origin === "Borrower") ?? null;
}

export function getRestockOrder(): PurchaseOrderView {
  return ORDER_RESTOCK;
}

/* --------------------------------------------------------------- pacts --- */

export const PACT_ACTIVE: PactSummary = {
  pactRef: "1042",
  accountRef: fixtureAccountRef("pact-1042"),
  borrowerLabel: CAST.borrower.business,
  borrowerKind: "Merchant",
  level: 2,
  limitBaseUnits: "250000000",
  supplierLabel: CAST.supplier.label,
  sku: LISTING_CASES.sku,
  qty: 40,
  unitPriceBaseUnits: "2000000",
  amountBaseUnits: "80000000",
  state: "Repaying",
  orderState: "Released",
  purposeKind: "CatalogOrder",
  screenOnly: false,
};

export const PACT_COMPLETED: PactSummary = {
  pactRef: "1030",
  accountRef: fixtureAccountRef("pact-1030"),
  borrowerLabel: CAST.borrower.business,
  borrowerKind: "Merchant",
  level: 1,
  limitBaseUnits: "100000000",
  supplierLabel: CAST.supplier.label,
  sku: LISTING_BOXES.sku,
  qty: 20,
  unitPriceBaseUnits: "1500000",
  amountBaseUnits: "30000000",
  state: "Repaid",
  orderState: "Released",
  purposeKind: "CatalogOrder",
  screenOnly: false,
};

export const PACT_LISTED: PactSummary = {
  pactRef: "1043",
  accountRef: fixtureAccountRef("pact-1043"),
  borrowerLabel: CAST.borrower.business,
  borrowerKind: "Merchant",
  level: 2,
  limitBaseUnits: "250000000",
  supplierLabel: CAST.supplier.label,
  sku: LISTING_CASES.sku,
  qty: 20,
  unitPriceBaseUnits: "2000000",
  amountBaseUnits: "40000000",
  state: "Listed",
  orderState: "Draft",
  purposeKind: "CatalogOrder",
  screenOnly: false,
};

export const PACT_DRAFT: PactSummary = {
  pactRef: "1044",
  accountRef: fixtureAccountRef("pact-1044"),
  borrowerLabel: CAST.borrower.business,
  borrowerKind: "Merchant",
  level: 2,
  limitBaseUnits: "250000000",
  supplierLabel: CAST.supplier.label,
  sku: LISTING_CASES.sku,
  qty: 10,
  unitPriceBaseUnits: "2000000",
  amountBaseUnits: "20000000",
  state: "Draft",
  orderState: "Draft",
  purposeKind: "CatalogOrder",
  screenOnly: false,
};

export const PACT_DISPUTED: PactSummary = {
  pactRef: "1041",
  accountRef: fixtureAccountRef("pact-1041"),
  borrowerLabel: CAST.borrower.business,
  borrowerKind: "Merchant",
  level: 2,
  limitBaseUnits: "250000000",
  supplierLabel: CAST.supplier.label,
  sku: LISTING_CASES.sku,
  qty: 30,
  unitPriceBaseUnits: "2000000",
  amountBaseUnits: "60000000",
  state: "Funded",
  orderState: "Disputed",
  purposeKind: "CatalogOrder",
  screenOnly: false,
};

export const PACT_CANCELLED: PactSummary = {
  pactRef: "1038",
  accountRef: fixtureAccountRef("pact-1038"),
  borrowerLabel: CAST.borrower.business,
  borrowerKind: "Merchant",
  level: 1,
  limitBaseUnits: "100000000",
  supplierLabel: CAST.supplier.label,
  sku: LISTING_CASES.sku,
  qty: 20,
  unitPriceBaseUnits: "2000000",
  amountBaseUnits: "40000000",
  state: "Cancelled",
  orderState: "Refunded",
  purposeKind: "CatalogOrder",
  screenOnly: false,
};

export const PACT_ANDREINA: PactSummary = {
  pactRef: "preview-andreina",
  accountRef: "",
  borrowerLabel: ANDREINA_SCREEN_ONLY.label,
  borrowerKind: "Individual",
  level: 1,
  limitBaseUnits: "100000000",
  supplierLabel: ANDREINA_SCREEN_ONLY.issuerLabel,
  sku: LISTING_COURSE.sku,
  qty: 1,
  unitPriceBaseUnits: ANDREINA_SCREEN_ONLY.unitPriceBaseUnits,
  amountBaseUnits: ANDREINA_SCREEN_ONLY.unitPriceBaseUnits,
  state: "Draft",
  orderState: null,
  purposeKind: "Invoice",
  screenOnly: true,
};

export const PACTS: PactSummary[] = [
  PACT_DRAFT,
  PACT_LISTED,
  PACT_ACTIVE,
  PACT_DISPUTED,
  PACT_CANCELLED,
  PACT_COMPLETED,
];

/* ------------------------------------------------------------ inventory --- */

/**
 * `InventoryPosition` is keyed by (borrower, listing), not by Pact, so every
 * cases Pact of Carmen shares one row. Rail B declared sales do not move
 * `on_hand`; only rail A SKU sales do (spec 003 §5.4).
 */
export const INVENTORY_CASES: InventoryRow = {
  sku: LISTING_CASES.sku,
  orderedQty: 40,
  deliveredQty: 40,
  releasedByTimeoutQty: 0,
  soldVerifiedQty: 30,
  soldDeclaredQty: 5,
  onHandQty: 10,
  openOrderQty: 30,
  oversoldQty: 0,
};

export const INVENTORY_BOXES: InventoryRow = {
  sku: LISTING_BOXES.sku,
  orderedQty: 20,
  deliveredQty: 20,
  releasedByTimeoutQty: 0,
  soldVerifiedQty: 20,
  soldDeclaredQty: 0,
  onHandQty: 0,
  openOrderQty: 0,
  oversoldQty: 0,
};

export const INVENTORY_EMPTY_CASES: InventoryRow = {
  sku: LISTING_CASES.sku,
  orderedQty: 0,
  deliveredQty: 0,
  releasedByTimeoutQty: 0,
  soldVerifiedQty: 0,
  soldDeclaredQty: 0,
  onHandQty: 0,
  openOrderQty: 0,
  oversoldQty: 0,
};

export function inventoryForPact(pactRef: string): InventoryRow {
  if (pactRef === "1030") return INVENTORY_BOXES;
  if (pactRef === "1041" || pactRef === "1038") return INVENTORY_EMPTY_CASES;
  return INVENTORY_CASES;
}

/* ------------------------------------------------------------- supplier --- */

export const SUPPLIER: SupplierProfileView = {
  supplierLabel: CAST.supplier.label,
  accountRef: CAST.supplier.accountRef,
  kybVerified: true,
  verificationExpiresAtUnix: at(-90 * DAY),
  screeningRefTruncated: "scr_aurora_8f31…c40e",
  ordersReleased: 4,
  ordersRefundedNotShipped: 1,
  disputesAgainst: 2,
  disputesLost: 0,
  activeListing: LISTING_CASES,
  status: "active",
  fixture: true,
};

/* ---------------------------------------------------------- daily close --- */

/**
 * Today's close is still open: one Pago Móvil sale of US$5.00 was declared and
 * its US$2.80 split is pending. Yesterday's close is the settled one in the
 * ledger, which is why `repaidBaseUnits` does not include today's share.
 */
export const DAILY_CLOSE: DailyCloseView = {
  pactRef: PACT_ACTIVE.pactRef,
  businessDate: caracasBusinessDate(FIXTURE_CLOCK_UNIX),
  declaredCashBaseUnits: "5000000",
  pendingSplitBaseUnits: "2800000",
  onTime: false,
  state: "Open",
  overdue: false,
  fixture: true,
};

/* ------------------------------------------------------------ restock ----- */

const RESTOCK_EXPLANATION =
  "Vendiste 30 forros desde el último pedido; te quedan 10; pedí 30 a Distribuidora Aurora por US$60, dentro de tu tope diario. Queda en custodia del programa hasta que confirmes.";

export const RESTOCK_POLICY: RestockPolicyView = {
  sku: LISTING_CASES.sku,
  supplierLabel: CAST.supplier.label,
  reorderPoint: 10,
  maxPerOrderQty: 30,
  dailyCapBaseUnits: "80000000",
  requireVerifiedSales: true,
  reserveBaseUnits: "20000000",
  reserveInCustodyBaseUnits: ORDER_RESTOCK.totalBaseUnits,
  openOrders: 1,
  active: true,
  revoked: false,
  recentlySoldQty: 30,
  onHandQty: 10,
  agentPaused: false,
  fixture: true,
};

export const AGENT_ACTIVITY: AgentActivityItem[] = [
  {
    atUnix: ORDER_RESTOCK.escrowedAtUnix ?? FIXTURE_CLOCK_UNIX,
    explanation: RESTOCK_EXPLANATION,
    orderRef: ORDER_RESTOCK.poRef,
    qty: ORDER_RESTOCK.qty,
    amountBaseUnits: ORDER_RESTOCK.totalBaseUnits,
  },
  {
    atUnix: at(12 * MINUTE),
    explanation:
      "Reposición automática activada dentro de tus topes: pedido mínimo 30 unidades por orden y tope diario US$80.",
    orderRef: null,
    qty: null,
    amountBaseUnits: null,
  },
];

/* ------------------------------------------------------------- ledger ----- */

type EventSeed = {
  secondsAgo: number;
  event: string;
  origin: AuditEvent["origin"];
  pactRef?: string;
  poRef?: string;
  amountBaseUnits?: string;
  actorRef: string;
  borrowerRef?: string | null;
  supplierRef?: string | null;
  facts?: AuditEventFacts;
};

const B = CAST.borrower.accountRef;
const F = CAST.funder.accountRef;
const S = CAST.supplier.accountRef;
const O = CAST.officer.accountRef;
const A = CAST.agent.accountRef;

const EVENT_SEEDS: EventSeed[] = [
  // ---- yesterday: Carmen's completed boxes Pact #1030 (the level-up) --------
  { secondsAgo: 26 * HOUR, event: "PactCreated", origin: "quien-pide", pactRef: "1030", amountBaseUnits: "30000000", actorRef: B, borrowerRef: B },
  { secondsAgo: 25 * HOUR + 58 * MINUTE, event: "OrderPlaced", origin: "quien-pide", pactRef: "1030", poRef: "PO-1030-1", amountBaseUnits: "30000000", actorRef: B, borrowerRef: B, facts: { orderRef: "PO-1030-1" } },
  { secondsAgo: 25 * HOUR + 50 * MINUTE, event: "TermsConfirmed", origin: "oficial", pactRef: "1030", actorRef: O },
  { secondsAgo: 25 * HOUR + 40 * MINUTE, event: "PactFunded", origin: "fondeador", pactRef: "1030", amountBaseUnits: "30000000", actorRef: F },
  { secondsAgo: 25 * HOUR + 30 * MINUTE, event: "OrderEscrowed", origin: "fondeador", pactRef: "1030", poRef: "PO-1030-1", amountBaseUnits: "30000000", actorRef: F, supplierRef: S, facts: { orderRef: "PO-1030-1" } },
  { secondsAgo: 25 * HOUR, event: "OrderShipped", origin: "proveedor", pactRef: "1030", poRef: "PO-1030-1", actorRef: S, supplierRef: S, facts: { orderRef: "PO-1030-1" } },
  { secondsAgo: 24 * HOUR + 20 * MINUTE, event: "DeliveryConfirmed", origin: "quien-pide", pactRef: "1030", poRef: "PO-1030-1", actorRef: B, borrowerRef: B, facts: { orderRef: "PO-1030-1" } },
  { secondsAgo: 24 * HOUR + 20 * MINUTE, event: "EscrowReleased", origin: "proveedor", pactRef: "1030", poRef: "PO-1030-1", amountBaseUnits: "30000000", actorRef: S, supplierRef: S, facts: { orderRef: "PO-1030-1", byConfirmation: true } },
  { secondsAgo: 24 * HOUR + 10 * MINUTE, event: "SkuSold", origin: "quien-pide", pactRef: "1030", poRef: "PO-1030-1", amountBaseUnits: "15000000", actorRef: B, borrowerRef: B, facts: { orderRef: "PO-1030-1" } },
  { secondsAgo: 24 * HOUR + 10 * MINUTE, event: "SaleSplit", origin: "quien-pide", pactRef: "1030", amountBaseUnits: "12000000", actorRef: B, borrowerRef: B },
  { secondsAgo: 24 * HOUR + 5 * MINUTE, event: "SkuSold", origin: "quien-pide", pactRef: "1030", poRef: "PO-1030-1", amountBaseUnits: "15000000", actorRef: B, borrowerRef: B, facts: { orderRef: "PO-1030-1" } },
  { secondsAgo: 24 * HOUR + 5 * MINUTE, event: "SaleSplit", origin: "quien-pide", pactRef: "1030", amountBaseUnits: "12000000", actorRef: B, borrowerRef: B },
  { secondsAgo: 24 * HOUR + 2 * MINUTE, event: "SaleRecorded", origin: "quien-pide", pactRef: "1030", amountBaseUnits: "10000000", actorRef: B, borrowerRef: B },
  { secondsAgo: 24 * HOUR + 1 * MINUTE, event: "DayClosed", origin: "quien-pide", pactRef: "1030", amountBaseUnits: "5600000", actorRef: B, borrowerRef: B, facts: { onTime: true } },
  { secondsAgo: 24 * HOUR, event: "PactEvaluated", origin: "oficial", pactRef: "1030", actorRef: O, facts: { eligible: true } },
  { secondsAgo: 24 * HOUR, event: "LevelChanged", origin: "quien-pide", pactRef: "1030", actorRef: B, borrowerRef: B, facts: { levelFrom: 1, levelTo: 2 } },

  // ---- historical safety paths --------------------------------------------
  { secondsAgo: 6 * HOUR, event: "PactCreated", origin: "quien-pide", pactRef: "1038", amountBaseUnits: "40000000", actorRef: B, borrowerRef: B },
  { secondsAgo: 5 * HOUR + 50 * MINUTE, event: "PactFunded", origin: "fondeador", pactRef: "1038", amountBaseUnits: "40000000", actorRef: F },
  { secondsAgo: 5 * HOUR + 48 * MINUTE, event: "OrderEscrowed", origin: "fondeador", pactRef: "1038", poRef: "PO-1038-1", amountBaseUnits: "40000000", actorRef: F, supplierRef: S, facts: { orderRef: "PO-1038-1" } },
  { secondsAgo: 5 * HOUR, event: "OrderRefunded", origin: "proveedor", pactRef: "1038", poRef: "PO-1038-1", amountBaseUnits: "40000000", actorRef: S, supplierRef: S, facts: { orderRef: "PO-1038-1" } },
  { secondsAgo: 4 * HOUR, event: "PactCreated", origin: "quien-pide", pactRef: "1041", amountBaseUnits: "60000000", actorRef: B, borrowerRef: B },
  { secondsAgo: 3 * HOUR + 55 * MINUTE, event: "TermsConfirmed", origin: "oficial", pactRef: "1041", actorRef: O },
  { secondsAgo: 3 * HOUR + 52 * MINUTE, event: "PactFunded", origin: "fondeador", pactRef: "1041", amountBaseUnits: "60000000", actorRef: F },
  { secondsAgo: 3 * HOUR + 50 * MINUTE, event: "OrderEscrowed", origin: "fondeador", pactRef: "1041", poRef: "PO-1041-1", amountBaseUnits: "60000000", actorRef: F, supplierRef: S, facts: { orderRef: "PO-1041-1" } },
  { secondsAgo: 3 * HOUR, event: "OrderShipped", origin: "proveedor", pactRef: "1041", poRef: "PO-1041-1", actorRef: S, supplierRef: S, facts: { orderRef: "PO-1041-1" } },
  { secondsAgo: 2 * HOUR + 40 * MINUTE, event: "DisputeOpened", origin: "quien-pide", pactRef: "1041", poRef: "PO-1041-1", actorRef: B, borrowerRef: B, facts: { orderRef: "PO-1041-1" } },

  // ---- platform bootstrap -------------------------------------------------
  { secondsAgo: 3 * HOUR + 30 * MINUTE, event: "MarketInitialized", origin: "oficial", actorRef: O },
  { secondsAgo: 3 * HOUR + 20 * MINUTE, event: "SupplierRegistered", origin: "proveedor", actorRef: S, supplierRef: S },
  { secondsAgo: 3 * HOUR + 15 * MINUTE, event: "ScreeningRecorded", origin: "oficial", actorRef: O },
  { secondsAgo: 3 * HOUR + 10 * MINUTE, event: "AttestationIssued", origin: "oficial", actorRef: O },
  { secondsAgo: 2 * HOUR + 55 * MINUTE, event: "ListingCreated", origin: "proveedor", actorRef: S, supplierRef: S },

  // ---- today: Carmen's live cases Pact #1042 ------------------------------
  { secondsAgo: 2 * HOUR + 20 * MINUTE, event: "PactCreated", origin: "quien-pide", pactRef: "1042", amountBaseUnits: "80000000", actorRef: B, borrowerRef: B },
  { secondsAgo: 2 * HOUR + 18 * MINUTE, event: "OrderPlaced", origin: "quien-pide", pactRef: "1042", poRef: "PO-1042-1", amountBaseUnits: "80000000", actorRef: B, borrowerRef: B, facts: { orderRef: "PO-1042-1" } },
  { secondsAgo: 2 * HOUR + 10 * MINUTE, event: "TermsConfirmed", origin: "oficial", pactRef: "1042", actorRef: O },
  { secondsAgo: 2 * HOUR + 5 * MINUTE, event: "PactFunded", origin: "fondeador", pactRef: "1042", amountBaseUnits: "80000000", actorRef: F },
  { secondsAgo: 2 * HOUR + 3 * MINUTE, event: "OrderEscrowed", origin: "fondeador", pactRef: "1042", poRef: "PO-1042-1", amountBaseUnits: "80000000", actorRef: F, supplierRef: S, facts: { orderRef: "PO-1042-1" } },
  { secondsAgo: 1 * HOUR + 35 * MINUTE, event: "OrderShipped", origin: "proveedor", pactRef: "1042", poRef: "PO-1042-1", actorRef: S, supplierRef: S, facts: { orderRef: "PO-1042-1" } },
  { secondsAgo: 1 * HOUR + 25 * MINUTE, event: "DeliveryConfirmed", origin: "quien-pide", pactRef: "1042", poRef: "PO-1042-1", actorRef: B, borrowerRef: B, facts: { orderRef: "PO-1042-1" } },
  { secondsAgo: 1 * HOUR + 25 * MINUTE, event: "EscrowReleased", origin: "proveedor", pactRef: "1042", poRef: "PO-1042-1", amountBaseUnits: "80000000", actorRef: S, supplierRef: S, facts: { orderRef: "PO-1042-1", byConfirmation: true } },
  { secondsAgo: 50 * MINUTE, event: "SkuSold", origin: "quien-pide", pactRef: "1042", poRef: "PO-1042-1", amountBaseUnits: "20000000", actorRef: B, borrowerRef: B, facts: { orderRef: "PO-1042-1" } },
  { secondsAgo: 50 * MINUTE, event: "SaleSplit", origin: "quien-pide", pactRef: "1042", amountBaseUnits: "11200000", actorRef: B, borrowerRef: B },
  { secondsAgo: 35 * MINUTE, event: "SkuSold", origin: "quien-pide", pactRef: "1042", poRef: "PO-1042-1", amountBaseUnits: "20000000", actorRef: B, borrowerRef: B, facts: { orderRef: "PO-1042-1" } },
  { secondsAgo: 35 * MINUTE, event: "SaleSplit", origin: "quien-pide", pactRef: "1042", amountBaseUnits: "11200000", actorRef: B, borrowerRef: B },
  { secondsAgo: 20 * MINUTE, event: "SkuSold", origin: "quien-pide", pactRef: "1042", poRef: "PO-1042-1", amountBaseUnits: "20000000", actorRef: B, borrowerRef: B, facts: { orderRef: "PO-1042-1" } },
  { secondsAgo: 20 * MINUTE, event: "SaleSplit", origin: "quien-pide", pactRef: "1042", amountBaseUnits: "11200000", actorRef: B, borrowerRef: B },
  // Today's rail-B sale: declared, not yet settled by a close.
  { secondsAgo: 18 * MINUTE, event: "SaleRecorded", origin: "quien-pide", pactRef: "1042", amountBaseUnits: "5000000", actorRef: B, borrowerRef: B },
  { secondsAgo: 12 * MINUTE, event: "RestockPolicySet", origin: "quien-pide", pactRef: "1042", actorRef: B, borrowerRef: B },
  { secondsAgo: 8 * MINUTE, event: "OrderPlaced", origin: "agente", poRef: "PO-1042-R1", amountBaseUnits: "60000000", actorRef: A, borrowerRef: B, facts: { orderRef: "PO-1042-R1" } },
  { secondsAgo: 8 * MINUTE, event: "OrderEscrowed", origin: "agente", poRef: "PO-1042-R1", amountBaseUnits: "60000000", actorRef: A, supplierRef: S, facts: { orderRef: "PO-1042-R1" } },

  // ---- the fundable listing Luis sees on /funder --------------------------
  { secondsAgo: 30 * MINUTE, event: "PactCreated", origin: "quien-pide", pactRef: "1043", amountBaseUnits: "40000000", actorRef: B, borrowerRef: B },
  { secondsAgo: 28 * MINUTE, event: "OrderPlaced", origin: "quien-pide", pactRef: "1043", poRef: "PO-1043-1", amountBaseUnits: "40000000", actorRef: B, borrowerRef: B, facts: { orderRef: "PO-1043-1" } },
  { secondsAgo: 26 * MINUTE, event: "TermsConfirmed", origin: "oficial", pactRef: "1043", actorRef: O },

  // ---- the draft Pact the officer still has to confirm --------------------
  { secondsAgo: 14 * MINUTE, event: "PactCreated", origin: "quien-pide", pactRef: "1044", amountBaseUnits: "20000000", actorRef: B, borrowerRef: B },
  { secondsAgo: 13 * MINUTE, event: "OrderPlaced", origin: "quien-pide", pactRef: "1044", poRef: "PO-1044-1", amountBaseUnits: "20000000", actorRef: B, borrowerRef: B, facts: { orderRef: "PO-1044-1" } },
];

export const AUDIT_EVENTS: AuditEvent[] = EVENT_SEEDS.map((seed, index) => ({
  id: `evt-${index + 1}`,
  atUnix: at(seed.secondsAgo),
  event: seed.event,
  origin: seed.origin,
  pactRef: seed.pactRef ?? null,
  poRef: seed.poRef ?? null,
  amountBaseUnits: seed.amountBaseUnits ?? null,
  actorRef: seed.actorRef,
  signatureRef: fixtureSignature(`${seed.event}:${seed.secondsAgo}:${seed.actorRef}`),
  borrowerRef: seed.borrowerRef ?? null,
  supplierRef: seed.supplierRef ?? null,
  facts: seed.facts ?? {},
}))
  .sort((a, b) => a.atUnix - b.atUnix)
  .map((event, index) => ({ ...event, id: `evt-${index + 1}` }));

/* --------------------------------------------------------- money trail --- */

function eventFor(name: string, pactRef: string): AuditEvent {
  const match = AUDIT_EVENTS.find((event) => event.event === name && event.pactRef === pactRef);
  if (!match) {
    throw new Error(`fixture event ${name} missing for pact ${pactRef}`);
  }
  return match;
}

export function moneyTrailForPact(pactRef: string): PactDetail["trail"] {
  const pact = PACTS.find((item) => item.pactRef === pactRef);
  if (!pact) return [];

  const leg = (
    stage: string,
    from: string,
    to: string,
    amountBaseUnits: string | null,
    events: string[],
    origin: AuditEvent["origin"],
    detail: string,
  ) => ({
    stage,
    from,
    to,
    amountBaseUnits,
    events,
    signatureRef: events.length > 0 ? eventFor(events[0], pactRef).signatureRef : null,
    origin,
    detail,
  });

  if (pactRef === "1030") {
    return [
      leg("Fondeado", "Luis", "Pact vault", "30000000", ["PactFunded"], "fondeador", "Fondeo registrado ayer"),
      leg("En custodia", "Pact vault", "Order vault", "30000000", ["OrderEscrowed"], "fondeador", "Pedido en custodia"),
      leg("Enviado", "—", "—", null, ["OrderShipped"], "proveedor", "Sin movimiento de fondos"),
      leg("Liberado", "Order vault", "Distribuidora Aurora", "30000000", ["EscrowReleased"], "proveedor", "Liberado con la confirmación de Carmen"),
      leg("Cobros", "Ventas QR y cierre diario", "Luis + operación + Carmen", "29600000", ["SaleSplit"], "quien-pide", "Pact pagado completo"),
      leg("Evaluado", "—", "—", null, ["PactEvaluated"], "oficial", "Subió el nivel de 1 a 2"),
    ];
  }

  if (pactRef === "1038") {
    return [
      leg("Fondeado", "Luis", "Pact vault", "40000000", ["PactFunded"], "fondeador", "Fondeo registrado"),
      leg("En custodia", "Pact vault", "Order vault", "40000000", ["OrderEscrowed"], "fondeador", "Pedido en custodia"),
      leg("Reembolsado", "Order vault → Pact vault → Luis", "Luis", "40000000", ["OrderRefunded"], "proveedor", "No se envió a tiempo; reembolso automático"),
    ];
  }

  if (pactRef === "1041") {
    return [
      leg("Fondeado", "Luis", "Pact vault", "60000000", ["PactFunded"], "fondeador", "Fondeo registrado"),
      leg("En custodia", "Pact vault", "Order vault", "60000000", ["OrderEscrowed"], "fondeador", "Pedido en custodia"),
      leg("Enviado", "—", "—", null, ["OrderShipped"], "proveedor", "Sin movimiento de fondos; solo la nota de despacho"),
      leg("En disputa", "Order vault (retenido)", "—", "60000000", ["DisputeOpened"], "quien-pide", "El dinero sigue retenido hasta la decisión del oficial"),
    ];
  }

  if (pactRef === "1044") {
    return [
      leg("En revisión", "—", "—", null, ["PactCreated"], "quien-pide", "Pedido creado por Carmen"),
      leg("Pedido creado", "—", "—", "20000000", ["OrderPlaced"], "quien-pide", "10 unidades reservadas del catálogo"),
    ];
  }

  if (pactRef === "1043") {
    return [
      leg("En revisión", "—", "—", null, ["PactCreated"], "quien-pide", "Pedido creado, esperando confirmación de términos"),
      leg("Pedido creado", "—", "—", "40000000", ["OrderPlaced"], "quien-pide", "20 unidades reservadas del catálogo"),
      leg("Términos confirmados", "—", "—", null, ["TermsConfirmed"], "oficial", "Listo para fondear"),
    ];
  }

  return [
    leg("Fondeado", "Luis", "Pact vault", "80000000", ["PactFunded"], "fondeador", "Fondeo registrado"),
    leg("En custodia", "Pact vault", "Order vault", "80000000", ["OrderEscrowed"], "fondeador", "Dinero en custodia, no en poder de Carmen"),
    leg("Enviado", "—", "—", null, ["OrderShipped"], "proveedor", "Sin movimiento de fondos; solo la nota de despacho"),
    leg("Liberado", "Order vault", "Distribuidora Aurora", "80000000", ["EscrowReleased"], "proveedor", "Liberado con la confirmación de Carmen"),
    leg("Cobros", "Ventas QR", "Luis + operación + Carmen", "33600000", ["SaleSplit"], "quien-pide", "Repagos atómicos por cada venta"),
    leg("Reposición", "Reserva de Carmen", "Order vault #2", "60000000", ["OrderPlaced"], "agente", "Pedido del agente dentro de los topes"),
  ];
}

/* ------------------------------------------------------------- detail ----- */

const REPAID: Record<string, string> = {
  "1030": "29600000",
  "1042": "33600000",
};

const REFUNDED: Record<string, string> = {
  "1038": "40000000",
};

const OUTSTANDING: Record<string, string> = {
  "1030": "0",
  "1038": "0",
  "1043": "0",
  "1044": "0",
};

function outstandingFor(summary: PactSummary): string {
  const fixed = OUTSTANDING[summary.pactRef];
  if (fixed !== undefined) return fixed;
  return String(BigInt(summary.amountBaseUnits) - BigInt(REPAID[summary.pactRef] ?? "0"));
}

export function pactDetail(pactRef: string): PactDetail | null {
  const summary = PACTS.find((pact) => pact.pactRef === pactRef);
  if (!summary) return null;

  const order = getOrderForPact(pactRef);
  const funded = !(summary.state === "Draft" || summary.state === "Listed");

  return {
    summary,
    // Catalog invariant: `Pact.invoice_hash` equals the order's lines hash.
    invoiceHashHex: order?.linesHash ?? "",
    order,
    fundedAtUnix: funded ? (order?.escrowedAtUnix ?? at(2 * HOUR + 5 * MINUTE)) : null,
    repaidBaseUnits: REPAID[pactRef] ?? "0",
    outstandingBaseUnits: outstandingFor(summary),
    releasedToSupplierBaseUnits: order?.state === "Released" ? order.totalBaseUnits : "0",
    refundedToFunderBaseUnits: REFUNDED[pactRef] ?? "0",
    inventory: inventoryForPact(pactRef),
    trail: moneyTrailForPact(pactRef),
    fixture: true,
  };
}

/* --------------------------------------------------- profile fixture views --- */

export const BORROWER_PROFILE: BorrowerProfileView = {
  label: CAST.borrower.label,
  businessLabel: CAST.borrower.business,
  verified: CAST.borrower.verified,
  level: CAST.borrower.level,
  limitBaseUnits: CAST.borrower.limitBaseUnits,
  incomeSource: CAST.borrower.incomeSource,
  onHandQty: INVENTORY_CASES.onHandQty,
  repaidBaseUnits: REPAID["1042"] ?? "0",
  outstandingBaseUnits: outstandingFor(PACT_ACTIVE),
  levelUp: {
    fromLevel: CAST.borrower.previousLevel,
    toLevel: CAST.borrower.level,
    limitBaseUnits: CAST.borrower.limitBaseUnits,
  },
  personaNote: "Negocio ficticio del piloto; datos de prueba.",
  /**
   * Fixture counters (spec 011 §7): the same fields `MerchantProfile` carries,
   * shaped so the level ladder and the underwriting table render in fixture mode
   * without pretending they came from an account.
   */
  counters: {
    onTimePayments: 1,
    latePayments: 0,
    closedPacts: 1,
    defaults: 0,
    confirmedDeliveries: 1,
    disputesOpened: 0,
    disputesLost: 0,
    poCount: 2,
    frozen: false,
    locked: false,
    kycAttested: true,
    tier: 1,
    verification: "kyb",
    verificationHashHex: "5c1e7a04b9d3f6812c4a05e7f9b1d3c6a8e204f7b5d9c1e3a7f04b6d8c2e1a95",
    historyHashHex: "b7d04e6a1c3f58192e0a7c4b6d8f1a35c9e7b0d2f4681a3c5e7b9d0f2a4c6815",
    expiresAtUnix: 0,
    incomeSourceLabel: CAST.borrower.incomeSource,
    attestedIncomeBaseUnits: "0",
    kind: "Merchant",
  },
  accountRef: CAST.borrower.accountRef,
  ownerRef: CAST.borrower.accountRef,
};

export const FUNDER_PROFILE: FunderProfileView = {
  label: CAST.funder.label,
  kycVerified: CAST.funder.kycVerified,
  screeningNote: "Screening simulado, cerrado ante cualquier duda.",
  accountRef: CAST.funder.accountRef,
};

export const OFFICER_LABEL = CAST.officer.label;
export const AGENT_LABEL = CAST.agent.label;
export const BORROWER_ACCOUNT_REF = CAST.borrower.accountRef;
export const SUPPLIER_ACCOUNT_REF = CAST.supplier.accountRef;
export const FUNDER_ACCOUNT_REF = CAST.funder.accountRef;

/** Kept for the demo bar fallbacks; the live path uses `before` for deadlines. */
export { before };
