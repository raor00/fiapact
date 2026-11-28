# `apps/web` — consolidated demo UI (spec 004)

One Next.js app for the whole Fiapact demo. Spec `specs/004-demo-experience.md`
is the screen authority and `specs/003-execution-review.md` the design authority.

**Nothing here runs yet.** Next and React are intentionally absent
(`"TODO_PIN_BEFORE_INSTALL"`); the dependency-pin GO is a separate decision. What
this tree *is* today: the complete source for the twelve demo screens plus the
copy gates, wired to a labelled fixture through one adapter seam.

`apps/merchant` stays an untouched legacy v3 skeleton. It is never imported,
built or served from here, and it is not part of the workspace install.

---

## Routes

| Route | Screen | State |
| --- | --- | --- |
| `/audit` | Public money trail, per-SKU traceability, supplier KYB card, event ledger, **Verificar** | Complete, fixture data, proofs computed in the browser |
| `/borrower` | Profile and level, Carmen (live spine) + Andreína (screen only) | Complete, fixture data |
| `/borrower/catalog` | `catálogo de proveedores verificados`, category filter, one-SKU order, proposal card | Complete, fixture data |
| `/borrower/pact` | Custody stepper, ship-by / confirm-by countdown, confirmation guardrail, dispute path | Complete, fixture data |
| `/borrower/checkout` | QR charge tab + Pago Móvil / cash tab | Complete; the customer scan is a labelled screen simulation |
| `/borrower/daily-close` | One Caracas business date, pending share, close | Complete, fixture data |
| `/borrower/restock` | `reposición automática dentro de tus topes`, caps, own-money reserve, kill switch, agent feed | Complete, fixture data |
| `/login` | Email-only funder access, KYC/AML card | Complete; the login exchange is a labelled demo stub |
| `/funder` | Available named Pacts, SKU line, KYB badge, `Fondear Pact` | Complete, fixture data |
| `/marketplace` | Alias of `/funder` (old links keep working) | Complete |
| `/pact/[pactId]` | Money trail, per-SKU inventory and sales, repaid vs outstanding | Complete, fixture data |
| `/portfolio` | Pacts funded by Luis, repaid and pending | Complete, fixture data |
| `/supplier` | KYB counters, custody balance before shipping, `Marcar enviado` | Complete, fixture data |
| `/officer` | Confirm terms, disputes (all-or-nothing), risk controls, agent brake | Complete, fixture data |
| `/` | Demo launcher with the five role cards | Complete |

## What is real and what is not

| Bucket | In this app today |
| --- | --- |
| Chain accounts, events, balances | **Fixture by default.** `lib/chain/fixtures.ts` replays labelled test data and no RPC call is made in that mode. With `NEXT_PUBLIC_FIAPACT_MODE=live` the same screens read the cluster and fall back per surface, with the fallback rendered. |
| Actions (fund, ship, confirm, close, freeze…) | **Never signed, never sent.** Fixture mode returns `status: "simulated"`; live mode returns `status: "unsigned"` with the SDK instructions it prepared, or `rejected` with the reason it could not. |
| KYC/KYB and sanctions | **Simulated**, and the UI says so on `/login`, `/officer` and `/borrower`. |
| Andreína (`Individual`) | **Screen only.** Disabled CTAs, `hoja de ruta`, zero writes, no restock tab. |
| Points of any kind | **Absent.** No field, no mint, no copy, no ranking. |
| Money | **Dólares digitales de prueba.** Nothing is real money. |
| Personas | Carmen, Yusmary (optional fixture), Andreína, Luis, Distribuidora Aurora, Instituto Cardón: all fictional pilot data. |

## Live mode (`NEXT_PUBLIC_FIAPACT_MODE=live`)

The live implementation exists and reads the configured cluster through the
committed `@fiapact/sdk` surface. It is **not build-verified**: Next and React are
still absent, so the code has never rendered, and no RPC call has been executed
from this repository yet.

What live mode does today:

| Capability | State |
| --- | --- |
| Account reads (Config, Pact, PactEscrow, PurchaseOrder, InventoryPosition, DailyClose, Merchant/Funder/Supplier profile, Listing, RestockPolicy) | Implemented through SDK readers plus a local Anchor-discriminator check before every decode |
| Event decoding (all 32 events) | Implemented with `decodeEventLogs`, fed by a bounded `getSignaturesForAddress` scan |
| Address discovery | Events are the index: there is no enumeration on chain |
| `/audit` ledger, money trail, per-SKU panel, `Verificar` | Reads live data; the hash and level proofs run on whatever the adapter returned |
| Every other screen | Reads live data when available, otherwise the labelled fixture — always recorded in the provenance bar |
| Actions | **Prepared, never signed, never sent.** The result status is `unsigned` |

Action coverage is deliberately split:

- **Prepared** (the whole account set is derivable from chain state):
  `confirm_terms`, `mark_shipped`, `confirm_delivery`, `open_dispute`,
  `freeze_line`, `revoke_restock_policy`, `set_agents_paused`,
  `set_supplier_status`.
- **Refused with a precise reason** (they need the caller's own token account or
  an unconnected session): `fund_pact`/`escrow_order`, `daily_close`,
  `expire_order`, `resolve_dispute`, `fund_restock_reserve`,
  `record_offchain_sale`, `record_sku_sale` + `repay_split`,
  `create_pact`/`create_order`, `set_restock_policy`.

A refusal is returned as `status: "rejected"` with the reason in the message. It is
never downgraded to a simulation, and it never claims a write.

Limits worth knowing before trusting the green badge:

- The scan is bounded (200 signatures, 80 transactions). The audit page says so
  and marks the ledger as a range, not as "everything".
- The committed `DayClosed` event does not carry `on_time`, so the live level
  proof reports that check as **sin evidencia** instead of assuming the good case.
- The committed market decoders are marked PROVISIONAL in the SDK; a decoder
  change surfaces here as a type error in `lib/chain/live/session.ts`, not as a
  silently zeroed screen.
- Live mode adds two dependencies at the dependency-pin GO: `apps/web/package.json`
  needs `@solana/web3.js` (loaded lazily, already present transitively) and
  `@types/node` for the server-side types. No version is invented here.

## The chain-adapter seam

`lib/chain/adapter.ts` is the only door between UI and chain:

- `ChainAdapter` — reads (`listPacts`, `getPact`, `getAuditEvents`, …) and one
  write entry point, `submit(action: ChainAction)`, where `ChainAction` mirrors
  the program instruction names one-to-one.
- `FixtureAdapter` — answers reads from the labelled fixture and answers every
  write with `status: "simulated"`.
- `LocalnetAdapter` — fails closed with `NotWiredError` and carries the wiring
  checklist in its doc comment (pin deps, `Connection`, account fetches, event
  decoding, server-side signing).

Flipping `NEXT_PUBLIC_FIAPACT_MODE=live` is a deliberate step *after* the
instructions land and the SDK is pinned; it is not a switch this tree pretends
to support today.

Supporting modules:

| File | Role |
| --- | --- |
| `lib/chain/types.ts` | Domain types; money is always u64 base units as a decimal string |
| `lib/chain/cluster.ts` | Cluster config; anything but localnet/devnet falls back to localnet with a warning |
| `lib/chain/explorer.ts` | Cluster-aware explorer links (`?cluster=custom&customUrl=…` on localnet) |
| `lib/chain/format.ts` | USDC, `America/Caracas` dates, Caracas day-end, countdowns |
| `lib/chain/verify.ts` | The 48-byte canonical order hash and the level replay used by `/audit` |
| `lib/chain/event-labels.ts` | Spanish gloss for the 32 canonical events |
| `lib/borrower-copy.ts` | The exact mandated borrower phrases, one literal per line |

## Environment

| Variable | Default | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_FIAPACT_MODE` | `fixture` | `live` is wired only after the dependency-pin GO |
| `NEXT_PUBLIC_SOLANA_CLUSTER` | `localnet` | `localnet` or `devnet`; anything else falls back with a warning |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | `http://127.0.0.1:8899` | A mainnet value is refused |
| `NEXT_PUBLIC_FIAPACT_PROGRAM_ID` | the localnet program id from `Anchor.toml` | Public address, not a secret |
| `NEXT_PUBLIC_USDC_MINT` | empty | Must be pinned before any live balance is shown |

Copy `.env.example` at the repo root to `.env` locally. Nothing secret goes in
this app: no keypair, no API key, and nothing prefixed `NEXT_PUBLIC_` that is not
already public.

## Verifying without installing

```bash
# Copy gates: borrower jargon, compliance vocabulary, mandatory phrases.
node scripts/check-copy.mjs        # or: pnpm --filter @fiapact/web check:copy

# Types of the pure modules (no React/Next needed), with any TypeScript on PATH:
tsc --noEmit --strict --target ES2022 --module ESNext \
  --moduleResolution Bundler --lib ES2022,DOM lib/chain/*.ts lib/borrower-copy.ts
```

`next dev`, `next build` and `next lint` are stubs on purpose until the
dependency-pin GO. Do not fake a build: the source is plausible and typed, but it
has never been rendered.

## Before the dependency-pin GO

1. Pin real versions for `next`, `react`, `react-dom`, `typescript`, plus
   `@types/react`, `@types/react-dom`, `@types/node` (needs the GO; the repo rule
   forbids network installs before it).
2. Add `@solana/web3.js` and `@types/node` **inside `apps/web` only** (the live
   seam needs them; the SDK is IDL-free, so no Anchor client package is used).
3. Run `next dev`, fix the two known unknowns: the `params` signature in
   `app/pact/[pactId]/page.tsx` (Next 14 sync vs Next 15 `Promise`) and whatever
   the installed Next wants in `tsconfig.json`.
4. Implement `LocalnetAdapter` and flip `NEXT_PUBLIC_FIAPACT_MODE=live`.
5. Keep `apps/merchant` uninstalled.

## Hard rules honoured here

- Localnet/devnet only. No mainnet RPC, no mainnet mint, no real money.
- No secrets, no keypairs, no PII: personas are fictional and labelled.
- Borrower surfaces carry no technical vocabulary and no identifiers; the copy
  gates fail the build if one sneaks in.
- `/audit` reads like an audit, not like marketing: no projected numbers, and
  every movement can be traced to an event.
- No gradients, no glow, no crypto clichés; green appears only as a state.
