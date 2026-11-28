/**
 * Money and calendar helpers. Pure, integer-only, no float.
 *
 * Money is `bigint` base units (6 decimals). Time is unix seconds; EVERY
 * business date is `yyyymmdd` in America/Caracas (UTC-4, no DST), the same rule
 * the program uses for `daily_close` and for `spent_today` rollover.
 */

import type { BaseUnits } from "./types.ts";

/** One whole pilot stablecoin unit in base units (6 decimals). */
export const ONE_UNIT: BaseUnits = 1_000_000n;

/** u64 ceiling: anything above it can never be passed to the program. */
export const U64_MAX = 18_446_744_073_709_551_615n;

/** Minutes of offset between UTC and Caracas. Venezuela has no DST. */
const CARACAS_OFFSET_MINUTES = -4 * 60;

/** Throws instead of silently wrapping: an overflow means a bug upstream. */
export function assertU64(value: bigint, label: string): BaseUnits {
  if (value < 0n) throw new RangeError(`${label} is negative: ${value}`);
  if (value > U64_MAX) throw new RangeError(`${label} exceeds u64: ${value}`);
  return value;
}

/** `unitPrice * qty`, checked against u64. Quantities are small integers. */
export function totalFor(unitPrice: BaseUnits, qty: number): BaseUnits {
  if (!Number.isInteger(qty) || qty < 0) {
    throw new RangeError(`qty must be a non-negative integer: ${qty}`);
  }
  return assertU64(unitPrice * BigInt(qty), "order total");
}

/** The smaller of two non-negative base-unit amounts. */
export function minAmount(a: BaseUnits, b: BaseUnits): BaseUnits {
  return a < b ? a : b;
}

/** The smaller of two integer counts. */
export function minCount(a: number, b: number): number {
  return a < b ? a : b;
}

/** Rounds a quantity UP to the next multiple of `step` (step <= 1 is a no-op). */
export function roundUpTo(qty: number, step: number): number {
  if (step <= 1) return qty;
  if (!Number.isInteger(step)) throw new RangeError(`step must be an integer: ${step}`);
  const remainder = qty % step;
  return remainder === 0 ? qty : qty + (step - remainder);
}

/**
 * Caracas business date as `yyyymmdd` for a unix second.
 *
 * Shift the instant by -4 h and read the UTC calendar fields: that is the
 * Caracas wall clock, with no DST surprises.
 */
export function caracasDayIndex(unixSeconds: number): number {
  if (!Number.isFinite(unixSeconds)) throw new RangeError(`bad timestamp: ${unixSeconds}`);
  if (!Number.isInteger(unixSeconds)) throw new RangeError(`unix seconds must be integer: ${unixSeconds}`);
  const shifted = new Date((unixSeconds + CARACAS_OFFSET_MINUTES * 60) * 1000);
  return (
    shifted.getUTCFullYear() * 10_000 + (shifted.getUTCMonth() + 1) * 100 + shifted.getUTCDate()
  );
}

/** Splits base units into whole units and a 6-digit fraction, both integers. */
export function splitUnits(amount: BaseUnits): { whole: bigint; fraction: number } {
  const negative = amount < 0n;
  const absolute = negative ? -amount : amount;
  const whole = absolute / ONE_UNIT;
  const fraction = Number(absolute % ONE_UNIT);
  return negative ? { whole: -whole, fraction } : { whole, fraction };
}

/**
 * Formatting for borrower-facing copy: `US$60,00`.
 *
 * Venezuelan convention: comma decimals, dot thousands. This is user-facing
 * product copy, so it is Spanish-shaped on purpose; numbers stay integers here.
 */
export function formatUsd(amount: BaseUnits, fractionDigits = 2): string {
  const { whole, fraction } = splitUnits(amount);
  const grouped = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  if (fractionDigits === 0) return `US$${grouped}`;
  const padded = fraction.toString().padStart(6, "0").slice(0, fractionDigits);
  return `US$${grouped},${padded}`;
}
