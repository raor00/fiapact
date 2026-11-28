# Demo video — production runbook

Recording runbook for **one take**, cut twice: a **master ≤ 3:00** and a **short cut
≤ 2:00**. This file is the operator document: routes, exact on-screen labels, the
narrator lines in Venezuelan Spanish, the fallback when a piece is not there, and
the recovery move when a click lands wrong mid-take.

Replaces the v4 storyboard (2:52 master + 1:58 "Pollar cut"). What changed and why
is in §11 — read it before you think a beat is missing.

**Two disclosures this document never drops, and neither may the video:**

1. Everybody in it is a **fictional pilot persona on test data** — Carmen (shop),
   Luis (funder), Distribuidora Aurora (supplier), the compliance officer.
2. Whatever the screen does not really do is called **`simulado` / `datos de
   prueba` in the same breath**, in the voiceover and on screen. §2 is the list.

Solana **devnet only**, test dollars only, no real money. Never mainnet.

---

## 1. Where the truth lives today

| Thing | State right now | Evidence |
| --- | --- | --- |
| Web app default mode | **`fixture`** — every screen reads labelled demo data, buttons make no chain call | `apps/web/lib/chain/adapter.ts` (`NEXT_PUBLIC_FIAPACT_MODE`, default `fixture`) |
| Fixture action result | Always `status: "simulated"`, badge `Simulado`, message "Simulación de pantalla: no se escribió nada en la cadena…" | `apps/web/lib/chain/adapter-core.ts`, `components/action-button.tsx` |
| Program on devnet | Deployed, id `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G` | `docs/STATUS.md`, `specs/010-devnet-release-runbook.md` |
| Live mode ("read the real cluster") | **Not this lane.** Belongs to the separate release lane; today it is a flag, not a fact | `lib/chain/adapter.ts`, `lib/chain/cluster.ts` |
| Coco rail | **Simulated settlement.** No vendor SDK, no network call, no bolívares move | `apps/web/lib/rails/coco/config.ts` (`PILOT_DEFAULT_MODE = "simulated"`), `simulated-adapter.ts` |
| Restock agent | Off-chain **dry-run**; the on-chain restock instructions are not built | `specs/010-devnet-release-runbook.md` §3 |
| Pollar / Firecrawl / ElevenLabs | **Not integrated. Do not name them, do not imply them.** | `docs/judging-checklist.md` after the 2026-11-28 truth pass |
| `specs/011-wow-moment.md` | **Does not exist yet.** Beat 12 keeps a reserved slot (§6) with no invented copy | this repo, `specs/` |

Two recording modes follow from that table:

- **Mode A — devnet live.** Only if the release lane has finished and someone has
  verified a real read on the recording machine (§3, step 5). Beat 8 then shows a
  real settlement, and the proofs are explorer links.
- **Mode B — fixture.** The default, and the one that always works. Everything is
  labelled test data by the product itself. The voiceover says "en el piloto,
  sobre datos de prueba" and never says "en cadena" or "on-chain".

**Mode B is not a downgrade of honesty; it is the honest mode.** Record Mode A only
when Mode A is true.

---

## 2. What is simulated, in the order it appears

Say it or show it — no exceptions, no "later in the video".

| Surface | What is not real | How it is labelled |
| --- | --- | --- |
| Whole pilot | Test dollars, fictional people and businesses | Badge `PILOTO MVP · DEVNET` (or `LOCALNET`) `· DATOS DE PRUEBA` in the ops shell; borrower footer disclosures |
| Carmen / Luis / Aurora / officer | Fictional personas, fixture data | `Personas y comercios ficticios del piloto` |
| Fund / release / ship / confirm clicks | In Mode B nothing is sent | `Simulado` + "no se envió nada al programa" |
| Funder login | Demo session, no auth | `Acceso demo (simulado)` at `/login` |
| KYC / KYB / screening | Simulated, fail-closed | `screening simulado`, `KYB verificado · simulado` |
| Supplier payout via Coco | Blocked by design unless the order is released | `SOLANA_NOT_RELEASED` / `BLOCKED_UNVERIFIED_FLOW` |
| Pago Móvil via Coco | Reconciliation is manual and simulated | `Simulado en piloto · Conciliado con datos de prueba (no se movieron bolívares reales)` |
| QR scan | Screen simulation, charges nothing | `Simulación de pantalla: este código no cobra nada de verdad.` |
| Restock agent | Dry-run, off-chain | `En palabras claras`, agent panel |

---

## 3. Pre-flight — run this **before** the take, in order

1. **Freeze the tree.** `git status --short` clean for `apps/web/`. Note
   `git rev-parse HEAD` in the take log next to the recording file.
2. **Serve it.** `pnpm --filter @fiapact/web dev` (port 3000). Do not record over a
   hot-reload build — run one full page load per route once, so nothing compiles
   on camera.
3. **Copy gate.** `pnpm --filter @fiapact/web check:copy` exits 0. If it fails, the
   UI has jargon that the borrower must never see; fix before recording.
4. **Browser.** One dedicated window, zoom 105–110 %, bookmarks bar hidden,
   notifications off, **pop-ups allowed for `localhost:3000`** (the trail window
   needs it). Second window reserved for the trail (§4).
5. **Mode A only:** confirm `NEXT_PUBLIC_FIAPACT_MODE=live`,
   `NEXT_PUBLIC_SOLANA_CLUSTER=devnet`, `NEXT_PUBLIC_SOLANA_RPC_URL`, and
   `NEXT_PUBLIC_FIAPACT_PROGRAM_ID`. Then **prove it on screen**: the audit meta
   must read devnet and a real signature must open in the explorer. If any of that
   is false, you are recording Mode B — say so out loud in the take log, do not
   pretend. Never set the cluster to anything mainnet-ish: the app refuses and
   warns, and so do we.
6. **Reduce motion OFF** for the take (the dock, the packet and the split bar are
   the product). Then confirm once, with it ON, that the static fallback still
   tells the story.
7. **Seed the session state** — this is the part people forget, because it is
   stored per tab:
   - `sessionStorage` keys: `fiapact.director`, `fiapact.levelup.<n>`, and the
     dock's expanded/corner memory. Clear them (`sessionStorage.clear()` in the
     console) right before the first take, or the hopper, the level-up dialog and
     the self-opening dock will have already fired.
8. **Warm every route once**, in this order: `/` → `/borrower/catalog` →
   `/borrower/pact` → `/login` → `/funder` → `/supplier` → `/officer` →
   `/pact/<ref>/trail` → `/audit`. Note the reference: the pilot renders the pacts
   as `Pact #<ref>`; copy the number the card shows and use that exact `<ref>`.
9. **Backup takes.** Record one 15 s clip of each on-chain-looking moment
   (beats 5–8) in advance. Devnet rate limits and a stalled validator are real;
   the backup is what saves the one take.
10. **Voiceover.** Record it separately, one file per beat, at ~2.5 words per
    second. Read each line against a stopwatch once. If a line overruns, cut a
    clause — never speed up.

---

## 4. Staging the two windows

**Left (main):** the ops/borrower window driven by the role hopper.

The hopper is a presenter aid, not product. It exists **only** with `?director=1`,
and it is **not mounted in the borrower layout**. So the first URL of the take is an
ops route:

```
http://localhost:3000/officer?director=1
```

That sets `sessionStorage["fiapact.director"] = "1"` and shows the pill
`Modo demostración` with five stops, in this order and with these exact hrefs:

| Stop label | Route |
| --- | --- |
| `Carmen` | `/borrower/pact` |
| `Luis` | `/funder` |
| `Aurora` | `/supplier` |
| `Oficial` | `/officer` |
| `Auditoría` | `/audit` |

To hide it again for a clean shot of a judge's experience: append `?director=0`.

**Right (pinned):** the money trail, alone, no chrome.

```
http://localhost:3000/pact/<ref>/trail
```

That page renders the dock already expanded (`startExpanded`), read-only, with no
navigation, no provenance bar and no footer — its only disclosures are the
`Pact #<ref>` badge and the `DATOS DE PRUEBA` badge, which is exactly why it can
sit next to the product without looking like a debug view. Window size ~420×680,
right half of the frame. Alternatively use the dock's own `Abrir en ventana
aparte` button (opens the same page), but the direct URL is deterministic — prefer
it for a one-take.

Explorer tabs, pre-opened and **not** in the recorded frame: the pact account, the
order/custody account, the supplier account. Link text is `Abrir en el explorador`
(funder card), `Ver la cuenta del pedido en el explorador` / `Ver la cuenta del
proveedor en el explorador` (supplier card), `comprobante en el explorador` (trail
legs), `Abrir firma XXXX…` (audit timeline). On localnet these only resolve with
`solana-test-validator` running — the audit page says so under the hero.

**Timing budget.** Master 172 s (2:52) inside a 180 s ceiling; short cut 118 s
(1:58) inside 120 s. The 8 s and 2 s of headroom exist so a beat can breathe
without anyone speeding the read.

---

## 5. Master cut — 2:52 (≤ 3:00)

Legend — **Modo**: `B` = fixture today (labelled), `A` = needs live devnet.
**VO** is what the narrator says, in Venezuelan Spanish, `tú`, no shouting.

| # | In–out | s | Route / surface | Actions, exactly | VO (Venezuelan Spanish) | On screen proof · Modo · fallback |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 0:00–0:07 | 7 | Static title card | Wordmark `Fiapact`, tagline `El fiado que se paga solo.`, badge `PILOTO MVP · DEVNET · DATOS DE PRUEBA`. Fade only. | «Esto es Fiapact: el fiado que se paga solo. Todo lo que vas a ver es un piloto con datos de prueba.» | Tagline + badge legible. B. Fallback: keep the card 7 s, no cursor on screen. |
| 2 | 0:07–0:17 | 10 | Caption card | Three numbers fade in **with their source line**, last. | «En Venezuela, 87,3 % de los adultos tiene cuenta, pero solo 13,8 % llegó a pedir prestado a una institución formal. Y 25,6 % le pidió prestado a un familiar o a un amigo. Findex del Banco Mundial, 2024.» | `Findex 2024 · Venezuela` under the numbers. B. Only these three figures are ever spoken; the working-capital gap is **TBD** and is never said. |
| 3 | 0:17–0:24 | 7 | `/` landing | Slow scroll just enough to show the role cards. No clicks. | «Cuatro papeles: quien compra, quien fondea, el proveedor y el oficial de cumplimiento. Cuatro pantallas, un solo rastro del dinero.» | Role cards with persona names. B. |
| 4 | 0:24–0:39 | 15 | `/borrower/catalog` | Click `Elegir este producto` on the phone-case listing → set `Cuántas unidades` to **40** (use `+`, or `Cabe en tu tope`) → the total line updates → open `¿Cómo funciona la custodia?` and hold 2 s → close → click `Solicitar este pedido`. | «Carmen pide cuarenta forros a un proveedor verificado del catálogo. El dinero no va a sus manos: va a la custodia del programa hasta que ella confirme que la mercancía llegó bien. Y si el proveedor no despacha, el dinero vuelve a quien lo fondeó.» | h1 `Comprar para vender`; total `US$80,00` (40 × US$2,00 — confirmed in `lib/chain/fixtures.ts`; if the seed changes, **stop and fix this line**); popover `¿Cómo funciona la custodia?`; footer "Los montos de esta pantalla son dólares digitales de prueba… Distribuidora Aurora es un proveedor ficticio del piloto." B. Fallback: if the popover misbehaves, the same sentence is already in the subtitle — cut the popover, keep 15 s. |
| 5 | 0:39–0:51 | 12 | `/officer` (hopper: `Oficial`) | Section `1 · Confirmar términos` → `Revisar términos` → dialog → `Confirmar términos`. Let the result block land, then the toast. | «Las reglas proponen el nivel y el monto. Un oficial humano confirma los términos, y recién ahí el Pact queda listado. Ningún número lo inventa un modelo.» | Dialog chrome "Nada se aplica hasta que confirmes…"; toast `Términos confirmados por el comercio.`; in-page `Simulado`. B. Modo A shows a `confirm_terms` signature instead. Fallback: skip the dialog, show the toast and the terms row. |
| 6 | 0:51–1:08 | 17 | `/login` → `/funder` (hopper: `Luis`) | `/login`: `Correo del fondeador` + `Entrar` → link `Ver los Pacts disponibles` → on `/funder`, open `Fondear Pact por US$80,00` → sheet `Fondear este Pact` → read the notice 1.5 s → `Fondear Pact`. The dock opens by itself on `PactFunded`. | «Luis entra con un correo. No hay billetera, no hay frase semilla. Fondea este Pact con dólares digitales de prueba, y el pedido queda en custodia esperando el despacho.» | Login label `Acceso demo (simulado)`; sheet notice "El programa paga a Aurora, no a Carmen…"; two toasts `Pact fondeado en dólares digitales de prueba.` and `Pedido en custodia, esperando el envío.`; dock lands on custody. B. Fallback: no dock → point at the pinned trail window, stage `En custodia`. |
| 7 | 1:08–1:21 | 13 | `/supplier` (hopper: `Aurora`) | Order card arrives (`Pagado y en custodia`) → tick `Confirmo que entrego …` → optional note field → `Marcar enviado`. | «Aurora ve que el dinero ya está bloqueado antes de despachar. Marca el envío, y cobra cuando quien pidió confirme que llegó.» | Pills `KYB verificado · simulado`; state moves to `Enviado`; toast `Distribuidora Aurora marcó el pedido como enviado.` B. |
| 8 | 1:21–1:45 | 24 | **HERO.** Left: `/borrower/pact` (hopper: `Carmen`). Right: pinned trail window | Scroll to `¿Llegó tu pedido?`, hold on `Confirma solo si revisaste la mercancía.` → `Llegó bien, es lo que pedí` → dialog: tick `Sí, revisé la mercancía y está como la pedí.` → submit. Watch the packet travel, the amounts swap, `Liberado` turn over. **Hold 1.5 s of silence.** | «Solo Carmen puede soltar el dinero, y solo después de revisar. Toca confirmar, y el programa le paga al proveedor. En ningún momento la plata pasó por sus manos.» | Release strip captions `Pagado al proveedor` (borrower) / `Liberado · pagado al proveedor` (ops); dock and trail window both move. B. The packet is the documented ≈1.2 s (vault pulse 0.4 s, travel 0.6 s, amounts settle at 700 ms); the code's observed sum is ≈0.8 s — hold on the settle, never on the docstring. Modo A adds the real signature. Fallback: no animation → cut on the state change plus the trail window, keep the 1.5 s hold. |
| 9 | 1:45–2:00 | 15 | `/borrower/checkout` | Tab `Cobro con QR` → `Simular escaneo del cliente` → `Pago simulado` appears → `Cobrar y abonar a mi Pact`. | «Carmen vende treinta forros. Cada venta por QR se reparte en una sola operación: una parte abona sola el Pact, y el resto se queda con ella.» | Warning `Simulación de pantalla: este código no cobra nada de verdad.`; toast `Venta cobrada. Una parte ya se fue a devolver tu Pact.`; the split/legend shows both sides. B. Fallback: no split bar → keep the scan + the toast. |
| 10 | 2:00–2:12 | 12 | `/borrower/checkout` | Tab **`Pago Móvil vía Coco`** → CTA `Cobrar con Pago Móvil vía Coco (simulado)` → receipt `Cobro simulado del cliente` → **`Marcar como conciliado en el piloto`**. | «La mayoría de las ventas de aquí no son en dólares. Pago Móvil entra por Coco, y en el piloto la conciliación es manual y simulada: no se mueve un bolívar real.» | `Simulado en piloto · En proceso (no se movieron bolívares reales)` → `Conciliado en el piloto`; beneficiary shown masked. B, explicitly labelled. Fallback: stop at `En proceso` and say the reconciliation line anyway — it is the honest half. |
| 11 | 2:12–2:22 | 10 | `/borrower/daily-close` | Show `Hoy: <fecha>` and pill `Hora de Caracas` → scroll the checklist → `Cerrar el día`. If a `Tu línea está pausada.` fixture is loaded, show it here for 2 s. | «Al cierre del día se abona la parte cobrada fuera del QR, con la fecha de Venezuela. Si no cierras, la línea se pausa. Ese es todo el control: cobras o no hay próximo Pact.» | `Resumen del día`, `Abona tu Pact` / `Se queda contigo`, `Cerrar el día`, `Tu línea está pausada.` B. |
| 12 | 2:22–2:34 | 12 | `/borrower/pact` → `/borrower/restock` | (a) The level-up dialog `¡Subiste a Nivel 2!` — it opens once per session per level, so it must not have been consumed earlier. Read `Ahora puedes pedir hasta US$250,00 por Pact.` → `Entendido`. (b) Restock: open `¿Por qué pidió esto?`, read the agent sentence, then `Apagar reposición automática` → confirm. **§6 sits in this slot.** | «Devolvió a tiempo y confirmó la entrega, así que el programa le subió el nivel. Y el agente repone solo lo que vendió, con su propio dinero, dentro de sus topes. Un botón y no pide más.» | Fixture agent sentence: `Vendiste 30 forros desde el último pedido; te quedan 10; pedí 30 a Distribuidora Aurora por US$60, dentro de tu tope diario.` Off copy: `Reposición automática apagada. No se hará ningún pedido nuevo.` B. Fallback: if the agent panel is not ready, spend the 12 s on the level-up dialog alone and drop the agent clause from the VO. |
| 13 | 2:34–2:40 | 6 | `/audit` (hopper: `Auditoría`) | Section `Verificar en cadena` → pick the Pact → `Verificar`. | «Y cualquiera puede auditarlo: esta página recalcula el hash del pedido y el nivel directo de los eventos, sin backend y sin indexador.» | `Verificar` → `COINCIDE` + `NIVEL VERIFICADO` + `LAS DOS PRUEBAS PASAN`. B (fixture events, and the page says `fixture etiquetado`). |
| 14 | 2:40–2:52 | 12 | Closing card | Wordmark, program address, repo URL, badge. Fade only. | «Fiapact. Devnet, datos de prueba, tres días de trabajo. Para producción hace falta un socio licenciado. La dirección del programa está en el README.» | Program id `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G` on screen. B. |

**Time check:** 7 + 10 + 7 + 15 + 12 + 17 + 13 + 24 + 15 + 12 + 10 + 12 + 6 + 12 = **172 s**.

---

## 6. Reserved slot — the levels wow moment (`specs/011-wow-moment.md`)

**Status: not written. Nothing is invented here.**

- The slot is **inside beat 12**, budget **≤ 8 s**, and it may be **empty**. If
  `specs/011-wow-moment.md` has not landed and been verified on screen by the
  recording day, beat 12 is recorded exactly as written above (level-up dialog
  `¡Subiste a Nivel 2!` + the restock agent sentence) and this section stays a
  placeholder.
- When it does land, fill in **verbatim**: the on-screen copy, the route, the
  trigger action, and the hold duration taken from that spec. Do not paraphrase,
  do not "improve" the copy, do not invent a number. Unquoted copy in a video is a
  fake claim.
- Hard constraint: whatever replaces those 8 s, the master stays **≤ 180 s**. Take
  the time from beat 8's hold (24 s → 20 s) or beat 9 (15 s → 12 s). Re-run the
  sum in §5 before recording.
- The existing level-up dialog is **not** the spec-011 moment; it is a fixture-driven
  notice (`apps/web/lib/chain/fixtures.ts` → `levelUp`). Never present it as the
  new thing.

```
TO FILL FROM specs/011-wow-moment.md:
  route:            TBD
  trigger action:   TBD
  on-screen copy:   TBD (verbatim only)
  hold:             TBD (seconds, ≤ 8)
  honest label:     TBD (what is simulated about it)
  time taken from:  beat 8 / beat 9
```

---

## 7. Short cut — 1:58 (≤ 2:00)

Same recording, reassembled. It drops the problem-frame role overview, the QR
variety, the daily close and the agent, and keeps the three things a short cut must
show: **the Pact is named and purpose-bound, the money never touches her hands, and
her own income pays it back — with a rail that actually exists in the product.**

It no longer claims any third-party checkout integration: the rail on screen is
**Pago Móvil vía Coco, simulated**, and the voiceover says so.

| Cut # | In–out | s | Source beat | Change from the master |
| --- | --- | --- | --- | --- |
| 1 | 0:00–0:06 | 6 | 1 | VO trimmed: name + "datos de prueba" in the first 6 s. |
| 2 | 0:06–0:14 | 8 | 2 | Same three figures, same source line. |
| 3 | 0:14–0:28 | 14 | 4 | Keep the custody popover and `Solicitar este pedido`; drop the quantity fiddling (40 is pre-set). |
| 4 | 0:28–0:35 | 7 | 5 | `Revisar términos` → `Confirmar términos`, toast only. |
| 5 | 0:35–0:55 | 20 | 6 | Extended: `Acceso demo (simulado)` login is visible, then funding + the dock opening. This is the "no wallet" moment; give it room. |
| 6 | 0:55–1:04 | 9 | 7 | `Marcar enviado`. |
| 7 | 1:04–1:25 | 21 | 8 | **Keep the 1.5 s hold.** The hero shot is not negotiable in either cut. |
| 8 | 1:25–1:37 | 12 | 9 | QR scan + split + the repayment toast. |
| 9 | 1:37–1:43 | 6 | 10 | Coco Pago Móvil tab, CTA, `Marcar como conciliado en el piloto`. One breath, both labels visible. |
| 10 | 1:43–1:51 | 8 | 13 | `Verificar` → `COINCIDE` + `NIVEL VERIFICADO`. |
| 11 | 1:51–1:58 | 7 | 14 | Shortened closing: devnet, test data, licensed partner, address in the README. |

**Time check:** 6 + 8 + 14 + 7 + 20 + 9 + 21 + 12 + 6 + 8 + 7 = **118 s**.

Dropped on purpose: beat 3 (role overview — the short cut names the roles in the
VO instead), beat 11 (daily close — mentioned in the closing line if at all), beat
12 (levels/agent — **unless** the spec-011 slot lands, in which case add 8 s and take
it from beat 5 or 7).

---

## 8. If devnet is not available

Decide **before** rolling, not mid-take.

**Mode B (fixture) is a complete take.** Every claim stays true because every
screen carries its own label. Change exactly three things:

1. VO: replace "en cadena" / "on-chain" with **"en el piloto, sobre datos de
   prueba"**. Both scripts above are already written that way; only beat 5's
   alternative line changes.
2. Proof shots: no explorer signatures. The proof is the product's own label —
   `Simulado`, `DATOS DE PRUEBA`, `fixture etiquetado`, and the trail window. Do
   **not** open an explorer tab on a fixture reference and let it read as
   verification.
3. Beat 14: show the program id as **"dirección del programa en devnet"**, and do
   not claim the video proves anything on that cluster beyond the label.

**If even fixture misbehaves** (build broken, a route 500s):

- Fall back to the **backup takes** from pre-flight step 9 and assemble; keep the
  card beats live.
- Never fake a screen: no mocked screenshot, no composited explorer, no edited
  amount. If it cannot be recorded, it leaves the script and the VO is re-read.
- Never re-shoot against mainnet to "look real".

---

## 9. One-take recovery moves

Console is open in a **third** window, out of frame, `sessionStorage.clear()`
ready. Every note below is a real behaviour of this app, not a guess.

| Symptom | What is really happening | Move |
| --- | --- | --- |
| Hopper is missing on `/borrower/pact` | The hopper is only mounted in the ops shell, never in the borrower layout | Navigate to any ops route with `?director=1` first, then the pill survives the navigation |
| Hopper appears in a shot meant to look like pure product | It is a presenter aid | Append `?director=0` to clear it |
| A toast covers the dock | Max 3 visible, newest first, auto-dismiss 5 s (8 s for warnings), paused while hovered | Do not hover; press `Esc` to dismiss the newest, or wait 5 s. Never click `×` on camera |
| `Fondear Pact` already ran and the dock did not open | The dock self-opens **once per session** on the first `PactFunded` | `sessionStorage.clear()`, reload, re-run the beat, or click the collapsed pill |
| Level-up dialog did not appear in beat 12 | It fires **once per session per level** (`fiapact.levelup.<n>`) | `sessionStorage.clear()` + reload `/borrower/pact`; this is why pre-flight step 7 clears storage |
| Stepper still says `Enviado` after confirming delivery | The confirm action sets local state only; it does not re-read the chain, so nothing advances in Mode B | **Do not click twice.** The beat's motion is the release strip + the toast. If the shot needs `Liberado`, use the pinned trail window, or reload and record the state you can actually get |
| Trail popup did not open | Pop-up blocked | Allow pop-ups for `localhost:3000` before the take; or open `/pact/<ref>/trail` as a plain URL |
| Explorer link opens a dead page | Localnet explorer links only work with `solana-test-validator` running | Pre-open them in a background tab during pre-flight; if they are dead, they do not enter the frame — say "datos de prueba" instead |
| `Marcar enviado` looks disabled | It requires the dispatch checkbox | Tick `Confirmo que entrego …` first; that click is part of the beat |
| Officer page shows `No hay disputas abiertas.` | Clean fixture run, by design | Do not narrate a dispute. Cut the section from the shot |
| A number on screen disagrees with the script | You are looking at a re-seeded fixture | **Stop the take.** The script loses, the screen wins: fix the line in §5 and re-read the VO |
| Wrong language or jargon appears in a borrower shot | `check:copy` was not green | Stop, run `pnpm --filter @fiapact/web check:copy`, fix, restart the take. The borrower never sees wallet/blockchain/transaction words |

Mid-take rule: **one reset is cheaper than one lie.** If a beat cannot be saved in
≤ 5 s, stop, `sessionStorage.clear()`, reload the route, re-enter that beat only —
beats are recorded per section precisely so a mistake costs seconds.

---

## 10. What the voiceover must never say

- "garantizado", "sin riesgo", "rendimiento", "inversionistas", "retornos".
- "banco", "financiera" — we are neither (`docs/compliance.md` §10).
- "en cadena" / "on-chain" in Mode B. In Mode A only when a signature is on screen.
- Any price, cap, or market figure that is not on the screen or in a cited source.
  The working-capital gap for Venezuela is **TBD**: never spoken.
- "crédito personal", "préstamo de consumo" for Andreína — she gets a Pact with a
  concrete purpose, paid to the school.
- "somos cumplidores" / "cumplimos la norma". The honest version: the pilot
  minimises data and screens before funding; production needs a licensed partner.
- **Names of other products.** No competitor, no alternative rail, no vendor that
  is not integrated and visible on screen. If a viewer could think we claim a
  partnership, the sentence is cut.
- Also never: a number the screen does not show. If the total on
  `/borrower/catalog` is not `US$80,00` on the day, the VO changes — the script
  does not.

---

## 11. What changed from the v4 storyboard, and why

| Change | Why |
| --- | --- |
| The 1:58 cut is no longer a "Pollar cut" | The third-party rail is **not integrated**; the truth pass in `docs/judging-checklist.md` records it as No. The short cut now rides the rail that exists in the product: `Pago Móvil vía Coco`, simulated, and labelled as such on screen |
| Voiceover language: English → **Venezuelan Spanish** | This lane's order, and the audience: the borrowers in the product are Spanish-first, and burned English captions over Spanish UI was only ever a workaround |
| Personas stay fictional, but the labels are now enforced by the product | `Personas y comercios ficticios del piloto`, `screening simulado`, `KYB verificado · simulado` already ship in the UI — the script points at them instead of promising them |
| Clicks are now exact component labels (`Revisar términos`, `Marcar como conciliado en el piloto`) | The v4 table described intent ("officer confirms"); a one-take needs the literal string on the button |
| Added §2 (simulated inventory), §6 (reserved wow slot), §8 (devnet down), §9 (recovery) | They were the three ways the last version could have produced a false claim or a lost take |
| Master re-timed from 2:52 → 2:52 with new boundaries | Same ceiling, different distribution: the release hero keeps 24 s, the problem frame drops to 17 s |

---

## 12. Take log (fill one per recording)

```
date/time (America/Caracas):
operator:
git rev-parse HEAD:
mode (A devnet live / B fixture):
cluster + rpc on screen:
pact ref used:
take file(s):
beats that used a fallback:
lines re-read against the screen (numbers):
spec-011 slot: empty | filled (commit + who verified)
```

Recorded, checked against §2 and §10, then — and only then — approved for
submission. Submission itself is Rafael's call, not the operator's.
