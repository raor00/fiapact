/**
 * Adapter selection. The UI imports `getChainAdapter` from here and nothing else;
 * every type, the fixture adapter and the instruction mapping live in
 * `adapter-core.ts` so the live adapter can depend on them without a cycle.
 *
 * Mode comes from `NEXT_PUBLIC_FIAPACT_MODE` (default `fixture`). Live mode never
 * substitutes fixture data silently: every fallback is recorded in the provenance
 * log and rendered by the provenance bar.
 */

import { getConfig } from "./cluster";
import { DEMO_DISCLOSURE, FixtureAdapter, LocalnetAdapter, type ChainAdapter } from "./adapter-core";
import { LiveAdapter } from "./live/live-adapter";

export * from "./adapter-core";

let adapter: ChainAdapter | null = null;

export function getChainAdapter(): ChainAdapter {
  if (adapter) return adapter;
  const config = getConfig();
  if (config.mode !== "live") {
    adapter = new FixtureAdapter();
  } else if (config.warnings.some((warning) => /RPC mentions mainnet/i.test(warning))) {
    adapter = new LocalnetAdapter();
  } else {
    adapter = new LiveAdapter();
  }
  return adapter;
}

/** Test hook: drop the memoized adapter so a new mode is picked up. */
export function resetChainAdapterForTests(): void {
  adapter = null;
}

export { DEMO_DISCLOSURE };
