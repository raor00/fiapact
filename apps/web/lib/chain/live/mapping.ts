/**
 * Mapping from committed `@fiapact/sdk` account/event shapes to the domain types
 * the screens render. Pure functions: no RPC, no clock, no fixtures.
 *
 * Labels: the chain carries no names (no PII), so live surfaces label parties as
 * `Comercio 7xK2…9pQ` derived from the account key. Persona names stay a fixture
 * label and are never claimed as on-chain data.
 */

import type {
  InventoryPositionAccount,
  ListingAccount,
  MerchantProfileAccount,
  PactAccount,
  PactEscrowAccount,
  PurchaseOrderAccount,
  RestockPolicyAccount,
  SupplierProfileAccount,
} from "@fiapact/sdk";
import type {
  AuditEvent,
  AuditEventFacts,
  BorrowerProfileView,
  DailyCloseView,
  InventoryRow,
  Listing,
  MerchantProfileCounters,
  MoneyTrailLeg,
  OrderState,
  PactDetail,
  PactState,
  PactSummary,
  PurchaseOrderView,
  RestockPolicyView,
  SupplierProfileView,
} from "../types";
import { truncateRef } from "../format";
import type { ChainIndex, ScannedEvent } from "./index-scan";

const PACT_STATES: Record<string, PactState> = {
  draft: "Draft",
  listed: "Listed",
  funded: "Funded",
  supplierPaid: "SupplierPaid",
  repaying: "Repaying",
  repaid: "Repaid",
  frozen: "Frozen",
  defaulted: "Defaulted",
  cancelled: "Cancelled",
};

const ORDER_STATES: Record<string, OrderState> = {
  draft: "Draft",
  escrowed: "Escrowed",
  shipped: "Shipped",
  released: "Released",
  refunded: "Refunded",
  disputed: "Disputed",
};

export function mapPactState(state: string): PactState {
  const mapped = PACT_STATES[state];
  if (!mapped) throw new Error(`unknown PactState "${state}"`);
  return mapped;
}

export function mapOrderState(state: string): OrderState {
  const mapped = ORDER_STATES[state];
  if (!mapped) throw new Error(`unknown OrderState "${state}"`);
  return mapped;
}

/** `Comercio 7xK2…9pQ` — a label, never an identity claim. */
export function accountLabel(role: string, address: string | null | undefined): string {
  if (!address) return `${role} (sin cuenta)`;
  return `${role} ${truncateRef(address, 4, 4)}`;
}

const BYTES = (value: Uint8Array | null | undefined): string =>
  value && value.length > 0
    ? Array.from(value, (byte) => byte.toString(16).padStart(2, "0")).join("")
    : "";

/* -------------------------------------------------------------- accounts --- */

export function toListing(account: ListingAccount, address: string): Listing {
  const sku = new TextDecoder()
    .decode(account.skuCode)
    .replace(/\u0000+/g, "")
    .trim();
  void account.bump;
  return {
    listingRef: address,
    accountRef: address,
    sku: sku || truncateRef(address, 4, 4),
    title: `Publicación ${truncateRef(address, 4, 4)}`,
    itemNoun: "unidades",
    supplierLabel: accountLabel("Proveedor", account.supplier),
    supplierVerified: account.active,
    category: mapCategory(account.unit),
    unitPriceBaseUnits: account.unitPrice.toString(),
    qtyAvailable: account.qtyAvailable,
    minOrderQty: account.minOrderQty,
    listingVersion: account.version,
    fixture: false,
  };
}

function mapCategory(unit: string): Listing["category"] {
  if (unit === "box" || unit === "pack") return "Empaques";
  if (unit === "seat" || unit === "hour") return "Cursos";
  return "Accesorios";
}

export function toPurchaseOrder(account: PurchaseOrderAccount, address: string): PurchaseOrderView {
  const dispute = account.dispute;
  const hasDispute = dispute.openedAt > 0;
  return {
    poRef: address,
    accountRef: address,
    pactRef: account.pact,
    listingRef: account.listing,
    sku: truncateRef(account.listing, 4, 4),
    qty: account.qty,
    unitPriceBaseUnits: account.unitPrice.toString(),
    totalBaseUnits: account.total.toString(),
    state: mapOrderState(account.state),
    origin: account.origin === "restockAgent" ? "RestockAgent" : "Borrower",
    releasedByConfirmation: account.releasedByConfirmation,
    escrowedAtUnix: account.escrowedAt > 0 ? account.escrowedAt : null,
    shipByUnix: account.shipBy > 0 ? account.shipBy : null,
    confirmByUnix: account.confirmBy > 0 ? account.confirmBy : null,
    dispute: hasDispute
      ? {
          // The committed enum has no short-quantity variant: "other" is the
          // honest bucket, everything else maps one to one.
          reason:
            dispute.reason === "damaged"
              ? "Damaged"
              : dispute.reason === "wrongItem"
                ? "WrongItem"
                : "ShortQuantity",
          openedAtUnix: dispute.openedAt,
          evidenceRef: BYTES(dispute.evidenceHash) ? "prueba en cadena (hash)" : null,
          shipmentRef: BYTES(account.shipmentHash) ? "nota de despacho (hash)" : null,
          titleHashRef: BYTES(account.linesHash),
          shipmentHashRef: BYTES(account.shipmentHash) || null,
          evidenceHashRef: BYTES(dispute.evidenceHash) || null,
          decision: dispute.supplierBps === 10_000 ? "supplier" : dispute.supplierBps === 0 && dispute.resolver !== "" ? "origin" : null,
        }
      : null,
    linesHash: BYTES(account.linesHash),
  };
}

export function toInventoryRow(account: InventoryPositionAccount): InventoryRow {
  return {
    sku: truncateRef(account.listing, 4, 4),
    orderedQty: Number(account.deliveredTotal),
    deliveredQty: Number(account.deliveredTotal),
    releasedByTimeoutQty: 0,
    soldVerifiedQty: Number(account.soldVerified),
    soldDeclaredQty: Number(account.soldDeclared),
    onHandQty: account.onHand,
    openOrderQty: account.openOrderQty,
    oversoldQty: account.oversold,
  };
}

export function toSupplierProfile(
  account: SupplierProfileAccount,
  address: string,
  listing: Listing | null,
): SupplierProfileView {
  return {
    supplierLabel: accountLabel("Proveedor", account.owner),
    accountRef: address,
    status:
      account.status === "frozen"
        ? "frozen"
        : account.status === "offboarded"
          ? "offboarded"
          : "active",
    kybVerified: account.kybAttested,
    verificationExpiresAtUnix: account.expiresAt,
    screeningRefTruncated: BYTES(account.screeningHash)
      ? `${truncateRef(BYTES(account.screeningHash), 8, 6)}`
      : "sin registro",
    ordersReleased: account.ordersReleased,
    ordersRefundedNotShipped: account.ordersRefundedNotShipped,
    disputesAgainst: account.disputesAgainst,
    disputesLost: account.disputesLost,
    activeListing:
      listing ?? {
        listingRef: "",
        accountRef: "",
        sku: "—",
        title: "Sin publicación activa",
        itemNoun: "unidades",
        supplierLabel: accountLabel("Proveedor", account.owner),
        supplierVerified: false,
        category: "Accesorios",
        unitPriceBaseUnits: "0",
        qtyAvailable: 0,
        minOrderQty: 1,
        listingVersion: 0,
        fixture: false,
      },
    fixture: false,
  };
}

export function toPactSummary(
  account: PactAccount,
  address: string,
  listing: { sku: string; unitPriceBaseUnits: string; supplierLabel: string } | null,
  order: PurchaseOrderView | null,
  limitBaseUnits: string,
): PactSummary {
  return {
    pactRef: address,
    accountRef: address,
    borrowerLabel: accountLabel("Comercio", account.merchant),
    borrowerKind:
      "Merchant" as PactSummary["borrowerKind"],
    level: account.level,
    limitBaseUnits,
    supplierLabel: listing?.supplierLabel ?? accountLabel("Proveedor", account.supplier),
    sku: listing?.sku ?? "—",
    qty: order?.qty ?? 0,
    unitPriceBaseUnits: order?.unitPriceBaseUnits ?? listing?.unitPriceBaseUnits ?? "0",
    amountBaseUnits: account.amount.toString(),
    state: mapPactState(account.state),
    orderState: order ? order.state : null,
    purposeKind:
      account.purposeKind === "catalogOrder"
        ? "CatalogOrder"
        : account.purposeKind === "invoice"
          ? "Invoice"
          : "CashLine",
    screenOnly: false,
  };
}

export function toPactDetail(input: {
  pact: PactAccount;
  address: string;
  escrow: PactEscrowAccount | null;
  summary: PactSummary;
  order: PurchaseOrderView | null;
  inventory: InventoryRow | null;
}): PactDetail {
  const repaid = input.escrow?.repaid.toString() ?? "0";
  const released = input.escrow?.releasedToSupplier.toString() ?? "0";
  const outstanding =
    input.escrow?.outstanding.toString() ??
    (BigInt(input.summary.amountBaseUnits) - BigInt(repaid)).toString();

  return {
    summary: input.summary,
    invoiceHashHex: BYTES(input.pact.invoiceHash),
    order: input.order,
    fundedAtUnix: input.pact.fundedAt > 0 ? input.pact.fundedAt : null,
    repaidBaseUnits: repaid,
    outstandingBaseUnits: outstanding,
    releasedToSupplierBaseUnits: released,
    refundedToFunderBaseUnits: "0",
    inventory:
      input.inventory ??
      {
        sku: input.summary.sku,
        orderedQty: 0,
        deliveredQty: 0,
        releasedByTimeoutQty: 0,
        soldVerifiedQty: 0,
        soldDeclaredQty: 0,
        onHandQty: 0,
        openOrderQty: 0,
        oversoldQty: 0,
      },
    trail: trailFromEvents(input.address, input.order),
    fixture: false,
  };
}

/** Minimal live trail: only legs the ledger actually proves. */
function trailFromEvents(pactRef: string, order: PurchaseOrderView | null): MoneyTrailLeg[] {
  const legs: MoneyTrailLeg[] = [];
  if (!order) return legs;
  const leg = (
    stage: string,
    from: string,
    to: string,
    amountBaseUnits: string | null,
    events: string[],
    origin: MoneyTrailLeg["origin"],
    detail: string,
  ): MoneyTrailLeg => ({
    stage,
    from,
    to,
    amountBaseUnits,
    events,
    signatureRef: null,
    origin,
    detail,
  });

  legs.push(leg("Fondeado", "Fondeador", "Pact vault", null, ["PactFunded"], "fondeador", "Fondeo registrado en el Pact"));
  if (order.state !== "Draft") {
    legs.push(leg("En custodia", "Pact vault", "Order vault", order.totalBaseUnits, ["OrderEscrowed"], "fondeador", "Pedido en custodia del programa"));
  }
  if (order.state === "Released" || order.state === "Refunded") {
    legs.push(
      order.state === "Released"
        ? leg("Liberado", "Order vault", "Proveedor", order.totalBaseUnits, ["EscrowReleased"], "proveedor", order.releasedByConfirmation ? "Liberado con la confirmación del comprador" : "Liberado por vencimiento del plazo")
        : leg("Reembolsado", "Order vault → Pact vault → fondeador", "Fondeador", order.totalBaseUnits, ["OrderRefunded"], "proveedor", "Reembolso automático"),
    );
  }
  if (pactRef === "") return legs;
  return legs;
}

export function toRestockPolicy(account: RestockPolicyAccount, reserveBaseUnits: string): RestockPolicyView {
  const line = account.lines[0];
  return {
    sku: line ? truncateRef(line.listing, 4, 4) : "—",
    supplierLabel: accountLabel("Proveedor", line?.listing ?? null),
    reorderPoint: line?.reorderPoint ?? 0,
    maxPerOrderQty: line?.maxQty ?? 0,
    dailyCapBaseUnits: account.dailyCap.toString(),
    requireVerifiedSales: account.requireVerifiedSales,
    reserveBaseUnits,
    reserveInCustodyBaseUnits: "0",
    openOrders: account.openOrders,
    active: account.active,
    revoked: account.revoked,
    recentlySoldQty: 0,
    onHandQty: 0,
    agentPaused: false,
    fixture: false,
  };
}

export function incomeSourceLabel(incomeSource: MerchantProfileAccount["incomeSource"]): string {
  return {
    posHistory: "Historial de ventas del punto de venta",
    paymentLinkHistory: "Historial de enlaces de cobro",
    salesRecords: "Registros de ventas del negocio",
    paymentStatements: "Estados de cuenta de cobro",
    payroll: "Ingreso por nómina",
    recurringTransfers: "Transferencias recurrentes",
  }[incomeSource];
}

/**
 * `MerchantProfile` -> the counters the level ladder and `/profile` render
 * (spec 011 §7). Pure mapping: no RPC and no extra reads, everything comes from
 * the account the adapter already fetched.
 */
export function toMerchantProfileCounters(
  account: MerchantProfileAccount,
): MerchantProfileCounters {
  return {
    onTimePayments: account.onTimePayments,
    latePayments: account.latePayments,
    closedPacts: account.closedPacts,
    defaults: account.defaults,
    confirmedDeliveries: account.confirmedDeliveries,
    disputesOpened: account.disputesOpened,
    disputesLost: account.disputesLost,
    poCount: account.poCount,
    frozen: account.frozen,
    locked: account.locked,
    kycAttested: account.kycAttested,
    tier: account.tier,
    verification: account.verification === "kyc" ? "kyc" : "kyb",
    verificationHashHex: BYTES(account.verificationHash),
    historyHashHex: BYTES(account.historyHash),
    expiresAtUnix: account.expiresAt,
    incomeSourceLabel: incomeSourceLabel(account.incomeSource),
    attestedIncomeBaseUnits: account.attestedIncome.toString(),
    kind:
      account.kind === "entrepreneur"
        ? "Entrepreneur"
        : account.kind === "individual"
          ? "Individual"
          : "Merchant",
  };
}

export function toBorrowerProfile(input: {
  merchant: MerchantProfileAccount | null;
  address: string | null;
  levelUp: { fromLevel: number; toLevel: number; limitBaseUnits: string } | null;
  onHandQty: number;
  repaidBaseUnits: string;
  outstandingBaseUnits: string;
}): BorrowerProfileView {
  const level = input.merchant?.level ?? 1;
  return {
    label: "Comercio",
    businessLabel: accountLabel("Comercio", input.address),
    verified: input.merchant?.kycAttested ?? false,
    level,
    limitBaseUnits:
      input.merchant?.limit.toString() ?? input.levelUp?.limitBaseUnits ?? "0",
    incomeSource: input.merchant
      ? incomeSourceLabel(input.merchant.incomeSource)
      : "Sin perfil atestiguado todavía",
    onHandQty: input.onHandQty,
    repaidBaseUnits: input.repaidBaseUnits,
    outstandingBaseUnits: input.outstandingBaseUnits,
    levelUp: input.levelUp,
    personaNote: "Cuenta del clúster: sin datos personales, solo indicadores.",
    counters: input.merchant ? toMerchantProfileCounters(input.merchant) : null,
    accountRef: input.address,
    ownerRef: input.merchant?.owner ?? input.address,
  };
}

export function toDailyClose(input: {
  pactRef: string;
  businessDate: string;
  declared: string;
  pending: string;
  state: "open" | "settled" | "overdue";
  onTime: boolean;
}): DailyCloseView {
  return {
    pactRef: input.pactRef,
    businessDate: input.businessDate,
    declaredCashBaseUnits: input.declared,
    pendingSplitBaseUnits: input.pending,
    onTime: input.onTime,
    state:
      input.state === "settled" ? "Closed" : input.state === "overdue" ? "Overdue" : "Open",
    overdue: input.state === "overdue",
    fixture: false,
  };
}

/* ---------------------------------------------------------------- events --- */

const ORIGIN_BY_EVENT: Record<string, MoneyTrailLeg["origin"]> = {
  ConfigInitialized: "oficial",
  AttestationIssued: "oficial",
  ScreeningRecorded: "oficial",
  MarketInitialized: "oficial",
  LineFrozen: "oficial",
  LineReleased: "oficial",
  LineLocked: "oficial",
  PactDefaulted: "oficial",
  PactEvaluated: "oficial",
  SupplierPaid: "proveedor",
  SupplierRegistered: "proveedor",
  SupplierStatusChanged: "proveedor",
  ListingCreated: "proveedor",
  OrderShipped: "proveedor",
  EscrowReleased: "proveedor",
  OrderRefunded: "proveedor",
  PactFunded: "fondeador",
  OrderEscrowed: "fondeador",
  DisputeResolved: "oficial",
  DisputeOpened: "quien-pide",
  PactCreated: "quien-pide",
  TermsConfirmed: "oficial",
  SaleSplit: "quien-pide",
  SaleRecorded: "quien-pide",
  DayClosed: "quien-pide",
  LevelChanged: "quien-pide",
  DeliveryConfirmed: "quien-pide",
  OrderPlaced: "quien-pide",
  SkuSold: "quien-pide",
  RestockPolicySet: "quien-pide",
  RestockPolicyRevoked: "quien-pide",
  AgentsPausedChanged: "oficial",
};

function firstAmount(data: Record<string, unknown>): string | null {
  for (const key of ["amount", "total", "settledAmount", "pendingAmount", "releasedAmount"]) {
    const value = data[key];
    if (typeof value === "bigint") return value.toString();
  }
  return null;
}

function factsOf(name: string, data: Record<string, unknown>): AuditEventFacts {
  const facts: AuditEventFacts = {};
  if (typeof data.order === "string") facts.orderRef = data.order;
  if (name === "EscrowReleased" && typeof data.byConfirmation === "boolean") {
    facts.byConfirmation = data.byConfirmation;
  }
  if (name === "DisputeResolved" && typeof data.supplierBps === "number") {
    facts.supplierBps = data.supplierBps;
  }
  if (name === "DayClosed" && typeof data.onTime === "boolean") {
    facts.onTime = data.onTime;
  }
  if (name === "LevelChanged") {
    if (typeof data.previousLevel === "number") facts.levelFrom = data.previousLevel;
    if (typeof data.newLevel === "number") facts.levelTo = data.newLevel;
  }
  return facts;
}

export function toAuditEvent(event: ScannedEvent, index: number): AuditEvent {
  const data = event.data as unknown as Record<string, unknown>;
  const at =
    typeof data.at === "number" && data.at > 0
      ? data.at
      : (event.blockTimeUnix ?? Math.floor(Date.now() / 1000));
  const actor =
    pickString(data.by) ??
    pickString(data.merchant) ??
    pickString(data.supplier) ??
    pickString(data.supplierOwner) ??
    pickString(data.funder) ??
    "";

  return {
    id: `${event.signature.slice(0, 8)}-${index}`,
    atUnix: at,
    event: event.name,
    origin: ORIGIN_BY_EVENT[event.name] ?? "quien-pide",
    pactRef: pickString(data.pact) ?? null,
    poRef: pickString(data.order) ?? null,
    amountBaseUnits: firstAmount(data),
    actorRef: actor,
    signatureRef: event.signature,
    borrowerRef: pickString(data.merchant) ?? null,
    supplierRef: pickString(data.supplier) ?? pickString(data.supplierOwner) ?? null,
    facts: factsOf(event.name, data),
  };
}

function pickString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

/** Addresses discovered by the scan, used to fetch the accounts each page needs. */
export function indexedAddresses(index: ChainIndex): ChainIndex["addresses"] {
  return index.addresses;
}
