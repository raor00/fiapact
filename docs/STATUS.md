# Status — pre-hackathon pack

Snapshot of what this pack delivered and what is still open. **The bootstrap
instructions are implemented; the Pact lifecycle is still stubbed.** Solana
devnet only, test data only, no real money.

---

## Done in this pack

| Deliverable | State |
| --- | --- |
| `README.md` — pitch, sourced problem, mermaid flow, stack, layout, devnet setup, demo placeholders, built/demo/roadmap table, status badge | ✅ written |
| `AGENTS.md` — seven hard rules verbatim, GO-gated list, repo map, conventions | ✅ written |
| `docs/product-spec.md` | ✅ written |
| `docs/architecture.md` | ✅ written |
| `docs/data-model.md` | ✅ written |
| `docs/onboarding-funder.md` | ✅ written |
| `docs/onboarding-merchant.md` | ✅ written |
| `docs/compliance.md` | ✅ written |
| `docs/demo-script.md` — 2:52 master + 1:58 Pollar cut | ✅ written |
| `docs/judging-checklist.md` | ✅ written |
| `docs/tasks.md` — Fri/Sat/Sun, owners, deps, acceptance, submission checklist | ✅ written |
| `docs/brand.md` — logo status: 5 proposals, **pending pick** | ✅ written |
| `CHANGELOG.md` | ✅ written |
| Brand board PNG copied to `docs/assets/` | ✅ copied, unmodified |
| Root config: `Anchor.toml` (devnet), `Cargo.toml`, `package.json`, `rust-toolchain.toml`, `tsconfig.json` | ✅ skeleton |
| `.gitignore` (`.env*`, `*keypair*.json`, `id.json`, `target/`, `node_modules/`, `.anchor/`) | ✅ written |
| `.env.example` with every value empty | ✅ written |
| `programs/fiapact/` — `lib.rs`, `state.rs`, `errors.rs`, `events.rs` | ✅ every instruction implemented (no build or test run yet) |
| `initialize_platform`, `register_merchant`, `register_funder` | ✅ implemented (no build or test run yet) |
| `create_pact`, `confirm_terms`, program-derived `pact-vault` | ✅ implemented (no build or test run yet) |
| `fund_pact`, `pay_supplier` (funder obligation, supplier-only disbursement) | ✅ implemented (no build or test run yet) |
| `repay_split` (rail A atomic split, nonce burn, reservation-aware cap) | ✅ implemented (no build or test run yet) |
| `record_offchain_sale`, `daily_close` (rail B booking and settlement) | ✅ implemented (no build or test run yet) |
| `freeze_line`, `update_score` (officer freeze, upgrade gate) | ✅ implemented (no build or test run yet) |
| `tests/fiapact.ts` — one test per instruction, all `it.skip` | ✅ skeleton (12 implemented-instruction cases added, still skipped) |
| `apps/web/` — 5 route stubs + README | ✅ skeleton |
| `apps/merchant/` — 4 route stubs + README | ✅ skeleton |
| `packages/sdk/` — types, PDAs, instruction stubs, Solana Pay helpers + README | ✅ skeleton |
| `services/ai-level/` — rules-first stub + README | ✅ skeleton |
| `scripts/` — `setup-devnet.sh` (prints only), `seed-test-data.ts` (writes nothing), README | ✅ skeleton |
| Local commit(s), no remote | ✅ see `git log` |

---

## Open — needs Rafael's GO

| Item | Why it is blocked | Where tracked |
| --- | --- | --- |
| Build, test and deploy the program | No toolchain on this machine; deploy needs Rafael's GO | `docs/STATUS.md` verification table, `docs/tasks.md` F9–F10 |
| `anchor deploy` to devnet + real program ID | Rule 6; burns a program ID | `docs/tasks.md` F10 |
| `solana-keygen new`, `solana airdrop` | Rule 6; creates key material | `scripts/setup-devnet.sh` (prints only) |
| `npm install` / pin dependency versions | Rule 6; network-heavy | every `package.json` says `TODO_PIN_BEFORE_INSTALL` |
| GitHub remote, public repo, push | Rule 3 | `README.md` §4, `docs/judging-checklist.md` S5 |
| Hackathon submission | Rule 3 | `docs/tasks.md` D6 |
| Record the video | Needs a deployed program and fixtures | `docs/demo-script.md` |
| Logo pick (5 proposals) | Rafael decides | `docs/brand.md` §2 |
| Name lock: Fiapact vs **Cornerpact** | Instagram handle unverified | `docs/brand.md` §1 |
| Level caps and demo basis points | Two conflicting design value sets; pick one | `docs/onboarding-merchant.md` §3, `services/ai-level/src/rules.ts` |

---

## Open — engineering questions this pack surfaced

1. ~~`Config` initialization has no instruction.~~ **Resolved:**
   `initialize_platform` creates `Config` once per deployment, signed by the
   platform authority. `docs/architecture.md` §4.1.
2. **Anchor version.** Proposal v3 says Anchor 1.2.2. `Cargo.toml` and
   `Anchor.toml` carry it with a `TODO(verify)` because it was never confirmed
   against the registry. Do not build against an unverified version pin.
3. **Level cap conflict.** The pack brief says level 1 at ~US$100; the compliance
   research used tier 1 = US$300, tier 2 = US$1,000 as design values. One table
   must win. See `docs/onboarding-merchant.md` §3.
4. **Supplier ATA creation.** Created at `pay_supplier` time, or pre-created during
   onboarding? Affects the demo's click count. `docs/data-model.md` §6.
5. **Salt storage for `kyb_hash`.** Where it lives and who can read it during the
   demo. `docs/data-model.md` §6.
6. **Sanctions verdict on chain.** Store the boolean verdict, only the hash, or
   both? Current shape does both. `docs/data-model.md` §6.
7. **Coco.** Whether the mini app qualifies for the local track, who does KYC for
   residents, and whether Solana signing exists at all. Four questions for Friday
   at UCV — `docs/tasks.md` F11, `docs/onboarding-funder.md` §6.
8. **POS connector.** A real connector is out of scope; the demo may use a seeded
   export, which must be said out loud in the video.
   `docs/onboarding-merchant.md` §6.
9. ~~No `Draft -> Listed` transition exists.~~ **Resolved:** `confirm_terms`
   moves `Draft -> Listed`, signed by `Pact.terms_attestor`, which for the pilot
   must be `Config.compliance_authority`. The chosen design is (b): an on-chain
   record of *who* confirmed. See `docs/architecture.md` §3 and §4.5.
10. ~~No instruction initializes `MerchantProfile` / `FunderProfile`.~~
    **Resolved:** `register_merchant` and `register_funder` do it, both restricted
    for the pilot to `Config.compliance_authority`. A second registration for the
    same owner fails on the `init` PDA rather than silently re-issuing. See
    `docs/architecture.md` §4.2–4.3.
11. **`workspace:*` depends on the package manager.** `apps/web`, `apps/merchant`,
    `packages/sdk` and `services/ai-level` reference each other with
    `"workspace:*"`, which is a pnpm / Yarn-Berry protocol, **not** npm's. Whoever
    runs the first install must confirm the package manager and rewrite the
    protocol if npm is chosen. Nothing was installed for this pack, and no
    dependency was changed here.

---

## Verification performed for this pack

| Check | Result |
| --- | --- |
| `git remote -v` empty | verified before and after the commit |
| Secret patterns (`PRIVATE KEY`, `BEGIN`, seed phrases, `sk_`, `pk_`, long base58 key blobs, API key literals) | grepped, see the close-out report |
| No `.env`, no `*keypair*.json`, no `id.json` in the tree | verified |
| Mainnet references in config files | none; `Anchor.toml` is `devnet`, `localnet` allowed |
| Forbidden company/store references | none; only fictional personas, third-party integration names, and cited public research |
| Every figure traceable to a source, otherwise `TBD` | checked document by document |
| Program ID placeholder | base58-decodes to **32 bytes** (43 chars) in `Anchor.toml` ×2 and `declare_id!` |
| `.env.example` | every assignment is empty; devnet/default notes live only in comments |
| Brand asset | only `fiapact-board-v3.png` copied; no source markdown copied |
| `.atl/` untouched | yes (and git-ignored) |
| `.codegraph/` ignored | yes, added to `.gitignore` as derived local state |
| `repo/`, `AGENTS copy.md`, `PACK-INFO.md`, `TREE.txt` | left untracked, unmodified, not committed |
| Rust compile / `anchor build` | **not run** — no `cargo`/`rustc` on this machine and installation is not authorized |
| `anchor test` | **not run** — same missing toolchain, no `node_modules` |
