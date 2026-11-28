# Changelog

All notable changes to this repository. Format loosely follows
[Keep a Changelog](https://keepachangelog.com/); versions are not released yet.

---

## [Unreleased] — devnet upgrade to the 23-instruction build (2026-11-28)

In-place upgrade of the existing devnet program. Program id unchanged; no new key
material was created and no program instruction was sent to devnet.

### Changed
- Devnet program `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G` upgraded from the
  v3 binary (436,912 bytes, 12 instructions) to the 23-instruction build compiled
  from commit `efa19b4` (749,864 bytes, 29 events). Upgrade signature
  `5kjVmPTtFrfXDk7RmFxGeutHLpc6nRCe9xi1hbXUUYBMipXeVARzGGxZfmQ6AJ41ef1cm5C3qq6r7BgujXMmzSJ6`,
  slot `527362731` (2026-11-28 17:29 Caracas). The deployed bytes were compared with
  the local build (`solana program dump` + `cmp -n 749864`): identical. Authority
  unchanged. See `docs/STATUS.md` § Devnet upgrade.
- `README.md`: banner, §1 code status, §3 flow, §4 demo table, §5 (now **built vs
  pilot vs roadmap**), §6 stack, §7 layout and §8 setup rewritten to the state that
  is verifiable today. Removed the false "panels are still stubs", "suite never
  executed" and "nothing has been built" claims; Pollar, Firecrawl and ElevenLabs are
  now stated as **not integrated**; live mode in `apps/web` is documented as
  read-only + unsigned instruction preparation.
- `docs/STATUS.md`: new dated section for the upgrade (signature, slot, data length,
  binary hash, authority, suite result) and the transport lesson; the 2026-11-27
  "written, never built" sections are kept as **historical**.
- `docs/judging-checklist.md`: S2 → 23 instructions, S3 → upgraded slot/signature,
  S6 → setup executed, S9 → Pollar removed, Coco track → pilot-only (manual/off-chain
  reconciliation, no finality claim), Agentic → conditional on the off-chain dry-run
  agent, Firecrawl/ElevenLabs → not integrated, repo-quality row → 31 passing.

### Fixed
- `scripts/demo-catalog.ts`: `escrow_order` is permissionless (no `merchant`
  argument, the merchant is only the fee payer) and rail B books the daily
  `caracasBusinessDate`, which is the only date the program accepts.
- `scripts/seed-catalog.ts`: `levelLimits` is a non-decreasing ladder
  (`0 / 100 / 250 / 500 / 500 / 500`), so `initialize_platform` accepts it; levels 4-5
  repeat level 3 and stay TBD.
- `scripts` typecheck (`pnpm exec tsc --noEmit -p scripts/tsconfig.json`) exits 0.

### Added
- `tests/fiapact.ts`: integration tests for `evaluate_pact` and the seven catalog and
  delivery-escrow instructions (`create_order`, `escrow_order`, `mark_shipped`,
  `confirm_delivery`, `expire_order`, `open_dispute`, `resolve_dispute`). Suite is now
  **31 passing / 0 failing**.
- `specs/010-devnet-release-runbook.md`: the devnet release runbook, its refutation and
  the funding/seeding GOs that authorised each step.

---

## [Unreleased] — v4 borrower generalization, docs only (2026-11-27)

The borrower is any earner with verifiable income: a shop (`Merchant`), an
entrepreneur, or an individual with regular income. **Docs and spec only; the
program, SDK, tests and apps are unchanged.**

### Added
- `specs/002-borrower-generalization.md`: `BorrowerProfile` (kind, KYB/KYC,
  income source, repay mode, close period), Pact purpose + payee + installment
  fields, 13-instruction list (`register_borrower`, `pay_payee`,
  `record_offchain_income`, `income_close`, new `pay_installment`), errors,
  events, SDK/test/app plan, rename-vs-add decision.
- `docs/onboarding-borrower.md` (replaces `docs/onboarding-merchant.md`).
- `docs/compliance.md` §4b: the personal profile and consumer-credit risk.
- `docs/assets/fiapact-board-v4.png` (logo v4, four directions, pending).

### Added (v4.1, 16:19)
- Spec 002 §7: on-chain levels (`evaluate_pact`, deterministic rules), 
  `BorrowerProfile` counters and KYC flag, `Config.level_limits` (US$100/250/500
  example), optional Token-2022 non-transferable reputation points, 17 events,
  public audit page with explorer links; tasks G7–G10.

### Changed
- README, AGENTS, product spec, data model (§1b), architecture (§0), demo
  script, tasks (G1–G6), judging checklist, brand, STATUS: three fictional
  personas (Carmen, Yusmary, Andreína), level 1 cap US$100 for every kind,
  new Cashea contrast, ENCOVI 2024 self-employment figure with its source.

---

## [Unreleased] — core implementation wave (2026-11-27)

Ten work units from `specs/001-core-implementation.md`, each its own local commit.
**Code only: nothing was compiled, tested against a cluster, or deployed.** See
`docs/STATUS.md` for the blockers and for what was actually executed.

### Added — program (`programs/fiapact`)

- Twelve instructions: `initialize_platform`, `register_merchant`,
  `register_funder`, `create_pact`, `confirm_terms`, `fund_pact`, `pay_supplier`,
  `repay_split`, `record_offchain_sale`, `daily_close`, `freeze_line`,
  `update_score`. No stub and no `TODO(impl)` remains.
- Program-derived escrow vault (`pact-vault` PDA owned by the `pact-authority`
  PDA) instead of an externally creatable token account.
- Program-side Caracas business date (`UTC-4`, integer calendar math) so rail-B
  sales cannot be backdated.
- Fixed factoring cost at funding (`outstanding = amount + floor(amount *
  discount_bps / 10_000)`), checked integer math throughout, and a
  reservation-aware rail-A cap (`outstanding - pending_repayment`).
- Errors appended to 6045 without renumbering; events grown to 12 with no PII.

### Added — SDK (`packages/sdk`)

- `borsh.ts`, `discriminator.ts`, `args.ts`, `account-codec.ts`: dependency-free
  encoding and decoding that mirror `state.rs` and the instruction arguments.
- `instructions.ts`: twelve real builders with explicit account metas, verified in
  Node against a stub for `@solana/web3.js`.
- `accounts.ts`: eight readers that check program owner and discriminator before
  decoding.

### Changed — tests

- `tests/fiapact.ts` is an executable lifecycle and negative suite, no longer
  `it.skip` shells. It has never run.

### Fixed

- **SDK discriminators were wrong.** The twelve builders hashed the camelCase IDL
  name (`sha256("global:createPact")`), so every hand-built instruction would have
  been rejected with `InstructionFallbackNotFound`. Anchor hashes the Rust handler
  identifier instead (`sha256("global:create_pact")`); the SDK now uses the exact
  snake_case names, and `packages/sdk/scripts/check-discriminators.mjs` fails if the
  SDK name set and the program's `pub fn` names ever diverge, or if any preimage
  stops being snake_case.

### Changed — docs

- `architecture.md`, `data-model.md`, `STATUS.md`, `tasks.md` and `README.md`
  aligned with the implementation, including the removal of the last claim that a
  payment unfreezes a line: there is no unfreeze in this MVP.

## [Unreleased] — pre-hackathon skeleton

### Added — documentation

- `README.md`: pitch, sourced problem statement, mermaid flow, stack, repo
  layout, devnet setup, demo placeholders (program ID / live link / video all
  **TBD**), and a *built vs demo vs roadmap* table.
- `AGENTS.md`: the seven hard rules verbatim, the GO-gated action list, the repo
  map, and the conventions.
- `docs/product-spec.md`: personas (Carmen is a **fictional pilot persona**),
  user stories with acceptance criteria, MVP / demo-only / roadmap scope and
  non-goals, and the positioning table against CredIA, FactorBridge and Cashea.
- `docs/architecture.md`: component diagram, the eight state accounts with fields
  and PDA seeds, the Pact state machine, the seven instructions (signers,
  accounts, args, checks, writes, events, errors), the error-code ranges, and the
  Solana Pay transaction-request sequence for `repay_split`.
- `docs/data-model.md`: on-chain vs off-chain split, ER diagram, what is hashed
  and why, time and nonce discipline, retention, and open questions.
- `docs/onboarding-funder.md` and `docs/onboarding-merchant.md`: sequence and
  state diagrams, what is collected where, and the failure paths that must be
  visible instead of silently handled.
- `docs/compliance.md`: pilot disclaimers, KYC/AML/sanctions and KYB controls,
  data minimization, human-in-the-loop matrix, explicit non-goals, route to
  production, and a banned-words table for the pitch.
- `docs/demo-script.md`: shot-by-shot storyboard, 2:52 master cut and 1:58 Pollar
  cut, with the on-chain proof required for each claim.
- `docs/judging-checklist.md`: Solana track qualification items and the partner
  tracks, each unchecked with where it would be satisfied, plus the May 2026
  evidence that shapes the prep.
- `docs/tasks.md`: Friday / Saturday / Sunday breakdown with owner placeholders,
  estimates, dependencies, acceptance criteria per task, the critical path, and
  the submission-day checklist.
- `docs/brand.md`: taglines, palette, tone, and the honest logo status — **v3 has
  five proposals (Ligadura, Gancho, Módulo, Corte, Por ciento) and Rafael has not
  picked one**. Plan B name: **Cornerpact**.
- `docs/STATUS.md`: what this pack did and did not do.
- `docs/assets/fiapact-board-v3.png`: the five-proposal brand board, copied
  unmodified from the pilot's brand material (the only asset copied from source).

### Added — skeleton (no implementation)

- Rust workspace (`Cargo.toml`, `rust-toolchain.toml`) and `Anchor.toml` pinned to
  **devnet** with a clearly marked placeholder program ID.
- `programs/fiapact/src/lib.rs`: the seven instruction stubs (`create_pact`,
  `fund_pact`, `pay_supplier`, `repay_split`, `daily_close`, `freeze_line`,
  `update_score`) with their account contexts, argument structs and
  `TODO(impl)` check lists. Bodies return `Ok(())`.
- `programs/fiapact/src/state.rs`: `Config`, `MerchantProfile`, `Score`,
  `FunderProfile`, `Pact`, `PactEscrow`, `DailyClose`, `SaleReceipt` plus the
  enums, with the seeds documented per account.
- `programs/fiapact/src/errors.rs`: error codes frozen from 6000.
- `programs/fiapact/src/events.rs`: one event per state change, no PII.
- `tests/fiapact.ts`: one Anchor test per instruction, **all `it.skip`**, each
  TODO naming the exact assertions.
- `apps/web/`: Next.js-style funder-panel stubs (landing, login, marketplace,
  Pact detail, portfolio).
- `apps/merchant/`: mini-app stubs (onboarding, Pact status, QR checkout, daily
  close) with the no-wallet-words rule stated in the app's README.
- `packages/sdk/`: `types.ts` mirroring the on-chain accounts, `pdas.ts` with
  seeds and split math, `instructions.ts` whose builders all throw, and
  `solana-pay.ts` with a working URI builder and a stubbed resolver.
- `services/ai-level/`: rules-first level suggester, deterministic, with an
  optional LLM path that may only rewrite the explanation.
- `scripts/setup-devnet.sh` (prints instructions, executes nothing),
  `scripts/seed-test-data.ts` (fake fixtures, writes nothing), `scripts/README.md`.
- Repo hygiene: `.gitignore` covering `.env*`, `*keypair*.json`, `id.json`,
  `target/`, `node_modules/`, `.anchor/`; `.env.example` with every value empty;
  root `package.json` with npm workspaces; `tsconfig.json`.

### Explicitly not done

- No implementation, no deploy, no keypair, no airdrop, no `npm install`, no
  pinned dependency versions, no git remote, no push, no submission.
- No logo chosen, no name locked, no level caps signed off. Those are Rafael's
  decisions, recorded as **TBD** where they matter.
