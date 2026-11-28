# Architecture — Fiapact pilot

**Status: all twelve instructions are implemented. Nothing has been built or run.**
No Rust toolchain is installed on the development machine and dependency
installation has not been authorized, so this document describes reviewed source,
not working software. `docs/STATUS.md` lists the blockers.

- Network: **Solana devnet only**. No mainnet RPC and no mainnet mint may appear
  in any config in this repository.
- Money: **devnet USDC test tokens only** (Circle devnet mint, public address:
  `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`, per proposal v3 §5).
  Zero value. Never a real asset.
- Program framework: Anchor (**version 1.2.2** per proposal v3 §5 —
  `TODO(rafael-go)` to verify the exact version before the first build).
- Tests: LiteSVM via `anchor test` — an executable suite exists; it has never run.

---

> **v4 note (2026-11-27): the borrower is no longer only a merchant.** Sections
> 1–9 below describe the **v3 code as implemented** (merchant, supplier, daily
> close). §0 summarizes the **v4 target** from
> `specs/002-borrower-generalization.md`: a `BorrowerProfile` with a kind
> (`Merchant` / `Entrepreneur` / `Individual`), an income source and a repay
> mode, and a Pact with a purpose and a payee. Read "merchant" below as "borrower"
> and "supplier" as "payee" until the spec is applied.

## 0. v4 target: instruction list

| # | v4 instruction | v3 code today | What changes |
| --- | --- | --- | --- |
| 1 | `initialize_platform` | `initialize_platform` | nothing; creates `Config` once |
| 2 | `register_borrower` | `register_merchant` | adds `kind`, `verification` (KYB/KYC), `income_source`, `repay_mode`, `close_period` |
| 3 | `register_funder` | `register_funder` | nothing |
| 4 | `create_pact` | `create_pact` | adds `purpose_kind`, `payee` (was `supplier`), `purpose_hash` (was `invoice_hash`), installment fields; **enforces `amount <= Config.level_limits[level]`** and `kyc_attested` |
| 5 | `confirm_terms` | `confirm_terms` | nothing; `Draft -> Listed` signed by the human officer |
| 6 | `fund_pact` | `fund_pact` | sets the first `next_due_at` for installment Pacts |
| 7 | `pay_payee` | `pay_supplier` | rename; still only to the Pact's named payee |
| 8 | `repay_split` | `repay_split` | any incoming payment to the borrower's QR / payment link; updates the Pact balance in the same transaction |
| 9 | `record_offchain_income` | `record_offchain_sale` | rename; adds `BankTransfer` method |
| 10 | `income_close` | `daily_close` | daily **or weekly** period; updates the balance and records on-time vs late |
| 11 | `pay_installment` | — | **new**: fixed installments for borrowers without sales |
| 12 | `freeze_line` | `freeze_line` | manual officer freeze / release; the automatic freeze happens in `evaluate_pact` |
| 13 | `evaluate_pact` | `update_score` | **permissionless, deterministic**: on time = level up; late = freeze; default = level down + lock; mints reputation points if enabled |
| 14 | `init_reputation_mint` | — | **new, optional**: Token-2022 non-transferable points mint, authority = program PDA |

**v4.1: levels are earned on chain, and everything is auditable.**

- `BorrowerProfile` PDA (no PII): `level`, `limit`, `on_time_payments`,
  `late_payments`, `closed_pacts`, `defaults`, `frozen`, `locked`,
  `kyc_attested` flag, `reputation_points`. `Score` is folded into it.
- `Config.level_limits` (example design values): level 1 = US$100, level 2 =
  US$250, level 3 = US$500; higher TBD. The program, not the UI, rejects an
  over-limit Pact.
- USDC escrow: program-derived vault `["pact-vault", pact]`, authority
  `["pact-authority", pact]`; it only releases to `Pact.payee`.
- `evaluate_pact` rules: Pact repaid with every close / installment on time →
  level + 1; anything late → freeze; default → level − 1 and lock. Idempotent and
  callable by anyone, so any observer can recompute a level from the events.
- Optional reputation points: Token-2022 **NonTransferable** mint; points per
  on-time Pact unlock better terms (`Config.points_tiers`, TBD). Not money, not
  tradable.
- One Anchor event per state change (17 events, spec 002 §7.5) and a public
  audit page (`apps/web/app/audit`) that lists them with devnet explorer links.

Repayment by kind: `Merchant` = percent of every sale, daily close.
`Entrepreneur` = percent of every incoming payment, daily or weekly close.
`Individual` = fixed installments on pay dates (percent allowed if income is
routed to the receiving QR).

---

## 0b. v5 target: supplier catalog, delivery escrow, restock agent (spec 003)

Added 2026-11-27, 9:45 PM Caracas, from Rafael's direction. **Design only, not in
the code.** Full spec: `specs/003-supplier-marketplace-escrow-agent.md`.

- A **catalog Pact** (`PurposeKind::CatalogOrder`) is tied to one purchase order
  (PO) from a KYB-verified supplier listed on Fiapact: SKU, quantity, unit price
  and supplier are fixed before funding (`pact.purpose_hash == po.lines_hash`).
- Money path: funder → Pact vault → **order escrow** `["order-vault", po]` →
  supplier, released **only** by the borrower's `confirm_delivery`, by
  `expire_order` after a silent confirmation window, or by the arbiter's
  `resolve_dispute`. Not shipped in time → refund to the source. `pay_payee` is
  disabled for catalog Pacts (`UseOrderEscrow`).
- New accounts: `MarketConfig`, `SupplierProfile`, `Listing`, `PurchaseOrder`
  (+ order vault), `InventoryPosition`, `RestockPolicy` (+ restock reserve vault
  holding the borrower's own sales money).
- **Restock agent** (`services/restock-agent`, off chain) signs only
  `agent_place_order`, which the program checks against the policy: listed SKU
  and supplier, `on_hand <= reorder_point`, `qty <= units sold since the last
  restock`, per-order and daily caps, the borrower's current level limit,
  reserve balance, kill switches (`revoke_restock_policy`, `set_agents_paused`).
  The agent never confirms delivery and never sends funds to an address.
- Instructions 15–34 and events 18–33 (33 total) are listed in spec 003 §7 and §12.

| # | v5 instruction | Signer | Tier |
| --- | --- | --- | --- |
| 15 | `initialize_market` | platform authority | MVP |
| 16 | `register_supplier` | compliance authority | MVP |
| 17 | `set_supplier_status` | compliance authority | MVP |
| 18 | `create_listing` | supplier | MVP |
| 19 | `update_listing` | supplier | stretch |
| 20 | `create_order` | borrower | MVP |
| 21 | `escrow_order` | anyone (bundled with `fund_pact`) | MVP |
| 22 | `mark_shipped` | supplier | MVP |
| 23 | `confirm_delivery` | borrower only | MVP |
| 24 | `open_dispute` | borrower / supplier | MVP |
| 25 | `resolve_dispute` | compliance authority (arbiter) | MVP, all-or-nothing |
| 26 | `expire_order` | anyone (crank) | MVP |
| 27 | `cancel_order` | borrower (Draft) / supplier (before ship) | stretch |
| 28 | `record_sku_sale` | borrower | agent MVP |
| 29 | `fund_restock_reserve` | borrower | agent MVP |
| 30 | `withdraw_reserve` | borrower | stretch |
| 31 | `set_restock_policy` | borrower | agent MVP |
| 32 | `revoke_restock_policy` | borrower / compliance authority | agent MVP |
| 33 | `agent_place_order` | policy agent key | agent MVP |
| 34 | `set_agents_paused` | platform / compliance authority | agent MVP |

```mermaid
flowchart LR
  F[Funder] -->|fund_pact| PV[Pact vault]
  PV -->|escrow_order| OV[Order escrow]
  OV -->|confirm_delivery / timeout / award| S[Supplier KYB]
  OV -->|not shipped / award| PV
  SALES[Borrower sales] -->|repay_split / close| F
  SALES -->|reserve| RV[Restock reserve]
  RV -->|agent_place_order, policy-checked| OV2[New order escrow]
  OV2 -->|borrower confirms| S
```

The rule that shapes everything still holds, extended: the program owns custody
and the only two exits of every escrow (supplier or source). The backend and the
agent may propose, explain and route; only the borrower accepts goods.

---

## 1. Components

```mermaid
flowchart TB
  subgraph clients["Clients"]
    WEB["apps/web\nFunder panel\n(email login, marketplace)"]
    MER["apps/merchant\nMini app + POS\n(no wallet words)"]
  end

  subgraph offchain["Off-chain services"]
    API["Backend / API\nvalidates, publishes terms,\nserves Solana Pay tx requests"]
    AI["services/ai-level\nrules first, LLM optional\nproposes only"]
    NOTIF["Notifier\nWhatsApp + ElevenLabs"]
    SCREEN["Screening\nsanctions / PEP\n(hash + verdict only)"]
    DB[("Off-chain DB\nKYB/KYC files, POS history,\ninvoices — never on chain")]
  end

  subgraph chain["Solana devnet"]
    PROG["Fiapact Anchor program"]
    ACC["Config · MerchantProfile · Score\nFunderProfile · Pact · PactEscrow\nDailyClose · SaleReceipt"]
    USDC[("Devnet USDC\nSPL token")]
  end

  subgraph partners["Partner integrations (pilot)"]
    POLLAR["Pollar\nfunder email login,\nsendPayment on Solana"]
    COCO["Coco Wallet\noff-ramp Pago Movil\n(Polygon/Base SDK — confirmed Friday)"]
    FC["Firecrawl\nBCV rate + parallel rate\nlabelled unofficial"]
  end

  WEB --> API
  MER --> API
  WEB --> POLLAR
  MER --> COCO
  API --> PROG
  API --> DB
  API --> SCREEN
  API --> AI
  API --> NOTIF
  API --> FC
  PROG --> ACC
  PROG --> USDC
```

**The rule that shapes everything:** the program owns the four guarantees
(custodied escrow, supplier-only disbursement, atomic sale split, freeze on a
missed close). The backend may *propose*, *explain* and *route*, but it cannot
move a Pact's money and cannot upgrade a level on its own.

---

## 2. Accounts

All PDAs. `Pact` is the central object; everything else either gates it or
records what happened to it.

### 2.1 `Config`

| Field | Type | Meaning |
| --- | --- | --- |
| `authority` | `Pubkey` | Platform authority: parameters, pause. Cannot move Pact funds. |
| `compliance_authority` | `Pubkey` | Officer who issues/revokes attestations and calls `freeze_line`. |
| `usdc_mint` | `Pubkey` | Devnet USDC mint. Checked on every token CPI. |
| `paused` | `bool` | Global kill switch: blocks new Pacts and new funding. |
| `global_pact_cap` | `u64` | Per-Pact cap in base units. **Design value, not regulatory.** |
| `platform_fee_bps` | `u16` | Fee taken by `repay_split` / `daily_close`. |
| `bump` | `u8` | PDA bump. |

**Seeds:** `["config"]`

> **Implemented:** `initialize_platform` creates this PDA (§4.1). It runs once
> per deployment, signed by the platform authority.
>
> `MerchantProfile` and `FunderProfile` are created by `register_merchant`
> (§4.2) and `register_funder` (§4.3), both restricted for the pilot to
> `Config.compliance_authority`.

### 2.2 `MerchantProfile` (KYB)

| Field | Type | Meaning |
| --- | --- | --- |
| `owner` | `Pubkey` | Merchant wallet (operated by the platform on the merchant's behalf). |
| `attestor` | `Pubkey` | Who signed the KYB attestation. |
| `kyb_hash` | `[u8; 32]` | SHA-256 of the KYB file (business ID + salt). **Never the raw ID.** |
| `tier` | `u8` | Verification tier (0–2). Tier caps are design values. |
| `level` | `u8` | Confidence level (0–5). |
| `frozen` | `bool` | Set by `freeze_line`. Blocks new Pacts and upgrades. |
| `attested_gmv` | `u64` | Attested sales volume, base units. |
| `cap_per_pact` | `u64` | Per-Pact cap granted by the attestor, base units. Enforced as `amount ≤ min(cap_per_pact, Config.global_pact_cap)`. |
| `expires_at` | `i64` | Attestation expiry (unix seconds). |
| `bump` | `u8` | PDA bump. |

**Seeds:** `["merchant", merchant_owner]`

> There is no tier table on chain. `Config` carries no per-tier caps; the only
> hard caps are `cap_per_pact` here and `Config.global_pact_cap`.

### 2.3 `Score` (portable)

| Field | Type | Meaning |
| --- | --- | --- |
| `merchant` | `Pubkey` | Owner. |
| `level` | `u8` | Current level. |
| `on_time_payments` | `u32` | Counter. |
| `closed_pacts` | `u32` | Counter. |
| `history_hash` | `[u8; 32]` | SHA-256 of the off-chain history export. |
| `updated_at` | `i64` | Last write. |
| `bump` | `u8` | PDA bump. |

**Seeds:** `["score", merchant_owner]`

### 2.4 `FunderProfile` (KYC + AML)

| Field | Type | Meaning |
| --- | --- | --- |
| `owner` | `Pubkey` | Funder wallet (created platform-side; the funder never sees it). |
| `attestor` | `Pubkey` | Who signed the KYC/AML attestation. |
| `kyc_hash` | `[u8; 32]` | SHA-256 of the KYC file. No documents on chain. |
| `screening_hash` | `[u8; 32]` | SHA-256 of source-of-funds + sanctions result. |
| `tier` | `u8` | Verification tier. |
| `sanctioned` | `bool` | Screening verdict. `true` blocks funding. |
| `limit_per_pact` | `u64` | Per-Pact cap for this funder. |
| `screened_at` | `i64` | Screening timestamp. |
| `expires_at` | `i64` | Attestation expiry. |
| `bump` | `u8` | PDA bump. |

**Seeds:** `["funder", funder_owner]`

### 2.5 `Pact` — the central object

| Field | Type | Meaning |
| --- | --- | --- |
| `pact_id` | `u64` | Merchant-scoped sequence number ("Pact #123"). |
| `merchant` | `Pubkey` | Merchant profile owner. |
| `funder` | `Pubkey` | Set by `fund_pact`. **One funder per Pact this weekend.** |
| `supplier` | `Pubkey` | Wallet that receives the disbursement. Never the merchant. |
| `invoice_hash` | `[u8; 32]` | SHA-256 of the closed order. No PII, no line items. |
| `amount` | `u64` | Principal, base units. |
| `term_days` | `u16` | Term. |
| `discount_bps` | `u16` | Discount, published as a Pact term. |
| `repay_bps` | `u16` | Share of each sale routed to the funder. |
| `level` | `u8` | Level at creation. |
| `grade` | `Grade` | `A \| B \| C \| D`. |
| `state` | `PactState` | `Draft → Listed → Funded → SupplierPaid → Repaying → Repaid` plus `Frozen`, `Defaulted`. |
| `created_at`, `funded_at`, `closed_at` | `i64` | Timestamps. |
| `terms_attestor` | `Pubkey` | Attestor signature over the proposed terms. |
| `next_sale_nonce` | `u64` | Next sale nonce. Starts at `1`; every sale must use exactly this value, then it increments. |
| `bump` | `u8` | PDA bump. |

**Seeds:** `["pact", merchant, pact_id.to_le_bytes()]`

### 2.6 `PactEscrow` — the vault record

| Field | Type | Meaning |
| --- | --- | --- |
| `pact` | `Pubkey` | The Pact. |
| `mint` | `Pubkey` | Must equal `Config.usdc_mint`. |
| `deposited` | `u64` | Total funded. |
| `released_to_supplier` | `u64` | Total disbursed. |
| `repaid` | `u64` | Total routed back to the funder. |
| `outstanding` | `u64` | Remaining funder obligation: principal plus the fixed factoring fee. `amount + floor(amount * discount_bps / 10_000)` at funding. |
| `pending_repayment` | `u64` | Funder obligation already reserved by rail-B sales that are recorded but not settled. Rail A caps its funder share at `outstanding - pending_repayment`. |
| `bump` | `u8` | PDA bump. |

**Seeds:** `["pact-escrow", pact]`

The **token vault** is a program-derived SPL token account, **not** an externally
creatable ATA:

| | Seeds | Meaning |
| --- | --- | --- |
| vault token account | `["pact-vault", pact]` | Holds the funded principal. Created by `create_pact`. |
| vault authority | `["pact-authority", pact]` | The only signer for a vault transfer. |

Only the program can sign for the vault, and its address is deterministic: an ATA
the funder could create would let someone substitute an account of their own
choosing. That is the difference between "the platform holds your money" and "the
program holds it".

### 2.7 `DailyClose`

| Field | Type | Meaning |
| --- | --- | --- |
| `pact` | `Pubkey` | The Pact. |
| `close_date` | `u32` | `yyyymmdd` in **America/Caracas** (UTC-4, no DST). |
| `pending_amount` | `u64` | **Gross** rail-B (Pago Móvil + cash) sales recorded for this date. |
| `pending_funder_amount` | `u64` | Funder obligation reserved by those sales; transferred at close. |
| `pending_fee_amount` | `u64` | Platform fee accrued on those sales; transferred at close. |
| `settled_amount` | `u64` | USDC actually transferred at close: `pending_funder_amount + pending_fee_amount`. |
| `state` | `CloseState` | `Open \| Settled \| Overdue`. |
| `sale_count` | `u32` | Receipts aggregated. |
| `opened_at`, `settled_at` | `i64` | Timestamps. |
| `bump` | `u8` | PDA bump. |

**Seeds:** `["daily-close", pact, close_date.to_le_bytes()]`

### 2.8 `SaleReceipt`

| Field | Type | Meaning |
| --- | --- | --- |
| `pact` | `Pubkey` | The Pact. |
| `nonce` | `u64` | Unique per Pact. **If the PDA exists, the nonce is burned.** |
| `amount` | `u64` | Sale amount. |
| `method` | `SaleMethod` | `SolanaPay \| PagoMovil \| Cash`. |
| `repay_amount` | `u64` | Routed to the funder. On rail B this is an **accrued obligation**, not a transfer: it moves at `daily_close`. |
| `fee_amount` | `u64` | Platform fee. Same accrual rule on rail B. |
| `recorded_at` | `i64` | Timestamp. |
| `bump` | `u8` | PDA bump. |

**Seeds:** `["sale-receipt", pact, nonce.to_le_bytes()]`

---

## 3. State machine

```mermaid
stateDiagram-v2
  [*] --> Draft: create_pact
  Draft --> Listed: confirm_terms (human)
  Listed --> Funded: fund_pact
  Funded --> SupplierPaid: pay_supplier
  SupplierPaid --> Repaying: repay_split / daily_close
  Repaying --> Repaying: more sales
  SupplierPaid --> Repaid: full settlement
  Repaying --> Repaid: outstanding == 0
  SupplierPaid --> Frozen: freeze_line
  Repaying --> Frozen: freeze_line
  Frozen --> Frozen: sales and closings still land
  Frozen --> Repaid: outstanding == 0
  Repaying --> Defaulted: mark_default (roadmap)
  Repaid --> [*]
  Defaulted --> [*]
```

`Frozen` **blocks new Pacts and level upgrades.** It does **not** block money
coming in: `repay_split`, `record_offchain_sale` and `daily_close` all keep
working, and a partial payment decrements `outstanding` without lifting the
freeze. That asymmetry is the whole point — freezing must never make it rational
to hide a sale.

**Only officer action changes a freeze, and this MVP ships no unfreeze
instruction at all.** There is no automatic unfreeze: a payment does not thaw a
line, and the only exit from `Frozen` is full settlement, which moves the Pact to
the terminal `Repaid` because that fact is simply true.

> **Implemented:** `confirm_terms` (§4.5) performs `Draft → Listed`, signed by
> `Pact.terms_attestor`, which on this build must also be
> `Config.compliance_authority`. There is no un-confirm, and `Draft` has no other
> exit: a Pact whose terms nobody confirms simply never becomes fundable.

---

## 4. Instructions

Twelve instructions are declared and implemented: three bootstrap instructions,
the Pact lifecycle (creation, human confirmation, funding, supplier
disbursement) and both settlement rails plus freeze and score. Common
conventions:

- All amounts are `u64` **base units** (devnet USDC, 6 decimals).
- All token movement uses `spl_token::transfer_checked` with the mint checked
  against `Config.usdc_mint` — a wrong mint fails with `WrongMint` before any
  balance changes.
- Every state change emits exactly one event.

### 4.1 `initialize_platform`

| | |
| --- | --- |
| **Signers** | `authority` (platform authority) |
| **Accounts** | `config` (init, seeds `["config"]`), `authority` (payer), `system_program` |
| **Args** | `compliance_authority`, `usdc_mint`, `global_pact_cap`, `platform_fee_bps` |
| **Checks** | `platform_fee_bps ≤ 10_000`; `compliance_authority` and `usdc_mint` are not the default pubkey |
| **Writes** | `Config` (`authority =` signer, `paused = false`, bump) |
| **Event** | `ConfigInitialized` |
| **Errors** | `InvalidFeeBps`, `InvalidPubkey` |

### 4.2 `register_merchant`

| | |
| --- | --- |
| **Signers** | `attestor` — for the pilot exactly `Config.compliance_authority` |
| **Accounts** | `config` (read), `attestor` (payer), `merchant_profile` (init, seeds `["merchant", owner]`), `score` (init, seeds `["score", owner]`), `system_program` |
| **Args** | `merchant_owner`, `kyb_hash[32]`, `tier`, `initial_level`, `attested_gmv`, `cap_per_pact`, `expires_at` |
| **Checks** | attestor is the compliance authority; `merchant_owner` not default; `tier ≤ MAX_TIER`; `initial_level ≤ MAX_LEVEL`; `cap_per_pact > 0`; `expires_at > now` |
| **Writes** | `MerchantProfile` (`frozen = false`), `Score` (level = `initial_level`, counters 0, `history_hash` zeroed) |
| **Event** | `AttestationIssued` (`role = ROLE_MERCHANT`) |
| **Errors** | `UnauthorizedCompliance`, `InvalidPubkey`, `InvalidTier`, `InvalidLevel`, `InvalidCap`, `InvalidExpiry` |

A second registration for the same owner fails with the framework account-already-in-use
error: the profile PDA is `init`, so an attestation is issued once and then updated by
`update_score` / `freeze_line`, never silently re-issued.

### 4.3 `register_funder`

| | |
| --- | --- |
| **Signers** | `attestor` — for the pilot exactly `Config.compliance_authority` |
| **Accounts** | `config` (read), `attestor` (payer), `funder_profile` (init, seeds `["funder", owner]`), `system_program` |
| **Args** | `funder_owner`, `kyc_hash[32]`, `screening_hash[32]`, `tier`, `sanctioned`, `limit_per_pact`, `screened_at`, `expires_at` |
| **Checks** | attestor is the compliance authority; `funder_owner` not default; `tier ≤ MAX_TIER`; `limit_per_pact > 0`; `expires_at > now` |
| **Writes** | `FunderProfile` |
| **Event** | `AttestationIssued` (`role = ROLE_FUNDER`, `sanctioned` recorded verbatim) |
| **Errors** | `UnauthorizedCompliance`, `InvalidPubkey`, `InvalidTier`, `InvalidCap`, `InvalidExpiry` |

A `sanctioned = true` verdict is stored as-is, not rejected on the way in: the
record must show what was screened. It blocks money later — `fund_pact` refuses a
sanctioned funder with `ScreeningRejected`.

`ScreeningRecorded` is deliberately **not** emitted here. Its `provider` field is
a code for a screening vendor that is an off-chain deployment choice, and the
verdict already travels in `AttestationIssued.sanctioned`; inventing a provider
code on chain would be fiction. The screening receipt itself is referenced by
`screening_hash`.

### 4.4 `create_pact`

| | |
| --- | --- |
| **Signers** | `merchant` (the human who uploads the closed order) |
| **Accounts** | `config` (read), `merchant_profile` (read, seeds bind it to the signer), `pact` (init), `pact_escrow` (init), `vault` (init token account, seeds `["pact-vault", pact]`), `vault_authority` (PDA `["pact-authority", pact]`), `usdc_mint` (pinned to `Config.usdc_mint`), `token_program`, `system_program` |
| **Args** | `pact_id`, `invoice_hash[32]`, `supplier`, `amount`, `term_days`, `discount_bps`, `repay_bps`, `level`, `grade`, `terms_attestor` |
| **Checks** | `!Config.paused`; merchant profile not frozen and not expired; `amount > 0` and `≤ min(MerchantProfile.cap_per_pact, Config.global_pact_cap)`; `supplier != merchant`; `term_days > 0`; `discount_bps ≤ 10_000`; `repay_bps + platform_fee_bps ≤ 10_000`; `level ≤ MerchantProfile.level` (no self-upgrade) and `≤ MAX_LEVEL` levels |
| **Writes** | `Pact` (`state = Draft`, `next_sale_nonce = 1`, `funder` unset), `PactEscrow` (mint set, all counters zero, `outstanding = 0`), vault token account |
| **Event** | `PactCreated` |
| **Errors** | `PlatformPaused`, `MerchantNotVerified`, `LineFrozen`, `ZeroAmount`, `CapExceeded`, `WrongSupplier`, `InvalidTerm`, `InvalidDiscountBps`, `InvalidRepayTerms`, `WrongMint` |

The vault is created here, not at funding time: the address is derived from the
Pact, so a Pact can never point at a token account someone else controls.

### 4.5 `confirm_terms`

| | |
| --- | --- |
| **Signers** | `attestor` — must equal `Pact.terms_attestor` **and**, for the pilot, `Config.compliance_authority` |
| **Accounts** | `config` (read), `pact` (write), `attestor` |
| **Args** | none |
| **Checks** | `Pact.state == Draft`; signer is the terms attestor; terms attestor is the compliance authority |
| **Writes** | `Pact.state = Listed` |
| **Event** | `TermsConfirmed` |
| **Errors** | `InvalidPactState`, `UnauthorizedAuthority`, `UnauthorizedCompliance` |

This is the human step the compliance story claims: a named account, not the AI
agent, moves a Pact into the funder marketplace. It moves no tokens and cannot be
reversed.

### 4.6 `fund_pact`

| | |
| --- | --- |
| **Signers** | `funder` |
| **Accounts** | `config` (read), `funder_profile` (read, seeds bind it to the signer), `pact` (write), `pact_escrow` (write), `funder_ata` (mint and authority checked against `Config.usdc_mint` and the funder), `vault` (seeds `["pact-vault", pact]`), `vault_authority` (PDA `["pact-authority", pact]`), `usdc_mint` (pinned to `Config.usdc_mint`), `token_program` |
| **Args** | `amount` |
| **Checks** | `!Config.paused`; funder profile `!sanctioned` and not expired; `Pact.state == Listed`; `amount == Pact.amount` (full funding) and `> 0`; `amount ≤ FunderProfile.limit_per_pact`; escrow belongs to this Pact and this mint |
| **Writes** | USDC `funder_ata → vault` via `transfer_checked`; `Pact.funder`, `state = Funded`, `funded_at`; `PactEscrow.deposited = amount`, `PactEscrow.outstanding = amount + floor(amount * discount_bps / 10_000)` |
| **Event** | `PactFunded` |
| **Errors** | `PlatformPaused`, `ScreeningRejected`, `FunderNotVerified`, `InvalidPactState`, `InvalidFundingAmount`, `CapExceeded`, `WrongMint`, `MathOverflow` |

The discount is a **fixed factoring cost inside the Pact terms**, not yield: the
funder's obligation at funding is principal plus that fee, and the fee is floored.
All arithmetic is checked; overflow fails with `MathOverflow`.

> One funder per Pact, full amount. Multi-funder and partial funding are **phase 2**
> and need a licensed partner; neither is implemented, not even partially.

### 4.7 `pay_supplier`

| | |
| --- | --- |
| **Signers** | `caller` — `Pact.funder`, or `Config.authority` as a fallback operator |
| **Accounts** | `config` (read), `pact` (write), `caller`, `pact_escrow` (write), `vault` (seeds `["pact-vault", pact]`), `supplier` (address pinned to `Pact.supplier`), `supplier_ata` (mint checked, owner pinned to the supplier), `vault_authority` (PDA `["pact-authority", pact]`), `usdc_mint` (pinned to `Config.usdc_mint`), `token_program` |
| **Args** | none |
| **Checks** | caller is the Pact funder or the platform authority; `Pact.state == Funded`; `Pact.supplier != Pact.merchant`; `vault.amount ≥ Pact.amount`; escrow belongs to this Pact and this mint |
| **Writes** | exactly `Pact.amount` of USDC `vault → supplier_ata`, signed by the `pact-authority` PDA; `state = SupplierPaid`; `PactEscrow.released_to_supplier += amount` |
| **Event** | `SupplierPaid` |
| **Errors** | `UnauthorizedAuthority`, `InvalidPactState`, `WrongSupplier`, `InsufficientEscrow`, `WrongMint`, `MathOverflow` |

This is the product, not a detail: the transfer pays the **supplier wallet declared
in the Pact**. The merchant does not appear in this account list at all, so no
signer can route the capital to it, and the vault can only be signed by the
program through the `pact-authority` PDA.

### 4.8 `repay_split` — rail A

| | |
| --- | --- |
| **Signers** | `payer` (the customer at the counter) |
| **Accounts** | `config` (read), `pact` (write), `pact_escrow` (write), `sale_receipt` (init, seeds `["sale-receipt", pact, nonce]`), `payer_ata` (mint checked, owner pinned to the payer), `funder` (pinned to `Pact.funder`), `funder_ata` (owner pinned to the funder), `merchant` (pinned to `Pact.merchant`), `merchant_ata` (owner pinned to the merchant), `fee_authority` (pinned to `Config.authority`), `fee_vault` (owner pinned to that authority), `usdc_mint` (pinned to `Config.usdc_mint`), `token_program` |
| **Args** | `nonce`, `amount` |
| **Checks** | `amount > 0`; `Pact.state ∈ {SupplierPaid, Repaying, Frozen}`; `nonce == Pact.next_sale_nonce`; escrow belongs to this Pact and this mint; every token account and owner as listed above |
| **Split** | `to_funder = min(floor(amount * repay_bps / 10_000), outstanding - pending_repayment)`; `fee = floor(amount * platform_fee_bps / 10_000)`; `to_merchant = amount - to_funder - fee` |
| **Writes** | three `transfer_checked` legs from `payer_ata` to `funder_ata`, `fee_vault` and `merchant_ata` in the **same transaction**; `SaleReceipt` init (`method = SolanaPay`); `Pact.next_sale_nonce += 1`; `PactEscrow.repaid += to_funder`, `outstanding -= to_funder`; `state = Repaying \| Repaid` (plus `closed_at`) |
| **Event** | `SaleSplit` with `amount`, `to_funder`, `fee`, `to_merchant`, `outstanding_after` |
| **Errors** | `InvalidPactState`, `ZeroAmount`, `SaleNonceOutOfOrder`, `WrongMint`, `MathOverflow` |

Atomicity is the claim: there is no "settlement later" and no operator step. A
zero leg is skipped instead of transferred (the platform fee can floor to zero on
a tiny sale), and the accounting still records the exact amounts.

Nonce discipline: the receipt PDA seeds are `(pact, nonce)`, so a replayed nonce
fails at constraint time with the framework's account-already-in-use error, before
the handler runs. A nonce that is not exactly `Pact.next_sale_nonce` — including a
future one — fails with `SaleNonceOutOfOrder` before any transfer or receipt
write. `DuplicateSaleNonce` stays reserved for a build that adds explicit
duplicate detection; it is not raised on this path.

A `Frozen` Pact still accepts a sale, and the repayment does **not** lift the
freeze: only a full settlement moves the state to `Repaid`, because that fact is
terminal and true. There is no unfreeze instruction in this MVP.

### 4.9 `record_offchain_sale` — rail B booking

| | |
| --- | --- |
| **Signers** | `merchant` (constraint: signer is `Pact.merchant`) |
| **Accounts** | `config` (read), `pact` (write), `merchant` (payer), `pact_escrow` (write), `daily_close` (`init_if_needed`, seeds `["daily-close", pact, close_date]`), `sale_receipt` (init, seeds `["sale-receipt", pact, nonce]`), `system_program` |
| **Args** | `nonce`, `amount`, `close_date`, `method` |
| **Checks** | `method ∈ {PagoMovil, Cash}`; `amount > 0`; `close_date == today` in America/Caracas (UTC-4, so no backdating and no pre-filling); `Pact.state ∈ {SupplierPaid, Repaying, Frozen}`; `nonce == Pact.next_sale_nonce`; escrow belongs to this Pact and this mint; existing close must still be `Open` |
| **Split** | same as rail A: `to_funder = min(floor(amount * repay_bps / 10_000), outstanding - pending_repayment)`; `fee = floor(amount * platform_fee_bps / 10_000)` |
| **Writes** | `DailyClose.pending_amount += amount` (gross), `pending_funder_amount += to_funder`, `pending_fee_amount += fee`, `sale_count += 1`; `PactEscrow.pending_repayment += to_funder`; `Pact.next_sale_nonce += 1`; `SaleReceipt` init (`method` recorded) |
| **Event** | `SaleRecorded` with `amount`, `method`, `to_funder`, `fee` |
| **Errors** | `InvalidSaleMethod`, `ZeroAmount`, `WrongCloseDate`, `InvalidPactState`, `SaleNonceOutOfOrder`, `CloseAlreadySettled`, `WrongMint`, `MathOverflow`, `NotThePactMerchant` |

**This instruction moves no tokens.** The cash already reached the merchant off
chain, so what happens here is obligation booking: the funder share is reserved
in `pending_repayment` and `outstanding` is **not** reduced until the money
actually moves at close. That reservation is what stops rail A and rail B from
promising the same obligation twice.

### 4.10 `daily_close` — rail B settlement

| | |
| --- | --- |
| **Signers** | `merchant` (constraint: signer is `Pact.merchant`) |
| **Accounts** | `config` (read), `pact` (write), `merchant`, `pact_escrow` (write), `daily_close` (write, seeds `["daily-close", pact, close_date]`), `merchant_ata` (owner pinned to the merchant), `funder` (pinned to `Pact.funder`), `funder_ata` (owner pinned to the funder), `fee_authority` (pinned to `Config.authority`), `fee_vault` (owner pinned to that authority), `usdc_mint` (pinned to `Config.usdc_mint`), `token_program` |
| **Args** | `close_date` (`yyyymmdd`) — **no settlement amount** |
| **Checks** | `DailyClose.close_date == close_date` and belongs to this Pact; `state == Open`; `Pact.state ∈ {SupplierPaid, Repaying, Frozen}`; escrow matches the Pact and mint |
| **Writes** | exactly `pending_funder_amount` from `merchant_ata → funder_ata` and `pending_fee_amount` from `merchant_ata → fee_vault`; `PactEscrow.repaid += paid`, `outstanding -= paid`, `pending_repayment -= paid`; `DailyClose.settled_amount = pending_funder_amount + pending_fee_amount`, `state = Settled`, `settled_at`; `Pact.state = Repaying \| Repaid` (plus `closed_at`) |
| **Event** | `DayClosed` with gross, funder, fee and total settled amounts |
| **Errors** | `WrongCloseDate`, `CloseAlreadySettled`, `InvalidPactState`, `WrongMint`, `MathOverflow`, `NotThePactMerchant` |

There is **no settlement-amount argument** on purpose: the instruction transfers
exactly what the recorded sales reserved, so the caller cannot underpay, overpay
or pick a number. The merchant remainder is **not** transferred, because the
merchant already holds that cash. If the balance is insufficient the transfer
fails and the close stays `Open` — nothing is lost and nothing is faked.

A `Frozen` Pact still accepts sales and closes, and a settlement never silently
unfreezes it: only a fully settled obligation becomes `Repaid`, because that fact
is terminal and true.

Overdue marking is **out of MVP scope**: Solana has no cron, so `Overdue` is left
for an officer workflow and a missed close is handled by `freeze_line`, not by a
magic timer.

### 4.11 `freeze_line`

| | |
| --- | --- |
| **Signers** | `authority` — must equal `Config.compliance_authority` (constraint) |
| **Accounts** | `config` (read), `authority`, `merchant_profile` (write), `pact` (optional, write; pass the program id for the line only) |
| **Args** | `reason_code: u8` |
| **Checks** | signer is the compliance authority; when a Pact is supplied it must be in `{SupplierPaid, Repaying, Frozen}` |
| **Writes** | `MerchantProfile.frozen = true` (idempotent); optional `Pact.state = Frozen` |
| **Event** | `LineFrozen` with merchant, optional pact, reason code and officer |
| **Errors** | `UnauthorizedCompliance`, `InvalidPactState` |

Never moves tokens, and never callable by the AI agent — the agent has no signer.
`Repaid` and `Defaulted` are facts and are never frozen; a supplied `Draft`,
`Listed` or `Funded` Pact is rejected with `InvalidPactState` instead of silently
pretending the freeze happened. Repeating the call is safe: the line stays frozen
and the officer can still freeze an active Pact afterwards.

There is **no unfreeze instruction** in this MVP. A partial payment does not lift
a freeze; only full settlement moves a frozen Pact to the terminal `Repaid`.

### 4.12 `update_score`

| | |
| --- | --- |
| **Signers** | `attestor` — must equal `MerchantProfile.attestor` (constraint) |
| **Accounts** | `config` (read), `merchant_profile` (write), `attestor`, `score` (write, seeds `["score", merchant]`, `has_one = merchant`), `merchant` (address pinned to `MerchantProfile.owner`) |
| **Args** | `new_level`, `on_time_payments`, `closed_pacts`, `history_hash[32]` |
| **Checks** | attestor matches the profile attestor; `new_level ≤ MAX_LEVEL`; a **level increase** on a frozen line fails |
| **Writes** | `Score.level`, counters, `history_hash`, `updated_at`; `MerchantProfile.level` |
| **Event** | `LevelUpdated` with previous and new level, counters and hash |
| **Errors** | `UnauthorizedAuthority`, `InvalidLevel`, `LineFrozen` |

A frozen line cannot be upgraded — that is exactly what a freeze must stop — but
it can still be marked **down** or held level, so a bad result is recorded
honestly instead of being hidden until the line thaws. `history_hash` points to
the off-chain export; the export itself never reaches the chain.

---

## 5. Error codes

Frozen from 6000 upward; never renumber after a released build.

| Range | Source | Examples |
| --- | --- | --- |
| 6000–6009 | Platform / config | `PlatformPaused`, `UnauthorizedAuthority`, `UnauthorizedCompliance`, `WrongMint` |
| 6010–6019 | Onboarding / compliance | `MerchantNotVerified`, `FunderNotVerified`, `ScreeningRejected`, `LineFrozen`, `CapExceeded` |
| 6020–6029 | Pact lifecycle | `InvalidPactState`, `AlreadyFunded`, `NotFunded`, `NotThePactFunder`, `WrongSupplier`, `TermsNotConfirmed`, `ZeroAmount`, `MathOverflow`, `PactClosed` |
| 6030–6035 | Settlement | `DuplicateSaleNonce`, `SaleNonceOutOfOrder`, `InvalidRepayTerms`, `CloseAlreadySettled`, `WrongCloseDate`, `InsufficientEscrow` |
| 6036–6041 | Bootstrap / attestations | `InvalidFeeBps`, `InvalidPubkey`, `InvalidTier`, `InvalidLevel`, `InvalidExpiry`, `InvalidCap` |
| 6042–6044 | Pact terms / funding | `InvalidDiscountBps`, `InvalidTerm`, `InvalidFundingAmount` |
| 6045–6049 | Rail B | `InvalidSaleMethod` |
| 6099 | Skeleton | `NotImplemented` |

---

## 6. Events

`ConfigInitialized`, `AttestationIssued`, `PactCreated`, `TermsConfirmed`,
`PactFunded`, `SupplierPaid`, `SaleSplit`, `SaleRecorded`, `DayClosed`,
`LineFrozen`, `LevelUpdated`, `ScreeningRecorded`.

No PII in any event: hashes, amounts, states, roles, timestamps. The funder panel
and an audit page rebuild history from signatures alone, so no indexer is
required for the demo.

Event shapes that carry role-specific fields:

- `TermsConfirmed` records the Pact and the confirming attestor, so the answer to
  "who made this fundable" is one signature lookup away.
- `SaleSplit` records the three actual legs (`to_funder`, `fee`, `to_merchant`)
  and `outstanding_after`, so the split can be audited without recomputing basis
  points that may have floored to zero.
- `SaleRecorded` records the reserved obligation (`to_funder`) and the accrued
  `fee` without claiming a transfer, so an auditor never confuses booking with
  settlement.
- `DayClosed` records gross (`pending_amount`), the funder and fee legs that were
  actually transferred, and their sum in `settled_amount`.
- `ConfigInitialized` records `global_pact_cap` and `platform_fee_bps`, so the
  deployed parameters are auditable from the signature alone.
- `AttestationIssued.role` is `ROLE_MERCHANT = 0` or `ROLE_FUNDER = 1`
  (append-only encoding). `cap_amount` is `MerchantProfile.cap_per_pact` for a
  merchant and `FunderProfile.limit_per_pact` for a funder. `level` is the
  merchant level and is `0` for a funder, which has no level. `sanctioned` is the
  funder screening verdict and is `false` for a merchant.

---

## 7. Solana Pay transaction request — `repay_split`

The QR is not a plain transfer. It is a **transaction request**: the wallet asks
our endpoint to build the transaction, and the split is already inside it.

```mermaid
sequenceDiagram
  autonumber
  participant C as Customer wallet
  participant POS as Merchant POS (apps/merchant)
  participant API as Backend /api/solana-pay/repay
  participant P as Fiapact program
  participant F as Funder ATA

  POS->>POS: sale amount + next nonce
  POS->>POS: render QR with solana:<endpoint?pact&amount&nonce>
  C->>C: scan QR
  C->>API: GET transaction request
  API->>API: validate pact, nonce, amount, repay_bps
  API->>P: build repay_split (payer = C, funder_ata, merchant_ata, fee_vault, receipt PDA)
  API-->>C: { transaction, message }
  C->>P: sign + send
  P->>P: checks (state, exact nonce, split math, owners and mints)
  P->>F: transfer funder share (capped at outstanding - pending_repayment)
  P->>P: transfer platform fee + merchant remainder, init SaleReceipt
  P-->>C: SaleSplit event (to_funder, fee, to_merchant, outstanding_after)
  API->>POS: sale confirmed (signature)
  POS->>POS: receipt printed / notice sent
```

Failure paths that must be visible in the demo, not hidden:

- The customer edits the amount → the endpoint rebuilds with server-side
  `repay_bps`; the client cannot choose the split.
- The same nonce is replayed → the receipt PDA already exists, the transaction
  fails on that account constraint, and no money moves. A nonce that is not
  exactly `Pact.next_sale_nonce` fails with `SaleNonceOutOfOrder` before any
  transfer.
- The funder share floors to zero, or the platform fee does → that leg is
  skipped; the accounting still records the actual amounts.
- The RPC is down → the POS says so plainly. It never marks a sale as paid.

`packages/sdk/src/solana-pay.ts` holds the stubs (`buildRepayQrUri` is real;
`resolveTransactionRequest` throws).

---

## 8. Off-chain services

| Service | Responsibility | Never does |
| --- | --- | --- |
| **Backend / API** | Validate the Pact, publish terms, build Solana Pay requests, serve the panel, screen wallets, hold KYC/KYB files | Move Pact funds; sign for a funder's escrow; upgrade a level |
| **AI level suggester** (`services/ai-level`) | Rules-first level/amount/grade/term proposal + plain-language reason; optional LLM rewrites *only* the reason | Sign anything, fund, freeze, decide without a human |
| **Notifier** | WhatsApp text + ElevenLabs voice: funded, percentage paid, close pending, level up | Carry account numbers or key material |
| **Screening** | Sanctions/PEP check before funding; store `screened_at` + response hash on chain | Store documents or raw responses on chain |
| **Rates** (optional, Firecrawl) | BCV official rate + parallel rate **labelled unofficial**, cached, with last-good fallback | Block a sale when scraping fails |
| **SDK** (`packages/sdk`) | Mirror of this document in TypeScript: 12 instruction builders with explicit account metas, 8 account readers that verify owner and discriminator, split math, Caracas date | Invent a transaction, hold a private key, or depend on an IDL that does not exist |

There is **no generated IDL** in this repository: an IDL is a build artifact and no
build has run. The SDK therefore encodes instruction data itself and writes account
metas by hand, in the same order as each context in `lib.rs`.

The discriminator preimage is the **snake_case Rust handler name**, per anchor-syn
0.30.1 (`sighash("global", ix.raw_method.sig.ident.to_string())`, matched in
`codegen/program/dispatch.rs`): `create_pact` hashes as `global:create_pact`, not
`global:createPact`. `packages/sdk/scripts/check-discriminators.mjs` fails if the
SDK names drift from the program's own `pub fn` names or if any preimage becomes
camelCase. `docs/STATUS.md` lists what this approach could and could not verify.

---

## 9. Deployment

**Steps 0–3 have been run.** `anchor build` was executed with Anchor CLI `1.2.2`
(on Rust 1.100.0 and Agave 4.4.1) and the program is deployed on devnet at
`2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G`. `anchor keys sync` had already aligned the address, so step 2 needed no
manual edit. Remaining blockers, unchanged: a live app link, the demo video and the
hackathon submission itself.

1. `anchor keys list` → real program ID (needs GO).
2. Paste it into `Anchor.toml` **and** `declare_id!` in `lib.rs`.
3. `anchor deploy --provider.cluster devnet` (needs GO, and the shared-VPS
   compile lock must be free).
4. Put the address in the README. It is a **program** address, not a token mint:
   29 of the 30 projects in the May 2026 Top 30 had a deployed program, and the
   one that declared a mint instead was the exception (proposal v3 §9).
