# honesty-labels

Lane: rendered honesty labels across `apps/web` (cross-cutting, wording only).
Owner surfaces: `lib/honesty-labels.ts` (new), every rendered label in
`app/**`, `components/**` and `lib/**` that said "Simulado" / "simulada" /
"Datos de prueba", and `scripts/check-copy.mjs`.

Not owned (other lanes): `app/globals.css`, `components/ui/**`,
`components/motion/**`, `lib/chain/**` logic (strings only), `packages/sdk/**`,
`specs/**`, `docs/**`. Coco files (`components/coco/**`,
`lib/rails/coco/**`, `app/coco/**`) belong to the Coco lane: each one is only
edited when `git status --short <file>` is clean.

Decision (Rafael, 2026-11-28; amends spec 004 §6 and spec 009 §2.6):

- A real devnet transaction, or a value decoded from devnet RPC, is labelled
  **Devnet**, with a cluster-aware explorer link where a signature exists on
  ops/funder/audit surfaces. Borrower surfaces show the word only.
- Anything that is not live (fixture buttons, the Coco Pago Móvil rail, KYC/AML
  screening, the restock agent, Andreína's screen-only tab, fixture data) is
  labelled **Piloto**. Never "simulado/simulada/datos de prueba" in rendered
  copy.
- The global banner is cluster-aware: `PILOTO MVP · DEVNET` /
  `PILOTO MVP · LOCALNET`.
- The spec 004 mandatory phrases, including "dólares digitales de prueba", stay
  verbatim; the honesty logic (green only for decoded chain events or adapter
  results) does not change.

## Tasks

- [x] T1 — `lib/honesty-labels.ts`: `PILOT`, `PILOT_MODE`, `DEVNET`,
  `LOCALNET`, `PILOT_LC`, `PILOT_UPPER`, `clusterChip()`, `dataSourceLabel()`.
  Commit `28f05d4`.
- [x] T2 — Ops/borrower/funder/audit/profile/pact surfaces: bars, pills,
  captions, disclosures and metadata descriptions use the new labels.
  Commits `28f05d4`, `10a8ca0`, `ce13449`, `4c4eade`.
- [x] T3 — Components: action/dialog status titles, toasts, money-trail dock,
  level verifier, profile analysis, state pills. Commits `10a8ca0`, `ce13449`,
  `4c4eade`.
- [x] T4 — Coco rail + shell copy, clean-tree check per file first.
  Commit `0bde668`.
- [x] T5 — `lib/**` rendered strings and fixture notes. Commit `4d2e651`.
- [x] T6 — `scripts/check-copy.mjs`: new required Coco phrases, keep "dólares
  digitales de prueba", and fail when "simulad" or "datos de prueba" survives in
  the rendered copy of `app/` and `components/`. Commit `0bde668`.
- [x] T8 — `dataSourceLabel(mode, cluster, surface)` names the cluster that was
  actually read: live+devnet says `Devnet`, live+localnet says `Localnet` on ops
  surfaces and `Modo piloto` on a borrower surface, fixture says `Modo piloto`.
  The toast tag and the dock caption follow the same rule.
- [x] T7 — Gates observed on the final tree: `typecheck` clean, `check:copy`
  159 files / 0 hits, `build` 21 routes, `test:coco` 78/78.
