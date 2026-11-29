# Fiapact

**The tab that pays itself back.** · *El fiado que se paga solo.*

| | |
| --- | --- |
| **Live demo** | https://fiapact.vercel.app (fixture/demo mode, test data) |
| **Program ID (Solana devnet)** | [`2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G`](https://explorer.solana.com/address/2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G?cluster=devnet) |
| **Demo video** | [Watch 2:04 captioned demo online](https://fiapact.vercel.app/demo) ([Direct MP4](https://fiapact.vercel.app/demo/fiapact-demo-master.mp4)) |
| **Source** | https://github.com/raor00/fiapact |

> ### `Devnet program upgraded 2026-11-28 · live demo public on Vercel · 2:04 captioned video recorded · submission pending`
>
> The program carries **23 Anchor instructions and 29 events**, and `tests/fiapact.ts`
> (**3,129 lines**) runs **31 passing / 0 failing** on a fresh local validator. It is
> deployed on **devnet** at `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G` and was
> **upgraded in place** on 2026-11-28 17:29 Caracas — slot `527362731`, signature
> [`5kjVmPTt…MzSJ6`](https://explorer.solana.com/tx/5kjVmPTtFrfXDk7RmFxGeutHLpc6nRCe9xi1hbXUUYBMipXeVARzGGxZfmQ6AJ41ef1cm5C3qq6r7BgujXMmzSJ6?cluster=devnet),
> 749,864 bytes, identical to the build at commit `efa19b4` (`md5 fb93c8a2…`).
>
> The app in `apps/web` is **built and runs locally**: 23 routes across five roles, the
> landing showcase (`/`), the 8-step guided pilot flow (`/start`), the daylight
> borrower UI (`/borrower/*`), an installable PWA shell and **3 lightweight Next.js API
> routes**. The program is also **seeded on devnet** — test USDC mint, Pact #1 and the
> Pact #2 level-up — and every signature is in `docs/STATUS.md` § Devnet demo seed.
>
> The app is **deployed publicly at https://fiapact.vercel.app** in fixture/demo mode.
>
> What is **not** there: the Solana Pay
> transaction-request endpoint, Pollar / Firecrawl / ElevenLabs, and any on-chain
> restock instruction. The app reads fixtures by default; its live mode is
> **read-only + unsigned instruction preparation** — it never signs or sends.
> **Nothing has been submitted yet.**
>
> **Solana devnet only, pilot scope, test data only, no real money.** No mainnet RPC
> and no mainnet mint may ever appear in this repository.
>
> Built for the **Dev3Pack Global Hackathon (Solana)**, 27–29 November 2026,
> Caracas (UCV station) and remote.

> **Submission window (not confirmed).** The 27 November kickoff slide states
> submissions close **Sunday 29 at 07:00 UTC**, with no extension — that is **03:00
> Caracas** (UTC-4) and **08:00 Paris** (CET, UTC+1). Rafael's notes say 7AM Paris /
> 2AM Caracas, which is **06:00 UTC**: one hour earlier than the slide and consistent
> with itself. The submission dashboard has not been checked, so neither time is
> claimed as confirmed; this repository plans to the earlier one with a **02:00
> Caracas** internal readiness target. Sources and the full list of kickoff facts:
> `docs/tasks.md` § Kickoff facts
> ([video](https://www.youtube.com/watch?v=yqjWEMdvfgg)).

---

## 1. What it is

**In one sentence:** Fiapact funds something you already agreed to buy for your
work, pays the seller directly, and you pay it back automatically from the money
that comes in to you.

The borrower is **anyone who earns money they can show** (v4):

| Kind | Example (fictional, test data) | Proves income with | Pays back with |
| --- | --- | --- | --- |
| **Shop** (`Merchant`) | Carmen's bodega buys a restock order | POS history | A share of every sale (QR at once; Pago Móvil / cash at the daily close) |
| **Entrepreneur** | Yusmary, a home baker on Instagram, buys flour and boxes for a confirmed order | QR / payment-link receipts, order log, Pago Móvil statements | A share of every client payment (daily or weekly close) |
| **Individual** | Andreína, paid every fifteen days, pays a course the school already quoted | Pay slips, recurring incoming transfers | Fixed installments on payday |

Four pieces, the same for all three:

1. **A concrete purpose, not a wish.** A closed order, an invoice or an accepted
   quote, with a named **payee** (supplier, workshop, school, vendor).
2. **A verified, named funder** funds that one Pact. Not a pool, not a fund.
3. **The money goes to the payee**, never to the borrower. Nobody receives cash.
4. **Their own income pays it back.** QR and payment-link payments split
   atomically inside the payment transaction; Pago Móvil and cash settle at a
   close; salaried people pay fixed installments. Miss it, and the line freezes.

**Everything runs through Solana and is auditable (v4.1):** the level is earned
by paying, on chain (on time → level up: US$100 → 250 → 500 as example limits;
late → freeze; default → level down and lock), the program itself rejects a Pact
above the level's limit, optional non-transferable reputation points reward
on-time payments, and a public audit page lists every event with a devnet
explorer link.

The on-chain object is a **Pact** (`Pact` account, `pact_id`, "Pact #123").
Category (a subtitle, not a licence claim): **purpose-bound credit on-chain for
people who earn**.

> **Code status vs v4/v5.** The program now carries the catalog and delivery-escrow
> spine as well as the v3 shape: `create_order`, `escrow_order`, `mark_shipped`,
> `confirm_delivery`, `expire_order`, `open_dispute`, `resolve_dispute`,
> `evaluate_pact` (levels earned on chain) and `freeze_line`, 23 instructions in all
> (`target/idl/fiapact.json`). Still **not on chain**: `FixedInstallments` (the
> program rejects it), a weekly close (rail B is daily-only), and the individual
> flow — Andreína is a labelled screen. The three-kind model remains the design
> target in [`specs/002-borrower-generalization.md`](specs/002-borrower-generalization.md).

---

## 2. The problem, with sources

The credit that exists is informal; the credit that is formal barely reaches.

Venezuela, World Bank **Global Findex**, survey year 2024:

| Indicator | Value |
| --- | --- |
| Adults 15+ with an account | **87.3 %** |
| Asked for a loan | **62.1 %** |
| Borrowed from a **formal institution** | **13.8 %** |
| Borrowed from **family or friends** | **25.6 %** |

Source: World Bank, Global Findex / WDI for Venezuela, survey year 2024 (API
consulted 26 Nov 2026). The binding constraint is not account access — it is
**formal credit**.

Supporting context, each with its own source, never blended into one figure:

- **41.2 %** of employed people in Venezuela work on their own account,
  July 2024 (ENCOVI 2024, IIES-UCAB): the entrepreneur profile.
- **~65,000 traditional *abastos*** and more than 3,500 supermarkets (ANSA, June
  2023 data, cited by USDA FAS, *Venezuela Exporter Guide* VE2023-0015,
  21 Sep 2023). The 2026 census is not published, so this repo never says "65,000
  shops today".
- **US$4,305 million** in personal remittances received by Venezuela in 2025
  (World Bank, `BX.TRF.PWKR.CD.DT`, updated 11 Nov 2026; 2024: US$3,806 M,
  2023: US$3,524 M). No official split between inventory and consumption exists.
- **6,978,009** Venezuelan refugees and migrants in Latin America and the
  Caribbean, August 2026 (R4V, UNHCR/IOM — an LAC total, with acknowledged
  under-registration).
- **US$173.7 billion** in remittances to Latin America and the Caribbean in 2025,
  a record, +7.3 % (IDB, June 2026).
- **US$4.0 trillion** MSME finance gap in emerging markets in 2023, with LAC
  holding the largest gap, plus **US$2.3 trillion** of demand from informal
  enterprises (IFC, *MSME Finance Gap*, 2026).

**Not quantified on purpose:** there is no published official figure for the dollar size of the
working-capital gap of shops, entrepreneurs and earners *specifically in Venezuela*, so this
repository does not state one. The sourced indicators above are the evidence used.

---

## 3. How it works

```mermaid
flowchart TD
  A["Borrower uploads a purpose<br/>(order / invoice / quote) + payee + income proof"] --> B["Rules (and optionally an agent)<br/>propose level, amount, term"]
  B --> C{"A HUMAN confirms<br/>the terms"}
  C -->|yes| D["create_pact + confirm_terms<br/>Pact #123 on Solana devnet<br/>hashes only, no PII"]
  C -->|no| A
  D --> E["Verified funder funds this<br/>one named Pact (devnet test USDC)"]
  E --> F["fund_pact<br/>escrow custodied by the program"]
  F --> G{"Catalog order?"}
  G -->|yes| G1["create_order → escrow_order<br/>Pact vault → order vault"]
  G1 --> G2["mark_shipped → confirm_delivery<br/>released to the payee on delivery"]
  G2 --> L
  G -->|no| G3["pay_supplier<br/>test USDC to the PAYEE wallet<br/>never to the borrower"]
  G3 --> H{"Money comes in"}
  H -->|"QR / payment link (rail A)"| I["repay_split<br/>atomic: funder + fee<br/>in the same transaction"]
  H -->|"Pago Móvil / cash (rail B)"| J["record_offchain_sale<br/>books the sale into today"]
  J --> K["daily_close (America/Caracas)<br/>one close per business date"]
  I --> L{"Repaid in full?"}
  K --> L
  L -->|yes| M["evaluate_pact<br/>level up, on chain"]
  L -->|"no close, no payment"| N["freeze_line<br/>no new Pacts, no level up<br/>incoming repayment still lands"]
  M --> O["Funder sees each repayment<br/>Borrower sees a level, not a wallet"]
  N --> O
```

Two rails, because in Venezuela most payments are **not** in dollars. If Pago Móvil
and cash stayed outside the point of sale, "it pays itself back" would be a lie.

Full detail: [`docs/architecture.md`](docs/architecture.md) ·
[`docs/product-spec.md`](docs/product-spec.md) ·
[`docs/data-model.md`](docs/data-model.md).

---

## 4. Demo

| Item | Value |
| --- | --- |
| Program ID (devnet) | [`2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G`](https://explorer.solana.com/address/2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G?cluster=devnet) |
| Latest upgrade (2026-11-28 17:29 Caracas) | [`5kjVmPTtFrfXDk7RmFxGeutHLpc6nRCe9xi1hbXUUYBMipXeVARzGGxZfmQ6AJ41ef1cm5C3qq6r7BgujXMmzSJ6`](https://explorer.solana.com/tx/5kjVmPTtFrfXDk7RmFxGeutHLpc6nRCe9xi1hbXUUYBMipXeVARzGGxZfmQ6AJ41ef1cm5C3qq6r7BgujXMmzSJ6?cluster=devnet) · slot `527362731` · 749,864 bytes · 23 instructions |
| Original deploy (2026-11-27) | [`45J8Fjs3Hkc2p3AA2WaSoLRXyuCjy9YUNXaWhS5K5QPrtA2G4rwMqE5Nz7dUfYHMsUR6Qy8u47pCujSLsHnqWa4D`](https://explorer.solana.com/tx/45J8Fjs3Hkc2p3AA2WaSoLRXyuCjy9YUNXaWhS5K5QPrtA2G4rwMqE5Nz7dUfYHMsUR6Qy8u47pCujSLsHnqWa4D?cluster=devnet) — v3 binary, 436,912 bytes, 12 instructions |
| Upgrade authority | `F93B9DZgiWS6mYr5mcjCncMuVqMpAUaHBL6oduRZsSjg` (devnet-only wallet, key kept outside the repo) |
| Live demo link | https://fiapact.vercel.app — fixture/demo mode (test data, labelled pilot); also runs locally with `pnpm --filter @fiapact/web dev` |
| Video | [Demo video (2:04, captioned MP4)](https://github.com/raor00/fiapact/blob/main/docs/media/fiapact-demo-master.mp4) — script in [`docs/demo-script.md`](docs/demo-script.md) |
| Network | Solana **devnet** |
| Source | https://github.com/raor00/fiapact (public) |
| Explorer links | Program and both signatures above |

The program is deployed, upgraded, seeded and executable on devnet, and the deployed
bytes were compared against the local build (`solana program dump` + `cmp`):
identical. The web app is public at https://fiapact.vercel.app (fixture/demo mode).
The address above is a
**program** address, not a token mint: 29 of the 30 projects in the May 2026 Top 30
had a deployed program, and the one that declared a mint instead was the exception.

### Built before vs during the hackathon

Dev3Pack allows prior work if at least one feature is added during the event and the
README is transparent about it. This is the split, taken from `git log` (Caracas,
UTC-4) and [`docs/STATUS.md`](docs/STATUS.md).

**Before (prior work, reused as a base):**

- **Trópico Wallet**, Rafael Oviedo's own Dev3Pack project from May 2026, is the
  prior project this team builds on: the Venezuelan payments context, the devnet
  workflow and the lessons from its submission. No Trópico source file is copied into
  this repository.
- A **pre-hackathon pack**, committed as `820429d` (2026-11-27 00:08): design docs
  (product spec, architecture, data model, compliance, demo storyboard) and an
  **uncompiled Anchor skeleton** with 7 instructions (`create_pact`, `fund_pact`,
  `pay_supplier`, `repay_split`, `daily_close`, `freeze_line`, `update_score`), a
  types/PDA SDK stub and an 80-line test file that had never run.

**During the hackathon (27–29 November 2026, ~220 commits):**

- **Anchor program made real:** compiled, tested and extended from 7 to **23
  instructions and 29 events**; **31 passing / 0 failing** on a local validator.
- **Escrow per Pact:** one named funder funds one Pact into a program-owned vault
  (`fund_pact`); money goes to the payee, never to the borrower (`pay_supplier`).
- **Catalog and delivery escrow:** `create_order`, `escrow_order`, `mark_shipped`,
  `confirm_delivery`, `expire_order`, `open_dispute`, `resolve_dispute`, with refund
  to the funder if the supplier does not ship.
- **Repayment split:** atomic `repay_split` (funder + platform fee in the same
  transaction) and the Pago Móvil/cash rail (`record_offchain_sale` + `daily_close`).
- **Levels earned by paying and the freeze:** `evaluate_pact` on chain with
  `Config.level_limits` (pilot design values), `freeze_line` on a missed close.
- **Devnet:** first deploy 2026-11-27, in-place upgrade to the 23-instruction build
  2026-11-28, and a devnet demo seed (Pact #1, Pact #2 level-up); signatures in
  `docs/STATUS.md`.
- **Web app (`apps/web`, Next.js, 23 routes), public at https://fiapact.vercel.app:**
  landing, 8-step guided flow (`/start`), funder (`/funder`, `/portfolio`), borrower
  (`/borrower/*`: catalog, Pact and delivery, checkout, daily close, restock),
  supplier, compliance officer, public audit page with browser-side verification,
  level verifier (`/profile`), PWA shell.
- **Coco / Pago Móvil pilot rail** (`/coco/*`) and the bolívar edges (pilot, no real
  bolívares moved).
- **Off-chain restock agent** (`services/restock-agent`, `--dry-run`, a human acts).
- **SDK:** PDAs, 23 instruction builders, account readers and event decoders.

---

## 5. Built vs pilot vs roadmap

`●` = the claim applies · `—` = not claimed. **Piloto/pilot** means: it works only
with a human doing the manual part, on devnet, with test data.

| Piece | Built and tested | Piloto / pilot scope | Roadmap | Status today |
| --- | --- | --- | --- | --- |
| Anchor program: catalog + delivery escrow (`create_order`, `escrow_order`, `mark_shipped`, `confirm_delivery`, `expire_order`, `open_dispute`, `resolve_dispute`), `pay_supplier`, `repay_split`, `record_offchain_sale`, `daily_close`, `freeze_line`, `evaluate_pact`, 29 events | ● | — | — | ✅ 23 instructions, 31/0 tests, upgraded and seeded on devnet 2026-11-28 |
| Pact lifecycle: `create_pact`, `confirm_terms`, `fund_pact`, human-confirmed terms | ● | — | — | ✅ built and tested |
| Web app (`apps/web`, 23 routes): landing showcase (`/`), 8-step guided flow (`/start`), funder, borrower, supplier, officer, public audit page, installable PWA shell (`/manifest.webmanifest`, `sw.js`, `/offline`) | ● built and run locally | ● live mode reads devnet and prepares **unsigned** instructions; it never signs or sends | ● signed transactions from the UI | ✅ built; fixture mode by default, public at https://fiapact.vercel.app |
| Pago Móvil / cash record + `daily_close` (settle or freeze) | ● daily only | ● the cash itself is off-chain and declared by the borrower | ● weekly close (the program rejects it) | ✅ on chain, daily-only |
| Levels earned by paying (`evaluate_pact`, `Config.level_limits`) | ● ladder US$100 / 250 / 500 as example values | ● levels 4-5 repeat level 3 (pilot design values) | ● real caps signed by the funder | ✅ on chain; limits are pilot design values (valores de diseño del piloto) |
| KYC / KYB / screening screens | — | ● pilot-only: a human reviews, the screens are demo fixtures | ● partner or licensed provider integration | 🟡 pilot |
| Coco rail (Pago Móvil) | — | ● pilot rail embedded inside Fiapact: manual/off-chain reconciliation, no real bolívares moved, no finality claim, supplier bolívar payout blocked and unverified | ● real off-ramp with bolívar liquidity | 🟡 pilot |
| Restock agent (`services/restock-agent`) | ● off-chain, `--dry-run` only | ● proposes a restock; a human acts | ● the on-chain restock instructions (G20-G23) are **not built** | 🟡 off-chain only |
| Solana Pay transaction-request endpoint (`packages/sdk/src/solana-pay.ts`) | — | ● the QR checkout is a screen in `apps/web` | ● real payment request + atomic split | ⛔ stub that throws |
| Individual flow / `FixedInstallments` (Andreína) | — | ● labelled screen only | ● on-chain installments (the program rejects `FixedInstallments` today) | ⛔ screen only |
| Rates (BCV + unofficial parallel, cached), WhatsApp / ElevenLabs notices | — | — | ● only if integrated for real | ⛔ not integrated |
| Virtual card module | — | ● pilot simulation, sandbox | ● real card after company KYB | ⛔ skeleton |
| Second funder on one Pact | — | ● screen only; the program stays 1 funder ↔ 1 Pact | — | ⛔ not started |
| Pollar, Firecrawl, ElevenLabs | — | — | ● only if integrated for real | ⛔ **not integrated** |
| `apps/merchant` (v3 borrower skeleton) | — | — | — | ⛔ legacy, unused: the borrower UI lives in `apps/web` |
| Many funders per Pact; public infrastructure API; Token-2022 receipt; Solana Mobile / Seeker | — | — | ● | ⛔ out of scope |

Every ✅ row above is checked by something you can run: `target/idl/fiapact.json`
(23 instructions), `tests/fiapact.ts` (31 passing), the devnet signatures in §4, or
the code path named in the row. Nothing aspirational is ticked.

### Bordes en bolívares (piloto)

The two bolívar edges are **Piloto**, and each has its own spec — read the spec before
claiming anything about them:

- **Customer side, Coco Wallet** ([`specs/013-bolivares-coco-solana.md`](specs/013-bolivares-coco-solana.md)):
  the Pago Móvil rail lives **inside** Fiapact, reconciled manually and off-chain. No
  real bolívares move, no settlement finality is claimed.
- **Supplier payout, Bolívar Connect sandbox** ([`specs/014-bolivar-connect-payout.md`](specs/014-bolivar-connect-payout.md)):
  Bolívar Connect is operated by Coco and used in its **sandbox** only, through two
  lightweight Next API routes, `apps/web/app/api/bolivar/{payout,webhook}`. It is not a
  live payout, and the third route (`dynamic/events`) only polls decoded events for
  live mode.
- **Not built:** funding that bolívar payout from Solana. The bolívar leg and the
  Solana ledger are not joined by any settlement this pilot performs.

---

## 6. Stack

| Layer | Choice | Note |
| --- | --- | --- |
| Program | **Rust + Anchor** 1.2.2 (`Anchor.toml`, `Cargo.lock`) | Single program, PDAs, SPL token transfers, 23 instructions, 29 events |
| Chain | **Solana devnet** | Devnet test tokens only, zero value |
| Tests | `ts-mocha` against `solana-test-validator --reset` | `tests/fiapact.ts`, 3,129 lines, **31 passing / 0 failing** on 2026-11-28 |
| Funder / borrower / supplier / officer panels | **Next.js** (`apps/web`) | Fixture mode by default; live mode reads devnet and prepares unsigned instructions |
| Payments | Invoice/order escrow + `repay_split`; Solana Pay request endpoint | The split lives inside the payment transaction; the Solana Pay request endpoint is still a stub |
| SDK | `@fiapact/sdk` (`packages/sdk`) | Types, PDAs, split math, 23 instruction builders, account readers, event decoders, no IDL needed |
| Level suggestion | `services/ai-level` | Placeholder rules stub with outdated caps; the on-chain ladder is `evaluate_pact` |
| Integrations | None live | Pollar, Firecrawl and ElevenLabs are **not** integrated; Coco is a pilot rail inside Fiapact |
| Backend | **Zero backend for Solana custody, signing or audit**; **3 lightweight Next.js API routes** in `apps/web/app/api/` | `bolivar/payout` and `bolivar/webhook` (Bolívar Connect sandbox, fail-closed without a key, spec 014) plus `dynamic/events` (live-mode event feed, spec 009). Test USDC custody and every audit proof stay on Solana, browser-direct (`/profile#verificar-nivel`) |

Dependencies are pinned (`Cargo.lock`, `pnpm-lock.yaml`) and installed on this
machine; nothing was ever installed in CI. `.env.example` ships with every value
empty on purpose.

---

## 7. Repository layout

```
fiapact/
├── Anchor.toml                 # cluster = devnet, program id 2mNnRw6u…
├── Cargo.toml                  # Rust workspace (programs/fiapact)
├── package.json                # pnpm workspaces: apps/*, packages/*, services/*
├── rust-toolchain.toml         # pinned channel, no install performed
├── .env.example                # every value empty, on purpose
├── .gitignore                  # .env*, *keypair*.json, id.json, target/, node_modules/, .anchor/
├── AGENTS.md                   # hard rules for anyone (human or agent) working here
├── CHANGELOG.md                # what this pack added
├── specs/
│   ├── 001-core-implementation.md      # the ten work units that built the v3 program
│   ├── 002-borrower-generalization.md  # v4: borrower kinds, purpose, payee, installments
│   ├── 003…009                         # catalog escrow, demo experience, Coco rail, dynamic UI
│   ├── 010-devnet-release-runbook.md   # the 2026-11-28 upgrade, step by step
│   ├── 011…013                         # wow moment, landing showcase, bolívar rail
│   └── 014, 014a, 015                  # Bolívar Connect payout, its refutation, commercial PWA flow
├── docs/
│   ├── product-spec.md         # personas, user stories, scope, non-goals
│   ├── architecture.md         # accounts, PDAs, instruction set, Solana Pay flow
│   ├── data-model.md           # on-chain vs off-chain, what is hashed, no PII
│   ├── onboarding-funder.md    # KYC/AML flow, states, failure paths
│   ├── onboarding-borrower.md  # shop / entrepreneur / individual: KYB or KYC, income proof, repayment
│   ├── compliance.md           # pilot disclaimers, screening, human-in-loop
│   ├── demo-script.md          # shot-by-shot storyboard (2:52 / 1:58)
│   ├── judging-checklist.md    # Solana qualification + tracks, checkbox by checkbox
│   ├── tasks.md                # Fri/Sat/Sun plan, owners, dependencies, acceptance
│   ├── brand.md                # tagline, palette, logo status (v4: 4 directions, pending)
│   ├── recording-inputs.md     # what may appear on screen, and what must be labelled
│   ├── storyboard-v2.md        # 16-beat storyboard the recording inputs follow
│   ├── STATUS.md               # done vs open, as of this pack
│   └── assets/
│       ├── fiapact-board-v4.png
│       └── fiapact-board-v3.png    # discarded, history only
├── programs/fiapact/src/
│   ├── lib.rs                  # 23 instructions, account contexts, Caracas date rule
│   ├── state.rs                # Config, Pact, PactEscrow, profiles, DailyClose...
│   ├── errors.rs               # frozen error codes from 6000
│   └── events.rs               # 29 events, one per state change, no PII
├── tests/fiapact.ts            # 3,129 lines: lifecycle, catalog escrow, negative tests (31 passing)
├── apps/
│   ├── web/                    # Next.js app, 23 routes: landing showcase, /start guided flow,
│   │                           #   funder / borrower / supplier / officer / audit, PWA shell,
│   │                           #   3 API routes (app/api/bolivar/{payout,webhook}, dynamic/events)
│   └── merchant/               # legacy v3 borrower skeleton, unused
├── packages/sdk/               # types, PDAs, 23 builders, account readers, event decoders
├── services/
│   ├── ai-level/               # placeholder rules stub, unwired
│   └── restock-agent/          # off-chain restock agent, --dry-run only
└── scripts/
    ├── setup-devnet.sh         # PRINTS instructions, runs nothing
    ├── seed-catalog.ts         # seeds a fresh devnet: platform, market, catalog, actors
    ├── demo-catalog.ts         # walks one Pilot Pact end to end (dry-run by default)
    └── seed-test-data.ts       # fake fixtures, writes nothing
```

---

## 8. Local setup (devnet only)

> `anchor build`, the 31-test suite and the devnet upgrade in §4 were executed on
> this machine on 2026-11-27/28. The commands below are the ones that ran, not a
> wish list; every one of them needs your own GO before you run it, and every
> cluster-touching command carries an explicit `-u devnet`.
> `scripts/setup-devnet.sh` prints the same steps and executes nothing.

```bash
# 0. Prerequisites already on the machine (nothing is installed for you):
#    rustc, cargo, solana-cli, anchor-cli, node >= 20

# 1. Local devnet keypair — ONLY with GO, never committed
solana-keygen new --outfile ~/.config/solana/fiapact-devnet.json

# 2. Point at devnet. Never mainnet-beta.
solana config set --url devnet

# 3. Test tokens (devnet only; rate-limited)
solana airdrop 2

# 4. Build and test
anchor build
anchor test

# 5. Deploy — needs explicit GO, and the shared build lock must be free.
#    The upgrade path used on 2026-11-28 was `solana program deploy`, not
#    `anchor deploy`: the Anchor.toml provider wallet path does not exist locally.
solana program deploy target/deploy/fiapact.so \
  --program-id 2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G \
  --use-tpu-client -u devnet

# 6. Environment (all values empty in the example file)
cp .env.example .env

# 7. The web app (public demo: https://fiapact.vercel.app)
pnpm --filter @fiapact/web dev        # http://localhost:3000
pnpm --filter @fiapact/web build      # production build
pnpm --filter @fiapact/web check:copy # copy gates: jargon, compliance, mandatory phrases
```

Devnet USDC for the demo: Circle faucet (`https://faucet.circle.com/?chain=SOL`).
The devnet USDC mint is a public devnet address documented in
[`docs/architecture.md`](docs/architecture.md). **Never** a mainnet asset.

---

## 9. What this repository will not do

- No mainnet, no real money, no real borrower, no real customer.
- No cash to any borrower; individuals only for productive purposes.
- No pooling of third-party funds; one funder ↔ one Pact.
- No promise of return, no yield figure, no projection.
- No private key, seed phrase, keypair JSON, API key or token in any file.
- No push and no submission without a separate GO from Rafael. The public repo
  exists; pushing further changes stays a deliberate act.
- No claim of regulatory compliance. **Not legal advice.**
  See [`docs/compliance.md`](docs/compliance.md).

If this ever went to production it would run through a **licensed partner**, with
the full legal and administrative process. That is a roadmap line, not a claim.

---

## 10. How this differs from what already exists

- **CredIA** (Ecuador, #17 at Dev3Pack May 2026) scores daily sales and opens
  level-based small credit lines; repayment is registered manually.
- **FactorBridge** (Peru, outside the May 2026 Top 30) scores the debtor through
  bureaus and matches the invoice with a buyer.
- **Cashea** gives consumer credit so the buyer can purchase goods in its partner
  stores. Fiapact funds a **concrete productive purpose** for whoever earns income,
  pays the supplier or payee directly, and is repaid from the borrower's own
  incoming money.

Line for the pitch: **"CredIA scores sales; FactorBridge sells invoices. Fiapact
makes your own income pay."** The split is atomic per QR payment, Pago Móvil and
cash settle at the close, salaried people pay installments, the disbursement goes
to the payee, and the funder is verified and named.
