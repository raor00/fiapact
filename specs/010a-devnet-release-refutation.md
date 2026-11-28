PROCEED WITH FIXES

# Spec 010a — Adversarial Refutation of the Devnet Release Runbook (`specs/010-devnet-release-runbook.md`)

**Audited against:** `HEAD = 24dcf2b` (2026-11-28, local read-only audit; zero devnet RPC calls executed, zero product files modified).  
**Role:** Designer / refuter only.  
**Target:** In-place devnet upgrade of `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G` from the deployed v3 binary (436,912 bytes, 12 instructions, slot 527007463) to the local v5 binary (`target/deploy/fiapact.so`, 750,056 bytes, 23 instructions in `target/idl/fiapact.json`) using `solana-cli 4.4.1` (Agave) and `anchor-cli 1.2.2`.

**Summary verdict:** **PROCEED WITH FIXES.** The on-chain program itself has **no remaining Critical/High money-path defects** from Spec 005 — commit `722ef75` closed F-01..F-07 and F-10..F-12 in `programs/fiapact/src/`, and commit `26b4041` synced the SDK. However, running `specs/010-devnet-release-runbook.md` **as written** will (1) almost certainly stall in Phase A on a ~4.27 SOL devnet shortfall without checking for stale buffers, (2) risk flaky writes or operator error in Phase B, (3) skip an on-chain verification that no v3 accounts would be bricked by the breaking `state.rs` layout changes, (4) leave stale/contradictory claims in `README.md` and `docs/judging-checklist.md` in Phase C, and (5) push a **non-compiling `scripts/demo-catalog.ts`** (`TS2353`) and a **guaranteed-failing `scripts/seed-catalog.ts`** (`InvalidLevelLimits`) to public `origin/main` in Phase D.

---

## 1. Findings Table

| ID | Area | Severity | Evidence | Minimal Fix |
| --- | --- | --- | --- | --- |
| **R-01** | Phase A/B SOL shortfall, rent formula & stale buffer check | **HIGH** | `docs/STATUS.md:286-295` shows `F93B9DZ…` received 3.50 SOL and spent `2.2203918` SOL (`(436,912 + 45 + 128) × 5,080` lamports/byte under SIMD-0437 Step 2), leaving **~1.28 SOL**. For `750,056` bytes at `5,080` lamports/byte, buffer rent (`37` B header → `3.8111` SOL) + extend delta (`45` B header → `1.5908` SOL, plus up to `+0.052` SOL for SIMD-0431 10 KiB rounding) + `0.10` SOL fees ≈ **~5.55 SOL** (**~4.27 SOL shortfall**). `specs/010:36-37` omits header bytes (`+37`/`+45`), never runs `solana program show --buffers -u devnet` (despite `target/deploy/fiapact-upgrade-buffer.json` existing on disk from Nov 27 16:20), and relies on `solana airdrop 2` (which `docs/STATUS.md:291-294` already proved is rate-limited on this IP) while forbidding any other wallet. | Add `solana program show --buffers -u devnet` to Phase A step 6 and close any stale `F93B9DZ…` buffer first. Compute rent with `<so_bytes + 37>` (buffer) and `<so_bytes + 45>` (ProgramData) plus `0.15` SOL fee/rounding buffer. Pre-authorize topping up `F93B9DZ…` (web faucet or approved local devnet transfer) before launching the executor. |
| **R-02** | Phase D pushes broken TypeScript & broken seed script to `origin/main` | **HIGH** | `26b4041` removed `merchant` from `EscrowOrderOptions` (`packages/sdk/src/instructions.ts:1004-1009`), but `scripts/demo-catalog.ts:454-462` still passes `merchant: input.carmen.publicKey` and `[input.carmen]` as signer: `pnpm exec tsc --noEmit -p scripts/tsconfig.json` **exits 2** (`TS2353` at `scripts/demo-catalog.ts:455:9`). `scripts/demo-catalog.ts:641` also still uses `caracasPeriodDate` instead of daily `caracasBusinessDate` (F-03). `scripts/seed-catalog.ts:147-156` still sends `levelLimits = [0n, 100, 250, 500, 0n, 0n]`, which `722ef75` (`programs/fiapact/src/lib.rs:128-135`) now rejects 100% of the time with `InvalidLevelLimits` (`6050`). Phase A/D never typechecks `scripts/` or `apps/web/`. | Fix `scripts/demo-catalog.ts:454-462,641` and `scripts/seed-catalog.ts:147-156` (set L4/L5 = `500`, matching L3 cap) in their own commit before Phase D. Add `pnpm exec tsc --noEmit -p scripts/tsconfig.json` and `pnpm --filter @fiapact/web typecheck` to Phase D pre-push gates. |
| **R-03** | Spec 005 F-09 still open in committed `HEAD` (`24dcf2b`) | **HIGH** | `git show HEAD:tests/fiapact.ts` has **0** tests for `evaluate_pact`, `create_order`, `escrow_order`, `mark_shipped`, `confirm_delivery`, `expire_order`, `open_dispute`, or `resolve_dispute` (+1,156 lines of tests and a 1-line `RegisterSupplier` error-code edit at `programs/fiapact/src/lib.rs:2683` are uncommitted in lane `5376a3f`). Phase A step 1 already gates on clean `programs/ tests/ packages/sdk/`. | Keep Phase A steps 1 and 5 as non-negotiable gates; explicitly verify in Phase A step 5 that the passing suite includes `evaluate_pact` and all 7 WU-2 catalog/escrow instructions (not just the old 18 v3 tests). |
| **R-04** | Phase B missing devnet RPC reliability flags & risky `program close <BUFFER>` syntax | **HIGH** | `specs/010:43` runs `solana program deploy ... -u devnet` without `--use-rpc` or `--max-sign-attempts`: uploading 750,056 bytes requires ~835 `Write` txs, which frequently drop packets over TPU/QUIC on public `api.devnet.solana.com` and exhaust the default 5 retries. `specs/010:44` runs `solana program close <BUFFER> -u devnet`; pasting the program ID by mistake targets the executable program instead of a buffer. | Pass `--use-rpc --max-sign-attempts 10` in Phase B step 2. Change Phase B step 3 recovery to `solana program close --buffers -u devnet` (after verifying `solana program show --buffers -u devnet` lists only `F93B9DZ…` buffers), which can never close the executable program. |
| **R-05** | Breaking v3→v5 account-layout diff with no on-chain emptiness check | **HIGH** | `git diff c9849bd..HEAD -- programs/fiapact/src/state.rs` breaks binary layouts of `Config` (+48 B `level_limits`), `MerchantProfile` (reshaped + 18 fields; `Score` retired), `Pact` (+7 fields), `DailyClose` (+`on_time`), and `SaleReceipt` (+`sku_tagged`). `docs/STATUS.md:307-309` asserts zero devnet accounts were created beyond the deploy, but Phase A never checks on-chain. If a v3 `Config` PDA (`["config"]`) exists on devnet, upgrading in place permanently bricks it (`initialize_platform` uses `init`). | Add a read-only check in Phase A step 6 verifying the `Config` PDA (`["config"]` for `2mNnRw…`) does not exist on devnet (and `getProgramAccounts` count is `0`). If any v3 state account exists, **STOP** and do not upgrade in place. |
| **R-06** | Phase C "built vs demo vs roadmap" overclaims and missed stale sections | **MEDIUM** | (1) `specs/010:52` says `apps/web` has "live mode against localnet" without stating that `LiveAdapter` (`apps/web/lib/chain/live/live-adapter.ts:5-14`, `apps/web/README.md:41,64`) is **read-only + unsigned instruction prep** and never signs or sends. (2) Phase C omits 4 still-stub/unbuilt items claimed elsewhere in `README.md`/`docs/judging-checklist.md`: Solana Pay endpoint (`packages/sdk/src/solana-pay.ts:59-63` throws), `services/ai-level` (`services/ai-level/src/rules.ts:46-51` placeholder caps `100/300/1000`), `apps/merchant` (unused legacy v3 skeleton), and `FixedInstallments`/`Weekly` (`lib.rs:504-506` rejects `FixedInstallments`; `722ef75` made rail B daily-only). (3) `specs/010:52,57` only updates `README.md` §4/§5, leaving `README.md` top banner (L5–15: "12 instructions", "panels are still stubs"), §1 code-status box, §3 mermaid (`update_score` removed, `pay_installment`, `weekly`), §6 (`TODO_PIN_BEFORE_INSTALL`, Pollar/Firecrawl/ElevenLabs), §7 (`12 instructions`), and `docs/judging-checklist.md:54,99` ("suite never executed", Coco track "Unknown — ask Friday at UCV") contradicting the updated sections. | Qualify `apps/web` live mode as **read-only + unsigned instruction preparation (no connected signer)**. List Solana Pay endpoint, `services/ai-level`, `apps/merchant`, `FixedInstallments`, and `Weekly` close honestly as stub/roadmap/screen-only. Expand Phase C's `README.md` and `docs/judging-checklist.md` edit checklist to cover banner, §1, §3, §6, §7, and checklist §2/§3 (including Coco Wallet track). |
| **R-07** | Phase C/D secret scan misses API tokens, history, and `.env.example` check | **MEDIUM** | `specs/010:59,66` only scans the working tree for `BEGIN … PRIVATE KEY` and 64-byte integer arrays. It omits common token prefixes (`sk_`, `ghp_`, `github_pat_`, `AIza`, `AKIA`), omits scanning the **98 commits** in `origin/main..HEAD` (`c9849bd..HEAD`), and leaves `.env.example` emptiness as prose without a command. (Verified clean today across working tree and all 98 commits.) | In Phase D step 2, add: (a) `rg -n '^[A-Z0-9_]+=.+' .env.example` (must be empty), (b) history scan over `git log -p origin/main..HEAD` with expanded API-key regex, and (c) `git log origin/main..HEAD --grep='Co-Authored-By' --oneline` (must be empty). |
| **R-08** | `Anchor.toml` wallet path missing & `/tmp/run-suite.sh` assumes `/tmp/fiapact-wu2.json` | **MEDIUM** | `Anchor.toml:31` points to `~/.config/solana/fiapact-devnet.json`, which does **not exist** locally (`solana config get` uses `/Users/oviedo/.config/solana/id.json` = `F93B9DZ…`). `/tmp/run-suite.sh:4,12-13` uses `/tmp/fiapact-wu2.json` (present today, not documented in runbook) and kills any validator on `--rpc-port 8940`. | Keep Phase B strictly on `solana program deploy` (never `anchor upgrade`). In Phase A step 5, note `/tmp/fiapact-wu2.json` is an existing throwaway localnet keypair (abort if missing; do not regenerate) and verify no other lane's validator is active after step 1 clears. |
| **R-09** | Phase A step 4 omits existing SDK fixture/history checks & dirty-HEAD warning | **LOW** | `pnpm run check:discriminators` emits a non-fatal warning when `programs/fiapact/src/lib.rs` differs from `HEAD` (`"checks use the committed source"`). `packages/sdk` also provides `check:fixtures` and `check:history` (`26b4041`), which catch account-order and event-decoder drift that discriminator checks miss. | In Phase A step 4, confirm the `differs from HEAD` warning does **not** appear, and run `pnpm --filter @fiapact/sdk run check:fixtures` and `check:history` alongside `check:discriminators`. |

---

## 2. Detailed Verification by Check

### Check 1 — Will Phase B Upgrade Succeed as Written?

- **Auto-extend & max program size (VERIFIED OK):**
  - Local `solana --version` is `solana-cli 4.4.1 (src:d0fa2d44; feat:9fd5a0b5, client:Agave)`. `solana program deploy --help` confirms `--no-auto-extend` exists and auto-extend is **on by default**.
  - Local `target/deploy/fiapact.so` is `750,056` bytes (~7.15% of Solana's 10 MiB `10,485,760`-byte `MAX_PERMITTED_DATA_LENGTH`). Auto-extend handles growth from `436,912` → `750,056` bytes in place without a manual `solana program extend`.
- **Authority & program keypair (VERIFIED OK):**
  - Local `solana config get`: `RPC URL: https://api.devnet.solana.com`, `Keypair Path: /Users/oviedo/.config/solana/id.json`.
  - Local `solana address`: `F93B9DZgiWS6mYr5mcjCncMuVqMpAUaHBL6oduRZsSjg` (matches `docs/STATUS.md:284`).
  - Local `solana address -k target/deploy/fiapact-keypair.json`: `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G` (matches `declare_id!` at `programs/fiapact/src/lib.rs:28` and both entries in `Anchor.toml:19,22`).
  - `Anchor.toml:31` (`wallet = "~/.config/solana/fiapact-devnet.json"`) does not exist on disk (**R-08**), so Phase B must stay on `solana program deploy` and never substitute `anchor upgrade`.
- **SOL math & shortfall (FAILS AS WRITTEN — R-01):**
  - `docs/STATUS.md:286,288` records `436,912` deployed bytes and `2.2203918` SOL rent. Exact check: `(436,912 + 45 ProgramData header + 128 storage overhead) × 5,080` lamports/byte (Agave SIMD-0437 Step 2) = `2,220,391,800` lamports = `2.2203918` SOL exactly.
  - For `750,056` bytes at `5,080` lamports/byte:
    - Temporary buffer (`37`-byte header): `(750,056 + 37 + 128) × 5,080 = 3.81112268` SOL (refunded automatically upon successful upgrade).
    - Extended ProgramData (`45`-byte header): `(750,056 + 45 + 128) × 5,080 = 3.81116332` SOL → permanent extend delta = **`1.59077152` SOL** (up to `+0.052` SOL if rounded to a 10 KiB boundary under SIMD-0431).
    - Upfront wallet requirement with `0.10` SOL tx-fee margin (~835 writes): **`~5.55 SOL`** (or `~7.51 SOL` if devnet rent were 6,960).
  - Remaining balance in `F93B9DZ…` per `docs/STATUS.md:288,293` (`3.50 - 2.2204`) is **`~1.28 SOL`** → expected **`~4.27 SOL` shortfall**. Because `solana airdrop` was already rate-limited on every attempt on 2026-11-27 (`docs/STATUS.md:291-294`) and the runbook forbids using any other wallet, Phase A step 6 will almost certainly stall unless Rafael pre-authorizes funding `F93B9DZ…`.
  - Additionally, `target/deploy/fiapact-upgrade-buffer.json` (Nov 27 16:20) exists on disk; Phase A must inspect `solana program show --buffers -u devnet` first.
- **Flags & buffer recovery (NEEDS FIX — R-04):**
  - Add `--use-rpc --max-sign-attempts 10` to `solana program deploy`.
  - Use `solana program close --buffers -u devnet` (after verifying authority = `F93B9DZ…` via `solana program show --buffers -u devnet`) rather than `solana program close <BUFFER>` to eliminate the risk of accidentally passing the program ID.
  - Optional post-upgrade verification (`solana program dump ...` + `cmp -n <so_bytes>`) is correct: `-n <so_bytes>` properly ignores any trailing zero padding in ProgramData.

---

### Check 2 — Spec 005 (`F-01..F-12`) Verification Against `HEAD` (`24dcf2b`)

| Spec 005 ID | Original Severity | Status in `HEAD` (`24dcf2b`) | Evidence (`file:line`) |
| --- | --- | --- | --- |
| **F-01** `escrow_order` permissionless | Critical | **CLOSED** | `programs/fiapact/src/lib.rs:1600-1661`, `:3189-3247` (`722ef75`); SDK synced in `packages/sdk/src/instructions.ts:1004-1050` (`26b4041`). |
| **F-02** `daily_close` sets `has_late_close` + `DayClosed.on_time` | Critical | **CLOSED** | `programs/fiapact/src/lib.rs:1390-1410`, `programs/fiapact/src/events.rs:137-138` (`722ef75`); SDK synced (`26b4041`). |
| **F-03** Rail B daily-only on-chain | Critical | **CLOSED** (on-chain); **STALE** in script | `programs/fiapact/src/lib.rs:1142-1145` (`722ef75`); test updated (`99dd142`). Script `scripts/demo-catalog.ts:641` still calls `caracasPeriodDate(..., closePeriod)` (**R-02**). |
| **F-04** `register_supplier` validates `settlement` `TokenAccount` | High | **CLOSED** | `programs/fiapact/src/lib.rs:225`, `:2681-2685` (`722ef75`); SDK synced (`26b4041`). Uncommitted lane `5376a3f` refines `:2683` to emit `@ FiapactError::WrongSupplier`. |
| **F-05** Non-ATA funder refund in `ExpireOrder` / `ResolveDispute` | High | **CLOSED** | `programs/fiapact/src/lib.rs:3446-3451`, `:3607-3612` (`722ef75`). |
| **F-06** Ghost `InventoryPosition` on refunds | High | **CLOSED** | `stamp_inventory` stamps `borrower`, `listing`, `bump` on every path (`programs/fiapact/src/lib.rs:86-92`, `:1775`, `:1909`, `:1987`, `:2172`, `:2259`). Minor non-blocking note: refund paths still run `init_if_needed` (creating a valid zero-qty PDA at caller/officer rent). |
| **F-07** `resolve_dispute` `orders_refunded_not_shipped` | High | **CLOSED** | Removed in `722ef75`; `programs/fiapact/src/lib.rs:2279-2285` increments only `disputes_lost`. |
| **F-08** `scripts/demo-catalog.ts` runtime/typecheck | High | **REGRESSED / OPEN** (**R-02**) | `1fe73da` fixed `evaluatePactStep`, distinct buyer, and repayment volume, but `26b4041` removed `merchant` from `EscrowOrderOptions` without updating `scripts/demo-catalog.ts:454-462` → `tsc --noEmit -p scripts/tsconfig.json` fails (`TS2353` at `:455:9`). |
| **F-09** WU-2 + `evaluate_pact` integration tests | High | **OPEN in `HEAD`** (**R-03**) | `git show HEAD:tests/fiapact.ts` has 0 tests for `evaluate_pact` and the 7 WU-2 instructions (in flight, uncommitted in lane `5376a3f`). Does not block *preparing* the runbook because Phase A steps 1 & 5 gate on it, but **must land and pass before Phase B**. |
| **F-10** `FreezeLine` pact ownership | Medium | **CLOSED** | `programs/fiapact/src/lib.rs:2340-2345` (`722ef75`). |
| **F-11** Monotonic `level_limits`, positive windows, orderable listing | Medium | **CLOSED** (on-chain); **BROKEN** in seed script (**R-02**) | On-chain closed at `programs/fiapact/src/lib.rs:124-135`, `:180-183`, `:295-299`. `scripts/seed-catalog.ts:147-156` still passes `[0n, 100, 250, 500, 0n, 0n]`, guaranteed to fail `initialize_platform` with `InvalidLevelLimits` (`6050`). |
| **F-12** `pact.state == Funded` in `expire_order` / `resolve_dispute` | Medium | **CLOSED** | `programs/fiapact/src/lib.rs:1830-1833`, `:2111-2114` (`722ef75`). |

**Conclusion for Check 2:** Zero Critical/High **on-chain program** bugs remain open in `programs/fiapact/src/` once lane `5376a3f` commits its test suite (F-09) and passes Phase A step 5. The remaining High defects live in `scripts/` (**R-02**) and block Phase D (not Phase B).

---

### Check 3 — Account-Layout Compatibility With Existing Devnet Accounts

- Comparing the deployed v3 commit (`c9849bd`) against `HEAD` (`git diff c9849bd..HEAD -- programs/fiapact/src/state.rs`) confirms **incompatible, breaking layout changes** in all 5 mutable core v3 accounts:
  1. `Config`: appends `level_limits: [u64; 6]` (+48 bytes).
  2. `MerchantProfile`: removes `kyb_hash`, `attested_gmv`, `cap_per_pact`; inserts 18 v4/v5 fields; `Score` account removed.
  3. `Pact`: inserts `purpose_kind`, `installment_amount`, `installment_every_days`, `next_due_at`, `order: Option<Pubkey>`, `has_late_close`, `evaluated`.
  4. `DailyClose`: inserts `on_time: bool`.
  5. `SaleReceipt`: inserts `sku_tagged: bool`.
- `docs/STATUS.md:307-309` explicitly records that **no devnet transaction occurred beyond the program deploy and SOL funding transfer**, and `specs/010:76` forbids seeding in this runbook.
- **Gap (R-05):** Phase A never verifies on-chain that the `Config` PDA (`["config"]`) is absent on devnet. Adding that single read-only check guarantees an in-place upgrade cannot silently brick an existing v3 `Config` account.

---

### Check 4 — Accuracy of Phase C "Built vs Demo vs Roadmap" Wording

- **Confirmed accurate against code:**
  - **23 on-chain instructions** (`target/idl/fiapact.json`), covering platform/market/supplier/listing/borrower/funder registration, Pact lifecycle, catalog escrow (`create_order`, `escrow_order`, `mark_shipped`, `confirm_delivery`, `expire_order`, `open_dispute`, `resolve_dispute`), `repay_split`, `record_offchain_sale`, `daily_close`, `evaluate_pact`, `freeze_line`.
  - **On-chain restock instructions (G20–G23) not built:** 0 restock instructions in `target/idl/fiapact.json`; `services/restock-agent` is offline `--dry-run` only with no live RPC/signer (`services/restock-agent/README.md:5-8`).
  - **Pollar, Firecrawl, ElevenLabs absent:** `rg -i 'pollar|firecrawl|elevenlabs' apps/ services/ packages/ scripts/` returns only 1 TODO bullet in `apps/merchant/README.md:38`.
  - **KYC/KYB simulated & Coco rail simulated:** confirmed in `apps/web/README.md:42`, `apps/web/lib/rails/coco/simulated-adapter.ts`, and `apps/web/scripts/check-copy.mjs:206-232` (`pnpm --filter @fiapact/web check:copy` exits 0 across 132 files).
  - **Compliance copy rules (`docs/compliance.md` §10):** Phase C introduces no banned words (`bank`, `yield`, `investors`, `guaranteed`, `custodian`, `USDT`, `reputation points`).
- **False claims / omissions to fix in Phase C (R-06):**
  1. **"live mode against localnet" (`specs/010:52`)** omits that `apps/web` `LiveAdapter` (`apps/web/lib/chain/live/live-adapter.ts:5-14`) is **read-only + unsigned instruction preparation** and never signs or sends transactions.
  2. **Omitted stubs / roadmap pieces:**
     - Solana Pay transaction-request endpoint (`packages/sdk/src/solana-pay.ts:59-63` throws `"not implemented yet"`; QR checkout in `apps/web` is a screen simulation).
     - `services/ai-level` (`services/ai-level/src/rules.ts:46-51` is a placeholder stub with outdated `100/300/1000` caps, unwired).
     - `apps/merchant` (`apps/merchant/README.md:3` is an unused v3 skeleton; borrower UI lives in `apps/web/app/borrower/*`).
     - `Individual` / `FixedInstallments` (`programs/fiapact/src/lib.rs:504-506` rejects `FixedInstallments` with `KindNotAllowed`; Andreína is screen-only) and `Weekly` close (daily-only on-chain since `722ef75`).
  3. **Stale doc sections left contradicting Phase C edits:** `README.md` banner (L5–15), §1 code-status callout (L67–70), §3 mermaid (L131–136 still shows `pay_installment`, `weekly`, and removed `update_score`), §6 stack (L198–208 still says `TODO_PIN_BEFORE_INSTALL`, `12` builders, Pollar/Firecrawl/ElevenLabs), §7 layout (L242–245 says `12 instructions`, `12 events`), and `docs/judging-checklist.md:54,99` ("suite never executed"; Coco Wallet track `"Unknown — ask Friday at UCV"`).

---

### Check 5 — Phase D (Push) Secret Leak & Broken-Push Audit

- **Secrets & hygiene scan of current repo and full 98-commit history (`c9849bd..HEAD`):**
  - `git ls-files | rg -i 'keypair|id\.json|\.env$'`: **0 hits**.
  - `.env.example` non-empty assignments (`rg -n '^[A-Z0-9_]+=.+' .env.example`): **0 hits**.
  - Private keys, 64-byte arrays, common API tokens (`sk_live_`, `sk_test_`, `ghp_`, `github_pat_`, `AIza`, `xox[baprs]-`, `AKIA…`) across working tree and full `git log -p c9849bd..HEAD`: **0 hits**.
  - `Co-Authored-By` trailers in `c9849bd..HEAD`: **0 hits**.
  - Mainnet RPC/mint references in config/code: **0** (all occurrences are explicit refusal guards or comments).
  - Note: untracked `.tmp-probe/` and uncommitted edits in `apps/web/` are not pushed by `git push origin main`, provided the executor honors §5 (never `git add -A`/`.`).
- **What IS broken if pushed today:**
  - `scripts/demo-catalog.ts:455` fails TypeScript compilation (`TS2353`), and `scripts/seed-catalog.ts:147-156` fails on-chain `initialize_platform` (`InvalidLevelLimits`) — see **R-02**.
  - Phase C/D's secret scan regex should be broadened and run against `origin/main..HEAD` history + `.env.example` — see **R-07**.

---

## 3. Minimal Pre-Execution Checklist (Before Launching Executor)

1. **Resolve R-01 (SOL):** Pre-authorize funding `F93B9DZ…` up to `≥ 6.0` devnet SOL (or check `solana program show --buffers -u devnet` for recoverable SOL first).
2. **Patch `specs/010-devnet-release-runbook.md`:** Apply R-01 (buffer check + `+37`/`+45` rent formula), R-04 (`--use-rpc --max-sign-attempts 10`, `solana program close --buffers`), R-05 (verify `Config` PDA absent on devnet), R-06 (full `README.md`/`judging-checklist.md` truth pass + read-only live-mode wording), R-07 (history secret scan + `.env.example` check), R-08 (`/tmp/fiapact-wu2.json` note), R-09 (`check:fixtures`/`check:history`).
3. **Wait for lane `5376a3f` (R-03):** Confirm F-09 tests and `lib.rs:2683` are committed and clean before Phase A starts.
4. **Fix `scripts/` before Phase D (R-02):** Sync `scripts/demo-catalog.ts` and `scripts/seed-catalog.ts` so `pnpm exec tsc --noEmit -p scripts/tsconfig.json` exits `0` before pushing `origin/main`.
