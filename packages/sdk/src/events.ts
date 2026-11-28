/**
 * Fiapact SDK — program event decoding.
 *
 * Every state change emits exactly one Anchor event, so history can be rebuilt from
 * signatures alone (no indexer). This module turns a transaction's log lines into
 * typed events.
 *
 * Grounding:
 *   - event names and field layouts are transcribed from
 *     `programs/fiapact/src/events.rs` at the commit this file was synced to;
 *   - the 8-byte discriminator is `sha256("event:<EventName>")[0..8]`, which the
 *     generated IDL confirms for every event it lists;
 *   - the program uses `emit!`, which in anchor-attribute-event 1.2.2 is
 *     `sol_log_data(&[DISCRIMINATOR ++ borsh])` — **no** `EVENT_IX_TAG_LE` prefix.
 *     That tag belongs to `emit_cpi!`, which this program does not use; a payload
 *     carrying it is reported as `emit-cpi-payload` instead of being misread.
 *
 * `check:fixtures` compares every decoder below with the structs in
 * `HEAD:events.rs`: same fields, same order, same widths, same discriminators, and
 * the same values on a fixture buffer derived from the Rust types. Adding a
 * WU-2/WU-3 event is one interface plus one entry in `EVENT_DECODERS`.
 *
 * Events carry no PII: hashes, amounts, states and roles only. Nothing here may be
 * rendered verbatim to a borrower; amounts and dates need the usual formatting.
 */

import { PublicKey } from "@solana/web3.js";

import { BorshReader } from "./borsh";
import { eventDiscriminator } from "./discriminator";
import type { PubkeyString } from "./types";

/**
 * `sha256("anchor:event")[0..8]` in little-endian order, the prefix `emit_cpi!`
 * writes (anchor-lang 1.2.2 `EVENT_IX_TAG`). Recognised only to report it clearly.
 */
export const EVENT_IX_TAG_LE = new Uint8Array([
  0xe4, 0x45, 0xa5, 0x2e, 0x51, 0xcb, 0x9a, 0x1d,
]);

/** Log-line prefix Solana uses for `sol_log_data` payloads. */
const PROGRAM_DATA_PREFIX = "Program data: ";

function b58(bytes: Uint8Array): PubkeyString {
  return new PublicKey(bytes).toBase58();
}

/** `i64` seconds -> number, refusing a value that a JS number cannot hold. */
function numberOf(value: bigint): number {
  if (
    value > BigInt(Number.MAX_SAFE_INTEGER) ||
    value < BigInt(Number.MIN_SAFE_INTEGER)
  ) {
    throw new RangeError(`fiapact: event integer ${value} is out of range`);
  }
  return Number(value);
}

function optionalB58(r: BorshReader): PubkeyString | null {
  const key = r.option(() => r.fixed(32));
  return key === null ? null : b58(key);
}

export interface ConfigInitializedEventData {
  authority: PubkeyString;
  complianceAuthority: PubkeyString;
  usdcMint: PubkeyString;
  globalPactCap: bigint;
  platformFeeBps: number;
  at: number;
}

export interface AttestationIssuedEventData {
  subject: PubkeyString;
  role: number;
  tier: number;
  fileHash: Uint8Array;
  expiresAt: number;
  attestor: PubkeyString;
  capAmount: bigint;
  level: number;
  sanctioned: boolean;
  at: number;
}

export interface PactCreatedEventData {
  pact: PubkeyString;
  pactId: bigint;
  merchant: PubkeyString;
  supplier: PubkeyString;
  invoiceHash: Uint8Array;
  amount: bigint;
  termDays: number;
  discountBps: number;
  repayBps: number;
  level: number;
  purposeKind: number;
  at: number;
}

export interface TermsConfirmedEventData {
  pact: PubkeyString;
  termsAttestor: PubkeyString;
  at: number;
}

export interface PactFundedEventData {
  pact: PubkeyString;
  funder: PubkeyString;
  amount: bigint;
  at: number;
}

export interface SupplierPaidEventData {
  pact: PubkeyString;
  supplier: PubkeyString;
  amount: bigint;
  at: number;
}

export interface SaleSplitEventData {
  pact: PubkeyString;
  nonce: bigint;
  amount: bigint;
  method: number;
  toFunder: bigint;
  fee: bigint;
  toMerchant: bigint;
  outstandingAfter: bigint;
  at: number;
}

export interface SaleRecordedEventData {
  pact: PubkeyString;
  nonce: bigint;
  closeDate: number;
  amount: bigint;
  method: number;
  toFunder: bigint;
  fee: bigint;
  at: number;
}

export interface DayClosedEventData {
  pact: PubkeyString;
  closeDate: number;
  pendingAmount: bigint;
  pendingFunderAmount: bigint;
  pendingFeeAmount: bigint;
  settledAmount: bigint;
  state: number;
  /**
   * Settled inside its own Caracas day, zero grace (722ef75, F-02). A late close is
   * what sets `Pact.has_late_close` and blocks the level-up in `evaluate_pact`.
   */
  onTime: boolean;
  at: number;
}

export interface LineFrozenEventData {
  merchant: PubkeyString;
  pact: PubkeyString | null;
  reasonCode: number;
  by: PubkeyString;
  at: number;
}

export interface LevelUpdatedEventData {
  merchant: PubkeyString;
  previousLevel: number;
  newLevel: number;
  onTimePayments: number;
  closedPacts: number;
  historyHash: Uint8Array;
  at: number;
}

export interface ScreeningRecordedEventData {
  subject: PubkeyString;
  provider: number;
  verdict: number;
  responseHash: Uint8Array;
  at: number;
}

export interface SupplierRegisteredEventData {
  supplier: PubkeyString;
  category: number;
  verificationHash: Uint8Array;
  screeningHash: Uint8Array;
  expiresAt: number;
  at: number;
}

export interface SupplierStatusChangedEventData {
  supplier: PubkeyString;
  status: number;
  reasonCode: number;
  by: PubkeyString;
  at: number;
}

export interface ListingCreatedEventData {
  listing: PubkeyString;
  supplier: PubkeyString;
  skuCode: Uint8Array;
  titleHash: Uint8Array;
  unit: number;
  unitPrice: bigint;
  qtyAvailable: number;
  at: number;
}

export interface LineReleasedEventData {
  merchant: PubkeyString;
  pact: PubkeyString | null;
  unfrozen: boolean;
  unlocked: boolean;
  reasonCode: number;
  by: PubkeyString;
  at: number;
}

export interface PactDefaultedEventData {
  pact: PubkeyString;
  merchant: PubkeyString;
  by: PubkeyString;
  reasonCode: number;
  at: number;
}

export interface PactEvaluatedEventData {
  pact: PubkeyString;
  merchant: PubkeyString;
  at: number;
}

export interface LevelChangedEventData {
  merchant: PubkeyString;
  previousLevel: number;
  newLevel: number;
  limit: bigint;
  at: number;
}

export interface LineLockedEventData {
  merchant: PubkeyString;
  at: number;
}

export interface MarketInitializedEventData {
  shipWindowSecs: number;
  confirmWindowSecs: number;
  disputeWindowSecs: number;
  maxOrderLines: number;
  at: number;
}

export interface OrderPlacedEventData {
  order: PubkeyString;
  merchant: PubkeyString;
  supplier: PubkeyString;
  pact: PubkeyString | null;
  listing: PubkeyString;
  listingVersion: number;
  qty: number;
  unitPrice: bigint;
  total: bigint;
  linesHash: Uint8Array;
  origin: number;
  at: number;
}

export interface OrderEscrowedEventData {
  order: PubkeyString;
  pact: PubkeyString | null;
  amount: bigint;
  shipBy: number;
  at: number;
}

export interface OrderShippedEventData {
  order: PubkeyString;
  supplier: PubkeyString;
  shipmentHash: Uint8Array;
  confirmBy: number;
  at: number;
}

export interface DeliveryConfirmedEventData {
  order: PubkeyString;
  merchant: PubkeyString;
  evidenceHash: Uint8Array;
  at: number;
}

export interface EscrowReleasedEventData {
  order: PubkeyString;
  pact: PubkeyString | null;
  supplier: PubkeyString;
  amount: bigint;
  byConfirmation: boolean;
  at: number;
}

export interface OrderRefundedEventData {
  order: PubkeyString;
  pact: PubkeyString | null;
  funder: PubkeyString;
  amount: bigint;
  at: number;
}

export interface DisputeOpenedEventData {
  order: PubkeyString;
  merchant: PubkeyString;
  reason: number;
  evidenceHash: Uint8Array;
  at: number;
}

export interface DisputeResolvedEventData {
  order: PubkeyString;
  merchant: PubkeyString;
  supplierBps: number;
  resolutionHash: Uint8Array;
  by: PubkeyString;
  at: number;
}

/** Every event this program can emit, in `events.rs` declaration order. */
export const FIAPACT_EVENT_NAMES = [
  "ConfigInitialized",
  "AttestationIssued",
  "PactCreated",
  "TermsConfirmed",
  "PactFunded",
  "SupplierPaid",
  "SaleSplit",
  "SaleRecorded",
  "DayClosed",
  "LineFrozen",
  "LevelUpdated",
  "ScreeningRecorded",
  "SupplierRegistered",
  "SupplierStatusChanged",
  "ListingCreated",
  "LineReleased",
  "PactDefaulted",
  "PactEvaluated",
  "LevelChanged",
  "LineLocked",
  "MarketInitialized",
  "OrderPlaced",
  "OrderEscrowed",
  "OrderShipped",
  "DeliveryConfirmed",
  "EscrowReleased",
  "OrderRefunded",
  "DisputeOpened",
  "DisputeResolved",
] as const;

export type FiapactEventName = (typeof FIAPACT_EVENT_NAMES)[number];

/** Decoded payload of each event, by name. */
export type FiapactEventDataMap = {
  ConfigInitialized: ConfigInitializedEventData;
  AttestationIssued: AttestationIssuedEventData;
  PactCreated: PactCreatedEventData;
  TermsConfirmed: TermsConfirmedEventData;
  PactFunded: PactFundedEventData;
  SupplierPaid: SupplierPaidEventData;
  SaleSplit: SaleSplitEventData;
  SaleRecorded: SaleRecordedEventData;
  DayClosed: DayClosedEventData;
  LineFrozen: LineFrozenEventData;
  LevelUpdated: LevelUpdatedEventData;
  ScreeningRecorded: ScreeningRecordedEventData;
  SupplierRegistered: SupplierRegisteredEventData;
  SupplierStatusChanged: SupplierStatusChangedEventData;
  ListingCreated: ListingCreatedEventData;
  LineReleased: LineReleasedEventData;
  PactDefaulted: PactDefaultedEventData;
  PactEvaluated: PactEvaluatedEventData;
  LevelChanged: LevelChangedEventData;
  LineLocked: LineLockedEventData;
  MarketInitialized: MarketInitializedEventData;
  OrderPlaced: OrderPlacedEventData;
  OrderEscrowed: OrderEscrowedEventData;
  OrderShipped: OrderShippedEventData;
  DeliveryConfirmed: DeliveryConfirmedEventData;
  EscrowReleased: EscrowReleasedEventData;
  OrderRefunded: OrderRefundedEventData;
  DisputeOpened: DisputeOpenedEventData;
  DisputeResolved: DisputeResolvedEventData;
};

export type FiapactEventData = FiapactEventDataMap[FiapactEventName];

/** One decoded event. */
export type DecodedFiapactEvent = {
  [K in FiapactEventName]: {
    name: K;
    /** Discriminator as lowercase hex, so callers can log or filter on it. */
    discriminator: string;
    data: FiapactEventDataMap[K];
  };
}[FiapactEventName];

/** Why a log line did not become an event. Reported, never thrown. */
export type EventDecodeIssue =
  | { reason: "not-base64"; log: string; detail: string }
  | { reason: "too-short-payload"; log: string; bytes: number }
  | { reason: "emit-cpi-payload"; log: string }
  | { reason: "unknown-event"; discriminator: string }
  | { reason: "malformed-payload"; name: FiapactEventName; detail: string };

const hex = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

const EVENT_DECODERS: {
  [K in FiapactEventName]: (r: BorshReader) => FiapactEventDataMap[K];
} = {
  ConfigInitialized: (r) => ({
    authority: b58(r.fixed(32)),
    complianceAuthority: b58(r.fixed(32)),
    usdcMint: b58(r.fixed(32)),
    globalPactCap: r.u64(),
    platformFeeBps: r.u16(),
    at: numberOf(r.i64()),
  }),
  AttestationIssued: (r) => ({
    subject: b58(r.fixed(32)),
    role: r.u8(),
    tier: r.u8(),
    fileHash: r.fixed(32),
    expiresAt: numberOf(r.i64()),
    attestor: b58(r.fixed(32)),
    capAmount: r.u64(),
    level: r.u8(),
    sanctioned: r.bool(),
    at: numberOf(r.i64()),
  }),
  PactCreated: (r) => ({
    pact: b58(r.fixed(32)),
    pactId: r.u64(),
    merchant: b58(r.fixed(32)),
    supplier: b58(r.fixed(32)),
    invoiceHash: r.fixed(32),
    amount: r.u64(),
    termDays: r.u16(),
    discountBps: r.u16(),
    repayBps: r.u16(),
    level: r.u8(),
    purposeKind: r.u8(),
    at: numberOf(r.i64()),
  }),
  TermsConfirmed: (r) => ({
    pact: b58(r.fixed(32)),
    termsAttestor: b58(r.fixed(32)),
    at: numberOf(r.i64()),
  }),
  PactFunded: (r) => ({
    pact: b58(r.fixed(32)),
    funder: b58(r.fixed(32)),
    amount: r.u64(),
    at: numberOf(r.i64()),
  }),
  SupplierPaid: (r) => ({
    pact: b58(r.fixed(32)),
    supplier: b58(r.fixed(32)),
    amount: r.u64(),
    at: numberOf(r.i64()),
  }),
  SaleSplit: (r) => ({
    pact: b58(r.fixed(32)),
    nonce: r.u64(),
    amount: r.u64(),
    method: r.u8(),
    toFunder: r.u64(),
    fee: r.u64(),
    toMerchant: r.u64(),
    outstandingAfter: r.u64(),
    at: numberOf(r.i64()),
  }),
  SaleRecorded: (r) => ({
    pact: b58(r.fixed(32)),
    nonce: r.u64(),
    closeDate: r.u32(),
    amount: r.u64(),
    method: r.u8(),
    toFunder: r.u64(),
    fee: r.u64(),
    at: numberOf(r.i64()),
  }),
  DayClosed: (r) => ({
    pact: b58(r.fixed(32)),
    closeDate: r.u32(),
    pendingAmount: r.u64(),
    pendingFunderAmount: r.u64(),
    pendingFeeAmount: r.u64(),
    settledAmount: r.u64(),
    state: r.u8(),
    onTime: r.bool(),
    at: numberOf(r.i64()),
  }),
  LineFrozen: (r) => ({
    merchant: b58(r.fixed(32)),
    pact: optionalB58(r),
    reasonCode: r.u8(),
    by: b58(r.fixed(32)),
    at: numberOf(r.i64()),
  }),
  LevelUpdated: (r) => ({
    merchant: b58(r.fixed(32)),
    previousLevel: r.u8(),
    newLevel: r.u8(),
    onTimePayments: r.u32(),
    closedPacts: r.u32(),
    historyHash: r.fixed(32),
    at: numberOf(r.i64()),
  }),
  ScreeningRecorded: (r) => ({
    subject: b58(r.fixed(32)),
    provider: r.u8(),
    verdict: r.u8(),
    responseHash: r.fixed(32),
    at: numberOf(r.i64()),
  }),
  SupplierRegistered: (r) => ({
    supplier: b58(r.fixed(32)),
    category: r.u8(),
    verificationHash: r.fixed(32),
    screeningHash: r.fixed(32),
    expiresAt: numberOf(r.i64()),
    at: numberOf(r.i64()),
  }),
  SupplierStatusChanged: (r) => ({
    supplier: b58(r.fixed(32)),
    status: r.u8(),
    reasonCode: r.u8(),
    by: b58(r.fixed(32)),
    at: numberOf(r.i64()),
  }),
  ListingCreated: (r) => ({
    listing: b58(r.fixed(32)),
    supplier: b58(r.fixed(32)),
    skuCode: r.fixed(16),
    titleHash: r.fixed(32),
    unit: r.u8(),
    unitPrice: r.u64(),
    qtyAvailable: r.u32(),
    at: numberOf(r.i64()),
  }),
  LineReleased: (r) => ({
    merchant: b58(r.fixed(32)),
    pact: optionalB58(r),
    unfrozen: r.bool(),
    unlocked: r.bool(),
    reasonCode: r.u8(),
    by: b58(r.fixed(32)),
    at: numberOf(r.i64()),
  }),
  PactDefaulted: (r) => ({
    pact: b58(r.fixed(32)),
    merchant: b58(r.fixed(32)),
    by: b58(r.fixed(32)),
    reasonCode: r.u8(),
    at: numberOf(r.i64()),
  }),
  PactEvaluated: (r) => ({
    pact: b58(r.fixed(32)),
    merchant: b58(r.fixed(32)),
    at: numberOf(r.i64()),
  }),
  LevelChanged: (r) => ({
    merchant: b58(r.fixed(32)),
    previousLevel: r.u8(),
    newLevel: r.u8(),
    limit: r.u64(),
    at: numberOf(r.i64()),
  }),
  LineLocked: (r) => ({
    merchant: b58(r.fixed(32)),
    at: numberOf(r.i64()),
  }),
  MarketInitialized: (r) => ({
    shipWindowSecs: numberOf(r.i64()),
    confirmWindowSecs: numberOf(r.i64()),
    disputeWindowSecs: numberOf(r.i64()),
    maxOrderLines: r.u8(),
    at: numberOf(r.i64()),
  }),
  OrderPlaced: (r) => ({
    order: b58(r.fixed(32)),
    merchant: b58(r.fixed(32)),
    supplier: b58(r.fixed(32)),
    pact: optionalB58(r),
    listing: b58(r.fixed(32)),
    listingVersion: r.u32(),
    qty: r.u32(),
    unitPrice: r.u64(),
    total: r.u64(),
    linesHash: r.fixed(32),
    origin: r.u8(),
    at: numberOf(r.i64()),
  }),
  OrderEscrowed: (r) => ({
    order: b58(r.fixed(32)),
    pact: optionalB58(r),
    amount: r.u64(),
    shipBy: numberOf(r.i64()),
    at: numberOf(r.i64()),
  }),
  OrderShipped: (r) => ({
    order: b58(r.fixed(32)),
    supplier: b58(r.fixed(32)),
    shipmentHash: r.fixed(32),
    confirmBy: numberOf(r.i64()),
    at: numberOf(r.i64()),
  }),
  DeliveryConfirmed: (r) => ({
    order: b58(r.fixed(32)),
    merchant: b58(r.fixed(32)),
    evidenceHash: r.fixed(32),
    at: numberOf(r.i64()),
  }),
  EscrowReleased: (r) => ({
    order: b58(r.fixed(32)),
    pact: optionalB58(r),
    supplier: b58(r.fixed(32)),
    amount: r.u64(),
    byConfirmation: r.bool(),
    at: numberOf(r.i64()),
  }),
  OrderRefunded: (r) => ({
    order: b58(r.fixed(32)),
    pact: optionalB58(r),
    funder: b58(r.fixed(32)),
    amount: r.u64(),
    at: numberOf(r.i64()),
  }),
  DisputeOpened: (r) => ({
    order: b58(r.fixed(32)),
    merchant: b58(r.fixed(32)),
    reason: r.u8(),
    evidenceHash: r.fixed(32),
    at: numberOf(r.i64()),
  }),
  DisputeResolved: (r) => ({
    order: b58(r.fixed(32)),
    merchant: b58(r.fixed(32)),
    supplierBps: r.u16(),
    resolutionHash: r.fixed(32),
    by: b58(r.fixed(32)),
    at: numberOf(r.i64()),
  }),
};

/**
 * Decode one event payload: the Borsh body **without** the 8-byte discriminator.
 * Throws on a truncated or overlong payload, because a decoder that silently
 * accepts a prefix is worse than a loud failure.
 */
export function decodeEventData<K extends FiapactEventName>(
  name: K,
  payload: Uint8Array,
): FiapactEventDataMap[K] {
  const reader = new BorshReader(payload);
  const data = EVENT_DECODERS[name](reader);
  if (reader.remaining !== 0) {
    throw new RangeError(
      `fiapact: ${name} payload has ${reader.remaining} trailing byte(s)`,
    );
  }
  return data as FiapactEventDataMap[K];
}

/** Hex discriminator -> name, and name -> hex, resolved once per runtime. */
let byDiscriminator: Map<string, FiapactEventName> | null = null;
let byName: Map<FiapactEventName, string> | null = null;

async function indexes(): Promise<{
  byDiscriminator: Map<string, FiapactEventName>;
  byName: Map<FiapactEventName, string>;
}> {
  if (byDiscriminator && byName) return { byDiscriminator, byName };
  const discriminatorMap = new Map<string, FiapactEventName>();
  const nameMap = new Map<FiapactEventName, string>();
  for (const name of FIAPACT_EVENT_NAMES) {
    const digest = hex(await eventDiscriminator(name));
    nameMap.set(name, digest);
    discriminatorMap.set(digest, name);
  }
  byDiscriminator = discriminatorMap;
  byName = nameMap;
  return { byDiscriminator, byName };
}

/** Every event discriminator, by name. Useful to filter logs before decoding. */
export async function fiapactEventDiscriminators(): Promise<
  ReadonlyMap<FiapactEventName, string>
> {
  const indexesNow = await indexes();
  return indexesNow.byName;
}

/**
 * Decode every Anchor event in a transaction's log lines.
 *
 * Unknown discriminators, unrelated `Program data:` lines and truncated payloads
 * are reported as issues instead of throwing: one transaction logs from every
 * program it touched, and a foreign line must not hide the events around it.
 */
export async function decodeEventLogs(logs: readonly string[]): Promise<{
  events: DecodedFiapactEvent[];
  issues: EventDecodeIssue[];
}> {
  const indexesNow = await indexes();
  const events: DecodedFiapactEvent[] = [];
  const issues: EventDecodeIssue[] = [];

  for (const log of logs) {
    if (!log.startsWith(PROGRAM_DATA_PREFIX)) continue;
    const encoded = log.slice(PROGRAM_DATA_PREFIX.length);
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(Buffer.from(encoded, "base64"));
    } catch (error) {
      issues.push({
        reason: "not-base64",
        log,
        detail: error instanceof Error ? error.message : String(error),
      });
      continue;
    }
    if (bytes.length < 8) {
      issues.push({ reason: "too-short-payload", log, bytes: bytes.length });
      continue;
    }
    const discriminator = hex(bytes.subarray(0, 8));
    if (discriminator === hex(EVENT_IX_TAG_LE)) {
      // `emit_cpi!` payload: the real discriminator follows the tag.
      issues.push({ reason: "emit-cpi-payload", log });
      continue;
    }
    const name = indexesNow.byDiscriminator.get(discriminator);
    if (!name) {
      issues.push({ reason: "unknown-event", discriminator });
      continue;
    }
    try {
      const data = decodeEventData(name, bytes.subarray(8));
      events.push({ name, discriminator, data } as DecodedFiapactEvent);
    } catch (error) {
      issues.push({
        reason: "malformed-payload",
        name,
        detail: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return { events, issues };
}

/** True when a log line is a program-data line this decoder would look at. */
export function isEventLog(log: string): boolean {
  return log.startsWith(PROGRAM_DATA_PREFIX);
}
