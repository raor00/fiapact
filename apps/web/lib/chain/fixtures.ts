/**
 * Labelled demo fixture (spec 004 §6).
 *
 * Everything here is fictional pilot test data. Nothing in this module is a
 * market figure, a live balance or a confirmed chain write: it is the snapshot
 * the fixture adapter replays so the whole demo renders before the SDK is
 * wired. Real chain accounts replace these values bucket by bucket once
 * `NEXT_PUBLIC_FIAPACT_MODE=live` is switched on (depends on the dependency-pin
 * GO and on the program instructions landing).
 *
 * The cast is fixed by spec 004 §2:
 *   Carmen (Merchant, live), Luis (funder, live), Distribuidora Aurora
 *   (supplier, live), Oficial de cumplimiento (live), and Andreína
 *   (Individual, SCREEN ONLY, roadmap pending legal review).
 */

import type {
  AgentActivityItem,
  AuditEvent,
  DailyCloseView,
  InventoryRow,
  Listing,
  PactDetail,
  PactSummary,
  PurchaseOrderView,
  RestockPolicyView,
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

function at(secondsAgo: number): number {
  return FIXTURE_CLOCK_UNIX - secondsAgo;
}

/* ----------------------------------------------------------- fake refs --- */

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/**
 * Deterministic pseudo-signature. This is NOT a real transaction signature and
 * it is never used as one: it exists so every audit row has a stable,
 * clickable-looking reference in fixture mode.
 */
function pseudoSignature(seed: string): string {
  let state = 0;
  for (let i = 0; i < seed.length; i += 1) {
    state = (state * 31 + seed.charCodeAt(i)) % 2147483647;
  }
  let out = "";
  for (let i = 0; i < 88; i += 1) {
    state = (state * 1103515245 + 12345) % 2147483648;
    out += B58[state % B58.length];
  }
  return out;
}

export function fixtureSignature(seed: string): string {
  return pseudoSignature(seed);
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
    accountRef: "mrcCarmenFixtureAccountRef7d2a",
  },
  funder: {
    label: "Luis",
    note: "Fondeador ficticio del piloto; screening simulado.",
    kycVerified: true,
    email: "luis.demo@example.test",
    accountRef: "fndLuisFixtureAccountRef4b81",
  },
  supplier: {
    label: "Distribuidora Aurora",
    note: "Proveedor ficticio del piloto; KYB simulado.",
    accountRef: "supAuroraFixtureAccountRef9c30",
  },
  officer: {
    label: "Oficial de cumplimiento",
    note: "Rol humano del piloto; atestación simulada.",
    accountRef: "ofcComplianceFixtureAccountRef1e05",
  },
  agent: {
    label: "Agente de reposición",
    note: "Llave delegada restringida a agent_place_order.",
    accountRef: "agtRestockFixtureAccountRef6a77",
  },
} as const;

/** Screen-only persona: zero chain writes, hidden restock tab (spec 004 §4.2). */
export const ANDREINA_SCREEN_ONLY = {
  label: "Andreína",
  business: "Instituto Cardón",
  kind: "Individual" as const,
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
  installmentNote:
    "El curso se paga directo al instituto; tú pagas en cuotas fijas cada quincena.",
  disabledCaption: "Demostración visual · no activo en piloto",
} as const;

/* -------------------------------------------------------------- listing --- */

export const LISTING_CASES: Listing = {
  listingRef: "lst-aurora-cases-v1",
  sku: "FRS-IP13-SIL",
  title: "Forro de silicona para iPhone 13",
  supplierLabel: CAST.supplier.label,
  supplierVerified: true,
  category: "Accesorios",
  unitPriceBaseUnits: "2000000",
  qtyAvailable: 160,
  minOrderQty: 10,
  listingVersion: 1,
  fixture: true,
};

/** Extra catalog rows so the category filter is honest, not decorative. */
export const LISTING_EXTRA: Listing[] = [
  {
    listingRef: "lst-aurora-boxes-v1",
    sku: "EMP-CJ10-KRAFT",
    title: "Caja kraft para despacho (10 unidades)",
    supplierLabel: CAST.supplier.label,
    supplierVerified: true,
    category: "Empaques",
    unitPriceBaseUnits: "1500000",
    qtyAvailable: 80,
    minOrderQty: 5,
    listingVersion: 1,
    fixture: true,
  },
  {
    listingRef: "lst-cardon-seat-v1",
    sku: "CUR-CONT-SEAT",
    title: "Puesto en curso de contabilidad (Instituto Cardón)",
    supplierLabel: "Instituto Cardón",
    supplierVerified: true,
    category: "Cursos",
    unitPriceBaseUnits: "90000000",
    qtyAvailable: 12,
    minOrderQty: 1,
    listingVersion: 1,
    fixture: true,
  },
];

export const LISTINGS: Listing[] = [LISTING_CASES, ...LISTING_EXTRA];

/* ------------------------------------------------------- orders & pacts --- */

/**
 * Canonical single-line hash recorded for each fixture order. These constants
 * are the real sha256 of the 48-byte preimage
 * `listingKey(32) || listingVersion(u32le) || qty(u32le) || unitPrice(u64le)`,
 * so the /audit verifier recomputes them instead of echoing them.
 */
export const FIXTURE_LISTING_KEY_HEX =
  "3f8a51d2c7b94e06a1d5f3b870c24e91d6a0b57c2e813f490ab6d5c1e27f0348";

const ORDER_1042: PurchaseOrderView = {
  poRef: "PO-1042-1",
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

const ORDER_1041: PurchaseOrderView = {
  poRef: "PO-1041-1",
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

const ORDER_1044: PurchaseOrderView = {
  poRef: "PO-1044-1",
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

/** Restock-agent order: 30 units x US$2.00 = US$60.00 out of Carmen's reserve. */
export const ORDER_RESTOCK: PurchaseOrderView = {
  poRef: "PO-1042-R1",
  pactRef: "1042",
  listingRef: LISTING_CASES.listingRef,
  sku: LISTING_CASES.sku,
  qty: 30,
  unitPriceBaseUnits: "2000000",
  totalBaseUnits: "60000000",
  state: "Escrowed",
  origin: "RestockAgent",
  releasedByConfirmation: false,
  escrowedAtUnix: at(8 * MINUTE),
  shipByUnix: at(8 * MINUTE + 2 * HOUR),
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

export const PACT_LISTED: PactSummary = {
  pactRef: "1043",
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

export const PACT_DISPUTED: PactSummary = {
  pactRef: "1041",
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

export const PACT_DRAFT: PactSummary = {
  pactRef: "1044",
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

export const PACT_ANDREINA: PactSummary = {
  pactRef: "preview-andreina",
  borrowerLabel: ANDREINA_SCREEN_ONLY.business,
  borrowerKind: "Individual",
  level: 1,
  limitBaseUnits: "100000000",
  supplierLabel: "Instituto Cardón",
  sku: "CUR-CONT-SEAT",
  qty: 1,
  unitPriceBaseUnits: "90000000",
  amountBaseUnits: "90000000",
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
];

/* ------------------------------------------------------------ inventory --- */

export const INVENTORY_1042: InventoryRow = {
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

export const INVENTORY_1041: InventoryRow = {
  sku: LISTING_CASES.sku,
  orderedQty: 30,
  deliveredQty: 0,
  releasedByTimeoutQty: 0,
  soldVerifiedQty: 0,
  soldDeclaredQty: 0,
  onHandQty: 0,
  openOrderQty: 0,
  oversoldQty: 0,
};

export const INVENTORY_1038: InventoryRow = {
  sku: LISTING_CASES.sku,
  orderedQty: 20,
  deliveredQty: 0,
  releasedByTimeoutQty: 0,
  soldVerifiedQty: 0,
  soldDeclaredQty: 0,
  onHandQty: 0,
  openOrderQty: 0,
  oversoldQty: 0,
};

export const INVENTORY_1044: InventoryRow = {
  sku: LISTING_CASES.sku,
  orderedQty: 10,
  deliveredQty: 0,
  releasedByTimeoutQty: 0,
  soldVerifiedQty: 0,
  soldDeclaredQty: 0,
  onHandQty: 0,
  openOrderQty: 0,
  oversoldQty: 0,
};

export function inventoryForPact(pactRef: string): InventoryRow {
  if (pactRef === "1044") return INVENTORY_1044;
  if (pactRef === "1041") return INVENTORY_1041;
  if (pactRef === "1038") return INVENTORY_1038;
  return INVENTORY_1042;
}

/* ------------------------------------------------------------- supplier --- */

export const SUPPLIER: SupplierProfileView = {
  supplierLabel: CAST.supplier.label,
  kybVerified: true,
  verificationExpiresAtUnix: at(-90 * 24 * HOUR),
  screeningRefTruncated: "scr_aurora_8f31…c40e",
  ordersReleased: 4,
  ordersRefundedNotShipped: 1,
  disputesAgainst: 2,
  disputesLost: 0,
  activeListing: LISTING_CASES,
  fixture: true,
};

/* ---------------------------------------------------------- daily close --- */

export const DAILY_CLOSE: DailyCloseView = {
  pactRef: PACT_ACTIVE.pactRef,
  businessDate: caracasBusinessDate(FIXTURE_CLOCK_UNIX),
  declaredCashBaseUnits: "10000000",
  pendingSplitBaseUnits: "5600000",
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
  reserveBaseUnits: "0",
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
    atUnix: at(8 * MINUTE),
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
};

const EVENT_SEEDS: EventSeed[] = [
  // Historical safety paths, so the audit page proves them without a live run.
  { secondsAgo: 6 * HOUR, event: "PactCreated", origin: "quien-pide", pactRef: "1038", amountBaseUnits: "40000000", actorRef: CAST.borrower.accountRef },
  { secondsAgo: 5 * HOUR + 50 * MINUTE, event: "PactFunded", origin: "fondeador", pactRef: "1038", amountBaseUnits: "40000000", actorRef: CAST.funder.accountRef },
  { secondsAgo: 5 * HOUR + 48 * MINUTE, event: "OrderEscrowed", origin: "fondeador", pactRef: "1038", poRef: "PO-1038-1", amountBaseUnits: "40000000", actorRef: CAST.funder.accountRef },
  { secondsAgo: 5 * HOUR, event: "OrderRefunded", origin: "proveedor", pactRef: "1038", poRef: "PO-1038-1", amountBaseUnits: "40000000", actorRef: CAST.supplier.accountRef },
  { secondsAgo: 4 * HOUR, event: "PactCreated", origin: "quien-pide", pactRef: "1041", amountBaseUnits: "60000000", actorRef: CAST.borrower.accountRef },
  { secondsAgo: 3 * HOUR + 55 * MINUTE, event: "TermsConfirmed", origin: "oficial", pactRef: "1041", actorRef: CAST.officer.accountRef },
  { secondsAgo: 3 * HOUR + 52 * MINUTE, event: "PactFunded", origin: "fondeador", pactRef: "1041", amountBaseUnits: "60000000", actorRef: CAST.funder.accountRef },
  { secondsAgo: 3 * HOUR + 50 * MINUTE, event: "OrderEscrowed", origin: "fondeador", pactRef: "1041", poRef: "PO-1041-1", amountBaseUnits: "60000000", actorRef: CAST.funder.accountRef },
  { secondsAgo: 3 * HOUR, event: "OrderShipped", origin: "proveedor", pactRef: "1041", poRef: "PO-1041-1", actorRef: CAST.supplier.accountRef },
  { secondsAgo: 2 * HOUR + 40 * MINUTE, event: "DisputeOpened", origin: "quien-pide", pactRef: "1041", poRef: "PO-1041-1", actorRef: CAST.borrower.accountRef },

  // Platform bootstrap and the live Carmen spine.
  { secondsAgo: 3 * HOUR + 30 * MINUTE, event: "MarketInitialized", origin: "oficial", actorRef: CAST.officer.accountRef },
  { secondsAgo: 3 * HOUR + 20 * MINUTE, event: "SupplierRegistered", origin: "proveedor", actorRef: CAST.supplier.accountRef },
  { secondsAgo: 3 * HOUR + 15 * MINUTE, event: "ScreeningRecorded", origin: "oficial", actorRef: CAST.officer.accountRef },
  { secondsAgo: 3 * HOUR + 10 * MINUTE, event: "AttestationIssued", origin: "oficial", actorRef: CAST.officer.accountRef },
  { secondsAgo: 2 * HOUR + 55 * MINUTE, event: "ListingCreated", origin: "proveedor", actorRef: CAST.supplier.accountRef },
  { secondsAgo: 2 * HOUR + 20 * MINUTE, event: "PactCreated", origin: "quien-pide", pactRef: "1042", amountBaseUnits: "80000000", actorRef: CAST.borrower.accountRef },
  { secondsAgo: 2 * HOUR + 18 * MINUTE, event: "OrderPlaced", origin: "quien-pide", pactRef: "1042", poRef: "PO-1042-1", amountBaseUnits: "80000000", actorRef: CAST.borrower.accountRef },
  { secondsAgo: 2 * HOUR + 10 * MINUTE, event: "TermsConfirmed", origin: "oficial", pactRef: "1042", actorRef: CAST.officer.accountRef },
  { secondsAgo: 2 * HOUR + 5 * MINUTE, event: "PactFunded", origin: "fondeador", pactRef: "1042", amountBaseUnits: "80000000", actorRef: CAST.funder.accountRef },
  { secondsAgo: 2 * HOUR + 3 * MINUTE, event: "OrderEscrowed", origin: "fondeador", pactRef: "1042", poRef: "PO-1042-1", amountBaseUnits: "80000000", actorRef: CAST.funder.accountRef },
  { secondsAgo: 1 * HOUR + 35 * MINUTE, event: "OrderShipped", origin: "proveedor", pactRef: "1042", poRef: "PO-1042-1", actorRef: CAST.supplier.accountRef },
  { secondsAgo: 1 * HOUR + 25 * MINUTE, event: "DeliveryConfirmed", origin: "quien-pide", pactRef: "1042", poRef: "PO-1042-1", actorRef: CAST.borrower.accountRef },
  { secondsAgo: 1 * HOUR + 25 * MINUTE, event: "EscrowReleased", origin: "proveedor", pactRef: "1042", poRef: "PO-1042-1", amountBaseUnits: "80000000", actorRef: CAST.supplier.accountRef },
  { secondsAgo: 50 * MINUTE, event: "SkuSold", origin: "quien-pide", pactRef: "1042", poRef: "PO-1042-1", amountBaseUnits: "20000000", actorRef: CAST.borrower.accountRef },
  { secondsAgo: 50 * MINUTE, event: "SaleSplit", origin: "quien-pide", pactRef: "1042", amountBaseUnits: "11200000", actorRef: CAST.borrower.accountRef },
  { secondsAgo: 35 * MINUTE, event: "SkuSold", origin: "quien-pide", pactRef: "1042", poRef: "PO-1042-1", amountBaseUnits: "20000000", actorRef: CAST.borrower.accountRef },
  { secondsAgo: 35 * MINUTE, event: "SaleSplit", origin: "quien-pide", pactRef: "1042", amountBaseUnits: "11200000", actorRef: CAST.borrower.accountRef },
  { secondsAgo: 20 * MINUTE, event: "SkuSold", origin: "quien-pide", pactRef: "1042", poRef: "PO-1042-1", amountBaseUnits: "20000000", actorRef: CAST.borrower.accountRef },
  { secondsAgo: 20 * MINUTE, event: "SaleSplit", origin: "quien-pide", pactRef: "1042", amountBaseUnits: "11200000", actorRef: CAST.borrower.accountRef },
  { secondsAgo: 18 * MINUTE, event: "SaleRecorded", origin: "quien-pide", pactRef: "1042", amountBaseUnits: "10000000", actorRef: CAST.borrower.accountRef },
  { secondsAgo: 16 * MINUTE, event: "DayClosed", origin: "quien-pide", pactRef: "1042", amountBaseUnits: "5600000", actorRef: CAST.borrower.accountRef },
  { secondsAgo: 15 * MINUTE, event: "PactEvaluated", origin: "oficial", pactRef: "1042", actorRef: CAST.officer.accountRef },
  { secondsAgo: 15 * MINUTE, event: "LevelChanged", origin: "oficial", pactRef: "1042", actorRef: CAST.borrower.accountRef },
  { secondsAgo: 12 * MINUTE, event: "RestockPolicySet", origin: "quien-pide", pactRef: "1042", actorRef: CAST.borrower.accountRef },
  { secondsAgo: 8 * MINUTE, event: "OrderPlaced", origin: "agente", pactRef: "1042", poRef: "PO-1042-R1", amountBaseUnits: "60000000", actorRef: CAST.agent.accountRef },
  { secondsAgo: 8 * MINUTE, event: "OrderEscrowed", origin: "agente", pactRef: "1042", poRef: "PO-1042-R1", amountBaseUnits: "60000000", actorRef: CAST.agent.accountRef },

  // The fundable listing Luis sees on /funder.
  { secondsAgo: 30 * MINUTE, event: "PactCreated", origin: "quien-pide", pactRef: "1043", amountBaseUnits: "40000000", actorRef: CAST.borrower.accountRef },
  { secondsAgo: 28 * MINUTE, event: "OrderPlaced", origin: "quien-pide", pactRef: "1043", poRef: "PO-1043-1", amountBaseUnits: "40000000", actorRef: CAST.borrower.accountRef },
  { secondsAgo: 26 * MINUTE, event: "TermsConfirmed", origin: "oficial", pactRef: "1043", actorRef: CAST.officer.accountRef },
  { secondsAgo: 14 * MINUTE, event: "PactCreated", origin: "quien-pide", pactRef: "1044", amountBaseUnits: "20000000", actorRef: CAST.borrower.accountRef },
  { secondsAgo: 13 * MINUTE, event: "OrderPlaced", origin: "quien-pide", pactRef: "1044", poRef: "PO-1044-1", amountBaseUnits: "20000000", actorRef: CAST.borrower.accountRef },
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
    leg("Liberado", "Order vault", "Distribuidora Aurora", "80000000", ["EscrowReleased"], "proveedor", "Liberado con tu confirmación de entrega"),
    leg("Cobros", "Ventas QR y cierre diario", "Luis + operación + Carmen", "33600000", ["SaleSplit"], "quien-pide", "Repagos atómicos por cada venta"),
    leg("Reposición", "Reserva de Carmen", "Order vault #2", "60000000", ["OrderPlaced"], "agente", "Pedido del agente dentro de los topes"),
  ];
}

/* ------------------------------------------------------------- detail ----- */

export function pactDetail(pactRef: string): PactDetail | null {
  const summary = PACTS.find((pact) => pact.pactRef === pactRef);
  if (!summary) return null;

  const repaid = pactRef === "1042" ? "33600000" : "0";
  const released = pactRef === "1042" ? "80000000" : "0";
  const refunded = pactRef === "1038" ? "40000000" : "0";
  const outstanding =
    pactRef === "1042"
      ? "46400000"
      : pactRef === "1038" || summary.state === "Draft" || summary.state === "Listed"
        ? "0"
        : summary.amountBaseUnits;

  return {
    summary,
    order: getOrderForPact(pactRef),
    fundedAtUnix:
      summary.state === "Draft" || summary.state === "Listed" ? null : at(2 * HOUR + 5 * MINUTE),
    repaidBaseUnits: repaid,
    outstandingBaseUnits: outstanding,
    releasedToSupplierBaseUnits: released,
    refundedToFunderBaseUnits: refunded,
    inventory: inventoryForPact(pactRef),
    trail: moneyTrailForPact(pactRef),
    fixture: true,
  };
}
