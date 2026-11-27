# Compliance — pilot posture

> **This is not legal advice.** It is the pilot's own operating posture, written
> so the team, the judges and any future reviewer can see exactly what the demo
> does and does not claim. Every regulatory statement below comes from the
> research sources listed in `docs/product-spec.md` and in the proposal v3
> sources; anything unverified is marked **TBD** or **[unverified]**.

**Pre-hackathon skeleton. Nothing described here is implemented yet.**

---

## 1. The pilot in one paragraph

Fiapact is a **three-day technical pilot on Solana devnet**, with **test data**,
**devnet USDC test tokens** and **fictional merchants**. There are **no real
customers, no real merchants, no real money and no public offering**. The
platform does **not** advance its own capital and does **not** pool third-party
funds: one **verified, named funder** funds **one named Pact**, and the program's
escrow releases that money to the **supplier** named in that Pact.

If this ever became a product, it would run through a **licensed partner** with a
full legal and administrative process. Nothing in this repository is a claim that
such a partner exists today.

---

## 2. Non-negotiables

| # | Rule | Where it is enforced |
| --- | --- | --- |
| 1 | **Devnet only.** No mainnet RPC, no mainnet mint, no real asset, ever | `Anchor.toml` (`cluster = "devnet"`), `.env.example`, code review |
| 2 | **Test data only.** Every merchant, supplier and sale is fictional | `scripts/seed-test-data.ts`, fixtures |
| 3 | **No custody of third-party funds as a business.** The program escrows one Pact and releases it to that Pact's supplier | `pay_supplier` sends only to `Pact.supplier` |
| 4 | **One funder per Pact.** Pooling is phase 2 and needs a licence | program shape (single `Pact.funder`) |
| 5 | **No PII on chain.** Hashes, levels, amounts, states only | `docs/data-model.md` |
| 6 | **A human confirms the terms.** The agent has no signer | `create_pact` after human confirmation |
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

## 4. KYB (merchant)

1. **Phone sign-up**, then business verification: the business exists, it has
   real sales, and it passes the same sanctions/PEP screening as the funder.
2. **POS history** is pulled or attested, and summarised off chain. Only a
   `history_hash` and an `attested_gmv` figure reach the chain.
3. On chain: **"verified, tier X"**, a level, and `kyb_hash` (business ID +
   salt, **never the ID in the clear**).

Program-side enforcement: `create_pact` fails with `MerchantNotVerified` for a
missing/expired profile and `LineFrozen` for a frozen line.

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
| Level, amount, grade, term | Rules propose; **a human confirms** | `create_pact` requires the human-confirmed args |
| Funding | The named funder | `fund_pact` requires a verified `FunderProfile` |
| Disbursement | Program, to the named supplier | `pay_supplier` rejects any other destination |
| Freeze | Compliance officer | `freeze_line` requires `Config.compliance_authority` |
| Level upgrade | Attestor, after an on-time close | `update_score` requires the profile attestor; a frozen line cannot be raised (it can still be marked down) |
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

- No real money, no real merchants, no real customers, no public operation.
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
   ID hash already travels in `FunderProfile`/`MerchantProfile`.

**Every item above is roadmap. None of it is claimed as done.**

---

## 10. Copy rules for the pitch and the README

| Never say | Say instead |
| --- | --- |
| "bank", "finance company" | "pilot", "prototype", "the program escrows one Pact" |
| "guaranteed return", "yield", "investors" | "a verified funder funds a named Pact" |
| "we are compliant" | "the pilot minimizes data and screens before funding; production needs a licensed partner" |
| "on-chain credit protocol for the underserved" | "credit against a merchant's closed order, repaid from her sales" |
| "we will operate in Venezuela" | "the pilot runs on devnet with test data" |

Rationale: the words in the left column describe an authorized financial
activity. We are not authorized, we are not in production, and we are not going
to imply otherwise in a three-minute video.
