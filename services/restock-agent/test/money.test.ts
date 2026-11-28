import assert from "node:assert/strict";
import test from "node:test";

import {
  caracasDayIndex,
  formatUsd,
  minCount,
  ONE_UNIT,
  roundUpTo,
  totalFor,
  U64_MAX,
} from "../src/money.ts";

test("totalFor multiplies integer base units, with no float anywhere", () => {
  // 30 cases at US$2.00 = US$60.00 = 60_000_000 base units.
  assert.equal(totalFor(2n * ONE_UNIT, 30), 60n * ONE_UNIT);
  assert.equal(totalFor(800_000n, 16), 12_800_000n);
  assert.equal(totalFor(0n, 5), 0n);
});

test("totalFor refuses a bad quantity and a u64 overflow", () => {
  assert.throws(() => totalFor(ONE_UNIT, -1), RangeError);
  assert.throws(() => totalFor(ONE_UNIT, 1.5), RangeError);
  assert.throws(() => totalFor(U64_MAX, 2), RangeError);
});

test("roundUpTo honours the minimum order quantity", () => {
  assert.equal(roundUpTo(30, 10), 30);
  assert.equal(roundUpTo(31, 10), 40);
  assert.equal(roundUpTo(3, 10), 10);
  assert.equal(roundUpTo(0, 10), 0);
  assert.equal(roundUpTo(7, 1), 7);
  assert.equal(roundUpTo(7, 0), 7);
});

test("minCount is the plain smaller integer", () => {
  assert.equal(minCount(3, 9), 3);
  assert.equal(minCount(9, 3), 3);
});

test("caracasDayIndex uses UTC-4, not UTC and not the host timezone", () => {
  // 2026-11-28T03:59:59Z is still 2026-11-27 in Caracas (23:59:59).
  assert.equal(caracasDayIndex(Math.floor(Date.UTC(2026, 10, 28, 3, 59, 59) / 1000)), 20261127);
  // One second later the Caracas day rolls over.
  assert.equal(caracasDayIndex(Math.floor(Date.UTC(2026, 10, 28, 4, 0, 0) / 1000)), 20261128);
  // 14:00Z is 10:00 in Caracas, same date.
  assert.equal(caracasDayIndex(Math.floor(Date.UTC(2026, 10, 28, 14, 0, 0) / 1000)), 20261128);
  assert.throws(() => caracasDayIndex(1.5), RangeError);
});

test("formatUsd writes Venezuelan-shaped money for the borrower", () => {
  assert.equal(formatUsd(60n * ONE_UNIT), "US$60,00");
  assert.equal(formatUsd(ONE_UNIT), "US$1,00");
  assert.equal(formatUsd(1_500_000n), "US$1,50");
  assert.equal(formatUsd(1_234_560_000n), "US$1.234,56");
  assert.equal(formatUsd(0n), "US$0,00");
  assert.equal(formatUsd(2n * ONE_UNIT, 0), "US$2");
});
