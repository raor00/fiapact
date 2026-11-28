/**
 * Fail-closed rail configuration (spec 008 §3.1 #3).
 *
 * Same shape as `lib/chain/cluster.ts`: an unknown environment value never
 * reaches a call site, it is downgraded and reported in `warnings` so the UI can
 * surface it. `readCocoConfig({ NEXT_PUBLIC_COCO_RAIL_MODE: "live" })` answers
 * `"simulated"` — the pilot has no live path to switch on, and turning one on
 * needs Rafael's explicit GO plus a release change (spec 008 §12 G-5).
 *
 * The 4-digit receiving-entity code is called `institutionCode` everywhere
 * because the copy gate forbids the finance vocabulary it replaced; that word
 * appears in no identifier, comment, or string of this app.
 */

import { COCO_RAIL_MODES, CocoRailError, isCocoRailMode, type CocoRailMode } from "./types";

export const COCO_RAIL_MODE_ENV = "NEXT_PUBLIC_COCO_RAIL_MODE";
export const COCO_BENEFICIARY_HASH_SALT_ENV = "COCO_BENEFICIARY_HASH_SALT";

/** Absent or empty means "simulated": the pilot default never needs a flag. */
export const PILOT_DEFAULT_MODE: CocoRailMode = "simulated";

/**
 * Clearly-marked placeholder salt for the pilot. A salt only slows down a
 * dictionary attack on a hashed identifier, so a shared placeholder is honest
 * inside a labelled demo and unacceptable for anything else: the config warns
 * whenever this value is in use.
 */
export const PILOT_PLACEHOLDER_SALT = "fiapact-pilot-placeholder-salt-not-a-secret";

/** Values that mean "real money" and are therefore never representable. */
const LIVE_REQUEST_PATTERN = /^(live|live-mainnet|mainnet|mainnet-beta|polygon|production|prod|real)$/;

export type CocoConfig = {
  mode: CocoRailMode;
  /** True only in simulated mode; the UI must render the pilot badge when true. */
  simulated: boolean;
  /** True when the environment asked for a real-money path and was refused. */
  liveRejected: boolean;
  /** True only when `bridge-readonly` was written explicitly; it is never a default. */
  bridgeReadonlyExplicit: boolean;
  /** Salt for the beneficiary hash; never logged, never rendered. */
  beneficiaryHashSalt: string;
  /** Human-readable downgrade notices, safe to render. */
  warnings: string[];
};

function normalize(raw: string | undefined): string {
  return (raw ?? "").trim().toLowerCase();
}

/** Read and downgrade. Pure: it takes the environment as a value, not a global. */
export function readCocoConfig(env: Record<string, string | undefined>): CocoConfig {
  const warnings: string[] = [];
  const raw = normalize(env[COCO_RAIL_MODE_ENV]);

  let mode: CocoRailMode = PILOT_DEFAULT_MODE;
  let liveRejected = false;
  let bridgeReadonlyExplicit = false;

  if (raw === "" || raw === "simulated") {
    mode = "simulated";
  } else if (raw === "off") {
    mode = "off";
  } else if (raw === "bridge-readonly") {
    // Explicit only: the read-only probe exists for the post-GO device check and
    // never moves value, so it cannot be reached by typo or by default.
    mode = "bridge-readonly";
    bridgeReadonlyExplicit = true;
  } else if (LIVE_REQUEST_PATTERN.test(raw)) {
    liveRejected = true;
    warnings.push(
      `${COCO_RAIL_MODE_ENV}="${raw}" requests a real-money path. This pilot has no live path: the rail stays in simulated mode.`,
    );
  } else if (/live|mainnet|polygon/.test(raw)) {
    liveRejected = true;
    warnings.push(
      `${COCO_RAIL_MODE_ENV}="${raw}" looks like a real-money path. This pilot has no live path: the rail stays in simulated mode.`,
    );
  } else {
    warnings.push(
      `${COCO_RAIL_MODE_ENV}="${raw}" is not one of ${COCO_RAIL_MODES.join(" | ")}; using simulated mode.`,
    );
  }

  const configuredSalt = (env[COCO_BENEFICIARY_HASH_SALT_ENV] ?? "").trim();
  const beneficiaryHashSalt = configuredSalt || PILOT_PLACEHOLDER_SALT;
  if (!configuredSalt) {
    warnings.push(
      `${COCO_BENEFICIARY_HASH_SALT_ENV} is not set; the pilot placeholder salt is in use and must be replaced before any non-simulated run.`,
    );
  }

  return {
    mode,
    simulated: mode === "simulated",
    liveRejected,
    bridgeReadonlyExplicit,
    beneficiaryHashSalt,
    warnings,
  };
}

/**
 * Second lock: a caller that produced a mode string from somewhere else (an
 * older snapshot, a query param, a hand-written object) still cannot open a live
 * rail. Anything outside the pilot union fails closed with a typed error.
 */
export function assertPilotRailMode(mode: string): CocoRailMode {
  if (!isCocoRailMode(mode)) {
    throw new CocoRailError(
      "MAINNET_BLOCKED_IN_PILOT",
      `rail mode "${mode}" is not representable in this pilot build`,
    );
  }
  return mode;
}

function readProcessEnv(): Record<string, string | undefined> {
  const scope = globalThis as { process?: { env?: Record<string, string | undefined> } };
  return scope.process?.env ?? {};
}

let cached: CocoConfig | null = null;

/**
 * Cached config for runtime code. Tests use `readCocoConfig` with an explicit
 * environment object instead, so no test depends on the process environment.
 */
export function getCocoConfig(): CocoConfig {
  if (cached) return cached;
  cached = readCocoConfig(readProcessEnv());
  return cached;
}

/** Test hook: drop the memoized config. */
export function resetCocoConfigForTests(): void {
  cached = null;
}
