# Demo script — storyboard

**Pre-hackathon skeleton.** No shot below can be recorded yet; the program is not
implemented and nothing is deployed.

Two cuts, one recording session:

- **Master cut: 2:52** (under 3:00 — the Solana track requirement).
- **Pollar cut: 1:58** (under 2:00 — required **only if** the Pollar track is
  claimed). It is the master with the merchant-onboarding and card-module shots
  removed; the Pact → funder → supplier → sale → close spine is untouched.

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
   survey year 2024). Everything else is "test data".
5. **Say "test data" out loud** at least once in the first 20 seconds.
6. No music that hides the voice; captions for every figure.

---

## 2. Master cut — 2:52

| # | Time | Screen | Voiceover (EN) | On-chain proof |
| --- | --- | --- | --- | --- |
| 1 | 0:00–0:12 | Title card: Fiapact logo, "The tab that pays itself back.", badge `PILOT MVP · DEVNET · TEST DATA` | "A neighbourhood shop sells every day. Nobody lends to her. Fiapact is credit against an order she already closed — and it pays itself back from her own sales." | — |
| 2 | 0:12–0:28 | Split screen: a shop counter (illustrative) + Findex figures as captions | "In Venezuela, 87.3 % of adults have an account, but only 13.8 % ever borrowed from a formal institution — while 25.6 % borrowed from family or friends. World Bank Global Findex, survey year 2024." | — |
| 3 | 0:28–0:42 | Merchant mini app: closed order upload, supplier wallet, POS history | "Carmen — our fictional pilot merchant, test data — uploads a closed order, names the supplier, and attaches her point-of-sale history." | — |
| 4 | 0:42–0:56 | Level proposal card: "Level 1 · Grade A · 30 days · 4 %", one reason sentence | "The rules engine proposes a level, an amount and a grade, with one sentence of reasoning. An AI agent can rewrite the explanation — never the numbers. A human confirms." | — |
| 5 | 0:56–1:12 | `create_pact` + program account view: `Pact`, invoice hash | "The Pact is registered on devnet: an invoice hash, no personal data, an amount, a term, a discount, and the supplier who gets paid. Pact #123." | Devnet address of the `Pact` account + signature |
| 6 | 1:12–1:30 | Funder panel: email login (no wallet), KYC gate passed, marketplace | "A verified funder signs in with an email. No wallet, no seed phrase. KYC, source of funds and sanctions screening already ran." | `FunderProfile` account (hashes only) |
| 7 | 1:30–1:48 | Fund this Pact → escrow balance → supplier release | "She funds this one named Pact. The dollars go into the program's escrow — and the program releases them to the supplier, not to the merchant. Her risk is the order, not a promise." | `fund_pact` signature, then `pay_supplier` signature |
| 8 | 1:48–2:08 | Merchant POS: QR sale, then Pago Móvil + cash recorded | "Every sale pays it back. A QR sale splits inside the same transaction. Pago Móvil and cash are recorded at the counter and settled at the daily close — because in Venezuela most sales are not in dollars." | `repay_split` signature + `SaleReceipt` account |
| 9 | 2:08–2:24 | Daily close: pending total, settle, funder panel shows the collection | "At the end of the day she closes: the pending percentage goes to the funder, the fee to the platform, the rest stays with her. Miss this close and the line freezes." | `daily_close` signature, `DailyClose` state `settled` |
| 10 | 2:24–2:34 | Freeze shot: next Pact refused | "That is the control that closes the leak: no close, no new Pact, no level up. A repayment that already entered still counts — freezing must never make hiding a sale rational." | `freeze_line` signature + the refused instruction |
| 11 | 2:34–2:44 | Portfolio: repaid, outstanding, score, notices on the phone | "The funder sees each sale that repaid her. The merchant sees a level and a message — never a wallet, never the word blockchain." | `Score` account with the new level |
| 12 | 2:44–2:52 | Roadmap card + program address + repo URL | "Devnet, test data, three days. Production would run with a licensed partner. The program address is in the README." | Program address on screen |

**Left out of the master on purpose:** the virtual card module, the second
(fake) funder, and off-ramp to bolívares. They are shown in the live demo, not in
a video where they could look like a product we do not have.

---

## 3. Pollar cut — 1:58

Same recording, different assembly. Requirement: **≤ 2:00** if the Pollar track
is claimed, because the Pollar login and the USDC send must be visible.

| # | Time | Screen | Voiceover (EN) | On-chain proof |
| --- | --- | --- | --- | --- |
| 1 | 0:00–0:10 | Title + badge | "A shop sells every day and nobody lends to her. Fiapact makes the sale pay the lender." | — |
| 2 | 0:10–0:22 | One caption with the Findex figures | "87.3 % of Venezuelan adults have an account; only 13.8 % ever borrowed formally. World Bank Findex, survey year 2024." | — |
| 3 | 0:22–0:38 | Merchant: closed order + supplier + level proposal, human confirm | "She uploads a closed order and her sales history. Rules propose a level; a human confirms; the Pact is registered." | `create_pact` signature |
| 4 | 0:38–0:56 | **Pollar** email login on the funder panel | "The funder signs in with email through Pollar. No wallet, no seed phrase." | — |
| 5 | 0:56–1:14 | Pollar USDC send → escrow → supplier release | "She funds this named Pact with test USDC through Pollar. The escrow releases to the supplier, not to the merchant." | `fund_pact` + `pay_supplier` signatures |
| 6 | 1:14–1:32 | QR sale splitting, then Pago Móvil recorded | "The QR sale splits in the same transaction. The Pago Móvil sale is recorded and settles at the daily close." | `repay_split` signature |
| 7 | 1:32–1:46 | Daily close settles; freeze shown | "Close the day or the line freezes. That is the whole control." | `daily_close` + `freeze_line` |
| 8 | 1:46–1:58 | Roadmap card, program address, "devnet, test data" | "Devnet. Test data. Production with a licensed partner. Address in the README." | Program address |

---

## 4. Shot list to prepare before recording

- [ ] Devnet program deployed, address pasted in the README (needs GO).
- [ ] Fixtures seeded: one Pact, one supplier, four sales (two QR, one Pago Móvil,
      one cash).
- [ ] Explorer tabs pre-opened for: `Pact`, `PactEscrow`, `SaleReceipt`,
      `DailyClose`, plus the four instruction signatures.
- [ ] Funder panel logged in and already screened, so no waiting on camera.
- [ ] Phone with the merchant notices already received (voice note + WhatsApp).
- [ ] Clock shown next to the daily close (America/Caracas) to prove the date rule.
- [ ] A "freeze" Pact prepared so the refusal takes two seconds, not a retype.
- [ ] Captions file with the four Findex numbers and their source line.
- [ ] Backup recording of every on-chain shot, in case devnet rate-limits mid-take.

---

## 5. What the voiceover must never say

- "guaranteed", "risk-free", "yield", "investors", "returns".
- "bank", "finance company" (we are neither; see `docs/compliance.md` §10).
- Any dollar figure of market size that is not in the sources — the merchant
  working-capital gap for Venezuela is **TBD**, so it is never spoken.
- "we are compliant". The honest version: "the pilot minimizes data and screens
  before funding; production needs a licensed partner."
