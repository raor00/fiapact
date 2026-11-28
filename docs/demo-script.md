# Demo script — storyboard

**v4 (2026-11-27): three borrowers, one mechanic.** Carmen (shop) carries the
full on-chain spine; Yusmary (entrepreneur) and Andreína (individual) show that
the same Pact works for anyone who earns. No shot can be recorded until the
program is built and deployed (needs GO).

Two cuts, one recording session:

- **Master cut: 2:52** (under 3:00 — the Solana track requirement).
- **Pollar cut: 1:58** (under 2:00 — required **only if** the Pollar track is
  claimed). It is the master with the borrower-onboarding, second-borrower and card-module shots
  removed; the Pact → funder → payee → payment → close spine is untouched.

Every claim in the voiceover must be visible on screen. If a thing is a mock, the
voiceover says "simulated" in the same breath.

---

## 1. Recording rules

1. **Devnet only, on screen.** The cluster indicator ("Devnet") must be legible in
   at least one shot. Never record against mainnet, never fake a balance.
2. **Every on-chain claim has a signature.** If the voiceover says "the supplier
   got paid", the next shot shows that transfer in the explorer.
3. **One take per section**, so a mistake costs seconds, not minutes.
4. **No numbers that are not sourced.** The only figures spoken are the World
   Bank Findex ones (87.3 % account, 13.8 % formal credit, 25.6 % family/friends,
   survey year 2024) and, optionally, ENCOVI 2024 (41.2 % of employed people work
   on their own account, July 2024). Everything else is "test data".
5. **Say "test data" out loud** at least once in the first 20 seconds.
6. No music that hides the voice; captions for every figure.

---

## 2. Master cut — 2:52

| # | Time | Screen | Voiceover (EN) | On-chain proof |
| --- | --- | --- | --- | --- |
| 1 | 0:00–0:12 | Title card: Fiapact logo, "The tab that pays itself back.", badge `PILOT MVP · DEVNET · TEST DATA` | "A shop owner, a home baker, a salaried worker. They all earn money every week, and nobody lends to them for something already agreed. Fiapact funds that purchase, and it pays itself back from their own income." | — |
| 2 | 0:12–0:26 | Findex figures as captions (+ optional ENCOVI caption) | "In Venezuela, 87.3 % of adults have an account, but only 13.8 % ever borrowed from a formal institution, while 25.6 % borrowed from family or friends. World Bank Global Findex, survey year 2024." | — |
| 3 | 0:26–0:40 | Borrower app: Carmen picks "I have a shop", uploads a closed order, names the distributor, attaches POS history | "Carmen, our fictional shop owner, test data, uploads a closed order, names the distributor, and attaches her sales history." | — |
| 4 | 0:40–0:52 | Level proposal card: "Level 1 · Grade A · 30 days", one reason sentence; officer confirms | "Rules propose a level, an amount and a grade, with one sentence of reasoning. An AI agent can rewrite the explanation, never the numbers. A human confirms on chain." | `create_pact` + `confirm_terms` signatures |
| 5 | 0:52–1:04 | Program account view: `Pact`, purpose hash, payee | "The Pact is on devnet: a hash of the order, no personal data, an amount, a term, and the payee who gets the money. Pact #123." | `Pact` account address |
| 6 | 1:04–1:18 | Funder panel: email login (no wallet), KYC passed, marketplace shows three kinds of Pact | "A verified funder signs in with an email. No wallet, no seed phrase. She sees named Pacts: a shop, an entrepreneur, a worker." | `FunderProfile` account (hashes only) |
| 7 | 1:18–1:34 | Fund → escrow → payee release | "She funds Carmen's Pact. The dollars go into the program's escrow, and the program pays the distributor, not Carmen. Nobody receives cash." | `fund_pact`, then payee payout signature |
| 8 | 1:34–1:52 | Counter: QR sale splits; Pago Móvil + cash recorded | "Every sale pays a part back. A QR payment splits inside the same transaction. Pago Móvil and cash are recorded and settled at the close, because most payments here are not in dollars." | `repay_split` signature + receipt account |
| 9 | 1:52–2:06 | Close: pending total settles; funder sees the collection | "At the close, the pending part goes to the funder, the fee to the platform, the rest stays with her. Miss the close and the line freezes." | close signature, state `settled` |
| 10 | 2:06–2:24 | Two quick cards: Yusmary (baker) gets paid through her QR link, a slice goes to her Pact, weekly close · Andreína (salary) pays a fixed installment on payday; the school was paid directly | "Same Pact, other earners. Yusmary sells cakes on Instagram: every client payment to her link pays a slice. Andreína has a salary: the course was paid to the school, and she pays a fixed installment on payday." | Yusmary split signature; Andreína installment (or labelled screen if the Individual flow is not live) |
| 11 | 2:24–2:40 | Freeze shot: next Pact refused · portfolio with the new level | "No close, no installment: no new Pact, no level up. Pay on time and the level goes up. The borrower sees a level and a message, never a wallet, never the word blockchain." | `freeze_line` + refused instruction; `Score` account |
| 12 | 2:40–2:52 | Roadmap card + program address + repo URL | "Devnet, test data, three days. Production would run with a licensed partner. The program address is in the README." | Program address on screen |

**Left out of the master on purpose:** the virtual card module, the second
(fake) funder, and off-ramp to bolívares. They are shown in the live demo, not in
a video where they could look like a product we do not have.

---

## 3. Pollar cut — 1:58

Same recording, different assembly. Requirement: **≤ 2:00** if the Pollar track
is claimed, because the Pollar login and the USDC send must be visible.

| # | Time | Screen | Voiceover (EN) | On-chain proof |
| --- | --- | --- | --- | --- |
| 1 | 0:00–0:10 | Title + badge | "People who earn every week still cannot get credit for a purchase already agreed. Fiapact makes their own income pay it back." | — |
| 2 | 0:10–0:22 | One caption with the Findex figures | "87.3 % of Venezuelan adults have an account; only 13.8 % ever borrowed formally. World Bank Findex, survey year 2024." | — |
| 3 | 0:22–0:38 | Borrower: purpose + payee + level proposal, human confirm | "She uploads a closed order and her income history. Rules propose a level; a human confirms; the Pact is registered." | `create_pact` + `confirm_terms` signatures |
| 4 | 0:38–0:56 | **Pollar** email login on the funder panel | "The funder signs in with email through Pollar. No wallet, no seed phrase." | — |
| 5 | 0:56–1:14 | Pollar USDC send → escrow → supplier release | "She funds this named Pact with test USDC through Pollar. The escrow pays the supplier, not the borrower." | `fund_pact` + `pay_supplier` signatures |
| 6 | 1:14–1:32 | QR sale splitting, then Pago Móvil recorded | "The QR sale splits in the same transaction. The Pago Móvil sale is recorded and settles at the daily close." | `repay_split` signature |
| 7 | 1:32–1:46 | Daily close settles; freeze shown | "Close the day or the line freezes. That is the whole control." | `daily_close` + `freeze_line` |
| 8 | 1:46–1:58 | Roadmap card, program address, "devnet, test data" | "Devnet. Test data. Production with a licensed partner. Address in the README." | Program address |

---

## 4. Shot list to prepare before recording

- [ ] Devnet program deployed, address pasted in the README (needs GO).
- [ ] Fixtures seeded: Carmen's Pact with one distributor and four sales (two QR,
      one Pago Móvil, one cash); Yusmary's Pact with one QR-link payment; Andreína's
      Pact with one installment (or a labelled screen).
- [ ] Explorer tabs pre-opened for: `Pact`, `PactEscrow`, `SaleReceipt`,
      `DailyClose`, plus the four instruction signatures.
- [ ] Funder panel logged in and already screened, so no waiting on camera.
- [ ] Phone with the borrower notices already received (voice note + WhatsApp).
- [ ] Clock shown next to the daily close (America/Caracas) to prove the date rule.
- [ ] A "freeze" Pact prepared so the refusal takes two seconds, not a retype.
- [ ] Captions file with the four Findex numbers and their source line.
- [ ] Backup recording of every on-chain shot, in case devnet rate-limits mid-take.

---

## 5. What the voiceover must never say

- "guaranteed", "risk-free", "yield", "investors", "returns".
- "bank", "finance company" (we are neither; see `docs/compliance.md` §10).
- Any dollar figure of market size that is not in the sources: the working-capital
  gap for Venezuela is **TBD**, so it is never spoken.
- "personal loan", "consumer credit" for Andreína: she gets a Pact with a
  concrete purpose, paid to the school.
- "we are compliant". The honest version: "the pilot minimizes data and screens
  before funding; production needs a licensed partner."

---

## v5 beats: catalog purchase, escrow and restock agent (spec 003)

Design only until G11–G27 land. The nine beats (≤ 60 s) are in
`specs/003-supplier-marketplace-escrow-agent.md` §15: Carmen picks 40 forros
from Distribuidora Aurora (fictional) → Luis sees the SKU lines → funded and in
custody → Aurora ships → Carmen confirms, escrow released → QR sales lower the
stock → the agent reorders what sold, from Carmen's own sales → kill switch →
optional not-shipped refund. Every beat shows its event on the devnet explorer;
fixture values are test data; anything that runs only on localnet is labelled so.

