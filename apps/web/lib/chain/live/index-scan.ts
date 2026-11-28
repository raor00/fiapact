/**
 * Bounded program scan: signatures -> transactions -> decoded events -> address
 * index. This is the "no indexer, no backend" read the audit page promises
 * (spec 004 §7). It never throws on a foreign or malformed log line: the SDK
 * reports those as issues and the scan keeps going.
 */

import type { DecodedFiapactEvent, FiapactEventName } from "@fiapact/sdk";
import { SCAN_LIMITS } from "./rpc";
import { liveContext, type LiveContext } from "./sdk";

export type ScannedEvent = {
  signature: string;
  slot: number;
  blockTimeUnix: number | null;
  name: FiapactEventName;
  data: Extract<DecodedFiapactEvent, { name: FiapactEventName }>["data"];
};

export type ChainIndex = {
  /** Signatures the cluster returned inside the bound. */
  signaturesFound: number;
  /** Signatures we actually expanded into transactions. */
  transactionsRead: number;
  /** Transactions whose logs yielded at least one event. */
  transactionsWithEvents: number;
  events: ScannedEvent[];
  decodeIssues: { reason: string; detail: string }[];
  /** Addresses discovered from event payloads. */
  addresses: {
    pacts: string[];
    orders: string[];
    merchants: string[];
    suppliers: string[];
    funders: string[];
    listings: string[];
  };
  truncated: boolean;
};

type SignatureInfo = { signature: string; slot: number; blockTime?: number | null };

function pushUnique(bucket: Set<string>, value: unknown): void {
  if (typeof value === "string" && value.length > 0) bucket.add(value);
}

/**
 * Scan the program's most recent signatures. Reused by every live surface, so it
 * is cached briefly: five pages rendering in a row must not trigger five scans.
 */
const INDEX_TTL_MS = 20_000;
let cache: { key: string; at: number; index: ChainIndex } | null = null;

export function resetIndexCacheForTests(): void {
  cache = null;
}

export async function scanProgram(options?: { force?: boolean }): Promise<ChainIndex> {
  const ctx = await liveContext();
  const key = `${ctx.programId.toBase58()}`;
  if (!options?.force && cache && cache.key === key && Date.now() - cache.at < INDEX_TTL_MS) {
    return cache.index;
  }
  const index = await scanWith(ctx);
  cache = { key, at: Date.now(), index };
  return index;
}

async function scanWith(ctx: LiveContext): Promise<ChainIndex> {
  const connection = ctx.connection as unknown as {
    getSignaturesForAddress: (
      address: unknown,
      options?: { limit?: number },
    ) => Promise<SignatureInfo[]>;
    getParsedTransaction: (
      signature: string,
      options?: { maxSupportedTransactionVersion?: number; commitment?: string },
    ) => Promise<{
      slot: number;
      blockTime?: number | null;
      meta?: { logMessages?: string[] | null } | null;
    } | null>;
  };

  const signatures = await connection.getSignaturesForAddress(ctx.programId, {
    limit: SCAN_LIMITS.signatures,
  });

  const selected = signatures.slice(0, SCAN_LIMITS.transactions);
  const events: ScannedEvent[] = [];
  const decodeIssues: { reason: string; detail: string }[] = [];
  let transactionsWithEvents = 0;

  const buckets = {
    pacts: new Set<string>(),
    orders: new Set<string>(),
    merchants: new Set<string>(),
    suppliers: new Set<string>(),
    funders: new Set<string>(),
    listings: new Set<string>(),
  };

  let cursor = 0;
  async function worker(): Promise<void> {
    while (cursor < selected.length) {
      const info = selected[cursor];
      cursor += 1;
      let tx: Awaited<ReturnType<typeof connection.getParsedTransaction>> = null;
      try {
        tx = await connection.getParsedTransaction(info.signature, {
          maxSupportedTransactionVersion: 0,
          commitment: "confirmed",
        });
      } catch (cause) {
        decodeIssues.push({
          reason: "transaction-unavailable",
          detail: `${info.signature}: ${cause instanceof Error ? cause.message : String(cause)}`,
        });
        continue;
      }
      const logs = tx?.meta?.logMessages ?? [];
      if (logs.length === 0) continue;

      const decoded = await ctx.sdk.decodeEventLogs(logs);
      for (const issue of decoded.issues) {
        decodeIssues.push({ reason: issue.reason, detail: describeIssue(issue) });
      }
      if (decoded.events.length > 0) transactionsWithEvents += 1;

      for (const event of decoded.events) {
        const data = event.data as unknown as Record<string, unknown>;
        events.push({
          signature: info.signature,
          slot: tx?.slot ?? info.slot,
          blockTimeUnix: tx?.blockTime ?? info.blockTime ?? null,
          name: event.name,
          data: event.data,
        });
        pushUnique(buckets.merchants, data.merchant);
        pushUnique(buckets.suppliers, data.supplier);
        pushUnique(buckets.suppliers, data.supplierOwner);
        pushUnique(buckets.funders, data.funder);
        pushUnique(buckets.pacts, data.pact);
        pushUnique(buckets.orders, data.order);
        pushUnique(buckets.listings, data.listing);
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(SCAN_LIMITS.concurrency, selected.length || 1) }, () =>
      worker(),
    ),
  );

  return {
    signaturesFound: signatures.length,
    transactionsRead: selected.length,
    transactionsWithEvents,
    events: events.sort((a, b) => (a.blockTimeUnix ?? 0) - (b.blockTimeUnix ?? 0)),
    decodeIssues,
    addresses: {
      pacts: [...buckets.pacts],
      orders: [...buckets.orders],
      merchants: [...buckets.merchants],
      suppliers: [...buckets.suppliers],
      funders: [...buckets.funders],
      listings: [...buckets.listings],
    },
    truncated: signatures.length >= SCAN_LIMITS.signatures,
  };
}

function describeIssue(issue: {
  reason: string;
  detail?: string;
  discriminator?: string;
  name?: string;
}): string {
  if ("detail" in issue && typeof issue.detail === "string") return issue.detail;
  if ("discriminator" in issue && typeof issue.discriminator === "string") {
    return `unknown discriminator ${issue.discriminator}`;
  }
  if ("name" in issue && typeof issue.name === "string") return issue.name;
  return issue.reason;
}
