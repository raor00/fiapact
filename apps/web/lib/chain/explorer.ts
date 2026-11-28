/**
 * Cluster-aware Solana Explorer links (spec 004 §1 resolution #2).
 *
 * On localnet the explorer needs `?cluster=custom&customUrl=<rpc>` because the
 * hardcoded `?cluster=devnet` form 404s against a local validator. On devnet
 * the plain `?cluster=devnet` form is correct.
 */

import { DEFAULT_DEVNET_RPC, DEFAULT_LOCALNET_RPC } from "./cluster";
import type { ClusterName } from "./types";

const EXPLORER_BASE = "https://explorer.solana.com";

export type ExplorerTarget = "tx" | "address" | "block";

function clusterQuery(cluster: ClusterName, rpcUrl: string): string {
  if (cluster === "localnet") {
    const rpc = rpcUrl || DEFAULT_LOCALNET_RPC;
    return `cluster=custom&customUrl=${encodeURIComponent(rpc)}`;
  }
  return `cluster=devnet`;
}

export function explorerUrl(
  target: ExplorerTarget,
  value: string,
  cluster: ClusterName,
  rpcUrl: string,
): string {
  const safeValue = encodeURIComponent(value);
  return `${EXPLORER_BASE}/${target}/${safeValue}?${clusterQuery(cluster, rpcUrl)}`;
}

export function explorerTxUrl(signature: string, cluster: ClusterName, rpcUrl: string): string {
  return explorerUrl("tx", signature, cluster, rpcUrl);
}

export function explorerAddressUrl(address: string, cluster: ClusterName, rpcUrl: string): string {
  return explorerUrl("address", address, cluster, rpcUrl);
}

/** Human label for the cluster badge: `localnet @ http://127.0.0.1:8899`. */
export function clusterLabel(cluster: ClusterName, rpcUrl: string): string {
  const rpc = rpcUrl || (cluster === "devnet" ? DEFAULT_DEVNET_RPC : DEFAULT_LOCALNET_RPC);
  return `${cluster} @ ${rpc}`;
}

/**
 * Localnet links open the explorer against the local validator, which only
 * resolves while the validator is running. The audit page shows this note so a
 * judge never mistakes a failing explorer tab for a missing transaction.
 */
export function explorerCaveat(cluster: ClusterName): string | null {
  return cluster === "localnet"
    ? "El enlace abre el explorador contra tu validador local: solo responde con `solana-test-validator` corriendo."
    : null;
}
