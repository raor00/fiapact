/**
 * Pure-TypeScript Anchor decoding for the zero-backend verifier (spec 011 §4 C).
 *
 * The browser gets raw account bytes and raw transaction logs from a public RPC,
 * and everything after that happens here: 8-byte discriminators, Borsh field
 * order, and the event payloads the program emits with `emit!` (which is
 * `sol_log_data(&[DISCRIMINATOR ++ borsh])`, no `EVENT_IX_TAG_LE` prefix).
 *
 * Field order is transcribed from `programs/fiapact/src/state.rs` and
 * `programs/fiapact/src/events.rs`, mirroring `packages/sdk/src/account-codec.ts`
 * and `events.ts`. The SDK needs `@solana/web3.js` to encode keys, so the client
 * cannot import it; the layout, however, is identical and must stay identical.
 *
 * Every decoder throws on a wrong discriminator or a short buffer. A decoder
 * that silently accepts a prefix would make the verifier agree with the wrong
 * account, which is exactly the failure this page exists to rule out.
 */

import { base58Encode, bytesToHex, hexToBytes } from "./base58";
import { sha256Hex } from "../chain/verify";

/* ------------------------------------------------------------ primitives --- */

class Reader {
  private offset = 0;
  private readonly data: Uint8Array;

  constructor(data: Uint8Array) {
    this.data = data;
  }

  get remaining(): number {
    return this.data.length - this.offset;
  }

  private take(length: number): Uint8Array {
    if (this.offset + length > this.data.length) {
      throw new RangeError(
        `buffer exhausted: needed ${length} byte(s), ${this.remaining} left`,
      );
    }
    const slice = this.data.subarray(this.offset, this.offset + length);
    this.offset += length;
    return slice;
  }

  u8(): number {
    return this.take(1)[0];
  }

  bool(): boolean {
    const value = this.u8();
    if (value > 1) throw new RangeError("invalid bool");
    return value === 1;
  }

  u16(): number {
    return new DataView(this.take(2).slice().buffer).getUint16(0, true);
  }

  u32(): number {
    return new DataView(this.take(4).slice().buffer).getUint32(0, true);
  }

  u64(): bigint {
    return new DataView(this.take(8).slice().buffer).getBigUint64(0, true);
  }

  /** `i64` seconds as a JS number; refuses a value a number cannot hold. */
  i64(): number {
    const value = new DataView(this.take(8).slice().buffer).getBigInt64(0, true);
    if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER)) {
      throw new RangeError("i64 out of safe integer range");
    }
    return Number(value);
  }

  fixed(length: number): Uint8Array {
    return Uint8Array.from(this.take(length));
  }

  option<T>(read: () => T): T | null {
    return this.u8() === 0 ? null : read();
  }
}

/* -------------------------------------------------------- discriminators --- */

const ACCOUNT_NAMES = ["Config", "MerchantProfile", "PurchaseOrder", "Pact", "Listing"] as const;
export type AccountName = (typeof ACCOUNT_NAMES)[number];

const EVENT_NAMES = [
  "AttestationIssued",
  "PactCreated",
  "PactFunded",
  "OrderEscrowed",
  "OrderShipped",
  "DeliveryConfirmed",
  "EscrowReleased",
  "DisputeOpened",
  "DisputeResolved",
  "DayClosed",
  "LineFrozen",
  "LineReleased",
  "LineLocked",
  "PactDefaulted",
  "PactEvaluated",
  "LevelChanged",
] as const;
export type EventName = (typeof EVENT_NAMES)[number];

type Discriminators<K extends string> = { byName: Map<K, string>; byHex: Map<string, K> };

const cache = new Map<string, Promise<Discriminators<string>>>();

async function discriminators<K extends string>(
  prefix: "account" | "event",
  names: readonly K[],
): Promise<Discriminators<K>> {
  const key = `${prefix}:${names.join(",")}`;
  const existing = cache.get(key);
  if (existing) return existing as Promise<Discriminators<K>>;

  const promise = (async () => {
    const byName = new Map<K, string>();
    const byHex = new Map<string, K>();
    for (const name of names) {
      const digest = await sha256Hex(new TextEncoder().encode(`${prefix}:${name}`));
      const hex = digest.slice(0, 16);
      byName.set(name, hex);
      byHex.set(hex, name);
    }
    return { byName, byHex } as Discriminators<K>;
  })();

  cache.set(key, promise as Promise<Discriminators<string>>);
  return promise;
}

export function accountDiscriminators(): Promise<Discriminators<AccountName>> {
  return discriminators("account", ACCOUNT_NAMES);
}

export function eventDiscriminators(): Promise<Discriminators<EventName>> {
  return discriminators("event", EVENT_NAMES);
}

/** Strips and verifies the 8-byte account discriminator; throws on a mismatch. */
async function accountBody(data: Uint8Array, name: AccountName): Promise<Reader> {
  if (data.length < 8) throw new RangeError(`${name}: account data is shorter than a discriminator`);
  const { byName } = await accountDiscriminators();
  const expected = byName.get(name) as string;
  const actual = bytesToHex(data.subarray(0, 8));
  if (actual !== expected) {
    throw new Error(`${name}: discriminator ${actual} does not match ${expected}`);
  }
  return new Reader(data.subarray(8));
}

/* -------------------------------------------------------------- accounts --- */

export type ConfigView = {
  authority: string;
  complianceAuthority: string;
  usdcMint: string;
  paused: boolean;
  globalPactCapBaseUnits: string;
  platformFeeBps: number;
  /** Index = level, `Config.level_limits` verbatim in base units. */
  levelLimitsBaseUnits: string[];
};

export async function decodeConfig(data: Uint8Array): Promise<ConfigView> {
  const r = await accountBody(data, "Config");
  const authority = r.fixed(32);
  const complianceAuthority = r.fixed(32);
  const usdcMint = r.fixed(32);
  const paused = r.bool();
  const globalPactCap = r.u64();
  const platformFeeBps = r.u16();
  const levelLimits: string[] = [];
  for (let i = 0; i < 6; i += 1) levelLimits.push(r.u64().toString());
  return {
    // Raw key bytes are hex here; the caller renders them through the explorer.
    authority: bytesToHex(authority),
    complianceAuthority: bytesToHex(complianceAuthority),
    usdcMint: bytesToHex(usdcMint),
    paused,
    globalPactCapBaseUnits: globalPactCap.toString(),
    platformFeeBps,
    levelLimitsBaseUnits: levelLimits,
  };
}

export type MerchantProfileViewDecoded = {
  ownerHex: string;
  attestorHex: string;
  tier: number;
  level: number;
  frozen: boolean;
  expiresAtUnix: number;
  kind: number;
  verification: number;
  verificationHashHex: string;
  kycAttested: boolean;
  incomeSource: number;
  attestedIncomeBaseUnits: string;
  limitBaseUnits: string;
  onTimePayments: number;
  latePayments: number;
  closedPacts: number;
  defaults: number;
  confirmedDeliveries: number;
  disputesOpened: number;
  disputesLost: number;
  poCount: number;
  locked: boolean;
  historyHashHex: string;
};

export async function decodeMerchantProfile(
  data: Uint8Array,
): Promise<MerchantProfileViewDecoded> {
  const r = await accountBody(data, "MerchantProfile");
  const owner = r.fixed(32);
  const attestor = r.fixed(32);
  const tier = r.u8();
  const level = r.u8();
  const frozen = r.bool();
  const expiresAt = r.i64();
  const kind = r.u8();
  const verification = r.u8();
  const verificationHash = r.fixed(32);
  const kycAttested = r.bool();
  const incomeSource = r.u8();
  const attestedIncome = r.u64();
  r.u8(); // repayMode
  r.u8(); // closePeriod
  const limit = r.u64();
  const onTimePayments = r.u32();
  const latePayments = r.u32();
  const closedPacts = r.u32();
  const defaults = r.u32();
  const confirmedDeliveries = r.u32();
  const disputesOpened = r.u32();
  const disputesLost = r.u32();
  const poCount = r.u32();
  const locked = r.bool();
  const historyHash = r.fixed(32);

  return {
    ownerHex: bytesToHex(owner),
    attestorHex: bytesToHex(attestor),
    tier,
    level,
    frozen,
    expiresAtUnix: expiresAt,
    kind,
    verification,
    verificationHashHex: bytesToHex(verificationHash),
    kycAttested,
    incomeSource,
    attestedIncomeBaseUnits: attestedIncome.toString(),
    limitBaseUnits: limit.toString(),
    onTimePayments,
    latePayments,
    closedPacts,
    defaults,
    confirmedDeliveries,
    disputesOpened,
    disputesLost,
    poCount,
    locked,
    historyHashHex: bytesToHex(historyHash),
  };
}

export type PactView = {
  pactId: string;
  merchantHex: string;
  funderHex: string;
  supplierHex: string;
  invoiceHashHex: string;
  amountBaseUnits: string;
  level: number;
  state: number;
  orderHex: string | null;
  hasLateClose: boolean;
  evaluated: boolean;
};

export async function decodePact(data: Uint8Array): Promise<PactView> {
  const r = await accountBody(data, "Pact");
  const pactId = r.u64();
  const merchant = r.fixed(32);
  const funder = r.fixed(32);
  const supplier = r.fixed(32);
  const invoiceHash = r.fixed(32);
  const amount = r.u64();
  r.u16(); // termDays
  r.u16(); // discountBps
  r.u16(); // repayBps
  const level = r.u8();
  r.u8(); // grade
  const state = r.u8();
  r.i64(); // createdAt
  r.i64(); // fundedAt
  r.i64(); // closedAt
  r.u8(); // purposeKind
  r.u64(); // installmentAmount
  r.u16(); // installmentEveryDays
  r.i64(); // nextDueAt
  const order = r.option(() => r.fixed(32));
  const hasLateClose = r.bool();
  const evaluated = r.bool();

  return {
    pactId: pactId.toString(),
    merchantHex: bytesToHex(merchant),
    funderHex: bytesToHex(funder),
    supplierHex: bytesToHex(supplier),
    invoiceHashHex: bytesToHex(invoiceHash),
    amountBaseUnits: amount.toString(),
    level,
    state,
    orderHex: order ? bytesToHex(order) : null,
    hasLateClose,
    evaluated,
  };
}

export type PurchaseOrderDecoded = {
  merchantHex: string;
  supplierHex: string;
  /** Linking field; a restock-agent order carries `null`. */
  pactHex: string | null;
  listingHex: string;
  listingVersion: number;
  qty: number;
  unitPriceBaseUnits: string;
  linesHashHex: string;
  totalBaseUnits: string;
  state: number;
};

/** Partial by design: everything the hash proof needs is at the front. */
export async function decodePurchaseOrder(data: Uint8Array): Promise<PurchaseOrderDecoded> {
  const r = await accountBody(data, "PurchaseOrder");
  const merchant = r.fixed(32);
  const supplier = r.fixed(32);
  r.fixed(32); // supplierSettlement
  const pact = r.option(() => r.fixed(32));
  r.u8(); // origin
  r.fixed(32); // sourceVault
  const listing = r.fixed(32);
  const listingVersion = r.u32();
  const qty = r.u32();
  const unitPrice = r.u64();
  const linesHash = r.fixed(32);
  const total = r.u64();
  const state = r.u8();

  return {
    merchantHex: bytesToHex(merchant),
    supplierHex: bytesToHex(supplier),
    pactHex: pact ? bytesToHex(pact) : null,
    listingHex: bytesToHex(listing),
    listingVersion,
    qty,
    unitPriceBaseUnits: unitPrice.toString(),
    linesHashHex: bytesToHex(linesHash),
    totalBaseUnits: total.toString(),
    state,
  };
}

/* ---------------------------------------------------------------- events --- */

export type DecodedEvent = {
  name: EventName;
  /** `at` from the payload, or the block time as a fallback. */
  atUnix: number;
  pact: string | null;
  order: string | null;
  merchant: string | null;
  amountBaseUnits: string | null;
  facts: {
    byConfirmation?: boolean;
    supplierBps?: number;
    onTime?: boolean;
    levelFrom?: number;
    levelTo?: number;
    orderRef?: string | null;
    limitBaseUnits?: string;
  };
};

const PROGRAM_DATA_PREFIX = "Program data: ";

function base64ToBytes(encoded: string): Uint8Array {
  const binary = atob(encoded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

/** Key bytes -> the base58 text the rest of the app uses for references. */
function keyRef(bytes: Uint8Array): string {
  return bytesToHex(bytes);
}

async function decodeEventBody(name: EventName, r: Reader): Promise<DecodedEvent> {
  const base: DecodedEvent = {
    name,
    atUnix: 0,
    pact: null,
    order: null,
    merchant: null,
    amountBaseUnits: null,
    facts: {},
  };

  switch (name) {
    case "DeliveryConfirmed": {
      base.order = keyRef(r.fixed(32));
      base.merchant = keyRef(r.fixed(32));
      r.fixed(32); // evidenceHash
      base.atUnix = r.i64();
      base.facts.orderRef = base.order;
      return base;
    }
    case "EscrowReleased": {
      base.order = keyRef(r.fixed(32));
      const pact = r.option(() => r.fixed(32));
      base.pact = pact ? keyRef(pact) : null;
      r.fixed(32); // supplier
      base.amountBaseUnits = r.u64().toString();
      base.facts.byConfirmation = r.bool();
      base.atUnix = r.i64();
      base.facts.orderRef = base.order;
      return base;
    }
    case "DisputeResolved": {
      base.order = keyRef(r.fixed(32));
      base.merchant = keyRef(r.fixed(32));
      base.facts.supplierBps = r.u16();
      r.fixed(32); // resolutionHash
      r.fixed(32); // by
      base.atUnix = r.i64();
      base.facts.orderRef = base.order;
      return base;
    }
    case "DayClosed": {
      base.pact = keyRef(r.fixed(32));
      r.u32(); // closeDate
      r.u64(); // pendingAmount
      r.u64(); // pendingFunderAmount
      r.u64(); // pendingFeeAmount
      base.amountBaseUnits = r.u64().toString(); // settledAmount
      r.u8(); // state
      // 722ef75: the event publishes `on_time`, so a late close is observable.
      base.facts.onTime = r.bool();
      base.atUnix = r.i64();
      return base;
    }
    case "PactEvaluated": {
      base.pact = keyRef(r.fixed(32));
      base.merchant = keyRef(r.fixed(32));
      base.atUnix = r.i64();
      return base;
    }
    case "PactDefaulted": {
      base.pact = keyRef(r.fixed(32));
      base.merchant = keyRef(r.fixed(32));
      r.fixed(32); // by
      r.u8(); // reasonCode
      base.atUnix = r.i64();
      return base;
    }
    case "LevelChanged": {
      base.merchant = keyRef(r.fixed(32));
      base.facts.levelFrom = r.u8();
      base.facts.levelTo = r.u8();
      base.facts.limitBaseUnits = r.u64().toString();
      base.atUnix = r.i64();
      return base;
    }
    case "LineFrozen": {
      base.merchant = keyRef(r.fixed(32));
      const pact = r.option(() => r.fixed(32));
      base.pact = pact ? keyRef(pact) : null;
      r.u8(); // reasonCode
      r.fixed(32); // by
      base.atUnix = r.i64();
      return base;
    }
    case "LineReleased": {
      base.merchant = keyRef(r.fixed(32));
      const pact = r.option(() => r.fixed(32));
      base.pact = pact ? keyRef(pact) : null;
      r.bool(); // unfrozen
      r.bool(); // unlocked
      r.u8(); // reasonCode
      r.fixed(32); // by
      base.atUnix = r.i64();
      return base;
    }
    case "LineLocked": {
      base.merchant = keyRef(r.fixed(32));
      base.atUnix = r.i64();
      return base;
    }
    case "AttestationIssued": {
      base.merchant = keyRef(r.fixed(32));
      r.u8(); // role
      r.u8(); // tier
      r.fixed(32); // fileHash
      r.i64(); // expiresAt
      r.fixed(32); // attestor
      base.amountBaseUnits = r.u64().toString(); // capAmount
      r.u8(); // level
      r.bool(); // sanctioned
      base.atUnix = r.i64();
      return base;
    }
    case "OrderShipped": {
      base.order = keyRef(r.fixed(32));
      r.fixed(32); // supplier
      r.fixed(32); // shipmentHash
      r.i64(); // confirmBy
      base.atUnix = r.i64();
      return base;
    }
    case "PactCreated": {
      base.pact = keyRef(r.fixed(32));
      r.u64(); // pactId
      base.merchant = keyRef(r.fixed(32));
      r.fixed(32); // supplier
      r.fixed(32); // invoiceHash
      base.amountBaseUnits = r.u64().toString();
      r.u16(); // termDays
      r.u16(); // discountBps
      r.u16(); // repayBps
      r.u8(); // level
      r.u8(); // purposeKind
      base.atUnix = r.i64();
      return base;
    }
    case "PactFunded": {
      base.pact = keyRef(r.fixed(32));
      r.fixed(32); // funder
      base.amountBaseUnits = r.u64().toString();
      base.atUnix = r.i64();
      return base;
    }
    case "OrderEscrowed": {
      base.order = keyRef(r.fixed(32));
      const pact = r.option(() => r.fixed(32));
      base.pact = pact ? keyRef(pact) : null;
      base.amountBaseUnits = r.u64().toString();
      r.i64(); // shipBy
      base.atUnix = r.i64();
      base.facts.orderRef = base.order;
      return base;
    }
    case "DisputeOpened": {
      base.order = keyRef(r.fixed(32));
      base.merchant = keyRef(r.fixed(32));
      r.u8(); // reason
      r.fixed(32); // evidenceHash
      base.atUnix = r.i64();
      base.facts.orderRef = base.order;
      return base;
    }
    default:
      return base;
  }
}

/**
 * Decode every Fiapact event in a transaction's log lines.
 *
 * Unrelated `Program data:` lines, foreign programs and malformed payloads skip
 * with a recorded issue instead of throwing: one transaction logs from every
 * program it touched, and a bad neighbour must not hide the good events.
 */
export async function decodeEventsFromLogs(
  logs: readonly string[],
  fallbackAtUnix: number,
): Promise<{ events: DecodedEvent[]; skipped: number }> {
  const { byHex } = await eventDiscriminators();
  const events: DecodedEvent[] = [];
  let skipped = 0;

  for (const log of logs) {
    if (!log.startsWith(PROGRAM_DATA_PREFIX)) continue;
    let bytes: Uint8Array;
    try {
      bytes = base64ToBytes(log.slice(PROGRAM_DATA_PREFIX.length));
    } catch {
      skipped += 1;
      continue;
    }
    if (bytes.length < 8) {
      skipped += 1;
      continue;
    }
    const name = byHex.get(bytesToHex(bytes.subarray(0, 8)));
    if (!name) {
      skipped += 1;
      continue;
    }
    try {
      const decoded = await decodeEventBody(name, new Reader(bytes.subarray(8)));
      events.push({ ...decoded, atUnix: decoded.atUnix || fallbackAtUnix });
    } catch {
      skipped += 1;
    }
  }

  return { events, skipped };
}

/** Hex key -> base58 key text, for a reference the UI needs to show or link. */
export function hexKeyToBase58(hex: string): string {
  return base58Encode(hexToBytes(hex));
}
