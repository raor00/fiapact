# Spec 005 — Adversarial Implementation Refutation (`HEAD = f1dd85f`)

**Status:** Adversarial static & money-path review against committed `HEAD` (`f1dd85f`, 2026-11-28 ~11:22 Caracas, UTC-4).
**Role:** Designer/refuter only (no product code modified).
**Scope audited:** `programs/fiapact/src/{lib.rs,state.rs,errors.rs,events.rs}`, `packages/sdk/src/{instructions.ts,pdas.ts,market-pdas.ts,market-types.ts,events.ts}`, `scripts/{seed-catalog.ts,demo-catalog.ts}`, `tests/fiapact.ts`, `target/deploy/fiapact.so`, vs `specs/003-execution-review.md`.

---

## 1. Executive Verdict

**DO NOT UPGRADE DEVNET YET.** Committed `HEAD` (`f1dd85f`) contains **3 Critical** and **6 High** confirmed bugs in money paths, evaluation rules, and demo scripts — including a **permanent funder fund-lock** in `escrow_order`, a **broken late-close check** that lets late borrowers level up, a **Weekly vs Daily deadline contradiction** that freezes weekly borrowers on day 2, and **zero integration tests** in `tests/fiapact.ts` for `evaluate_pact` or any WU-2 catalog/escrow instruction.

| # | Area | Severity | Classification | One-Line Finding |
| --- | --- | --- | --- | --- |
| F-01 | `escrow_order` signer & atomicity | **CRITICAL** | **Confirmed Bug** | Requires `merchant: Signer`, breaking atomic `fund_pact + escrow_order` and letting a silent borrower trap funder USDC in `pact_vault` forever. |
| F-02 | `daily_close` late settlement | **CRITICAL** | **Confirmed Bug** | Computes `close.on_time` but never sets `pact.has_late_close = true`; late borrowers still level up in `evaluate_pact`. |
| F-03 | `Weekly` vs `Daily` close deadline | **CRITICAL** | **Confirmed Bug** | `record_offchain_sale` books `Weekly` under Monday, but `daily_close` and `evaluate_pact` check `caracas_day_end_unix` (Monday 23:59:59) — freezing Yusmary on Tuesday. |
| F-04 | `register_supplier` settlement | **HIGH** | **Confirmed Bug** | Takes unchecked `settlement: Pubkey` arg instead of validating a real `TokenAccount` on `Config.usdc_mint` owned by `supplier_owner`; typo/wrong mint bricks escrow release. |
| F-05 | Funder refund account mismatch | **HIGH** | **Confirmed Bug** | `FundPact` accepts any funder-owned token account, while `ExpireOrder` / `ResolveDispute` require canonical ATA; non-ATA funders cannot be refunded if ATA does not exist. |
| F-06 | `InventoryPosition` init on refund | **HIGH** | **Confirmed Bug** | `ExpireOrder` and `ResolveDispute` run `init_if_needed` unconditionally, charging rent and creating zero-pubkey ghost `InventoryPosition` PDAs even on refund paths. |
| F-07 | Dispute refund supplier counter | **HIGH** | **Confirmed Bug** | `resolve_dispute` (`supplier_bps = 0`) falsely increments `orders_refunded_not_shipped` on an order that was `Shipped`. |
| F-08 | `scripts/demo-catalog.ts` runtime bugs | **HIGH** | **Confirmed Bug** | Passes non-existent `dailyCloseAddress` to `evaluatePact` (crashes Anchor when `--fee-vault` omitted), never repays Pact to `Repaid` (level-up never runs), and self-pays as Carmen. |
| F-09 | Missing WU-2 / `evaluate_pact` runtime tests | **HIGH** | **Needs Runtime Test** | `tests/fiapact.ts` has **0** tests for `evaluate_pact`, `create_order`, `escrow_order`, `mark_shipped`, `confirm_delivery`, `expire_order`, `open_dispute`, or `resolve_dispute`. |
| F-10 | `FreezeLine` cross-borrower Pact check | **MEDIUM** | **Confirmed Bug** | `FreezeLine` never checks `pact.merchant == merchant_profile.owner`; officer can mutate Borrower B's Pact under Borrower A's profile/event. |
| F-11 | Unvalidated config/listing bounds | **MEDIUM** | **Confirmed Bug** | `initialize_platform` never validates `level_limits` (and `seed-catalog.ts` sets L4/L5 = `0`, bricking L4 borrowers); `initialize_market` allows `<= 0` windows; `create_listing` allows `lead_time_hours == 0` (`ship_by == now`) and `min_order_qty > qty_available`. |
| F-12 | `expire_order` / `resolve_dispute` Pact state guard | **MEDIUM** | **Confirmed Bug** | Neither instruction checks `pact.state == PactState::Funded` before setting `Cancelled` / `SupplierPaid`. |
| F-13 | Devnet binary growth & SOL rent | **HIGH** | **Needs Runtime Test** | `target/deploy/fiapact.so` is **751,808 bytes** (+314,896 bytes vs deployed v3 436,912 bytes); upgrade will fail without `solana program extend` + ~7.5 devnet SOL upfront. |
| F-14 | `escrow_order` destination & SDK discriminators | **INFO** | **False Positive** | `order_vault` and `pact_vault` PDA seeds + mints prevent misrouting; `pnpm run check:discriminators` passes 23/23 instructions + 12/12 accounts against IDL. |

---

## 2. Detailed Findings & Minimal Fixes

### F-01 — `escrow_order` Signer Breaks Atomicity & Creates Permanent Fund Lock
- **Severity:** Critical | **Status:** Confirmed Bug
- **Evidence:**
  - `programs/fiapact/src/lib.rs:1558`, `:3109-3135` (`EscrowOrder` requires `pub merchant: Signer<'info>`).
  - `packages/sdk/src/instructions.ts:1002-1044` (`escrowOrder` marks `merchant` signer; no `fundAndEscrow` bundler).
  - `scripts/demo-catalog.ts:413-443` (separate tx for `fund_pact` signed by Luis, then `escrow_order` signed by Carmen).
  - `programs/fiapact/src/lib.rs:848` (`pay_supplier` rejects `CatalogOrder`) and `:1808-1963` (`expire_order` rejects `OrderState::Draft`).
- **Impact:**
  1. Luis cannot atomically bundle `fund_pact + escrow_order` in one transaction without Carmen's signature (violating `specs/003` §6/§7 and `docs/PROMPT-COMPLETO-v2.txt` G15).
  2. Once Luis calls `fund_pact`, funds sit in `pact_vault` (`PactState::Funded`, `OrderState::Draft`). If Carmen refuses to sign `escrow_order`, **no instruction can refund Luis or advance the order** — funds are locked permanently.
- **Minimal Fix:** Make `EscrowOrder` permissionless: remove `merchant: Signer<'info>` (derive `purchase_order` seed from `pact.merchant.as_ref()` and check `purchase_order.merchant == pact.merchant` + `pact.order == Some(purchase_order.key())`), remove `mut` from `pact` (it is only read), update `packages/sdk/src/instructions.ts` + add `fundAndEscrow`, and bundle `fund_pact + escrow_order` in one transaction in `scripts/demo-catalog.ts`.

### F-02 — `daily_close` Never Marks `pact.has_late_close = true` on Late Settlement
- **Severity:** Critical | **Status:** Confirmed Bug
- **Evidence:**
  - `programs/fiapact/src/lib.rs:1356-1364`: `close.on_time = now <= caracas_day_end_unix(close.close_date);` — `contract.has_late_close` is never updated.
  - `programs/fiapact/src/lib.rs:1394-1405` (`evaluate_pact` Case A only checks `close.state == CloseState::Open`) and `:1459` (Case B relies solely on `pact.has_late_close`).
  - `programs/fiapact/src/events.rs:125-138` (`DayClosed` omits `on_time: bool`).
- **Impact:** Any borrower who misses her close deadline and settles later (`close.state = Settled`, `close.on_time = false`) before a crank calls `evaluate_pact` bypasses Case A completely, keeps `pact.has_late_close == false`, and **earns a level-up on a late Pact**.
- **Minimal Fix:** In `daily_close` (`lib.rs:1363`), set:
  ```rust
  let on_time = now <= caracas_day_end_unix(close.close_date);
  close.on_time = on_time;
  if !on_time {
      contract.has_late_close = true;
  }
  ```
  Append `pub on_time: bool` to `DayClosed` in `events.rs` and `packages/sdk/src/events.ts`.

### F-03 — `Weekly` Close Contradiction Freezes Weekly Borrowers on Tuesday
- **Severity:** Critical | **Status:** Confirmed Bug
- **Evidence:**
  - `programs/fiapact/src/lib.rs:46-56`, `:1115-1117`: `record_offchain_sale` uses `caracas_period_date(now, merchant_profile.close_period)` — mapping all Mon–Sun sales for a `Weekly` borrower to `close_date = Monday`.
  - `programs/fiapact/src/lib.rs:75-77`, `:1363`, `:1398`: `daily_close` and `evaluate_pact` both compare `now` against `caracas_day_end_unix(close.close_date)` = **Monday 23:59:59 UTC-4**.
  - `tests/fiapact.ts:1575-1671` tests `record_offchain_sale` for a weekly borrower, but never calls `daily_close` or `evaluate_pact` on it.
- **Impact:** Any `Weekly` borrower (Yusmary) recording a sale Tue–Sun is **immediately past `caracas_day_end_unix(monday)`**. Calling `evaluate_pact` freezes her immediately and `daily_close` marks `on_time = false`.
- **Minimal Fix:** Either (a) **recommended per `specs/003-execution-review.md` §3.2**: enforce `ClosePeriod::Daily` on-chain in `record_offchain_sale` (replace `caracas_period_date` with `caracas_business_date(now)` and remove `Weekly` test), OR (b) add `caracas_period_end_unix(close_date, period)` (`+ 7` days for `Weekly`, `+ 1` day for `Daily`) and pass `merchant_profile` to `DailyCloseCtx` so `daily_close` and `evaluate_pact` share the exact same deadline function.

### F-04 — `register_supplier` Stores Unvalidated `settlement: Pubkey`
- **Severity:** High | **Status:** Confirmed Bug
- **Evidence:**
  - `programs/fiapact/src/lib.rs:190-211`, `:2399`, `:2587-2608` (`RegisterSupplier` takes `args.settlement: Pubkey` and checks only `!= Pubkey::default()`).
  - `programs/fiapact/src/lib.rs:3258-3264`, `:3357-3363`, `:3521-3527` (`ConfirmDelivery`, `ExpireOrder`, `ResolveDispute` require `supplier_settlement: Account<'info, TokenAccount>` with `address = purchase_order.supplier_settlement, token::mint = usdc_mint, token::authority = supplier_profile.owner`).
- **Impact:** Violates `specs/003-execution-review.md` §3.6 #4. If a supplier is registered with an uninitialized address, wrong mint, or wrong owner, `create_order` and `escrow_order` succeed, then **all release paths fail permanently** with Anchor token constraint errors.
- **Minimal Fix:** Replace `args.settlement: Pubkey` with an account in `RegisterSupplier`:
  ```rust
  #[account(token::mint = config.usdc_mint, token::authority = args.supplier_owner)]
  pub settlement: Account<'info, TokenAccount>,
  ```
  and set `supplier.settlement = ctx.accounts.settlement.key()`. Update `registerSupplier` in `packages/sdk/src/instructions.ts` and `scripts/seed-catalog.ts`.

### F-05 — Arbitrary vs Canonical Funder Token Account Mismatch Across Funding & Refunds
- **Severity:** High | **Status:** Confirmed Bug
- **Evidence:**
  - `programs/fiapact/src/lib.rs:2830-2831` (`FundPact`), `:2940-2941` (`RepaySplit`), `:3002-3003` (`DailyCloseCtx`): accept **any** `TokenAccount` with `token::mint = usdc_mint, token::authority = funder`.
  - `programs/fiapact/src/lib.rs:3370-3379` (`ExpireOrder`) and `:3533-3542` (`ResolveDispute`): enforce `address = get_associated_token_address(&funder.key(), &config.usdc_mint)`.
- **Impact:** A funder who funds a catalog Pact from a non-ATA token account (without an initialized canonical ATA) **cannot receive a refund** via `expire_order` or `resolve_dispute` (`AccountNotInitialized`), even though `fund_pact` accepted her funds.
- **Minimal Fix:** Remove the `address = get_associated_token_address(...)` constraint in `ExpireOrder` and `ResolveDispute`, and annotate `token::authority = funder @ FiapactError::WrongRefundDestination` (matching `FundPact`/`RepaySplit`/`DailyCloseCtx` while preserving the `WrongRefundDestination` security invariant: only a token account owned by `pact.funder` on `Config.usdc_mint` can receive the refund).

### F-06 — `ExpireOrder` and `ResolveDispute` Create Ghost `InventoryPosition` Accounts on Refunds
- **Severity:** High | **Status:** Confirmed Bug
- **Evidence:**
  - `programs/fiapact/src/lib.rs:3381-3392` (`ExpireOrder.inventory_position`, `init_if_needed`, `payer = caller`).
  - `programs/fiapact/src/lib.rs:3544-3555` (`ResolveDispute.inventory_position`, `init_if_needed`, `payer = authority`).
  - Refund branches (`lib.rs:1809-1889` and `:2149-2229`) never initialize `inventory.borrower`, `inventory.listing`, or `inventory.bump`.
- **Impact:** Anchor runs `init_if_needed` before handler execution. On every refund (not-shipped timeout or borrower-won dispute) for a first-time `(borrower, listing)` pair, the caller/officer pays rent to create a **corrupted ghost `InventoryPosition`** with `borrower = 11111111111111111111111111111111`, `listing = 11111111111111111111111111111111`, `bump = 0`, polluting `getProgramAccounts` and audit views.
- **Minimal Fix:** Either (a) populate `inventory.borrower`, `inventory.listing`, and `inventory.bump` whenever `inventory.borrower == Pubkey::default()` in both instructions (minimal 5-line fix preventing zero-pubkey corruption), or (b) initialize `InventoryPosition` (`init_if_needed`, `payer = merchant`) in `CreateOrder` so `ExpireOrder` and `ResolveDispute` load an existing `Account<'info, InventoryPosition>` without charging rent to cranks/officers.

### F-07 — `resolve_dispute` Corrupts `supplier_profile.orders_refunded_not_shipped`
- **Severity:** High | **Status:** Confirmed Bug
- **Evidence:**
  - `programs/fiapact/src/lib.rs:1983` (`open_dispute` requires `order.state == OrderState::Shipped`).
  - `programs/fiapact/src/lib.rs:2212-2220` (`resolve_dispute` when `supplier_bps == 0` increments **both** `supplier_profile.disputes_lost` AND `supplier_profile.orders_refunded_not_shipped`).
- **Impact:** Falsely marks a shipped-then-disputed order (e.g., damaged or wrong item) as "not shipped" on the supplier's public reputation card, contradicting `specs/003` §3.2 #7 & §8.
- **Minimal Fix:** Delete lines 2217–2220 in `programs/fiapact/src/lib.rs`.

### F-08 — `scripts/demo-catalog.ts` Crashes on `--fee-vault` Omission & Never Reaches Level-Up
- **Severity:** High | **Status:** Confirmed Bug
- **Evidence:**
  - `scripts/demo-catalog.ts:694-720` (`evaluatePactStep`): checks `fetchDailyClose`, logs `"daily close ... not found: evaluate_pact runs without it"`, **but still passes the non-null `dailyCloseAddress` on line 717**! Anchor tries to deserialize the non-existent `DailyClose` PDA and fails with `AccountNotInitialized` (3012).
  - `scripts/demo-catalog.ts:610-678`: runs one `$20` `repay_split` + one `$20` `record_offchain_sale` (at example `--repay-bps 800`, total repaid = `$3.20` of `$80.00`), leaving `pact.state == "repaying"` so step 9/9 (`evaluate_pact`) is always a no-op and Carmen **never levels up**.
  - `scripts/demo-catalog.ts:615-624`: uses `carmen` as both `payer` (`payerAta = carmenAta`) and `merchant` (`merchantAta = carmenAta`) in `repay_split` (weakens demo credibility; no separate customer wallet).
  - `scripts/demo-catalog.ts:618`: plan-mode fallback uses `nonce ?? 0n` instead of `1n` (`Pact.next_sale_nonce` starts at `1`, `lib.rs:515`).
- **Minimal Fix:**
  1. In `evaluatePactStep`, assign `let dailyCloseAccount: PublicKey | undefined;` and set it only when `fetchDailyClose` returns non-null.
  2. Default or add `--repay-full` so the demo sales repay `escrow.outstanding` completely before `evaluate_pact`, proving Carmen's `level 1 -> 2` transition on chain.
  3. Change `nonce ?? 0n` to `nonce ?? 1n`.

### F-09 — Zero Runtime Integration Tests for `evaluate_pact` and All WU-2 Catalog/Escrow Instructions
- **Severity:** High | **Status:** Needs Runtime Test
- **Evidence:**
  - `grep -E "createOrder|escrowOrder|confirmDelivery|expireOrder|resolveDispute|evaluatePact" tests/fiapact.ts` returns **0 matches** (`tests/fiapact.ts` is the sole test file).
- **Impact:** None of the 9 new money-path/evaluation instructions landed in `lib.rs` (commits `9429f0b`..`511d78c`) has been executed against a validator (`solana-test-validator`), including stack-frame limits (4 KB SBF stack on `ExpireOrder` / `ResolveDispute` with 16–18 accounts), CPI signer seeds (`order-authority` + `pact-authority` double transfer in `expire_order`/`resolve_dispute`), and `evaluate_pact` idempotency.
- **Minimal Fix:** Add and run the mandatory acceptance tests from `specs/003-execution-review.md` §8 (items 3–11) in `tests/fiapact.ts` against a fresh `solana-test-validator` BEFORE requesting `GO upgrade`.

### F-10 — `FreezeLine` Does Not Verify `pact.merchant == merchant_profile.owner`
- **Severity:** Medium | **Status:** Confirmed Bug
- **Evidence:** `programs/fiapact/src/lib.rs:2264-2362` and `:3565-3582` (`FreezeLine`).
- **Impact:** If the compliance officer passes a `pact` belonging to a different borrower, `FreezeLine` mutates that unrelated Pact and emits `LineFrozen`/`LineReleased`/`PactDefaulted` pairing Borrower A's key with Borrower B's Pact.
- **Minimal Fix:** Whenever `ctx.accounts.pact` is `Some(pact)`, add `require!(pact.merchant == merchant, FiapactError::NotThePactMerchant);`.

### F-11 — Unvalidated Config, Market Windows, and Listing Bounds
- **Severity:** Medium | **Status:** Confirmed Bug
- **Evidence:**
  - `programs/fiapact/src/lib.rs:109-135` (`initialize_platform`): never validates `level_limits` (`InvalidLevelLimits = 6050` in `errors.rs:113` is unused). Meanwhile `scripts/seed-catalog.ts:143-152` sets `levelLimits = [0n, 100, 250, 500, 0n, 0n]`, so leveling up from L3 → L4 drops the borrower's limit to **$0**.
  - `programs/fiapact/src/lib.rs:154-173` (`initialize_market`): accepts `<= 0` for `ship_window_secs`, `confirm_window_secs`, `dispute_window_secs` (irreversibly bricking `escrow_order`/`mark_shipped`/`open_dispute` because no `update_market` exists).
  - `programs/fiapact/src/lib.rs:270-273` (`create_listing`) + `:1580-1585` (`escrow_order`): allows `lead_time_hours == 0` (sets `ship_by = now`, expired immediately after escrow) and `min_order_qty > qty_available` (unorderable listing).
- **Minimal Fix:**
  - `initialize_platform`: require `level_limits[0] == 0 && level_limits[1] > 0` and monotonic non-decreasing `level_limits[i] >= level_limits[i - 1]` (`InvalidLevelLimits`). Fix `seed-catalog.ts` L4/L5 defaults to `500` (matching L3 cap).
  - `initialize_market`: require all three windows `> 0` (`InvalidWindow`).
  - `create_listing`: require `args.lead_time_hours > 0` (`InvalidWindow`) and `args.min_order_qty <= args.qty_available` (`InsufficientListingQty`).

### F-12 — Missing `pact.state == PactState::Funded` Check in `expire_order` and `resolve_dispute`
- **Severity:** Medium | **Status:** Confirmed Bug
- **Evidence:** `programs/fiapact/src/lib.rs:1693-1696` (`confirm_delivery` checks `pact.state == PactState::Funded`) vs `:1783-1967` (`expire_order`) and `:2040-2251` (`resolve_dispute`), which omit it.
- **Minimal Fix:** Add `require!(ctx.accounts.pact.state == PactState::Funded, FiapactError::InvalidPactState);` to both `expire_order` and `resolve_dispute`.

### F-13 — Devnet Binary Size (+72%) & SOL Rent Upgrade Risk
- **Severity:** High | **Status:** Needs Runtime Test (Devnet Preflight)
- **Evidence:**
  - Deployed v3 `.so` (`docs/STATUS.md:286-295`): `436,912` bytes, `2.2203918` SOL rent, ~`1.28` SOL left in upgrade wallet.
  - Current built `target/deploy/fiapact.so` (23 instructions, **before** WU-3): **`751,808` bytes** (`+314,896` bytes).
- **Impact:** `anchor upgrade` will fail with `AccountDataTooSmall` unless `solana program extend` runs first, and with `InsufficientFundsForRent` unless the upgrade wallet holds ~`7.5` devnet SOL upfront (permanent extend rent + temporary buffer rent).
- **Minimal Fix:** Top up upgrade authority wallet to **≥ 8 devnet SOL**, run `solana program extend 2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G 350000` (more if WU-3 is added), then `anchor upgrade` (all behind Rafael's explicit `GO upgrade`).

### F-14 — Audited Areas Confirmed Safe (False Positives / Clean Checks)
- **Escrow destination invariants (`False Positive` for theft):** `order_vault` (`["order-vault", po]`) only releases to `purchase_order.supplier_settlement` (checked against `supplier_profile.owner` + `usdc_mint`) or refunds to `pact_vault` (`["pact-vault", pact]`) → `funder_ata` (owned by `pact.funder`). No instruction can route escrow funds to the borrower or platform.
- **Checked integer math (`False Positive` for overflow):** All `qty * unit_price`, split shares, `ship_by`, `confirm_by`, `dispute_deadline`, and counter increments use `u128` widening / `checked_add` / `checked_sub` / `checked_mul`.
- **`order_lines_hash` parity (`False Positive`):** 48-byte preimage `listing || version_le || qty_le || unit_price_le` matches between `state.rs:679-692`, SDK, and `scripts/lib/order-hash.ts` (unit-tested in `state.rs:748-762`).
- **SDK discriminator parity (`Verified Clean`):** `pnpm run check:discriminators` passes 23/23 instructions and 12/12 accounts against `target/idl/fiapact.json`.
- **Minor non-blocking drift noted:** `events.rs:153` and `packages/sdk/src/events.ts:163` still retain dead `LevelUpdated` event; `confirm_delivery` (`lib.rs:1674`) allows only `OrderState::Shipped` (not early confirm from `Escrowed`, acceptable MVP tightening); WU-3 restock-agent instructions (G20–G23) are not yet in `lib.rs` (and `ConfirmDelivery`/`ExpireOrder`/`ResolveDispute` currently require non-optional `pact`/`pact_escrow`, which must become `Option<...>` if WU-3 lands).

---

## 3. Minimal Fix Order Before `GO upgrade`

1. **Program patch (1 commit):** Fix **F-01** (permissionless `EscrowOrder`), **F-02** (`daily_close` sets `has_late_close` + `DayClosed.on_time`), **F-03** (Daily-only or `caracas_period_end_unix` parity), **F-04** (`RegisterSupplier` `TokenAccount`), **F-05** (non-ATA `funder_ata` refund), **F-06** (no zero-pubkey `InventoryPosition` ghost), **F-07** (remove `orders_refunded_not_shipped` in `resolve_dispute`), **F-10** (`FreezeLine` pact ownership), **F-11** (bounds validation), **F-12** (`pact.state == Funded` in `expire_order`/`resolve_dispute`).
2. **SDK + Scripts patch (1 commit):** Sync `escrowOrder` (+ `fundAndEscrow`), `registerSupplier`, `DayClosed` event, and fix **F-08** (`demo-catalog.ts` `evaluatePactStep` null guard + full repayment for level-up) and `seed-catalog.ts` L4/L5 limits.
3. **Runtime tests (1 commit — F-09):** Add & pass WU-1 (`evaluate_pact` + `freeze_line`) and WU-2 (full catalog spine, not-shipped refund, silent auto-release, disputes 0/10000, negatives) in `tests/fiapact.ts` against fresh `solana-test-validator`, plus run `pnpm run check:discriminators`.
4. **Devnet preflight (F-13):** Check `target/deploy/fiapact.so` size and upgrade wallet SOL balance (≥ 8 SOL) before requesting Rafael's `GO upgrade`.
