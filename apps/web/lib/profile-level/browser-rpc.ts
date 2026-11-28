/**
 * Browser-direct Solana JSON-RPC (spec 011 §4 C).
 *
 * The promise of the level verifier is that a judge can open DevTools and watch
 * `POST https://api.devnet.solana.com` leave *their* browser: no Next.js route,
 * no proxy, no indexer, no wallet. That means this module is the only network
 * seam, and it is deliberately tiny.
 *
 * Two hard rules live here so no screen can forget them:
 *  1. mainnet is refused before a byte is sent (AGENTS.md Rule 1);
 *  2. the read budget is bounded and politely spaced, because public devnet
 *     rate-limits exactly this pattern (429), and a dead CTA on stage is worse
 *     than a slower one.
 */

import { DEFAULT_DEVNET_RPC, DEFAULT_LOCALNET_RPC } from "../chain/cluster";
import type { ClusterName } from "../chain/types";

/** Verbatim UI copy; the only place this sentence is written. */
export const MAINNET_REFUSAL = "Solo devnet o localnet. Este piloto rechaza mainnet.";

export class RpcRefusedError extends Error {
  constructor(message: string = MAINNET_REFUSAL) {
    super(message);
    this.name = "RpcRefusedError";
  }
}

export class RpcCallError extends Error {
  readonly method: string;
  readonly status?: number;

  constructor(message: string, method: string, status?: number) {
    super(message);
    this.name = "RpcCallError";
    this.method = method;
    this.status = status;
  }
}

/** Read bounds. One scan is 25 signatures and those transactions, nothing else. */
export const READ_BUDGET = {
  signatures: 25,
  transactions: 25,
  concurrency: 3,
  /** Breathing room between two `getTransaction` calls, in ms. */
  spacingMs: 120,
  /** One retry per call, used only for HTTP 429 / rate-limit messages. */
  retries: 1,
} as const;

export function defaultRpcUrl(cluster: ClusterName): string {
  return cluster === "devnet" ? DEFAULT_DEVNET_RPC : DEFAULT_LOCALNET_RPC;
}

/**
 * Normalizes what the judge typed and refuses anything that is not http(s) or
 * that mentions mainnet. A `localnet`/`devnet` name without a scheme is not a
 * URL: it is a typo, and it must not silently become one of our defaults.
 */
export function normalizeRpcUrl(input: string): string {
  const value = input.trim();
  if (!value) throw new RpcRefusedError("El endpoint está vacío.");
  if (/mainnet/i.test(value)) throw new RpcRefusedError(MAINNET_REFUSAL);
  if (!/^https?:\/\//i.test(value)) {
    throw new RpcRefusedError("El endpoint debe empezar con http:// o https://.");
  }
  return value.replace(/\/+$/, "");
}

export function isRateLimited(message: string, status?: number): boolean {
  if (status === 429) return true;
  return /too many requests|rate.?limit|429/i.test(message);
}

type RpcEnvelope<T> = {
  jsonrpc?: string;
  id?: number;
  result?: T;
  error?: { code?: number; message?: string };
};

let requestId = 0;

/**
 * One JSON-RPC call. Throws `RpcRefusedError` for mainnet and `RpcCallError` for
 * everything else, so the caller can print the exact reason instead of a
 * generic failure.
 */
export async function rpcCall<T>(
  url: string,
  method: string,
  params: unknown[],
): Promise<T> {
  const endpoint = normalizeRpcUrl(url);
  requestId += 1;
  const id = requestId;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
    });
  } catch (cause) {
    throw new RpcCallError(
      `No se pudo conectar con ${endpoint}: ${cause instanceof Error ? cause.message : String(cause)}`,
      method,
    );
  }

  if (!response.ok) {
    throw new RpcCallError(
      `El RPC respondió HTTP ${response.status} en ${method}.`,
      method,
      response.status,
    );
  }

  let payload: RpcEnvelope<T>;
  try {
    payload = (await response.json()) as RpcEnvelope<T>;
  } catch (cause) {
    throw new RpcCallError(
      `El RPC no devolvió JSON en ${method}: ${cause instanceof Error ? cause.message : String(cause)}`,
      method,
      response.status,
    );
  }

  if (payload.error) {
    throw new RpcCallError(
      payload.error.message ?? `El RPC devolvió un error en ${method}.`,
      method,
      response.status,
    );
  }
  if (payload.result === undefined) {
    throw new RpcCallError(`El RPC no devolvió resultado en ${method}.`, method, response.status);
  }
  return payload.result;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/** One retry, only for a rate limit: retrying a real failure wastes the budget. */
export async function rpcCallWithRetry<T>(
  url: string,
  method: string,
  params: unknown[],
): Promise<T> {
  try {
    return await rpcCall<T>(url, method, params);
  } catch (cause) {
    if (!(cause instanceof RpcCallError) || !isRateLimited(cause.message, cause.status)) {
      throw cause;
    }
    await sleep(400);
    return rpcCall<T>(url, method, params);
  }
}

/**
 * Bounded concurrent map. At most `concurrency` tasks are in flight and each new
 * task starts `spacingMs` after the previous one, which keeps a public endpoint
 * from seeing a burst while still finishing the scan in a couple of seconds.
 */
export async function mapBounded<T, R>(
  items: readonly T[],
  run: (item: T, index: number) => Promise<R>,
  options: { concurrency?: number; spacingMs?: number } = {},
): Promise<R[]> {
  const concurrency = Math.max(1, options.concurrency ?? READ_BUDGET.concurrency);
  const spacing = Math.max(0, options.spacingMs ?? READ_BUDGET.spacingMs);
  const results = new Array<R>(items.length);
  let cursor = 0;

  async function worker(): Promise<void> {
    for (;;) {
      const index = cursor;
      cursor += 1;
      if (index >= items.length) return;
      if (spacing > 0 && index >= concurrency) await sleep(spacing);
      results[index] = await run(items[index], index);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}
