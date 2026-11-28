# Spec 010 — Devnet release runbook (program upgrade, docs truth pass, push)

Status: **runbook, authorized by Rafael on 2026-11-28 (~12:30 Caracas)**: "armalo todo y envía a un agente a desplegar y corregir todo ello". Scope of that GO: upgrade the existing devnet program in place, fix the stale docs, push `main` to the existing public repo. Orchestrator: Claude (audits every phase). Executor: DeepSeek lane. Refuter: Neon.

**Not authorized by this runbook (each needs its own GO):** hackathon submission, new program keypair or new program id, any new key material written to disk (including demo actor keypairs for devnet seeding), using any wallet other than the CLI default devnet wallet, mainnet anything, force-push, repo visibility change, hosting/domain/account creation (live demo link).

---

## 0. Facts this runbook relies on (verified 28 Nov, 12:20 Caracas)

| Fact | Value / evidence |
| --- | --- |
| Program id (must not change) | `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G` (`declare_id!`, `Anchor.toml` ×2) |
| Deployed on devnet today | v3 binary, 436,912 bytes, 12 instructions, slot 527007463 (`docs/STATUS.md` § Devnet deployment) |
| Local build | `target/deploy/fiapact.so` 750,056 bytes (11:34), 23 instructions in `target/idl/fiapact.json` |
| Upgrade authority | `F93B9DZgiWS6mYr5mcjCncMuVqMpAUaHBL6oduRZsSjg` = CLI default keypair (`solana config get`, RPC `https://api.devnet.solana.com`) |
| Program keypair backup | `~/.config/solana/fiapact-program-2mNnRw.json` (mode 600). An **upgrade does not need it**; never regenerate it |
| CLI | solana-cli 4.4.1 (Agave). `program deploy` auto-extends ProgramData (flag `--no-auto-extend` exists, do not pass it) |
| Spec 005 money-path fixes | `722ef75`; integration tests for catalog/escrow (F-09) being finished **right now** by lane `5376a3f` (uncommitted `programs/fiapact/src/lib.rs`, `tests/fiapact.ts`) |
| Remote | `origin` = `https://github.com/raor00/fiapact.git`, public; `main` is 95+ commits ahead of `origin/main` (`c9849bd`) |
| Known doc drift | `README.md` §4 ("panels are still stubs", live demo TBD), `docs/STATUS.md` ("Pact lifecycle still stubbed", 12 instructions), `docs/judging-checklist.md` (S2 says 12 instructions; S9/tracks claim Pollar) |

## 1. Phase A — preflight (local + read-only devnet). STOP and report at the end.

1. **Wait for the core lane.** Loop (check every 2 min, max 90 min): `git status --short programs/ tests/ packages/sdk/` must be empty. Do not edit, stash, or commit those files yourself. If still dirty after 90 min, report and stop.
2. Record `git rev-parse HEAD` = **release commit**. Everything below must be built from that exact commit (no uncommitted change under `programs/`, `packages/sdk/`, `tests/`).
3. `anchor build` (Anchor 1.2.2). Then:
   - `solana address -k target/deploy/fiapact-keypair.json` == program id. If the file is missing or differs, **stop** (do not run `anchor keys sync`, do not create a keypair).
   - `rg -n 'declare_id' programs/fiapact/src/lib.rs` == program id.
   - `jq '.instructions|length' target/idl/fiapact.json` and `ls -l target/deploy/fiapact.so` (record bytes).
4. `pnpm run check:discriminators` passes against the fresh IDL; `pnpm --filter @fiapact/sdk typecheck` clean.
5. Full suite on a **fresh** local validator (pattern of `/tmp/run-suite.sh`: `solana-test-validator --reset` with the fresh `.so`, ts-mocha `tests/fiapact.ts`). Record `N passing, M failing`. **Any failing test blocks Phase B.**
6. Devnet read-only checks:
   - `solana program show 2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G -u devnet` → authority must be `F93B9DZ…`, record data length.
   - `solana balance -u devnet` (default wallet).
   - Compute need: rent for the buffer (`solana rent <so_bytes> -u devnet`) + extend delta (`solana rent <so_bytes>` minus current ProgramData rent) + 0.1 SOL fees. Record the number.
   - If balance < need: try `solana airdrop 2 -u devnet` at most 3 times (rate limits are expected). Do **not** use any other wallet. If still short, report the exact shortfall and stop.
7. Report (≤10 lines): release commit, so bytes, ix count, suite result, discriminators, authority, balance vs need. **Then stop and wait for the orchestrator's "GO Phase B".**

## 2. Phase B — upgrade in place (only after "GO Phase B")

1. Re-check `git rev-parse HEAD` still equals the release commit for `programs/` (`git diff --stat <release> -- programs/` empty) and the `.so` was not rebuilt from a different tree.
2. `solana program deploy target/deploy/fiapact.so --program-id 2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G -u devnet` (default wallet is fee payer and upgrade authority). No `--no-auto-extend`. Do not pass a program keypair path.
3. On failure: do not retry blindly. Run `solana program show --buffers -u devnet`; if a buffer was left, record its address and recover SOL with `solana program close <BUFFER> -u devnet` (only buffers whose authority is `F93B9DZ…`). Report the exact error.
4. Verify: `solana program show 2mNnRw… -u devnet` → data length ≥ local `.so` bytes, `Last Deployed In Slot` newer than 527007463, authority unchanged. Optionally `solana program dump 2mNnRw… -u devnet /tmp/fiapact-devnet.so` and compare the first `<so_bytes>` bytes with `cmp -n <so_bytes>`.
5. Record the upgrade signature, slot, and data length.

## 3. Phase C — docs truth pass (commit locally)

Only these files: `README.md`, `docs/STATUS.md`, `docs/judging-checklist.md`, `CHANGELOG.md`. Do not touch `docs/storyboard-v2.md` (another lane's untracked file) or any spec. Rules: every claim must be clickable/verifiable today; nothing aspirational ticked.

- `README.md` §4 table: program id unchanged; add "Upgraded on devnet 2026-11-28, slot …, signature …, 23 instructions"; remove "panels are still stubs" (panels exist in `apps/web`, fixture mode by default, live mode against localnet); live demo link stays **TBD**; video stays **TBD**. Add/refresh a built / demo / roadmap table that states plainly:
  - Built and tested: catalog escrow (create/escrow/ship/confirm/expire/dispute/resolve), level evaluation, sale split, daily close, freeze — with the exact suite count from Phase A.
  - Demo-only / simulated: the restock agent runs **off-chain in dry-run** (`services/restock-agent`), the on-chain restock instructions (G20–G23) are **not built**; KYC/KYB screens are simulated; Coco rail is simulated settlement.
  - Not integrated (do not claim): Pollar, Firecrawl, ElevenLabs.
- `docs/STATUS.md`: add a dated "2026-11-28 devnet upgrade" section (values from Phase B), mark the old "written, never built" sections as historical (do not delete history).
- `docs/judging-checklist.md`: S2 → 23 instructions; S3 → upgraded slot/signature; S9 and track table: Pollar **No** (not integrated), Agentic **conditional → only if presented as off-chain dry-run agent, honestly labelled**, Firecrawl/ElevenLabs **No**.
- `CHANGELOG.md`: one entry for the upgrade.
- Gates: `pnpm --filter @fiapact/web check:copy` still exits 0 (README is not scanned, but run it anyway); secret scan `rg -l --hidden -g '!node_modules' -g '!target' -g '!.git' -e 'BEGIN [A-Z ]*PRIVATE KEY' -e '\[\s*\d{1,3}(\s*,\s*\d{1,3}){63}\s*\]' .` returns nothing.
- Commit only those paths: `docs: record the 2026-11-28 devnet upgrade and the built vs demo truth`. Conventional commit, no AI attribution.
- Report and **stop; wait for "GO Phase D"**.

## 4. Phase D — push (only after "GO Phase D")

1. `git fetch origin` then `git merge-base --is-ancestor origin/main main` must succeed (fast-forward only). If not, stop and report; never force.
2. Pre-push checks: secret scan above; `git ls-files | rg -i 'keypair|id\.json|\.env$'` empty (`.env.example` is allowed only if every value is empty).
3. `git push origin main`. Only committed history goes out; other lanes' uncommitted files are untouched by a push.
4. Report: pushed range `old..new`, `git rev-list --count origin/main..main` == 0.

## 5. Hard rules for the executor

- Never `git add -A` / `.` / `commit -a`, `stash`, `reset`, `clean`, `checkout -- <path>`, `--no-verify`, `--force`.
- Never edit `programs/`, `packages/sdk/`, `tests/`, `services/`, `apps/` (other lanes own them).
- Never print, copy, cat or move any keypair file. Never create one.
- Devnet only (`-u devnet` explicit on every `solana` call that touches a cluster). Never mainnet.
- Never run `initialize_platform`, `initialize_market`, seed scripts or any program instruction on devnet in this runbook: seeding needs new demo actor keys and is a **separate GO**.

---

## 6. Addendum after Neon refutation (`specs/010a-devnet-release-refutation.md`, `f0909b2`) — binding, overrides §1–§5 where they differ

Orchestrator re-verified on 2026-11-28: wallet `F93B9DZ…` balance **1.27659508 SOL** on devnet; Config PDA `7xHhAvWRqjSohChNkfWkb6ELTqbiuKJZ4gNFx9mjCCYS` **does not exist** on devnet (nothing to migrate); `solana program show --buffers -u devnet` lists **no buffers**; `pnpm exec tsc --noEmit -p scripts/tsconfig.json` fails (`scripts/demo-catalog.ts(455,9) TS2353`).

- **R-01 (SOL):** need ≈ 5.55 SOL upfront (buffer 3.811 refunded on success + extend delta 1.591 + fees). Shortfall ≈ 4.3 SOL. Phase A step 6: airdrop attempts as written; if still short, report the exact shortfall and stop. Funding from any other wallet requires a separate GO relayed by the orchestrator. Before deploy, run `solana program show --buffers -u devnet` (`target/deploy/fiapact-upgrade-buffer.json` exists locally from 27 Nov; do not print or delete it).
- **R-02 (broken scripts, blocks Phase D):** new Phase C0, before docs: fix `scripts/demo-catalog.ts` to the `26b4041` SDK (`EscrowOrderOptions` has no `merchant`; escrow is permissionless; use the daily `caracasBusinessDate` instead of `caracasPeriodDate` at ~L641) and `scripts/seed-catalog.ts` `levelLimits` to a monotonic vector accepted by `initialize_platform` (`[0, 100, 250, 500, 500, 500]` USDC in base units; no new design figures: L4/L5 repeat L3 and are documented as TBD). Gate: `pnpm exec tsc --noEmit -p scripts/tsconfig.json` exits 0. Allowed paths for C0: `scripts/demo-catalog.ts`, `scripts/seed-catalog.ts`, `scripts/lib/**` only. Commit `fix(scripts): follow the permissionless escrow and validated level limits`.
- **R-03 (tests):** Phase A steps 1 and 5 stay hard gates; the passing suite must include `evaluate_pact` and the 7 WU-2 instructions (`create_order`, `escrow_order`, `mark_shipped`, `confirm_delivery`, `expire_order`, `open_dispute`, `resolve_dispute`). List the test names covering them in the report.
- **R-04 (flags):** Phase B command becomes `solana program deploy target/deploy/fiapact.so --program-id 2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G --use-rpc --max-sign-attempts 10 -u devnet`. Recovery uses `solana program close --buffers -u devnet` only after confirming every listed buffer authority is `F93B9DZ…`. Never pass the program id to `program close`. Never `anchor upgrade` / `anchor deploy` (Anchor.toml wallet path does not exist).
- **R-05 (layouts):** add to Phase A step 6: `solana account 7xHhAvWRqjSohChNkfWkb6ELTqbiuKJZ4gNFx9mjCCYS -u devnet` must return AccountNotFound; if it exists, stop.
- **R-06 (truth pass scope):** live mode in `apps/web` = **read-only + unsigned instruction preparation, never signs or sends**. Also list as stub/roadmap/screen-only: Solana Pay transaction-request endpoint (`packages/sdk/src/solana-pay.ts` throws), `services/ai-level` (placeholder caps), `apps/merchant` (legacy v3 skeleton), `FixedInstallments` (rejected by the program) and `Weekly` close (rail B is daily-only). Cover README top banner, §1, §3 mermaid (no `update_score`, no `pay_installment`, no weekly), §6, §7 and `docs/judging-checklist.md` §2 (L54 "suite never executed") and §3 (Coco track: state the honest current status: simulated rail inside Fiapact, no live Coco integration).
- **R-07 (secrets):** Phase D step 2 adds: `rg -n '^[A-Z0-9_]+=.+' .env.example` empty (if sandbox blocks reading it, report instead of skipping); `git log -p origin/main..HEAD | rg -n -e 'BEGIN [A-Z ]*PRIVATE KEY' -e 'sk_live_' -e 'ghp_' -e 'github_pat_' -e 'AIza[0-9A-Za-z_-]{30,}' -e 'AKIA[0-9A-Z]{16}'` empty; `git log origin/main..HEAD --grep='Co-Authored-By' --oneline` reported (not rewritten: history is not rewritten in this runbook).
- **R-08:** suite runner `/tmp/run-suite.sh` uses the existing throwaway localnet key `/tmp/fiapact-wu2.json`; abort if missing (do not regenerate). It kills the validator on port 8940: only run after the core lane has committed and stopped its own runs.
- **R-09:** Phase A step 4 also runs `pnpm --filter @fiapact/sdk run check:fixtures` and `check:history`; the `differs from HEAD` warning must not appear.

## 7. Funding GO (Rafael, 2026-11-28 ~12:35 Caracas) — binding

Rafael authorized exactly one devnet-only funding transfer: **≈4.5 devnet SOL from `3uFYUqXtjHpQCxpoQxSYuJ1dgtkPDT2uH1wmK87iAgUQ` to `F93B9DZgiWS6mYr5mcjCncMuVqMpAUaHBL6oduRZsSjg`**, for the in-place upgrade only.

1. Locate the keypair file for `3uFY…` among the existing local Solana keypairs (`~/.config/solana/*.json`) by comparing `solana-keygen pubkey <file>` output only. Never `cat`, print, copy, move or commit the file; never write its path into the repo.
2. `solana balance 3uFYUqXtjHpQCxpoQxSYuJ1dgtkPDT2uH1wmK87iAgUQ -u devnet`. If it holds less than 4.6 SOL, transfer what leaves ≥0.1 SOL in it and report the new shortfall.
3. `solana transfer F93B9DZgiWS6mYr5mcjCncMuVqMpAUaHBL6oduRZsSjg 4.5 --from <that file> --fee-payer <that file> --allow-unfunded-recipient -u devnet` (recipient is funded; flag is harmless). Record the signature and both balances after.
4. Allowed only on devnet (`-u devnet` explicit). No other transfer, no other wallet, no mainnet. Report the signature in Phase A's report; the signature goes into `docs/STATUS.md` in Phase C (address + signature only).

## 8. Devnet seeding GO (Rafael, 2026-11-28 ~12:50 Caracas: "Sí hazlo todo") — Phase E, after Phase D

Authorized: create **test-only demo actor keypairs for devnet** and seed the upgraded program so the demo can run live on devnet. Runs only after Phase B is verified (Phase C/D may go first).

1. Keys: `solana-keygen new --no-bip39-passphrase --silent -o ~/.config/solana/fiapact-<actor>.json` for exactly `aurora`, `carmen`, `luis` (the paths `scripts/seed-catalog.ts` documents). Never overwrite an existing file (check first; if it exists, reuse it). `chmod 600`. Never print, cat, copy into the repo, or commit them. The officer / platform authority is the CLI wallet `F93B9DZ…`. Record **public keys only**.
2. Funding: transfer ≤0.3 devnet SOL to each actor from `F93B9DZ…` (`-u devnet`, `--allow-unfunded-recipient`). Keep ≥0.5 SOL in `F93B9DZ…`. If short, `solana airdrop` attempts only; report shortfall.
3. Seed: read `scripts/seed-catalog.ts` header first; dry-run, then `--send` against devnet with the actor key paths. USDC: use whatever test mint the script expects for devnet (devnet only, test tokens, "dólares digitales de prueba"); if the script needs a mint that the platform authority cannot mint on devnet, stop and report instead of improvising a token. Then run the happy path with `scripts/demo-catalog.ts` (dry-run first, then `--send`) so devnet holds a real event trail: PactFunded → OrderEscrowed → OrderShipped → DeliveryConfirmed → EscrowReleased → SaleSplit → DayClosed → PactEvaluated/LevelChanged where the script supports it.
4. Record in `docs/STATUS.md` (Phase C file, new commit `docs: record the devnet demo seed`): Config/Market/Supplier/Listing/Pact/Order PDAs, actor public keys, and the transaction signatures with cluster-aware explorer links. Public data only.
5. Do not change `apps/web` code or commit any `.env*`. Report the env values a presenter must set locally for live devnet mode (`NEXT_PUBLIC_*` names and public values only).
6. Test mint (covered by the same GO): `scripts/seed-catalog.ts` needs `--mint <test-usdc-mint>` whose authority we hold (Circle's devnet USDC cannot be minted). Create one 6-decimal SPL test mint with `F93B9DZ…` as mint authority (`spl-token create-token --decimals 6 -u devnet`; if the CLI needs a mint keypair file, keep it under `~/.config/solana/`, chmod 600, never in the repo). Docs call it **"test USDC mint (devnet, Fiapact-controlled, no value)"**, never Circle USDC. Mint test tokens only to Luis and Carmen via `--fund-test-tokens` with the amounts the script/fixtures already use (no new figures).
