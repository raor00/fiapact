# `apps/web` — consolidated demo app (spec 004)

One Next.js app for the whole Fiapact demo. `specs/004-demo-experience.md` is the
screen authority, `specs/003-execution-review.md` the design authority,
`specs/012-landing-showcase.md` the landing gallery and
`specs/015-commercial-pwa-flow.md` the guided pilot flow.

**It builds and runs.** Next 16.4.6 and React 19.2.9 are pinned in
`package.json`; `pnpm --filter @fiapact/web dev` serves it on
`http://localhost:3000`, and `build`, `typecheck` and `check:copy` all exit 0.
Today it holds **23 app routes**: the landing showcase (`/`), the 8-step guided
pilot flow (`/start`), the five roles, the public audit page, the installable PWA
shell and **3 lightweight API routes**. **There is no public deployment URL yet.**

`apps/merchant` stays an untouched legacy v3 skeleton. It is never imported,
built or served from here, and it is not part of the workspace install.

---

## Routes

| Route | Screen | State |
| --- | --- | --- |
| `/` | Landing: hero, custody rail, Trust Blue palette, 12-frame showcase gallery, story | Built; captures are labelled `piloto` / `devnet` per shot |
| `/start` | Guided pilot entry: fictional profiles, the 8-step jump map, guided bar across `/borrower/*` | Built; the only state is `sessionStorage`, nothing is written |
| `/audit` | Public money trail, per-SKU traceability, supplier KYB card, event ledger, **Verificar** | Built; fixture data by default, proofs computed in the browser |
| `/profile` | Underwriting table per borrower plus the **browser-direct devnet level verifier** (`#verificar-nivel`) | Built; the verifier calls the cluster straight from the browser |
| `/borrower` | Profile and level, Carmen (live spine) + Andreína (screen only) | Built, daylight theme |
| `/borrower/catalog` | `catálogo de proveedores verificados`, category filter, one-SKU order, proposal card | Built, daylight theme |
| `/borrower/pact` | Custody stepper, ship-by / confirm-by countdown, confirmation guardrail, dispute path | Built, daylight theme; `?stage=shipped` works in fixture mode |
| `/borrower/checkout` | QR charge tab + Pago Móvil / cash tab | Built; the customer scan is a labelled screen simulation |
| `/borrower/daily-close` | One Caracas business date, pending share, close | Built, daylight theme |
| `/borrower/restock` | `reposición automática dentro de tus topes`, caps, own-money reserve, kill switch, agent feed | Built; on-chain restock instructions are **not built** |
| `/login` | Email-only funder access, KYC/AML card | Built; the login exchange is a labelled demo stub |
| `/funder` | Available named Pacts, SKU line, KYB badge, `Fondear Pact` | Built |
| `/marketplace` | Alias of `/funder` (old links keep working) | Built |
| `/pact/[pactId]` | Money trail, per-SKU inventory and sales, repaid vs outstanding | Built |
| `/pact/[pactId]/trail` | The money trail alone, chrome-free, for the recording | Built, read-only |
| `/portfolio` | Pacts funded by Luis, repaid and pending | Built |
| `/supplier` | KYB counters, custody balance before shipping, `Marcar enviado`, Bolívar Connect card | Built; the Bolívar card is fail-closed `Piloto` without a key |
| `/officer` | Confirm terms, disputes (all-or-nothing), risk controls, agent brake | Built |
| `/coco`, `/coco/checkout`, `/coco/daily-close`, `/coco/supplier-payout` | Internal Coco integration harness: the customer case, the close case, and the supplier case shown **blocked** (`BLOCKED_UNVERIFIED_FLOW`) | Built; no real bolívares move |
| `/offline` | The one page the service worker always answers: state unknown, never a cached balance | Built; static, no fetching |
| `/manifest.webmanifest` | PWA manifest (`start_url: /start?source=pwa`) | Built; icons are provisional placeholders |
| `GET /api/dynamic/events` | Live-mode event feed, decoded server-side | Built; returns an empty list in fixture mode |
| `POST /api/bolivar/payout`, `POST /api/bolivar/webhook` | Bolívar Connect **sandbox** payout and its signed webhook | Built; fail-closed without the server-only keys |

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

The live implementation reads the configured cluster through the committed
`@fiapact/sdk` surface. The app builds and renders it today; no public deployment
has ever run in live mode. For a public deploy the recommended setting is
`NEXT_PUBLIC_FIAPACT_MODE=fixture` with `NEXT_PUBLIC_SOLANA_CLUSTER=devnet`: every
screen answers instantly (immune to devnet RPC 429s) while `/profile#verificar-nivel`
still verifies against devnet **directly from the browser**.

What live mode does today:

| Capability | State |
| --- | --- |
| Account reads (Config, Pact, PactEscrow, PurchaseOrder, InventoryPosition, DailyClose, Merchant/Funder/Supplier profile, Listing, RestockPolicy) | Implemented through SDK readers plus a local Anchor-discriminator check before every decode |
| Event decoding (every event in `target/idl/fiapact.json`) | Implemented with `decodeEventLogs`, fed by a bounded `getSignaturesForAddress` scan |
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
- Live mode needs `@solana/web3.js` (installed and pinned in `apps/web/package.json`)
  and `@types/node` for the server-side types. Both are already in the lockfile.

## The chain-adapter seam

`lib/chain/adapter.ts` is the only door between UI and chain:

- `ChainAdapter` — reads (`listPacts`, `getPact`, `getAuditEvents`, …) and one
  write entry point, `submit(action: ChainAction)`, where `ChainAction` mirrors
  the program instruction names one-to-one.
- `FixtureAdapter` — answers reads from the labelled fixture and answers every
  write with `status: "simulated"`.
- `LocalnetAdapter` — fails closed with `NotWiredError` and carries the wiring
  checklist in its doc comment (`Connection`, account fetches, event decoding,
  server-side signing).

Flipping `NEXT_PUBLIC_FIAPACT_MODE=live` is a deliberate deployment decision, not a
switch this app changes on its own: it keeps every write unsigned and never signs or
sends from the UI.

Supporting modules:

| File | Role |
| --- | --- |
| `lib/chain/types.ts` | Domain types; money is always u64 base units as a decimal string |
| `lib/chain/cluster.ts` | Cluster config; anything but localnet/devnet falls back to localnet with a warning |
| `lib/chain/explorer.ts` | Cluster-aware explorer links (`?cluster=custom&customUrl=…` on localnet) |
| `lib/chain/format.ts` | USDC, `America/Caracas` dates, Caracas day-end, countdowns |
| `lib/chain/verify.ts` | The 48-byte canonical order hash and the level replay used by `/audit` |
| `lib/chain/event-labels.ts` | Spanish gloss for the canonical event set, always next to the English event name |
| `lib/borrower-copy.ts` | The exact mandated borrower phrases, one literal per line |

## Environment

| Variable | Default | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_FIAPACT_MODE` | `fixture` | `live` reads the cluster and prepares **unsigned** instructions |
| `NEXT_PUBLIC_SOLANA_CLUSTER` | `localnet` | `localnet` or `devnet`; anything else falls back with a warning. **A public deploy must set `devnet` explicitly**, or every explorer link and the cluster badge point at `127.0.0.1` |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | `http://127.0.0.1:8899` | A mainnet value is refused |
| `NEXT_PUBLIC_FIAPACT_PROGRAM_ID` | the localnet program id from `Anchor.toml` | Public address, not a secret; the devnet value is `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G` |
| `NEXT_PUBLIC_USDC_MINT` | empty | Must be pinned before any live balance is shown (devnet seed mint: `69yTtRFPzaYSKza53J65FP4nwUy9x6nrj1NM5tWFhvdH`) |
| `BOLIVAR_CONNECT_API_KEY` | empty | **Server-only.** Unset keeps the Bolívar card fail-closed in `Piloto` with zero network calls |
| `BOLIVAR_CONNECT_WEBHOOK_SECRET` | empty | **Server-only.** Without it every webhook delivery is rejected with 401 instead of trusted |

Copy `.env.example` at the repo root to `.env` locally. Nothing secret goes in
this app: no keypair, no API key, and nothing prefixed `NEXT_PUBLIC_` that is not
already public.

## Run and verify locally

```bash
pnpm --filter @fiapact/web dev         # http://localhost:3000
pnpm --filter @fiapact/web build       # production build
pnpm --filter @fiapact/web typecheck   # tsc --noEmit
pnpm --filter @fiapact/web check:copy  # copy gates: borrower jargon, compliance, mandatory phrases
```

The copy gate walks ~200 files and fails the build if technical vocabulary reaches a
borrower surface; the Playwright capture script in `scripts/capture-showcase.mjs` is
what produces `public/showcase/*.webp` for the landing gallery.

## Landing, guided flow, PWA, theme and accessibility

- **Landing showcase (`/`, spec 012).** Hero, custody rail, devnet program pill and a
  12-frame gallery. Each frame carries its own provenance (`piloto` or `devnet`), and
  nothing is labelled `devnet` unless that screenshot really shows a devnet read.
- **Guided flow (`/start`, spec 015).** Eight steps across the existing routes,
  driven by `lib/start/steps.ts` (one typed manifest). The guided bar rides on
  `/borrower/*` and leaves when the visitor closes it; it writes only `sessionStorage`.
- **PWA shell.** `app/manifest.ts`, `public/sw.js`, `/offline` and `InstallPwaButton`
  make the pilot installable. The icons are **provisional placeholders** (the logo
  decision is still open) and `start_url` is `/start?source=pwa`.
- **Daylight borrower theme.** `[data-theme="borrower-light"]` (commit `072b483`)
  scopes a `#faf8f5` day palette to `/borrower/*`, including portaled dialogs; the
  ops and landing surfaces keep the Trust Blue dark theme.
- **Keyboard accessibility.** Dialogs and the guided/landing flows were corrected in
  `60739a6`: visible focus, Escape closes, focus returns to the trigger, and no
  keyboard trap in the stepper.

## Backend scope

There is **zero backend for Solana custody, signing or audit**: every audit proof and
the level verifier run against the cluster from the browser (or through the SDK in a
server component that only reads). The app ships **three lightweight Next.js route
handlers**:

| Route | Why it exists |
| --- | --- |
| `POST /api/bolivar/payout` | One sandbox action of the Bolívar Connect payout lane (spec 014). Server-only key; the order state and amount are read server-side so a forged POST cannot claim them |
| `POST /api/bolivar/webhook` | The provider's signed outcome delivery, verified on the raw body. Without `BOLIVAR_CONNECT_WEBHOOK_SECRET` every delivery is rejected with 401 |
| `GET /api/dynamic/events` | Live-mode event feed: the client polls this, never the cluster, so RPC stays server-side and fixture mode answers silence |

**The Solana funding of a bolívar payout is not built.** The two legs are not joined
by any settlement this pilot performs, and the supplier payout via Coco is shown as
blocked on purpose (`/coco/supplier-payout`).

## Hard rules honoured here

- Localnet/devnet only. No mainnet RPC, no mainnet mint, no real money.
- No secrets, no keypairs, no PII: personas are fictional and labelled. The Bolívar
  keys are server-only and empty in `.env.example`.
- Borrower surfaces carry no technical vocabulary and no identifiers; the copy
  gates fail the build if one sneaks in.
- `/audit` reads like an audit, not like marketing: no projected numbers, and
  every movement can be traced to an event.
- No gradients, no glow, no crypto clichés; green appears only as a state.
- Every screenshot in `public/showcase/` is labelled with its real provenance, and
  only frames that show a devnet read say `devnet`.
