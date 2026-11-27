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
| `tier`, `level`, `frozen`, `cap_per_pact`, `expires_at`, `bump` | same | unchanged |

`Score.merchant` → `Score.borrower`. Seeds `["score", owner]` unchanged.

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
| 4 | `create_pact(pact_id, purpose_kind, purpose_hash, payee, amount, term_days, discount_bps, repay_bps, level, grade, installment_amount, installment_every_days)` | `create_pact` | borrower | `Draft`; checks `amount <= min(cap_per_pact, global_pact_cap)`; installment fields must be zero unless `FixedInstallments` and non-zero if it is |
| 5 | `confirm_terms` | same | `Pact.terms_attestor` (= compliance authority in the pilot) | unchanged: `Draft -> Listed`, the human confirmation on chain |
| 6 | `fund_pact` | same | funder | unchanged; sets `next_due_at` when `FixedInstallments` |
| 7 | `pay_payee` | `pay_supplier` | vault authority PDA | sends only to `Pact.payee`; borrower balance never increases |
| 8 | `repay_split` | same | payer (customer, client or employer) | rail A: any incoming payment to the borrower's receiving QR / payment link splits atomically |
| 9 | `record_offchain_income` | `record_offchain_sale` | borrower | rail B booking: Pago Móvil, cash, bank transfer |
| 10 | `income_close` | `daily_close` | borrower | rail B settlement for the period (`Daily` or `Weekly`) |
| 11 | `pay_installment(amount)` | **new** | borrower | `FixedInstallments` only; `amount >= installment_amount` (or the remaining balance); advances `next_due_at` |
| 12 | `freeze_line` | same | compliance authority | also allowed when `now > next_due_at + grace` on a `FixedInstallments` Pact |
| 13 | `update_score` | same | profile attestor | unchanged rules; a frozen line cannot be raised |

New errors (appended): `KindNotAllowed`, `PurposeNotAllowed`,
`InstallmentModeMismatch`, `InstallmentTooSmall`, `InstallmentNotDue`,
`WrongPayee` (renames `WrongSupplier`, same index).

New events (appended): `BorrowerRegistered` (kind, verification, income_source,
no PII), `InstallmentPaid`. `SupplierPaid` → `PayeePaid`.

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
