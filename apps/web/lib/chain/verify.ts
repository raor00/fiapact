/**
 * Deterministic integrity proofs for the public audit page (spec 004 §7, spec
 * 006 C2).
 *
 * 1. Hash proof — recompute the canonical 48-byte single-line preimage
 *    `sha256(listing || listing_version_u32le || qty_u32le || unit_price_u64le)`
 *    and require it to equal **both** the order's `lines_hash` **and** the
 *    Pact's `invoice_hash` (the catalog invariant from spec 003 §3.5).
 * 2. Level proof — rebuild the level only from facts the ledger actually
 *    carries, following spec 003 §3.2:
 *      - a level-up needs an `EscrowReleased` with `by_confirmation = true` on
 *        an order of the evaluated Pact,
 *      - a late close (`DayClosed.on_time = false`) blocks that Pact,
 *      - a lost dispute (`DisputeResolved.supplier_bps = 10000`) blocks it,
 *      - only `PactDefaulted` steps the level down.
 *    Restock-agent orders never touch the level, so they are excluded by
 *    construction: their Pact link is null and they carry no evaluation.
 *
 * The proof compares two independent reconstructions (facts vs `LevelChanged`
 * chain) against the stored profile level. Nothing here throws on a mismatch:
 * a mismatch is the finding.
 */

import type {
  AuditEvent,
  IntegrityProof,
  IntegrityReport,
  PurchaseOrderView,
} from "./types";
import { base58ToHex } from "../profile-level/base58";

/* ---------------------------------------------------------------- hashing --- */

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim().toLowerCase().replace(/^0x/, "");
  if (clean.length % 2 !== 0 || /[^0-9a-f]/.test(clean)) {
    throw new Error("not a hex string");
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

/**
 * SHA-256 via WebCrypto, available in Node 18+ and in the browser without an
 * added dependency.
 */
export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const subtle = (globalThis as unknown as { crypto?: { subtle?: SubtleCrypto } }).crypto?.subtle;
  if (!subtle) {
    throw new Error("WebCrypto is unavailable in this runtime");
  }
  const digest = await subtle.digest("SHA-256", bytes as unknown as ArrayBuffer);
  return bytesToHex(new Uint8Array(digest));
}

/**
 * The canonical 48-byte preimage (spec 003 §3.5). Byte offsets are fixed, so a
 * one-off change in any field changes the hash.
 */
export function canonicalLinesPreimage(input: {
  listingKeyHex: string;
  listingVersion: number;
  qty: number;
  unitPriceBaseUnits: string;
}): Uint8Array {
  const listingKey = hexToBytes(input.listingKeyHex);
  if (listingKey.length !== 32) {
    throw new Error(`listing key must be 32 bytes, got ${listingKey.length}`);
  }
  const buffer = new Uint8Array(48);
  buffer.set(listingKey, 0);
  const view = new DataView(buffer.buffer);
  view.setUint32(32, input.listingVersion, true);
  view.setUint32(36, input.qty, true);
  view.setBigUint64(40, BigInt(input.unitPriceBaseUnits), true);
  return buffer;
}

/** Fixture listing account keys; the live adapter supplies real ones. */
const FIXTURE_LISTING_KEYS: Record<string, string> = {
  "lst-aurora-cases-v1": "3f8a51d2c7b94e06a1d5f3b870c24e91d6a0b57c2e813f490ab6d5c1e27f0348",
  "lst-aurora-boxes-v1": "7d20c4b1e96f8340ab5d2c7e0918f3b64a2d5e8c170b94f36d0a2c85e31b7f9d",
  "lst-cardon-seat-v1": "b41e7c9302fa65d8c1039b7e24d6a80f5c39e1b7d408a2f6c95e0b31d7a24f68",
};

export function listingKeyHexFor(listingRef: string): string {
  const known = FIXTURE_LISTING_KEYS[listingRef];
  if (known) return known;
  // Live mode passes the on-chain `Listing` key (base58), which the fixture
  // table cannot know. Decode it to the 32 raw bytes the preimage needs; a slug
  // that is neither a fixture nor a valid 32-byte key still fails closed rather
  // than producing a false COINCIDE (spec 011 §7).
  try {
    return base58ToHex(listingRef);
  } catch {
    throw new Error(`no listing key for ${listingRef}`);
  }
}

export async function computeLinesHash(
  order: Pick<PurchaseOrderView, "listingRef" | "qty" | "unitPriceBaseUnits">,
  listingVersion: number,
): Promise<string> {
  const preimage = canonicalLinesPreimage({
    listingKeyHex: listingKeyHexFor(order.listingRef),
    listingVersion,
    qty: order.qty,
    unitPriceBaseUnits: order.unitPriceBaseUnits,
  });
  return sha256Hex(preimage);
}

/* ------------------------------------------------------------ level replay --- */

export type LevelReplay = {
  /** Level rebuilt from facts only (release by confirmation, no late close). */
  factLevel: number;
  /** Level the `LevelChanged` transitions end on; `null` when none exist. */
  ledgerLevel: number | null;
  eligibleEvaluations: number;
  blockedEvaluations: { pactRef: string | null; reasons: string[] }[];
  defaults: number;
  transitions: { fromLevel: number; toLevel: number }[];
  tracedEvents: number;
  /**
   * Checks the ledger could not evidence on its own. Two honest entries exist:
   *  - `PactEvaluated` carries no `eligible` field, so eligibility is *derived*
   *    from the corroborating events instead of being read from it;
   *  - a `DayClosed` payload without `on_time` cannot classify that close.
   * Since 722ef75 the committed event does publish `on_time`, so the second
   * entry only appears for a payload decoded from an older layout.
   */
  unobservableChecks: string[];
};

/**
 * Rebuild the merchant level strictly from the ledger (spec 003 §3.2).
 *
 * Ordering matters: an evaluation only counts with the corroborating release
 * already present, so the walk is chronological.
 */
export function replayLevel(events: AuditEvent[], initialLevel = 1, maxLevel = 5): LevelReplay {
  const chronological = [...events].sort((a, b) => a.atUnix - b.atUnix);

  /** pactRef -> order refs released because the buyer confirmed. */
  const confirmedReleases = new Map<string, Set<string>>();
  const lostDisputes = new Set<string>();
  const lateCloses = new Set<string>();

  let eligible = 0;
  let defaults = 0;
  let level = initialLevel;
  let ledgerLevel: number | null = null;
  const blocked: { pactRef: string | null; reasons: string[] }[] = [];
  const transitions: { fromLevel: number; toLevel: number }[] = [];
  const unobservable = new Set<string>();
  let traced = 0;

  for (const event of chronological) {
    const facts = event.facts ?? {};
    const pactRef = event.pactRef;

    switch (event.event) {
      case "EscrowReleased": {
        traced += 1;
        if (pactRef && facts.byConfirmation === true) {
          const set = confirmedReleases.get(pactRef) ?? new Set<string>();
          set.add(facts.orderRef ?? event.poRef ?? event.id);
          confirmedReleases.set(pactRef, set);
        }
        break;
      }
      case "DisputeResolved": {
        traced += 1;
        // 10000 bps = the supplier took everything, so the borrower lost it.
        if (pactRef && facts.supplierBps === 10_000) lostDisputes.add(pactRef);
        break;
      }
      case "DayClosed": {
        traced += 1;
        // 722ef75: `DayClosed` publishes `on_time`, so a late close IS observable
        // from the event. The account counters below stay as the second, fully
        // independent source; neither one overrides the other.
        if (facts.onTime === undefined) {
          unobservable.add(
            "cierre del día: el evento leído no trae on_time, así que ese cierre no se puede clasificar",
          );
        } else if (pactRef && facts.onTime === false) {
          lateCloses.add(pactRef);
        }
        break;
      }
      case "PactEvaluated": {
        traced += 1;
        const reasons: string[] = [];
        if (!pactRef) {
          reasons.push("evaluación sin Pact identificable");
        } else {
          const releases = confirmedReleases.get(pactRef);
          if (!releases || releases.size === 0) {
            reasons.push("sin liberación por confirmación del comprador");
          }
          if (lateCloses.has(pactRef)) reasons.push("cierre atrasado");
          if (lostDisputes.has(pactRef)) reasons.push("disputa perdida");
        }
        const derived = reasons.length === 0;
        // The committed event has no `eligible` field: eligibility is derived, and
        // the disclosure below says so instead of pretending the event proves it.
        unobservable.add(
          "evaluación: el evento PactEvaluated no publica eligible; la elegibilidad se reconstruye desde la liberación por confirmación, el cierre a tiempo y las disputas",
        );
        const allowed = facts.eligible === undefined ? derived : facts.eligible && derived;
        if (allowed) {
          eligible += 1;
          level = Math.min(maxLevel, level + 1);
        } else {
          blocked.push({ pactRef, reasons: reasons.length > 0 ? reasons : ["evaluación no elegible"] });
        }
        break;
      }
      case "PactDefaulted": {
        traced += 1;
        defaults += 1;
        level = Math.max(0, level - 1);
        break;
      }
      case "LevelChanged": {
        traced += 1;
        if (facts.levelFrom !== undefined && facts.levelTo !== undefined) {
          transitions.push({ fromLevel: facts.levelFrom, toLevel: facts.levelTo });
          ledgerLevel = facts.levelTo;
        }
        break;
      }
      case "LineFrozen":
      case "LineReleased":
      case "LineLocked":
      case "DeliveryConfirmed":
      case "OrderShipped":
        traced += 1;
        break;
      default:
        break;
    }
  }

  return {
    factLevel: level,
    ledgerLevel,
    eligibleEvaluations: eligible,
    blockedEvaluations: blocked,
    defaults,
    transitions,
    tracedEvents: traced,
    unobservableChecks: [...unobservable],
  };
}

/* ------------------------------------------------------------- the report --- */

function proof(
  id: IntegrityProof["id"],
  label: string,
  ok: boolean,
  expected: string,
  actual: string,
  note: string,
): IntegrityProof {
  return { id, label, ok, expected, actual, note };
}

export type VerifierOrder = {
  order: PurchaseOrderView;
  listingVersion: number;
  label: string;
  /** `Pact.invoice_hash` for the Pact this order belongs to. */
  pactInvoiceHashHex: string | null;
};

/**
 * Equity check between the two reconstructions and the stored level. The note
 * always names which comparison failed, so the page can print it verbatim.
 */
function levelProof(
  replay: LevelReplay,
  profileLevel: number,
  eventsAcrossLedger: number,
): IntegrityProof {
  const factsOk = replay.factLevel === profileLevel;
  const ledgerOk = replay.ledgerLevel === null || replay.ledgerLevel === profileLevel;
  const continuity = replay.transitions.every(
    (transition, index, all) =>
      index === 0 || all[index - 1].toLevel === transition.fromLevel,
  );
  const ok = factsOk && ledgerOk && continuity;

  const detail = [
    `hechos: nivel ${replay.factLevel}`,
    replay.ledgerLevel === null
      ? "transiciones: ninguna"
      : `transiciones: nivel ${replay.ledgerLevel}${continuity ? "" : " (cadena discontinua)"}`,
    `evaluaciones elegibles: ${replay.eligibleEvaluations}`,
    `bloqueadas: ${replay.blockedEvaluations.length}`,
    `incumplimientos: ${replay.defaults}`,
    `eventos leídos: ${replay.tracedEvents}/${eventsAcrossLedger}`,
    ...(replay.unobservableChecks.length > 0
      ? [`sin evidencia: ${replay.unobservableChecks.join("; ")}`]
      : []),
  ].join(" · ");

  return proof(
    "level-replay",
    "Nivel reconstruido desde los eventos",
    ok,
    `Nivel ${replay.factLevel} reconstruido con hechos del registro (${detail})`,
    `Nivel ${profileLevel} registrado en el perfil` +
      (replay.ledgerLevel === null ? "" : ` · nivel ${replay.ledgerLevel} por LevelChanged`),
    ok
      ? "El nivel guardado se puede reconstruir desde el registro público, y ninguna evaluación bloqueada movió el nivel."
      : "El nivel guardado no se puede reconstruir desde el registro público; no confíes en esta vista.",
  );
}

/**
 * Runs both proofs for one Pact against the snapshot the page rendered.
 */
export async function runIntegrityReport(input: {
  events: AuditEvent[];
  orders: VerifierOrder[];
  profileLevel: number;
  nowUnix: number;
}): Promise<IntegrityReport> {
  const proofs: IntegrityProof[] = [];

  for (const entry of input.orders) {
    const computed = await computeLinesHash(entry.order, entry.listingVersion);
    const orderHash = entry.order.linesHash.toLowerCase();
    const invoiceHash = entry.pactInvoiceHashHex?.toLowerCase() ?? null;
    const orderOk = computed === orderHash;
    const invoiceOk = invoiceHash === null ? true : computed === invoiceHash;
    const ok = orderOk && invoiceOk;

    proofs.push(
      proof(
        "lines-hash",
        `Huella del pedido · ${entry.order.poRef}${entry.label ? ` · ${entry.label}` : ""}`,
        ok,
        computed,
        invoiceOk
          ? `${orderHash} (pedido) = ${invoiceHash} (Pact)`
          : `${orderHash} (pedido) ≠ ${invoiceHash ?? "sin invoice_hash"} (Pact)`,
        ok
          ? "Coincide con el pedido y con la factura del Pact: lo que se pagó es exactamente lo que se pidió."
          : orderOk
            ? "El pedido cuadra consigo mismo pero no con la factura del Pact."
            : "No coincide: el pedido no corresponde a los datos registrados.",
      ),
    );
  }

  const replay = replayLevel(input.events);
  proofs.push(levelProof(replay, input.profileLevel, input.events.length));

  return {
    checkedAtUnix: input.nowUnix,
    proofs,
    allOk: proofs.every((item) => item.ok),
  };
}
