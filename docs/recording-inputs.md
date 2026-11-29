# Recording inputs — what to open, what to expect, what may be said

Operator sheet for the final integrated recording of the Fiapact pilot. It is the
**current** companion to `docs/demo-script.md`: that file still owns the beat
timings, the voiceover lines and the storyboard cross-reference; this file owns the
one thing a take cannot improvise — **which route, in which order, showing which
labels, with which sentence allowed over it.**

Written 2026-11-28 against the committed tree. Spanish strings below are quoted
**exactly as the product renders them**; do not paraphrase them on screen.

Authority, in this order:

1. `docs/STATUS.md` — what actually ran on devnet, with signatures.
2. `apps/web/lib/honesty-labels.ts` — the only three provenance tokens
   (`Devnet`, `Piloto`, and the verbatim money line `dólares digitales de prueba`).
3. The routes in `apps/web/app/**` — a string that is not rendered cannot be said.
4. `specs/010`, `specs/012`, `specs/014`, `specs/015` — runbook, showcase, Bolívar
   Connect sandbox, guided pilot flow.

If this file and a spec disagree, the tree wins. If this file and the tree
disagree, **the tree wins**; fix the file before rolling.

---

## 0. The seven caveats no frame and no sentence may break

Every one of these is a fact recorded in `docs/STATUS.md` or enforced by
`honesty-labels.ts`. They are not disclaimers bolted onto the story; they are the
story.

| # | Caveat | The honest phrasing |
| --- | --- | --- |
| 1 | **Carmen, Luis and Aurora are fictional pilot personas.** | `personas y comercios ficticios del piloto`. Never "our pilot merchant", never a real store or client name |
| 2 | **Devnet and test dollars only.** No real money, no mainnet, ever. | `dólares digitales de prueba`, `Devnet` as a cluster name. The test USDC mint is Fiapact-controlled and has no value — it is **not** Circle USDC |
| 3 | **Pact #1 rail A is partial.** `repay_split` landed with **Aurora as the test buyer**: obligation US$78.40 → **US$72.00**, Pact #1 stays `Repaying`. | "una venta de prueba abonó parte del Pact" — never "el Pact quedó pagado" |
| 4 | **The level-up proof is Pact #2, not Pact #1.** Pact #2 reached `Repaid`, `evaluate_pact` scored it, Carmen 1 → 2, cap US$250.00. On Pact #1 the same instruction produced **0 events, no level change**. | "el segundo Pact se pagó completo y ahí subió el nivel" |
| 5 | **No distinct-buyer rail-A sale exists.** Aurora doubled as supplier and buyer — a labelled shortcut, not a flow. | Say it if rail A is on screen at all. Do not present it as a marketplace with separate buyers |
| 6 | **Coco customer charging is pilot/manual reconciliation.** No bolívares move; the supplier payout **through Coco** is blocked by design (`/coco/supplier-payout` renders `Liquidación del proveedor (bloqueada)`). | `Piloto · Conciliado (no se movieron bolívares reales)`. Coco is an integration reference, never a customer |
| 7 | **The supplier bolívar payout is a Bolívar Connect sandbox/pilot.** Funded from a sandbox test balance; the Solana-custody → Bs bridge is **not built**. Andreína is **screen-only roadmap**. | `Piloto · sandbox Bolívar Connect` + `En el piloto el pago sale del saldo de prueba (sandbox); la conexión directa desde la custodia está pendiente.` and `Solo pantalla · Hoja de ruta` for Andreína |

Two tokens decide every label: **`Devnet` is a claim** and may only appear in a
frame that also shows the read or the signature behind it. **`Piloto` is the honest
label** for everything else — fixture data, the Coco rail, screening, the restock
agent, the Bolívar sandbox, Andreína. `dólares digitales de prueba` stays verbatim
wherever amounts in USD appear.

---

## 1. Surface inventory — record or skip, decided once

Default app mode is **`fixture`** (`NEXT_PUBLIC_FIAPACT_MODE`, default in
`apps/web/lib/chain/adapter.ts`). Every screen then reads labelled demo data and
every button answers on screen without a chain call. That is a complete, defensible
take; it is **Mode B** in `demo-script.md` §9. Live mode is **Mode A** and opens only
under the §8 gate there.

| Route | What it is today | Label in frame | Record? |
| --- | --- | --- | --- |
| `/` | Landing showcase, hero `El fiado que se paga solo.` + the real WebP gallery (`apps/web/public/showcase/`) | eyebrow `Piloto · Solana DEVNET`; footer `Piloto Fiapact · personas y comercios ficticios · montos en dólares digitales de prueba…` | **Yes** — beats 1–3 |
| `/start` | Guided pilot entry: `Empieza sin clave ni papeleo`, persona picker (Carmen active, Andreína disabled), 8-step map | Carmen: `Piloto` + `Activo`; Andreína: `Solo pantalla · Hoja de ruta` | **Yes** — the cheapest single shot that proves the whole spine |
| `/borrower` | Profile + level, ladder `Tu camino de niveles`, `Tope por Pact`, level-up notice | `Piloto`; `(valor de diseño)`; disclosure `Los topes son valores de diseño del piloto en dólares digitales de prueba.` | **Yes** |
| `/borrower/catalog` | Catalog, custody explainer, quantity stepper | `Piloto`; `dólares digitales de prueba` | **Yes** |
| `/borrower/pact` | Custody rail, confirm-delivery modal, release strip | `Piloto` | **Yes** — hero beat |
| `/borrower/checkout` | Two tabs: QR sale (screen only) and `Pago Móvil vía Coco` (pilot reconciliation) | `Piloto · este código no cobra nada de verdad.`; `Piloto · En proceso (no se movieron bolívares reales)` | **Yes** |
| `/borrower/daily-close` | Caracas-time close, checklist, pause state | `Piloto` | **Yes** |
| `/borrower/restock` | Off-chain restock dry-run | `Piloto` | Optional — first cut |
| `/login` → `/funder` | Funder access, funding sheet, money-trail dock | `Acceso demo (piloto)`; `dólares digitales de prueba` | **Yes** |
| `/marketplace` | Alias of `/funder`, kept for old links | same as `/funder` | **No** — a second URL for the same screen reads as a duplicate |
| `/portfolio` | Luis's settlement statement, past facts only | `Piloto` | Optional |
| `/supplier` | Aurora's order card + `Cobrar en bolívares` (Bolívar Connect) | `KYB verificado · piloto`; `Piloto` or `Piloto · sandbox Bolívar Connect` | **Yes** — including the Bolívar card |
| `/officer` | Compliance console, `Confirmar términos` | `Piloto` | **Yes** |
| `/profile#verificar-nivel` | `Verificar nivel directo en devnet` (browser → devnet) + `Simulador de reglas` + `Nota de transparencia` | `COINCIDE · NIVEL VERIFICADO` **or** `PILOTO · COINCIDE`; never mixed | **Yes** — its own gate, below |
| `/audit` | Public ledger, `Verificar`, event timeline | `Devnet` only over a real read | **Yes** |
| `/pact/<ref>` | Pact detail: custody rail, observatory, risk block | `Piloto` | Optional |
| `/pact/<ref>/trail` | Pinned money-trail window, read-only | `Pact #<ref>` + `Piloto` | **Yes** — the second window |
| `/coco/**` | **Internal harness**: `Harness interno del medio de pago` | `PILOT` variants | **No.** Never on camera. It is an engineering surface, and a judge who sees it reads the app as unfinished |
| `/offline` | PWA offline shell | — | **No** |

---

## 2. The take in order — routes, clicks, and what the screen must say

Two parallel paths. Use **§2a** when time is short or the guided bar should carry
the narration; use **§2b** when the beat-by-beat cut in `demo-script.md` §6 is being
followed. Do not mix them inside one take — the labels differ per surface and a
judge will ask which flow was real.

### 2a. Guided path — 8 steps, one continuous advance

Start at `http://localhost:3000/officer?director=1` (the role hopper only mounts in
the ops shell), then navigate to `/start`. From there the guided bar carries an
explicit `Paso N de 8` and a next button per step.

| Step | Route | Click path | Expected visible text |
| --- | --- | --- | --- |
| — | `/start` | pick `Carmen · Bodega Carmen` → `Continuar como Carmen` | `Empieza sin clave ni papeleo`; `Nivel 2 · tope US$250 por Pact · comercio ficticio`; `Piloto` + `Activo`; Andreína greyed with `Solo pantalla · Hoja de ruta` |
| 1 | `/start` | `Ver mapa de los 8 pasos` | `Acceso piloto` · `Elige un perfil ficticio del piloto.` · `Sin clave, sin papeleo y sin datos personales.` |
| 2 | `/start` | advance | `Pedir crédito` · `Elige el propósito: mercancía, nunca efectivo.` · `El monto va directo al proveedor.` |
| 3 | `/borrower/catalog?guided=1` | 40 units → `Ver custodia` | `Elige 40 forros de Distribuidora Aurora y revisa tu tope.`; total `US$80,00` |
| 4 | `/borrower/pact?guided=1` | read the custody card → `Cobrar venta` | `Custodia` · `El dinero espera hasta que confirmes que la mercancía llegó bien.` · `Custodia del programa, no del comercio.` |
| 5 | `/borrower/checkout?guided=1` | QR tab → `Simular escaneo del cliente` → `Pago piloto` → `Cobrar y abonar a mi Pact` → `Cierre del día` | `Venta` · `Cobra una venta y mira cómo una parte abona sola a tu Pact.`; split legend both sides |
| 6 | `/borrower/daily-close?guided=1` | scroll checklist → `Ver riel en Bs` | `Cierre` · `Liquida lo cobrado por Pago Móvil o efectivo con hora de Caracas.` · `Una sola fecha de cierre por día.` |
| 7 | `/borrower/checkout?guided=1&tab=coco` | `Cobrar con Pago Móvil vía Coco (piloto)` → receipt → `Marcar como conciliado en el piloto` → `Verificar prueba` | `Bolívares` · badge `Piloto · En proceso` · `Conciliación manual · el pago al proveedor vía Coco no está verificado.` |
| 8 | `/profile#verificar-nivel` | `Verificar nivel directo en devnet` → hold the verdict → `Ver el registro público` | `Prueba` · `Verifica tu nivel directo en devnet y revisa el registro público.` · `La verificación la hace el navegador contra devnet.` |
| — | `/audit` | `Verificar` | `COINCIDE` + `NIVEL VERIFICADO` (fixture path) or the devnet read |

The guided path does **not** show funding. If the funder leg matters for the cut,
insert `/login` → `/funder` between steps 3 and 4, then resume at `/start` and
advance to step 4 — the bar survives navigation, the step does not rewind.

### 2b. Beat path

Follow `docs/demo-script.md` §5 (two windows) and §6 (16 beats). This file does not
re-time those beats. Two corrections to read before rolling, because the tree moved
after §3b of that file was written:

| `demo-script.md` says | The tree today |
| --- | --- |
| §3b "Not built: the ladder, `/profile`, the verifier CTA and simulator, the intro motion" | **All present**: `components/borrower/level-ladder.tsx` (`Tu camino de niveles`), `app/profile/page.tsx` + `components/profile/level-verifier.tsx` (`Verificar nivel directo en devnet`, `Simulador de reglas`), `components/profile/profile-analysis.tsx` (`Nota de transparencia`), `components/dynamic/intro-motion.tsx` |
| §4 step 11 preloads `/profile#verificar-nivel` and `/audit` | also preload `/start` and `/supplier` — the guided entry and the Bolívar card are new surfaces with no pre-warm history |

"That it exists" is still not "it works on this machine". Pre-flight step 7 stays
mandatory: the CTA is only `Devnet` if you saw `POST https://api.devnet.solana.com`
from the browser and a green `COINCIDE · NIVEL VERIFICADO`.

### 2c. The Bolívar Connect card — the one new beat

On `/supplier`, below the order card. Three honest states, one per credential
situation:

| Situation | Chip | Body line | Allowed narration |
| --- | --- | --- | --- |
| No `BOLIVAR_CONNECT_API_KEY` | `Piloto` | `Sin clave del proveedor todavía: este botón no sale a la red. El flujo queda listo para el sandbox.` | "el cobro en bolívares está armado y sin clave: no sale a la red" |
| Sandbox key present | `Piloto · sandbox Bolívar Connect` | `En el piloto el pago sale del saldo de prueba (sandbox); la conexión directa desde la custodia está pendiente.` | "en el sandbox vimos cotización y envío; la conexión directa desde la custodia todavía no existe" |
| Provider confirmed | `Liquidado · Piloto · sandbox` | the same funding line | "el sandbox confirmó la liquidación" — **never** "el proveedor cobró" |

Card title is `Cobrar en bolívares`; beneficiary block is `Destino de prueba del
sandbox` + `Datos ficticios del proveedor; no son de ninguna persona ni negocio.`
Green is reserved for `Liquidado · Piloto · sandbox`. `Enviado · pendiente de
confirmación` is not a settlement and must not be narrated as one.

### 2d. Truthful narration per surface

| Over this screen | May be said | Must not be said |
| --- | --- | --- |
| `/` hero + gallery | "las pantallas son capturas reales de la app corriendo" | "son mockups"; any projected figure |
| `/start` | "entrás sin clave, con un perfil ficticio; son 8 pasos" | "registro real", "onboarding productivo" for Andreína |
| `/borrower/catalog` | "40 forros, US$80,00, el monto va al proveedor" | "préstamo en efectivo"; a total that is not on screen |
| `/borrower/pact` | "el dinero espera en custodia del programa hasta que confirma la entrega" | "el dinero es de ella"; "garantizado" |
| `/borrower/checkout` (QR) | "una venta de prueba se reparte sola" | "cobramos con QR de verdad" |
| `/borrower/checkout` (Coco) | "Pago Móvil entra por Coco; en el piloto la conciliación es manual" | "no se movió un bolívar" is **correct**; "ya cobramos en bolívares" is not |
| `/borrower/daily-close` | "se cierra con hora de Caracas; si no cierras, la línea se pausa" | a date that is not on screen |
| `/borrower` (ladder) | "el nivel lo calcula el programa cuando se devuelve a tiempo" | a fourth or fifth cap; "100 % probado con los eventos" |
| `/funder` | "Luis fondea con dólares digitales de prueba" | "inversores", "rendimiento" |
| `/supplier` | "Aurora cobra cuando llega la confirmación; el cobro en Bs es sandbox" | that a bolívar payout really settled outside the sandbox |
| `/officer` | "un humano confirma los términos" | "la IA decide el crédito" |
| `/profile#verificar-nivel` | only what the badge says: `Devnet` **or** `Piloto` | one badge implying the rest of the app is live |
| `/audit` | "la página recalcula desde los eventos del programa" | "no hace falta creernos" as a guarantee |

---

## 3. Fallbacks — degraded devnet, missing credentials, missing assets

Decide before rolling and write the decision in the take log. Every fallback below
keeps a **label** in frame; none of them fakes a live behaviour.

### 3a. Devnet RPC degraded (429 / timeouts / slow)

Symptom: the verifier spins on `Consultando…`, or returns a pending/error card.

1. Retry **once**, off camera. Never loop on camera.
2. Click `Probar con datos del fixture (Piloto)` — the CTA as it renders today — and
   keep the resulting `PILOTO · COINCIDE` / `PILOTO · NO COINCIDE` badge in frame.
3. Voiceover becomes conditional: "puede consultar devnet directo desde tu
   navegador" — never "está consultando devnet ahora".
4. If the whole take is Mode B, nothing else changes: `/audit` `Verificar` over
   fixture events still prints `COINCIDE` + `NIVEL VERIFICADO`, and the narrator
   says "en el piloto", not "en devnet".
5. A second devnet RPC may be pasted in the field. Do **not** point anything at a
   mainnet endpoint — `Solo devnet o localnet. Este piloto rechaza mainnet.`

### 3b. Bolívar Connect sandbox credentials missing

This is the expected state, not a failure. The card is fail-closed.

1. Record the card in its no-key state: chip `Piloto`, line `Sin clave del proveedor
   todavía: este botón no sale a la red. El flujo queda listo para el sandbox.`
2. Narrate it as ready-but-not-connected. The architecture, the idempotency key and
   the webhook verification are real code; the **payout** did not happen, and the
   sentence says so.
3. Never stage a screenshot of a `Liquidado` state that was not produced by the
   sandbox. `Liquidado · Piloto · sandbox` only ever comes from a provider-confirmed
   result or the sandbox settle helper.
4. Cut the card entirely if a fifth explanation would cost more than it is worth —
   see §5.

### 3c. Missing screenshot assets on `/`

The landing reads `apps/web/public/showcase/*.webp` and checks `existsSync` per
shot; a missing file renders a flat `Pendiente` frame, byte-for-byte as designed, so
nothing breaks and nothing shifts. It also means an absent capture is **visible**.

1. Check the count first: `ls apps/web/public/showcase | wc -l`. The manifest
   currently lists 11 shots, `01`…`12` without `03`.
2. If a `Pendiente` frame lands in the pan, either re-run the capture script
   (`apps/web/scripts/capture-showcase.mjs`) before rolling, or frame the pan so the
   placeholder is out of shot.
3. Never substitute a hand-made or mocked image. A `Pendiente` tile is honest; a
   fake screenshot in the gallery is the one unrecoverable lie in this deck.

### 3d. Everything else

| Symptom | Move |
| --- | --- |
| Fixture data disagrees with the script | **Stop the take.** The screen wins; fix the line |
| Level-up notice or intro did not fire | `sessionStorage.clear()`, reload; intro replays with `?intro=1` |
| Verdict is `NO COINCIDE · NIVEL NO COINCIDE` | Do **not** cut it. Either fix the seed or make the divergence the beat, then hold |
| Trail window blocked | Allow pop-ups for `localhost:3000`, or open `/pact/<ref>/trail` as a plain URL |
| Nothing works | Backup clips from pre-flight step 12 + the card beats. Never composite a screen |

---

## 4. Pre-record checklist

Run in order, once, and paste the result into the take log.

- [ ] **Tree frozen.** `git status --short` clean for `apps/web/`; `git rev-parse HEAD` recorded next to the take file.
- [ ] **Served.** `pnpm --filter @fiapact/web dev` on port 3000 (or a production build). Every route loaded once — nothing compiles on camera.
- [ ] **Copy gate.** `pnpm --filter @fiapact/web check:copy` exits 0. Grep every route you will record for `Simulado` and `Datos de prueba`, case-insensitive. `dólares digitales de prueba` is not a survivor.
- [ ] **Cluster.** `NEXT_PUBLIC_SOLANA_CLUSTER=devnet`, `NEXT_PUBLIC_SOLANA_RPC_URL=https://api.devnet.solana.com`, `NEXT_PUBLIC_FIAPACT_PROGRAM_ID=2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G`, `NEXT_PUBLIC_USDC_MINT=69yTtRFPzaYSKza53J65FP4nwUy9x6nrj1NM5tWFhvdH`. Nothing mainnet-ish, anywhere.
- [ ] **Mode decided, once.** `NEXT_PUBLIC_FIAPACT_MODE=fixture` (Mode B, always works) or `live` (Mode A, only after `demo-script.md` §8's four gates).
- [ ] **Verifier gate.** `Verificar nivel directo en devnet` clicked once off camera with DevTools → Network open: either you saw `POST https://api.devnet.solana.com` + `COINCIDE · NIVEL VERIFICADO`, or you log `verifier: piloto snapshot` and record that path.
- [ ] **Bolívar card state.** Note which chip renders (`Piloto` or `Piloto · sandbox Bolívar Connect`) and say only what it says.
- [ ] **Browser size.** One window, zoom 105–110 %, bookmarks bar hidden, notifications off, pop-ups allowed for `localhost:3000`. Trail window pinned at ~420×680 on the right. Console + explorer tabs in a third, off-frame window.
- [ ] **Reduced motion decided.** OFF for the take (the packet, split bar, dock and intro are the product). Confirm once, ON, that the static fallback still tells the story — with it on, the intro renders nothing.
- [ ] **Persona state.** Carmen tab = the level the ladder shows (today `/start` states `Nivel 2 · tope US$250 por Pact`). Clear `sessionStorage` right before the first take: `fiapact.intro.seen`, `fiapact.levelup.<n>`, `fiapact.director`, the dock's corner memory and the guided step.
- [ ] **Routes preloaded, in this order.** `/` → `/start` → `/borrower` → `/borrower/catalog` → `/borrower/pact` → `/login` → `/funder` → `/supplier` → `/officer` → `/profile#verificar-nivel` → `/audit` → `/pact/<ref>/trail`. Copy the `<ref>` the card shows; never type a guessed id.
- [ ] **Evidence links ready.** Program address, the nine Pact #1 signatures and the ten Pact #2 signatures (all in `docs/STATUS.md`), the test USDC mint, and the `docs/STATUS.md` section that names Aurora as the test buyer. Pre-open the two or three you will actually show.
- [ ] **Backup takes.** 15 s of each chain-looking moment and of the verifier resolving.
- [ ] **Voiceover.** One file per beat, ~2.5 words/s, evaluated against a stopwatch. Overrun → cut a clause, never speed up.

---

## 5. Cut list — what can go without lying

In this order. Everything here is decoration or an optional proof; nothing here is
the spine.

1. **`/borrower/restock`** — the agent is off-chain dry-run and its on-chain
   instructions are not built. Cutting it loses no claim.
2. **The intro motion** — a fit-and-finish overlay. If it stutters, the static card
   tells the same story.
3. **`/portfolio`** — a statement view of facts the funder beat already showed.
4. **The level-up micro-motion** — the dialog and the inline notice carry the claim.
5. **The Bolívar Connect card** — if credentials are missing and a fourth
   explanation costs 8 s, drop the card. The payout is roadmap; say "el cobro en
   bolívares queda sandbox" in the closing line and lose nothing that was proven.
6. **`/pact/<ref>` detail** — the pinned trail window already shows the movement.
7. **The `NO COINCIDE` half of the verifier beat** — allowed only if the short cut
   cannot afford it; the green verdict still needs its badge.
8. **`/login` as a screen** — the VO can say "entra con un correo" over `/funder`.

**Never cut:** the fictional-persona line, `dólares digitales de prueba`, the
`Piloto` / `Devnet` badges, `(valor de diseño)` on every cap, the `Nota de
transparencia` about `DayClosed`, the partial-settlement wording on rail A, and the
1.5 s hold on the release.

---

## 6. Never say — the list, in one place

- "garantizado", "sin riesgo", "rendimiento", "inversores", "retornos".
- "banco", "financiera", "cumplimos la norma", "somos cumplidores".
- "mainnet", in any form. `Solo devnet o localnet. Este piloto rechaza mainnet.`
- `Simulado` / `simulada` / `datos de prueba` — on screen or spoken. Say `Piloto` for
  anything not live, `Devnet` only over a real read.
- "el Pact quedó pagado" about Pact #1, or "el primer Pact subió el nivel" — the
  level-up is Pact #2, and Pact #1 stays `Repaying` with US$72.00 outstanding.
- "hay compradores distintos" — Aurora doubled as the test buyer.
- "cobramos en bolívares" / "el proveedor ya cobró" — the payout is a sandbox pilot
  funded from a test balance, with no built bridge from Solana custody.
- "crédito personal" / "préstamo de consumo" for Andreína — she is `Solo pantalla ·
  Hoja de ruta`, with a Pact bound to a purpose.
- A fourth or fifth level cap. `Niveles 4 y 5` are TBD.
- "probado al 100 % con los eventos": `DayClosed` does not publish `on_time`.
- Any number that is not on screen or cited in-repo. The working-capital gap is TBD.
- Any real store, client or company of the owner, and any named competitor,
  rail vendor, scraper or voice vendor.

---

## 7. What is still impossible today

| Input | Blocker | Honest substitute |
| --- | --- | --- |
| A live `Liquidado` bolívar payout on camera | `BOLIVAR_CONNECT_API_KEY` lives in a local, git-ignored `.env.local`; without it the card is `Piloto` and makes zero network calls | Record the no-key card and its own sentence. Optional backup clip of the sandbox settle, produced off the repo and labelled as sandbox |
| A distinct-buyer rail-A sale | No fourth actor was authorised; the program rejects a self-buyer (`ConstraintDuplicateMutableAccount`) | The partial settlement with Aurora as test buyer, said out loud |
| A second `LevelChanged` event | Only one level transition was driven on devnet | One transition, from Pact #2. Do not imply a ladder of them |
| Andreína end to end | `Individual` flow is schema-only; the picker is disabled | `/start` with her greyed card + `Solo pantalla · Hoja de ruta` |
| The restock agent writing to chain | On-chain restock instructions are not built | The dry-run panel, labelled `Piloto` |
| A missing showcase capture | Shot `03` is not in the manifest (11 shots served) | The `Pendiente` frame, or re-run `capture-showcase.mjs` before rolling |

Submission itself is Rafael's call, not the operator's. Recording ends with the take
log in `docs/demo-script.md` §13 filled in.
