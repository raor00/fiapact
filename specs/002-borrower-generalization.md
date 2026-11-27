# Spec 002: generalize the merchant into a borrower (v4)

Status: **design spec, not implemented.** Written 2026-11-27 (Caracas, UTC-4)
after Rafael's direction: *"no es solo bodega, puede ser un emprendedor o
personal"*. The docs in this repo already describe the v4 model. The Rust
program, the SDK, the tests and the apps still use the v3 names
(`MerchantProfile`, `register_merchant`, `supplier`, `invoice_hash`, ...) until
someone applies this spec in a separate, reviewed work unit.

Same authorized scope as spec 001: source edits, docs edits and local commits.
Still forbidden without a separate explicit GO: remote, push, public repo,
submission, `anchor deploy`, keygen, airdrop, installs, mainnet, real money.
No PII, no key material, no invented figures.

---

## 1. Why

v3 assumed the borrower is a shop with a POS. The product mechanic never needed
that. It needs four things, and none of them is "a shop":

1. **A concrete purpose**: a closed order, an invoice, or an accepted quote.
2. **A verified, named funder** for that one Pact.
3. **Disbursement to the payee** (supplier, workshop, school, vendor), never cash
   to the borrower.
4. **Repayment from the borrower's own incoming money**: a share of every
   incoming payment, or fixed installments for people without sales.

So the borrower becomes any earner with verifiable income: a business, an
entrepreneur, or an individual with regular income.

---

## 2. Profiles

| `BorrowerKind` | Who | Verification | Typical income proof (`IncomeSource`) | Default `RepayMode` |
| --- | --- | --- | --- | --- |
| `Merchant` | Bodega, shop, workshop, pharmacy: any business with a till | **KYB** if registered (RIF + salt hash); an unregistered shop is onboarded as `Entrepreneur` with KYC | `PosHistory` (POS export), `PaymentStatements` (Pago Móvil / bank incoming) | `PercentOfIncoming` with a **daily** close |
| `Entrepreneur` | Instagram seller, home baker, freelancer with clients, repair tech, crafts | **KYC** of the person (+ KYB only if they have a registered business ID) | `PaymentLinkHistory` (QR / payment-link receipts), `SalesRecords` (order log, invoices to clients), `PaymentStatements` | `PercentOfIncoming` with a **daily or weekly** close |
| `Individual` | A person with their own regular income (salary, recurring client retainer) | **KYC** | `Payroll` (pay slips / employment letter), `RecurringTransfers` (recurring incoming transfers on statements) | `FixedInstallments` aligned to pay dates; `PercentOfIncoming` allowed if they route income to their receiving QR |

**Pilot limit for every kind:** level 1 cap **US$100** (design value, not
regulatory). Higher levels are **TBD** (Rafael decides).

**Purpose rule for `Individual` (and recommended for everyone):** the purpose
must be productive or income-protecting: a tool, equipment, a work-vehicle
repair, a course or certification, stock or materials. Pure consumption is out
of the pilot. This is what keeps the personal profile purpose-bound credit and
not consumer lending (see `docs/compliance.md` §4b).

---

## 3. State changes (`state.rs`)

Enums are append-only, serialized by variant index. All new enums are new types,
so no existing index moves.

```rust
pub enum BorrowerKind { Merchant, Entrepreneur, Individual }

pub enum IncomeSource {
    PosHistory,          // POS export (merchant)
    PaymentLinkHistory,  // QR / payment-link receipts
    SalesRecords,        // order log, invoices to clients
    PaymentStatements,   // Pago Movil / bank incoming statements
    Payroll,             // pay slips, employment letter
    RecurringTransfers,  // recurring incoming transfers
}

pub enum VerificationKind { Kyb, Kyc }

pub enum RepayMode { PercentOfIncoming, FixedInstallments }

pub enum PurposeKind { ClosedOrder, Invoice, Quote }

pub enum ClosePeriod { Daily, Weekly }
```

### `MerchantProfile` → `BorrowerProfile`

Seeds change from `["merchant", owner]` to `["borrower", owner]`.

| v3 field | v4 field | Note |
| --- | --- | --- |
| `owner` | `owner` | unchanged |
| `attestor` | `attestor` | unchanged |
| — | `kind: BorrowerKind` | new |
| — | `verification: VerificationKind` | new; `Merchant` with RIF = `Kyb`, everyone else `Kyc` |
| `kyb_hash` | `verification_hash: [u8; 32]` | hash of the KYB **or** KYC file, salted; never the ID in the clear |
| — | `income_source: IncomeSource` | new; the primary proof used for the level |
| `attested_gmv` | `attested_income: u64` | attested incoming volume over the review window, USDC base units |
| — | `repay_mode: RepayMode` | new |
| — | `close_period: ClosePeriod` | new; ignored when `repay_mode = FixedInstallments` |
| `tier`, `level`, `frozen`, `cap_per_pact`, `expires_at`, `bump` | same | `level` is now **earned on chain** (§7.3) |
| — | `kyc_attested: bool` | new; the attestation flag. `true` only after the off-chain KYC/KYB passed; never PII |
| — | `limit: u64` | new; the current per-Pact limit, always `Config.level_limits[level]` (cached for readers) |
| — | `on_time_payments: u32` | new; moved from `Score` |
| — | `late_payments: u32` | new |
| — | `closed_pacts: u32` | new; moved from `Score` |
| — | `defaults: u32` | new |
| — | `locked: bool` | new; set on default, blocks new Pacts until an officer review |
| — | `reputation_points: u64` | new; mirror of the non-transferable points balance (§7.4), 0 if points are off |

`Score` is folded into `BorrowerProfile` (one account, one source of truth). Its
`history_hash` moves there too. Seeds `["score", owner]` are retired.

### `Pact`

| v3 field | v4 field | Note |
| --- | --- | --- |
| `merchant` | `borrower` | |
| `supplier` | `payee` | supplier, workshop, school, vendor; `pay_payee` sends only here |
| `invoice_hash` | `purpose_hash` | hash of the closed order / invoice / quote |
| — | `purpose_kind: PurposeKind` | new |
| — | `installment_amount: u64` | 0 unless `FixedInstallments` |
| — | `installment_every_days: u16` | e.g. 15 for a quincena; 0 unless `FixedInstallments` |
| — | `next_due_at: i64` | next installment due date; 0 unless `FixedInstallments` |
| everything else | same | |

`DailyClose` → `IncomeClose` (seeds `["income-close", pact, close_date]`), with
`close_date` still `yyyymmdd` in America/Caracas. For `Weekly` the date is the
Monday that opens the week. `SaleReceipt` → `IncomeReceipt`, `SaleMethod` →
`IncomeMethod` (`SolanaPay`, `PagoMovil`, `Cash`, append `BankTransfer`).

---

## 4. Instruction list (v4)

The v3 program already has the init and confirmation instructions that were
missing in the first skeleton (`initialize_platform`, the two `register_*`, and
`confirm_terms` for `Draft -> Listed`). v4 keeps them and generalizes the rest.

| # | v4 instruction | Replaces (v3) | Signer | Change |
| --- | --- | --- | --- | --- |
| 1 | `initialize_platform` | same | platform authority | unchanged; creates `Config` once |
| 2 | `register_borrower(kind, verification, income_source, repay_mode, close_period, verification_hash, attested_income, tier, cap_per_pact, expires_at)` | `register_merchant` | compliance authority | creates `BorrowerProfile` + `Score` |
| 3 | `register_funder` | same | compliance authority | unchanged |
| 4 | `create_pact(pact_id, purpose_kind, purpose_hash, payee, amount, term_days, discount_bps, repay_bps, level, grade, installment_amount, installment_every_days)` | `create_pact` | borrower | `Draft`; **the program enforces `amount <= min(Config.level_limits[profile.level], global_pact_cap)`** and rejects a frozen or locked profile; installment fields must be zero unless `FixedInstallments` and non-zero if it is |
| 5 | `confirm_terms` | same | `Pact.terms_attestor` (= compliance authority in the pilot) | unchanged: `Draft -> Listed`, the human confirmation on chain |
| 6 | `fund_pact` | same | funder | unchanged; sets `next_due_at` when `FixedInstallments` |
| 7 | `pay_payee` | `pay_supplier` | vault authority PDA | sends only to `Pact.payee`; borrower balance never increases |
| 8 | `repay_split` | same | payer (customer, client or employer) | rail A: every QR / payment-link payment splits atomically **and updates the Pact balance** (`PactEscrow.outstanding`, `repaid`) in the same transaction |
| 9 | `record_offchain_income` | `record_offchain_sale` | borrower | rail B booking: Pago Móvil, cash, bank transfer |
| 10 | `income_close` | `daily_close` | borrower | rail B settlement for the period (`Daily` or `Weekly`); **updates the Pact balance** and records whether the close was on time |
| 11 | `pay_installment(amount)` | **new** | borrower | `FixedInstallments` only; `amount >= installment_amount` (or the remaining balance); advances `next_due_at` |
| 12 | `freeze_line` | same | compliance authority | manual freeze by the officer; the automatic freeze on a late payment happens in `evaluate_pact` |
| 13 | `evaluate_pact` | `update_score` | **anyone** (permissionless crank) | deterministic level rules from on-chain payment history, see §7.3; replaces the attestor-signed `update_score` |
| 14 | `init_reputation_mint` | **new, optional** | platform authority | creates the Token-2022 **non-transferable** points mint, authority = program PDA, see §7.4 |

New errors (appended): `KindNotAllowed`, `PurposeNotAllowed`,
`InstallmentModeMismatch`, `InstallmentTooSmall`, `InstallmentNotDue`,
`WrongPayee` (renames `WrongSupplier`, same index).

New events (appended): `BorrowerRegistered` (kind, verification, income_source,
no PII), `InstallmentPaid`, `PactEvaluated`, `LevelChanged`, `LineLocked`,
`PointsAwarded`. `SupplierPaid` → `PayeePaid`. Full list in §7.5.

Grace period for a missed installment: design value, **TBD** (proposal: same
rule as a missed close, i.e. zero grace on the pilot).

---

## 5. SDK, tests, apps, rules

- `packages/sdk`: rename builders and readers to match §4; re-run
  `check-discriminators.mjs` (instruction names change the discriminators).
- `tests/fiapact.ts`: keep the merchant happy path; add one happy path per new
  kind (entrepreneur weekly close; individual fixed installments) and negatives:
  installment fields on a percent Pact, a short installment, an over-cap Pact for
  each kind, a payout to anyone other than `payee`.
- `apps/merchant` → `apps/borrower`, one app with copy per kind (also fix the
  `docs/onboarding-merchant.md` link in `app/onboarding/page.tsx`). The UI still
  never says *wallet* or *blockchain*.
- `services/ai-level/src/rules.ts`: one rule set per `IncomeSource`; level 1 cap
  US$100 for every kind until Rafael sets higher levels.
- `scripts/seed-test-data.ts`: three fictional borrowers: Carmen (merchant),
  Yusmary (entrepreneur), Andreína (individual).

## 6. Decision for Rafael before applying

**Rename vs. add.** Option A (recommended): apply the renames above now, before
the first devnet deploy, since no IDL is published yet. Option B (faster): keep
the v3 Rust identifiers and only add the new fields, enums and
`pay_installment`; the docs then carry a glossary (`merchant` = borrower,
`supplier` = payee). Either way, the Individual profile may be shown live or
only as a screen, see `docs/compliance.md` §4b.

---

## 7. v4.1: everything on Solana, auditable, levels earned by paying

Added 2026-11-27 16:19 Caracas, Rafael: *everything goes through Solana and is
auditable, levels come from payments, plus credits/points.* Still design only:
stubs and skipped tests, nothing deployed.

### 7.1 `BorrowerProfile` PDA (no PII)

Seeds `["borrower", owner]`. Holds `level`, `limit`, `on_time_payments`,
`late_payments`, `closed_pacts`, `defaults`, `frozen`, `locked`,
`kyc_attested` (flag only), `verification_hash` (salted), `kind`,
`income_source`, `repay_mode`, `reputation_points`. Nothing that names a person.

### 7.2 `Config.level_limits`

`level_limits: [u64; 6]` in USDC base units, set in `initialize_platform`.
Example values (design values, not regulatory):

| Level | Limit per Pact |
| --- | --- |
| 0 | 0 (locked / not verified) |
| 1 | US$100 |
| 2 | US$250 |
| 3 | US$500 |
| 4–5 | TBD (Rafael) |

`create_pact` fails with `CapExceeded` if `amount > min(level_limits[level],
global_pact_cap)`, with `NotVerified` if `kyc_attested == false`, and with
`LineFrozen` / `LineLocked` if the profile is frozen or locked.

### 7.3 `evaluate_pact`: deterministic level rules

Permissionless: anyone can call it, because the outcome depends only on chain
state. That makes the level auditable: anyone can recompute it from the events.

| On-chain fact at evaluation | Result |
| --- | --- |
| Pact `Repaid` and every close / installment on time | `on_time_payments += 1`, `closed_pacts += 1`, **level + 1** (max 5), `limit = level_limits[level]`, points awarded (if on) |
| A close or installment past due (no grace in the pilot) | `late_payments += 1`, **`frozen = true`**, Pact `Frozen`; no level change |
| Pact `Defaulted` (written off by the officer after a freeze) | `defaults += 1`, **level − 1** (min 0), **`locked = true`** |
| Anything else | no change (idempotent: a second call on the same facts changes nothing) |

Incoming repayments still land while frozen. A payment never unfreezes a line by
itself; unfreezing and unlocking need the officer (`freeze_line` with a release
flag) and emit their own events.

### 7.4 Reputation points (optional)

- A **Token-2022** mint with the **NonTransferable** extension, created once by
  `init_reputation_mint`; mint authority = program PDA `["points-authority"]`.
- `evaluate_pact` mints a fixed number of points (design value, TBD) to the
  borrower's Token-2022 account for each Pact closed on time. Points cannot be
  sent, sold or swapped; they are reputation, not money.
- Points unlock better terms through `Config.points_tiers` (e.g. a lower
  `discount_bps` or a lower `repay_bps` floor at N points). Values **TBD**.
- If `Config.points_enabled == false`, nothing is minted and the rest of the
  program works the same. Copy rule: never call them a token investment,
  cashback or reward with value.

### 7.5 Events and the public audit page

Every state change emits exactly one Anchor event (`emit!`), no PII:
`ConfigInitialized`, `BorrowerRegistered`, `FunderRegistered`, `PactCreated`,
`TermsConfirmed`, `PactFunded`, `PayeePaid`, `PaymentSplit`, `IncomeRecorded`,
`PeriodClosed`, `InstallmentPaid`, `PactEvaluated`, `LevelChanged`,
`LineFrozen`, `LineLocked`, `PointsAwarded`, `ReputationMintInitialized`.

`apps/web/app/audit/page.tsx` (stub): reads the program's signatures with
`getSignaturesForAddress`, decodes the events from the transaction logs, and
renders one row per event with a link to
`https://explorer.solana.com/tx/<signature>?cluster=devnet`. Filter by Pact or
by borrower PDA. No backend and no indexer needed for the demo.

### 7.6 Tests (skipped until the build is green)

`it.skip` cases: level-up after an on-time Pact; over-limit Pact rejected at each
level ($100 / $250 / $500); late close freezes; default downgrades and locks;
`evaluate_pact` is idempotent; points are minted once per on-time Pact and a
transfer of points fails; every instruction emits its event.
