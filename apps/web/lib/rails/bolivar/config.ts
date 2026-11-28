/**
 * Fail-closed configuration for the bolívar payout rail (spec 014 §3).
 *
 * Three locks, in this order, and each one downgrades instead of throwing:
 *
 *  1. **Host.** Only the documented sandbox host is reachable. The provider
 *     publishes `qa.bolivarconnect.com` for the test environment
 *     (<https://bolivarconnect.com/docs/empezar/entorno-de-pruebas/>: "En QA
 *     (https://qa.bolivarconnect.com)"), and every base URL is `…/v1`. Any other
 *     host — a production one, a typo, a bare domain — is refused and reported,
 *     never silently used (AGENTS.md Rule 1: no real money).
 *  2. **Key.** Modes are decided by the key prefix the provider documents
 *     (`/docs/referencia/autenticacion/`): `sk_test_…` is `mode: test` and only
 *     routes to simulated payment networks, `sk_live_…` is production. This rail
 *     accepts a sandbox key and nothing else. A missing key is not an error: it
 *     is `piloto`, the mode where the card explains itself and no request is
 *     ever made.
 *  3. **Webhook secret.** Optional for the card, mandatory to verify a delivery.
 *     Without it the webhook route answers 401 rather than trusting a body.
 *
 * The key and the secret are server-only. Nothing here is a `NEXT_PUBLIC_*`
 * variable, nothing here is ever logged, rendered or committed.
 */

import { BolivarRailError, type BolivarRailMode } from "./types";

export const BOLIVAR_API_KEY_ENV = "BOLIVAR_CONNECT_API_KEY";
export const BOLIVAR_BASE_URL_ENV = "BOLIVAR_CONNECT_BASE_URL";
export const BOLIVAR_WEBHOOK_SECRET_ENV = "BOLIVAR_CONNECT_WEBHOOK_SECRET";

/** The one host this build may talk to (documented sandbox). */
export const SANDBOX_HOST = "qa.bolivarconnect.com";

/** The documented sandbox base URL, including the API prefix every path uses. */
export const SANDBOX_BASE_URL = `https://${SANDBOX_HOST}/v1`;

/**
 * The contract version the public reference documents
 * (<https://bolivarconnect.com/docs/api/>: "Versión 2026-11-03 … prueba con el
 * header BC-Version: 2026-11-03"). Sending it keeps an account that still
 * answers the 2026-10-22 field names from breaking the flow silently.
 */
export const BC_API_VERSION = "2026-11-03";

/** Only a sandbox key may open the rail (`sk_test_…`, mode `test`). */
const SANDBOX_KEY_PATTERN = /^sk_test_/;

export type BolivarConfig = {
  /** `piloto` = no network call ever; `sandbox` = the documented QA environment. */
  mode: BolivarRailMode;
  /** Server-only API key, or null in pilot mode. Never rendered, never logged. */
  apiKey: string | null;
  /** Always the sandbox base URL; a refused value is replaced, not honoured. */
  baseUrl: string;
  /** Server-only webhook signing secret, or null when not configured. */
  webhookSecret: string | null;
  /** True when an environment value was refused; the screen must show it. */
  refusedRequest: boolean;
  /** Human-readable downgrade notices, safe to render. */
  warnings: string[];
};

function normalize(raw: string | undefined): string {
  return (raw ?? "").trim();
}

/**
 * Returns the base URL when it is the documented sandbox endpoint, otherwise
 * null so the caller can refuse it by name. `https` is not negotiated: the
 * provider itself refuses a webhook that is not https, and a plain-http API call
 * would put a key on the wire in the clear.
 */
export function readSandboxBaseUrl(raw: string | undefined): string | null {
  const value = normalize(raw);
  if (value === "") return SANDBOX_BASE_URL;

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  if (parsed.hostname.toLowerCase() !== SANDBOX_HOST) return null;
  // A non-default port is a different endpoint wearing the right name.
  if (parsed.port !== "" && parsed.port !== "443") return null;
  // Keep the documented `/v1` prefix; a caller that appended a path is refused.
  const path = parsed.pathname.replace(/\/+$/, "");
  if (path !== "/v1" && path !== "") return null;
  return `https://${parsed.hostname.toLowerCase()}/v1`;
}

/** Read and downgrade. Pure: it takes the environment as a value, not a global. */
export function readBolivarConfig(env: Record<string, string | undefined>): BolivarConfig {
  const warnings: string[] = [];
  let refusedRequest = false;

  const configuredBaseUrl = normalize(env[BOLIVAR_BASE_URL_ENV]);
  const resolvedBaseUrl = readSandboxBaseUrl(configuredBaseUrl);
  if (resolvedBaseUrl === null) {
    refusedRequest = true;
    warnings.push(
      `${BOLIVAR_BASE_URL_ENV} was refused: this rail only talks to the documented sandbox (${SANDBOX_BASE_URL}). The rail stays in pilot mode.`,
    );
  }

  const key = normalize(env[BOLIVAR_API_KEY_ENV]);
  let mode: BolivarRailMode = "piloto";
  let apiKey: string | null = null;

  if (key === "") {
    // Not a warning: the pilot is the expected state until Rafael adds the key.
    mode = "piloto";
  } else if (!SANDBOX_KEY_PATTERN.test(key)) {
    refusedRequest = true;
    warnings.push(
      `${BOLIVAR_API_KEY_ENV} does not start with sk_test_: only a sandbox key is accepted, so the rail stays in pilot mode.`,
    );
  } else if (resolvedBaseUrl === null) {
    // Host refused: a valid key must not resurrect the rail on its own.
    mode = "piloto";
  } else {
    mode = "sandbox";
    apiKey = key;
  }

  const webhookSecret = normalize(env[BOLIVAR_WEBHOOK_SECRET_ENV]) || null;
  if (mode === "sandbox" && webhookSecret === null) {
    warnings.push(
      `${BOLIVAR_WEBHOOK_SECRET_ENV} is not set: the webhook route will reject every delivery instead of trusting it.`,
    );
  }

  return {
    mode,
    apiKey,
    baseUrl: resolvedBaseUrl ?? SANDBOX_BASE_URL,
    webhookSecret,
    refusedRequest,
    warnings,
  };
}

/**
 * Second lock: whoever builds a config elsewhere (a snapshot, a query param, a
 * hand-written object) still cannot point this rail at another host.
 */
export function assertSandboxBaseUrl(url: string): string {
  const resolved = readSandboxBaseUrl(url);
  if (resolved === null) {
    throw new BolivarRailError(
      "HOST_NOT_SANDBOX",
      `"${url}" is not the documented sandbox base (${SANDBOX_BASE_URL})`,
    );
  }
  return resolved;
}

function readProcessEnv(): Record<string, string | undefined> {
  const scope = globalThis as { process?: { env?: Record<string, string | undefined> } };
  return scope.process?.env ?? {};
}

let cached: BolivarConfig | null = null;

/**
 * Cached config for runtime code. Tests call `readBolivarConfig` with an explicit
 * environment object, so no test depends on the process environment.
 */
export function getBolivarConfig(): BolivarConfig {
  if (cached) return cached;
  cached = readBolivarConfig(readProcessEnv());
  return cached;
}

/** Test hook: drop the memoized config. */
export function resetBolivarConfigForTests(): void {
  cached = null;
}

/** True when the key is a sandbox key, used by the route to name the mode. */
export function isSandboxKey(key: string | null): boolean {
  return key !== null && SANDBOX_KEY_PATTERN.test(key);
}
