# Onboarding — verified funder

**Pre-hackathon skeleton.** The flow below is the design; nothing is wired.

The funder is **a named person or company that passed KYC and AML** and funds
**one named Pact**. Not an anonymous pool, not a fund, not a yield product. The
diaspora is one example of a funder; it is not the pitch.

---

## 1. Flow

```mermaid
sequenceDiagram
  autonumber
  participant F as Funder
  participant W as apps/web
  participant API as Backend
  participant KYC as KYC/AML provider
  participant SC as Screening (sanctions/PEP)
  participant P as Fiapact program

  F->>W: enters email
  W->>API: request magic link (Pollar)
  API-->>F: email link
  F->>W: clicks link
  W->>API: session created (no wallet exposed)
  API->>KYC: identity + residence + source of funds
  KYC-->>API: verified / rejected
  API->>SC: screen wallet address + owner
  SC-->>API: clear / hit
  API->>API: compute per-Pact limit from tier
  API->>P: issue FunderProfile (attestor signed, hashes only)
  API-->>W: marketplace unlocked
  F->>W: opens a named Pact, reads borrower kind + purpose + payee + terms
  F->>W: "Fund this Pact"
  W->>P: fund_pact (devnet USDC into escrow)
  P-->>W: PactFunded
```

**The funder never sees a wallet, a seed phrase or a "connect wallet" button.**
The address that signs `fund_pact` is created and operated server-side for the
pilot. That is a deliberate pilot simplification and it is stated in
`docs/compliance.md`, not hidden.

---

## 2. States

```mermaid
stateDiagram-v2
  [*] --> EmailPending
  EmailPending --> SessionActive: link clicked
  EmailPending --> Abandoned: link expires (15 min)
  SessionActive --> KycPending: starts KYC
  SessionActive --> Abandoned: never starts
  KycPending --> KycRejected: document/identity fails
  KycPending --> ScreeningPending: KYC ok
  ScreeningPending --> Blocked: sanctions / PEP / govt-linked hit (EO 13884)
  ScreeningPending --> Verified: clear
  Verified --> LimitAssigned: tier cap computed
  LimitAssigned --> Funding: funds one named Pact
  Funding --> Funding: additional Pacts
  LimitAssigned --> Expired: attestation expiry reached
  Expired --> KycPending: re-attest
  Blocked --> [*]
  KycRejected --> [*]
  Abandoned --> [*]
```

| State | What the funder sees | What the program holds |
| --- | --- | --- |
| `EmailPending` | "Check your email" | nothing |
| `SessionActive` | onboarding checklist | nothing |
| `KycPending` | upload/provide identity | nothing |
| `KycRejected` | plain reason category, no document detail | nothing |
| `ScreeningPending` | "we are checking a few lists" | nothing |
| `Blocked` | "we cannot open an account for you" — no appeal promise | nothing |
| `Verified` | marketplace visible, funding still gated by tier | `FunderProfile` (hashes only) |
| `LimitAssigned` | per-Pact cap shown honestly as a **design value** | `limit_per_pact` |
| `Expired` | funding disabled until re-attested | profile marked expired |

---

## 3. What is collected, and where it goes

| Data | Collected | Stored |
| --- | --- | --- |
| Email | yes (login) | off chain only |
| Legal identity, residence | yes (KYC) | off chain only; **hash** on chain |
| Source of funds | yes (AML) | off chain only; **hash** on chain |
| Sanctions / PEP / govt-linked check | yes | verdict `sanctioned: bool` + response hash on chain |
| Wallet address | created platform-side | on chain (it is a public address) |
| Documents | images/PDFs | off chain, access-controlled, never on chain |

Screening covers **OFAC** and **UN** lists, blocks **PEPs** and persons or
entities linked to the Government under **EO 13884** (which targets the
Government and PdVSA — not Venezuelans in general). Circle can also block
addresses on its own; the pilot does not rely on that as a control.

---

## 4. Failure paths (must be visible, not silently handled)

| Failure | Behaviour | What we never do |
| --- | --- | --- |
| Magic link expired | Clear message, resend option | Silently create a second identity |
| Email already registered | Same message as new email (no account enumeration) | Reveal whether the email exists |
| KYC provider down | "We cannot verify right now" + retry; no partial approval | Mark as verified "temporarily" |
| Sanctions hit | `ScreeningRejected`; funding blocked; incident recorded | Allow funding and "fix it later" |
| PEP / govt-linked | Blocked with the same generic message | Explain which list matched |
| Screening API down | **Fail closed**: no funding until a clear result exists | Fall back to "probably fine" |
| Attestation expired | Funding disabled | Keep funding on a stale attestation |
| Wrong devnet mint in wallet | `WrongMint`, transaction fails before money moves | Retry on mainnet (never allowed) |
| Two identical fundings (double click) | `InvalidPactState` on the second (Pact already `Funded`) | Absorb it silently |
| Funder tries to fund a second Pact with the same money | Blocked by the escrow balance check | Allow an over-commitment |

The "fail closed" line is not a slogan: the AML research for this pilot lists
sanctions screening as the control that must never be optional, and the program
enforces it with `ScreeningRejected` before any transfer.

---

## 5. Limits

| Constraint | Pilot value | Status |
| --- | --- | --- |
| Verification tiers | 0–2 | design |
| Per-Pact cap by tier | Placeholders; must be reconciled with the pack brief (level 1 at ~100 USDC) and the AML research (tier 1 = 300, tier 2 = 1_000) | **TBD — Rafael decides one set** |
| One funder per Pact | enforced by program shape | design |
| Many Pacts per funder | allowed, subject to caps | design |

Every cap in this table is a **design value**, not a regulatory limit, and the UI
must say so.

---

## 6. Open questions

1. **Pollar**: does its `sendPayment` path on Solana let the funder pay from an
   email identity with no visible wallet — and does that satisfy the "funded by a
   named funder" story on chain? **Open.**
2. Does the pilot screen the **funder's wallet** or the **funder's person**, or
   both? The current shape screens both and stores the verdict. **Open.**
3. If KYC is delegated to a partner (Coco's `identity.verified` is the candidate),
   can that result be reused for our `FunderProfile`? Coco's terms do not say.
   **Open — ask Friday at UCV.**
