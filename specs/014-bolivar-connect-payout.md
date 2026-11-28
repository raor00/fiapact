# Spec 014 — Supplier bolívar payout via Bolívar Connect (sandbox)

Status: **brief, authorized by Rafael 2026-11-28 ~17:50 Caracas** ("hazlo e impleméntalo"). Orchestrator: Claude. Executor: DeepSeek. Refuter: Neon (in parallel). UI freeze 21:00 Caracas.

Source of every external claim below: the provider's public pages, read 2026-11-28, **not independently verified**: <https://bolivarconnect.com/en>, <https://bolivarconnect.com/docs/api/>. Jurisdiction: Venezuela (SUDEBAN/BCV-supervised exchange house per the provider); no EU rule assumed.

## 1. Why

Spec 013 edge 3: when the Solana order escrow releases (`EscrowReleased`), a supplier that wants **bolívares** must be paid in Bs. Coco cannot do business payouts, has no finality signal and no sandbox (Coco confirmed "no soportamos testnets"). Bolívar Connect documents exactly that: a payout API to individuals **or merchants** by `pago_movil` or `transferencia`, HMAC-signed webhooks, mandatory `Idempotency-Key`, and sandbox keys. Coco stays the customer-side rail (spec 008).

## 2. Scope (MVP tonight)

- Surface: `/supplier` (Distribuidora Aurora). For an order whose escrow is **released**, a card "Cobrar en bolívares" lets Aurora request the Bs payout of the released amount.
- Flow: quote → (register beneficiary if the API requires it) → payout with `Idempotency-Key` → status. Honest states: `cotizado` → `enviado` (provider says `submitted` is the usual outcome, not `settled`) → `liquidado` only from a verified webhook or the sandbox settle helper → `fallido` with the provider `reason`.
- Funding: the payout is funded from the **sandbox prefunded test balance**. The real bridge (Solana USDC → Bolívar Connect funding) is **not built**: the provider names no network. The UI and docs say so plainly.
- Not in scope: borrower surfaces, Bs → USD pay-in (provider: beta / "coming soon"), any production endpoint, any real money.

## 3. Architecture

```
/supplier (server component)  ──>  app/api/bolivar/payout (route handler, POST)  ──>  lib/rails/bolivar/client.ts  ──> qa.bolivarconnect.com/v1
                                     app/api/bolivar/webhook (POST, HMAC verify)  <──  provider webhook (sandbox)
```

- New lane: `apps/web/lib/rails/bolivar/**`, `apps/web/app/api/bolivar/**`, `apps/web/components/bolivar/**`, plus a **mount-only** edit in `apps/web/app/supplier/page.tsx`.
- `config.ts` — fail-closed:
  - `BOLIVAR_CONNECT_API_KEY` (server-only; **never** `NEXT_PUBLIC_*`, never logged, never sent to the browser, never committed).
  - `BOLIVAR_CONNECT_BASE_URL` defaults to the sandbox base the docs give (confirm the exact path from the docs: the site shows `qa.bolivarconnect.com/v1`). **Any host other than the sandbox host is refused** (AGENTS: no real money).
  - `BOLIVAR_CONNECT_WEBHOOK_SECRET` (server-only) for HMAC verification.
  - Missing key ⇒ mode `piloto`: no network call, the card renders in pilot mode with an explanatory line.
- `client.ts` — typed calls with headers `x-api-key`, `BC-Version: 2026-11-03` (confirm from docs), JSON, amounts as **integer minor units**; every money-moving call carries `Idempotency-Key = sha256("fiapact:payout:" + orderRef)` so a double click or retry never pays twice. Respect documented limits (Pago Móvil ≤ Bs 100,000.00 per operation, minimum ≈ Bs 925.00 — read the live `condiciones`/quote, do not hardcode a rate).
- `types.ts` — `BolivarPayoutIntent` state machine (`draft | quoted | submitted | settled | failed | piloto`), never `settled` from the payout response itself.
- Webhook route: verify HMAC with the secret (constant-time compare), reject unsigned/invalid with 401, update the intent; idempotent on event id. Store intents in memory or a small JSON file under the OS temp dir for the demo (no database, no PII on Solana).
- Beneficiary: **fictional pilot data only** (Distribuidora Aurora, fake RIF/phone the sandbox accepts — use the sandbox's documented test beneficiary if one exists). Render masked (`0412-***-0000`, `J-0000****-0`). Never log beneficiary data.

## 4. Copy (Spanish, check:copy-clean; labels from `lib/honesty-labels.ts`)

- Card title: `Cobrar en bolívares`
- Body: `El dinero liberado en Devnet se paga en bolívares por Pago Móvil a través de Bolívar Connect.`
- Mode chip: sandbox ⇒ `Piloto · sandbox Bolívar Connect`; no key ⇒ `Piloto`.
- Honest funding line: `En el piloto el pago sale del saldo de prueba de Bolívar Connect; la conexión directa desde la custodia en Solana está pendiente.`
- States: `Cotizado · {Bs} a tasa {rate}` → `Enviado · pendiente de confirmación` → `Liquidado` (green only here) / `Falló: {reason}` (red).
- Never "simulado"; never claim real money; keep "dólares digitales de prueba" wherever amounts in USD are shown.

## 5. Constraints

- apps/web only; no edits to programs/, packages/, services/, tests/, scripts/, docs/, globals.css, package.json (no new dependency: use `fetch` and `node:crypto`).
- Shared tree: check `git status --short <file>` before editing any existing file; skip and report if dirty (landing/PWA lanes are active).
- Never `git add -A`/`.`/`commit -a`, stash, reset, clean, `--no-verify`. Conventional commits, no AI attribution, no push.
- Secret hygiene: `rg -n 'x-api-key|BOLIVAR_CONNECT_API_KEY=' apps/web --glob '!*.md'` must show no literal key; `.env.local` stays git-ignored (`git check-ignore apps/web/.env.local`).

## 6. Acceptance

- Unit tests (node:test like `test:coco`) with mocked `fetch`: idempotency key stable per order; host other than sandbox refused; missing key ⇒ `piloto` with zero fetch calls; `submitted` never maps to `settled`; webhook with bad HMAC ⇒ 401, good HMAC ⇒ `settled`; amounts are integers.
- Gates: `pnpm --filter @fiapact/web typecheck`, `check:copy`, `build`, the new tests.
- With no key: `/supplier` shows the card in `Piloto` and makes no network call.
- With a sandbox key in `.env.local` (Rafael provides it locally, never in chat or repo): quote + payout reach `Enviado · pendiente de confirmación`; the sandbox settle helper (or webhook) moves it to `Liquidado`.

## 7. Cut line

If at 20:15 the live sandbox path is not green: ship the card in `Piloto` (no key) with the honest copy, keep the client and tests committed, and document the sandbox steps in the commit body.
