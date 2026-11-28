# Compliance — pilot posture

> **This is not legal advice.** It is the pilot's own operating posture, written
> so the team, the judges and any future reviewer can see exactly what the demo
> does and does not claim. Every regulatory statement below comes from the
> research sources listed in `docs/product-spec.md` and in the proposal v3
> sources; anything unverified is marked **TBD** or **[unverified]**.

**v4 (2026-11-27): the borrower can be a business, an entrepreneur or an
individual with regular income.** The program implements the v3 merchant shape;
`specs/002-borrower-generalization.md` generalizes it.

---

## 1. The pilot in one paragraph

Fiapact is a **three-day technical pilot on Solana devnet**, with **test data**,
**devnet USDC test tokens** and **fictional borrowers** (a shop, an entrepreneur,
an individual). There are **no real customers, no real borrowers, no real money
and no public offering**. The
platform does **not** advance its own capital and does **not** pool third-party
funds: one **verified, named funder** funds **one named Pact**, and the program's
escrow releases that money to the **payee** (supplier, workshop, school, vendor)
named in that Pact. Nobody receives cash.

If this ever became a product, it would run through a **licensed partner** with a
full legal and administrative process. Nothing in this repository is a claim that
such a partner exists today.

---

## 2. Non-negotiables

| # | Rule | Where it is enforced |
| --- | --- | --- |
| 1 | **Devnet only.** No mainnet RPC, no mainnet mint, no real asset, ever | `Anchor.toml` (`cluster = "devnet"`), `.env.example`, code review |
| 2 | **Test data only.** Every borrower, payee and payment is fictional | `scripts/seed-test-data.ts`, fixtures |
| 3 | **No custody of third-party funds as a business.** The program escrows one Pact and releases it to that Pact's payee | `pay_supplier` (v4 `pay_payee`) sends only to `Pact.supplier` (v4 `payee`) |
| 4 | **One funder per Pact.** Pooling is phase 2 and needs a licence | program shape (single `Pact.funder`) |
| 5 | **No PII on chain.** Hashes, levels, amounts, states only | `docs/data-model.md` |
| 6 | **A human confirms the terms.** The agent has no signer | `confirm_terms` (`Draft -> Listed`) signed by the compliance authority |
| 9 | **Purpose-bound only.** Every Pact names a concrete purpose and a payee; individuals only for productive or income-protecting purposes; level 1 cap US$100 for every kind | `create_pact` args, rules service, human review |
| 7 | **No yield, no return, no projection** in any copy | copy review, README, panel |
| 8 | **Unlicensed-partner language is banned from the pitch**: no bank, no finance company, no guaranteed return | pitch and README review |

---

## 3. KYC, AML and sanctions (funder)

The funder passes, in order:

1. **Email login** (no wallet exposed to the funder).
2. **KYC**: identity and residence verified by a provider. On chain: `kyc_hash`
   and a tier. Documents stay off chain, always.
3. **AML / source of funds**: declared and recorded (off chain, hashed on chain).
4. **Sanctions screening**: OFAC and UN lists, PEP blocking, and blocking of
   persons or entities linked to the Venezuelan Government under **EO 13884**
   (which targets the Government and PdVSA — **not** Venezuelans in general).
5. **Wallet screening**: a sanctions/risk check on the Solana address itself.
   Candidate providers from the research: the free Chainalysis sanctions API, the
   Range risk API, or a demo list. **TBD which one the demo uses.**
6. **Limits**: a per-Pact cap by tier. All caps are **design values**, not
   regulatory limits, and the UI must say so.

Program-side enforcement: `fund_pact` fails with `ScreeningRejected` when
`FunderProfile.sanctioned` is true, and with `FunderNotVerified` when the profile
is missing or expired. Screening **fails closed**: no result means no funding.

---

## 4. Verifying the borrower: KYB or KYC

| Borrower kind | Check | On chain |
| --- | --- | --- |
| `Merchant`, registered | **KYB**: the business exists, has real sales, passes sanctions/PEP screening | `verification = Kyb`, `verification_hash = sha256(RIF + salt)`, tier, kind |
| `Merchant` without registration | **KYC** of the owner; onboarded as `Entrepreneur` | `verification = Kyc` |
| `Entrepreneur` | **KYC** of the person (+ KYB only if a business ID exists) | `verification = Kyc` (or `Kyb`) |
| `Individual` | **KYC** of the person | `verification = Kyc` |

For every kind:

1. **Phone sign-up**, then identity or business verification, then the same
   sanctions / PEP / government-linked screening as the funder.
2. **Income proof** (POS history, payment-link or QR receipts, sales records,
   pay slips, recurring incoming transfers) is pulled or attested and summarised
   off chain. Only a `history_hash` and an attested income figure reach the
   chain.
3. On chain: **"verified, tier X, kind Y"**, a level, and a **salted** hash.
   Never an ID in the clear.

Program-side enforcement today (v3 code): `create_pact` fails with
`MerchantNotVerified` for a missing/expired profile and `LineFrozen` for a frozen
line. Spec 002 adds `KindNotAllowed` and `PurposeNotAllowed`.

---

## 4b. The personal profile: the honest risk

Lending to a **person** for something that person buys is the profile closest to
**consumer credit**, and consumer credit usually carries its own rules (rate
limits, disclosure, collection practices). Which rules would apply in Venezuela
to this design is **[unverified, TBD with a lawyer]**. We do not claim it is
outside them.

What the pilot does to stay on the purpose-bound, productive side:

1. **A concrete purpose with a quote already accepted by a named payee.** No cash,
   no open line, no "buy whatever you want".
2. **Productive or income-protecting purposes only** for individuals: a tool,
   equipment, a work-vehicle repair, a course or certification. Pure consumption
   is refused.
3. **The money goes to the payee**, never to the person.
4. **Small and capped**: level 1 = US$100, one Pact at a time, no rollover.
5. **The cost is a fixed term in the Pact**, published before funding, never a
   variable rate and never described as yield.
6. **Installments match the pay date**, so the person is not pushed into a
   payment she cannot make.
7. **Devnet and test data only.** Production needs a licensed partner and a
   legal review of consumer-credit rules before an individual can borrow.

**Option for the demo:** show `Merchant` and `Entrepreneur` live, and the
`Individual` flow as a labelled screen ("roadmap, needs legal review"). Rafael
decides.

---

## 5. Data minimization

| Principle | How |
| --- | --- |
| Collect only what the decision needs | No address, no date of birth, no document scans on chain |
| Hash identifiers, salt the short ones | `kyb_hash = sha256(RIF + salt)`; a bare hash of a guessable ID is a lookup table, not privacy |
| Keep documents off chain | KYC/KYB files live in one access-controlled store, not in the wallet, not in the repo |
| Never log secrets | No key material, no documents, no tokens in logs or errors |
| Delete on policy, not by accident | Off-chain files have a retention rule; on-chain facts are permanent by nature and are kept minimal for that reason |

---

## 6. Human in the loop

| Decision | Who decides | Program guardrail |
| --- | --- | --- |
| Level, amount, grade, term, % or installment | Rules propose; **a human confirms** | `confirm_terms` signed by the compliance authority |
| Funding | The named funder | `fund_pact` requires a verified `FunderProfile` |
| Disbursement | Program, to the named payee | `pay_supplier` (v4 `pay_payee`) rejects any other destination |
| Freeze | Compliance officer | `freeze_line` requires `Config.compliance_authority` |
| Level upgrade | Attestor, after an on-time close or installment | `update_score` requires the profile attestor; a frozen line cannot be raised (it can still be marked down) |
| Anything money-moving by the AI agent | **Never** | The agent has no key and no signer |

---

## 7. Auditability

Every state change emits an event with no PII: `PactCreated`, `PactFunded`,
`SupplierPaid`, `SaleSplit`, `DayClosed`, `LineFrozen`, `LevelUpdated`,
`ScreeningRecorded`, `AttestationIssued`, `ConfigInitialized`. The funder panel
and the audit page rebuild history from signatures, so no indexer is required for
the demo.

Receipts and Pacts are permanent and independently checkable on the devnet
explorer. That is the part of the compliance story a judge can verify without
trusting us.

---

## 8. What is explicitly NOT done in the pilot

- No real money, no real borrowers, no real customers, no public operation.
- No cash to any borrower; no personal purpose outside the productive list.
- No pooling of third-party funds, and **no opening a Pact to many funders**.
- No promise of return; no yield figure.
- No Token-2022 receipt, no transfer hook (USDC is a classic SPL token and cannot
  carry those extensions).
- No Solana Attestation Service (SAS) — our own PDA for the pilot, SAS on the
  roadmap.
- No claim of regulatory compliance. **Not legal advice.**

---

## 9. Route to production (roadmap, not built)

Kept short and honest, because the research is explicit about the risk:

1. **The largest legal risk is not crypto, it is fundraising.** In Venezuela,
   taking third-party funds to lend them without authorization from the banking
   regulator is a criminal offence under the banking law (art. 214, per the
   research). Lending with your **own** capital sits outside that. Therefore: the
   pilot funds a **named Pact with a named funder**, never a pool, and production
   requires a **licensed partner** — the same pattern comparable products use in
   other markets (a partner bank behind the capital product).
2. **AML/CFT programme** under the local organised-crime and terrorism-financing
   law, with suspicious-activity reporting through the financial intelligence
   unit. **[unverified for a non-bank platform — TBD]**
3. **Crypto exchange licensing**: the national crypto regulator has been in
   restructuring since 2023 and publishes no public registry; the known 2026
   licences are a very short list. Ramp partners must be licensees.
   **[TBD — do not assert]**
4. **OFAC**: the Venezuela programme blocks the Government and PdVSA (EO 13884)
   and designated persons (EO 13850). It is **not** an embargo on the population.
   Onboarding must filter SDN and PEPs.
5. **USDC**: Circle's restricted territories today are Cuba, Iran, North Korea and
   the occupied regions of Ukraine — Venezuela is **not** among them for the
   global terms, but the EEA version does list it, and Circle can block addresses
   at its own discretion.
6. **Travel Rule**: the FATF optional de-minimis threshold is USD/EUR 1,000;
   below it, originator and beneficiary name and wallet are still required.
   Whether Venezuela adopted its own threshold is **[unverified]**.
7. **KYB formalities** for a non-bank platform are **[unverified]**. The business
   ID hash already travels in `FunderProfile`/`MerchantProfile` (v4 `BorrowerProfile`).
8. **Consumer-credit rules** for the `Individual` kind: **[unverified, TBD with a
   lawyer]**; see §4b.

**Every item above is roadmap. None of it is claimed as done.**

---

## 10. Copy rules for the pitch and the README

| Never say | Say instead |
| --- | --- |
| "bank", "finance company" | "pilot", "prototype", "the program escrows one Pact" |
| "guaranteed return", "yield", "investors" | "a verified funder funds a named Pact" |
| "we are compliant" | "the pilot minimizes data and screens before funding; production needs a licensed partner" |
| "on-chain credit protocol for the underserved" | "credit for a concrete purpose, paid to the supplier, repaid from her own income" |
| "token", "cashback", "rewards worth X" for the points | "puntos de reputación, no se pueden vender ni transferir" |
| "préstamo personal", "crédito de consumo" | "un Pact con un propósito concreto, pagado directo al proveedor" |
| "we will operate in Venezuela" | "the pilot runs on devnet with test data" |

Rationale: the words in the left column describe an authorized financial
activity. We are not authorized, we are not in production, and we are not going
to imply otherwise in a three-minute video.

---

## 11. v5: supplier catalog, delivery escrow and the restock agent (spec 003)

Design only, not in the code. Spec: `specs/003-supplier-marketplace-escrow-agent.md` §14.

### 11.1 Supplier KYB

- Off chain: business ID (RIF), legal representative, beneficial owners where
  applicable, settlement wallet. Screening of the company **and** its
  representative against OFAC SDN (incl. persons designated under EO 13850 and
  entities blocked under EO 13884) and UN lists, PEP check, wallet risk screening
  of the settlement address. **Fail closed:** no screening result, no listing.
- On chain: `kyb_attested` flag, `verification_hash` (salted), `screening_hash`,
  `expires_at`. No name, ID, address or phone.
- Re-screen on KYB expiry and before each release in production (pilot: at
  onboarding only, stated).

### 11.2 Purpose-bound flow as the AML argument

The borrower never receives the funder's money. It goes from the funder to a
program-held escrow and from there **only** to a KYB-verified supplier, **only**
after the borrower confirms delivery (or a silent window expires, or a human
arbiter decides). The funder can follow every unit per SKU on the explorer. That
is the strongest answer to "can this be used to move money?": there is no exit
to an arbitrary address in any instruction.

### 11.3 Disputes

- Human arbiter in the pilot (`Config.compliance_authority`), reason code and
  evidence hash on chain, files off chain, encrypted, retention per
  `docs/data-model.md` §5.
- Residual risks, stated: collusion between borrower and supplier; a fake
  shipment is caught only if the borrower disputes in time; declared (rail-B)
  sales are weaker evidence than QR sales.
- Production needs terms of service for the escrow and dispute process, and the
  licensed partner from §9. **Not legal advice.**

### 11.4 The restock agent

- In the MVP the agent spends **only the borrower's own money** (her restock
  reserve, fed by her own sales). It never touches a funder's money.
- Its key is a delegate key with one permission (`agent_place_order`), inside a
  policy the borrower signs, capped by her level limit, with three kill switches
  (borrower, officer, global pause). Every action emits an event labelled
  "agente" on the audit page.
- The agent cannot accept goods. A human confirms every delivery before any
  supplier is paid.
- An agent that draws on a funder's line (`RestockFunding::PactLine`) is
  **roadmap only**, behind the licensed partner.

### 11.5 Copy

| Never say | Say instead |
| --- | --- |
| "we hold your money", "custodian" | "custodia del programa hasta que confirmes" |
| "marketplace de inversión", "invest in inventory" | "catálogo de proveedores verificados" |
| "the AI manages your money" | "reposición automática dentro de tus topes; tú confirmas lo que llega" |
| "USDT" (if the demo uses devnet USDC) | "dólares digitales de prueba (USDC devnet)" |

