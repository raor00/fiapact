/**
 * Audit telemetry — pure derivations for the public observatory (spec 004 §7).
 *
 * Everything here is computed from data the adapter already returned. There is
 * no projection, no sampling and no synthetic event: if the observatory cannot
 * prove something, it says so through `DataIssue` instead of filling the gap.
 *
 * Server-safe: no hooks, no browser API, no `Intl` construction at call time
 * beyond the shared formatters, so a page renders it once and streams HTML.
 */

import { formatCaracasDay } from "../chain/format";
import type { AuditEvent, MoneyTrailLeg, PactDetail, PactSummary } from "../chain/types";

/* ------------------------------------------------------------- families --- */

export type EventFamily = "dinero" | "custodia" | "ventas" | "riesgo" | "plataforma";

export type FamilyMeta = {
  id: EventFamily;
  label: string;
  /** Short gloss of what the family proves. */
  hint: string;
};

export const EVENT_FAMILIES: readonly FamilyMeta[] = [
  { id: "dinero", label: "Dinero", hint: "movimientos con monto" },
  { id: "custodia", label: "Custodia", hint: "pedido y entrega" },
  { id: "ventas", label: "Ventas", hint: "cobros y cierres" },
  { id: "riesgo", label: "Riesgo", hint: "disputas, líneas y nivel" },
  { id: "plataforma", label: "Plataforma", hint: "configuración y registro" },
];

const FAMILY_BY_EVENT: Record<string, EventFamily> = {
  PactFunded: "dinero",
  SupplierPaid: "dinero",
  SaleSplit: "dinero",
  OrderEscrowed: "dinero",
  EscrowReleased: "dinero",
  OrderRefunded: "dinero",

  PactCreated: "custodia",
  TermsConfirmed: "custodia",
  OrderPlaced: "custodia",
  OrderShipped: "custodia",
  DeliveryConfirmed: "custodia",

  SkuSold: "ventas",
  SaleRecorded: "ventas",
  DayClosed: "ventas",

  DisputeOpened: "riesgo",
  DisputeResolved: "riesgo",
  LineFrozen: "riesgo",
  LineLocked: "riesgo",
  LineReleased: "riesgo",
  PactEvaluated: "riesgo",
  LevelChanged: "riesgo",
  PactDefaulted: "riesgo",
};

export function eventFamily(event: string): EventFamily {
  return FAMILY_BY_EVENT[event] ?? "plataforma";
}

export function familyMeta(id: EventFamily): FamilyMeta {
  return EVENT_FAMILIES.find((family) => family.id === id) ?? EVENT_FAMILIES[4];
}

/**
 * Events that must carry an amount to be self-evident. A funds event with a
 * null amount is not a zero movement: it is an unprovable one.
 */
const FUNDS_EVENTS = new Set([
  "PactFunded",
  "SupplierPaid",
  "SaleSplit",
  "OrderEscrowed",
  "EscrowReleased",
  "OrderRefunded",
]);

export function movesFunds(event: string): boolean {
  return FUNDS_EVENTS.has(event);
}

/* -------------------------------------------------------------- summary --- */

export type FamilyCount = {
  id: EventFamily;
  label: string;
  hint: string;
  count: number;
  /** Fraction of the decoded set, 0..1. */
  share: number;
};

export type ObservatorySummary = {
  totalEvents: number;
  /** Events whose payload includes an amount. */
  fundsEvents: number;
  /** Events carrying a signature reference, i.e. an addressable proof. */
  provableEvents: number;
  /** 0..1; 1 when there is nothing to prove yet. */
  proofCoverage: number;
  pactsObserved: number;
  counterparties: number;
  firstUnix: number | null;
  lastUnix: number | null;
  /** Elapsed time between the first and the last decoded event, in seconds. */
  spanSeconds: number;
  families: FamilyCount[];
  /** Distinct amounts seen, for the "capital observed" line. Never summed: the
   * same dollars appear in more than one leg and summing would inflate them. */
  distinctAmounts: number;
  largestAmountBaseUnits: string | null;
};

function asBaseUnits(value: string | null | undefined): bigint | null {
  if (value === null || value === undefined || value === "") return null;
  try {
    return BigInt(value);
  } catch {
    return null;
  }
}

export function summarizeEvents(events: AuditEvent[]): ObservatorySummary {
  const familyCounts = new Map<EventFamily, number>();
  const pacts = new Set<string>();
  const counterparties = new Set<string>();
  const amounts = new Set<string>();
  let fundsEvents = 0;
  let provableEvents = 0;
  let largest: bigint | null = null;
  let first: number | null = null;
  let last: number | null = null;

  for (const event of events) {
    const family = eventFamily(event.event);
    familyCounts.set(family, (familyCounts.get(family) ?? 0) + 1);
    if (event.pactRef) pacts.add(event.pactRef);
    if (event.borrowerRef) counterparties.add(event.borrowerRef);
    if (event.supplierRef) counterparties.add(event.supplierRef);
    if (event.signatureRef) provableEvents += 1;
    if (event.amountBaseUnits) {
      fundsEvents += 1;
      amounts.add(event.amountBaseUnits);
      const amount = asBaseUnits(event.amountBaseUnits);
      if (amount !== null && (largest === null || amount > largest)) largest = amount;
    }
    if (first === null || event.atUnix < first) first = event.atUnix;
    if (last === null || event.atUnix > last) last = event.atUnix;
  }

  const total = events.length;
  return {
    totalEvents: total,
    fundsEvents,
    provableEvents,
    proofCoverage: total === 0 ? 1 : provableEvents / total,
    pactsObserved: pacts.size,
    counterparties: counterparties.size,
    firstUnix: first,
    lastUnix: last,
    spanSeconds: first !== null && last !== null ? Math.max(0, last - first) : 0,
    families: EVENT_FAMILIES.map((family) => {
      const count = familyCounts.get(family.id) ?? 0;
      return {
        id: family.id,
        label: family.label,
        hint: family.hint,
        count,
        share: total === 0 ? 0 : count / total,
      };
    }),
    distinctAmounts: amounts.size,
    largestAmountBaseUnits: largest === null ? null : largest.toString(),
  };
}

/* ----------------------------------------------------------- pact rails --- */

export type PactRail = {
  pactRef: string;
  state: PactSummary["state"];
  borrowerLabel: string;
  sku: string;
  amountBaseUnits: string;
  repaidBaseUnits: string;
  outstandingBaseUnits: string;
  eventCount: number;
  fundsEvents: number;
  lastUnix: number | null;
  /** 0..1, integer base units only. */
  repaidShare: number;
  hasDetail: boolean;
  hasVerifiableOrder: boolean;
  disputed: boolean;
};

export function buildPactRails({
  events,
  pacts,
  details,
  verifiablePactRefs,
}: {
  events: AuditEvent[];
  pacts: PactSummary[];
  details: PactDetail[];
  verifiablePactRefs: readonly string[];
}): PactRail[] {
  const verifiable = new Set(verifiablePactRefs);
  const detailByRef = new Map(details.map((detail) => [detail.summary.pactRef, detail]));

  return pacts
    .map((pact) => {
      const pactEvents = events.filter((event) => event.pactRef === pact.pactRef);
      const detail = detailByRef.get(pact.pactRef) ?? null;
      const amount = asBaseUnits(pact.amountBaseUnits) ?? 0n;
      const repaid = asBaseUnits(detail?.repaidBaseUnits ?? "0") ?? 0n;
      return {
        pactRef: pact.pactRef,
        state: pact.state,
        borrowerLabel: pact.borrowerLabel,
        sku: pact.sku,
        amountBaseUnits: pact.amountBaseUnits,
        repaidBaseUnits: detail?.repaidBaseUnits ?? "0",
        outstandingBaseUnits: detail?.outstandingBaseUnits ?? pact.amountBaseUnits,
        eventCount: pactEvents.length,
        fundsEvents: pactEvents.filter((event) => event.amountBaseUnits !== null).length,
        lastUnix: pactEvents.reduce<number | null>(
          (latest, event) => (latest === null || event.atUnix > latest ? event.atUnix : latest),
          null,
        ),
        repaidShare: amount > 0n ? Math.min(1, Number(repaid) / Number(amount)) : 0,
        hasDetail: detail !== null,
        hasVerifiableOrder: verifiable.has(pact.pactRef),
        disputed: detail?.order?.dispute !== null && detail?.order?.dispute !== undefined,
      } satisfies PactRail;
    })
    .sort((a, b) => (b.lastUnix ?? 0) - (a.lastUnix ?? 0));
}

/* ------------------------------------------------------------ day groups --- */

export type DayGroup = {
  /** `yyyymmdd` in America/Caracas. */
  key: string;
  /** `28/11/2026`. */
  label: string;
  events: AuditEvent[];
};

/**
 * Groups the ledger by Caracas business day, newest first, and keeps
 * reverse-chronological order inside each group: the observatory reads time
 * backwards, which is how an incident is triaged.
 */
export function groupEventsByDay(events: AuditEvent[]): DayGroup[] {
  const ordered = [...events].sort((a, b) => b.atUnix - a.atUnix);
  const groups = new Map<string, DayGroup>();
  for (const event of ordered) {
    const key = caracasDayKey(event.atUnix);
    const group = groups.get(key);
    if (group) {
      group.events.push(event);
    } else {
      groups.set(key, {
        key,
        label: formatCaracasDay(event.atUnix),
        events: [event],
      });
    }
  }
  return [...groups.values()];
}

function caracasDayKey(unixSeconds: number): string {
  // UTC-4, no DST (AGENTS.md §4). Integer math only: no floating-point day math.
  const shifted = new Date((unixSeconds - 4 * 3600) * 1000);
  const year = shifted.getUTCFullYear().toString().padStart(4, "0");
  const month = (shifted.getUTCMonth() + 1).toString().padStart(2, "0");
  const day = shifted.getUTCDate().toString().padStart(2, "0");
  return `${year}${month}${day}`;
}

/* --------------------------------------------------------- data quality --- */

export type DataIssue = {
  id: string;
  severity: "alert" | "warn" | "info";
  title: string;
  detail: string;
};

/**
 * What the ledger cannot prove right now. Each rule is a statement about the
 * returned data, never a guess about the cluster: a missing signature is
 * missing, not "probably fine".
 */
export function findDataIssues({
  events,
  pacts,
  details,
  mode,
  lastError,
}: {
  events: AuditEvent[];
  pacts: PactSummary[];
  details: PactDetail[];
  mode: "fixture" | "live";
  lastError?: string | null;
}): DataIssue[] {
  const issues: DataIssue[] = [];

  if (lastError) {
    issues.push({
      id: "surface-error",
      severity: "alert",
      title: "Una lectura de la superficie falló",
      detail: lastError,
    });
  }

  if (events.length === 0) {
    issues.push({
      id: "no-events",
      severity: mode === "fixture" ? "info" : "alert",
      title: "No hay eventos decodificados",
      detail:
        mode === "fixture"
          ? "El fixture no trae eventos: la vista no puede probar nada todavía."
          : "El programa no emitió eventos que esta lectura haya podido decodificar, o el RPC no respondió.",
    });
  }

  const missingSignature = events.filter((event) => !event.signatureRef);
  if (missingSignature.length > 0) {
    issues.push({
      id: "missing-signature",
      severity: "alert",
      title: `${missingSignature.length} evento(s) sin referencia de firma`,
      detail:
        "Un evento sin referencia no se puede abrir en el explorador. No se completa con un valor inventado.",
    });
  }

  const unprovenFunds = events.filter(
    (event) => movesFunds(event.event) && event.amountBaseUnits === null,
  );
  if (unprovenFunds.length > 0) {
    issues.push({
      id: "funds-without-amount",
      severity: "warn",
      title: `${unprovenFunds.length} movimiento(s) de dinero sin monto`,
      detail: `Eventos afectados: ${unprovenFunds
        .slice(0, 4)
        .map((event) => event.event)
        .join(", ")}. La fila se marca sin monto en lugar de asumir cero.`,
    });
  }

  const knownPacts = new Set(pacts.map((pact) => pact.pactRef));
  const orphanPacts = [...new Set(events.map((event) => event.pactRef))]
    .filter((ref): ref is string => ref !== null && !knownPacts.has(ref));
  if (orphanPacts.length > 0) {
    issues.push({
      id: "orphan-pact",
      severity: "info",
      title: `${orphanPacts.length} Pact referenciado(s) sin resumen`,
      detail: `Referencias: ${orphanPacts.slice(0, 4).join(", ")}. El evento se muestra; su Pact no.`,
    });
  }

  const detailRefs = new Set(details.map((detail) => detail.summary.pactRef));
  const pactsWithoutDetail = pacts.filter((pact) => !detailRefs.has(pact.pactRef));
  if (pactsWithoutDetail.length > 0) {
    issues.push({
      id: "pact-without-detail",
      severity: "warn",
      title: `${pactsWithoutDetail.length} Pact(s) sin detalle reconstruible`,
      detail: `Referencias: ${pactsWithoutDetail
        .slice(0, 4)
        .map((pact) => pact.pactRef)
        .join(", ")}. El rastro del dinero de esos Pacts no se dibuja.`,
    });
  }

  const duplicateIds = duplicates(events.map((event) => event.id));
  if (duplicateIds.length > 0) {
    issues.push({
      id: "duplicate-events",
      severity: "warn",
      title: `${duplicateIds.length} identificador(es) de evento repetidos`,
      detail: "Una lectura duplicada inflaría los contadores; revisá la fuente antes de citar cifras.",
    });
  }

  return issues;
}

function duplicates(values: string[]): string[] {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) repeated.add(value);
    else seen.add(value);
  }
  return [...repeated];
}

/* --------------------------------------------------------------- trail --- */

export type LegState = "done" | "blocked" | "current";

/**
 * A trail leg is `blocked` when it carries a dispute, `current` when it is the
 * last recorded leg and moved no funds, and `done` otherwise. Never paint a
 * settled check on a disputed leg (spec 006 M1).
 */
export function legState(leg: MoneyTrailLeg, index: number, total: number): LegState {
  if (leg.events.includes("DisputeOpened")) return "blocked";
  if (index === total - 1 && leg.amountBaseUnits === null) return "current";
  return "done";
}

export function trailMovedBaseUnits(trail: MoneyTrailLeg[]): bigint {
  return trail.reduce((total, leg) => total + (asBaseUnits(leg.amountBaseUnits) ?? 0n), 0n);
}
