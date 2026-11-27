# `services/ai-level`

Optional level suggester. **Stub only.**

## What it may and may not do

| May | May not |
| --- | --- |
| Read POS history, the closed order and the previous score | Sign anything |
| Propose level, amount, grade, term, discount, limits | Fund, release escrow or freeze a line |
| Explain a movement in plain language | Move a single token |
| Fall back to rules when the model is unavailable | Decide without a human |

## Why rules come first

The demo cannot depend on an API key staying up during a three-minute video,
and the judges reward guardrails. So:

1. `suggestByRules()` is pure, deterministic and always available.
2. An LLM, if `AI_LEVEL_ENABLED=true`, may only rewrite the `reason` string.
3. The human in the funder/ops panel confirms. Without that confirmation there
   is no `create_pact` and no money moves.

## Status

- [x] Shapes and rules skeleton.
- [ ] Thresholds signed off by Rafael (the current caps are explicitly placeholders).
- [ ] LLM rewrite path behind a flag, with a hard fallback.
- [ ] Tests that the LLM path never changes a number.
