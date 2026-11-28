/**
 * Presentation helpers: USDC base units, America/Caracas business dates and
 * countdowns. Pure functions with no Node or browser API dependency, so they
 * run identically on the server and in the client.
 *
 * Integer discipline: amounts are u64 base units carried as decimal strings.
 * Only the *display* of the integer part goes through `Intl.NumberFormat`, and
 * every demo amount is far below 2^53.
 *
 * Money display rule (this is the fix for `US$250,000000`):
 *   - the chain stores 6 decimals, the screen shows 2;
 *   - display decimals are **truncated**, never rounded, so a balance is never
 *     overstated by a cent;
 *   - `formatAmountMachine` keeps the full 6 decimals for machine-facing tables
 *     (the audit ledger), where exactness matters more than reading comfort.
 */

export const USDC_DECIMALS = 6;
/** What a person reads: dollars and cents. */
export const DISPLAY_DECIMALS = 2;
export const USDC_SYMBOL = "US$";

/** Single Caracas offset: UTC-4, no DST (AGENTS.md §4). */
export const CARACAS_OFFSET_SECONDS = -4 * 3600;
export const CARACAS_TIME_ZONE = "America/Caracas";

/**
 * Split a u64 base-unit string into integer and fractional decimal parts.
 * Never uses floating point on the amount itself.
 */
export function splitBaseUnits(
  baseUnits: string,
  decimals: number = USDC_DECIMALS,
): { negative: boolean; whole: string; fraction: string } {
  const raw = String(baseUnits ?? "").trim();
  const negative = raw.startsWith("-");
  const digits = (negative ? raw.slice(1) : raw).replace(/\D/g, "") || "0";
  const padded = digits.padStart(decimals + 1, "0");
  const whole = padded.slice(0, padded.length - decimals).replace(/^0+(?=\d)/, "");
  const fraction = decimals === 0 ? "" : padded.slice(padded.length - decimals);
  return { negative, whole, fraction };
}

const grouping = new Intl.NumberFormat("es-VE", { useGrouping: true });

export type MoneyFormatOptions = {
  /** Digits shown after the comma. Defaults to 2 (dollars and cents). */
  displayDecimals?: number;
  /** Chain decimals. Defaults to 6 (USDC). */
  decimals?: number;
  /** Print the `US$` prefix. Defaults to false for `formatAmountPlain`. */
  symbol?: boolean;
};

/**
 * `"80000000"` -> `"80,00"` (Venezuelan decimal comma, dot for thousands).
 * Truncates, never rounds: `"80999999"` -> `"80,99"`.
 */
export function formatAmountPlain(baseUnits: string, options: MoneyFormatOptions | number = {}): string {
  const opts: MoneyFormatOptions =
    typeof options === "number" ? { displayDecimals: options } : options;
  const chainDecimals = opts.decimals ?? USDC_DECIMALS;
  const display = Math.max(
    0,
    Math.min(opts.displayDecimals ?? DISPLAY_DECIMALS, chainDecimals),
  );
  const { negative, whole, fraction } = splitBaseUnits(baseUnits, chainDecimals);
  const shown = fraction.slice(0, display);
  const grouped = grouping.format(Number(whole || "0"));
  const tail = shown ? `,${shown}` : "";
  return `${negative ? "−" : ""}${grouped}${tail}`;
}

/** `"80000000"` -> `"US$80,00"`; a negative amount keeps the sign outside the symbol. */
export function formatUsdc(baseUnits: string, options: MoneyFormatOptions | number = {}): string {
  const opts: MoneyFormatOptions =
    typeof options === "number" ? { displayDecimals: options } : options;
  const plain = formatAmountPlain(baseUnits, opts);
  const negative = plain.startsWith("−");
  const body = negative ? plain.slice(1) : plain;
  return `${negative ? "−" : ""}${USDC_SYMBOL}${body}`;
}

/** Full-precision dollars: `"80000000"` -> `"US$80,000000"` (audit deep-dive only). */
export function formatUsdcExact(baseUnits: string): string {
  return formatUsdc(baseUnits, { displayDecimals: USDC_DECIMALS });
}

/**
 * Numeric value in major units, for progress-bar widths only.
 * Never use the result to decide a payment amount.
 */
export function amountAsRatio(partBaseUnits: string, wholeBaseUnits: string): number {
  const part = Number(partBaseUnits);
  const whole = Number(wholeBaseUnits);
  if (!Number.isFinite(part) || !Number.isFinite(whole) || whole <= 0) return 0;
  return Math.min(1, Math.max(0, part / whole));
}

/** `"80000000"` -> `"80.00"` for machine-facing tables (audit columns). */
export function formatAmountMachine(baseUnits: string, decimals: number = USDC_DECIMALS): string {
  const { negative, whole, fraction } = splitBaseUnits(baseUnits, decimals);
  return `${negative ? "-" : ""}${whole || "0"}${fraction ? `.${fraction}` : ""}`;
}

/* ------------------------------------------------------- money self-check --- */

/**
 * Executable examples for the money formatter. They live next to the code so a
 * regression is a one-line diff, and `checkMoneyFormatExamples()` can be run
 * without a test runner:
 *
 *   pnpm --filter @fiapact/web exec tsx -e \
 *     "import('./lib/chain/format.ts').then(m => console.log(m.checkMoneyFormatExamples()))"
 *
 * The build never calls it.
 */
export const MONEY_FORMAT_EXAMPLES: readonly {
  baseUnits: string;
  display: string;
  machine: string;
}[] = [
  { baseUnits: "250000000", display: "US$250,00", machine: "250.000000" },
  { baseUnits: "46400000", display: "US$46,40", machine: "46.400000" },
  { baseUnits: "80000000", display: "US$80,00", machine: "80.000000" },
  { baseUnits: "33600000", display: "US$33,60", machine: "33.600000" },
  { baseUnits: "2800000", display: "US$2,80", machine: "2.800000" },
  { baseUnits: "2000000", display: "US$2,00", machine: "2.000000" },
  { baseUnits: "999999", display: "US$0,99", machine: "0.999999" },
  { baseUnits: "1", display: "US$0,00", machine: "0.000001" },
  { baseUnits: "0", display: "US$0,00", machine: "0.000000" },
  { baseUnits: "1234567890", display: "US$1.234,56", machine: "1234.567890" },
  { baseUnits: "-5000000", display: "−US$5,00", machine: "-5.000000" },
];

/** Returns the failing examples (empty means every case passes). */
export function checkMoneyFormatExamples(): {
  ok: boolean;
  failures: { baseUnits: string; expected: string; actual: string }[];
} {
  const failures = MONEY_FORMAT_EXAMPLES.flatMap((example) => {
    const actual = formatUsdc(example.baseUnits);
    return actual === example.display
      ? []
      : [{ baseUnits: example.baseUnits, expected: example.display, actual }];
  });
  return { ok: failures.length === 0, failures };
}

/* --------------------------------------------------------------- dates --- */

/** Howard Hinnant's days-from-civil (spec 003 §3.2 helper). */
export function daysFromCivil(year: number, month: number, day: number): number {
  const y = year - (month <= 2 ? 1 : 0);
  const era = Math.floor((y >= 0 ? y : y - 399) / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

/** Caracas business date as `yyyymmdd` (spec 003 §3.2). */
export function caracasBusinessDate(unixSeconds: number): string {
  const shifted = new Date((unixSeconds + CARACAS_OFFSET_SECONDS) * 1000);
  const year = shifted.getUTCFullYear();
  const month = `${shifted.getUTCMonth() + 1}`.padStart(2, "0");
  const day = `${shifted.getUTCDate()}`.padStart(2, "0");
  return `${year}${month}${day}`;
}

/**
 * End of a Caracas business date, in unix seconds, with zero grace:
 * `(days + 1) * 86_400 + 4h` (spec 003 §3.2).
 */
export function caracasDayEndUnix(businessDate: string): number {
  const year = Number(businessDate.slice(0, 4));
  const month = Number(businessDate.slice(4, 6));
  const day = Number(businessDate.slice(6, 8));
  return (daysFromCivil(year, month, day) + 1) * 86_400 + 4 * 3_600;
}

/** `"20261128"` -> `"28/11/2026"`. */
export function formatBusinessDate(businessDate: string): string {
  if (businessDate.length !== 8) return businessDate;
  return `${businessDate.slice(6, 8)}/${businessDate.slice(4, 6)}/${businessDate.slice(0, 4)}`;
}

const caracasDateTime = new Intl.DateTimeFormat("es-VE", {
  timeZone: CARACAS_TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const caracasTime = new Intl.DateTimeFormat("es-VE", {
  timeZone: CARACAS_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const caracasDay = new Intl.DateTimeFormat("es-VE", {
  timeZone: CARACAS_TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** `"28/11/2026, 14:32"` in Caracas, always labelled by the caller. */
export function formatCaracasDateTime(unixSeconds: number): string {
  return caracasDateTime.format(new Date(unixSeconds * 1000));
}

export function formatCaracasTime(unixSeconds: number): string {
  return caracasTime.format(new Date(unixSeconds * 1000));
}

export function formatCaracasDay(unixSeconds: number): string {
  return caracasDay.format(new Date(unixSeconds * 1000));
}

/**
 * Plain Spanish duration for a countdown. Returns "sin plazo" when absent and
 * "venció" when the deadline already passed.
 */
export function formatCountdown(deadlineUnix: number | null, nowUnix: number): string {
  if (deadlineUnix === null) return "sin plazo";
  const remaining = deadlineUnix - nowUnix;
  if (remaining <= 0) return "venció";
  const hours = Math.floor(remaining / 3600);
  const minutes = Math.floor((remaining % 3600) / 60);
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    return `${days} d ${hours % 24} h`;
  }
  if (hours > 0) return `${hours} h ${`${minutes}`.padStart(2, "0")} min`;
  return `${Math.max(1, minutes)} min`;
}

/* ------------------------------------------------------------- strings --- */

/**
 * Truncate an opaque reference for non-borrower surfaces (audit, funder,
 * officer). Borrower surfaces never receive references at all.
 */
export function truncateRef(value: string, head = 6, tail = 6): string {
  if (value.length <= head + tail + 1) return value;
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
}

/** Percentage with one optional decimal, always a ratio, never a projection. */
export function formatPercent(ratio: number): string {
  const pct = Math.round(ratio * 1000) / 10;
  return `${pct.toLocaleString("es-VE", { maximumFractionDigits: 1 })} %`;
}

/**
 * Parse a human amount ("20", "20,50", "20.50") into USDC base units using
 * integer string math. Returns `null` when the input is not a valid amount, so a
 * caller can refuse instead of guessing. Borrower screens take dollars; the
 * chain takes base units, and only this function crosses that line.
 */
export function parseMajorUnitsToBaseUnits(
  input: string,
  decimals: number = USDC_DECIMALS,
): string | null {
  const clean = input.trim().replace(",", ".");
  if (!/^\d+(?:\.\d{1,6})?$/.test(clean)) return null;
  const [whole, fraction = ""] = clean.split(".");
  const padded = fraction.padEnd(decimals, "0").slice(0, decimals);
  const combined = `${whole}${padded}`.replace(/^0+(?=\d)/, "");
  return combined === "" ? "0" : combined;
}
