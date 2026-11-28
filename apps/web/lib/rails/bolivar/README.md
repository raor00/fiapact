# Bolívar payout lane — how to run its tests

`apps/web/package.json` is out of scope for this lane (spec 014 §5), so the suite has
no npm script. Run it directly, from `apps/web`:

```sh
node --import ./lib/rails/bolivar/__tests__/resolve-ts.mjs \
  --test 'lib/rails/bolivar/__tests__/*.test.ts'
```

The shell-expanded form works too:

```sh
node --import ./lib/rails/bolivar/__tests__/resolve-ts.mjs \
  --test lib/rails/bolivar/__tests__/*.test.ts
```

No dependency, no build step, no TypeScript compiler: Node strips the types itself.
The `--import` hook exists only because the app writes extensionless relative imports
(that is how Next resolves them) and Node's ESM loader does not add `.ts` candidates.
See `resolve-ts.mjs` for the full explanation.

What the suite covers:

| File | What it proves |
| --- | --- |
| `config.test.ts` | fail-closed config: sandbox host only, sandbox key only, refusal reporting |
| `amounts.test.ts` | integer minor units, live floor from the rate, per-operation caps, `(order, quote)` idempotency key |
| `client.test.ts` | documented headers and paths, request integers vs. response strings, error envelopes, key context and capabilities |
| `flow.test.ts` | quote/payout/status/resolve, `submitted` never settles, `unknown` parked, KYB and release gates, fresh quote → fresh key |
| `webhook.test.ts` | HMAC over `timestamp.body`, replay window, dedupe, failure and reversal events, `webhook.test` probe |
| `trust-boundary.test.ts` | a forged browser payload cannot claim a released order, an amount or a destination |

## Runtime: is it hanging, or is the machine busy?

On a loaded box the wall clock says nothing about the runner. Measure CPU, not time:
`/usr/bin/time -p <command>` prints `real`, `user` and `sys`, and the interesting one
is `user`.

Evidence captured on this repo while several lanes were building at once:

| Command | real | user | sys |
| --- | --- | --- | --- |
| `node -e "0"` (baseline, no tests, no hook) | 30.22 s | 0.08 s | 0.04 s |
| `node --import ./lib/rails/bolivar/__tests__/resolve-ts.mjs -e "0"` | 40.85 s | 0.10 s | 0.05 s |
| this suite (`--test 'lib/rails/bolivar/__tests__/*.test.ts'`) | 226.25 s | 3.70 s | 0.90 s |
| the same suite on a quiet machine | ~1.3 s | — | — |

`node -e "0"` spending 30 s of wall time on 0.08 s of CPU proves the box, not the
runner, was the bottleneck (load average 438 with 417 node/next processes alive). A
real hang looks different: the process keeps burning `user` CPU, or never prints the
`# tests` header, or exits non-zero. Check with `uptime` before diagnosing a hang, and
prefer `--test-force-exit` when you only need the pass/fail count.

Related gates (run from the repo root):

```sh
pnpm --filter @fiapact/web typecheck
pnpm --filter @fiapact/web check:copy
pnpm --filter @fiapact/web build
```
