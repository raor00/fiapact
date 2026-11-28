import assert from "node:assert/strict";
import test from "node:test";

import {
  BS_MINOR_PER_UNIT,
  PAGO_MOVIL_MAX_BS_MINOR,
  TRANSFER_MAX_BS_MINOR,
  assertDeliverWithinLimits,
  formatBsMinor,
  formatRate,
  minimumDeliverBsMinor,
  operationCapBsMinor,
  parseMinorUnits,
  usdBaseUnitsToInteger,
} from "../amounts";
import { BolivarRailError } from "../types";
import { payoutIdempotencyKey } from "../idempotency";

test("amounts are integers: a decimal or a sign is refused, never rounded", () => {
  assert.equal(parseMinorUnits("5000000"), 5_000_000);
  assert.equal(parseMinorUnits(5_000_000), 5_000_000);
  assert.equal(parseMinorUnits(" 42 "), 42);
  for (const value of ["5000000.5", "-1", "1e6", "5,0", "", "  ", null, undefined, {}, 1.5, NaN]) {
    assert.equal(parseMinorUnits(value), null, `"${String(value)}" must not parse as an integer`);
  }
});

test("the released USDC amount keeps its integer discipline", () => {
  assert.equal(usdBaseUnitsToInteger("15000000"), 15_000_000);
  for (const value of ["", "0", "-5", "1.5", "abc"]) {
    assert.throws(
      () => usdBaseUnitsToInteger(value),
      (error: unknown) => error instanceof BolivarRailError && error.code === "AMOUNT_INVALID",
      `"${value}" must be refused`,
    );
  }
});

test("bolívares are 2 decimals and format with Venezuelan punctuation", () => {
  assert.equal(BS_MINOR_PER_UNIT, 100);
  assert.equal(formatBsMinor(5_000_000), "Bs 50.000,00");
  assert.equal(formatBsMinor(378_100), "Bs 3.781,00");
  assert.equal(formatBsMinor(1), "Bs 0,01");
  assert.equal(formatRate("37.81"), "37,81");
  assert.equal(formatRate(null), null);
  assert.equal(formatRate("not-a-rate"), null);
});

test("the live floor is computed from the rate, not hardcoded", () => {
  // The provider's published example rate is 924,5231 Bs per token, and the floor
  // is one token: ~925,00 Bs. Rounded up, so a payout is never at the edge.
  assert.equal(minimumDeliverBsMinor({ rateBsPerUsdt: "924.5231" }), 92_453);
  assert.equal(minimumDeliverBsMinor({ rateBsPerUsdt: "924.5231", minimoUsdtMicro: "1000000" }), 92_453);
  // Two tokens double it, which proves the floor follows `minimoUsdt`.
  assert.equal(minimumDeliverBsMinor({ rateBsPerUsdt: "924.5231", minimoUsdtMicro: "2000000" }), 184_905);
  // A higher rate moves the floor: 1.000 Bs per token is 100.000 céntimos.
  assert.equal(minimumDeliverBsMinor({ rateBsPerUsdt: "1000" }), 100_000);
  assert.throws(
    () => minimumDeliverBsMinor({ rateBsPerUsdt: "0" }),
    (error: unknown) => error instanceof BolivarRailError && error.code === "PROVIDER_ERROR",
  );
});

test("the documented per-operation caps are the ones enforced", () => {
  assert.equal(PAGO_MOVIL_MAX_BS_MINOR, 10_000_000);
  assert.equal(TRANSFER_MAX_BS_MINOR, 50_000_000);
  assert.equal(operationCapBsMinor("pago_movil"), 10_000_000);
  assert.equal(operationCapBsMinor("transferencia"), 50_000_000);

  assertDeliverWithinLimits(10_000_000, "pago_movil");
  assert.throws(
    () => assertDeliverWithinLimits(10_000_001, "pago_movil"),
    (error: unknown) => error instanceof BolivarRailError && error.code === "AMOUNT_ABOVE_LIMIT",
  );
  // The larger cap belongs to the other instrument, which this pilot does not use.
  assertDeliverWithinLimits(50_000_000, "transferencia");
});

test("the idempotency key is stable per (order, quote), and changes with either", () => {
  const first = payoutIdempotencyKey("PO-1042", "quote-1");
  assert.equal(first, payoutIdempotencyKey("PO-1042", "quote-1"));
  assert.equal(first, payoutIdempotencyKey("  PO-1042  ", "quote-1"));
  assert.match(first, /^[0-9a-f]{64}$/);
  assert.notEqual(first, payoutIdempotencyKey("PO-1043", "quote-1"));
  // A fresh quote must carry a fresh key, or the provider answers 409 for 24 h.
  assert.notEqual(first, payoutIdempotencyKey("PO-1042", "quote-2"));
  assert.throws(() => payoutIdempotencyKey("   ", "quote-1"));
  assert.throws(() => payoutIdempotencyKey("PO-1042", "   "));
});
