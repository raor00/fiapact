/**
 * RPC access for the live seam.
 *
 * Two hard rules are enforced here, not in the screens:
 *  1. Server-side only. Reads run inside server components / route handlers, so
 *     the browser never gets an RPC endpoint and never needs `@solana/web3.js`
 *     in its bundle.
 *  2. Devnet or localnet only. A mainnet endpoint is refused before a
 *     `Connection` is even created (AGENTS.md Rule 1).
 *
 * `@solana/web3.js` is loaded lazily through a dynamic import: the fixture path
 * never touches it, and the dependency-pin GO must add it to
 * `apps/web/package.json` before live mode is switched on (README §"Before the
 * dependency-pin GO"). No version is invented here.
 */

import { getConfig } from "../cluster";

export type Web3Module = typeof import("@solana/web3.js");

export class RpcUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RpcUnavailableError";
  }
}

let web3: Promise<Web3Module> | null = null;

/** Load `@solana/web3.js` once per server process. */
export function loadWeb3(): Promise<Web3Module> {
  if (!web3) {
    web3 = import("@solana/web3.js").catch((cause: unknown) => {
      web3 = null;
      throw new RpcUnavailableError(
        `@solana/web3.js is not resolvable from apps/web: ${
          cause instanceof Error ? cause.message : String(cause)
        }. Add it to apps/web/package.json at the dependency-pin GO.`,
      );
    });
  }
  return web3;
}

export type RpcTarget = {
  rpcUrl: string;
  cluster: "localnet" | "devnet";
  programId: string;
};

export function rpcTarget(): RpcTarget {
  const config = getConfig();
  if (/mainnet/i.test(config.rpcUrl)) {
    throw new RpcUnavailableError("Refusing a mainnet RPC endpoint: this app is devnet/localnet only.");
  }
  return { rpcUrl: config.rpcUrl, cluster: config.cluster, programId: config.programId };
}

type ConnectionLike = {
  getSignaturesForAddress: (address: unknown, options?: unknown) => Promise<unknown[]>;
};

let connection: ConnectionLike | null = null;

/** Memoized `Connection` for the configured cluster. */
export async function getConnection(): Promise<ConnectionLike> {
  if (connection) return connection;
  const [{ Connection, PublicKey }, target] = await Promise.all([loadWeb3(), rpcTarget()]);
  const instance = new Connection(target.rpcUrl, { commitment: "confirmed" });
  // Touch the target so an invalid program id fails here, not mid-scan.
  new PublicKey(target.programId);
  connection = instance as unknown as ConnectionLike;
  return connection;
}

export async function getProgramKey(): Promise<import("@solana/web3.js").PublicKey> {
  const [{ PublicKey }, target] = await Promise.all([loadWeb3(), rpcTarget()]);
  return new PublicKey(target.programId);
}

/**
 * How many program signatures one scan walks, and how many of those it expands
 * into full transactions. Bounded on purpose: the audit page promises "no
 * indexer", so it must stay a bounded read, and the page states the bound.
 */
export const SCAN_LIMITS = {
  signatures: 200,
  transactions: 80,
  concurrency: 6,
} as const;

export function resetRpcForTests(): void {
  connection = null;
  web3 = null;
}
