# Spec 003 Execution Review & Refutation (Design Authority)

**Status:** Final design authority & execution refutation. Written 2026-11-28 (~08:55 Caracas, UTC-4) by Gemini Neon.
**Rule:** DeepSeek implements the exact verdicts below and must NOT invent alternate layouts, seeds, event names, or semantics. Any conflict between `specs/002`, `specs/003`, `docs/EXECUTION-PLAN.md`, `docs/PROMPT-COMPLETO-v2.txt`, and this file is resolved in favor of **this file**.

---

## 1. Executive Verdicts (Lead With the Answer)

| Area | Verdict |
| --- | --- |
| **Option B migration** | **COHERENT — PROCEED.** Keep v3 Rust identifiers & PDA seeds (`MerchantProfile` `"merchant"`, `register_merchant`, `pay_supplier`, `SaleReceipt`, `DailyClose`). Zero program accounts exist on devnet yet, so struct layouts may be finalized before first devnet `initialize_platform` and then **frozen**. |
| **`Score` & `update_score`** | **RETIRE & REMOVE NOW.** Delete `update_score` and remove `Score` from `RegisterMerchant`/`state.rs`. `MerchantProfile` is the single source of truth mutated deterministically by `evaluate_pact`. |
| **Dead v3 fields (`kyb_hash`, `attested_gmv`, `cap_per_pact`)** | **REMOVE NOW** before devnet init. Landed `register_merchant` (`a36f181`) already leaves them zeroed; `verification_hash`, `attested_income`, and `limit` replace them. |
| **Close overdue / `on_time`** | **DAILY ONLY ON-CHAIN; NO CRON.** Cut weekly close to UI-only. Compute Caracas end-of-day unix deadline on chain; `daily_close` sets `on_time`; `evaluate_pact` accepts optional `DailyClose` to mark `Open -> Overdue` and freeze. |
| **Manual unfreeze/unlock & default** | **EXTEND `freeze_line` WITH `FreezeAction`** (`Freeze`, `Release`, `WriteOff`). Emit `LineFrozen`, new `LineReleased`, and new `PactDefaulted`. |
| **`pay_installment`** | **CUT TO SCREEN-ONLY.** Andreína (`Individual`, `FixedInstallments`) stays screen/onboarding-only for the pilot (`docs/compliance.md` §4b). |
| **`PurchaseOrder` line count** | **SINGLE-LINE MVP (`OrderLine`, max 1).** Cuts `remaining_accounts` attack surface, stack-overflow risk, and 4+ hours of Rust debugging; covers Carmen (40 phone cases), Yusmary (boxes), and Andreína (course seat). Multi-line (up to 4) is roadmap. |
| **Frontend apps** | **CONSOLIDATE INTO `apps/web` ONLY.** Neither `apps/web` nor `apps/merchant` has Next.js installed (`TODO_PIN_BEFORE_INSTALL`). Build one Next.js app with role routes (`/borrower`, `/supplier`, `/funder`, `/officer`, `/audit`). |
| **Devnet upgrade risk** | **HIGH — TOP UP SOL + EXTEND PROGRAM FIRST.** Deployed v3 `.so` is 436,912 bytes (2.22 SOL rent); upgrade wallet has ~1.28 SOL left and airdrop is rate-limited. v4+v5 needs `solana program extend` + buffer rent (~5–7 devnet SOL upfront). |

---

## 2. Ground Truth Snapshot (Verified 2026-11-28, `HEAD = be709b0`)

`docs/PROMPT-COMPLETO-v2.txt` and `docs/EXECUTION-PLAN.md` are stale on current progress:

1. **Already landed on `main`:**
   - v4 enums & fields in `programs/fiapact/src/state.rs` (`Config.level_limits`, `MerchantProfile` v4 fields, `Pact` v4 fields).
   - v4 `initialize_platform`, `register_merchant`, and `create_pact` level-limit enforcement in `programs/fiapact/src/lib.rs` (commits `7e988ea`, `a36f181`).
   - Provisional v5 SDK surface (`packages/sdk/src/market-*.ts`) and offline `services/restock-agent` (`d359fdc`..`be709b0`).
2. **Still missing in `programs/fiapact/src/lib.rs`:**
   - `create_pact` does **not** yet accept `purpose_kind` or validate `installment_*` (fields stay zeroed).
   - `evaluate_pact`, `freeze_line` release/write-off, all v5 catalog/escrow instructions (G11–G19), and all v5 on-chain restock-agent instructions (G20–G23) do **not** exist yet.
3. **Time remaining:** ~14h to target submission (Sat 23:00 Caracas); ~17h to earliest plausible hard cutoff (Sun 02:00 Caracas; dashboard time still unconfirmed).

---

## 3. Must-Fix Contradictions & Decisive Design Resolutions

Every contradiction below would either break compilation, deadlock on-chain state, or force DeepSeek to guess. Follow these resolutions verbatim.

### 3.1 Option B Coherence, `Score` Retirement, and Layout Freeze

- **Why Option B works:** Only the v3 `.so` binary is on devnet (`2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G`); **zero PDAs have been initialized on devnet**. Therefore, modifying account structs *before* running `initialize_platform` on devnet does not corrupt any live state.
- **Immediate cleanup before adding v5:**
  1. Remove `Score` struct, `score` account in `RegisterMerchant`, `UpdateScore` context, and `update_score` handler.
  2. Remove dead v3 fields from `MerchantProfile`: `kyb_hash`, `attested_gmv`, `cap_per_pact`. Keep `owner`, `attestor`, `tier`, `level`, `frozen`, `expires_at`, `kind`, `verification`, `verification_hash`, `kyc_attested`, `income_source`, `attested_income`, `repay_mode`, `close_period`, `limit`, `on_time_payments`, `late_payments`, `closed_pacts`, `defaults`, `locked`, `history_hash`, plus v5 counters appended directly: `confirmed_deliveries: u32`, `disputes_opened: u32`, `disputes_lost: u32`, `po_count: u32`, `bump: u8`.
  3. **No `BorrowerMarket` PDA** (unnecessary extra account once `MerchantProfile` holds the 4 v5 counters).
  4. **Keep `MarketConfig` PDA (`["market-config"]`) separate from `Config`** so platform and market config stay decoupled.
  5. **Keep all v3 PDA seeds:** `["config"]`, `["merchant", owner]`, `["funder", owner]`, `["pact", merchant, pact_id]`, `["pact-escrow", pact]`, `["pact-vault", pact]`, `["pact-authority", pact]`, `["daily-close", pact, close_date]`, `["sale-receipt", pact, nonce]`.
  6. **Layout freeze boundary:** The instant `initialize_platform` and `initialize_market` execute on devnet after the upgrade, all initialized account layouts are frozen.
  7. **Cut G9 (reputation points):** Do NOT add `points_enabled`, `points_mint`, `points_tiers`, `reputation_points`, or `init_reputation_mint`.

### 3.2 Daily/Weekly Close `overdue` & `on_time` Semantics (No Cron)

- **Cut:** `ClosePeriod::Weekly` is accepted in `register_merchant` for schema parity only; on-chain `record_offchain_sale` and `daily_close` enforce **Daily Caracas business dates (`yyyymmdd`, UTC-4)** only. Yusmary's weekly close is UI/copy-only (cut order #3).
- **Exact Caracas day deadline helper (pure integer math, inverse of `caracas_business_date`):**
  - Given `close_date = y * 10_000 + m * 100 + d`, compute `days = days_from_civil(y, m, d)` (Howard Hinnant's algorithm).
  - `caracas_day_end_unix(close_date) = (days + 1) * 86_400 + 4 * 3_600` (00:00:00 of the next Caracas day = end of `close_date`, zero grace in pilot).
- **New fields:**
  - `DailyClose`: append `pub on_time: bool` (init `false`).
  - `Pact`: append `pub order: Option<Pubkey>` (init `None`), `pub has_late_close: bool` (init `false`), `pub evaluated: bool` (init `false`).
- **Transitions:**
  1. `daily_close`: settles as today. Sets `close.on_time = now <= caracas_day_end_unix(close.close_date)`. If `!close.on_time`, sets `pact.has_late_close = true` and increments `merchant_profile.late_payments += 1` (pass `merchant_profile` mut to `DailyCloseCtx` or handle in `evaluate_pact` — **verdict: handle `late_payments` + freeze exclusively in `evaluate_pact`**, keeping `daily_close` account list untouched and ensuring a repayment/close still lands cleanly!).
  2. `evaluate_pact` (permissionless crank, accounts: `config`, `mut merchant_profile`, `mut pact`, `optional mut daily_close`, `optional purchase_order`):
     - **Case A — Unsettled past-due close (`daily_close` is `Some(c)`):** validate `c.pact == pact.key()`. If `c.state == CloseState::Open && now > caracas_day_end_unix(c.close_date)` and `pact.state` in `{SupplierPaid, Repaying, Frozen}`:
       - Set `c.state = CloseState::Overdue`, `pact.has_late_close = true`, `pact.state = PactState::Frozen`, `profile.frozen = true`, `profile.late_payments += 1`.
       - Emit `PactEvaluated` + `LineFrozen`. (Idempotent: second call sees `c.state == Overdue` → no-op.)
     - **Case B — Terminal `Repaid` (`pact.state == PactState::Repaid && !pact.evaluated`):**
       - Set `pact.evaluated = true`.
       - Check catalog condition: if `pact.purpose_kind == PurposeKind::CatalogOrder`, require `purchase_order` is `Some(po)` with `Some(po.key()) == pact.order`. Eligible for level-up iff `!pact.has_late_close` AND (non-catalog OR (`po.state == OrderState::Released` AND `po.released_by_confirmation == true` AND `po.dispute.opened_by == 0 || po.dispute.supplier_bps == 0` — i.e., borrower did not lose a dispute)).
       - If eligible: `profile.on_time_payments += 1`, `profile.closed_pacts += 1`, if catalog `profile.confirmed_deliveries += 1`, `if !profile.frozen && !profile.locked && profile.level < MAX_LEVEL { profile.level += 1; profile.limit = config.level_limits[profile.level as usize]; }`. Emit `PactEvaluated` + `LevelChanged` (if level changed).
       - If repaid but late (`pact.has_late_close`): `profile.closed_pacts += 1`, `profile.late_payments += 1` (if not already frozen by Case A), `profile.frozen = true`, no level-up. Emit `PactEvaluated`.
       - If repaid on time but catalog released by auto-timeout or borrower lost dispute: `profile.closed_pacts += 1`, no level-up. Emit `PactEvaluated`.
     - **Case C — Terminal `Defaulted` (`pact.state == PactState::Defaulted && !pact.evaluated`):**
       - Set `pact.evaluated = true`, `profile.defaults += 1`, `profile.locked = true`, `if profile.level > 0 { profile.level -= 1; }`, `profile.limit = config.level_limits[profile.level as usize]`.
       - Emit `PactEvaluated`, `LineLocked`, and `LevelChanged` (if level changed).
     - **Case D — Anything else (including second call after `evaluated == true`):** succeed as strict no-op (idempotent).

### 3.3 Reachability of `Defaulted` & Release Event Names

- **Contradiction fixed:** v3 and spec 002 never defined an instruction to reach `PactState::Defaulted` or to release a frozen/locked line.
- **Resolution:** Update `freeze_line(action: FreezeAction, reason_code: u8)` (signer: `Config.compliance_authority`):
  ```rust
  pub enum FreezeAction { Freeze, Release, WriteOff }
  ```
  - `Freeze`: sets `profile.frozen = true`; if `pact` is `Some` (must be `SupplierPaid | Repaying | Frozen`), sets `pact.state = PactState::Frozen`. Emits **`LineFrozen`**.
  - `Release`: sets `profile.frozen = false`, `profile.locked = false`; if `pact` is `Some` and `pact.state == PactState::Frozen`, restores `pact.state = PactState::Repaying`. Emits **`LineReleased { merchant, pact, unfrozen, unlocked, reason_code, by, at }`**.
  - `WriteOff`: requires `pact` is `Some` with `pact.state == PactState::Frozen`; sets `pact.state = PactState::Defaulted`, `pact.closed_at = now`. Emits **`PactDefaulted { pact, merchant, by, reason_code, at }`**. (Then anyone calls `evaluate_pact` to downgrade and lock.)

### 3.4 `pay_installment` Cut Decision

- **Verdict:** **CUT `pay_installment` from the on-chain program.**
- In `create_pact`:
  - Accept `purpose_kind: PurposeKind`, `installment_amount: u64`, `installment_every_days: u16`.
  - If `profile.repay_mode == RepayMode::PercentOfIncoming`, require `installment_amount == 0 && installment_every_days == 0` else fail `InstallmentModeMismatch`.
  - If `profile.repay_mode == RepayMode::FixedInstallments`, fail with `KindNotAllowed` (honest enforcement: Andreína's installment flow is screen-only roadmap per `docs/compliance.md` §4b, never fake on-chain code).
- Keep `register_merchant` accepting `Individual` + `FixedInstallments` so onboarding tests cover all three `BorrowerKind` variants.

### 3.5 `PurchaseOrder` Single-Line Verdict & Catalog Pact State Machine Fixes

- **Single-line MVP:** `PurchaseOrder` holds **one** line (`listing: Pubkey`, `listing_version: u32`, `qty: u32`, `unit_price: u64`) instead of `[OrderLine; 4]`. `MarketConfig.max_order_lines` is set to `1`. Remove `remaining_accounts` completely.
- **Canonical `lines_hash`:** `sha256(listing.to_bytes() || listing_version.to_le_bytes() || qty.to_le_bytes() || unit_price.to_le_bytes())` (48-byte preimage, computed with `anchor_lang::solana_program::hash::hash` on chain and `crypto.createHash("sha256")` in SDK/audit).
- **Critical bug fixed — Catalog Pact lifecycle:**
  1. `create_pact` with `PurposeKind::CatalogOrder` sets `pact.order = None`, `pact.state = Draft`.
  2. `create_order` requires `pact.state == Draft`, `pact.purpose_kind == CatalogOrder`, `pact.order.is_none()`, `pact.supplier == supplier_profile.owner`, `supplier_profile.owner != merchant` (`SelfDealing`), `pact.amount == total`, `pact.invoice_hash == lines_hash`; sets `pact.order = Some(po.key())`, decrements `listing.qty_available -= qty`, increments `merchant_profile.po_count += 1`.
  3. `confirm_terms`: if `pact.purpose_kind == CatalogOrder`, **require `pact.order.is_some()`** (`InvalidPactState` otherwise) so an unlinked catalog Pact can never be listed or funded.
  4. `pay_supplier`: reject `pact.purpose_kind == CatalogOrder` with `UseOrderEscrow`.
  5. `escrow_order`: requires `pact.state == Funded`, `po.state == Draft`, `po.pact == Some(pact.key())`, moves `po.total` from `pact_vault` → `order_vault`, sets `po.state = Escrowed`, `po.escrowed_at = now`, `po.ship_by = now + min(lead_time_hours * 3600, market_config.ship_window_secs)`.
  6. **Release path (`confirm_delivery`, `expire_order` confirm-timeout, `resolve_dispute` with `supplier_bps == 10000`):**
     - Transfers `po.total` from `order_vault` → `supplier_settlement` (`transfer_checked`, PDA signer `["order-authority", po]`).
     - Sets `po.state = Released`, `po.released_amount = po.total`, `po.closed_at = now`, and **`po.released_by_confirmation = true`** *only* in `confirm_delivery` (false on timeout/dispute).
     - **Updates `Pact` & `PactEscrow` when `po.pact.is_some()`:** sets **`pact.state = PactState::SupplierPaid`** and `pact_escrow.released_to_supplier += po.total` (otherwise `repay_split` would forever reject repayment with `InvalidPactState`!).
     - Updates `InventoryPosition` (`init_if_needed` on `["inventory", borrower, listing]`): `on_hand += po.qty`, `delivered_total += po.qty`.
     - If `po.origin == OrderOrigin::RestockAgent`: requires `restock_policy` (`mut`), decrements `inventory.open_order_qty -= po.qty` and `policy.open_orders -= 1`.
  7. **Refund path (`expire_order` ship-timeout, `resolve_dispute` with `supplier_bps == 0`):**
     - Restores `listing.qty_available += po.qty`.
     - If `po.pact.is_some()` (catalog Pact): transfers `po.total` in **two atomic CPIs** inside the same instruction: `order_vault` → `pact_vault` (signed by `order-authority`), then `pact_vault` → `funder_ata` (signed by `pact-authority`, verified `token::authority == pact.funder`). Sets `pact.state = PactState::Cancelled`, `pact_escrow.outstanding = 0`, `pact.closed_at = now`. (Preserves Invariant #1 strictly: `order_vault` only exits to `supplier_settlement` or `po.source_vault`, AND refunds the funder atomically!)
     - If `po.origin == OrderOrigin::RestockAgent`: transfers `po.total` from `order_vault` → `restock_vault` (`po.source_vault`), decrements `inventory.open_order_qty -= po.qty` and `policy.open_orders -= 1`.
  8. **Disputes:** `open_dispute` is **borrower-only** in MVP (cut supplier-opened disputes per spec 003 §17.3); `resolve_dispute` accepts `supplier_bps` in `{0, 10000}` only (`InvalidAward` otherwise).

### 3.6 Restock Agent State & Counter Fixes

1. **`InventoryPosition` missing counter:** Add **`pub sold_verified_since_restock: u32`** alongside `sold_since_restock: u32` so `require_verified_sales == true` checks `qty <= inv.sold_verified_since_restock` accurately (and `agent_place_order` decrements both, saturating `sold_verified_since_restock` when `require_verified_sales == false`).
2. **`SaleReceipt` reuse guard:** Add **`pub sku_tagged: bool`** (init `false`) to `SaleReceipt`. In `record_sku_sale`, if `sale_receipt` is `Some(r)`: require `r.pact == pact.key()`, `pact.merchant == borrower`, `r.method == SaleMethod::SolanaPay`, `!r.sku_tagged` (`ReceiptAlreadyTagged`), then set `r.sku_tagged = true` and increment both `sold_verified += qty` and `sold_verified_since_restock += qty`.
3. **Oversell guard in `agent_place_order`:** When `record_sku_sale` records `qty > inv.on_hand`, only `valid_sold = min(qty, inv.on_hand)` increments `sold_since_restock` / `sold_verified_since_restock`; excess `qty - valid_sold` goes to `inv.oversold` only (satisfies spec 003 §9 #23 without extra fields).
4. **Supplier settlement validation:** `register_supplier` must take `settlement: Account<'info, TokenAccount>` constrained by `token::mint = config.usdc_mint, token::authority = supplier_owner`, and store `settlement.key()`.
5. **Stack frame safety (SBF 4 KB limit):** Wrap large account fields (`merchant_profile`, `pact`, `pact_escrow`, `purchase_order`, `listing`, `supplier_profile`, `restock_policy`, `inventory_position`) in `Box<Account<'info, T>>` across `CreateOrder`, `ConfirmDelivery`, `ExpireOrder`, `ResolveDispute`, and `AgentPlaceOrder`.
6. **Provisional SDK alignment (`packages/sdk/src/market-*.ts`):** Commit `88e30d4` wrote provisional multi-line (`[OrderLine; 4]`) and `BorrowerMarket` codecs. DeepSeek MUST update `market-types.ts`, `market-args.ts`, `market-codec.ts`, `market-instructions.ts`, `market-pdas.ts`, and `services/restock-agent` to match the single-line `PurchaseOrder`, `MerchantProfile` v5 fields, `sku_tagged`, `sold_verified_since_restock`, and `released_by_confirmation` defined here.

---

## 4. Canonical Naming Table (Program, Accounts, Errors, Events)

### 4.1 Program Instructions (29 Total — Option B)

| # | Instruction | Status | Tier |
| --- | --- | --- | --- |
| 1–11 | `initialize_platform`, `register_merchant`, `register_funder`, `create_pact`, `confirm_terms`, `fund_pact`, `pay_supplier`, `repay_split`, `record_offchain_sale`, `daily_close`, `freeze_line` | Existing v3/v4 (update `register_merchant`, `create_pact`, `confirm_terms`, `pay_supplier`, `daily_close`, `freeze_line`) | Core |
| 12 | `evaluate_pact` | **New** (replaces `update_score`, which is removed) | Core |
| 13 | `initialize_market` | **New** (G11) | v5 M |
| 14 | `register_supplier` | **New** (G12) | v5 M |
| 15 | `set_supplier_status` | **New** (G12) | v5 M |
| 16 | `create_listing` | **New** (G13) | v5 M |
| 17 | `create_order` | **New** (G14) | v5 M |
| 18 | `escrow_order` | **New** (G15) | v5 M |
| 19 | `mark_shipped` | **New** (G16) | v5 M |
| 20 | `confirm_delivery` | **New** (G16) | v5 M |
| 21 | `expire_order` | **New** (G17) | v5 M |
| 22 | `open_dispute` | **New** (G18, borrower-only) | v5 M |
| 23 | `resolve_dispute` | **New** (G18, 0 or 10000 bps only) | v5 M |
| 24 | `record_sku_sale` | **New** (G20) | v5 A |
| 25 | `fund_restock_reserve` | **New** (G21) | v5 A |
| 26 | `set_restock_policy` | **New** (G22) | v5 A |
| 27 | `revoke_restock_policy` | **New** (G22) | v5 A |
| 28 | `set_agents_paused` | **New** (G22) | v5 A |
| 29 | `agent_place_order` | **New** (G23) | v5 A |

*(Exact count = **29 instructions**; **CUT:** `update_score`, `pay_installment`, `init_reputation_mint`, `update_listing`, `cancel_order`, `withdraw_reserve`.)*

### 4.2 Accounts & PDA Seeds (13 Accounts Total)

- **Kept v3/v4 (7):** `Config` `["config"]`, `MerchantProfile` `["merchant", owner]`, `FunderProfile` `["funder", owner]`, `Pact` `["pact", merchant, pact_id_u64_le]`, `PactEscrow` `["pact-escrow", pact]` (+ vault `["pact-vault", pact]` / auth `["pact-authority", pact]`), `DailyClose` `["daily-close", pact, close_date_u32_le]`, `SaleReceipt` `["sale-receipt", pact, nonce_u64_le]`. *(Retired: `Score`.)*
- **New v5 (6):** `MarketConfig` `["market-config"]`, `SupplierProfile` `["supplier", owner]`, `Listing` `["listing", supplier_profile, listing_index_u16_le]`, `PurchaseOrder` `["po", merchant_owner, po_index_u32_le]` (+ vault `["order-vault", po]` / auth `["order-authority", po]`), `InventoryPosition` `["inventory", merchant_owner, listing]`, `RestockPolicy` `["restock-policy", merchant_owner]` (+ vault `["restock-vault", merchant_owner]` / auth `["restock-authority", merchant_owner]`).

### 4.3 Error Codes (Append-Only — Never Renumber `6000..6046` or `6099`)

Append sequentially from **`6047` through `6088`** (fits cleanly below `NotImplemented = 6099`):
- **v4 (`6047..=6050`):** `KindNotAllowed = 6047`, `PurposeNotAllowed = 6048`, `InstallmentModeMismatch = 6049`, `InvalidLevelLimits = 6050`.
- **v5 Catalog/Escrow (`6051..=6073`):** `SupplierNotVerified`, `SupplierFrozen`, `ListingInactive`, `ListingSupplierMismatch`, `InsufficientListingQty`, `BelowMinOrderQty`, `OrderTotalMismatch`, `OrderHashMismatch`, `UseOrderEscrow`, `WrongOrderState`, `ShipWindowClosed`, `ShipWindowOpen`, `ConfirmWindowClosed`, `ConfirmWindowOpen`, `NotOrderBorrower`, `NotOrderSupplier`, `DisputeNotAllowed`, `InvalidAward`, `WrongRefundDestination`, `WrongReleaseDestination`, `SelfDealing`, `InvalidWindow`, `OrderAlreadyLinked`.
- **v5 Restock Agent (`6074..=6088`):** `PolicyInactive`, `PolicyRevoked`, `AgentsPaused`, `NotPolicyAgent`, `ListingNotInPolicy`, `AboveReorderPoint`, `RestockExceedsSold`, `PerOrderCapExceeded`, `DailyCapExceeded`, `OpenOrdersExceeded`, `CapAboveLevelLimit`, `InsufficientReserve`, `ReceiptAlreadyTagged`, `UnverifiedSale`, `KindNotAllowedForAgent`.

### 4.4 Events (Canonical Set — 32 Events, No PII)

- **Kept v3 (11):** `ConfigInitialized`, `AttestationIssued`, `PactCreated` (append `purpose_kind: u8`), `TermsConfirmed`, `PactFunded`, `SupplierPaid`, `SaleSplit`, `SaleRecorded`, `DayClosed` (append `on_time: bool`), `LineFrozen`, `ScreeningRecorded`. *(Replace `LevelUpdated` with `LevelChanged`.)*
- **New v4 (5):** `PactEvaluated`, `LevelChanged`, `LineReleased`, `LineLocked`, `PactDefaulted`.
- **New v5 (16):** `MarketInitialized`, `SupplierRegistered`, `SupplierStatusChanged`, `ListingCreated`, `OrderPlaced`, `OrderEscrowed`, `OrderShipped`, `DeliveryConfirmed`, `EscrowReleased`, `OrderRefunded`, `DisputeOpened`, `DisputeResolved`, `SkuSold`, `RestockPolicySet`, `RestockPolicyRevoked`, `AgentsPausedChanged` *(cut `ListingUpdated` and `RestockReserveFunded`)*.

---

## 5. Infrastructure, Install, and Devnet Upgrade Risks

1. **Devnet SOL & `program extend` trap (BLOCKER FOR PHASE 2):**
   - Current deployed v3 `.so`: **436,912 bytes** (2.2203918 SOL rent). Upgrade authority `F93B9DZgiWS6mYr5mcjCncMuVqMpAUaHBL6oduRZsSjg` was seeded with 3.5 SOL → **~1.28 SOL remaining**, and `solana airdrop` was rate-limited (`docs/STATUS.md`).
   - v4+v5 (29 instructions) will grow `.so` to ~600–750 KB. Upgrading requires `solana program extend <ID> <delta_bytes>` (~1.5–2.2 SOL permanent rent) **plus** temporary buffer rent (~4.5–5.5 SOL upfront, refunded after upgrade).
   - **Action:** Before Rafael gives `GO upgrade`, verify wallet balance (`solana balance`) and top up to **≥ 7 devnet SOL** (transfer spare SOL from local devnet wallet `3uFYUqXtjHpQCxpoQxSYuJ1dgtkPDT2uH1wmK87iAgUQ` + web faucet).
2. **Test runner constraint:** `anchor test` fails on this machine because Anchor 1.2.2 defaults to Surfpool (not installed). Run tests against an explicitly spawned fresh `solana-test-validator` + manual deploy + `pnpm exec ts-mocha`.
3. **Frontend bootstrap reality:** `apps/web` and `apps/merchant` are **uninstalled skeletons** (`"next": "TODO_PIN_BEFORE_INSTALL"`), excluded from `pnpm-workspace.yaml`. Running two Next.js apps doubles build/deploy/demo risk.
   - **Verdict:** Install Next.js + React in **`apps/web` only** (single deployable app with routes `/borrower`, `/supplier`, `/funder`, `/officer`, `/audit`). Leave `apps/merchant` as a redirect/stub note in README.

---

## 6. Decisions Requiring Rafael (Explicit Gates Only)

1. **GO Devnet Top-Up + Upgrade:** Top up devnet upgrade wallet to ≥ 7 SOL, run `solana program extend` + `anchor upgrade` on `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G`.
2. **GO Keygen (Restock Agent):** Authorize `solana-keygen new` for `~/.config/solana/fiapact-restock-agent.json` (outside repo). Until GO, DeepSeek uses an ephemeral localnet keypair in `/tmp`.
3. **GO Frontend Dependency Pin:** Confirm installing Next.js/React into `apps/web` only (consolidated UI).
4. **Demo Constants Confirmation:** Confirm defaults DeepSeek will use if unopposed: devnet USDC (`4zMMC9...`, copy: *"dólares digitales de prueba"*), level limits `[0, 100, 250, 500, 500, 500]` USDC (L4–L5 TBD), fixture demo windows (`120s` ship / `120s` confirm for timeout demo; production proposal 72h / 48h TBD).
5. **GO Push & GO Submission:** Separate explicit GO for `git push origin main` and for hackathon submission; confirm real submission deadline on the Dev3Pack dashboard.

---

## 7. Prioritized Execution Sequence & Minimum Viable Cut Schedule

DeepSeek starts **immediately on WU-1** against localnet (no GO needed until WU-6):

| Order | Work Unit | Exact Scope | Target Window (Sat) |
| --- | --- | --- | --- |
| **WU-1** | **v4 Finalize** | Retire `Score`/`update_score`; remove dead `MerchantProfile` fields; add `purpose_kind`/`order`/`has_late_close`/`evaluated` to `Pact`, `on_time` to `DailyClose`, `sku_tagged` to `SaleReceipt`, v5 counters to `MerchantProfile`; implement `evaluate_pact` + `freeze_line(FreezeAction)` + v4 events. Green localnet tests. | 09:00 – 10:15 AM |
| **WU-2** | **v5 Catalog + Escrow (M)** | `MarketConfig` (`initialize_market`), `SupplierProfile` (`register_supplier`, `set_supplier_status`), `Listing` (`create_listing`), single-line `PurchaseOrder` (`create_order`, `escrow_order`, `mark_shipped`, `confirm_delivery`, `expire_order`, `open_dispute`, `resolve_dispute`), `evaluate_pact` catalog rule, events. Green localnet tests. | 10:15 AM – 12:45 PM |
| **WU-3** | **v5 Restock Agent On-Chain (A)** | `InventoryPosition` (`record_sku_sale`), restock reserve (`fund_restock_reserve`), `RestockPolicy` (`set_restock_policy`, `revoke_restock_policy`, `set_agents_paused`), `agent_place_order`, events. Green localnet tests. | 12:45 – 2:15 PM |
| **WU-4** | **SDK + Demo Scripts + Live Agent CLI** | Reconcile `packages/sdk/src/market-*.ts` & `check-discriminators.mjs` to exact IDL; wire `services/restock-agent` `--once` against RPC; write `scripts/seed-catalog.ts` & `scripts/demo-catalog.ts` (Carmen 40 phone cases + `--not-shipped` + `--dispute`). | 2:15 – 4:00 PM |
| **WU-5** | **Devnet Upgrade + Live Proof (GO)** | Top up SOL, `solana program extend` + `anchor upgrade` (GO), run `initialize_platform`, `initialize_market`, `seed-catalog.ts`, `demo-catalog.ts`, and `restock-agent --once` on devnet; capture explorer links. | 4:00 – 4:45 PM |
| **WU-6** | **Consolidated UI (`apps/web`) + Audit + Mock Attestor** | One Next.js app: `/audit` (public tx/event trail + Check button) FIRST, then `/borrower` (catalog + confirm delivery + agent kill switch, zero wallet/blockchain words), `/supplier` (mark shipped), `/funder` (SKU Pact card + money trail), `/officer` (confirm terms + disputes + pause), plus mocked fail-closed KYC/KYB attestor endpoint. | 4:45 – 8:00 PM |
| **WU-7** | **Rehearsal + Video + README + Submit (GO)** | Off-wifi rehearsal, ≤ 3:00 video with explorer shots, honest README built/demo/roadmap table, full-history secret scan, `GO push`, `GO submit`. | 8:00 – 11:00 PM |

### Hard Cut Checkpoints (Apply Automatically If Behind)

1. **Already Cut (do not start):** G9 reputation points, `pay_installment` (Andreína screen-only), weekly close on chain, multi-line POs (2–4 lines), `update_listing`, `cancel_order`, `withdraw_reserve`, partial dispute splits, supplier-opened disputes, `reserve_bps` auto-leg, recipe factor, separate `apps/merchant` app, WhatsApp/ElevenLabs notices, LLM rephraser, Solana Pay server endpoint.
2. **If WU-3 is not green by 2:30 PM:** Upgrade devnet with **WU-1 + WU-2 (Catalog + Escrow MVP)** first; run restock agent on localnet if needed and label honestly in README.
3. **If WU-6 slips past 7:00 PM:** Ship **`/audit` + `/funder` + `/borrower` (catalog order + confirm + kill switch)** in UI, and run supplier/officer/agent triggers via the live devnet CLI scripts during the demo recording.
4. **Never Cut:** Deployed upgraded devnet program, catalog Pact linked to PO (`lines_hash`), escrow released ONLY on borrower confirmation, timeout refund to funder when not shipped, deterministic `evaluate_pact` level-up, events + public `/audit` page with devnet explorer links.

---

## 8. Non-Negotiable Acceptance Tests (Cannot Be Cut)

Every test below MUST execute and pass against a real validator (`ts-mocha`) and be observed in pasted output:

### Core v4 (7 must-keep)
1. `register_merchant` registers all 3 kinds (`Merchant`, `Entrepreneur`, `Individual`); non-compliance signer fails (`UnauthorizedCompliance`); duplicate fails.
2. `create_pact` rejects over-level-limit (`CapExceeded`), unverified (`MerchantNotVerified`), frozen (`LineFrozen`), locked (`LineLocked`), and `InstallmentModeMismatch`.
3. `evaluate_pact` happy path: on-time repaid Pact raises level (`1 -> 2`) and updates `limit = level_limits[2]`; second call is a strict no-op (idempotent).
4. `evaluate_pact` overdue close: unsettled past-due `DailyClose` transitions `Open -> Overdue`, freezes profile + Pact; repayment still lands while frozen; repayment never unfreezes.
5. `freeze_line(WriteOff)` + `evaluate_pact`: defaulted Pact downgrades level (`1 -> 0`) and sets `locked = true`; `freeze_line(Release)` unlocks and emits `LineReleased`.

### v5 Catalog & Delivery Escrow (12 must-keep)
6. `catalog_pact_full_path`: `register_supplier` → `create_listing` → `create_pact(CatalogOrder)` → `create_order` → `confirm_terms` → `fund_pact` + `escrow_order` → `mark_shipped` → `confirm_delivery` (escrow → `supplier.settlement`, `pact.state == SupplierPaid`, `inventory.on_hand += 40`) → `repay_split` → `evaluate_pact` levels up.
7. `pay_supplier_rejected_for_catalog_pact` (`UseOrderEscrow`) & `confirm_terms_rejects_unlinked_catalog_pact`.
8. `not_shipped_refunds_funder`: `expire_order` after `ship_by` returns funds via `pact_vault` to `funder_ata`, sets `PactState::Cancelled`, `outstanding = 0`, restores `listing.qty_available`, borrower level untouched.
9. `silent_borrower_auto_releases`: `expire_order` after `confirm_by` releases to `supplier.settlement`, transitions Pact to `SupplierPaid`, and `evaluate_pact` does **not** level up.
10. `dispute_borrower_wins` (`supplier_bps = 0` → refund to funder, Pact `Cancelled`, `supplier.disputes_lost += 1`) and `dispute_supplier_wins` (`supplier_bps = 10000` → release to supplier, Pact `SupplierPaid`, no level-up).
11. Escrow safety negatives: `supplier_cannot_confirm_delivery` (`NotOrderBorrower`), `release_to_other_address_fails` (`WrongReleaseDestination`), `refund_to_other_address_fails` (`WrongRefundDestination`), `order_hash_mismatch_fails` (`OrderHashMismatch`), `order_over_level_limit_fails` (`CapExceeded`), `double_release_fails` (`WrongOrderState`), `wrong_mint_fails` (`WrongMint`).

### v5 Restock Agent (8 must-keep — if Agent branch ships)
12. `agent_restocks_what_sold`: 30 verified QR sales (`record_sku_sale` with `SaleReceipt`) drop stock 40 → 10 → `agent_place_order` moves reserve → new order escrow → borrower `confirm_delivery` pays supplier and decrements `open_order_qty` / `open_orders`.
13. `agent_cannot_confirm_delivery` (`NotOrderBorrower`) & `receipt_reused_for_sku_fails` (`ReceiptAlreadyTagged`).
14. Policy guard negatives: `agent_unlisted_sku_fails` (`ListingNotInPolicy`), `agent_exceeds_sold_fails` (`RestockExceedsSold`), `agent_above_reorder_point_fails` (`AboveReorderPoint`), `agent_daily_cap_fails` (`DailyCapExceeded`), `agent_over_level_limit_fails` (`CapAboveLevelLimit`), `agent_when_paused_fails` (`AgentsPaused`), `agent_after_revoke_fails` (`PolicyRevoked`), `agent_individual_kind_fails` (`KindNotAllowedForAgent`).

### Repo, Copy & Audit Hygiene (3 must-keep)
15. `pnpm run check:discriminators` passes against generated `target/idl/fiapact.json` (29/29 instructions).
16. Borrower UI grep check: zero occurrences of `wallet`, `blockchain`, `on-chain`, `PDA`, `hash`, `bank`, `yield`, `return`, `investors`, `préstamo personal`, `crédito de consumo` in borrower-facing strings.
17. Secret scan (`git diff` + full history): zero private keys, keypair JSONs, `.env`, or tokens; `git remote -v` shows only `origin`; nothing pushed without explicit GO.
