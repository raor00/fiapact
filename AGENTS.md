# AGENTS.md — rules for anyone working in this repository

This file applies to humans and to any agent (LLM, subagent, CLI) that touches
this repo. If a task conflicts with a rule here, the rule wins and the task
stops.

**Context:** pre-hackathon skeleton for the Dev3Pack Global Hackathon (Solana),
27–29 November 2026. Local git repo, branch `main`, **no remote**.

---

## 1. Hard rules

### Rule 1 — Network

> **1. Solana DEVNET only, test data only, no real money. Never mainnet RPCs or
> mainnet mints in config.**

`Anchor.toml` carries `cluster = "devnet"`. `localnet` is acceptable for
development. `mainnet-beta` is a defect: revert it, do not "just test once".

### Rule 2 — Secrets

> **2. NEVER put private keys, seed phrases, keypair JSON, API keys or tokens in
> any file. Use .env.example with empty placeholders; add .gitignore for .env*,
> *keypair*.json, id.json, target/, node_modules/, .anchor/.**

- `.env.example` ships with every value empty. A non-empty value in that file is
  a defect even if the value looks harmless.
- `.gitignore` already covers `.env*` (with `!.env.example`), `*keypair*.json`,
  `id.json`, `target/`, `node_modules/`, `.anchor/`.
- When a value is needed, it goes in a local, git-ignored `.env`, or into the
  platform's secret store. Never into a tracked file, a test, a fixture, a
  comment, a screenshot or a chat message.
- If a secret ever lands in a commit: stop, say so, and rotate it. Do not
  "fix it quietly" with a force push.

### Rule 3 — Repository boundary

> **3. No GitHub repo, no `git remote add`, no push, no hackathon submission.
> Those need Rafael's separate GO. Local commits only.**

Local commits on `main` are fine and expected. Creating a remote, making the repo
public, opening a PR, or submitting to the Dev3pack platform are **separate decisions**
that belong to Rafael. `git push` is not authorized by any task in this repo.

### Rule 4 — Workspace boundary

> **4. Do not touch any other folder in ~/Documents/GitHub (no other repos).**

Everything happens inside `/Users/oviedo/Documents/GitHub/fiapact`. Reading
another repo is not authorized either, unless a task says so explicitly. Do not
modify or delete `.atl/` if present — it is local tool state and it is
git-ignored.

### Rule 5 — Content hygiene

> **5. Docs must NOT mention any real store, client or other company project of
> the owner. Only Fiapact. "Carmen" = fictional pilot merchant persona (say so).
> Never invent figures: any number must come from the source docs with its cited
> source; otherwise write "TBD".**

- v4: the borrower personas are **Carmen** (shop), **Yusmary** (entrepreneur)
  and **Andreína** (individual). Every mention says they are **fictional pilot
  personas** with test data, not real people, stores or customers.
- No other company project, client, store or person of the owner appears in any
  document. Not as an example, not as "a pilot we ran".
- Numbers: cite the source inline (World Bank Findex survey 2024, ANSA via USDA
  FAS VE2023-0015, R4V Aug 2026, IDB June 2026, IFC 2026, Dev3Pack May 2026
  gallery…). **No source → "TBD".** An invented figure is worse than a gap.
- Third-party product names (Pollar, Coco, Firecrawl, ElevenLabs, Chainalysis,
  Range) appear only as integration or research references, never as customers.

### Rule 6 — Skeleton discipline

> **6. Skeleton = stubs + TODOs only. Real implementation waits for GO. Do NOT run
> `anchor deploy`, `solana airdrop`, `solana-keygen new`, npm publish, or install
> global tools. Do not run network-heavy installs; no `npm install` needed
> (optional: skip). It is fine to not have the code compile — but keep it
> syntactically plausible.**

- An instruction body is `Ok(())` plus a `TODO(impl)` list of the checks it must
  enforce. Not a half-working implementation.
- A stub that would move money throws instead of pretending. See
  `packages/sdk/src/instructions.ts`.
- Tests are `it.skip` with the exact assertions written in the TODO. No fake
  green.
- Dependency versions that were never confirmed say `TODO_PIN_BEFORE_INSTALL`.
  Inventing a version string is a lie the next person debugs.

### Rule 7 — Git hygiene

> **7. Never `git commit --no-verify`, never force anything.**

No `--no-verify`, no `--force`, no `git reset --hard` over someone's work, no
history rewriting. Conventional Commit messages. Commit messages in English.

---

## 2. What needs Rafael's explicit GO

Everything below is blocked by default. A task description that does not name the
item does not authorize it.

| Action | Why it is gated |
| --- | --- |
| `git remote add` / create a GitHub repo / make it public | Rule 3 — publication is a product decision |
| `git push`, any branch | Rule 3 |
| Hackathon submission (Dev3pack platform) | Rule 3 — irreversible, time-boxed |
| `anchor deploy` (devnet) | Rule 6 — deploy burns a program ID and a slot |
| `solana-keygen new`, `solana airdrop` | Rule 6 — creates key material on disk |
| `npm install`, `yarn install`, lockfile generation | Rule 6 — network-heavy, pins versions |
| Global tool installs (`cargo install`, `npm i -g`) | Rule 6 |
| Any mainnet anything | Rule 1 |
| Anything that moves real money or real assets | Rule 1 |
| Naming decision (Fiapact vs Cornerpact) and logo pick (5 proposals) | Rafael's call — see `docs/brand.md` |
| Level caps, discount and repayment basis points for the demo | Design values, not invented here — see `docs/tasks.md` |
| Coco integration approach | Depends on the Friday answers at UCV |

---

## 3. Repo map

| Path | What lives there | State |
| --- | --- | --- |
| `README.md` | Pitch, problem with sources, flow, stack, setup, demo placeholders | Written; program ID TBD |
| `AGENTS.md` | This file | — |
| `CHANGELOG.md` | What this pack added | — |
| `docs/product-spec.md` | Personas, user stories, scope, non-goals | Written |
| `docs/architecture.md` | Components, accounts + PDA seeds, 7 instructions, Solana Pay flow | Written; code is stubbed |
| `docs/data-model.md` | On-chain vs off-chain, hashed fields, no PII, ER diagram | Written |
| `docs/onboarding-funder.md` | KYC/AML flow, states, failure paths | Written |
| `specs/002-borrower-generalization.md` | v4: borrower kinds, income source, purpose, payee, installments, 13 instructions | Designed, not applied |
| `docs/onboarding-borrower.md` | Shop / entrepreneur / individual: KYB or KYC, income proof, repayment, states | Written |
| `docs/compliance.md` | Pilot disclaimers, screening, human-in-loop, route to production | Written |
| `docs/demo-script.md` | Shot-by-shot storyboard: 2:52 master, 1:58 Pollar cut | Written; not recorded |
| `docs/judging-checklist.md` | Solana qualification + track matrix | Written; mostly unchecked |
| `docs/tasks.md` | Fri/Sat/Sun plan, owners, dependencies, acceptance criteria | Written; nothing started |
| `docs/brand.md` | Tagline, palette, logo status (5 proposals, pending) | Written; Rafael's pick pending |
| `docs/STATUS.md` | Done vs open for this pack | Written |
| `Anchor.toml` | devnet cluster, placeholder program ID | Skeleton |
| `Cargo.toml`, `programs/fiapact/Cargo.toml` | Rust workspace | Skeleton |
| `programs/fiapact/src/lib.rs` | 7 instruction stubs + account contexts | Stubs |
| `programs/fiapact/src/state.rs` | Account layouts | Written |
| `programs/fiapact/src/errors.rs` | Error codes from 6000 | Written |
| `programs/fiapact/src/events.rs` | Auditable events | Written |
| `tests/fiapact.ts` | Anchor tests, one per instruction, all skipped | Skipped |
| `apps/web/` | Funder panel: login, marketplace, pact detail, portfolio | Stubs |
| `apps/merchant/` | Borrower app (v3 name): onboarding, pact status, QR checkout, daily close | Stubs |
| `packages/sdk/` | Types, PDAs, instruction builders, Solana Pay helpers | Stubs that throw |
| `services/ai-level/` | Rules-first level suggester, LLM optional | Stub |
| `scripts/setup-devnet.sh` | Prints devnet steps, runs nothing | Safe to run |
| `scripts/seed-test-data.ts` | Fake fixtures, writes nothing | Stub |

---

## 3b. Vocabulary (v4)

- **Borrower** = anyone who earns verifiable income: `Merchant`, `Entrepreneur`,
  `Individual`. The v3 code still says `merchant`; read it as borrower until spec
  002 is applied.
- **Payee** = whoever the Pact pays (supplier, workshop, school, vendor). The v3
  code still says `supplier`.
- **Purpose** = closed order, invoice or accepted quote. Every Pact has one; no
  cash lines, and individuals only for productive or income-protecting purposes.
- Never pitch the individual flow as "personal loan" or "consumer credit"; see
  `docs/compliance.md` §4b for the honest risk.

---

## 4. Conventions

- **Code, comments, commits, branches, PR text:** English. Always.
- **User-facing product copy:** plain Venezuelan Spanish for the borrower, Spanish or
  English for the funder. Docs for the team: English.
- **Borrower UI never says** *wallet*, *blockchain*, *on-chain*, *PDA*,
  *transaction*, *hash*. She sees a level, a percentage, a pending close.
- **Amounts:** `u64` base units (devnet USDC, 6 decimals). Basis points for
  rates. Integer math only.
- **Time:** `i64` unix seconds; business dates as `yyyymmdd` in
  **America/Caracas** (UTC-4, no DST).
- **Commits:** Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`), one
  reviewable work unit each, tests and docs alongside behavior.
- **Enums:** append-only. Serialized by variant index.

---

## 5. Before you claim something is done

1. The acceptance criterion in `docs/tasks.md` is **observed**, not assumed.
2. `grep` for secrets returns nothing new.
3. No forbidden word entered the pitch or the README (`docs/compliance.md` §10).
4. Every new number has a source, or says **TBD**.
5. The remote is still absent (`git remote -v` prints nothing).
