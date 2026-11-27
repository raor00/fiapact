# Onboarding: borrower (merchant, entrepreneur or individual)

**v4 (2026-11-27).** Replaces `onboarding-merchant.md`. The borrower is **any
earner with verifiable income**: a shop, an entrepreneur, or a person with
regular income. The code still implements the v3 merchant-only shape;
`specs/002-borrower-generalization.md` is the change to apply.

The three personas below are **fictional pilot personas with test data**:

- **Carmen** (`Merchant`): a bodega with a POS.
- **Yusmary** (`Entrepreneur`): a home baker who sells through Instagram and
  WhatsApp.
- **Andreína** (`Individual`): an administrative assistant paid every fifteen days.

Three rules shape the whole flow, for every kind:

1. **The borrower never sees the word *wallet* or *blockchain*.** She sees a
   level, a percentage or an installment, a pending close or a due date, and
   plain notices.
2. **Verify the right thing.** **KYB** for a registered business (it exists, has
   real sales, passes screening). **KYC** for a person: entrepreneurs and
   individuals, and any shop without a business registration. On chain that
   becomes "verified, tier X, kind Y" plus a salted hash. No documents, no ID in
   the clear.
3. **A concrete purpose, paid to the payee.** No Pact without a closed order, an
   invoice or an accepted quote, and a named payee. Nobody receives cash.

---

## 1. One flow, three proofs of income

```mermaid
sequenceDiagram
  autonumber
  participant B as Borrower
  participant APP as apps/borrower
  participant API as Backend
  participant SRC as Income source
  participant P as Fiapact program

  B->>APP: phone number
  APP->>API: request code
  API-->>B: SMS code
  B->>APP: code
  APP->>API: session (no wallet, no seed phrase)
  B->>APP: "I am a shop / I sell on my own / I have a salary"
  B->>APP: ID or business details + document photo
  APP->>API: KYB file (registered shop) or KYC file (person)
  API->>API: hash the file (ID + salt)
  API->>SRC: pull or receive the income proof
  SRC-->>API: income summary (off chain)
  API->>API: screening (sanctions, PEP, govt-linked)
  API->>API: attestor signs "verified, tier X, kind Y"
  API->>P: register_borrower (hashes, kind, income source, repay mode)
  API-->>B: "Level 1 unlocked"
  B->>APP: upload the purpose (order / invoice / quote) + payee + amount
  APP->>API: propose level, grade, amount, term, % or installment
  API-->>B: plain-language proposal
  B->>APP: accept
  APP->>P: create_pact (Draft)
  API->>P: confirm_terms by the human officer (Listed)
```

The human confirmation is not decoration: `confirm_terms` is signed by the
compliance officer, and the AI agent has no signer at all.

---

## 2. How each kind proves income and repays

| | `Merchant` (Carmen) | `Entrepreneur` (Yusmary) | `Individual` (Andreína) |
| --- | --- | --- | --- |
| **Verification** | KYB if registered (RIF + salt); KYC of the owner otherwise, and then onboarded as `Entrepreneur` | KYC (+ KYB only if she has a registered business ID) | KYC |
| **Income proof (`IncomeSource`)** | `PosHistory` (POS export); `PaymentStatements` as backup | `PaymentLinkHistory` (QR / payment-link receipts), `SalesRecords` (order log, invoices to clients), `PaymentStatements` (Pago Móvil incoming) | `Payroll` (pay slips or employment letter), `RecurringTransfers` (salary or retainer arriving on statements) |
| **What the review looks at** | Regular sales over the review window; the size of the order against those sales | Regular incoming payments; the confirmed client order or job behind the purpose | A regular income that arrives on fixed dates; the installment against that income |
| **Purpose (`PurposeKind`)** | `ClosedOrder` from a distributor | `ClosedOrder` from a wholesaler, or `Invoice` / `Quote` for parts or materials for a confirmed job | `Quote` already accepted by the payee (course, tool, equipment, work-vehicle repair) |
| **Payee** | Distributor | Wholesaler, parts or materials vendor | School, workshop, equipment vendor |
| **Repayment (`RepayMode`)** | `PercentOfIncoming`, **daily** close | `PercentOfIncoming`, **daily or weekly** close (sales are irregular) | `FixedInstallments` on pay dates (e.g. every 15 days); `PercentOfIncoming` allowed if she routes her income to her receiving QR |
| **Rail A (atomic)** | Customer pays the Fiapact QR at the counter | Client pays her Fiapact QR or payment link | Employer or client pays to her receiving QR (optional) |
| **Rail B (settled later)** | Pago Móvil / cash recorded at the counter, settled at the daily close | Pago Móvil / cash / transfer declared, settled at the close | Not needed with installments |
| **Missed obligation** | Missed daily close → freeze | Missed close → freeze | Missed installment → freeze |

**Why a person without sales still fits:** the mechanic never needed sales. It
needs money that arrives regularly and a rule that takes a part of it first. For a
salaried person the simplest honest rule is a fixed installment on the day the
salary lands.

---

## 3. States

```mermaid
stateDiagram-v2
  [*] --> PhonePending
  PhonePending --> PhoneVerified: code accepted
  PhonePending --> Abandoned: code expired
  PhoneVerified --> VerificationPending: kind chosen, ID / business details
  VerificationPending --> VerificationRejected: cannot be verified
  VerificationPending --> IncomePending: KYB or KYC ok
  IncomePending --> IncomeRejected: no usable income proof
  IncomePending --> ScreeningPending: income summarised
  ScreeningPending --> Blocked: sanctions / PEP / govt-linked hit
  ScreeningPending --> Level1: clear
  Level1 --> PactProposed: purpose uploaded
  PactProposed --> PactListed: human confirms
  PactListed --> PactFunded: a funder funds it
  PactFunded --> Repaying: payments split / close / installment
  Repaying --> Level2: Pact repaid on time
  Repaying --> Frozen: missed close or missed installment
  Frozen --> Frozen: incoming payments still land
  Frozen --> Defaulted: written off
  Blocked --> [*]
  VerificationRejected --> [*]
  IncomeRejected --> [*]
  Abandoned --> [*]
```

| State | Borrower sees | Program holds |
| --- | --- | --- |
| `PhonePending` | "enter the code" | nothing |
| `PhoneVerified` | "tell us how you earn" | nothing |
| `VerificationPending` | upload prompt | nothing |
| `VerificationRejected` | plain reason category | nothing |
| `IncomePending` | "show us how money comes in" | nothing |
| `IncomeRejected` | "we could not read a regular income" | nothing |
| `Blocked` | "we cannot open an account" | nothing |
| `Level1` | "Level 1 unlocked" + the cap | `BorrowerProfile` + `Score` (hashes, kind) |
| `PactProposed` | level, grade, amount, term, % or installment, one reason sentence | `Pact` in `Draft` |
| `PactListed` | "a funder can now pick it" | `Pact` in `Listed` |
| `PactFunded` | "your supplier / school / workshop was paid" | `Pact` in `SupplierPaid` (v4: payee paid) |
| `Repaying` | "% collected" or "next installment on the 30th" | receipts, close or installment records |
| `Level2` | "you moved up a level" | `Score.level` bumped |
| `Frozen` | "your line is on hold" + what to do | `frozen = true` |
| `Defaulted` | what happened, without euphemism | `state = Defaulted` |

---

## 4. Level 1, and what "level" means

- Level 1 is the starting point after verification: a **small** first Pact.
- **Level 1 cap: US$100 for every kind** (design value, as proposed, not a
  regulatory limit). Levels 2+ are **TBD, Rafael decides**. The older research
  values (tier 1 = US$300, tier 2 = US$1,000) are kept only as a reference for
  later levels.
- Level rises **only** when a Pact is repaid on time (`update_score`). A single
  missed close or installment blocks the upgrade on the pilot
  (`MAX_MISSED_CLOSES = 0` in `services/ai-level/src/rules.ts`).

The level is a heuristic with a one-sentence reason, confirmed by a human. It is
**not** a credit score and it is not sold as truth.

---

## 5. Failure paths

| Failure | Behaviour | What we never do |
| --- | --- | --- |
| SMS never arrives | resend with backoff; support path | fabricate a session |
| ID or business document unreadable | ask again, once, with a clear reason | approve on a blurry photo |
| Cannot be verified | `VerificationRejected`, no Pact | create a profile "pending forever" |
| Income proof missing or irregular | `IncomeRejected`, with what would work | pretend income exists |
| POS / payment history not connectable | manual upload, clearly marked "attested by" | treat it as automatic |
| Sanctions hit | `Blocked`, same generic message as anyone else | hint at which list matched |
| Screening API down | **fail closed**, no Pact | "probably fine" |
| No concrete purpose or no payee | no Pact | invent a cash line |
| Individual asks for pure consumption | refused: outside the pilot purposes | fund it "just this once" |
| Bigger amount than the level | refused by the cap, with the reason shown | negotiate below the table |
| Missed close or installment | `Overdue` / due date passed, then `freeze_line`; notices sent | silently extend the deadline |
| Hidden Pago Móvil income | the close will not add up; the officer sees it | claim the app captures everything |
| Second Pact while frozen | `LineFrozen` | allow "just one more" |

---

## 6. What each borrower is told, in plain language

Plain Venezuelan Spanish, no jargon:

- "Tu Pact #123 quedó en nivel 1, grado A; se cobra solo."
- Carmen: "Tu Pact fue fondeado; la mercancía quedó pagada al proveedor."
- Yusmary: "Ya le pagamos al mayorista. Cada vez que te paguen por tu QR, un pedacito va al Pact."
- Andreína: "Ya le pagamos al instituto. Tu cuota es el 15 y el 30, el día que cobras."
- "Cierre pendiente de esta semana: Y."
- "Subiste de nivel: el próximo Pact puede ser más grande."
- "Tu línea está en pausa: falta la cuota del 30."

Rejected words in borrower-facing copy: *wallet, blockchain, on-chain, smart
contract, PDA, transaction, hash, USDC-as-a-token-name* (she sees "dólares de
prueba", not a mint address).

Grep test for the borrower app: user-facing strings must not contain "wallet" or
"blockchain" (see `docs/tasks.md`, task S3).

---

## 7. Open questions

1. Which income connector do we demo? A real POS or bank connector is out of
   scope; the demo uses seeded exports, and the video must say so. **Open.**
2. Is the borrower's on-chain `owner` wallet platform-custodied for the pilot?
   Current design says yes (she has no wallet). Must be said in
   `docs/compliance.md` and in the pitch. **Open for Rafael's wording.**
3. Manual income upload: allowed with an "attested by" label, or refused?
   **Open.**
4. Is the `Individual` kind shown **live** in the demo or only on a screen?
   See `docs/compliance.md` §4b. **Rafael decides.**
5. Entrepreneur close: daily or weekly by default? Proposal: weekly. **Open.**
