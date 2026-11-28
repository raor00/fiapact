/**
 * Fiapact SDK — transaction and event history retrieval.
 *
 * The `/audit` page and the demo scripts need the same three things from the chain:
 * the signatures that touched an account, the events those transactions emitted, and
 * a provenance record (`signature`, `slot`, `blockTime`) for every one of them. This
 * module is that, on top of the 29 decoders in `events.ts`.
 *
 * Three deliberate boundaries:
 *
 * 1. **Structural connection.** `HistoryConnection` is the two RPC methods this needs,
 *    typed structurally. A real `Connection` satisfies it; a test passes a fake with
 *    no network at all. Nothing here imports a client or opens a socket.
 * 2. **No hardcoded cluster.** There is no default RPC URL and no default cluster. The
 *    caller states the cluster and the endpoint. `assertFiapactEndpoint` refuses a
 *    mainnet endpoint, because this repository only ever runs devnet or localnet
 *    (AGENTS.md rule 1) and a quiet mainnet call is exactly the failure that rule
 *    exists to prevent.
 * 3. **Facts, not noise.** A transaction that failed reverted its events, so it is
 *    excluded by default and reported as an issue; so is a missing meta block. A
 *    duplicate signature found under two accounts is fetched once.
 */

import type { PublicKey } from "@solana/web3.js";

import {
  decodeEventLogs,
  FIAPACT_EVENT_NAMES,
  type DecodedFiapactEvent,
  type EventDecodeIssue,
} from "./events";

/**
 * Clusters this project runs on.
 *
 * Deliberately narrow: `devnet`, a `localnet` validator, or a `custom` private RPC.
 * Testnet is not a supported target for this product and mainnet is refused below,
 * so neither appears as a value a caller can pass by accident.
 */
export type ClusterName = "devnet" | "localnet" | "custom";

/** A cluster plus the endpoint the caller chose. No defaults are supplied here. */
export interface ClusterEndpoint {
  readonly cluster: ClusterName;
  /** Full RPC URL. Devnet, a local validator, or a private endpoint. Never mainnet. */
  readonly rpcUrl: string;
}

/**
 * Refuse an endpoint this project must never talk to.
 *
 * Matching on the host is deliberately blunt: it catches the accidental
 * `api.mainnet-beta.solana.com` far more reliably than it can ever miss a legitimate
 * devnet or local URL. Throws instead of warning, because a warning in a script is a
 * log line nobody reads.
 */
export function assertFiapactEndpoint(endpoint: ClusterEndpoint): void {
  const url = endpoint.rpcUrl.trim();
  if (url.length === 0) {
    throw new Error("fiapact: an RPC endpoint is required; this package has no default");
  }
  if (/mainnet/i.test(url)) {
    throw new Error(
      "fiapact: mainnet is not allowed; use a devnet or local validator endpoint",
    );
  }
  if (!/^https?:\/\//i.test(url)) {
    throw new Error(`fiapact: "${endpoint.rpcUrl}" is not an http(s) RPC URL`);
  }
}

/** Label for a UI badge, kept free of any endpoint default. */
export function clusterLabel(cluster: ClusterName): string {
  switch (cluster) {
    case "devnet":
      return "Devnet";
    case "localnet":
      return "Local validator";
    case "custom":
      return "Custom RPC";
  }
}

/**
 * Explorer link for a signature, for the audit row.
 *
 * Local and custom endpoints get `cluster=custom&customUrl=…`, which is what the
 * Solana explorer expects; a link to the wrong cluster is worse than no link.
 */
export function explorerTxUrl(
  signature: string,
  endpoint: ClusterEndpoint,
): string {
  assertFiapactEndpoint(endpoint);
  const base = `https://explorer.solana.com/tx/${encodeURIComponent(signature)}`;
  if (endpoint.cluster === "localnet" || endpoint.cluster === "custom") {
    return `${base}?cluster=custom&customUrl=${encodeURIComponent(endpoint.rpcUrl)}`;
  }
  return `${base}?cluster=${endpoint.cluster}`;
}

/** The two RPC reads this module needs. A `Connection` satisfies this structurally. */
export interface HistoryConnection {
  getSignaturesForAddress(
    address: PublicKey,
    options?: { limit?: number; before?: string; until?: string },
  ): Promise<
    readonly {
      signature: string;
      slot?: number;
      blockTime?: number | null;
      err?: unknown;
      memo?: string | null;
    }[]
  >;
  getTransaction(
    signature: string,
    config?: {
      commitment?: "processed" | "confirmed" | "finalized";
      maxSupportedTransactionVersion?: number;
    },
  ): Promise<{
    slot: number;
    blockTime?: number | null;
    meta?: { logMessages?: readonly string[] | null; err?: unknown } | null;
  } | null>;
}

/** Why one item of history did not produce events. Reported, never thrown. */
export type HistoryIssue =
  | {
      reason: "signature-lookup-failed";
      account: string;
      detail: string;
    }
  | {
      reason: "transaction-unavailable";
      signature: string;
      detail: string;
    }
  | {
      reason: "missing-meta";
      signature: string;
    }
  | {
      reason: "failed-transaction";
      signature: string;
      detail: string;
    }
  | {
      reason: "malformed-log";
      signature: string;
      issue: EventDecodeIssue;
    };

/** One decoded event with the provenance the audit table needs. */
export type AuditedEvent = DecodedFiapactEvent & {
  signature: string;
  slot: number;
  blockTime: number | null;
  /** Accounts whose signature list contained this transaction. */
  accounts: string[];
  /** Convenience: the event name, so a row can be grouped without narrowing. */
  name: DecodedFiapactEvent["name"];
};

/** One transaction that was read, whether or not it produced events. */
export interface AuditedTransaction {
  signature: string;
  slot: number;
  blockTime: number | null;
  failed: boolean;
  accounts: string[];
  eventNames: DecodedFiapactEvent["name"][];
}

export interface FetchHistoryOptions {
  /** Max signatures per account. Defaults to 25: a demo page, not an indexer. */
  limitPerAccount?: number;
  /** Read only transactions this final. Defaults to `confirmed`. */
  commitment?: "processed" | "confirmed" | "finalized";
  /**
   * Include transactions whose instruction failed. Off by default: a failed
   * transaction reverted its events, and an audit trail that shows reverted facts as
   * history is worse than one that omits them.
   */
  includeFailed?: boolean;
  /** Cap on distinct transactions fetched. Defaults to 100. */
  maxTransactions?: number;
}

export interface HistoryResult {
  events: AuditedEvent[];
  transactions: AuditedTransaction[];
  issues: HistoryIssue[];
}

const DEFAULT_LIMIT_PER_ACCOUNT = 25;
const DEFAULT_MAX_TRANSACTIONS = 100;

/**
 * Read the confirmed transactions that touched `accounts` and decode their events.
 *
 * Duplicate signatures (one transaction touching two of the requested accounts) are
 * fetched once and their `accounts` list shows every account that reported them.
 */
export async function fetchFiapactHistory(
  connection: HistoryConnection,
  accounts: readonly PublicKey[],
  options: FetchHistoryOptions = {},
): Promise<HistoryResult> {
  const limit = options.limitPerAccount ?? DEFAULT_LIMIT_PER_ACCOUNT;
  const maxTransactions = options.maxTransactions ?? DEFAULT_MAX_TRANSACTIONS;
  const commitment = options.commitment ?? "confirmed";
  const includeFailed = options.includeFailed ?? false;

  const issues: HistoryIssue[] = [];
  const signaturesByAccount = new Map<string, Map<string, number | null>>();

  for (const account of accounts) {
    const key = account.toBase58();
    let entries;
    try {
      entries = await connection.getSignaturesForAddress(account, { limit });
    } catch (error) {
      issues.push({
        reason: "signature-lookup-failed",
        account: key,
        detail: error instanceof Error ? error.message : String(error),
      });
      continue;
    }
    for (const entry of entries) {
      const seen = signaturesByAccount.get(entry.signature) ?? new Map();
      if (!seen.has(key)) seen.set(key, entry.slot ?? null);
      signaturesByAccount.set(entry.signature, seen);
    }
  }

  const signatures = [...signaturesByAccount.keys()].slice(0, maxTransactions);
  const events: AuditedEvent[] = [];
  const transactions: AuditedTransaction[] = [];

  for (const signature of signatures) {
    const reportingAccounts = [...(signaturesByAccount.get(signature) ?? new Map()).keys()];

    let transaction;
    try {
      transaction = await connection.getTransaction(signature, {
        commitment,
        maxSupportedTransactionVersion: 0,
      });
    } catch (error) {
      issues.push({
        reason: "transaction-unavailable",
        signature,
        detail: error instanceof Error ? error.message : String(error),
      });
      continue;
    }
    if (!transaction) {
      issues.push({
        reason: "transaction-unavailable",
        signature,
        detail: `no transaction at commitment ${commitment}`,
      });
      continue;
    }

    const meta = transaction.meta ?? null;
    if (!meta) {
      issues.push({ reason: "missing-meta", signature });
      continue;
    }

    const failed = meta.err !== null && meta.err !== undefined;
    const blockTime = transaction.blockTime ?? null;

    if (failed && !includeFailed) {
      issues.push({
        reason: "failed-transaction",
        signature,
        detail:
          meta.err instanceof Error ? meta.err.message : JSON.stringify(meta.err ?? null),
      });
      continue;
    }

    const decoded = await decodeEventLogs(meta.logMessages ?? []);
    for (const issue of decoded.issues) {
      issues.push({ reason: "malformed-log", signature, issue });
    }
    for (const event of decoded.events) {
      events.push({
        ...event,
        signature,
        slot: transaction.slot,
        blockTime,
        accounts: reportingAccounts,
      });
    }
    transactions.push({
      signature,
      slot: transaction.slot,
      blockTime,
      failed,
      accounts: reportingAccounts,
      eventNames: decoded.events.map((event) => event.name),
    });
  }

  return { events, transactions, issues };
}

/** Filter helper for a UI: only the rows of these event names survive. */
export function eventsNamed(
  events: readonly AuditedEvent[],
  names: readonly DecodedFiapactEvent["name"][],
): AuditedEvent[] {
  const wanted = new Set<string>(names);
  return events.filter((event) => wanted.has(event.name));
}

/** Filter helper: every event that mentions one of these accounts. */
export function eventsForAccounts(
  events: readonly AuditedEvent[],
  accounts: readonly PublicKey[],
): AuditedEvent[] {
  const wanted = new Set(accounts.map((account) => account.toBase58()));
  return events.filter((event) => event.accounts.some((entry) => wanted.has(entry)));
}

/** Every event name this module can produce, re-exported for UI selections. */
export const AUDIT_EVENT_NAMES = FIAPACT_EVENT_NAMES;
