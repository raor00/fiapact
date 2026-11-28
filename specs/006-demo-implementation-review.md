# Spec 006: `apps/web` Demo Implementation Review (Static Source Audit)

**Status:** Audit complete (source inspection only; dependencies intentionally uninstalled).
**Auditor:** Gemini Neon (designer / refuter — no code modified).
**Audited commit:** `094623a` (`apps/web` commits `98d5723`..`54c7da2`).
**Authorities:** `specs/004-demo-experience.md` (demo experience) and `specs/003-execution-review.md` (design authority).

---

## 1. Executive Verdict (Lead With the Answer)

**Result: STRONG SKELETON, NOT READY FOR LIVE DEMO WITHOUT FIXES (2 Critical, 2 High, 3 Medium, 1 Low).**

What the implementation got **right**:
- Single consolidated Next.js app (`apps/web`), leaving `apps/merchant` untouched as a legacy stub.
- All 12 routes from `specs/004` §3 exist (plus `/`, `/marketplace`, `/portfolio`), with clean `OpsShell` vs. isolated `BorrowerLayout` separation, cluster-aware Explorer URLs (`?cluster=custom&customUrl=...` on localnet), zero reputation points anywhere, and honest `FixtureAdapter` / `LocalnetAdapter` (`NotWiredError`) boundaries.
- `node apps/web/scripts/check-copy.mjs` exits `0` across 41 files; all five mandatory Spanish phrases are present and Andreína is strictly screen-only with disabled buttons and roadmap banners.

What **blocks** a credible demo right now:
1. **`ActionButton` mislabels rejected/non-simulated writes as `"Enviado"`**, and an in-flight working-tree edit to `types.ts` adds required `ActionResult` fields not yet implemented in `FixtureAdapter.submit` (fails `tsc --noEmit` in current working tree).
2. **`/audit` integrity verifier is mathematically wrong** (level replay violates `specs/003-execution-review.md` §3.2, hash proof skips `pact.invoice_hash`, and the `/audit` Money Trail stepper CSS grid is broken by a missing `.mark` cell).
3. **Fixture data contradicts on-chain invariants** (impossible stock math `40 - 30 - 5 = 10`, Level 2 emitted on a `Repaying` Pact, inverted `shipByUnix`, and the only `Escrowed` order `PO-1042-R1` is hidden from both `/supplier` and `/officer`).
4. **Borrower UX leaks raw USDC base units** (`"20000000"` input on `/borrower/restock`) and allows confirming or disputing an already-released order.

---

## 2. Route Inventory & Compliance Matrix

| Spec 004 ID | Required Route | File Exists | Role Boundary & Honest State | Verdict |
| --- | --- | --- | --- | --- |
| B1 | `/borrower` | `apps/web/app/borrower/page.tsx` | Carmen + Andreína screen-only tab; hardcodes `CAST` & unconditional Level 2 banner | Needs fix |
| B2 | `/borrower/catalog` | `apps/web/app/borrower/catalog/page.tsx` | Category filter + single-SKU order; proposal hardcodes `"forros"` for all SKUs | Needs fix |
| B3 | `/borrower/pact` | `apps/web/app/borrower/pact/page.tsx` | Stepper + guardrail present; confirm/dispute controls stay enabled after `Released` | Needs fix |
| B4 | `/borrower/checkout` | `apps/web/app/borrower/checkout/page.tsx` | QR + Pago Móvil tabs; `instructionsFor` order reversed (`record_sku_sale` before `repay_split`) | Needs fix |
| B5 | `/borrower/daily-close` | `apps/web/app/borrower/daily-close/page.tsx` | Caracas date + honest amber/red copy; `Overdue` pill falls back to `"Abierto"` | Minor fix |
| B6 | `/borrower/restock` | `apps/web/app/borrower/restock/page.tsx` | Big red OFF button + plain explanations; reserve input asks for raw base units (`20000000`) | Needs fix |
| W1 | `/login` | `apps/web/app/login/page.tsx` | Email-only simulated login + fail-closed KYC/AML card | Pass |
| W2 | `/funder` (+ `/marketplace`) | `apps/web/app/funder/page.tsx` | Named Pacts + Andreína non-fundable card; Explorer link passes `"lst-aurora-cases-v1"` | Needs fix |
| W3 | `/pact/[pactId]` (+ `/portfolio`) | `apps/web/app/pact/[pactId]/page.tsx` | Money trail + per-SKU table + calm numeric progress; sync `params` (Next 14 vs 15) | Minor fix |
| W4 | `/supplier` | `apps/web/app/supplier/page.tsx` | KYB counters + `Marcar enviado`; omits `getRestockOrder()` so `PO-1042-R1` is missing | Needs fix |
| W5 | `/officer` | `apps/web/app/officer/page.tsx` | 4 panels present; `escrowedOrders` misses `PO-1042-R1`; supplier status uses `"suspended"` vs `Frozen` | Needs fix |
| W6 | `/audit` *(build first)* | `apps/web/app/audit/page.tsx` | Client-side verifier + trail + ledger; broken `.stepper` grid, flawed `replayLevel`, missing PDA filters | **Critical** |

---

## 3. Findings (Severity-Ranked with Exact File Evidence)

### CRITICAL

#### C1. `ActionButton` mislabels `rejected` (and upcoming `unsigned`) results as `"Enviado"` (+ in-flight `types.ts` TS break)
- **Evidence:**
  - Committed `apps/web/components/action-button.tsx:97` renders `{result.simulated ? "Simulado" : "Enviado"}`. Even in committed `094623a`, `ActionResult.status` includes `"rejected"` (`simulated: false`), which causes the UI to falsely display **"Enviado"** on a rejected action — and will do the same for `"unsigned"` once the parallel live-adapter work lands.
  - Note on working tree: an uncommitted parallel edit to `apps/web/lib/chain/types.ts:277-287` adds required `signingRequired` and `prepared` fields to `ActionResult`, causing `npx tsc --noEmit --strict` to fail with `TS2739` at `apps/web/lib/chain/adapter.ts:197` until `FixtureAdapter.submit` is updated alongside it.
- **Fix (pre-install):** Branch `ActionButton` status badge explicitly on `result.status` (`simulated` / `unsigned` / `submitted` / `rejected`), and ensure `FixtureAdapter.submit` populates `signingRequired: false, prepared: []` when the `types.ts` change lands.

#### C2. `/audit` verification model contradicts `specs/003-execution-review.md` §3.2 & `specs/004` §7
- **Evidence:**
  - `apps/web/lib/chain/verify.ts:122-162`: `replayLevel` computes `initialLevel + confirmedDeliveries - defaults - disputesLost`:
    1. Increments `confirmedDeliveries` on **every** `DeliveryConfirmed` — even before the Pact is `Repaid` and even for **restock-agent orders** (which never change level per `specs/003` §10).
    2. Increments `disputesLost` on **every** `DisputeResolved` regardless of winner (`supplier_bps`), and subtracts it from `level` — violating `specs/003-execution-review.md` §3.2 (losing a dispute blocks level-up for that Pact; only `PactDefaulted` decrements level).
    3. Ignores `has_late_close` / `DayClosed(on_time = false)`.
  - `apps/web/lib/chain/verify.ts:188-203`: `runIntegrityReport` checks `computed === order.linesHash` only; it never checks `computed === pact.invoice_hash` (`specs/004` §7).
  - `apps/web/lib/chain/verify.ts:220`: hardcodes `checkedAtUnix: FIXTURE_CLOCK_UNIX` even in `live` mode.
- **Fix (pre-install):** Replay level strictly from evaluated terminal Pacts (`PactEvaluated` + `LevelChanged` / `PactDefaulted` + delivery/on-time/dispute-outcome facts), add `pact.invoiceHash` equality to the hash proof, and pass `nowUnix` from `adapter.now()`.

---

### HIGH

#### H1. Fixture data breaks on-chain invariants & hides the only `Escrowed` order from `/supplier` and `/officer`
- **Evidence:**
  - **Broken inventory math:** `apps/web/lib/chain/fixtures.ts:442-452` (`INVENTORY_1042`) sets `deliveredQty: 40`, `soldVerifiedQty: 30`, `soldDeclaredQty: 5`, and `onHandQty: 10` (`40 - 30 - 5 = 5`, not `10`).
  - **Premature level-up:** `fixtures.ts:341, 612-613` has Pact `#1042` in `state: "Repaying"` (`46.40` still owed) while `PactEvaluated` + `LevelChanged` already raised Carmen to Level 2 (impossible under `specs/003-execution-review.md` §3.2 Case B).
  - **Daily close contradiction:** `fixtures.ts:514-523` shows `DAILY_CLOSE` as `state: "Open"` (`pendingSplitBaseUnits: "5600000"`), while `fixtures.ts:611` already emitted `DayClosed` (`5600000`) and `fixtures.ts:721` excludes it from `repaidBaseUnits` (`33600000`).
  - **Inverted timestamp:** `fixtures.ts:304-305` sets `ORDER_RESTOCK.escrowedAtUnix: at(8 * MINUTE)` and `shipByUnix: at(8 * MINUTE + 2 * HOUR)` — because `at(s)` subtracts `s`, `shipByUnix` is 2 hours *before* escrow!
  - **Missing escrowed order on `/supplier` & `/officer`:** `apps/web/app/supplier/page.tsx:32-34` and `apps/web/app/officer/page.tsx:33-35` only read Pact-linked orders (`adapter.listPacts()`), omitting `adapter.getRestockOrder()`. Result: `ORDER_RESTOCK` (`PO-1042-R1`, the *only* `Escrowed` order) never appears on `/supplier` (so Aurora cannot demo `"Marcar enviado"`) or `/officer` (so `"Vencer un pedido en custodia"` shows empty!).
  - **Reversed instruction order:** `apps/web/lib/chain/adapter.ts:103-104` maps `record-sku-sale` to `["record_sku_sale", "repay_split"]`; `repay_split` must run first to create the `SaleReceipt` PDA.
  - **Wrong Andreína label:** `fixtures.ts:417` sets `PACT_ANDREINA.borrowerLabel` to `ANDREINA_SCREEN_ONLY.business` (`"Instituto Cardón"`) instead of `"Andreína"`.
  - **Invalid Explorer address links:** `apps/web/app/funder/page.tsx:95` and `apps/web/app/supplier/page.tsx:126` pass human strings (`"lst-aurora-cases-v1"`, `"PO-1042-1"`) to `explorerAddressUrl(...)` — guaranteed 404 even on live localnet.
- **Fix (pre-install):** Reconcile fixture numbers (`soldDeclaredQty: 0` or `onHandQty: 5`; make Pact #1042 `Repaid` or add a second active Pact; fix `shipByUnix` to `at(-2 * HOUR)`), include `getRestockOrder()` on `/supplier` and `/officer`, reverse `["repay_split", "record_sku_sale"]`, and use base58/guarded address refs.

#### H2. Hardcoded fixture values & unconditional fixture pills leak into `live` mode
- **Evidence:**
  - `apps/web/app/audit/audit-explorer.tsx:131, 199, 348`: unconditionally renders `<FixturePill />` and `"hora del fixture:"` regardless of `mode`.
  - `apps/web/app/audit/page.tsx:99`, `apps/web/app/borrower/page.tsx:22-32`, `apps/web/app/borrower/pact/page.tsx:45-46`, `apps/web/app/funder/page.tsx:113, 146`, `apps/web/app/login/page.tsx:41`: import `CAST` directly instead of reading from `ChainAdapter`.
  - `apps/web/app/borrower/restock/restock-panel.tsx:148`: hardcodes `formatUsdc("60000000")` for in-custody restock amount instead of reading `adapter.getRestockOrder()`.
  - `apps/web/app/borrower/page.tsx:111-114`: unconditionally renders `"¡Subiste a Nivel 2!"` even if `carmen.level === 1`.
- **Fix (pre-install):** Gate fixture pills/captions on `mode === "fixture"`, derive reserve-in-custody and borrower profile fields from `ChainAdapter`, and guard the level-up notice with `carmen.level > 1`.

---

### MEDIUM

#### M1. Broken CSS grid markup on `/audit` Money Trail + missing nav active state & ARIA tab keyboard support
- **Evidence:**
  - **Broken grid layout:** `apps/web/app/globals.css:619-622` defines `.stepper li { display: grid; grid-template-columns: 28px 1fr; }`. Unlike `/borrower/pact` (`pact-panel.tsx:119`) and `/pact/[pactId]` (`page.tsx:125`), `apps/web/app/audit/audit-explorer.tsx:251-279` omits `<span className="mark">` and places 3 sibling `<div>`s directly inside `<li>` — crushing stage titles/pills into the 28px column and scrambling rows! Also `audit-explorer.tsx:253` hardcodes `data-state="done"` on all legs (putting a green check on `"En disputa"`).
  - **Missing active nav state:** `globals.css:212` styles `.site-nav a[aria-current="page"]`, but neither `apps/web/components/site-shell.tsx:59-63` nor `apps/web/app/borrower/layout.tsx:42-46` sets `aria-current="page"`.
  - **ARIA Tabs without roving focus / arrow keys:** `apps/web/app/borrower/profile-tabs.tsx:52-73` and `apps/web/app/borrower/checkout/checkout-panel.tsx:66-87` use `role="tablist"`/`role="tab"` without `tabIndex` management or `ArrowLeft`/`ArrowRight` handlers.
  - **Heading hierarchy:** `apps/web/app/page.tsx:62, 66` uses `<h2>` for both the section heading and each `.role-card` title (should be `<h3>`).
- **Fix (pre-install):** Wrap `/audit` stepper text in a single `<div>` after `<span className="mark">`, compute `data-state` per leg (`blocked` for disputes), add a tiny client nav component for `aria-current="page"`, fix `<h3>` in `HomePage`, and add roving `tabIndex` + arrow-key handling to tablists.

#### M2. Borrower UX & state-guard flaws (`/borrower/restock`, `/borrower/pact`, `/borrower/catalog`)
- **Evidence:**
  - **Raw base units in borrower input:** `apps/web/app/borrower/restock/restock-panel.tsx:26, 155-165` makes Carmen type `"20000000"` (*"Monto en unidades mínimas de prueba"*) to deposit US$20. A bodega owner on Android must enter dollars (`20`), converted to base units internally. Also line `142` hardcodes `"no con el dinero de Luis"`.
  - **Post-release actions stay enabled:** `apps/web/app/borrower/pact/pact-panel.tsx:237-256` allows Carmen to tick the checkbox and submit `confirm-delivery` or open `open-dispute` even when `order.state === "Released"` (or `Disputed` / `Draft`).
  - **Hardcoded product noun:** `apps/web/lib/borrower-copy.ts:28` (`proposalText`) and `apps/web/app/borrower/pact/pact-panel.tsx:79, 160, 166, 218` + `checkout-panel.tsx:55` hardcode `"forros"` even when selecting `"Caja kraft para despacho"` (`Empaques`) on `/borrower/catalog`.
- **Fix (pre-install):** Accept major-unit decimal/integer input on `/borrower/restock` (convert with integer string math to 6-decimal base units), gate confirm/dispute controls on `order.state === "Shipped"` (and allow confirm on `Escrowed` per spec 003 §6, disabled on `Released`/`Disputed`), and parameterize item name in `proposalText`.

#### M3. Copy-gate blind spots & missing `/audit` PDA filters
- **Evidence:**
  - `apps/web/scripts/check-copy.mjs:67-86` omits English forbidden terms from `specs/004` §5.2 & `specs/003-execution-review.md` §8 #16 (`we hold your money`, `bank`, `yield`, `return`, `investors`), and only scans `app/borrower/**` for `BORROWER_JARGON` (skipping `lib/borrower-copy.ts` and `components/action-button.tsx`). `REQUIRED` only checks `lib/borrower-copy.ts`, not that the routes import/render those constants.
  - `apps/web/app/audit/audit-explorer.tsx:388-422` lacks the `Borrower (Merchant) PDA` and `Supplier PDA` filter controls specified in `specs/004` §7. Moreover, `apps/web/lib/chain/adapter.ts:130-131` filters both `borrowerRef` and `supplierRef` against the single `event.actorRef` column, so setting both always yields `0` rows.
  - `apps/web/app/officer/officer-console.tsx:137` prints `título_hash` (should be `title_hash`), and `types.ts:254` / `officer-console.tsx:262` use `status: "suspended"` instead of `SupplierStatus::Frozen` (`specs/003` §5.2).
- **Fix (pre-install):** Expand `check-copy.mjs` patterns + scan `lib/borrower-copy.ts` and `ActionButton` borrower copy; add Borrower/Supplier filter inputs on `/audit` backed by dedicated `borrowerRef`/`supplierRef` fields on `AuditEvent`; align `title_hash` and `Frozen`.

---

### LOW

#### L1. Minor edge-case polish
- `apps/web/app/borrower/daily-close/page.tsx:57-58`: when `close.state === "Overdue"`, renders `"Abierto"` instead of `"Atrasado"` with `pill-alert`.
- `apps/web/app/borrower/layout.tsx:62`: footer links directly from the jargon-free borrower shell to `/audit` (technical ops page). Acceptable as a demo shortcut, but confirm Rafael wants that escape hatch visible during Carmen's screen recording.
- `apps/web/app/pact/[pactId]/page.tsx:25`: uses sync `params` (Next 14); if Next 15 is pinned, must become `Promise<{ pactId: string }>`.
- `apps/web/app/page.tsx:4`: JSDoc comment contains the word `"yield"` — harmless as a comment, but if `check-copy.mjs` adds `\byield\b` without stripping comments, reword the comment.

---

## 4. Fix Split: Pre-Install vs. Runtime Verification

### A. Fixable Right Now (Before Dependency-Pin GO — Zero Installs Needed)
1. **C1:** Add `signingRequired: false, prepared: []` to `FixtureAdapter.submit` (`adapter.ts:197`) and map all 4 `ActionResult.status` values in `ActionButton` (`action-button.tsx:97`). Re-run pure-module `tsc --noEmit --strict` until 0 errors.
2. **C2:** Fix `replayLevel` and `runIntegrityReport` in `verify.ts` (terminal Pact evaluation rules, `pact.invoiceHash` check, adapter-supplied `nowUnix`).
3. **H1:** Repair `fixtures.ts` (stock math, Pact #1042 vs. Level 2 consistency, `DAILY_CLOSE` vs. `DayClosed`, `ORDER_RESTOCK.shipByUnix`, `PACT_ANDREINA.borrowerLabel`), expose `getRestockOrder()` on `/supplier` and `/officer`, fix `["repay_split", "record_sku_sale"]` in `adapter.ts`, and stop passing non-pubkey fixture slugs to `explorerAddressUrl`.
4. **H2:** Remove hardcoded `CAST` / `"60000000"` / unconditional `<FixturePill />` and guard `"¡Subiste a Nivel 2!"` on `carmen.level > 1`.
5. **M1–M3 & L1:** Fix `/audit` `.stepper` `<span className="mark">` grid bug and `data-state`; convert `/borrower/restock` reserve input from raw base units to dollars; disable confirm/dispute on `Released` orders; parameterize `proposalText`; expand `check-copy.mjs`; add `/audit` Borrower/Supplier filters; fix `title_hash` / `Frozen` / `Overdue` pill.

### B. Requires Runtime Verification (Only After Dependency-Pin GO + `pnpm install`)
1. **Next.js build & `params` contract:** Verify `next build` and `app/pact/[pactId]/page.tsx` (`params` sync vs. `Promise` depending on pinned Next 14 vs. 15).
2. **Live `LocalnetAdapter` RPC wiring:** Verify real `getSignaturesForAddress`, Anchor event decoding for all 32 events, real base58 PDAs in Explorer links, and live `Verificar` returning green `COINCIDE` + `NIVEL VERIFICADO` against `solana-test-validator`.
3. **Browser rendering & mobile daylight legibility:** Inspect rendered `/audit` tables/stepper and `/borrower/*` screens at 360px–390px mobile width, verify `aria-current="page"` and keyboard tab switching, and verify zero runtime hydration/console errors.
4. **End-to-end live flow:** Run `scripts/seed-catalog.ts` + `scripts/demo-catalog.ts` + `services/restock-agent --once` on localnet and confirm every screen reflects live on-chain transitions without fixture fallback.

---

## 5. Short Pre-Demo Verification Checklist

- [ ] `npx tsc --noEmit --strict ... apps/web/lib/chain/*.ts apps/web/lib/borrower-copy.ts` passes with **0 errors** (C1 fixed).
- [ ] `node apps/web/scripts/check-copy.mjs` passes after adding English compliance words + borrower component scanning (M3 fixed).
- [ ] Unit test for `verify.ts` proves: (a) `computeLinesHash` matches both `po.linesHash` and `pact.invoiceHash`; (b) `replayLevel` ignores restock-agent deliveries, does not bump level on `Repaying` Pacts, and does not subtract level on `DisputeResolved` (C2 fixed).
- [ ] `/supplier` and `/officer` render `PO-1042-R1` (`Escrowed`), and `INVENTORY_1042` satisfies `deliveredQty - soldVerifiedQty - soldDeclaredQty === onHandQty` (H1 fixed).
- [ ] `/audit` `.stepper` renders 2 clean columns with `<span className="mark">` and `data-state="blocked"` on disputed legs (M1 fixed).
- [ ] `/borrower/restock` reserve input accepts dollars (e.g. `20`), not `20000000`, and `/borrower/pact` disables confirm/dispute once `Released` (M2 fixed).
- [ ] After dependency-pin GO: `next build` succeeds, all 12 routes render on `http://localhost:3000`, and `/audit` **Verificar** passes live against `solana-test-validator`.
