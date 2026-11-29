# Status — pilot pack

Snapshot of what this pack delivered and what is still open. **The program is
built, the suite is green (31 passing / 0 failing), the 23-instruction build is
upgraded on devnet (2026-11-28) and the devnet demo seed has already run (§ Devnet
demo seed below).** The web app in `apps/web` — landing showcase, 8-step guided
flow, daylight borrower UI, installable PWA shell and 3 lightweight API routes — is
built and runs locally. **Still open: no public app URL, no recorded video, and
nothing has been submitted.** Solana devnet only, **pilot scope**, test data only,
no real money.

---

## Devnet upgrade (2026-11-28, 17:29 Caracas) — current

| Item | Value |
| --- | --- |
| Program id | `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G` (unchanged) |
| Upgrade signature | `5kjVmPTtFrfXDk7RmFxGeutHLpc6nRCe9xi1hbXUUYBMipXeVARzGGxZfmQ6AJ41ef1cm5C3qq6r7BgujXMmzSJ6` |
| Slot / time | `527362731` · 2026-11-28T21:29:32Z = **17:29:32 Caracas** |
| Data length | 749,864 bytes (was 436,912) |
| Binary | built from commit `efa19b4`; `md5 fb93c8a2404108504b2c270f312e4f49`; `solana program dump` + `cmp -n 749864` against `target/deploy/fiapact.so`: identical |
| Instructions / events | **23** / 29 (`target/idl/fiapact.json`) |
| Upgrade authority | `F93B9DZgiWS6mYr5mcjCncMuVqMpAUaHBL6oduRZsSjg` (unchanged) |
| Buffer accounts | none left; the temporary buffer was closed and its ~3.81 SOL rent refunded |
| Wallet after the upgrade | 12.859626473 devnet SOL |
| Test suite | **31 passing / 0 failing** on a fresh `solana-test-validator --reset` |
| Gates | `check:discriminators`, `@fiapact/sdk typecheck`, `check:fixtures`, `check:history`, `scripts` `tsc --noEmit` — all exit 0 |

How it was carried out, so nobody repeats the failure:

- Attempt 1, `solana program deploy target/deploy/fiapact.so --program-id 2mNnRw… --use-rpc --max-sign-attempts 10 -u devnet`, died after 10 minutes with `Error: Data writes to account failed: Custom error: Max retries exceeded`; the public RPC had accepted roughly 5 % of the 733 chunks in 40 minutes. The auto-extend transaction still landed, so ProgramData grew to 749,864 bytes while its content stayed the old 436,912-byte v3 ELF followed by ~313 KB of zeros: `Data Length` and `Last Deployed In Slot` then looked like a successful upgrade that had not happened. **Only `solana program dump` + `cmp` shows the truth.**
- `solana program write-buffer` resumes by *length*: against an already fully-allocated buffer it exits 0 in seconds and writes nothing, so holes are never filled. Never run `solana program deploy --buffer` from a buffer whose bytes were not compared against the `.so`.
- `--use-tpu-client` wrote the remaining chunks in about a minute; the buffer then matched the `.so` byte for byte, and `solana program deploy --buffer target/deploy/fiapact-upgrade-buffer.json --program-id 2mNnRw… --use-tpu-client --max-sign-attempts 50 --with-compute-unit-price 20000 -u devnet` completed the upgrade in 4 seconds.
- The program keypair backup at `~/.config/solana/fiapact-program-2mNnRw.json` was not needed and was not touched: an upgrade never regenerates it.

Not done in this upgrade, on purpose: no program instruction was sent to devnet, no
account was seeded, no demo actor keypair was created. Seeding is a separate GO.

Commands, order and evidence: `specs/010-devnet-release-runbook.md` (§1–§8).

---

## Devnet demo seed (2026-11-28, **pilot**) — Pact #1 rail-A partial, level-up proven on Pact #2

Read this section in order, because it contains three different truths:

- **Pact #1** walked the catalog spine and the rail-B close, then its rail A was
  rejected (self-buyer fixture) and was later executed **partially** with Aurora as
  the test buyer: `SaleSplit` on chain, obligation US$78.40 → **US$72.00**.
- **Pact #2** (second batch of the same SKU) reached a terminal **`Repaid`** and
  `evaluate_pact` scored it: **that is the level-up proof** (Carmen 1 → 2).
- **A distinct-buyer rail A does not exist**: Aurora doubled as the test buyer, which
  is a labelled shortcut for the pilot, not a production flow.

Seeded with `scripts/seed-catalog.ts --send` and driven with
`scripts/demo-catalog.ts --send` (§8 of the runbook). Everything below is test data
on devnet: Carmen, Luis and Aurora are fictional personas, and the token is a
**test USDC mint (devnet, Fiapact-controlled, no value)** — never Circle USDC.

| Item | Value |
| --- | --- |
| Test USDC mint | `69yTtRFPzaYSKza53J65FP4nwUy9x6nrj1NM5tWFhvdH` (6 decimals, mint authority = `F93B9DZ…`) — created with signature `58Gu9tHaAUAqXAK5Lx5avF3aaDUqRMPTLoR7LseZBaoieqfMSubqedzxnuNm7ZTtziAGZiXBoR52mk66yw8RMhke` |
| Officer / platform authority | `F93B9DZgiWS6mYr5mcjCncMuVqMpAUaHBL6oduRZsSjg` (CLI wallet) |
| Test tokens minted | US$1,500.00 to Luis (`2vAhN1hwVeRDQQMRkpAp7BkwHkVQkeWaCMJiAWKecVrD2zNz2LjtWh3j1Jj75xDSdkJ8FccWwXnF6LSTM6vDHQF8`) and to Carmen (`47ZeVADuSKnMBUhui2TRfJqY9qr3LKgYfhM2anDTviANoYhjgsdAjhtgjq3oNNgKexUFT5E5BQ4bPG9AsLcwykAw`) |

Demo actors — **public keys only**; the key files live in `~/.config/solana/`, mode
`600`, and never enter the repository:

| Actor | Public key | Funded | Funding signature |
| --- | --- | --- | --- |
| Aurora (fictional supplier) | `B8v37d6hX57RPUyx57YZaG6JSrcn81iu2EhCtCzbGBTj` | 0.3 SOL | `51VUKCKeQkanri4xbvWwCovmVCoCucLdife5c8JPc46wA5fV2UJ4hL2TjQV7iAnHtQpGTb8DSd3uMvwoHTocgoPK` |
| Carmen (fictional borrower) | `3rYP86ysEeGVzu9HjobgyZYGRbNvb36GGKu6fTxM3XSw` | 0.3 SOL | `cRV8hxpf1bMbJ1vGGULVmaDRtP6RRWS1F62n6nFdkLMmSZ2GnxCQDxuSYy9kuep8xFne7hHiSDSMMQ2X1yAjsbo` |
| Luis (fictional funder) | `DKD2gLJLAt8aAmKZJcDEGY59CFtCycjjoBvQhGeTENSR` | 0.3 SOL | `4h5mcEnRzqLCRqiUue9Me5wMJPhRdQHgEtmYDW6NNRabYNy5JXbgxDGkTx37KqgpoafT9ovXVtMQoNm4o6irUkkM` |

Accounts created by the seed (PDA / ATA → transaction signature):

| Account | Address | Signature |
| --- | --- | --- |
| `Config` | `7xHhAvWRqjSohChNkfWkb6ELTqbiuKJZ4gNFx9mjCCYS` | `4cySjoV3xgzxqPvmgN31Lace9BaS4pAaXuwFXAghiuAVfdvV39vQgcw93PvXTgcj2Pmb2ET6Bqu93WTAQRUe9vjd` |
| `MarketConfig` | `9KFcrVqT3XxY9ugVq3XRHbDJLiB2tFuwJFfMiS7gisQk` | `5ybZXSZK2fUfd6gyomMz786prUJuC4sR8qfJcHstenndcYv6ExAEsGQPRoZyb1F5YKiLZLZijFT1Z9gtENtp53Re` |
| `SupplierProfile` (Aurora) | `AG7AmHT6oZWzpx2YWmkdHU9MoQDT9wEimSVCwz4d2TUU` | `987MS5mf1sGkeae4N8rzhdMKdWt2Z3tyWQw2V9ZZb9VnLryAvzzdhAvdVdtf8DTWtDkwEzKUnoY8kEbiZKLRZgA` |
| `Listing` FRS-IP13-SIL (index 0, 40 × US$2.00) | `HopHmf5L46ks2FK6qh2GVH4X7HqPxMp5qH6VnX5Nw1bV` | `3mDRojazU5gTgmKiuuo9XGCREpyh4w1gV44oXqjWsFdVbeFdQUpEb115ff6qqxpWwbHG3FghGbTUDA5GxW3cL6hc` |
| `MerchantProfile` (Carmen, level 1, cap US$100.00) | `KdcLgNXNfaBZuAq3yHV3Z8jA2Jim1U3KX6hfhovC1ho` | `4ZvdKJN79B2DgqNgLX9obWxusn64PViAMxTSaJAA8xJjMYrNxYNdKzBr1ieinwrUSUDrrcr5U3V9TPuGPnyQedGP` |
| `FunderProfile` (Luis, US$500.00) | `4k58z4VfQiu24LYupJkE97Ey4SKD7gDrvKAFcH2EvQM5` | `5qQXuwfCTWYZy3gNv9igVi9GuR3hHDEZWBxjfgSJp4rne5p4arrRSJAYBtLyNa4MsCka4CgzHWPA47HAGFBE6aM6` |
| Aurora settlement ATA | `FxD8yHuJwsFSAFzgSJh4faca9ZUipZZQz8MoEg9tEThU` | created by `--create-atas` (officer paid the rent) |
| Carmen ATA | `7FnPBkveEkAdvfYHmtawSMaY8QL8trKgjCCaZF4Y57h2` | idem |
| Luis ATA | `2o5FTqvUVs5JGB6ZBvjz8LW6p2g5b9LR9EJZCJYdW74P` | idem |
| Fee vault (officer ATA) | `Ak9Qjo3fNh14ABCNR8QMdUewddZyW3vod9URMzH3Zdcd` | idem |

Pilot Pact #1 (`scripts/demo-catalog.ts`, 40 × US$2.00 = US$80.00, `repayBps` 800):

| Step | Result / account | Signature |
| --- | --- | --- |
| 1 `create_pact` | `Pact` `3GxNT1DHvCE8Am2kt5kY9z12isnZpSMqXTqLuwt5AQud` | `fxxieWMTeVY3WF4kSGo4JWmygMFytey2XtbFoXyrjBZaXCJ7qtq6dAAgyGAdjVK8Edy1BMZdMvvCYv7xhb2HyJ2` |
| 2 `create_order` | `PurchaseOrder` `DB3ygG713vnCBqEagL5n27u7QTatiMvvpYWmRELpBMfK` | `3xfvPF9KxMNHyZs5MvgYmKDFCmJujxYu6XGH1kdfYq7Qt5PKhTdDPt2NWjo4sabyTM5fVSjzpYVE87kAGiSwXGVj` |
| 3 `confirm_terms` | Draft → Listed | `4utobBbqM6XaTSbKshdsotSqSQhxh5BJppj9WGNjLvdMLhgsnxyWme3id6ruxgx5huVMSj68urzGCtUovEXmwX5z` |
| 4 `fund_pact` | Luis deposits US$80.00 | `5hwbwKdZosRj2tgS8TqqTohLq3YMLdYfWYXamP8nDpcUNb9PkJpU9ZDUMvFruPgSoKmg3xJTfwSb78swpdfRvCGE` |
| 5 `escrow_order` | Pact vault → order vault, `ship_by` set | `4kdYbuQYYQGsUDLT4ohsf8xWuSVhBLc9o48eMwHZeT9assC6UKq69J9E993CLNUZxywZhWa26AwfcLdvZw3KDQPD` |
| 6 `mark_shipped` | Aurora, inside the window | `2Z3WmXfnZsUNjtJwmC8HFUkAGVkgpRRgqfGSd5umTWCDoe4bwoQJHo7G8U2PCzrZrAGArwgUMWMVMLtyumm2kfLW` |
| 7 `confirm_delivery` | escrow released, US$80.00 to Aurora | `FUydZEXcoH862JJDG14VXoNqm91uoxa3jomxSELScGBdtQ57JxEL7mXMTA81hfvUfjVjDQxDJN8fFtFaV7gBXaM` |
| 8 `record_offchain_sale` (rail B, business date 20261128, US$20.00) | booked | `4fkVyKx9ktTJJ87Qz5QuaZZk5ETdBykgE5yhMRwiMR4Z9FGaYD166UHgLxib6uKVzs5rp8yvfM57TL18JQR3Veci` |
| 8 `daily_close` | settled US$1.60, `on_time true` | `4BdQk8jZFgkRiLRo2RG8fU4NNLZdu4Pdnmg4Gsex4ijb7Up4KQYR2Eps2G35Sd2SfnTiFwna8dcr3mYbwBa6HWqY` |
| — `repay_split` (rail A) on Pact #1 | **not in this first run** (the labelled self-buyer fixture was rejected by the program); executed afterwards with Aurora as the test buyer — see below | `4XfUvTS9yG2gGCc5dctf1GpMT8TtHF1Vdv4Y9C8cbkoZpFM9s6SJTZycfg39Pu9ZhbqkpLMQhazz7Zcbs7e4P5Pu` |
| — `evaluate_pact` on Pact #1 | executed afterwards: **0 events, no level change** (Pact #1 stays `Repaying` with US$72.00 outstanding) | `5ntnzzqth5TR11U7osbe2uNdoZ4JFYL8haEnzdQchai8RHDTjuL4Vk9gXbUaTkLJeoMemmi1F4PcuVT8jKGHfw3e` |

State read back from devnet after step 8: Aurora settlement **80.00**, Luis
**1,421.60**, Carmen **1,498.40**, fee vault **0.00** test USDC (fee is 0 bps, TBD);
officer wallet **11.945373353 devnet SOL**. The escrow really moved: 80.00 out of the
Pact vault into Aurora's settlement account.

**Rail A, first attempt (kept as history).** Rail A needs a payer that is not the
borrower. Run with the labelled fixture `--simulate-buyer-as-borrower` (Carmen pays
her own sale), the program rejected `repay_split` with
`ConstraintDuplicateMutableAccount` (Anchor error 2040, `0x7f8`) because
`payer_ata` and `merchant_ata` are both mutable accounts of the same token account.
That fixture **cannot work** against this program version; nothing was faked to hide
it, and no account was created by the failed attempt (simulation only).

Design values used by the seed (all script defaults, all documented as placeholders,
none invented here): level ladder US$0/100/250/500/500/500, global Pact cap US$500,
platform fee 0 bps, windows 120 s / 600 s / 600 s, `max_order_lines` 1.

### Second Pilot Pact — the level-up, now on devnet

`scripts/demo-catalog.ts` hardcodes **listing index 0** and listing 0's stock was
consumed by Pact #1, so the committed driver cannot open a second Pact. Two
workarounds were tried in order and both are recorded honestly:

1. `--simulate-buyer-as-borrower` for rail A **cannot work**: the program rejects
   `repay_split` when the payer is the merchant (`ConstraintDuplicateMutableAccount`,
   Anchor 2040 / `0x7f8`). A distinct buyer wallet would be needed, and this phase
   was authorised with exactly three actors.
2. A **second batch of the same SKU line** was published at listing index 1
   (`FRS-IP13-SIL`, 40 × US$2.00, same fixture values, signed by Aurora), and the
   spine for Pact #2 was driven with the committed SDK builders from a temporary
driver **outside the repository**. No script, app, spec or program file was edited
   for this.

| Item | Address / value | Signature |
| --- | --- | --- |
| `Listing` index 1 (batch 2, 40 × US$2.00) | `Gv7MLTUcdfDXGZBMqLJzoWVuAsMKbA637oReMTwkkM5K` | `CwLE4sd8Hx7NEAtFEXD34HDCsPd6cRF6kzdSRv35htR1HM5qKSik1nTDj71MVNqLuj5RHpCMYSSK5GuUYewsCz5` |
| `Pact` #2 (US$80.00, `repayBps` 800) | `DfrfvB1iwWHCf2CpoEKWddXxoKraCVdSHcZYx8Vsb2JA` | see the ten steps below |
| `PurchaseOrder` (40 units) | `G1JMHqgkwVjMqvkyCajQT3XSzgjRkaKEXZUq3BZzimUe` | idem |

| # | Instruction (event count) | Time (UTC) | Signature |
| --- | --- | --- | --- |
| 1 | `CreatePact` (1) | 21:47:09 | `3x9FPQy9mtuWaRSaYXR65gajzVcrkEsoYz8guKh4UvSVnWtgHE55ZVrjUt7jLfUbMNQmhdsnrHLN1JhHba7i2JqC` |
| 2 | `CreateOrder` (1) | 21:47:10 | `2QZaAxijNZ4owaqDNmHYnvPWYeQA4FsiC9X9W9iui8wcXBYai2MSWpoMbEg515EVWKuZ8aLcBshpC2LKA6XCUv6H` |
| 3 | `ConfirmTerms` (1) | 21:47:11 | `4jFGweo852uARZHYGXxkrJCWNRiKDaWhdDLANdtpZGELJUw3baMHmavhA7bCh9rdmAppfabrVCeMKrdLbBW7ts1G` |
| 4 | `FundPact` (1) | 21:47:13 | `3X6eiAHtSJD8govhFem6qHnj1GpzQuKeuFYbLs1dbkpoSLvde8vJNzBNb6a1pSkLmyhAnU4Uf3MvwJyvS3B5gSDm` |
| 5 | `EscrowOrder` (1) | 21:47:14 | `44TvCGAQWvmFttDy2GF8LfUax6Fy9wygU8JPLuxD2JGrT6GLkGm8KGJx5JLZpjZRjbY46die938akHXqA6Q2xoSY` |
| 6 | `MarkShipped` (1) | 21:47:15 | `4bgh2FLnytnVLKgpBYxHewhebm7FvTKMgAqqGjqNb7mqK28wpSMavgecPdt3CLZrZjtTUDYTPkh8cVdVMeDoNxV9` |
| 7 | `ConfirmDelivery` (2) | 21:47:16 | `5YZh9egRRA4GxcAAqKaonbaS2ycVKRRx1zDYQxiXuS7TiJmM7xbcJWkfavLZhrJAy7dDaSDyxQ46KRLcdmUxcywW` |
| 8 | `RecordOffchainSale` (1) | 21:47:17 | `mmS7XnjiujgYwmHUExJUpGcjG1hbgFLaT4WgfHipPoCywAxPvX7mmYgMbYMyrLVZRGBEGHMEDjvNV2X67nSRDNi` |
| 9 | `DailyClose` (1) — settled US$80.00, `on_time true` | 21:47:19 | `3gh47QKLVxn7NCCHvzZ9PuvLQVxCiCMy9JmHykotosWsTidcsWRXwhWEfH5VMcnrLhkMpZjHjvQDj9kX9fM3xJNh` |
| 10 | `EvaluatePact` (2) — the level-up | 21:47:22 | `23dKjAsp5SSB4vSid9UthPJJdcADogc3NM24ZkTcdwbB21KwRJRpD4eCXQyQyKCNdVTk3JZ9g5NinAFXjMpZe4Ld` |

Outcome read back from devnet: Pact #2 **`Repaid`**, `evaluated true`,
`has_late_close false`; **Carmen level 1 → 2, limit now US$250.00**. The rail-B sale
booked for that close was **US$1,000.00 of declared accumulated Pago Móvil sales**
— test data, and the exact volume `settlementVolumeFor(US$80.00, 800)` derives, whose
8 % leg retires the US$80.00 principal in one close.

The `SaleSplit` event needed a payer whose token account is not Carmen's. It was run
on Pact #1 with **Aurora acting as the test buyer on devnet** (`repay_split`), a
shortcut that uses one of the three already-authorised actors and creates no new
key, wallet or token account:

| Step | Result | Signature |
| --- | --- | --- |
| `RepaySplit` — rail A sale of US$80.00 paid by Aurora (`SaleSplit`, 1 event) | outstanding US$78.40 → **US$72.00**; funder leg US$6.40; Carmen leg US$73.60 | `4XfUvTS9yG2gGCc5dctf1GpMT8TtHF1Vdv4Y9C8cbkoZpFM9s6SJTZycfg39Pu9ZhbqkpLMQhazz7Zcbs7e4P5Pu` |
| `EvaluatePact` | ran, **0 events, no effect**: the Pact is `Repaying`, not `Repaid`, so there is nothing to score | `5ntnzzqth5TR11U7osbe2uNdoZ4JFYL8haEnzdQchai8RHDTjuL4Vk9gXbUaTkLJeoMemmi1F4PcuVT8jKGHfw3e` |

Balances read back afterwards: Aurora **80.00**, Carmen **1,492.00**, Luis **1,428.00**,
fee vault **0.00** test USDC. **Aurora actúa como compradora de prueba en devnet**:
that is a test-actor shortcut for the pilot, not a production flow, and the supplier
and the buyer being the same fictional actor is stated here on purpose.

The sale could not retire the whole obligation: at `repayBps` 800 the volume needed
is US$980.00 (`settlementVolumeFor(US$78.40, 800)`), and the buyer held US$160.00.
So Pact #1 stays `Repaying` with **US$72.00 outstanding** — a partial, real
settlement. The **level-up itself comes from Pact #2**, above: `Repaid` →
`EvaluatePact` → Carmen level 1 → 2, cap US$250.00.

Remaining gaps of this seed, stated plainly: no `LevelChanged` was driven twice, no
distinct-buyer rail-A sale exists (Aurora doubles as buyer), the restock agent is
still off-chain only, and `demo-catalog.ts` needs a `--listing-index` flag before a
second Pact can be driven by the committed script alone.

**Bordes en bolívares (piloto).** Neither bolívar edge is part of this seed. The
customer-side Coco rail is `specs/013-bolivares-coco-solana.md`; the supplier payout
is the Bolívar Connect **sandbox** operated by Coco, `specs/014-bolivar-connect-payout.md`,
surfaced by the two Bolívar API routes `apps/web/app/api/bolivar/{payout,webhook}`
(the third route, `apps/web/app/api/dynamic/events`, only serves the live-mode event
feed). **The Solana funding of that payout is not built**: the two legs are not
joined by any settlement this pilot performs. Custody and every audit proof stay on
Solana, which is why the README says "zero backend" only about custody, signing and
audit — and names the 3 API routes explicitly.

Presenter environment values (public only, for `.env.local`, which is git-ignored):
`NEXT_PUBLIC_FIAPACT_MODE`, `NEXT_PUBLIC_FIAPACT_PROGRAM_ID=2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G`,
`NEXT_PUBLIC_SOLANA_CLUSTER=devnet`, `NEXT_PUBLIC_SOLANA_RPC_URL=https://api.devnet.solana.com`,
`NEXT_PUBLIC_USDC_MINT=69yTtRFPzaYSKza53J65FP4nwUy9x6nrj1NM5tWFhvdH`, plus
`NEXT_PUBLIC_COCO_RAIL_MODE` and `NEXT_PUBLIC_FIAPACT_DYNAMIC`.

---

## v4 — borrower generalization (2026-11-27, docs only)

Rafael: *"no es solo bodega, puede ser un emprendedor o personal"*. The docs now
describe **any earner with verifiable income** as the borrower:

| Kind | Persona (fictional) | Proves income with | Repays with |
| --- | --- | --- | --- |
| `Merchant` | Carmen, bodega | POS history | % of every sale; daily close |
| `Entrepreneur` | Yusmary, home baker on Instagram | QR / payment-link receipts, order log, Pago Móvil statements | % of every incoming payment; daily or weekly close |
| `Individual` | Andreína, salaried assistant | Pay slips, recurring incoming transfers | Fixed installments on pay dates |

| Item | State |
| --- | --- |
| `specs/002-borrower-generalization.md`: state, enums, 13-instruction list, errors, events, SDK/test/app plan | ✅ written |
| `docs/product-spec.md`, `docs/onboarding-borrower.md` (replaces `onboarding-merchant.md`), `docs/compliance.md` (§4 KYB/KYC, §4b personal-profile risk), `docs/data-model.md` §1b, `docs/architecture.md` §0, `docs/demo-script.md`, `docs/tasks.md` (G1–G6), `docs/judging-checklist.md`, `docs/brand.md`, `README.md`, `AGENTS.md` | ✅ updated |
| Rust program, SDK, tests, apps, rules service | ⛔ **unchanged on purpose**: still the v3 merchant shape. An implementation pass was in progress on this machine, so v4 was not mixed into it |
| Level 1 cap | **US$100 for every kind** (design value). Example ladder US$100 / 250 / 500 (v4.1); levels 4+ TBD |
| v4.1 (16:19): levels earned on chain (`evaluate_pact`), `BorrowerProfile` counters + `kyc_attested`, limit enforced in `create_pact`, optional non-transferable points, 17 events + public audit page | ✅ designed in spec 002 §7, architecture §0, data-model §1b, tasks G7–G10; ⛔ not in code |

Open for Rafael (v4): (1) spec 002 option A (rename now) or B (add fields only);
(2) show the `Individual` kind live or as a labelled screen; (3) entrepreneur
close daily or weekly; (4) logo: keep Reja (bodega) or pick a direction that
covers all three profiles.

---

## Done in this pack (**historical list**, 2026-11-27)

The notes that say "never executed" or "no build or test run yet" below record the
state on 2026-11-27. On 2026-11-28 everything in the program column was built and
tested (31 passing / 0 failing) and the 23-instruction build was upgraded on devnet;
see the section at the top of this file.

| Deliverable | State |
| --- | --- |
| `README.md` — pitch, sourced problem, mermaid flow, stack, layout, devnet setup, demo placeholders, built/demo/roadmap table, status badge | ✅ written |
| `AGENTS.md` — seven hard rules verbatim, GO-gated list, repo map, conventions | ✅ written |
| `docs/product-spec.md` | ✅ written |
| `docs/architecture.md` | ✅ written |
| `docs/data-model.md` | ✅ written |
| `docs/onboarding-funder.md` | ✅ written |
| `docs/onboarding-merchant.md` → `docs/onboarding-borrower.md` (v4) | ✅ written |
| `docs/compliance.md` | ✅ written |
| `docs/demo-script.md` — 2:52 master + 1:58 Pollar cut | ✅ written |
| `docs/judging-checklist.md` | ✅ written |
| `docs/tasks.md` — Fri/Sat/Sun, owners, deps, acceptance, submission checklist | ✅ written |
| `docs/brand.md` — logo status: 5 proposals, **pending pick** | ✅ written |
| `CHANGELOG.md` | ✅ written |
| Brand board PNG copied to `docs/assets/` | ✅ copied, unmodified |
| Root config: `Anchor.toml` (devnet), `Cargo.toml`, `package.json`, `rust-toolchain.toml`, `tsconfig.json` | ✅ skeleton |
| `.gitignore` (`.env*`, `*keypair*.json`, `id.json`, `target/`, `node_modules/`, `.anchor/`) | ✅ written |
| `.env.example` with every value empty | ✅ written |
| `programs/fiapact/` — `lib.rs`, `state.rs`, `errors.rs`, `events.rs` | ✅ every instruction implemented (no build or test run yet) |
| `initialize_platform`, `register_merchant`, `register_funder` | ✅ implemented (no build or test run yet) |
| `create_pact`, `confirm_terms`, program-derived `pact-vault` | ✅ implemented (no build or test run yet) |
| `fund_pact`, `pay_supplier` (funder obligation, supplier-only disbursement) | ✅ implemented (no build or test run yet) |
| `repay_split` (rail A atomic split, nonce burn, reservation-aware cap) | ✅ implemented (no build or test run yet) |
| `record_offchain_sale`, `daily_close` (rail B booking and settlement) | ✅ implemented (no build or test run yet) |
| `freeze_line`, `update_score` (officer freeze, upgrade gate) | ✅ implemented (no build or test run yet) |
| `tests/fiapact.ts` — executable lifecycle + negative suite, unskipped | ✅ written (never executed) |
| `apps/web/` — 5 route stubs + README | ✅ skeleton |
| `apps/merchant/` — 4 route stubs + README | ✅ skeleton |
| `packages/sdk/` — types, PDAs, Borsh codecs, 12 builders, 8 account readers, Solana Pay helpers | ✅ implemented (never executed) |
| `services/ai-level/` — rules-first stub + README | ✅ skeleton |
| `scripts/` — `setup-devnet.sh` (prints only), `seed-test-data.ts` (writes nothing), README | ✅ skeleton |
| Local commit(s), no remote | ✅ see `git log` |

---

## Open — needs Rafael's GO

| Item | Why it is blocked | Where tracked |
| --- | --- | --- |
| ~~Build, test and deploy the program~~ **Done (devnet)** | Toolchain installed and authorized, build and 18 tests green, program deployed at `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G` | § Devnet deployment below |
| ~~`anchor deploy` to devnet + real program ID~~ **Done** | Program id `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G`, deploy signature `45J8Fjs3Hkc2p3AA2WaSoLRXyuCjy9YUNXaWhS5K5QPrtA2G4rwMqE5Nz7dUfYHMsUR6Qy8u47pCujSLsHnqWa4D` | § Devnet deployment below |
| `solana-keygen new`, `solana airdrop` | Rule 6; creates key material | `scripts/setup-devnet.sh` (prints only) |
| `npm install` / pin dependency versions | Resolved on 2026-11-28: dependencies are pinned (`Cargo.lock` + `pnpm-lock.yaml`) and installed on this machine; the earlier `TODO_PIN_BEFORE_INSTALL` placeholders are gone | `apps/web/package.json`, `packages/sdk/package.json`, `pnpm-lock.yaml` |
| Push of further changes; hackathon submission | Rule 3. The repository is public at `https://github.com/raor00/fiapact`; each push and the submission itself are still separate GO decisions | `README.md` §4, `docs/judging-checklist.md` S5 |
| ~~GitHub remote, public repo~~ **Done** | Repo created and public on 2026-11-27; later commits still need their own push GO | `README.md` §4 |
| Hackathon submission | Rule 3. Time per the 27 Nov kickoff: Sunday 29, 07:00 UTC on the slide; internal readiness deadline 02:00 Caracas until the dashboard confirms | `docs/tasks.md` D6 and § Kickoff facts |
| Record the video | Program, seed and a runnable app exist; what is missing is the recording itself and a public host | `docs/demo-script.md`, `docs/recording-inputs.md` |
| Public URL for `apps/web` | Needs the host decision and explicit env vars (`NEXT_PUBLIC_SOLANA_CLUSTER=devnet`); none is deployed yet | `README.md` §4 |
| Logo pick (5 proposals) | Rafael decides | `docs/brand.md` §2 |
| Name lock: Fiapact vs **Cornerpact** | Instagram handle unverified | `docs/brand.md` §1 |
| Level caps above level 1 and demo basis points | Level 1 = US$100 (v4, every kind); levels 2+ still open | `docs/onboarding-borrower.md` §4, `services/ai-level/src/rules.ts` |

---

## Open — engineering questions this pack surfaced

1. ~~`Config` initialization has no instruction.~~ **Resolved:**
   `initialize_platform` creates `Config` once per deployment, signed by the
   platform authority. `docs/architecture.md` §4.1.
2. **Anchor version.** Proposal v3 says Anchor 1.2.2. `Cargo.toml` and
   `Anchor.toml` carry it with a `TODO(verify)` because it was never confirmed
   against the registry. Do not build against an unverified version pin.
3. **Level cap conflict.** The pack brief says level 1 at ~US$100; the compliance
   research used tier 1 = US$300, tier 2 = US$1,000 as design values. One table
   must win. v4: level 1 = US$100 for every kind; levels 2+ open. See
   `docs/onboarding-borrower.md` §4.
4. **Supplier ATA creation.** Created at `pay_supplier` time, or pre-created during
   onboarding? Affects the demo's click count. `docs/data-model.md` §6.
5. **Salt storage for `kyb_hash`.** Where it lives and who can read it during the
   demo. `docs/data-model.md` §6.
6. **Sanctions verdict on chain.** Store the boolean verdict, only the hash, or
   both? Current shape does both. `docs/data-model.md` §6.
7. **Coco.** Whether the mini app qualifies for the local track, who does KYC for
   residents, and whether Solana signing exists at all. Four questions for Friday
   at UCV — `docs/tasks.md` F11, `docs/onboarding-funder.md` §6.
8. **POS connector.** A real connector is out of scope; the demo may use a seeded
   export, which must be said out loud in the video.
   `docs/onboarding-borrower.md` §7.
9. ~~No `Draft -> Listed` transition exists.~~ **Resolved:** `confirm_terms`
   moves `Draft -> Listed`, signed by `Pact.terms_attestor`, which for the pilot
   must be `Config.compliance_authority`. The chosen design is (b): an on-chain
   record of *who* confirmed. See `docs/architecture.md` §3 and §4.5.
10. ~~No instruction initializes `MerchantProfile` / `FunderProfile`.~~
    **Resolved:** `register_merchant` and `register_funder` do it, both restricted
    for the pilot to `Config.compliance_authority`. A second registration for the
    same owner fails on the `init` PDA rather than silently re-issuing. See
    `docs/architecture.md` §4.2–4.3.
11. **`workspace:*` depends on the package manager.** `apps/web`, `apps/merchant`,
    `packages/sdk` and `services/ai-level` reference each other with
    `"workspace:*"`, which is a pnpm / Yarn-Berry protocol, **not** npm's. Whoever
    runs the first install must confirm the package manager and rewrite the
    protocol if npm is chosen. Nothing was installed for this pack, and no
    dependency was changed here.

---

## Verification status — written, never built (**historical**: 2026-11-27, superseded)

> Superseded by **Devnet upgrade (2026-11-28)** at the top of this file. What follows
> is the record of 2026-11-27, when nothing in this repository had been compiled on
> this machine. `anchor build`, the 31-test suite and the devnet upgrade have since
> run, so read this section as history, not as current status.

Every instruction, the SDK and the test suite exist as reviewed source. **Nothing
was compiled, executed against a cluster, or observed green in this repository.**
This section exists so nobody mistakes "the code is there" for "the code works".

### What was actually executed

| Check | How | Result |
| --- | --- | --- |
| Borsh encode/decode round-trip | plain Node over `packages/sdk/src/borsh.ts` | pass, including overflow and truncation guards |
| Account layouts | Node, hand-built bytes in `state.rs` field order, decoded with `account-codec.ts` | all 8 accounts decode to the expected values; bad enum, short data and truncation throw |
| Discriminators | Web Crypto path compared against an independent `node:crypto` digest | 12 instruction and 8 account names match `sha256(...)[0..8]` |
| Instruction builders | Node with a stub for `@solana/web3.js` / `@solana/spl-token` | all 12 builders: expected account count, signer/writable flags, discriminator, payload round-trip, optional-Pact placeholder |
| Discriminator names (regression) | `node packages/sdk/scripts/check-discriminators.mjs` | passes: 12 snake_case preimages, SDK name set equals the program's `pub fn` set, digests equal `node:crypto`. It failed on 7 checks before the fix, which is what caught the camelCase bug |
| TypeScript syntax | `node --check` on every SDK file and the test file | parses |
| Rust syntax shape | brace/bracket balance and lexer-state check over the four `.rs` files | balanced, no unbalanced blocks |
| Git hygiene | `git remote -v`, `git status`, artifact scan | no remote, no install artifacts, no secrets, `repo/` untouched |

### What was NOT executed, and why

| Blocked check | Blocker |
| --- | --- |
| `cargo check` / `anchor build` | no `cargo` or `rustc` on the machine (`~/.rustup` absent); installing a toolchain is not authorized |
| `anchor test` (LiteSVM/local validator) | same missing Rust toolchain, plus no `node_modules`: dependency installation is not authorized |
| Program IDL generation | an IDL is a build artifact (`target/idl`); no build has run, so none exists |
| Any SDK call against a real `Connection` | `@coral-xyz/anchor`, `@solana/web3.js` and `@solana/spl-token` are not installed |
| Devnet deploy, keygen, airdrop | Rule 6 / Rule 1; none was attempted |

### Open risks that only the first real build can settle

1. **Anchor version.** `Cargo.toml` and `Anchor.toml` still pin `1.2.2`, which was
   never confirmed against the registry. An `avm`-shimmed `anchor` invocation on
   this machine warned `anchor-lang 1.2.2 and the current CLI 0.30.1 don't match`
   and failed to install 1.2.2. Until someone pins one version on purpose, the
   build result is unknown by construction.
2. **`#[error_code]` explicit discriminants.** The enum keeps `= 6000`-style
   values to preserve documented numbering. Whether the pinned Anchor accepts
   explicit discriminants was never checked; if it rejects them, removing them
   (and renumbering the docs) is the fix, in one commit.
3. **`init-if-needed` feature.** `record_offchain_sale` needs `init_if_needed` for
   `DailyClose` and the program manifest enables the `init-if-needed` Cargo
   feature. Feature support in the pinned version is unverified.
4. ~~Instruction discriminators in the SDK.~~ **Resolved, and it was a real bug.**
   The builders hashed the camelCase name (`sha256("global:createPact")`), which the
   program would have answered with `InstructionFallbackNotFound`. anchor-syn 0.30.1
   builds the on-chain constant as
   `sighash("global", ix.raw_method.sig.ident.to_string())`
   (`codegen/program/instruction.rs`) and dispatch matches on it
   (`codegen/program/dispatch.rs`); the camelCase form only names a generated
   struct. `INSTRUCTION_NAMES` now uses the exact snake_case handler names, and
   `packages/sdk/scripts/check-discriminators.mjs` fails if they ever drift.
5. **Account metas are hand-written.** They mirror each context in `lib.rs` in
   order, but nothing type-checks them against the generated IDL. A build plus one
   instruction per instruction is the only real proof.

---

## Verification performed for this pack

| Check | Result |
| --- | --- |
| `git remote -v` empty | verified before and after every commit |
| Secret patterns (`PRIVATE KEY`, `BEGIN`, seed phrases, `sk_`, `pk_`, long base58 key blobs, API key literals) | grepped; no new secret material in any work unit |
| No `.env`, no `*keypair*.json`, no `id.json` in the tree | verified |
| Mainnet references in config files | none; `Anchor.toml` is `devnet`, `localnet` allowed |
| Forbidden company/store references | none; only fictional personas, third-party integration names, and cited public research |
| Every figure traceable to a source, otherwise `TBD` | checked document by document; no figure was invented for the program or the docs |
| Program ID | `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G` in `Anchor.toml` ×2, `declare_id!`, the SDK tests and the devnet deployment agree |
| `.env.example` | every assignment is empty; devnet/default notes live only in comments |
| Brand asset | `docs/assets/fiapact-board-v3.png` restored byte-identically from `repo/` |
| `.atl/` untouched | yes (and git-ignored) |
| `.codegraph/` ignored | yes, added to `.gitignore` as derived local state |
| `repo/`, `AGENTS copy.md`, `PACK-INFO.md`, `TREE.txt` | left untracked, unmodified, not committed |
| `target/` | exists but **empty** (`target/idl`, `target/types` only) and git-ignored. It was created by an `avm`-shimmed `anchor` invocation during a commit; that invocation failed, installed nothing and generated no IDL |
| `node_modules`, lockfiles, `.anchor/` | absent |
| Rust compile / `anchor build` | **not run** — no `cargo`/`rustc` and installation is not authorized |
| `anchor test` | **not run** — same missing toolchain, plus no `node_modules` |
| SDK execution against a real cluster | **not run** — dependencies not installed; the encoding layers were verified in Node against a local stub, as described above |

---

## Toolchain verification run (2026-11-27, local only) — **historical**

> Dated record. The "12 instructions / 8 accounts / 12 events" figures below are the
> v3 build of 2026-11-27; the current build is 23 instructions and 29 events.

Rafael authorized installing the toolchain and dependencies needed to compile and
test locally. Nothing was deployed to devnet, pushed, or submitted; the only
deployment was to a throwaway local validator started for the test run.

### Versions actually used

| Tool | Version | How it was installed |
| --- | --- | --- |
| rustc / cargo | 1.100.0 | `rustup` via the official `sh.rustup.rs` script, `--profile minimal` |
| Solana / Agave CLI | 4.4.1 (includes `solana-test-validator`, `cargo-build-sbf`) | official `release.anza.xyz/stable/install` |
| Anchor CLI | 1.2.2 (`avm install 1.2.2`) | crates.io confirms `anchor-lang`, `anchor-spl` and `anchor-cli` all publish **1.2.2** as max stable, so the repository pin was correct and needed no change |
| @anchor-lang/core | 1.2.2 | the TypeScript client Anchor 1.2.2 publishes; `@coral-xyz/anchor` stops at 0.32.1 |
| @solana/web3.js | 1.98.4 | the 1.x line `@anchor-lang/core` requires |
| @solana/spl-token | 0.4.15 | |
| Node / pnpm | 26.7.0 / 11.10.0 | pre-existing |

### What ran, and the result

| Check | Command | Result |
| --- | --- | --- |
| Rust compile | `cargo check` in `programs/fiapact` | pass, 0 errors |
| Program + IDL build | `anchor build` | pass; `target/deploy/fiapact.so` and `target/idl/fiapact.json` (12 instructions, 8 accounts, 12 events) |
| IDL discriminators | compared against `sha256("global:<snake_case handler>")[0..8]` | 12/12 equal |
| SDK discriminators | `node packages/sdk/scripts/check-discriminators.mjs` | pass, including the new generated-IDL cross-check |
| TypeScript types | `pnpm exec tsc --noEmit` | clean over `tests/**` and `packages/**` |
| Integration suite | `ts-mocha` against a fresh local validator, program deployed locally | **18 passing, 0 failing** (≈40 s) |

### Defects the toolchain found (all fixed in their own commits)

1. `CpiContext::new` / `new_with_signer` in Anchor 1.2.2 take a program `Pubkey`,
   not an `AccountInfo` (7 call sites), and `anchor build` needs a program
   `idl-build` feature before it will emit an IDL.
2. The SDK emitted `AccountMeta { publicKey, ... }`; web3.js 1.x expects
   `{ pubkey, ... }`, so every transaction died in `compileMessage`.
3. `discriminator.ts` cast to `BufferSource`, a DOM type absent under `es2020`.
4. The repository's placeholder program address could never match a keypair, so no
   instruction could ever be dispatched. `anchor keys sync` produced
   `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G`, recorded in `declare_id!` and
   both `[programs.*]` entries.
5. The test provider used the default `processed` preflight commitment, which on a
   young local validator fails with `Blockhash not found`; and two cases
   (`freeze_line`, `update_score`) were nested inside another test and never ran.

### New operational facts

- The program keypair lives in `target/deploy/fiapact-keypair.json` and is
  git-ignored. **Back it up before the devnet deploy**, or the address is lost and a
  new one must be synced.
- `anchor test` with its default validator does not work on this machine:
  Anchor 1.2.2 defaults to **Surfpool**, which is not installed, and its `legacy`
  path did not start a validator either. The suite therefore runs against an
  explicitly started `solana-test-validator` with the program deployed by hand.
- The suite assumes a **fresh validator**: it creates pacts with small, deterministic
  ids, so a second run against the same ledger collides on the Pact PDAs.

---

## Devnet deployment (2026-11-27) — **historical**, superseded by the 2026-11-28 upgrade

Rafael authorized, for this unit only: obtaining devnet SOL, deploying the program
to devnet, creating a public GitHub repo and pushing `main`. **Hackathon submission
is still not authorized** and has not happened.

| Item | Value |
| --- | --- |
| Program id | `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G` |
| Owner | `BPFLoaderUpgradeab1e11111111111111111111111111` (`executable: true`) |
| ProgramData address | `G9tyWADw5p4HYya47PGvfVA1XU88ZBocGfCEjT8CvrrH` |
| Upgrade authority | `F93B9DZgiWS6mYr5mcjCncMuVqMpAUaHBL6oduRZsSjg` (the existing CLI devnet wallet) |
| Deploy signature | `45J8Fjs3Hkc2p3AA2WaSoLRXyuCjy9YUNXaWhS5K5QPrtA2G4rwMqE5Nz7dUfYHMsUR6Qy8u47pCujSLsHnqWa4D` |
| Deployed data length | 436912 bytes — identical to `target/deploy/fiapact.so` |
| Deployed in slot | 527007463 |
| Program account balance | 2.2203918 devnet SOL (rent) |
| Fund transfer signature | `5Xws3tA1mvRaW2ShbpBq4tHz9hX6UtXJjyx1M4azo5M1nosabWDtSdqB9D9XXw8ZBVagL959TrpSwpDhJhWwcLNY` |

How the SOL was obtained, exactly: `solana airdrop` was rate-limited from this
machine on every attempt (2 SOL and 1 SOL, three retries, plus a third-party devnet
RPC that requires an API key), so the project wallet was seeded with **3.5 devnet
SOL** from an existing devnet-only local wallet (`3uFYUqXtjHpQCxpoQxSYuJ1dgtkPDT2uH1wmK87iAgUQ`)
by a plain transfer. That wallet held 6.78 devnet SOL before the transfer and can be
topped up from the faucet later. No private key was printed, moved into the repo or
committed.

Build artifacts and key material:
- `target/deploy/fiapact-keypair.json` (program keypair) was copied to
  `~/.config/solana/fiapact-program-2mNnRw.json` with mode `600`, and
  `~/.config/solana` is mode `700`. Both are outside the repository; `target/` is
  git-ignored and nothing key-shaped is tracked.
- The same `.so` that the local validator ran was deployed; `solana program show`
  reports the identical data length.

Not claimed, in any document: a live app link, a demo video, a completed hackathon
submission, or any devnet transaction beyond the deploy, the funding transfer and the
local test run.

