# Judging checklist

Derived from `hackathon-judging-excerpt.md` (the published Dev3Pack material,
reviewed 26 Nov 2026). **Only publish claims that are true at submission time.**
Rows are updated to the 2026-11-28 devnet state: the program is built, tested,
upgraded **and seeded** on devnet, and the web app (landing showcase, guided flow,
PWA shell) is built and runs locally — while the **public app URL, the demo video
and the submission itself are still open**.

> Rule we hold ourselves to: a checkbox is only ticked when someone can click a
> link and see the thing. "We plan to" is not a tick.

---

## 1. Solana track qualification (required for Best App Overall and, in practice, every Solana track)

Published requirements: project name and short description; a **single Rust
program** (Quasar, Anchor, Pinocchio or vanilla) deployed **at least on devnet**;
**contract addresses in the README**; a **public repo** with README and setup;
**demo video and live link, under 3 minutes**. Bonus: considerable use of Solana
libraries and SDKs.

| # | Requirement | Where it is satisfied | Status |
| --- | --- | --- | --- |
| S1 | Project name + short description | `README.md` §1 | ✅ written |
| S2 | Single Rust program, Anchor | `programs/fiapact/` — **23 instructions**, `anchor build` (anchor-cli 1.2.2) clean, `target/idl/fiapact.json` | ✅ built |
| S3 | Deployed at least on devnet | program `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G`; **upgraded in place 2026-11-28 17:29 Caracas**, slot `527362731`, signature `5kjVmPTtFrfXDk7RmFxGeutHLpc6nRCe9xi1hbXUUYBMipXeVARzGGxZfmQ6AJ41ef1cm5C3qq6r7BgujXMmzSJ6`; original deploy 2026-11-27 `45J8Fjs3…` — see `docs/STATUS.md` § Devnet upgrade | ✅ deployed, bytes verified against the local build (`cmp -n 749864`) |
| S4 | Program address in the README | `README.md` §4 → `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G` (explorer link included) | ✅ done |
| S5 | Public GitHub repo | https://github.com/raor00/fiapact (public since 2026-11-27) | ✅ done; later commits still wait for their own push GO |
| S6 | README with install/setup steps | `README.md` §8 + `scripts/setup-devnet.sh` | ✅ written and executed on this machine 2026-11-27/28 (build, 31-test suite, devnet upgrade) |
| S7 | Demo video under 3:00 | `docs/demo-script.md` | ⛔ not recorded |
| S8 | Live demo link | `README.md` §4, `TBD` | ⛔ TBD |
| S9 | Bonus: considerable Solana SDK use | `Anchor` 1.2.2 on chain; `@solana/web3.js`, `@solana/spl-token`; PDA derivation, SPL transfers, Borsh codecs, discriminator/account/event checks in `packages/sdk` (23 builders, 29 event decoders) | 🟡 real SDK depth; **no** Solana Pay endpoint, **no** Pollar |

**Why S3/S4 matter more than anything else here:** in Dev3Pack May 2026, **29 of
the 30** projects in the Top 30 had an executable program deployed, versus **42 %**
of the rest. The single exception declared a **token mint** instead of a program
address and entered on product and impact. So: **send the program address, not a
mint**.

---

## 2. Published evaluation signals (FAQ, Nov 2026)

The FAQ states two stages — everyone is scored, then the Top 100 gets a deeper
review with **code inspection**, **founder-market fit** and **live demo
verification** — on **Product** and **Technical** rubrics. The weight of each
criterion is **not published**.

| Signal (FAQ wording) | How we answer it | Where | Status |
| --- | --- | --- | --- |
| Eligibility | Solana track, single Anchor program, devnet | `README.md` §4, `Anchor.toml` | ✅ met (repo public, program deployed) |
| Product clarity | One sentence, one diagram, one flow: concrete purpose → named funder → payee → own income repays | `README.md` §2 | ✅ written |
| Real-world impact | Credit gap for people who earn (shops, entrepreneurs, earners), sourced Findex + ENCOVI numbers, three fictional pilot personas | `docs/product-spec.md` §1 | ✅ written |
| Demo quality | Shot-by-shot storyboard with an on-chain proof per claim | `docs/demo-script.md` | ⛔ not recorded |
| Deployment | Devnet deploy + address in README | program `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G`, seeded with Pact #1 and the Pact #2 level-up | ✅ deployed and seeded; the app is built and runs locally, public URL still missing |
| Repo quality | Monorepo, no fake code, an executable test suite, rules in `AGENTS.md` | repo root | ✅ suite **executes**: 31 passing / 0 failing (`tests/fiapact.ts`, 3,129 lines) |
| Depth in Solana and SDKs | PDA escrow, atomic split, SPL transfer with mint check, order escrow with dispute windows, level evaluation | `docs/architecture.md` §4, §7, `packages/sdk` | ✅ on chain; Solana Pay transaction request and Pollar: **not implemented** |

The May 2026 founder said on a podcast that in May an AI judge filtered first and
humans reviewed after, and that "product matters more than technology". That
describes **May**, and it is not the November rubric. Treat it as a hint, not a
rule.

---

## 2b. Kickoff facts (27 Nov 2026, dashboard unconfirmed)

From the Dev3Pack kickoff session (<https://www.youtube.com/watch?v=yqjWEMdvfgg>),
as reported by Rafael. Nothing here is confirmed against the submission dashboard
yet, and the deadline below is deliberately not pinned to a timezone.

- **Judging split: 60 % AI code and product review, 40 % local judges.** The
  majority of the score is decided by a model reading this repository: README, code,
  tests and docs have to stand on their own, with no narrator and no demo to lean on.
- **A public open-source GitHub repo is mandatory**, and "the repo was missing or
  private" is called out as a common failure mode. This is the gate that can cost
  everything, and it is also the one that was resolved on 2026-11-27 (public, MIT).
- **Submissions are due Sunday 29 November.** The kickoff slide says **07:00 UTC**,
  which is **03:00 Caracas** (UTC-4) and **08:00 Paris** (CET, UTC+1). Rafael's notes
  say 7AM Paris / 2AM Caracas, which is **06:00 UTC** — one hour earlier than the
  slide, and consistent with itself. Neither is confirmed while the dashboard is
  unchecked, so the internal readiness deadline stays at the earlier of the two:
  **02:00 Caracas**.
- Teams of **1–4**; the submission **may be in Spanish**; **prior projects are
  allowed only if built on Solana with new features added** (not our case: Fiapact is
  new); **multiple tracks are allowed but focus is better**; a **separate devnet
  wallet with faucet tokens is recommended**; office hours are Saturday with **no
  announced time**.

---

## 3. Tracks — only claim what actually runs

The FAQ asks teams to opt in only to tracks they genuinely integrate, because
judges check. Rewards are from the dashboard as of 26 Nov 2026.

| Track | Reward | Our fit in the pilot | Claim it? |
| --- | --- | --- | --- |
| **Best App Overall** | 2,500 / 1,500 / 1,000 USDC | Program on devnet, Pact with payee disbursement, collection from sales, clear Venezuelan case | **Yes, if S2–S8 are green** (S7/S8 are open) |
| **Best DeFi App** | 250 USD | Payments and test USDC, level-based credit, the Pact as an on-chain object, order escrow + atomic split | **Yes** — the split and the escrow run on chain |
| **Best Agentic App** | 250 USD | Only if the agent genuinely proposes, waits for human confirmation and explains each movement | **Conditional** — only if presented as the **off-chain dry-run** restock agent (`services/restock-agent`), honestly labelled; drop it if it would be a mock |
| **Dev3Pack Venezuela** | 500 USD (1st) | Venezuelan case, UCV station, local Spanish | **Yes** |
| **Coco Wallet** | 150 / 100 / 50 USD (300 total) | Mini app, identity and Pago Móvil — **only if it qualifies** | **Pilot only**: the Pago Móvil rail is embedded inside Fiapact, reconciled manually/off-chain, no real bolívares moved, no finality claim, supplier bolívar payout blocked and unverified. **No** live Coco integration; eligibility still unconfirmed |
| **Pollar** | 350 / 150 USD | Funder email login + USDC send; **video ≤ 2:00** | **No** — not integrated |
| **Firecrawl** | 3 months Growth (1,197 USD per member) | BCV official rate + a parallel rate labelled unofficial, cached | **No** — not integrated |
| **ElevenLabs** | 3 months Scale (897 USD per member) | Voice notices to the borrower | **No** — not integrated |

**Out of scope, do not claim:** Solana Mobile / Seeker (needs native Android) and
Byte (not a game).

Piling on partner tracks did not help the overall ranking in May. Opt in to what
is used, and use it where it is natural.

---

## 4. May 2026 evidence that shapes our prep

| Fact (public gallery, 386 projects, May 2026) | What we do about it |
| --- | --- |
| 29/30 of the Top 30 had a deployed program vs 42 % of the rest | Send the **program address**, deployed on devnet, in the README |
| `lending/credit` was the core of **11** projects; **2** reached the Top 30 (18 %) | Credit is a crowded, winnable lane: differentiate explicitly and technically |
| Remittances as the central theme: **0 of 30** in the Top 30 | The diaspora funder is an **example**, never the story |
| CredIA (#17, Ecuador) scored sales with level-based small lines and manual payment registration | We make **the sale itself** pay, atomically, and we say it in one line |
| FactorBridge (Peru, outside the Top 30) matched invoices with buyers | We disburse to the **payee** and collect from the borrower's own incoming money |
| The only Top-30 project without a deployed program had declared a token mint | No token, no mint: a program address only |

---

## 5. Submission-day checklist

Five boxes are already true and dated; everything still open below needs an explicit
GO and none of it happens automatically. Everything that is checked is checked
against the repository, not against a plan.

- [x] Program deployed on devnet; address in `README.md` §4 and in `Anchor.toml`.
      Upgraded in place 2026-11-28 (slot `527362731`), bytes compared against the build.
- [x] Public repo exists: `origin` = https://github.com/raor00/fiapact, public since
      2026-11-27 (later commits, including the 2026-11-28 upgrade, still need their
      own push GO).
- [x] Devnet demo seed run: test USDC mint, Pact #1 (partial rail A, US$72.00 left)
      and Pact #2 (`Repaid` → `EvaluatePact` → level 1 → 2). Signatures in
      `docs/STATUS.md` § Devnet demo seed.
- [x] Web app built and runnable locally: 23 routes, landing showcase, `/start`
      guided flow, daylight borrower UI, PWA shell, 3 API routes.
- [x] README spells out **built vs pilot vs roadmap** (`README.md` §5) and every
      number's source (`§2`).
- [ ] Live demo link reachable from a phone on mobile data (not the venue Wi-Fi).
      **No public URL is deployed yet.**
- [ ] Video ≤ 3:00 (≤ 2:00 if Pollar is claimed), captions on, devnet visible.
      **Nothing recorded yet.**
- [ ] Track buttons pressed: **only** the tracks in §3 marked Yes.
- [ ] `docs/compliance.md` read once more out loud: no "bank", no "yield", no
      "we are compliant".
- [ ] No secret in the repo: `git grep` for key material returns nothing.
- [ ] Submission time: the exact closing time is **not published/confirmed** — submit
      before the internal readiness deadline (**02:00 Caracas**, the earlier of the
      slide's 07:00 UTC = 03:00 Caracas and Rafael's 06:00 UTC = 02:00 Caracas).
