# Judging checklist

Derived from `hackathon-judging-excerpt.md` (the published Dev3Pack material,
reviewed 26 Nov 2026). **Only publish claims that are true at submission time.**
Every box below is unchecked because the skeleton is not implemented.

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
| S2 | Single Rust program, Anchor | `programs/fiapact/` — 12 instructions, `anchor build` clean | ✅ built |
| S3 | Deployed at least on devnet | program `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G`, deploy sig `45J8Fjs3Hkc2p3AA2WaSoLRXyuCjy9YUNXaWhS5K5QPrtA2G4rwMqE5Nz7dUfYHMsUR6Qy8u47pCujSLsHnqWa4D`, see `docs/STATUS.md` § Devnet deployment | ✅ deployed 2026-11-27 |
| S4 | Program address in the README | `README.md` §4 → `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G` (explorer link included) | ✅ done |
| S5 | Public GitHub repo | https://github.com/raor00/fiapact (public, main pushed 2026-11-27) | ✅ done |
| S6 | README with install/setup steps | `README.md` §6 + `scripts/setup-devnet.sh` | ✅ written, ⛔ unverified |
| S7 | Demo video under 3:00 | `docs/demo-script.md` (2:52 master) | ⛔ not recorded |
| S8 | Live demo link | `README.md` §4, `TBD` | ⛔ TBD |
| S9 | Bonus: considerable Solana SDK use | `Anchor` on chain, `@solana/web3.js`, `@solana/spl-token`, Solana Pay, Pollar `sendPayment` | 🟡 planned, stubs only |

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
| Deployment | Devnet deploy + address in README | program `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G` | ✅ deployed, app link still missing |
| Repo quality | Monorepo, no fake code, an executable test suite, rules in `AGENTS.md` | repo root | ✅ written (suite never executed: no toolchain, no install) |
| Depth in Solana and SDKs | PDA escrow, atomic split, SPL transfer with mint check, Solana Pay transaction request, Pollar | `docs/architecture.md` §4, §7 | ⛔ stubs |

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
  everything, and it is also the one that still needs Rafael's GO (Rule 3).
- **Submissions are due Sunday 29 November.** The slide says **07:00 UTC**; the notes
  say 7AM Paris / 2AM Caracas, and those three do not agree with each other (07:00
  Paris is 03:00 Caracas). Treat none of them as confirmed; the internal readiness
  deadline is **02:00 Caracas** until the dashboard says otherwise.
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
| **Best App Overall** | 2,500 / 1,500 / 1,000 USDC | Program on devnet, Pact with supplier disbursement, collection from sales, clear Venezuelan case | **Yes, if S2–S8 are green** |
| **Best DeFi App** | 250 USD | Payments and USDC, level-based credit, the Pact as an on-chain object, composition with Pollar / Coco / Solana Pay | **Yes, if the split and escrow are real** |
| **Best Agentic App** | 250 USD | Only if the agent genuinely proposes, waits for human confirmation and explains each movement | **Conditional — drop it if the agent is a mock** |
| **Dev3Pack Venezuela** | 500 USD (1st) | Venezuelan case, UCV station, local Spanish | **Yes** |
| **Coco Wallet** | 150 / 100 / 50 USD (300 total) | Mini app, identity and Pago Móvil — **only if it qualifies** | **Unknown — ask Friday at UCV** |
| **Pollar** | 350 / 150 USD | Funder email login + USDC send; **video ≤ 2:00** | **Yes, if the login and send actually work** |
| **Firecrawl** | 3 months Growth (1,197 USD per member) | BCV official rate + a parallel rate labelled unofficial, cached | **Conditional — only if integrated for real** |
| **ElevenLabs** | 3 months Scale (897 USD per member) | Voice notices to the borrower | **Conditional — only if the voice note earns its place** |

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

Everything here needs an explicit GO. None of it happens automatically.

- [ ] Program deployed on devnet; address in `README.md` §4 and in `Anchor.toml`.
- [ ] `git remote add` + public repo **only with GO** (there is no remote today).
- [ ] README spells out **built vs demo vs roadmap** and every number's source.
- [ ] Live demo link reachable from a phone on mobile data (not the venue Wi-Fi).
- [ ] Video ≤ 3:00 (≤ 2:00 if Pollar is claimed), captions on, devnet visible.
- [ ] Track buttons pressed: **only** the tracks in §3 marked Yes.
- [ ] `docs/compliance.md` read once more out loud: no "bank", no "yield", no
      "we are compliant".
- [ ] No secret in the repo: `git grep` for key material returns nothing.
- [ ] Submission time: the exact closing time is **not published** — submit with
      margin, in the morning if possible.
