# Onboarding — merchant (KYB)

**Pre-hackathon skeleton.** "Carmen" below is a **fictional pilot persona**: a
shop with a POS and test data. She is not a real person and not a real store.

Two rules shape this whole flow:

1. **The merchant never sees the word *wallet* or *blockchain*.** She sees a
   level, a percentage, a pending close and plain notices.
2. **KYB, not KYC.** We verify the *business* exists and has real sales: business
   registration, a POS history, sanctions screening. On chain that becomes
   "verified, tier X" plus a hash. No documents, no business ID in the clear.

---

## 1. Flow

```mermaid
sequenceDiagram
  autonumber
  participant M as Merchant (Carmen)
  participant APP as apps/merchant
  participant API as Backend
  participant POS as POS connector
  participant P as Fiapact program

  M->>APP: phone number
  APP->>API: request code
  API-->>M: SMS code
  M->>APP: code
  APP->>API: session (no wallet, no seed phrase)
  M->>APP: business details + document photo
  APP->>API: KYB file
  API->>API: hash the KYB file (ID + salt)
  API->>POS: connect store, pull sales history
  POS-->>API: sales summary (off chain)
  API->>API: attestor signs "verified, tier X"
  API->>P: issue MerchantProfile + Score (hashes only)
  API-->>M: "Level 1 unlocked"
  M->>APP: upload a closed order (supplier + amount)
  APP->>API: propose level, grade, amount, term
  API-->>M: plain-language proposal
  M->>APP: accept
  APP->>P: create_pact (human-confirmed)
```

The human confirmation step is not decoration: `create_pact` is called only after
a person accepts the proposal, and the AI agent has no signer at all.

---

## 2. States

```mermaid
stateDiagram-v2
  [*] --> PhonePending
  PhonePending --> PhoneVerified: code accepted
  PhonePending --> Abandoned: code expired
  PhoneVerified --> KybPending: business details
  KybPending --> KybRejected: business cannot be verified
  KybPending --> PosPending: KYB ok
  PosPending --> PosRejected: no usable sales history
  PosPending --> ScreeningPending: history pulled
  ScreeningPending --> Blocked: sanctions / PEP / govt-linked hit
  ScreeningPending --> Level1: clear
  Level1 --> PactProposed: closed order uploaded
  PactProposed --> PactFunded: a funder funds it
  PactFunded --> Repaying: sales split / daily close
  Repaying --> Level2: Pact repaid on time
  Repaying --> Frozen: missed close or missed repayment
  Frozen --> Repaying: officer unfreezes after settlement
  Frozen --> Defaulted: written off
  Blocked --> [*]
  KybRejected --> [*]
  PosRejected --> [*]
  Abandoned --> [*]
```

| State | Merchant sees | Program holds |
| --- | --- | --- |
| `PhonePending` | "enter the code" | nothing |
| `PhoneVerified` | "let's check your business" | nothing |
| `KybPending` | upload prompt | nothing |
| `KybRejected` | plain reason category | nothing |
| `PosPending` | "connect your point of sale" | nothing |
| `PosRejected` | "we could not read a sales history" | nothing |
| `Blocked` | "we cannot open an account" | nothing |
| `Level1` | "Level 1 unlocked" + the demo cap | `MerchantProfile` + `Score` (hashes) |
| `PactProposed` | level, grade, amount, term, one reason sentence | `Pact` in `Draft` |
| `PactFunded` | "your supplier was paid" | `Pact` in `SupplierPaid` |
| `Repaying` | "% collected", pending close | `SaleReceipt`s, `DailyClose` |
| `Level2` | "you moved up a level" | `Score.level` bumped |
| `Frozen` | "your line is on hold" + what to do | `frozen = true` |
| `Defaulted` | what happened, without euphemism | `state = Defaulted` |

---

## 3. Level 1, and what "level" actually means

- Level 1 is the starting point after KYB: a **small** first Pact.
- The demo cap is a **design value**. The pack brief mentions ~**US$100** for
  level 1; the compliance research used tier 1 = **US$300** and tier 2 =
  **US$1,000** as design values. **These must be reconciled into one table before
  the demo — `TBD`, Rafael decides.**
- Level rises **only** when a Pact is repaid on time (`update_score`). A single
  missed daily close blocks the upgrade on this skeleton (`MAX_MISSED_CLOSES = 0`
  in `services/ai-level/src/rules.ts`).

The level is a heuristic with a one-sentence reason, confirmed by a human. It is
**not** a credit score and it is not sold as truth.

---

## 4. Failure paths

| Failure | Behaviour | What we never do |
| --- | --- | --- |
| SMS never arrives | resend with backoff; support path | fabricate a session |
| Wrong phone number | restart onboarding cleanly | keep a half-linked identity |
| KYB document unreadable | ask again, once, with a clear reason | approve on a blurry photo |
| Business cannot be verified | `KybRejected`, no Pact | create a profile "pending forever" |
| POS not connectable | offer a manual history upload, clearly marked as attested | pretend sales exist |
| Sanctions hit | `Blocked`, same generic message as anyone else | hint at which list matched |
| Screening API down | **fail closed**, no Pact creation | "probably fine" |
| Merchant has no closed order | no Pact: the MVP requires a named supplier | invent a working-capital line without a supplier |
| Merchant asks for a bigger amount | refused by the level cap, with the reason shown | negotiate below the table |
| Merchant misses the daily close | `Overdue` then `freeze_line`; notices sent | silently extend the deadline |
| Merchant hides a Pago Móvil sale | the close total will not add up; the officer sees it | claim the POS captures everything |
| Merchant tries a second Pact while frozen | `LineFrozen` | allow "just one more" |

The last two rows are the product's honesty test. The pitch says the POS is the
collection channel **even when the sale was not in USDC** — so a missing sale must
be a visible anomaly, not an invisible one.

---

## 5. What Carmen is told, in plain language

Approved copy shapes (plain local Venezuelan Spanish, no jargon):

- "Tu Pact #123 quedó en nivel 1, grado A; se cobra solo."
- "Tu Pact #123 fue fondeado; la mercancía quedó pagada al proveedor."
- "Vendiste hoy: se cobró un X %. Cierre pendiente: Y."
- "Subiste de nivel: el próximo Pact puede ser más grande."
- "Tu línea está en pausa: falta cerrar el día del 27."

Rejected words in merchant-facing copy: *wallet, blockchain, on-chain, smart
contract, PDA, transaction, hash, USDC-as-a-token-name* (she sees "dólares de
prueba", not a mint address).

Grep test for the merchant app: the user-facing strings must not contain
"wallet" or "blockchain" (see `docs/tasks.md`, task S3).

---

## 6. Open questions

1. Which POS connector do we actually demo? A real connector is out of scope; the
   demo may use a seeded export. **Open — must be stated in the video.**
2. Is the merchant's on-chain `owner` wallet platform-custodied for the pilot?
   Current design says yes (she has no wallet). This must be said out loud in
   `docs/compliance.md` and in the pitch. **Open for Rafael's wording.**
3. Manual history upload: allowed with an "attested by" label, or refused
   outright? **Open.**
