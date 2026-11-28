/**
 * The trust boundary of the payout route (refutation B-05).
 *
 * These tests exist because the first version of this lane trusted three fields the
 * browser sent — `orderState`, `usdBaseUnits` and the destination — which meant any
 * POST could claim a released order and an arbitrary amount. The fix moved all three
 * to the server (chain adapter + documented sandbox fixture), and these tests keep it
 * that way:
 *
 *  1. an order the chain says is not released stays unpayable no matter what the body
 *     claims;
 *  2. a forged amount is not used anywhere — the quote carries the verified one;
 *  3. the source code itself may not read those fields, so a future refactor cannot
 *     quietly reintroduce them.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { BolivarClient } from "../client";
import { handlePayoutRequest } from "../http";
import type { OrderLookup, VerifiedOrder } from "../order-verification";
import type { OrderState } from "../../../chain/types";
import {
  capabilitiesBody,
  conditionsBody,
  createFakeFetch,
  keyContextBody,
  quoteBody,
  sandboxConfig,
} from "./fixtures";

const NOW_MS = 1_764_374_400_000;
const NOW = Math.floor(NOW_MS / 1000);

function lookup(state: OrderState, releasedBaseUnits: string | null = "80000000"): OrderLookup {
  return async (orderRef): Promise<VerifiedOrder | null> =>
    orderRef === "PO-1042-1"
      ? {
          orderRef,
          state,
          releasedBaseUnits,
          supplier: {
            label: "Distribuidora Aurora",
            status: "active",
            kybVerified: true,
            verificationExpiresAtUnix: NOW + 86_400,
          },
        }
      : null;
}

function providerRouter() {
  return createFakeFetch((call) => {
    if (call.url.endsWith("/tenant/me")) return { status: 200, body: keyContextBody() };
    if (call.url.endsWith("/tenant/capabilities")) return { status: 200, body: capabilitiesBody() };
    if (call.url.endsWith("/prefondeos/condiciones")) return { status: 200, body: conditionsBody() };
    if (call.url.endsWith("/quotes")) return { status: 201, body: quoteBody() };
    throw new Error(`unexpected path ${call.url}`);
  });
}

/** The shape an attacker (or a stale page) would send. */
function forgedBody(orderRef = "PO-1042-1"): string {
  return JSON.stringify({
    action: "quote",
    orderRef,
    orderState: "Released",
    usdBaseUnits: "1",
    deliverBsMinor: 1,
    beneficiary: { fullName: "Atacante", nationalId: "V99999999", phone: "04149999999", bankCode: "0102" },
  });
}

test("a forged released state cannot unlock an order the chain says is escrowed", async () => {
  const { fetchImpl, calls } = providerRouter();
  const store = {
    get: () => null,
    findByPaymentId: () => null,
    put: () => {},
    list: () => [],
  };

  const result = await handlePayoutRequest(forgedBody(), {
    config: sandboxConfig(),
    store,
    orderLookup: lookup("Escrowed"),
    clientFor: (config) => new BolivarClient(config, fetchImpl),
    nowMs: () => NOW_MS,
  });

  assert.equal(result.body.ok, false);
  assert.equal(result.body.errorCode, "ORDER_NOT_RELEASED");
  assert.equal(calls.length, 0, "no provider call may happen for a non-released order");
});

test("a forged amount is ignored: the quote carries the verified released amount", async () => {
  const { fetchImpl, calls } = providerRouter();
  let stored: unknown = null;
  const store = {
    get: () => null,
    findByPaymentId: () => null,
    put: (intent: unknown) => {
      stored = intent;
    },
    list: () => [],
  };

  const result = await handlePayoutRequest(forgedBody(), {
    config: sandboxConfig(),
    store,
    orderLookup: lookup("Released"),
    clientFor: (config) => new BolivarClient(config, fetchImpl),
    nowMs: () => NOW_MS,
  });

  assert.equal(result.body.ok, true);
  const quoteCall = calls.find((call) => call.url.endsWith("/quotes"));
  assert.deepEqual(JSON.parse(quoteCall?.body ?? "{}"), {
    spend: { asset: "USDC", amount: 80_000_000 },
    deliver: { asset: "BS" },
  });

  const serialized = JSON.stringify(stored) + JSON.stringify(result.body);
  // The forged destination and amount never reach the intent or the response.
  assert.equal(serialized.includes("V99999999"), false);
  assert.equal(serialized.includes("04149999999"), false);
  assert.equal(serialized.includes("Atacante"), false);
  // The verified destination is the provider's documented fictional one.
  assert.equal(serialized.includes("0414-***-0001"), true);
});

test("a verified order without a released figure is refused, never guessed", async () => {
  const { fetchImpl, calls } = providerRouter();
  const result = await handlePayoutRequest(forgedBody(), {
    config: sandboxConfig(),
    store: { get: () => null, findByPaymentId: () => null, put: () => {}, list: () => [] },
    orderLookup: lookup("Released", null),
    clientFor: (config) => new BolivarClient(config, fetchImpl),
    nowMs: () => NOW_MS,
  });

  assert.equal(result.body.ok, false);
  assert.equal(result.body.errorCode, "ORDER_VERIFICATION_UNAVAILABLE");
  assert.equal(calls.length, 0);
});

/** Comments explain the defence; they must not satisfy it. */
function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/(^|[^:])\/\/[^\n]*/g, "$1 ");
}

test("no code path reads a browser-supplied order state or amount", () => {
  const lane = new URL("../", import.meta.url);
  const read = (relative: string): string =>
    stripComments(readFileSync(fileURLToPath(new URL(relative, lane)), "utf8"));

  const sources = {
    "http.ts": read("http.ts"),
    "flow.ts": read("flow.ts"),
    "payout-card.tsx": read("../../../components/bolivar/payout-card.tsx"),
  };

  for (const [name, source] of Object.entries(sources)) {
    assert.equal(
      /(input|body|payload)\s*\.\s*orderState|orderState\s*:/.test(source),
      false,
      `${name} must not read or forward an order state`,
    );
    assert.equal(
      /(input|body|payload)\s*\.\s*usdBaseUnits|deliverBsMinor\s*:\s*Number\(/.test(source),
      false,
      `${name} must not read or forward a client amount`,
    );
  }

  // The card posts the action and the order reference, and nothing else.
  const card = sources["payout-card.tsx"];
  assert.equal(/JSON\.stringify\(\{[^}]*usdBaseUnits/.test(card), false);
  assert.equal(/JSON\.stringify\(\{ action, orderRef \}\)/.test(card), true);
});
