/**
 * Cluster guard: localnet and devnet only.
 *
 * The agent runs on a devnet-only delegate key (spec 003 §11.1), so a mainnet
 * endpoint is a defect, not a configuration choice. This check belongs next to
 * the transport because that is where a URL becomes a connection.
 *
 * It is a pure string check so it can be tested without a network, and it is
 * intentionally conservative: anything that looks like mainnet is refused.
 */

export type ClusterKind = "localnet" | "devnet" | "custom";

const MAINNET_MARKERS = ["mainnet", "api.mainnet", "mainnet-beta"];

export class ClusterNotAllowedError extends Error {
  readonly url: string;

  constructor(url: string) {
    super(
      `refusing cluster "${url}": the restock agent is devnet/localnet only ` +
        "(spec 003 §11.1). Mainnet is never a fallback.",
    );
    this.name = "ClusterNotAllowedError";
    this.url = url;
  }
}

/** Throws for mainnet, accepts localnet/devnet/custom gateways. */
export function assertSupportedCluster(url: string): ClusterKind {
  const lowered = url.toLowerCase();
  for (const marker of MAINNET_MARKERS) {
    if (lowered.includes(marker)) throw new ClusterNotAllowedError(url);
  }
  if (lowered.includes("127.0.0.1") || lowered.includes("localhost")) return "localnet";
  if (lowered.includes("devnet")) return "devnet";
  return "custom";
}
