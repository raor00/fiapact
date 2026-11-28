# audit-funder-observatory

Lane: public audit trail + funder experience (apps/web).
Owner surfaces: `apps/web/app/audit/**`, `app/funder/**`, `app/marketplace/**`,
`app/pact/**`, `app/portfolio/**`, new files under `components/audit/**`,
`components/funder/**`, `lib/audit/**`.

Not owned (other lanes): `app/globals.css`, `components/ui/**`,
`components/motion/**`, `components/state-pills.tsx`,
`components/provenance-bar.tsx`, `components/site-shell.tsx`, `lib/chain/**`,
`lib/borrower-copy.ts`, `packages/sdk/**`.

Design thesis: a capital-movement observatory. Hairline telemetry, monospace
proofs, amber signal for money, mint for settled states, red only for real risk.
Every aggregate is derived from adapter data; nothing is invented and nothing is
projected. Motion is transform/opacity only and fully inert under
`prefers-reduced-motion`.

## Tasks

- [x] T1 — `lib/audit/telemetry.ts`: pure derivations (event families, observability
  summary, per-Pact rails, data-quality issues, Caracas day grouping). No invented data.
- [x] T2 — `components/audit/*` + `observatory.module.css`: telemetry strip, event
  timeline (day groups, family rail, keyboard disclosure), data-quality panel,
  integrity report panel. CSS module only: shared globals untouched.
- [x] T3 — Rewrite `/audit` explorer: tablist (Timeline / Tabla) with roving tabindex,
  filters with reset, aria-live result count, honest empty/malformed/unavailable states.
- [x] T4 — `/funder` (+ `/marketplace`): funding-need strip, escrow trace, risk block,
  staggered card entrance, empty state. Keep `CATALOG_SUBTITLE` reference (copy gate).
- [x] T5 — `/pact/[pactId]`: custody rail (funded → escrowed → shipped → released),
  repayment observatory, settlement-risk panel derived from ship window / dispute state.
- [x] T6 — `/portfolio`: aggregate strip (funded / returned / outstanding / open),
  per-Pact repayment bars, empty state. Integer base-unit math only.
- [x] T7 — Verification: `tsc --noEmit` on owned files, `check-copy.mjs`, and a build
  smoke check. Work-unit commits, owned paths only.

## Verification log

- `node scripts/check-copy.mjs` → pass (84 files scanned).
- `npx tsc --noEmit` → clean after the SDK lane landed `bc63e53`.
- `next build` (Next 16.4.6, Turbopack) on a throwaway copy of `apps/web` → pass,
  16 routes, `/pact/[pactId]` dynamic.
- Dev-server smoke on the shared `:3000`: `/audit`, `/funder`, `/marketplace`,
  `/portfolio` and `/pact/{1030,1038,1042}` all 200 with the expected sections;
  the CSS-module chunk is served and carries the media queries.
- Rendered review at 1440px and 390px through headless Chrome.

## Findings handed back to the coordinator

- `apps/web/app/pact/[pactId]/page.tsx` read `params` synchronously, so on Next 16
  every Pact resolved to `undefined` and the route rendered the not-found state.
  Fixed in the lane's own Pact commit (params awaited in the page and in
  `generateMetadata`).
- Pre-existing horizontal overflow at ≤390px on pages outside this lane
  (`/officer` shows the same clipping). It comes from shared CSS/chrome, not from
  these surfaces, so it is reported rather than patched here.
- The throwaway build copy was moved out of the repo to
  `/tmp/fiapact-buildcheck` (its `node_modules` entry is a symlink to the real
  one); the deletion needs a human confirmation the sandbox would not grant.

## Notes

- Encoding: base58-looking tokens are fine on ops surfaces; only `/borrower/**`
  has the jargon gate.
- Compliance words (`banco`, `garantizado`, `custodio`, `inversión`, `USDT`,
  `rendimiento`) stay out of every line, including CSS comments.
