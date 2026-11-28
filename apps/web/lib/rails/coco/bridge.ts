/**
 * Transport-agnostic edge-rail probe (spec 008 §5, §11 layer 2).
 *
 * The MVP has no second product surface: everything happens inside Fiapact's own
 * web app. A real integration may later be a client object injected by a mobile
 * container, a web SDK the page loads itself, a momentary confirmation dialog, or
 * a backend API call. This module therefore reports a **transport**, not an app
 * identity, and it never assumes any particular container.
 *
 * Outside a container there is no transport, and that is a normal answer
 * (`no_bridge`) rather than an exception: nothing here throws, regardless of what
 * the global scope contains. Simulated mode never needs a transport at all, so
 * the rail works in an ordinary desktop browser, in CI, and in a server render.
 *
 * This module imports no package, because no client package is pinned yet
 * (spec 008 §12 G-2). The probe checks *capability*: does the scope expose an
 * object with the two payout methods the rail would need? A rename after GO
 * touches `TRANSPORT_CANDIDATES` and nothing else.
 *
 * It also never listens to raw `message` events: an untrusted message must never
 * be able to declare a payment confirmed (spec 008 §9).
 */

import {
  PILOT_IMPLEMENTED_TRANSPORTS,
  type CocoBridgeStatus,
  type CocoRailMode,
  type CocoRailTransport,
} from "./types";

/**
 * Where a real client object could appear, and which transport that would mean.
 * Two containers are plausible and neither is assumed.
 */
export const TRANSPORT_CANDIDATES: readonly {
  transport: CocoRailTransport;
  globals: readonly string[];
}[] = [
  { transport: "webview-bridge", globals: ["CocoWallet", "cocoWallet", "cocoMiniApp"] },
  { transport: "web-sdk", globals: ["FiapactCoco", "fiapactCoco", "cocoWebSdk"] },
];

/** Methods a transport client needs before the rail will call it "available". */
export const BRIDGE_REQUIRED_METHODS = ["requestPagoMovilPayout", "recordTransaction"] as const;

/**
 * Transports that exist in the type space but are not wired in the pilot:
 * `popup` (a momentary dialog inside Fiapact, allowed later only if a live
 * integration needs it) and `backend-api` (a server-to-server call, which needs
 * a licensed partner first). Neither is ever reported as available here.
 */
export const DECLARED_ONLY_TRANSPORTS: readonly CocoRailTransport[] = ["popup", "backend-api"];

export type CocoBridgeDiagnostic =
  | "mode_off"
  | "no_global_scope"
  | "no_transport_object"
  | "incomplete_transport_object"
  | "transport_ready";

export type EdgeTransportProbe = {
  status: CocoBridgeStatus;
  /** Which transport answered, or `none`. */
  transport: CocoRailTransport;
  /** Non-PII, safe to log or render in a developer footnote. */
  detail: CocoBridgeDiagnostic;
  /** Global that answered, if any. A name, never a value. */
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
 * Probe the scope once and report status, transport and reason. Every access is
 * wrapped: a hostile getter must not take the page down.
 */
export function probeEdgeTransport(options: ProbeOptions = {}): EdgeTransportProbe {
  const none = (status: CocoBridgeStatus, detail: CocoBridgeDiagnostic): EdgeTransportProbe => ({
    status,
    transport: "none",
    detail,
    matchedGlobal: null,
  });

  if (options.mode === "off") return none("disabled", "mode_off");

  let scope: unknown;
  try {
    scope = resolveScope(options.scope);
  } catch {
    return none("no_bridge", "no_global_scope");
  }

  const record = asRecord(scope);
  if (!record) return none("no_bridge", "no_global_scope");

  let sawCandidate = false;
  for (const candidate of TRANSPORT_CANDIDATES) {
    for (const globalName of candidate.globals) {
      let value: unknown;
      try {
        value = record[globalName];
      } catch {
        continue;
      }
      if (value === undefined) continue;
      sawCandidate = true;
      try {
        if (hasBridgeMethods(value)) {
          return {
            status: "available",
            transport: candidate.transport,
            detail: "transport_ready",
            matchedGlobal: globalName,
          };
        }
      } catch {
        // An object whose methods throw on property access is not a usable client.
        continue;
      }
    }
  }

  return none("no_bridge", sawCandidate ? "incomplete_transport_object" : "no_transport_object");
}

export type CocoBridgeProbe = {
  status: CocoBridgeStatus;
  detail: CocoBridgeDiagnostic;
  matchedGlobal: string | null;
  transport: CocoRailTransport;
};

/** Backwards-compatible shape for callers that only branch on the status. */
export function probeCocoBridge(options: ProbeOptions = {}): CocoBridgeProbe {
  return probeEdgeTransport(options);
}

/** Convenience for a component that only needs the status. */
export function detectCocoBridge(options: ProbeOptions = {}): CocoBridgeStatus {
  return probeEdgeTransport(options).status;
}

/**
 * True only for a transport this build can actually probe. `popup` and
 * `backend-api` are declared so a future integration has a name to reach for,
 * and false here so nobody wires one by accident in the pilot.
 */
export function isImplementedPilotTransport(transport: CocoRailTransport): boolean {
  return (PILOT_IMPLEMENTED_TRANSPORTS as readonly string[]).includes(transport);
}
