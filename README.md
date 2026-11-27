# Fiapact

**The tab that pays itself back.** · *El fiado que se paga solo.*

> ### `Program deployed on devnet — no live app, no video, not submitted`
>
> All twelve Anchor instructions are implemented, the TypeScript SDK builds real
> instructions and reads accounts, and `tests/fiapact.ts` runs 18 integration tests
> green against a local validator. The program is deployed on **devnet** at
> `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G`. The panels, the Solana Pay
> endpoint and the video are still stubs, and **nothing has been submitted**.
> `docs/STATUS.md` records what was verified, with signatures.
>
> The panels, the level service and the Solana Pay endpoint are still stubs.
>
> **Solana devnet only. Test data only. No real money.** No mainnet RPC and no
> mainnet mint may ever appear in this repository.
>
> Built for the **Dev3Pack Global Hackathon (Solana)**, 27–29 November 2026,
> Caracas (UCV station) and remote.

> **Submission window.** The 27 November kickoff slide states submissions close
> **Sunday 29 at 07:00 UTC**, with no extension. Rafael's notes say 7AM Paris / 2AM
> Caracas, which does not agree with the slide or with itself, and the dashboard has
> not been checked yet — so this repository plans to the earliest plausible instant
> (**02:00 Caracas**) instead of claiming a confirmed time. Sources and the full list
> of kickoff facts: `docs/tasks.md` § Kickoff facts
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

> **Code status vs v4.** The program implements the v3 shape (merchant, supplier,
> daily close). The generalization to the three kinds is specified in
> [`specs/002-borrower-generalization.md`](specs/002-borrower-generalization.md)
> and not applied to the code yet.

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

**TBD:** the dollar size of the working-capital gap of shops, entrepreneurs and
earners *specifically in Venezuela* has no published official figure, so it is not stated anywhere in this
repository.

---

## 3. How it works

```mermaid
flowchart TD
  A["Borrower uploads a purpose<br/>(order / invoice / quote) + payee + income proof"] --> B["Rules (and optionally an agent)<br/>propose level, amount, grade, term"]
  B --> C{"A HUMAN confirms<br/>the terms"}
  C -->|yes| D["create_pact<br/>Pact #123 on Solana devnet<br/>invoice hash, no PII"]
  C -->|no| A
  D --> E["Verified funder funds this<br/>one named Pact (devnet USDC)"]
  E --> F["Escrow custodied by the program"]
  F --> G["pay_supplier (v4 pay_payee)<br/>USDC to the PAYEE wallet<br/>never to the borrower"]
  G --> H{"Money comes in"}
  H -->|"QR / payment link (rail A)"| I["repay_split<br/>atomic: funder + fee + score<br/>in the same transaction"]
  H -->|"Pago Movil / cash (rail B)"| J["Recorded<br/>pending_settlement"]
  H -->|"salary (installments)"| P["pay_installment (v4)<br/>fixed amount on payday"]
  P --> L
  J --> K["close (America/Caracas)<br/>daily, or weekly for entrepreneurs"]
  I --> L{"Repaid in full?"}
  K --> L
  L -->|yes| M["update_score<br/>level up, portable score"]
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
| Deploy signature | [`45J8Fjs3Hkc2p3AA2WaSoLRXyuCjy9YUNXaWhS5K5QPrtA2G4rwMqE5Nz7dUfYHMsUR6Qy8u47pCujSLsHnqWa4D`](https://explorer.solana.com/tx/45J8Fjs3Hkc2p3AA2WaSoLRXyuCjy9YUNXaWhS5K5QPrtA2G4rwMqE5Nz7dUfYHMsUR6Qy8u47pCujSLsHnqWa4D?cluster=devnet) |
| Upgrade authority | `F93B9DZgiWS6mYr5mcjCncMuVqMpAUaHBL6oduRZsSjg` (devnet-only wallet, key kept outside the repo) |
| Live demo link | **TBD** — the panels are still stubs |
| Video | **TBD** — storyboard in [`docs/demo-script.md`](docs/demo-script.md) (2:52 master, 1:58 Pollar cut) |
| Network | Solana **devnet** |
| Source | https://github.com/raor00/fiapact (public) |
| Explorer links | Program and deploy signature above; no app to link yet |

The program is deployed and executable on devnet; the product around it is not. The
address above is a **program** address, not a token mint: 29 of the 30 projects in
the May 2026 Top 30 had a deployed program, and the one that declared a mint
instead was the exception.

---

## 5. Built vs demo vs roadmap

| Piece | Built for the hackathon | Demo only | Roadmap | Status today |
| --- | --- | --- | --- | --- |
| Anchor program: `Pact`, escrow vault, `pay_supplier`, `repay_split`, `daily_close`, `freeze_line`, `update_score`, events, devnet deploy | ● | — | — | ⛔ skeleton only |
| Pact upload, level rules, human confirmation, funder panel, QR checkout | ● | — | — | ⛔ skeleton only |
| Pago Móvil / cash record + daily close (settle or freeze) | ● | — | — | ⛔ skeleton only |
| Portable on-chain score in both panels (the public API is separate) | ● | — | — | ⛔ skeleton only |
| Rates (BCV + unofficial parallel, cached) and WhatsApp/ElevenLabs notices | ● only if integrated for real | — | — | ⛔ stubs |
| AI agent: proposes, waits for a human, explains every movement | ● only if it genuinely runs | — | — | ⛔ stub (`services/ai-level`) |
| Virtual card module | — | ● simulation only, sandbox | ● real card after company KYB | ⛔ skeleton only |
| Coco Pago Móvil off-ramp to bolívares | — | ● labelled demo flow (that SDK signs on Polygon/Base, not Solana) | ● real off-ramp with Bs liquidity | ⛔ skeleton only |
| Second funder on one Pact | — | ● screen only; the program stays 1 funder ↔ 1 Pact | — | ⛔ not started |
| Many funders per Pact; the platform buys and resells the risk | — | — | ● needs a licensed partner | ⛔ out of scope |
| Solana Attestation Service, Token-2022 receipt, supplier-less lines, public infrastructure API | — | — | ● | ⛔ out of scope |

`●` = the claim applies · `—` = not claimed. **Every row above is still
skeleton-only.** All twelve program instructions are implemented, but nothing has
been built, tested or deployed yet, and the panels and services are still stubs:
no row may be advertised as working before it is.

---

## 6. Stack

| Layer | Choice | Note |
| --- | --- | --- |
| Program | **Rust + Anchor** (version 1.2.2 per proposal v3 — `TODO(verify)`) | Single program, PDAs, SPL token transfers |
| Chain | **Solana devnet** | Devnet USDC test tokens (Circle faucet), zero value |
| Tests | **LiteSVM** via `anchor test` | Executable suite in `tests/fiapact.ts`; never executed here (no toolchain, no install) |
| Funder panel | **Next.js-style** (`apps/web`) | Email login, no wallet in the UI |
| Borrower app | Mini app (`apps/merchant`, to become `apps/borrower` in spec 002), copy per kind | Never shows *wallet* or *blockchain* |
| Payments | **Solana Pay** transaction request | The split lives inside the payment transaction |
| SDK | `@fiapact/sdk` (`packages/sdk`) | Types, PDAs, split math, 12 instruction builders, account readers, no IDL needed |
| Level suggestion | `services/ai-level` | Rules first, LLM optional, human confirms |
| Integrations | Pollar (email login, USDC send), Coco (off-ramp, Polygon/Base SDK), Firecrawl (rates), ElevenLabs + WhatsApp (notices) | Each claimed only if it actually runs |

No dependency version was pinned and nothing was installed for this repository, so every dependency still says `TODO_PIN_BEFORE_INSTALL`.

---

## 7. Repository layout

```
fiapact/
├── Anchor.toml                 # cluster = devnet, program id 2mNnRw6u…
├── Cargo.toml                  # Rust workspace (programs/fiapact)
├── package.json                # npm workspaces: apps/*, packages/*, services/*
├── rust-toolchain.toml         # pinned channel, no install performed
├── .env.example                # every value empty, on purpose
├── .gitignore                  # .env*, *keypair*.json, id.json, target/, node_modules/, .anchor/
├── AGENTS.md                   # hard rules for anyone (human or agent) working here
├── CHANGELOG.md                # what this pack added
├── specs/
│   └── 002-borrower-generalization.md  # v4: borrower kinds, purpose, payee, installments
├── docs/
│   ├── product-spec.md         # personas, user stories, scope, non-goals
│   ├── architecture.md         # accounts, PDAs, 12 instructions, Solana Pay flow
│   ├── data-model.md           # on-chain vs off-chain, what is hashed, no PII
│   ├── onboarding-funder.md    # KYC/AML flow, states, failure paths
│   ├── onboarding-borrower.md  # shop / entrepreneur / individual: KYB or KYC, income proof, repayment
│   ├── compliance.md           # pilot disclaimers, screening, human-in-loop
│   ├── demo-script.md          # shot-by-shot storyboard (2:52 / 1:58)
│   ├── judging-checklist.md    # Solana qualification + tracks, checkbox by checkbox
│   ├── tasks.md                # Fri/Sat/Sun plan, owners, dependencies, acceptance
│   ├── brand.md                # tagline, palette, logo status (v4: 4 directions, pending)
│   ├── STATUS.md               # done vs open, as of this pack
│   └── assets/
│       ├── fiapact-board-v4.png
│       └── fiapact-board-v3.png    # discarded, history only
├── programs/fiapact/src/
│   ├── lib.rs                  # 12 instructions, account contexts, Caracas date rule
│   ├── state.rs                # Config, Pact, PactEscrow, profiles, DailyClose...
│   ├── errors.rs               # frozen error codes from 6000
│   └── events.rs               # 12 events, one per state change, no PII
├── tests/fiapact.ts            # executable lifecycle + negative tests
├── apps/
│   ├── web/                    # funder panel: login, marketplace, pact detail, portfolio, public audit
│   └── merchant/               # borrower app (v3 name): onboarding, pact status, QR, close
├── packages/sdk/               # types, PDAs, builders, account readers, Solana Pay
├── services/ai-level/          # rules-first level suggester, LLM optional
└── scripts/
    ├── setup-devnet.sh         # PRINTS instructions, runs nothing
    └── seed-test-data.ts       # fake fixtures, writes nothing
```

---

## 8. Local setup (devnet only)

> No command below has been run for this pack. Each one needs Rafael's GO.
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

# 5. Deploy — needs explicit GO, and the shared build lock must be free
anchor deploy --provider.cluster devnet
anchor keys list    # paste the real ID into Anchor.toml AND declare_id! in lib.rs

# 6. Environment (all values empty in the example file)
cp .env.example .env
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
- No `git remote`, no push, no submission without a separate GO from Rafael.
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
