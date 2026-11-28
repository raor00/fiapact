/**
 * SSR-safe Coco bridge detector (spec 008 §5, §11 layer 2).
 *
 * The rail must answer honestly on a desk browser, in a server render, in CI,
 * and inside the mobile app. Outside the mobile app there is no bridge, and that
 * is a normal answer (`no_bridge`) rather than an exception: nothing here throws,
 * regardless of what the global scope contains.
 *
 * This module imports no package. The mobile app's client package is not pinned
 * yet (spec 008 §12 G-2), so the probe checks *capability*: does the scope expose
 * an object with the two payout methods the rail needs? A rename after GO touches
 * `BRIDGE_CANDIDATE_GLOBALS` and nothing else.
 *
 * It also never listens to raw `message` events: an untrusted WebView message
 * must never be able to declare a payment confirmed (spec 008 §9).
 */

import type { CocoBridgeStatus, CocoRailMode } from "./types";

/** Global names the mobile app is expected to expose. Unverified until G-1/G-2. */
export const BRIDGE_CANDIDATE_GLOBALS = ["CocoWallet", "cocoWallet", "cocoMiniApp"] as const;

/** Methods the rail needs before it will call a bridge "available". */
export const BRIDGE_REQUIRED_METHODS = ["requestPagoMovilPayout", "recordTransaction"] as const;

export type CocoBridgeDiagnostic =
  | "mode_off"
  | "no_global_scope"
  | "no_bridge_object"
  | "incomplete_bridge_object"
  | "bridge_ready";

export type CocoBridgeProbe = {
  status: CocoBridgeStatus;
  /** Non-PII, safe to log or render in a developer footnote. */
  detail: CocoBridgeDiagnostic;
  /** Candidate global that answered, if any. A name, never a value. */
  matchedGlobal: string | null;
};

export type ProbeOptions = {
  /** Rail mode; `off` reports `disabled` without touching the scope. */
  mode?: CocoRailMode;
  /** Injectable scope for tests. Defaults to the real global scope. */
  scope?: unknown;
};

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord | null {
  return typeof value === "object" && value !== null ? (value as UnknownRecord) : null;
}

function hasBridgeMethods(value: unknown): boolean {
  const record = asRecord(value);
  if (!record) return false;
  return BRIDGE_REQUIRED_METHODS.every((method) => typeof record[method] === "function");
}

function resolveScope(scope: unknown): unknown {
  if (scope !== undefined) return scope;
  // `window` only exists in a browser. Reading it defensively keeps a server
  // render, a Node test and a build-time import identical to a desk browser.
  const globalScope = asRecord(globalThis);
  return globalScope?.["window"];
}

/**
 * Probe the scope once and report a status plus a reason. Every access is
 * wrapped: a hostile getter in the WebView must not take the page down.
 */
export function probeCocoBridge(options: ProbeOptions = {}): CocoBridgeProbe {
  if (options.mode === "off") {
    return { status: "disabled", detail: "mode_off", matchedGlobal: null };
  }

  let scope: unknown;
  try {
    scope = resolveScope(options.scope);
  } catch {
    return { status: "no_bridge", detail: "no_global_scope", matchedGlobal: null };
  }

  const record = asRecord(scope);
  if (!record) {
    return { status: "no_bridge", detail: "no_global_scope", matchedGlobal: null };
  }

  let sawCandidate = false;
  for (const candidateName of BRIDGE_CANDIDATE_GLOBALS) {
    let candidate: unknown;
    try {
      candidate = record[candidateName];
    } catch {
      continue;
    }
    if (candidate === undefined) continue;
    sawCandidate = true;
    try {
      if (hasBridgeMethods(candidate)) {
        return { status: "available", detail: "bridge_ready", matchedGlobal: candidateName };
      }
    } catch {
      // An object whose methods throw on property access is not a usable bridge.
      continue;
    }
  }

  return {
    status: "no_bridge",
    detail: sawCandidate ? "incomplete_bridge_object" : "no_bridge_object",
    matchedGlobal: null,
  };
}

/** Convenience for a component that only needs the status. */
export function detectCocoBridge(options: ProbeOptions = {}): CocoBridgeStatus {
  return probeCocoBridge(options).status;
}
