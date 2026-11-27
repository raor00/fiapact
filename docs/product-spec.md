# Product spec — Fiapact pilot

**Pre-hackathon skeleton. Nothing in this document is implemented yet.**
Solana **devnet** only, **test data** only, **no real money**.

> Fiapact — *The tab that pays itself back.* / *El fiado que se paga solo.*
> Category (a subtitle, not a licence claim): **social factoring on-chain for
> merchants** — credit against a merchant's *already-closed order*, funded by a
> **verified, named** funder, disbursed to the **supplier**, repaid from the
> merchant's own sales.

---

## 1. The problem, with sources

A neighbourhood shop sells every day and still cannot get formal credit to
restock. It extends credit to its own customers, but nobody extends credit to it.
The supplier does not release goods without payment.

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

**Where this repo says "TBD".** The dollar size of the *merchant working-capital
gap specifically in Venezuela* has no published official figure. It is written as
**TBD** everywhere. The qualitative observation (USDA FAS VE2023-0015, 2023) is
that lack of credit access blocks businesses from importing — an observation, not
a number.

---

## 2. Personas

### 2.1 The merchant — "Carmen" (fictional pilot persona)

**Carmen is not a real person and not a real store.** She is the pilot's demo
merchant: a shop with a POS, test data, level 1.

- Has sales every day and a closed order she cannot fund.
- Has a phone, not a laptop.
- Is *not* crypto-native. She must never read the word *wallet* or *blockchain*.

**What she sees:** a level, a grade, a percentage of each sale going to the
funder, a pending close, and voice/WhatsApp notices ("funded", "percentage
paid", "close pending", "level up").

### 2.2 The funder — verified and named

- A person or a company that passed KYC and AML screening. The diaspora is **one
  example**, not the product story: remittance-as-theme projects went **0 for 30**
  in the Top 30 of Dev3Pack May 2026.
- Signs in with email, no wallet (Pollar in the pilot).
- Funds **one named Pact**, sees the merchant profile, level, score, supplier and
  live state. Does not negotiate with the merchant.

### 2.3 The supplier

- The distributor or wholesaler named in the Pact. Receives the disbursement.
- Never touches the platform UI in the pilot; the on-chain transfer is the proof.

### 2.4 The customer at the counter

- Pays by Solana Pay QR (rail A), Pago Móvil or cash (rail B).
- Never creates an account. Never sees Fiapact as a brand requirement.

### 2.5 The human officer

- Confirms proposed terms, can freeze a line. **The AI agent never has this power.**

---

## 3. User stories

Format: **as … I want … so that …** — with the acceptance criterion that decides
whether the story is done.

### Merchant

| # | Story | Acceptance criterion |
| --- | --- | --- |
| M1 | As a merchant I upload a **closed order** with a named supplier and my POS history, so I can ask for liquidity on something already sold | Pact created with `invoice_hash`, supplier wallet, amount, term; no line items or PII on chain |
| M2 | As a merchant I get a **plain-language** proposal (level, grade, amount, term) so I can accept it without understanding underwriting | Proposal shows one reason sentence; a human confirms before anything is fundable |
| M3 | As a merchant I see that the money went **to my supplier**, so I know the goods are released | State shows "funded → paid to supplier"; merchant balance never increases |
| M4 | As a merchant I charge a sale with a **QR** and the repayment happens by itself | `repay_split` in the same transaction as payment; nothing to do afterwards |
| M5 | As a merchant I record **Pago Móvil / cash** sales at the counter so they count toward repayment | Sale recorded with unique receipt; `pending_settlement` accumulates |
| M6 | As a merchant I **close the day** in one tap, so I stay in good standing | `daily_close` settles the pending total; state becomes `settled` |
| M7 | As a merchant I get a **notice** when something changes, so I do not need to open an app | Voice/WhatsApp notice on funded, percentage paid, close pending, level up |
| M8 | As a merchant I can **never** see a wallet address or the word blockchain | UI copy test: grep the merchant app for "wallet"/"blockchain" — must be empty in user-facing strings |

### Funder

| # | Story | Acceptance criterion |
| --- | --- | --- |
| F1 | As a funder I sign up with my **email**, so I do not need a wallet | Session exists without a browser extension; no key material in the client |
| F2 | As a funder I pass **KYC + AML + sanctions** screening before I can fund | `FunderProfile` exists, not sanctioned, not expired |
| F3 | As a funder I see **named Pacts** with a merchant profile, level, score and supplier | Marketplace lists listed Pacts only; no anonymous pool exists in the UI |
| F4 | As a funder I fund **one Pact** and see the escrow release to the supplier | `fund_pact` then `pay_supplier`, each with a devnet signature |
| F5 | As a funder I see **each repayment**, per sale, with the transaction | SaleSplit events rendered with signatures |
| F6 | As a funder I see a **pending close** before it becomes a problem | Daily close state visible; no promise that it resolves |
| F7 | As a funder I see a **loss** clearly if the merchant defaults | `defaulted` state and zero projection language |

> We never use the words *banco*, *financiera* or *rendimiento* in the pitch. A
> funder funds a named Pact; there is no pooled fund and no promised return.

### Platform / ops

| # | Story | Acceptance criterion |
| --- | --- | --- |
| P1 | As an officer I confirm proposed terms by hand | No Pact becomes fundable without a human signature |
| P2 | As an officer I **freeze** a line when a close is missed | `freeze_line`; new Pacts blocked, incoming repayment still accepted |
| P3 | As an officer I can **explain** every movement to a regulator | Every state change emits an event; audit page rebuilds from signatures |
| P4 | As an engineer I can **reproduce** the demo from the README | Setup steps work on devnet with test data only |

---

## 4. Scope

### 4.1 MVP — what the weekend builds (nothing here is built yet)

| Area | In scope |
| --- | --- |
| Anchor program | `Pact`, escrow vault PDA, `MerchantProfile`/`Score`, `FunderProfile`, `DailyClose`; `pay_supplier`, `repay_split`, `daily_close`, `freeze_line`, `update_score`; events; devnet deploy |
| Merchant side | Pact upload (closed order + supplier + POS history), level proposal, QR checkout, Pago Móvil/cash record, daily close |
| Funder side | Email login, KYC/AML gate, Pact marketplace, Pact detail, portfolio |
| Compliance | KYC/KYB attestations without PII, tier caps, sanctions screening before funding, `freeze_line`, auditable events |
| Notices | WhatsApp text + ElevenLabs voice notes (behind flags) |

### 4.2 Demo only — shown on screen, deliberately not real

- **A second funder on the same Pact.** Interface only (proposal v3 §3.9). The
  program stays **1 funder ↔ 1 Pact**, because pooling third-party money without
  a licensed partner is exactly the legal risk we refuse to fake.
- **Virtual card module** in sandbox. The Pact disbursement goes to the supplier,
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
- Working-capital lines without a named supplier.

### 4.4 Non-goals

- **No mainnet.** Not for a "quick test", not at the end, not ever in this repo.
- **No real money, no real merchants, no real customers.** Test data only.
- **No custody of third-party funds as a business.** The program escrows one
  Pact's money and releases it to the named supplier; the platform never pools it.
- **No credit scoring sold as truth.** A level is a pilot heuristic, explained in
  one sentence, confirmed by a human.
- **No autonomous money movement.** The AI agent proposes and explains; a human
  confirms; the program enforces.
- **No yield, no return, no projection** anywhere in copy or UI.
- **No consumer lending.** Cashea-style consumer credit is a different product;
  we do not borrow its numbers either.
- **No mobile-native app** (Solana Mobile / Seeker track is out of scope).
- **No Telegram bot, no token, no NFT, no airdrop.**

---

## 5. Positioning, in one table

| Product | What it scores or sells | Why Fiapact is different |
| --- | --- | --- |
| **CredIA** (Ecuador, #17 in Dev3Pack May 2026) | Scores daily sales, small level-based credit lines, manual `register_payment` | Fiapact makes **the sale itself** repay, atomically, from the POS |
| **FactorBridge** (Peru, outside Top 30 in May 2026) | Scores the debtor through Peruvian bureaus, matches the invoice with a buyer | Fiapact funds a closed order and disburses to the **supplier**, with collection tied to sales |
| **Cashea** | Consumer credit to the buyer, by level, at an affiliated store | Fiapact is credit to the **merchant's closed order**, repaid by the merchant's sales |

Line for the pitch: **"CredIA scores sales; FactorBridge sells invoices. Fiapact
makes the sale itself pay."**

---

## 6. Success criteria for the weekend

Sourced, checkable, no vanity metrics:

1. A program **deployed on devnet**, with its address in the README — **29 of the
   30** projects in the Top 30 of Dev3Pack May 2026 had an executable program
   deployed, versus **42 %** of the rest (public gallery, 386 projects).
2. One **complete Pact** end to end: create → fund → pay supplier → 3–4 QR sales
   → daily close → level up.
3. A **freeze** demonstrated: missed close → `freeze_line` → next Pact refused.
4. A **video under 3 minutes** (2:00 if the Pollar track is claimed) and a live
   demo.
5. Every number in the README **carries its source**, and anything unmeasured says
   **TBD**.
