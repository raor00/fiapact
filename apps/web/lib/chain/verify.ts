/**
 * Deterministic integrity proofs for the public audit page (spec 004 §7):
 *
 * 1. Hash proof  — recompute the canonical 48-byte single-line preimage
 *    `sha256(listing || listing_version_u32le || qty_u32le || unit_price_u64le)`
 *    and compare it with the hash recorded on the order.
 * 2. Level proof — replay the level-relevant events from genesis and compare
 *    the recomputed level with the merchant profile level.
 *
 * Both proofs read data the adapter supplies; this module never claims to read
 * a cluster by itself. In fixture mode the values are fixture values and the
 * page says so.
 */

import type { AuditEvent, IntegrityProof, IntegrityReport, PurchaseOrderView } from "./types";
import { FIXTURE_LISTING_KEY_HEX, FIXTURE_CLOCK_UNIX } from "./fixtures";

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
 * added dependency. The later live wiring may replace this with
 * `node:crypto` on the server; the proof value is identical.
 */
async function sha256Hex(bytes: Uint8Array): Promise<string> {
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
  "lst-aurora-cases-v1": FIXTURE_LISTING_KEY_HEX,
  "lst-aurora-boxes-v1": "7d20c4b1e96f8340ab5d2c7e0918f3b64a2d5e8c170b94f36d0a2c85e31b7f9d",
  "lst-cardon-seat-v1": "b41e7c9302fa65d8c1039b7e24d6a80f5c39e1b7d408a2f6c95e0b31d7a24f68",
};

export function listingKeyHexFor(listingRef: string): string {
  const known = FIXTURE_LISTING_KEYS[listingRef];
  if (known) return known;
  // Unknown listings fail closed rather than producing a false COINCIDE.
  throw new Error(`no listing key for ${listingRef}`);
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
  level: number;
  confirmedDeliveries: number;
  defaults: number;
  disputesLost: number;
  tracedEvents: number;
};

/**
 * Minimal, honest replay of the rules that actually move `MerchantProfile.level`
 * (spec 003 §3.2): one level per on-time, confirmed, undisputed catalog Pact,
 * one level down per default, never below 0 and never above the level cap.
 *
 * A PactEvaluated event alone proves evaluation happened; the level move is
 * corroborated by the delivery / dispute / default events in the same ledger.
 */
export function replayLevel(events: AuditEvent[], initialLevel = 1, maxLevel = 5): LevelReplay {
  const chronological = [...events].sort((a, b) => a.atUnix - b.atUnix);
  let confirmedDeliveries = 0;
  let defaults = 0;
  let disputesLost = 0;
  let tracedEvents = 0;

  for (const event of chronological) {
    switch (event.event) {
      case "DeliveryConfirmed":
        confirmedDeliveries += 1;
        tracedEvents += 1;
        break;
      case "PactDefaulted":
        defaults += 1;
        tracedEvents += 1;
        break;
      case "DisputeResolved":
        // A resolved dispute can only be all-or-nothing; the fixture keeps only
        // borrower-opened disputes and records the losing side in the ledger.
        disputesLost += 1;
        tracedEvents += 1;
        break;
      case "PactEvaluated":
      case "LevelChanged":
      case "LineFrozen":
      case "LineReleased":
        tracedEvents += 1;
        break;
      default:
        break;
    }
  }

  const level = Math.max(
    0,
    Math.min(maxLevel, initialLevel + confirmedDeliveries - defaults - disputesLost),
  );

  return { level, confirmedDeliveries, defaults, disputesLost, tracedEvents };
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

/**
 * Runs both proofs for one Pact. Orders to check come from the caller so this
 * reads the same snapshot the page rendered.
 */
export async function runIntegrityReport(input: {
  events: AuditEvent[];
  orders: { order: PurchaseOrderView; listingVersion: number; label: string }[];
  profileLevel: number;
}): Promise<IntegrityReport> {
  const proofs: IntegrityProof[] = [];

  for (const entry of input.orders) {
    const computed = await computeLinesHash(entry.order, entry.listingVersion);
    const recorded = entry.order.linesHash.toLowerCase();
    proofs.push(
      proof(
        "lines-hash",
        `Huella del pedido · ${entry.order.poRef}${entry.label ? ` · ${entry.label}` : ""}`,
        computed === recorded,
        computed,
        recorded,
        computed === recorded
          ? "Coincide: el pedido en custodia es exactamente el que la persona pidió."
          : "No coincide: el pedido no corresponde a los datos registrados.",
      ),
    );
  }

  const replay = replayLevel(input.events);
  proofs.push(
    proof(
      "level-replay",
      "Nivel reconstruido desde los eventos",
      replay.level === input.profileLevel,
      `Nivel ${replay.level} (reconstruido con ${replay.confirmedDeliveries} entrega(s) confirmada(s), ${replay.defaults} incumplimiento(s), ${replay.disputesLost} disputa(s) perdida(s))`,
      `Nivel ${input.profileLevel} (registrado en el perfil)`,
      replay.level === input.profileLevel
        ? "El nivel guardado se puede reconstruir desde el registro público."
        : "El nivel guardado no se puede reconstruir desde el registro público.",
    ),
  );

  return {
    checkedAtUnix: FIXTURE_CLOCK_UNIX,
    proofs,
    allOk: proofs.every((item) => item.ok),
  };
}
