# Product spec — Fiapact pilot

**v4 (2026-11-27): the borrower is any earner with verifiable income, not only a
shop.** The program implements the v3 merchant shape; the generalization is
specified in `specs/002-borrower-generalization.md` and not applied to the code
yet. Solana **devnet** only, **test data** only, **no real money**.

> Fiapact — *The tab that pays itself back.* / *El fiado que se paga solo.*
> Category (a subtitle, not a licence claim): **purpose-bound credit on-chain
> for people who earn** — credit against a *concrete purpose* (a closed order, an
> invoice or an accepted quote), funded by a **verified, named** funder,
> disbursed to the **payee** (supplier, workshop, school, vendor), repaid from the
> borrower's own incoming money.

---

## 1. The problem, with sources

A neighbourhood shop sells every day and still cannot get formal credit to
restock. A home baker has an order for a party and no cash for the flour. A
salaried worker needs a certification course to keep her job and has to wait
months to save. All three **earn money every week**, and none of them gets formal
credit for a purchase that is already agreed. The supplier, the workshop or the
school does not release anything without payment.

Venezuela, World Bank **Global Findex** (survey year 2024):

| Indicator | Value |
| --- | --- |
| Adults 15+ with an account | **87.3 %** |
| Asked for a loan | **62.1 %** |
| Borrowed from a **formal institution** | **13.8 %** |
| Borrowed from **family or friends** | **25.6 %** |

Source: World Bank, Global Findex / WDI for Venezuela, survey year 2024
(API consulted 26 Nov 2026). The gap is not account access — it is *formal
credit*: people borrow, but mostly informally.

Adjacent, sourced context (never blended into one fake number):

- **41.2 % of employed people in Venezuela work on their own account**
  (*trabajadores por cuenta propia*), July 2024 (ENCOVI 2024, IIES-UCAB). This is
  the entrepreneur profile: people with income and no payroll.
- **~65,000 traditional *abastos*** and more than 3,500 supermarkets (ANSA, June
  2023 data, cited by USDA FAS, *Venezuela Exporter Guide*, VE2023-0015,
  21 Sep 2023). The 2026 census is **not published**, so we never say "65,000
  shops today".
- **US$4,305 million** in personal remittances received by Venezuela in 2025
  (World Bank, indicator `BX.TRF.PWKR.CD.DT`, updated 11 Nov 2026). 2024:
  US$3,806 M; 2023: US$3,524 M. There is **no official breakdown** of how much of
  that goes to inventory versus consumption — we do not invent one.
- **6,978,009** Venezuelan refugees and migrants in Latin America and the
  Caribbean, August 2026 (R4V platform, UNHCR/IOM). This is an LAC total, not a
  world total, and R4V itself warns of under-registration.
- **US$173.7 billion** in remittances to Latin America and the Caribbean in 2025,
  a record, +7.3 % (IDB, June 2026).
- **US$4.0 trillion** MSME finance gap in emerging markets in 2023, with Latin
  America and the Caribbean holding the **largest gap** by dollars and by share
  of GDP, plus **US$2.3 trillion** of demand from informal enterprises (IFC,
  *MSME Finance Gap*, 2026).

**Where this repo says "TBD".** The dollar size of the *working-capital gap of
shops, entrepreneurs and earners specifically in Venezuela* has no published official figure. It is written as
**TBD** everywhere. The qualitative observation (USDA FAS VE2023-0015, 2023) is
that lack of credit access blocks businesses from importing — an observation, not
a number.

---

## 2. Personas

All borrower personas are **fictional pilot personas with test data**. None is a
real person, store or customer.

### 2.1 The borrower: three kinds, one mechanic

Every borrower has the same four things: **income that can be verified**, a
**concrete purpose** with a named **payee**, a **level**, and a way for incoming
money to **repay automatically**.

| Kind (`BorrowerKind`) | Persona | Purpose (example, test data) | Proves income with | Repays with |
| --- | --- | --- | --- | --- |
| `Merchant` | **Carmen**, a bodega with a POS | A closed restock order from her distributor | POS history (+ Pago Móvil statements) | A share of every sale: QR splits at once; Pago Móvil / cash settle at the **daily** close |
| `Entrepreneur` | **Yusmary**, a home baker who sells cakes through Instagram and WhatsApp | Flour, eggs and boxes from a wholesaler for an order a client already confirmed | Payment-link / QR receipts, her order log, Pago Móvil incoming statements | A share of every incoming payment to her Fiapact QR or link; Pago Móvil / cash declared at a **daily or weekly** close |
| `Individual` | **Andreína**, an administrative assistant with a salary every fifteen days | An accounting course with a quote already accepted by the school | Pay slips or an employment letter, recurring incoming transfers | **Fixed installments** on her pay dates (or a share of each income if she routes it to her receiving QR) |

Other entrepreneur examples the same flow covers: a freelancer with a signed
client job, a phone-repair technician buying parts for jobs already booked, an
artisan buying materials for a confirmed order.

What every borrower sees: a level, a percentage or an installment, a pending
close or a due date, and voice/WhatsApp notices ("funded", "paid to your
supplier", "% paid", "close pending", "installment due", "level up"). **Never**
the words *wallet* or *blockchain*.

### 2.2 The funder: verified and named

- A person or a company that passed KYC and AML screening. The diaspora is **one
  example**, not the product story: remittance-as-theme projects went **0 for 30**
  in the Top 30 of Dev3Pack May 2026.
- Signs in with email, no wallet (Pollar in the pilot).
- Funds **one named Pact**, sees the borrower kind, level, score, purpose, payee
  and live state. Does not negotiate with the borrower.

### 2.3 The payee

- The supplier, wholesaler, workshop, school or vendor named in the Pact.
  Receives the disbursement. Never touches the platform UI in the pilot; the
  on-chain transfer is the proof.

### 2.4 Whoever pays the borrower

- The customer at the counter, the baker's client, the freelancer's client, or
  the employer. Pays by Solana Pay QR / payment link (rail A), or by Pago Móvil,
  cash or transfer (rail B). Never creates an account.

### 2.5 The human officer

- Confirms proposed terms, can freeze a line. **The AI agent never has this power.**

---

## 3. User stories

Format: **as … I want … so that …**, with the acceptance criterion that decides
whether the story is done.

### Borrower (all kinds)

| # | Story | Acceptance criterion |
| --- | --- | --- |
| B1 | As a borrower I upload a **concrete purpose** (closed order, invoice or accepted quote) with a named payee and my income proof, so I can fund something already agreed | Pact created with `purpose_kind`, `purpose_hash`, payee wallet, amount, term; no line items or PII on chain |
| B2 | As a borrower I get a **plain-language** proposal (level, grade, amount, term, and either a % or an installment) | Proposal shows one reason sentence; a human confirms before anything is fundable |
| B3 | As a borrower I see that the money went **to the payee**, so I know the goods or service are released | State shows "funded → paid to your supplier / school / workshop"; the borrower's balance never increases |
| B4 | As a merchant or entrepreneur I get paid with a **QR or payment link** and the repayment happens by itself | `repay_split` in the same transaction as the incoming payment |
| B5 | As a merchant or entrepreneur I record **Pago Móvil / cash** income so it counts toward repayment | Receipt recorded with a unique nonce; the pending total accumulates |
| B6 | As a merchant or entrepreneur I **close the period** (day or week) in one tap | `income_close` settles the pending total; state becomes `settled` |
| B7 | As an individual I pay a **fixed installment** on my pay date | `pay_installment` moves at least the installment; the next due date advances |
| B8 | As a borrower I get a **notice** when something changes | Voice/WhatsApp notice on funded, paid to payee, % paid, close pending, installment due, level up |
| B9 | As a borrower I can **never** see a wallet address or the word blockchain | UI copy test: grep the borrower app for "wallet"/"blockchain"; must be empty in user-facing strings |
| B10 | As a borrower I **earn my level by paying**: on time moves me up ($100 → $250 → $500, example values), late freezes me, default drops me a level and locks me | `evaluate_pact` applies the rule on chain; the audit page shows every event with an explorer link |

### Funder

| # | Story | Acceptance criterion |
| --- | --- | --- |
| F1 | As a funder I sign up with my **email**, so I do not need a wallet | Session exists without a browser extension; no key material in the client |
| F2 | As a funder I pass **KYC + AML + sanctions** screening before I can fund | `FunderProfile` exists, not sanctioned, not expired |
| F3 | As a funder I see **named Pacts** with the borrower kind, level, score, purpose and payee | Marketplace lists listed Pacts only; no anonymous pool exists in the UI |
| F4 | As a funder I fund **one Pact** and see the escrow release to the payee | `fund_pact` then `pay_payee` (v3 code: `pay_supplier`), each with a devnet signature |
| F5 | As a funder I see **each repayment**, per incoming payment or installment, with the transaction | split and installment events rendered with signatures |
| F6 | As a funder I see a **pending close** before it becomes a problem | Daily close state visible; no promise that it resolves |
| F7 | As a funder I see a **loss** clearly if the borrower defaults | `defaulted` state and zero projection language |

> We never use the words *banco*, *financiera* or *rendimiento* in the pitch. A
> funder funds a named Pact; there is no pooled fund and no promised return.

### Platform / ops

| # | Story | Acceptance criterion |
| --- | --- | --- |
| P1 | As an officer I confirm proposed terms by hand | No Pact becomes fundable without a human signature |
| P2 | As an officer I **freeze** a line when a close or an installment is missed | `freeze_line`; new Pacts blocked, incoming repayment still accepted |
| P3 | As an officer I can **explain** every movement to a regulator | Every state change emits an event; audit page rebuilds from signatures |
| P4 | As an engineer I can **reproduce** the demo from the README | Setup steps work on devnet with test data only |

---

## 4. Scope

### 4.1 MVP: what the weekend builds

| Area | In scope |
| --- | --- |
| Anchor program | `Pact` with purpose + payee, escrow vault PDA, `BorrowerProfile` (kind, income source, repay mode) / `Score`, `FunderProfile`, period close; `pay_payee`, `repay_split`, `income_close`, `pay_installment`, `freeze_line`, `update_score`; events; devnet deploy (v3 code implements the merchant-only shape; spec 002 generalizes it) |
| Borrower side | One app, copy per kind: purpose upload (order / invoice / quote + payee + income proof), level proposal, QR or payment link, Pago Móvil/cash record, daily or weekly close, installment payment |
| Funder side | Email login, KYC/AML gate, Pact marketplace, Pact detail, portfolio |
| Compliance | KYC (people, entrepreneurs, funders) / KYB (registered businesses) attestations without PII, purpose rule for individuals, tier caps, sanctions screening before funding, `freeze_line`, auditable events |
| Notices | WhatsApp text + ElevenLabs voice notes (behind flags) |

### 4.2 Demo only — shown on screen, deliberately not real

- **A second funder on the same Pact.** Interface only (proposal v3 §3.9). The
  program stays **1 funder ↔ 1 Pact**, because pooling third-party money without
  a licensed partner is exactly the legal risk we refuse to fake.
- **Virtual card module** in sandbox. The Pact disbursement goes to the payee,
  not to a card. A real card for residents in Venezuela is **not viable in three
  days**.
- **Bolívar off-ramp** (Coco Pago Móvil) as a separate labelled demo flow. The
  public Coco SDK signs on Polygon and Base, **not** Solana; whatever Coco
  confirms on Friday is what we show.

### 4.3 Roadmap — explicitly out of this weekend

- Many funders on one Pact; the platform buying the risk and reselling it.
  Both are **investment-fundraising regulation** territory and require a
  licensed partner.
- Solana Attestation Service instead of our own attestation PDA.
- Token-2022 receipt with default-frozen state and transfer hook (USDC is a
  classic SPL token and cannot carry the extensions).
- A real card issuer (Rain, Reap) after company KYB, for the diaspora.
- Public infrastructure API: portable score + automatic collection for any POS
  or marketplace (stage 6 of the scale story).
- Working-capital lines without a named payee.
- Personal purposes beyond the productive list (see `docs/compliance.md` §4b).

### 4.4 Non-goals

- **No mainnet.** Not for a "quick test", not at the end, not ever in this repo.
- **No real money, no real borrowers, no real customers.** Test data only.
- **No custody of third-party funds as a business.** The program escrows one
  Pact's money and releases it to the named payee; the platform never pools it.
- **No credit scoring sold as truth.** A level is a pilot heuristic, explained in
  one sentence, confirmed by a human.
- **No autonomous money movement.** The AI agent proposes and explains; a human
  confirms; the program enforces.
- **No yield, no return, no projection** anywhere in copy or UI.
- **No consumer lending.** Every Pact has a concrete, productive or
  income-protecting purpose and pays a named payee. An individual cannot get cash
  or fund pure consumption. Cashea-style consumer credit is a different product;
  we do not borrow its numbers either. The personal profile is the closest to
  consumer-credit rules, and `docs/compliance.md` §4b says so plainly.
- **No mobile-native app** (Solana Mobile / Seeker track is out of scope).
- **No Telegram bot, no tradable token, no NFT, no airdrop.** The optional
  reputation points (spec 002 §7.4) are Token-2022 **non-transferable**: they
  cannot be sold or sent, carry no money value, and only unlock better terms.

---

## 5. Positioning, in one table

| Product | What it scores or sells | Why Fiapact is different |
| --- | --- | --- |
| **CredIA** (Ecuador, #17 in Dev3Pack May 2026) | Scores daily sales, small level-based credit lines, manual `register_payment` | Fiapact makes **the sale itself** repay, atomically, from the POS |
| **FactorBridge** (Peru, outside Top 30 in May 2026) | Scores the debtor through Peruvian bureaus, matches the invoice with a buyer | Fiapact funds a concrete purpose and disburses to the **payee**, with collection tied to the borrower's incoming money |
| **Cashea** | Consumer credit for the buyer to purchase goods in its partner stores, by level | Fiapact funds a **concrete productive purpose** for whoever earns income, pays the **supplier or payee** directly, and is repaid from the borrower's **own incoming money** |

Line for the pitch: **"CredIA scores sales; FactorBridge sells invoices. Fiapact
makes your own income pay."**

---

## 6. Success criteria for the weekend

Sourced, checkable, no vanity metrics:

1. A program **deployed on devnet**, with its address in the README — **29 of the
   30** projects in the Top 30 of Dev3Pack May 2026 had an executable program
   deployed, versus **42 %** of the rest (public gallery, 386 projects).
2. One **complete Pact** end to end: create → confirm → fund → pay payee → 3–4 QR
   payments → close → level up (Carmen). A second, shorter Pact for Yusmary
   (weekly close) and, if the Individual profile is shown live, one installment
   for Andreína.
3. A **freeze** demonstrated: missed close or installment → `freeze_line` → next
   Pact refused.
4. A **video under 3 minutes** (2:00 if the Pollar track is claimed) and a live
   demo.
5. Every number in the README **carries its source**, and anything unmeasured says
   **TBD**.
