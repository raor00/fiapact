# Data model — what is on chain, what is not

**v4 (2026-11-27).** §2 describes the layout the v3 code implements
(merchant-only). **§1b is the v4 borrower model** from
`specs/002-borrower-generalization.md`, which generalizes the merchant into any
earner with verifiable income. It is designed, not applied to the code yet.

The design rule is one sentence: **the chain holds facts, amounts, states and
hashes — never a person, never a document, never a business identifier in clear
text.**

---

## 1. The split

| On chain (public, permanent) | Off chain (private, deletable) |
| --- | --- |
| Wallet addresses (pseudonymous) | Names, emails, phone numbers |
| `invoice_hash`, `kyb_hash`, `kyc_hash`, `screening_hash`, `history_hash` | The invoices, KYB/KYC documents, POS exports behind those hashes |
| Amounts, terms, levels, grades, states | Underwriting notes, the human's reasoning |
| Timestamps, `close_date` | Cash reconciliation spreadsheets |
| Events | Chat, voice notes, WhatsApp threads |

**Nothing that identifies a human or a business goes on chain.** Not "encrypted
for safety" — simply not written. A hash of a document is stored; the document
never is.

---

## 1b. v4: the borrower model (spec 002, not in the code yet)

One mechanic, three kinds of borrower. The differences live in four enums, so
the program never branches on "is this a shop".

```mermaid
erDiagram
  CONFIG ||--o{ BORROWER_PROFILE : "level_limits"
  BORROWER_PROFILE ||--o{ PACT : "creates"
  FUNDER_PROFILE ||--o{ PACT : "funds"
  PACT ||--|| PACT_ESCROW : "custodies"
  PACT ||--o{ INCOME_RECEIPT : "splits"
  PACT ||--o{ INCOME_CLOSE : "aggregates"
  PACT ||--o| PAYEE : "pays"

  BORROWER_PROFILE {
    pubkey owner
    pubkey attestor
    u8 kind "Merchant | Entrepreneur | Individual"
    u8 verification "Kyb | Kyc"
    bytes32 verification_hash
    u8 income_source
    u64 attested_income
    u8 repay_mode "PercentOfIncoming | FixedInstallments"
    u8 close_period "Daily | Weekly"
    bool kyc_attested
    u8 tier
    u8 level
    u64 limit
    u32 on_time_payments
    u32 late_payments
    u32 closed_pacts
    u32 defaults
    bool frozen
    bool locked
    u64 reputation_points
    bytes32 history_hash
    u64 cap_per_pact
    i64 expires_at
  }

  CONFIG {
    u64_array level_limits "L1 100 / L2 250 / L3 500 USDC, design values"
    bool points_enabled
    pubkey points_mint "Token-2022 NonTransferable"
  }

  PACT {
    u64 pact_id
    pubkey borrower
    pubkey funder
    pubkey payee
    u8 purpose_kind "ClosedOrder | Invoice | Quote"
    bytes32 purpose_hash
    u64 amount
    u16 term_days
    u16 discount_bps
    u16 repay_bps
    u64 installment_amount
    u16 installment_every_days
    i64 next_due_at
    u8 level
    u8 grade
    u8 state
  }

  PAYEE {
    pubkey wallet
  }
```

| Enum | Variants (append-only) | Used for |
| --- | --- | --- |
| `BorrowerKind` | `Merchant`, `Entrepreneur`, `Individual` | copy, rules, allowed purposes |
| `VerificationKind` | `Kyb`, `Kyc` | registered business vs person |
| `IncomeSource` | `PosHistory`, `PaymentLinkHistory`, `SalesRecords`, `PaymentStatements`, `Payroll`, `RecurringTransfers` | which proof backed the level |
| `RepayMode` | `PercentOfIncoming`, `FixedInstallments` | split every incoming payment vs installments on pay dates |
| `ClosePeriod` | `Daily`, `Weekly` | rail-B settlement cadence |
| `PurposeKind` | `ClosedOrder`, `Invoice`, `Quote` | what the Pact pays for |

Default per kind: Carmen (`Merchant`) = POS history, percent, daily close.
Yusmary (`Entrepreneur`) = payment-link history, percent, weekly close. Andreína
(`Individual`) = payroll, fixed installments every 15 days.

**v4.1, levels and audit.** `Score` is folded into `BorrowerProfile`: the
counters (`on_time_payments`, `late_payments`, `closed_pacts`, `defaults`) and
the flags (`frozen`, `locked`, `kyc_attested`) live in one PDA, so the level is
always explainable from on-chain facts. `limit` always equals
`Config.level_limits[level]`. `evaluate_pact` is the only instruction that
changes `level` (on time = +1, late = freeze, default = −1 and lock).
`reputation_points` mirrors a Token-2022 **non-transferable** balance, if points
are enabled; it carries no money value and is never PII.

Rename map (v3 code → v4): `MerchantProfile` → `BorrowerProfile`,
`kyb_hash` → `verification_hash`, `attested_gmv` → `attested_income`,
`Pact.merchant` → `borrower`, `Pact.supplier` → `payee`, `invoice_hash` →
`purpose_hash`, `DailyClose` → `IncomeClose`, `SaleReceipt` → `IncomeReceipt`,
`SaleMethod` → `IncomeMethod` (+ `BankTransfer`).

---

## 1c. v5: supplier catalog, order escrow, restock agent (spec 003, not in the code yet)

```mermaid
erDiagram
  SUPPLIER_PROFILE ||--o{ LISTING : "offers"
  BORROWER_PROFILE ||--o{ PURCHASE_ORDER : "orders"
  SUPPLIER_PROFILE ||--o{ PURCHASE_ORDER : "fulfils"
  PACT ||--o| PURCHASE_ORDER : "pays for (CatalogOrder)"
  PURCHASE_ORDER ||--|| ORDER_VAULT : "escrows"
  PURCHASE_ORDER }o--o{ LISTING : "lines (1-4)"
  BORROWER_PROFILE ||--o{ INVENTORY_POSITION : "per listing"
  BORROWER_PROFILE ||--o| RESTOCK_POLICY : "delegates"
  RESTOCK_POLICY ||--|| RESTOCK_RESERVE : "spends from"

  SUPPLIER_PROFILE {
    pubkey owner
    pubkey settlement "only release destination"
    bytes32 verification_hash "salted KYB hash"
    bytes32 screening_hash
    bool kyb_attested
    u8 category
    u8 status "Active | Frozen | Offboarded"
    u32 orders_released
    u32 disputes_lost
    i64 expires_at
  }
  LISTING {
    pubkey supplier
    bytes16 sku_code
    bytes32 title_hash
    u8 unit
    u64 unit_price
    u32 qty_available
    u32 min_order_qty
    u32 version
  }
  PURCHASE_ORDER {
    pubkey borrower
    pubkey supplier
    pubkey pact "optional"
    u8 origin "Borrower | RestockAgent"
    pubkey source_vault "only refund destination"
    u64 total
    bytes32 lines_hash "= pact.purpose_hash"
    u8 state
    i64 ship_by
    i64 confirm_by
    bytes32 shipment_hash
    bytes32 evidence_hash
  }
  INVENTORY_POSITION {
    u32 on_hand
    u32 sold_since_restock
    u64 sold_verified
    u64 sold_declared
    u32 oversold
    u32 open_order_qty
  }
  RESTOCK_POLICY {
    pubkey agent "delegate key, outside repo"
    u8 funding_source "SalesReserve (MVP)"
    u64 per_order_cap
    u64 daily_cap
    bool require_verified_sales
    bool active
    bool revoked
  }
```

| Enum (append-only) | Variants |
| --- | --- |
| `PurposeKind` | … + `CatalogOrder` |
| `PactState` | … + `Cancelled` |
| `SupplierCategory` | `Accessories`, `Groceries`, `Packaging`, `Ingredients`, `Tools`, `Education`, `Parts`, `Other` |
| `SupplierStatus` | `Active`, `Frozen`, `Offboarded` |
| `ListingUnit` | `Unit`, `Pack`, `Kg`, `Box`, `Seat`, `Hour` |
| `OrderOrigin` | `Borrower`, `RestockAgent` |
| `OrderState` | `Draft`, `Escrowed`, `Shipped`, `Released`, `Disputed`, `Refunded`, `Split`, `Cancelled` |
| `DisputeReason` | `NotReceived`, `WrongItem`, `ShortQuantity`, `Damaged`, `NotAsDescribed`, `SupplierClaimsDelivered`, `Other` |
| `RestockFunding` | `SalesReserve` (+ `PactLine` roadmap) |

**On chain vs off chain.** On chain: wallets, hashes, SKU codes, prices,
quantities, states, deadlines, counters. Off chain (never on chain): the
supplier's legal name, RIF, representative, address, KYB files; listing titles
and photos (their hash is on chain); shipment notes and delivery photos (hash on
chain); dispute evidence (hash on chain). `sku_code` is a public product code and
must never encode a person or a customer.

If the deployed `Config` / `BorrowerProfile` layouts must not move, the new
counters live in `MarketConfig ["market-config"]` and `BorrowerMarket
["borrower-market", borrower]` instead (spec 003 §5.1, §5.8).

---

## 2. Entity relationship (v3 code as implemented)

```mermaid
erDiagram
  CONFIG ||--o{ PACT : "parameters"
  MERCHANT_PROFILE ||--|| SCORE : "has"
  MERCHANT_PROFILE ||--o{ PACT : "creates"
  MERCHANT_PROFILE ||--o{ DAILY_CLOSE : "closes"
  FUNDER_PROFILE ||--o{ PACT : "funds"
  PACT ||--|| PACT_ESCROW : "custodies"
  PACT ||--o{ SALE_RECEIPT : "splits"
  PACT ||--o{ DAILY_CLOSE : "aggregates"
  PACT ||--o| SUPPLIER : "pays"

  CONFIG {
    pubkey authority
    pubkey compliance_authority
    pubkey usdc_mint
    bool paused
    u64 global_pact_cap
    u16 platform_fee_bps
  }

  MERCHANT_PROFILE {
    pubkey owner
    pubkey attestor
    bytes32 kyb_hash
    u8 tier
    u8 level
    bool frozen
    u64 attested_gmv
    u64 cap_per_pact
    i64 expires_at
  }

  SCORE {
    pubkey merchant
    u8 level
    u32 on_time_payments
    u32 closed_pacts
    bytes32 history_hash
    i64 updated_at
  }

  FUNDER_PROFILE {
    pubkey owner
    bytes32 kyc_hash
    bytes32 screening_hash
    u8 tier
    bool sanctioned
    u64 limit_per_pact
    i64 expires_at
  }

  PACT {
    u64 pact_id
    pubkey merchant
    pubkey funder
    pubkey supplier
    bytes32 invoice_hash
    u64 amount
    u16 term_days
    u16 discount_bps
    u16 repay_bps
    u8 level
    u8 grade
    u8 state
    i64 created_at
    i64 funded_at
    u64 next_sale_nonce
  }

  PACT_ESCROW {
    pubkey pact
    u64 deposited
    u64 released_to_supplier
    u64 repaid
    u64 outstanding
    u64 pending_repayment
  }

  SALE_RECEIPT {
    u64 nonce
    u64 amount
    u8 method
    u64 repay_amount
    u64 fee_amount
    i64 recorded_at
  }

  DAILY_CLOSE {
    u32 close_date
    u64 pending_amount
    u64 pending_funder_amount
    u64 pending_fee_amount
    u64 settled_amount
    u8 state
    u32 sale_count
    i64 settled_at
  }

  SUPPLIER {
    pubkey wallet
  }
```

`SUPPLIER` is not an account in the program — it is the `Pact.supplier` wallet
plus a token account. It appears here because the *destination* matters more than
any struct: the disbursement goes there, not to the merchant.

---

## 3. What is hashed, and why

| Field | Hash of | Why not in the clear |
| --- | --- | --- |
| `Pact.invoice_hash` (v4 `purpose_hash`) | The closed order / invoice / accepted quote (canonical JSON → SHA-256) | Order line items reveal supplier pricing, customers and margins |
| `MerchantProfile.kyb_hash` (v4 `BorrowerProfile.verification_hash`) | KYB file (business ID, RIF) or, in v4, KYC file of a person (ID) + salt | A RIF in the open is a business identifier; the AML research is explicit: hash of RIF + salt, **never the RIF** |
| `FunderProfile.kyc_hash` | KYC file: identity + residence + source of funds | Personal data. Full stop. |
| `FunderProfile.screening_hash` | Sanctions/PEP response + verdict | Re-identifying data; the verdict (`sanctioned`) is what the program needs |
| `Score.history_hash` | Off-chain income export (POS history, payment receipts, pay slips) | Contains client-level or salary detail |

### Hash discipline

- Canonical serialization first, then SHA-256. Two implementations that serialize
  differently produce different hashes for the same document — that is a bug, so
  the canonical form is documented next to the code that computes it.
- **Salted** for business identifiers (`RIF + salt`), with the salt kept off
  chain. A bare hash of a short, guessable identifier is not privacy; it is a
  lookup table.
- A hash proves *integrity* ("this is the same document"), never *truth* ("this
  invoice is real"). Truth comes from the human attestation and, in production,
  from the licensed partner's process.

---

## 4. Field-level notes that bite

### Amounts

- `u64` base units everywhere (devnet USDC, 6 decimals). `100 USDC = 100_000_000`.
- Basis points (`u16`) for `discount_bps`, `repay_bps`, `platform_fee_bps`.
  `10_000 bps = 100 %`.
- Integer math only, floored. Rounding never in the user's favour by accident:
  the rounding remainder stays with the merchant, which is the honest direction
  when the merchant already carries the credit risk.
- `PactEscrow.outstanding` is the **funder obligation**, not the principal:
  `amount + floor(amount * discount_bps / 10_000)` at funding, where the fee is a
  fixed factoring cost in the Pact terms. It is not yield and not a projection.
- `discount_bps`, `repay_bps` and `platform_fee_bps` are inputs from the terms and
  `Config`; no demo figure is hardcoded in the program.

### Time

- All timestamps `i64` unix seconds.
- `DailyClose.close_date` is `yyyymmdd` computed in **America/Caracas**
  (UTC-4, no DST). Encoding the *business date* rather than a timestamp removes
  an entire class of "which day is this sale in" bugs. `caracasBusinessDate()` in
  `packages/sdk/src/pdas.ts` is the single implementation on the client, and
  `caracas_business_date()` in the program mirrors it.
- A rail-B sale may only be recorded into the **current** Caracas business date. A
  past close may still be settled late; a sale cannot be backdated and a future
  date cannot be pre-filled.

### Rail B: gross, reserved and settled are three different numbers

- `DailyClose.pending_amount` is **gross** cash received off chain.
- `pending_funder_amount` and `pending_fee_amount` are the parts of that gross
  that the merchant still owes at close; they are accrued, not transferred.
- `settled_amount` is what actually moved on chain at close:
  `pending_funder_amount + pending_fee_amount`. The merchant remainder never moves
  on chain, because the merchant already holds it.

### Nonces

- `SaleReceipt` PDA existence **is** the replay guard. There is no separate
  "used nonces" set: if the account exists, the nonce is burned.
- Nonces are per Pact, strictly increasing. `Pact.next_sale_nonce` starts at `1`
  and is the single source of truth: a sale must use exactly that value, so a
  duplicate and an out-of-order jump fail before any receipt is initialized.
- Rail A (`repay_split`) burns the nonce by creating the receipt PDA, and a
  duplicate therefore surfaces as the framework's account-already-in-use error.
  A nonce that is not exactly `next_sale_nonce` fails with `SaleNonceOutOfOrder`.
- `PactEscrow.pending_repayment` is what keeps the two rails honest: rail B
  reserves obligation when it records an off-chain sale, and rail A caps its
  funder share at `outstanding - pending_repayment`, so the same obligation is
  never promised twice before the cash settles.

### Enums are append-only

`PactState`, `CloseState`, `SaleMethod` and `Grade` are serialized by variant
index. New variants go at the end; existing order never changes.

---

## 5. Retention and deletion

| Data | Retention | Why |
| --- | --- | --- |
| On-chain facts | Permanent by nature | That is the audit trail the funder trusts |
| KYC/KYB files (funders and borrowers) | Off chain, access-controlled | Personal data; deleted per policy |
| Income proof exports | Off chain, retained while a Pact is open | Needed to explain a level; the hash on chain proves which export was used |
| Voice/WhatsApp notices | Not retained as records | They are notifications, not evidence |

The pilot does not claim to be GDPR/Ley de Protección de Datos compliant. It
claims **data minimization**: no PII on chain, hashes only, documents off chain,
and an explicit statement that production requires a licensed partner's legal
framework. See `docs/compliance.md`.

---

## 6. Open questions for Rafael

1. `Config` initialization: **resolved in the implementation.**
   `initialize_platform` creates `Config` once per deployment, and
   `register_merchant` / `register_funder` create the two profile PDAs. No
   deploy script writes state out of band. See `docs/architecture.md` §4.1–4.3.
2. Salt storage for `kyb_hash`: where does it live, and who can read it during
   the demo? **Open.**
3. Do we store the sanctions *verdict* on chain (`sanctioned: bool`) or only its
   hash plus an off-chain record? The current shape does both — confirm that is
   acceptable. **Open.**
4. Supplier token account: created by the funder at `pay_supplier` time, or
   pre-created during onboarding? Affects the demo's click count. **Open.**
5. v4: rename the Rust identifiers now (spec 002 option A) or keep v3 names with
   a glossary (option B)? **Open, Rafael decides.**
6. v4: grace period for a missed installment. Proposal: zero, like a missed
   close. **Open.**
