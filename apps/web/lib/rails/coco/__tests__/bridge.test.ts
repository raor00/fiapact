import assert from "node:assert/strict";
import test from "node:test";

import {
  BRIDGE_REQUIRED_METHODS,
  DECLARED_ONLY_TRANSPORTS,
  detectCocoBridge,
  isImplementedPilotTransport,
  probeCocoBridge,
  probeEdgeTransport,
  TRANSPORT_CANDIDATES,
} from "../bridge";
import { COCO_RAIL_TRANSPORTS, PILOT_IMPLEMENTED_TRANSPORTS } from "../types";

function fakeClient(): Record<string, unknown> {
  const client: Record<string, unknown> = {};
  for (const method of BRIDGE_REQUIRED_METHODS) client[method] = () => undefined;
  return client;
}

const WEBVIEW_GLOBAL = TRANSPORT_CANDIDATES[0]?.globals[0] as string;
const WEBSDK_GLOBAL = TRANSPORT_CANDIDATES[1]?.globals[0] as string;

test("outside a browser the answer is no_bridge and nothing throws", () => {
  // Node has no `window`: this is the server render, the CI run and the desk.
  assert.equal(typeof (globalThis as { window?: unknown }).window, "undefined");
  assert.equal(detectCocoBridge(), "no_bridge");
  assert.deepEqual(probeEdgeTransport(), {
    status: "no_bridge",
    transport: "none",
    detail: "no_global_scope",
    matchedGlobal: null,
  });
});

test("a browser with no edge client is a plain no_bridge", () => {
  for (const scope of [{}, { location: {} }, { ReactNativeWebView: {} }, null, 0, "window"]) {
    const probe = probeEdgeTransport({ scope });
    assert.equal(probe.status, "no_bridge", `${JSON.stringify(scope)} must report no_bridge`);
    assert.equal(probe.transport, "none");
    assert.equal(probe.matchedGlobal, null);
  }
  assert.equal(probeEdgeTransport({ scope: {} }).detail, "no_transport_object");
});

test("an injected container client is reported as a webview bridge", () => {
  const probe = probeEdgeTransport({ scope: { [WEBVIEW_GLOBAL]: fakeClient() } });
  assert.equal(probe.status, "available");
  assert.equal(probe.transport, "webview-bridge");
  assert.equal(probe.detail, "transport_ready");
  assert.equal(probe.matchedGlobal, WEBVIEW_GLOBAL);
});

test("a web SDK loaded by the page itself is a different transport, not a copy", () => {
  const probe = probeEdgeTransport({ scope: { [WEBSDK_GLOBAL]: fakeClient() } });
  assert.equal(probe.status, "available");
  assert.equal(probe.transport, "web-sdk");
  assert.equal(probe.matchedGlobal, WEBSDK_GLOBAL);

  // Every declared candidate name is recognized under its own transport.
  for (const candidate of TRANSPORT_CANDIDATES) {
    for (const name of candidate.globals) {
      assert.equal(
        detectCocoBridge({ scope: { [name]: fakeClient() } }),
        "available",
        `${name} must be detected`,
      );
      assert.equal(probeEdgeTransport({ scope: { [name]: fakeClient() } }).transport, candidate.transport);
    }
  }
});

test("a client missing a method is incomplete, not available", () => {
  for (const missing of BRIDGE_REQUIRED_METHODS) {
    const partial = fakeClient();
    delete partial[missing];
    const probe = probeEdgeTransport({ scope: { [WEBVIEW_GLOBAL]: partial } });
    assert.equal(probe.status, "no_bridge", `missing ${missing} must not count as a client`);
    assert.equal(probe.detail, "incomplete_transport_object");
  }
  assert.equal(
    probeEdgeTransport({ scope: { [WEBVIEW_GLOBAL]: "yes" } }).detail,
    "incomplete_transport_object",
  );
});

test("popup and backend transports are declared but never detected in the pilot", () => {
  for (const transport of DECLARED_ONLY_TRANSPORTS) {
    assert.equal(COCO_RAIL_TRANSPORTS.includes(transport), true);
    assert.equal(isImplementedPilotTransport(transport), false);
  }
  for (const transport of PILOT_IMPLEMENTED_TRANSPORTS) {
    assert.equal(isImplementedPilotTransport(transport), true);
  }
  assert.equal(isImplementedPilotTransport("none"), false);

  // A page that can open a dialog is not therefore a usable rail: the probe never
  // reports a popup transport, so no code can wire a momentary dialog by accident.
  const popupCapable = { open: () => null, closed: false };
  const probe = probeEdgeTransport({ scope: popupCapable });
  assert.equal(probe.status, "no_bridge");
  assert.equal(probe.transport, "none");
});

test("off mode reports disabled without touching the scope", () => {
  const probe = probeEdgeTransport({
    mode: "off",
    scope: {
      [WEBVIEW_GLOBAL]: {
        requestPagoMovilPayout: () => {
          throw new Error("must not be read");
        },
        recordTransaction: () => undefined,
      },
    },
  });
  assert.equal(probe.status, "disabled");
  assert.equal(probe.detail, "mode_off");
  assert.equal(probe.transport, "none");
});

test("a hostile scope cannot crash the probe", () => {
  const trapped = {
    get requestPagoMovilPayout(): never {
      throw new Error("boom");
    },
    recordTransaction: () => undefined,
  };
  const trappedProbe = probeEdgeTransport({ scope: { [WEBVIEW_GLOBAL]: trapped } });
  assert.equal(trappedProbe.status, "no_bridge");
  assert.equal(trappedProbe.detail, "incomplete_transport_object");

  const explosive = new Proxy(
    {},
    {
      get() {
        throw new Error("getter exploded");
      },
    },
  );
  assert.equal(detectCocoBridge({ scope: explosive }), "no_bridge");
});

test("the legacy probe shape still answers status and detail", () => {
  const probe = probeCocoBridge({ scope: { [WEBVIEW_GLOBAL]: fakeClient() } });
  assert.equal(probe.status, "available");
  assert.equal(probe.detail, "transport_ready");
  assert.equal(probe.matchedGlobal, WEBVIEW_GLOBAL);
  assert.equal(probe.transport, "webview-bridge");
});

test("the probe never listens to window messages", async () => {
  // A designed guard, not an incidental one: an untrusted message must never be
  // able to declare a payment confirmed (spec 008 §9).
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("../bridge.ts", import.meta.url), "utf8");
  assert.equal(source.includes("addEventListener"), false);
  assert.equal(source.includes('"message"'), false);
});
