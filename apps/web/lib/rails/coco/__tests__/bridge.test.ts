import assert from "node:assert/strict";
import test from "node:test";

import {
  BRIDGE_CANDIDATE_GLOBALS,
  BRIDGE_REQUIRED_METHODS,
  detectCocoBridge,
  probeCocoBridge,
} from "../bridge";

function fakeBridge(): Record<string, unknown> {
  const bridge: Record<string, unknown> = {};
  for (const method of BRIDGE_REQUIRED_METHODS) bridge[method] = () => undefined;
  return bridge;
}

test("outside a browser the answer is no_bridge and nothing throws", () => {
  // Node has no `window`: this is the server render, the CI run and the desk.
  assert.equal(typeof (globalThis as { window?: unknown }).window, "undefined");
  assert.equal(detectCocoBridge(), "no_bridge");
  assert.deepEqual(probeCocoBridge(), {
    status: "no_bridge",
    detail: "no_global_scope",
    matchedGlobal: null,
  });
});

test("a browser without the mobile app is a plain no_bridge", () => {
  for (const scope of [{}, { location: {} }, { ReactNativeWebView: {} }, null, 0, "window"]) {
    const probe = probeCocoBridge({ scope });
    assert.equal(probe.status, "no_bridge", `${JSON.stringify(scope)} must report no_bridge`);
    assert.equal(probe.matchedGlobal, null);
  }
  assert.equal(probeCocoBridge({ scope: {} }).detail, "no_bridge_object");
});

test("a candidate with the two payout methods is available", () => {
  const probe = probeCocoBridge({ scope: { [BRIDGE_CANDIDATE_GLOBALS[0]]: fakeBridge() } });
  assert.equal(probe.status, "available");
  assert.equal(probe.detail, "bridge_ready");
  assert.equal(probe.matchedGlobal, BRIDGE_CANDIDATE_GLOBALS[0]);

  // A renamed global still counts: the probe checks capability, not the name.
  for (const name of BRIDGE_CANDIDATE_GLOBALS) {
    assert.equal(detectCocoBridge({ scope: { [name]: fakeBridge() } }), "available");
  }
});

test("a candidate missing a method is incomplete, not available", () => {
  for (const missing of BRIDGE_REQUIRED_METHODS) {
    const partial = fakeBridge();
    delete partial[missing];
    const probe = probeCocoBridge({ scope: { [BRIDGE_CANDIDATE_GLOBALS[0]]: partial } });
    assert.equal(probe.status, "no_bridge", `missing ${missing} must not count as a bridge`);
    assert.equal(probe.detail, "incomplete_bridge_object");
  }
  // Something that is not an object at all is incomplete too.
  assert.equal(
    probeCocoBridge({ scope: { [BRIDGE_CANDIDATE_GLOBALS[0]]: "yes" } }).detail,
    "incomplete_bridge_object",
  );
});

test("off mode reports disabled without touching the scope", () => {
  const probe = probeCocoBridge({
    mode: "off",
    scope: {
      [BRIDGE_CANDIDATE_GLOBALS[0]]: {
        requestPagoMovilPayout: () => {
          throw new Error("must not be read");
        },
        recordTransaction: () => undefined,
      },
    },
  });
  assert.equal(probe.status, "disabled");
  assert.equal(probe.detail, "mode_off");
});

test("a hostile scope cannot crash the probe", () => {
  // A candidate whose methods throw when read is not a usable bridge.
  const trapped = {
    get requestPagoMovilPayout(): never {
      throw new Error("boom");
    },
    recordTransaction: () => undefined,
  };
  const trappedProbe = probeCocoBridge({ scope: { [BRIDGE_CANDIDATE_GLOBALS[0]]: trapped } });
  assert.equal(trappedProbe.status, "no_bridge");
  assert.equal(trappedProbe.detail, "incomplete_bridge_object");

  // A scope that throws on every property read is reported, not propagated.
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

test("the probe never listens to window messages", async () => {
  // A designed guard, not an incidental one: an untrusted message must never be
  // able to declare a payment confirmed (spec 008 §9).
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("../bridge.ts", import.meta.url), "utf8");
  assert.equal(source.includes("addEventListener"), false);
  assert.equal(source.includes('"message"'), false);
});
