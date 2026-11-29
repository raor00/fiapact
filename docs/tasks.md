# Tasks — Fri 27 / Sat 28 / Sun 29 (Caracas, UTC-4)

**Status as of 2026-11-28 22:40 Caracas: the plan below is no longer a skeleton.**
The 23-instruction program is built, its suite is green (31 passing / 0 failing), it
is upgraded and seeded on devnet, and the web app (landing showcase, `/start` guided
flow, daylight borrower UI, PWA shell, 3 API routes) is built and runs locally. Read
`README.md` §5 for built vs pilot vs roadmap and `docs/STATUS.md` for the signatures.
**Still open: the public app URL, the demo video, the final doc sync and the
submission itself.** This file stays as the plan of record; check items off only
when the acceptance criterion is observed in the repository, not when it is planned.

Owner handles are **placeholders**. Rafael assigns real people.

| Handle | Owns |
| --- | --- |
| `@program` | Anchor program, tests, devnet deploy |
| `@web` | Funder panel, backend API, Solana Pay endpoint |
| `@borrower` | Borrower app (shop, entrepreneur, individual), payment flows, close and installment UI |
| `@ai` | Rules engine, optional agent, explanations |
| `@pitch` | README, video, demo choreography, track claims |

Estimation unit: hours of focused work. These are estimates, not promises.

**Cut order if Friday slips** (from proposal v3 §12): keep one collection rail
(the POS percentage, which is the engine) and ship a **smaller deployed program**
rather than a bigger undeployed one. A deployed program is the single strongest
historical signal: 29 of the 30 Top-30 projects in May 2026 had one.

---

## Friday 27 — the program

Goal by end of day: **a program deployed on devnet** that creates a Pact, funds
an escrow, pays the supplier, splits a sale and freezes a line.

| ID | Task | Owner | Est. | Depends on | Acceptance criterion |
| --- | --- | --- | --- | --- | --- |
| F1 | Scaffold + `Config` bootstrap (`initialize_platform`), devnet params | `@program` | 2h | — | `Config` PDA created on a local validator; `cluster` reads `devnet` in `Anchor.toml` |
| F2 | `create_pact` + `Pact` / `PactEscrow` init, seeds, caps | `@program` | 3h | F1 | Test creates a Pact; a second call with the same `pact_id` fails; `amount > cap` fails with `CapExceeded` |
| F3 | `fund_pact` with `transfer_checked` + mint check | `@program` | 2h | F2 | Vault balance increases by exactly `Pact.amount`; an amount that is not the full `Pact.amount` fails with `InvalidFundingAmount`; wrong mint fails with `WrongMint`; unverified or sanctioned funder fails |
| F4 | `pay_supplier` signed by the vault-authority PDA | `@program` | 2h | F3 | Supplier ATA increases; merchant ATA unchanged; any other supplier fails with `WrongSupplier` |
| F5 | `repay_split` + `SaleReceipt` replay guard | `@program` | 3h | F4 | Split math matches basis points (funder share capped at `outstanding - pending_repayment`); replaying a nonce fails on the existing receipt PDA; a nonce that is not `next_sale_nonce` fails with `SaleNonceOutOfOrder`; state moves to `Repaying` |
| F6 | `record_offchain_sale` + `daily_close` + `DailyClose` date rule (America/Caracas) | `@program` | 2h | F5 | A sale for today accumulates the gross, funder and fee amounts without moving tokens; a sale for another date fails with `WrongCloseDate`; the close transfers exactly the reserved funder and fee legs; double settle fails |
| F7 | `freeze_line` + `update_score` | `@program` | 2h | F2 | Non-compliance signer fails with `UnauthorizedCompliance`; a frozen line blocks a new Pact and a level increase; a repayment still lands while frozen; a frozen Pact is never unfrozen by a payment |
| F8 | Events on every state change + audit page data source | `@program` | 1h | F2–F7 | Every instruction emits exactly one event; no PII field in any event |
| F9 | LiteSVM tests: happy path + 5 named negative cases | `@program` | 2h | F1–F8 | `anchor test` green, including `frozen_line_rejects_draw` and `over_cap_fails` |
| F10 | **Deploy to devnet**, paste the program ID in `Anchor.toml` + `lib.rs` | `@program` | 1h | F9, **GO** | ✅ done 2026-11-27: `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G` in both files and on the devnet explorer |
| F11 | Coco questions at UCV (13:30–17:30): KYC for residents, mini-app qualification, Solana signing, Bs liquidity | `@pitch` + whoever attends | 2h | — | Four answers written down; nothing invented if unanswered |

### Program task status (2026-11-27) — **historical, superseded 2026-11-28**

> Read the third column as history. On 2026-11-28 the toolchain was installed (with
> GO), `anchor build` ran, the suite reached **31 passing / 0 failing** and the
> 23-instruction build was upgraded and seeded on devnet. Current evidence:
> `docs/STATUS.md` § Devnet upgrade and § Devnet demo seed.

Code for F1–F8 existed on 2026-11-27 and no acceptance criterion was observable
then, because nothing had been built or run: there was no Rust toolchain on the
development machine and dependency installation had not been authorized.
"Implemented" in the table below means reviewed source on that date, not working
software.

| Task | Code | Acceptance observed |
| --- | --- | --- |
| F1 `Config` bootstrap | ✅ `initialize_platform` | ❌ no validator run |
| F2 `create_pact` + escrow + vault | ✅ including the program-derived vault | ❌ |
| F3 `fund_pact` | ✅ full funding, obligation math | ❌ |
| F4 `pay_supplier` | ✅ vault-authority PDA, supplier only | ❌ |
| F5 `repay_split` | ✅ atomic split, nonce guard | ❌ |
| F6 `record_offchain_sale` + `daily_close` | ✅ Caracas date rule, no-arg settlement | ❌ |
| F7 `freeze_line` + `update_score` | ✅ officer constraint, upgrade gate | ❌ |
| F8 events on every state change | ✅ 12 events, no PII | ❌ |
| F9 `anchor test` suite | ✅ written: lifecycle + negative cases | ❌ never executed |
| F10 devnet deploy | ✅ deployed at `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G` | ✅ `solana program show` reports it executable on devnet |

The test file was a real suite, not skipped shells, so F9 was blocked only on the
toolchain and dependencies on 2026-11-27. Both landed on 2026-11-28 and the suite
is green; see `docs/STATUS.md` for the evidence.

**Friday risk gate at 16:00:** if F4 and F5 are not green, cut to one rail and
finish `daily_close` on Saturday (proposal v3 §12). Do not spend Friday night on
the virtual card.

---

### v4: borrower generalization (added 2026-11-27, Rafael's direction)

The borrower is any earner with verifiable income: `Merchant`, `Entrepreneur`
or `Individual`. Spec: `specs/002-borrower-generalization.md`. These tasks start
only after Rafael picks option A (rename) or B (add fields only), and they must
not collide with whoever is building F1–F10.

| ID | Task | Owner | Est. | Depends on | Acceptance criterion |
| --- | --- | --- | --- | --- | --- |
| G1 | `BorrowerProfile` (kind, verification, income source, repay mode, close period) + `register_borrower` | `@program` | 2h | F1, **decision A/B** | Each kind registers; a second registration for the same owner fails |
| G2 | `Pact` purpose + payee + installment fields in `create_pact` | `@program` | 1.5h | G1 | Installment fields on a percent Pact fail with `InstallmentModeMismatch`; over-cap fails for every kind at US$100 (level 1) |
| G3 | `pay_installment` + freeze on a missed installment | `@program` | 2h | G2, F7 | Installment advances `next_due_at`; a short amount fails with `InstallmentTooSmall`; past due + freeze blocks the next Pact |
| G4 | Weekly close for entrepreneurs (`close_period = Weekly`) | `@program` | 1h | F6 | A receipt for the current week accumulates; settle works once per week |
| G5 | SDK + discriminator check + tests for the two new happy paths | `@program` | 2h | G1–G4 | `check:discriminators` passes; Yusmary (weekly) and Andreína (installments) paths green |
| G7 | `BorrowerProfile` counters + `kyc_attested` + `Config.level_limits` ($100/$250/$500 example); `create_pact` enforces the limit | `@program` | 1.5h | G1 | Over-limit Pact fails at each level; `kyc_attested = false` fails |
| G8 | `evaluate_pact` (permissionless, deterministic): on time = level up, late = freeze, default = downgrade + lock; idempotent | `@program` | 2h | G2–G4, F7 | The four rule cases pass as skipped tests turned on after the build; a second call changes nothing |
| G9 | Optional: `init_reputation_mint` + points minted in `evaluate_pact` (Token-2022 NonTransferable) | `@program` | 2h | G8 | Points minted once per on-time Pact; a points transfer fails; off switch works |
| G10 | Events on every state change (17) + public audit page `apps/web/app/audit` with devnet explorer links | `@program` + `@web` | 2h | G1–G8 | Every instruction emits one event; the page lists them for one Pact with working explorer links |
| G6 | Seed data: Carmen, Yusmary, Andreína (fictional) + rules per income source | `@ai` | 1.5h | G1 | Level 1 = US$100 for every kind; one reason sentence per proposal |

---

### v5: supplier catalog, delivery escrow, restock agent (added 2026-11-27 21:45, Rafael's direction)

Spec: `specs/003-supplier-marketplace-escrow-agent.md`. Starts after G1, G2, G7
(the catalog Pact needs `BorrowerProfile`, `PurposeKind` and the level limit).
Tier per spec 003 §17: **M** = MVP (never cut once started), **A** = agent MVP,
**S** = stretch.

| ID | Task | Tier | Owner | Est. | Depends on | Acceptance criterion |
| --- | --- | --- | --- | --- | --- | --- |
| G11 | `MarketConfig` + `initialize_market`; append enums (`CatalogOrder`, `Cancelled`, order/supplier/listing enums) | M | `@program` | 1h | G2 | `anchor build` clean; enum indexes of existing variants unchanged (test) |
| G12 | `SupplierProfile` + `register_supplier` + `set_supplier_status` (KYB flag + hashes, no PII) | M | `@program` | 1.5h | G11 | non-compliance signer fails; frozen supplier cannot get a new order; event `SupplierRegistered` |
| G13 | `Listing` + `create_listing` (`update_listing` = S) | M | `@program` | 1h | G12 | listing readable with price, qty, version; non-owner fails |
| G14 | `PurchaseOrder` + order vault + `create_order` linked to a catalog Pact (hash, total, payee, level-limit checks, qty reservation) | M | `@program` | 2h | G13, G7 | `order_hash_mismatch_fails`, `order_over_level_limit_fails`, qty reserved |
| G15 | `escrow_order` (bundled with `fund_pact` in the SDK) + `pay_payee` disabled for catalog Pacts | M | `@program` | 1h | G14, F3 | order vault holds exactly `total`; `pay_payee_rejected_for_catalog_pact` |
| G16 | `mark_shipped` + `confirm_delivery` (release to supplier settlement only, inventory +qty) | M | `@program` | 1.5h | G15 | `catalog_pact_full_path` green; `release_to_other_address_fails`; `agent_cannot_confirm_delivery`; `supplier_cannot_confirm_delivery` |
| G17 | `expire_order` (not shipped → refund to source → funder, Pact `Cancelled`; silent borrower → auto-release) | M | `@program` | 1.5h | G16 | `not_shipped_refunds_funder`, `silent_borrower_auto_releases`, `refund_to_other_address_fails` |
| G18 | `open_dispute` + `resolve_dispute` (all-or-nothing award; split = S) | M | `@program` | 1.5h | G16 | `dispute_borrower_wins`, `dispute_supplier_wins`, `dispute_after_window_fails` |
| G19 | `evaluate_pact` + counters: level-up requires a confirmed delivery and no lost dispute | M | `@program` | 1h | G8, G16 | `level_up_requires_confirmed_delivery`; timeout release gives no level-up |
| G20 | `InventoryPosition` + `record_sku_sale` (verified with a receipt, declared without; receipt reuse guard) | A | `@program` | 1.5h | G16, F5 | `SkuSold` emitted; `receipt_reused_for_sku_fails`; oversell counted |
| G21 | Restock reserve + `fund_restock_reserve` (`withdraw_reserve` = S) | A | `@program` | 1h | G11 | reserve balance moves only by these instructions |
| G22 | `RestockPolicy` + `set_restock_policy` + `revoke_restock_policy` + `set_agents_paused` | A | `@program` | 1.5h | G21, G7 | caps above level limit fail; `Individual` fails; revoke is terminal |
| G23 | `agent_place_order` with every guard in spec 003 §11.3 | A | `@program` | 2h | G20, G22 | `agent_restocks_what_sold` + the seven agent negatives green |
| G24 | Events 18–33 + audit page money trail and per-SKU view | M | `@program` + `@web` | 2h | G12–G23 | every new instruction asserts its event; page shows funder → escrow → supplier for one Pact with explorer links |
| G25 | SDK builders/readers for 15–34 + `scripts/demo-catalog.ts` (Carmen forros path) | M | `@program` | 1.5h | G11–G19 | script prints every signature with an explorer link on localnet, then devnet after GO |
| G26 | `services/restock-agent`: deterministic loop (spec 003 §11.2), dry-run mode, plain-language explanation, key path from env (outside repo) | A | `@ai` | 2h | G23, G25 | dry run lists the decision; live run on localnet places one order; with `agents_paused` it does nothing |
| G27 | Apps: borrower "Comprar para vender" + "Llegó bien / Hay un problema" + "Reponer solo lo que vendo"; supplier view (orders in custody, mark shipped); funder Pact card with SKU lines and money trail; officer dispute screen | M/A | `@borrower` + `@web` | 4h | G25 | Carmen path from the UI; no "wallet"/"blockchain" in borrower strings (grep test) |
| G28 | Seed: suppliers Distribuidora Aurora, Empaques del Valle, Instituto Cardón (fictional) + listings (fixture prices, labelled test data) | M | `@ai` | 0.5h | G13 | seed script idempotent; every value marked as fixture |
| G29 | Supplier KYB sandbox in `services/attestor` (mock screening, fail closed) | M | `@web` | 1h | G12, Phase 5 | a deny-listed demo supplier is refused; a clean one gets `kyb_attested` |

**Critical path v5:** G2/G7 → G11 → G12 → G13 → G14 → G15 → G16 → G17 → G24 →
G25 → G27. The agent branch (G20 → G22 → G23 → G26) runs after G16 and is cut
before anything on the critical path.

---

## Saturday 28 — the product around the program

| ID | Task | Owner | Est. | Depends on | Acceptance criterion |
| --- | --- | --- | --- | --- | --- |
| S1 | Backend skeleton: Pact validation, terms publication, devnet RPC config | `@web` | 3h | F10 | API returns a listed Pact; the RPC URL contains `devnet`; no key in the repo |
| S2 | Funder panel: email login (Pollar), KYC gate, marketplace, Pact detail, portfolio | `@web` | 5h | S1 | A funder can log in without a wallet and see a named Pact with its borrower kind, purpose and payee |
| S3 | Borrower app: onboarding by kind, Pact status, QR / payment link, close (daily or weekly), installment | `@borrower` | 5h | S1 | End-to-end demo path works; user-facing strings contain no "wallet"/"blockchain" |
| S4 | Solana Pay transaction-request endpoint for `repay_split` | `@web` | 3h | F5, S3 | Scanning the QR produces a transaction whose split the client cannot alter |
| S5 | Rules engine for level/amount/grade/term + human confirmation | `@ai` | 3h | S1 | Same input → same output; the confirmation is required before `create_pact` |
| S6 | Sanctions/PEP screening before funding, with hash + verdict | `@web` | 2h | F3 | A demo "sanctioned" address is refused on screen; API down means **no funding** |
| S7 | Audit page: events by signature, linked to the devnet explorer | `@web` | 2h | F8 | Every event of one Pact is visible from its address alone |
| S8 | Agent (optional): plain-language proposal + per-movement explanation | `@ai` | 4h | S5, green core | The agent cannot change a number; with the model off, rules still work |
| S9 | Virtual card module (sandbox, simulated) | `@borrower` | 4–6h | S3 | Labelled as a simulation on every screen it appears |
| S10 | Notices: WhatsApp text + ElevenLabs voice | `@web` | 3h | S3 | A voice note arrives for "funded" and "close pending" |
| S11 | Rates: BCV official + parallel (labelled unofficial), cached, last-good fallback | `@web` | 2h | S1 | A failed scrape shows "source unavailable" and blocks nothing |
| S12 | Off-venue demo rehearsal on mobile data | `@pitch` | 1h | S2, S3 | Full flow runs outside the venue network, twice |

**Saturday rule:** S8, S9, S10 and S11 are only started **if the core is green**.
Each one that lands without the core being green is a net loss for the pitch.

---

## Sunday 29 — polish, proof, submission

| ID | Task | Owner | Est. | Depends on | Acceptance criterion |
| --- | --- | --- | --- | --- | --- |
| D1 | Fix whatever the rehearsal broke (second rail, close edge cases) | `@program` / `@web` | 3h | S12 | Two clean consecutive runs |
| D2 | README final: built vs demo vs roadmap, program address, every number sourced | `@pitch` | 2h | F10 | A stranger can explain the product after 60 seconds of reading |
| D3 | Video master ≤ 3:00 (+ 2:00 Pollar cut if that track is claimed) | `@pitch` | 3h | S12 | Both cuts exist; the devnet indicator is legible; every on-chain claim shows a signature |
| D4 | Compliance copy pass: no "bank", no "yield", no "compliant" | `@pitch` | 1h | D2 | `docs/compliance.md` §10 list greps clean |
| D5 | Track selection: only the tracks that actually run | `@pitch` | 30m | D3 | Each claimed track has a working screen and, where required, a ≤ 2:00 video |
| D6 | Submission package: repo, live link, program address, video | `@pitch` | 1h | D2–D5, **GO** | Submitted before the internal readiness deadline (02:00 Caracas, see Kickoff facts); the dashboard time is still unconfirmed |
| D7 | Final secret audit | `@program` | 30m | all | `git grep` for key material, `.env`, keypair JSON returns nothing |

---

## Kickoff facts (27 Nov 2026) — dashboard confirmation pending

Source: the Dev3Pack kickoff session Rafael attended —
<https://www.youtube.com/watch?v=yqjWEMdvfgg>. These are the slide and Rafael's
notes as reported. **The submission dashboard has not been checked yet**, so no time
below is authoritative.

| Fact | What the kickoff said | What we do with it |
| --- | --- | --- |
| Submissions close | **Sunday 29 November, 07:00 UTC** per the slide = **03:00 Caracas** (UTC-4) = **08:00 Paris** (CET, UTC+1 in November). No extension and no second deadline was announced. | Target the earliest plausible instant, not the latest. |
| Deadline discrepancy | Rafael's notes say "7AM Paris / 2AM Caracas", which is **06:00 UTC** — one hour earlier than the slide and consistent with itself (7AM Paris = 2AM Caracas when Paris is UTC+1 and Caracas is UTC-4). | **Do not claim any single timezone as confirmed.** Internal readiness deadline: **02:00 Caracas**, the earlier of the two candidate times, until the dashboard settles it. |
| Winners announced | Sunday 14:00 Paris / 09:00 Caracas, per notes. | Not a dependency; nothing is scheduled after submission. |
| Judging split | **60 % AI code and product review, 40 % local judges.** | The repository is read by a model: README, code and docs must stand alone without a narrator. |
| Public repo | An **open-source public GitHub repo is mandatory**; a missing or private repo is a common failure mode. | Satisfied on 2026-11-27: `https://github.com/raor00/fiapact` is public and MIT-licensed. Further pushes still need a GO (Rule 3). |
| Team size | 1–4 people. | — |
| Language | Submissions may be written in Spanish. | Team docs stay English; the pitch may be Spanish. |
| Prior projects | Allowed only if they are built on Solana and new features are added. | Fiapact is new; do not resubmit an old project. |
| Tracks | Multiple tracks are allowed, but focus is better. | Claim the smallest honest set (see `docs/judging-checklist.md` §3). |
| Devnet wallet | A separate devnet wallet with faucet tokens is recommended. | Never the personal main wallet; faucet limits are real, so do not burn them on experiments. |
| Office hours | Saturday, **time not announced**. | Unknown; check the dashboard/Discord before planning around it. |

---

## Submission-day checklist

- [x] Program deployed on **devnet**, address `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G` in `README.md` **and** in `Anchor.toml` / `declare_id!` (2026-11-27), upgraded in place 2026-11-28 and seeded (Pact #1, Pact #2 level-up).
- [x] Repo has a **remote and is public** (authorized 2026-11-27). Pushing further changes still stays a deliberate act.
- [x] Web app built and runnable locally: 23 routes, landing showcase, `/start` guided flow, daylight borrower UI, PWA shell, 3 API routes; copy gate and typecheck exit 0.
- [x] README: pitch, problem with sources, how it works, stack, setup, built/pilot/roadmap (`README.md` §5).
- [ ] Public live demo URL (none deployed yet).
- [ ] Video ≤ 3:00, or ≤ 2:00 with the Pollar cut, captions on, devnet visible (nothing recorded yet).
- [ ] Only the tracks in `docs/judging-checklist.md` §3 marked **Yes** are claimed.
- [ ] No secrets: no keypair, no `.env`, no API key, no seed phrase anywhere in history.
- [ ] `docs/compliance.md` read once more: pilot disclaimers present, no forbidden words.
- [ ] Submitted **with margin** before the internal readiness deadline (**02:00 Caracas**): the slide says 07:00 UTC = 03:00 Caracas and Rafael's notes say 06:00 UTC = 02:00 Caracas; the dashboard has not confirmed either.

---

## Dependencies and critical path

```mermaid
flowchart LR
  F1 --> F2 --> F3 --> F4 --> F5 --> F6
  F2 --> F7
  F5 --> F8 --> F9 --> F10
  F10 --> S1
  S1 --> S2
  S1 --> S3
  F5 --> S4
  S3 --> S4
  S1 --> S5
  F3 --> S6
  F8 --> S7
  S2 --> S12
  S3 --> S12
  S12 --> D3
  F10 --> D2
  D2 --> D6
```

**Critical path:** F1 → F2 → F3 → F4 → F5 → F9 → F10 → S1 → S3 → S12 → D3 → D6.
Anything not on that path is optional, and the "optional" label is not a joke.
