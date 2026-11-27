/**
 * Fiapact — level suggester (SKELETON).
 *
 * Order of operations, and it is not negotiable:
 *   1. deterministic rules run first and always produce an answer;
 *   2. an LLM, if enabled, may only rewrite the explanation in plain language;
 *   3. a HUMAN confirms the terms before `create_pact`;
 *   4. this service never signs, never funds, never freezes and never moves a
 *      single token. It has no key and no signer.
 *
 * Why do it this way: the demo must survive a dead API key, and the judges
 * reward guardrails, not autonomy theatre. If the model is off, the product
 * still works.
 */

import type { LevelSuggestion, PosHistory } from "./rules";
import { suggestByRules, explainByRules } from "./rules";

export interface SuggestInput {
  history: PosHistory;
  /** Attested level from MerchantProfile. The suggestion never exceeds it. */
  currentLevel: number;
  /** Requested amount, USDC base units. */
  requestedAmount: bigint;
}

export interface SuggestOutput extends LevelSuggestion {
  /** Always false in this skeleton; a human must confirm in the panel. */
  requiresHumanConfirmation: true;
  /** Which path produced the text. */
  source: "rules" | "rules+llm";
}

/**
 * Suggest level, amount, grade and term for one Pact.
 *
 * TODO(impl): keep the rules path as the only source of numbers. The LLM, if
 * it runs at all, may only rewrite `reason`. Assert that in tests.
 */
export async function suggest(input: SuggestInput): Promise<SuggestOutput> {
  const byRules = suggestByRules(input.history, input.currentLevel, input.requestedAmount);

  // TODO(impl): if process.env.AI_LEVEL_ENABLED === "true", call the model with
  // the already-computed numbers and ask ONLY for `reason` prose. On any error,
  // fall back to `explainByRules` and mark source "rules".

  return {
    ...byRules,
    reason: explainByRules(byRules),
    requiresHumanConfirmation: true,
    source: "rules",
  };
}

export * from "./rules";
