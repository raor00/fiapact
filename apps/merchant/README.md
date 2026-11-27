# Merchant mini app — `apps/merchant`

Skeleton for the merchant side. **Nothing here runs yet.**

## Product rule that outranks every UI decision here

The merchant never sees the word *wallet* and never sees the word *blockchain*.
She sees a level, a percentage charged, a pending close and plain notices:

> "Your Pact #123 is level 1, grade A; it pays itself back."

## Routes (stubs)

| Route | File | What it will show |
| --- | --- | --- |
| `/onboarding` | `app/onboarding/page.tsx` | phone sign-up, KYB upload, POS connect |
| `/pact` | `app/pact/page.tsx` | the merchant's Pact: level, grade, funded, paid to supplier, % collected |
| `/checkout` | `app/checkout/page.tsx` | Solana Pay QR for one sale (rail A) and the Pago Movil / cash record (rail B) |
| `/daily-close` | `app/daily-close/page.tsx` | today's pending total (America/Caracas), settle or leave it overdue |

## Two rails, one rail of truth

- **Rail A — QR.** The customer pays devnet USDC; `repay_split` runs in the same
  transaction. Atomic: the sale either splits or does not happen.
- **Rail B — Pago Movil / cash.** The sale is recorded at the counter with a
  unique receipt and a `pending_settlement`. No USDC moves until the daily
  close. If the close is never settled, the line freezes.

That second rail is the whole point: most sales in Venezuela are not in USDC.
If Pago Movil and cash stay outside the POS, the "it pays itself back" claim
is false.

## TODOs before this becomes real

- [ ] Pick the shell (Coco mini app vs standalone web). Depends on the Coco
      answers from Friday at UCV — do not invent Solana signing in Coco.
- [ ] Wire `@fiapact/sdk` for `create_pact`, `repay_split`, `daily_close`.
- [ ] Voice/WhatsApp notices (ElevenLabs + WhatsApp) behind a feature flag.
- [ ] Off-ramp to bolivares: demo only, clearly labelled, never a promise.
