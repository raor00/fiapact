/**
 * Deterministic level rules (SKELETON).
 *
 * These numbers are DESIGN VALUES for the pilot, not regulatory caps and not
 * measured underwriting. They exist so the demo has a defensible, explainable
 * starting point, and so nobody has to invent a figure on stage.
 *
 * TODO(impl): replace the placeholder thresholds with the values Rafael signs
 * off, and record them in docs/product-spec.md at the same time.
 */

/** Mirrors state::Grade. */
export type Grade = "A" | "B" | "C" | "D";

/** Input shape read from the merchant POS (off chain, never on chain). */
export interface PosHistory {
  /** Days of sales history available. */
  daysOfHistory: number;
  /** Attested daily average in USDC base units. */
  averageDailySales: bigint;
  /** How many closed orders this merchant already repaid on time. */
  onTimePacts: number;
  /** How many daily closes were missed. Any missed close is a red flag. */
  missedCloses: number;
}

export interface LevelSuggestion {
  level: number;
  /** USDC base units. Never above the level cap. */
  amount: bigint;
  grade: Grade;
  termDays: number;
  discountBps: number;
  repayBps: number;
  /** Plain-language reason shown to the human who confirms. */
  reason: string;
}

/**
 * Level caps, USDC base units (6 decimals).
 *
 * TODO(rafael-go): these are placeholders. The pack brief mentions a level-1
 * cap of 100 USDC while the AML research used tier 1 = 300 / tier 2 = 1_000 as
 * design values. Pick ONE set and delete the other. Nothing here is regulatory.
 */
export const LEVEL_CAPS: Record<number, bigint> = {
  0: 0n,
  1: 100_000_000n, // 100 USDC (placeholder)
  2: 300_000_000n, // 300 USDC (placeholder)
  3: 1_000_000_000n, // 1_000 USDC (placeholder)
};

/** Minimum history before any suggestion above level 0. */
export const MIN_HISTORY_DAYS = 14;

/** A single missed close blocks an upgrade on this skeleton. */
export const MAX_MISSED_CLOSES = 0;

/**
 * Rules-first suggestion. Pure function: same input, same output, no network.
 *
 * TODO(impl): confirm the rules below with Rafael; they are a defensible
 * starting point, not a credit model.
 */
export function suggestByRules(
  history: PosHistory,
  currentLevel: number,
  requestedAmount: bigint,
): LevelSuggestion {
  const eligible = history.daysOfHistory >= MIN_HISTORY_DAYS;
  const clean = history.missedCloses <= MAX_MISSED_CLOSES;

  const level =
    !eligible || !clean ? 0 : Math.min(currentLevel, history.daysOfHistory >= 60 ? 2 : 1);

  const cap = LEVEL_CAPS[level] ?? 0n;
  const amount = requestedAmount < cap ? requestedAmount : cap;

  // TODO(impl): the term and the discount must come from a signed table, not
  // from a magic number in code. Placeholders below.
  const grade: Grade = !eligible || !clean ? "D" : history.onTimePacts >= 2 ? "A" : "B";

  return {
    level,
    amount,
    grade,
    termDays: 30,
    discountBps: 400, // 4% — the example terms used in proposal v3
    repayBps: 800, // 8% of each sale — PLACEHOLDER, confirm before the demo
    reason: "",
  };
}

/** Deterministic explanation. Used when the LLM is off, slow or wrong. */
export function explainByRules(s: LevelSuggestion): string {
  if (s.level === 0) {
    return "Not enough verified sales history (or a missed daily close) to open a Pact yet. The line stays at level 0.";
  }
  return `Level ${s.level}, grade ${s.grade}: the verified sales history covers this amount over ${s.termDays} days.`;
}
