/**
 * Integer money for the bolívar rail (spec 014 §3, §5).
 *
 * Documented facts used here, all from the provider's public pages:
 *
 *  - amounts are integer minor units: "Montos en minor units (enteros, nunca
 *    decimales). BS tiene 2 decimales: 5000000 son 50.000,00 Bs. En la petición
 *    van como número entero; en la respuesta, como string"
 *    (<https://bolivarconnect.com/docs/api/>);
 *  - the floor is ~925,00 Bs per operation and is fixed in **tokens**, "se
 *    convierte con la tasa vigente en cada envío", so it is computed from the
 *    live rate and never hardcoded
 *    (<https://bolivarconnect.com/docs/referencia/limites/>);
 *  - per-operation caps: 100.000,00 Bs (10.000.000 minor) for pago móvil and
 *    500.000,00 Bs (50.000.000 minor) for transferencia; daily 2.000.000,00 Bs
 *    (<https://bolivarconnect.com/docs/referencia/limites/>, same numbers on
 *    `POST /v1/payouts`).
 *
 * Everything here is a pure function over integers. No floating point decides an
 * amount: floats appear only when a rate with decimals is multiplied, and the
 * result is rounded up to the next céntimo so a floor is never crossed downward.
 */

import { BolivarRailError } from "./types";

/** Bolívares have 2 decimals: one bolívar is 100 céntimos. */
export const BS_MINOR_PER_UNIT = 100;

/** Documented per-operation cap, pago móvil (Bs 100.000,00). */
export const PAGO_MOVIL_MAX_BS_MINOR = 10_000_000;

/** Documented per-operation cap, transferencia (Bs 500.000,00). */
export const TRANSFER_MAX_BS_MINOR = 50_000_000;

/** Documented daily cap (Bs 2.000.000,00). */
export const DAILY_MAX_BS_MINOR = 200_000_000;

/**
 * The documented floor in the unit the provider actually fixes it in: one token,
 * expressed as micro-token (6 decimals) so it matches `minimoUsdt` from
 * `GET /v1/prefondeos/condiciones`.
 */
export const MIN_OPERATION_MICRO_USDT = "1000000";

const DIGITS = /^\d+$/;

/**
 * Parse a provider amount (`"5000000"` in a response, `5000000` in a request)
 * into an integer. Returns null for anything with a sign, a decimal point, an
 * exponent or a non-digit, so a malformed amount is refused instead of rounded.
 */
export function parseMinorUnits(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value >= 0 ? value : null;
  }
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (raw === "" || !DIGITS.test(raw)) return null;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

/** Same contract as `parseMinorUnits`, but fails closed with a typed error. */
export function requireMinorUnits(value: unknown, label: string): number {
  const parsed = parseMinorUnits(value);
  if (parsed === null) {
    throw new BolivarRailError("AMOUNT_INVALID", `${label} is not an integer amount of minor units`);
  }
  return parsed;
}

/**
 * USDC base units (6 decimals) are u64 and travel as decimal strings elsewhere in
 * this app. The provider needs a JSON integer, and every amount this rail can
 * legally move is far below 2^53, so the conversion is checked, not assumed.
 */
export function usdBaseUnitsToInteger(baseUnits: string): number {
  const raw = String(baseUnits ?? "").trim();
  if (raw === "" || !DIGITS.test(raw)) {
    throw new BolivarRailError("AMOUNT_INVALID", "released amount is not an integer of base units");
  }
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new BolivarRailError("AMOUNT_INVALID", "released amount must be a positive integer");
  }
  return parsed;
}

/**
 * The documented floor, converted with the live rate: the provider fixes it in
 * tokens ("1 token", `minimoUsdt` in micro-token) and the Bs equivalent moves every
 * day. Rounded **up** so a payout is never left at the edge of the floor (the
 * provider's own advice: "Deja margen o redondea hacia arriba").
 */
export function minimumDeliverBsMinor(input: {
  /** Bs per 1 reference token as printed by the provider (8 decimals), e.g. "924.5231". */
  rateBsPerUsdt: string;
  /** `GET /v1/prefondeos/condiciones` → `minimoUsdt`, in micro-token. */
  minimoUsdtMicro?: string | null;
}): number {
  const rate = Number(input.rateBsPerUsdt);
  if (!Number.isFinite(rate) || rate <= 0) {
    throw new BolivarRailError("PROVIDER_ERROR", "the provider rate is not a positive number");
  }
  const microUsdt = requireMinorUnits(input.minimoUsdtMicro ?? MIN_OPERATION_MICRO_USDT, "minimoUsdt");
  if (microUsdt <= 0) {
    throw new BolivarRailError("PROVIDER_ERROR", "minimoUsdt must be positive");
  }
  const tokens = microUsdt / 1_000_000;
  return Math.ceil(tokens * rate * BS_MINOR_PER_UNIT);
}

/** Documented per-operation cap for the instrument this rail pays with. */
export function operationCapBsMinor(method: "pago_movil" | "transferencia"): number {
  return method === "pago_movil" ? PAGO_MOVIL_MAX_BS_MINOR : TRANSFER_MAX_BS_MINOR;
}

/**
 * Documented shape of a released amount, checked before any network call: a
 * payout below the floor or above the pago móvil cap would be rejected by the
 * provider anyway (`amount_below_minimum`, `422 limit_exceeded`), and paying
 * twice to learn that is not a demo behaviour.
 */
export function assertDeliverWithinLimits(deliverBsMinor: number, method: "pago_movil" | "transferencia"): void {
  if (!Number.isSafeInteger(deliverBsMinor) || deliverBsMinor <= 0) {
    throw new BolivarRailError("AMOUNT_INVALID", "the delivered amount must be a positive integer");
  }
  const cap = operationCapBsMinor(method);
  if (deliverBsMinor > cap) {
    throw new BolivarRailError(
      "AMOUNT_ABOVE_LIMIT",
      `the per-operation cap of ${method} is ${cap} céntimos (Bs ${cap / BS_MINOR_PER_UNIT})`,
    );
  }
}

/** `6660` → `"Bs 6.660,00"` (Venezuelan grouping and decimal comma). */
export function formatBsMinor(minor: number): string {
  const safe = Number.isSafeInteger(minor) ? minor : 0;
  const whole = Math.trunc(safe / BS_MINOR_PER_UNIT);
  const cents = Math.abs(safe % BS_MINOR_PER_UNIT);
  const grouped = new Intl.NumberFormat("es-VE", { useGrouping: true }).format(whole);
  return `Bs ${grouped},${String(cents).padStart(2, "0")}`;
}

/** `"37.81"` → `"37,81"` for reading next to a bolívar amount. */
export function formatRate(rateValue: string | null): string | null {
  if (rateValue === null) return null;
  const parsed = Number(rateValue);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return new Intl.NumberFormat("es-VE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(parsed);
}
