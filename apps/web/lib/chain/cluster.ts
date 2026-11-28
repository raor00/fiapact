/**
 * Cluster configuration for the demo app.
 *
 * Only `localnet` and `devnet` are representable. An unknown or mainnet value
 * never reaches a link or an RPC call: it falls back to localnet and reports a
 * configuration warning the UI can surface (AGENTS.md Rule 1).
 */

import type { ClusterInfo, ClusterName } from "./types";

export const DEFAULT_PROGRAM_ID = "2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G";
export const DEFAULT_LOCALNET_RPC = "http://127.0.0.1:8899";
export const DEFAULT_DEVNET_RPC = "https://api.devnet.solana.com";

/**
 * `fixture` keeps every screen on labelled demo data. `live` is the switch the
 * team flips at the explicit dependency-pin GO, once the SDK reads/writes and
 * the program instructions exist. See lib/chain/adapter.ts.
 */
export type AppMode = "fixture" | "live";

export type AppConfig = ClusterInfo & {
  mode: AppMode;
  usdcMint: string;
  warnings: string[];
};

export function readConfig(env: Record<string, string | undefined>): AppConfig {
  const warnings: string[] = [];

  const rawCluster = (env.NEXT_PUBLIC_SOLANA_CLUSTER ?? "localnet").trim().toLowerCase();
  let cluster: ClusterName = "localnet";
  if (rawCluster === "localnet" || rawCluster === "devnet") {
    cluster = rawCluster;
  } else {
    warnings.push(
      `NEXT_PUBLIC_SOLANA_CLUSTER="${rawCluster}" is not allowed; this app only runs on localnet or devnet. Falling back to localnet.`,
    );
  }

  const defaultRpc = cluster === "devnet" ? DEFAULT_DEVNET_RPC : DEFAULT_LOCALNET_RPC;
  const rpcUrl = (env.NEXT_PUBLIC_SOLANA_RPC_URL ?? defaultRpc).trim() || defaultRpc;

  if (/mainnet/i.test(rpcUrl)) {
    warnings.push("The configured RPC mentions mainnet and was ignored; using the localnet endpoint.");
  }

  const programId = (env.NEXT_PUBLIC_FIAPACT_PROGRAM_ID ?? DEFAULT_PROGRAM_ID).trim();

  const rawMode = (env.NEXT_PUBLIC_FIAPACT_MODE ?? "fixture").trim().toLowerCase();
  const mode: AppMode = rawMode === "live" ? "live" : "fixture";
  if (rawMode !== "fixture" && rawMode !== "live") {
    warnings.push(`NEXT_PUBLIC_FIAPACT_MODE="${rawMode}" is unknown; using fixture mode.`);
  }

  // Public devnet USDC mint is a public address, never a secret. The value is
  // left blank until the dependency-pin GO pins it (spec 003 §6 #4).
  const usdcMint = (env.NEXT_PUBLIC_USDC_MINT ?? "").trim();
  if (!usdcMint) {
    warnings.push("NEXT_PUBLIC_USDC_MINT is not set; test balances are shown as fixture data only.");
  }

  return {
    cluster,
    rpcUrl: /mainnet/i.test(rpcUrl) ? defaultRpc : rpcUrl,
    programId,
    mode,
    usdcMint,
    warnings,
  };
}

let cached: AppConfig | null = null;

/**
 * Environment access that stays safe when Next has not been installed yet:
 * the fixture-only source tree never reads a runtime API that does not exist,
 * and it does not depend on the `process` global's type declaration.
 */
export function getConfig(): AppConfig {
  if (cached) return cached;
  const runtime = globalThis as unknown as {
    process?: { env?: Record<string, string | undefined> };
  };
  const env = runtime.process?.env ?? {};
  cached = readConfig(env);
  return cached;
}
