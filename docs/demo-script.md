# Demo video — production runbook

Recording runbook for **one take**, cut twice: a **master ≤ 3:00** and a **short cut
≤ 2:00**. This is the operator document: routes, exact on-screen labels, the
narrator lines in Venezuelan Spanish, the fallback when a piece is not there, and
the recovery move when a click lands wrong mid-take.

The frame-level companion is `docs/storyboard-v2.md` (what is in frame, motion,
burned captions). Both files carry the same beat numbers and the same timings —
if one changes, the other changes in the same commit.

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
| Live mode ("read the real cluster") | **Not this lane.** A flag today, not a fact; it becomes recordable only when the release lane has seeded devnet and a real signature has been opened and verified | `lib/chain/adapter.ts`, `lib/chain/cluster.ts`, §8 |
| Coco rail | **Simulated settlement.** No vendor SDK, no network call, no bolívares move | `lib/rails/coco/config.ts` (`PILOT_DEFAULT_MODE = "simulated"`), `simulated-adapter.ts` |
| Restock agent | Off-chain **dry-run**; the on-chain restock instructions are not built | `specs/010-devnet-release-runbook.md` §3 |
| Level-up notice | **Built.** A dialog and an inline notice, both driven by the adapter's `levelUp` — never by a number written in the component | `components/dynamic/level-up-dialog.tsx`, `app/borrower/profile-tabs.tsx` |
| Level ladder `Tu camino de niveles`, profile analysis view, `Verificar nivel` | **Not built.** Designed in `specs/011-wow-moment.md` (draft summary only; the spec file is not on disk yet). Copy beyond the ladder title is **TBD** | §3, §6 |
| First-load intro motion (wordmark + custody-rail packet) | **Not built.** Being designed in `specs/011-wow-moment.md`; visual details are TBD | §3 |
| Third-party rails, scrapers, voice vendors | **Not integrated. Do not name them on screen or in the voiceover.** | `docs/judging-checklist.md` after the 2026-11-28 truth pass |

Two recording modes follow from that table:

- **Mode A — devnet live.** Only after §8's gate passes. Beat 8 then shows a real
  settlement and the proofs are explorer links.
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
| **Level caps (US$100 / 250 / 500)** | **Design values, not a market or a promise** | Already labelled `Valor de diseño del piloto.` under `Tope por Pact` on `/borrower` — the shot must include that caption, or the voiceover says "valor de diseño del piloto" |
| **Intro motion, ladder, `Verificar nivel`** | **Designed, not shipped** | Never record these as existing product until §3 says they are; use the fallback |

---

## 3. Levels and the intro motion — designed vs built

`specs/011-wow-moment.md` is a **draft summary, not a file on disk**. So this
section states what is settled, what is built, and what is still TBD. A line marked
**TBD** is never spoken and never typed on screen; it is read verbatim out of the
spec once the spec exists and is accepted.

### 3a. The levels moment, as designed

Settled by the draft summary:

- Levels rise **progressively with on-time repayment**.
- Each level unlocks a **bigger limit**. **Design values: Nivel 1 US$100 → Nivel 2
  US$250 → Nivel 3 US$500.** Spoken as design values, always.
- **A late payment stops progress.** The level does not fall and is not bought; it
  simply does not advance.
- A **profile analysis view** that lists **every input** of the computation and,
  for each input, **its proof on chain**.
- The borrower-facing ladder is titled **`Tu camino de niveles`** (this string is
  settled).
- A judge-verifiable **`Verificar nivel` → `COINCIDE`**, recomputed from devnet.

Still **TBD from spec 011** (do not invent): the ladder's per-level microcopy, the
row labels of the analysis view, the empty/locked state wording, the exact
`COINCIDE` block layout, iconography, and every animation detail beyond §3c.

### 3b. What is built today, and may be recorded as built

| Surface | Route | Verbatim string | Status |
| --- | --- | --- | --- |
| Limit stat | `/borrower` | label `Tope por Pact`; caption `Valor de diseño del piloto.` | shipped |
| Level sentence | `/borrower` | `Tu nivel no se compra ni se negocia: lo calcula el programa cuando devuelves a tiempo y confirmas que la mercancía llegó bien.` | shipped |
| Level-up notice (inline) | `/borrower` | `¡Subiste a Nivel 2!` + `Ahora puedes pedir hasta US$250,00 por Pact. Te lo subió el programa solo, por pagar a tiempo.` | shipped, fixture-driven |
| Level-up dialog | `/borrower/pact` | `¡Subiste a Nivel 2!` + `Ahora puedes pedir hasta US$250,00 por Pact. Lo calculó el programa cuando devolviste a tiempo y confirmaste que la mercancía llegó bien.` + `Entendido` | shipped, **once per session per level** |
| Level verification | `/audit` | `Verificar` → `COINCIDE` + `NIVEL VERIFICADO` / `NIVEL NO COINCIDE`; the page states "Nivel: se reconstruye desde los eventos y se compara con el perfil." | shipped |
| Ladder `Tu camino de niveles` | — | — | **not built** |
| Profile analysis view (every input + proof) | — | — | **not built** |
| `Verificar nivel` button | — | — | **not built** |

**Fallback for the levels beat, if spec 011 has not landed by the recording day:**
record §6 beat 12 as **the shipped trio** — `Tope por Pact` with its `Valor de
diseño del piloto.` caption, the level-up notice, and the `/audit` `Verificar` that
rebuilds the level. That tells the same true story (levels are computed from events
and can be recomputed by a judge) with zero invented pixels. The words
`Tu camino de niveles` and `Verificar nivel` are **not** spoken in the fallback —
they do not exist yet.

### 3c. The opening shot: first-load intro motion

Designed, not shipped. **Budget: ≤ 1.4 s, hard.** It is the wordmark plus a packet
travelling the custody rail — the same packet metaphor the release animation uses
later, so the film opens on the thing it will prove.

- 0.0–≈0.4 s: wordmark resolves.
- ≈0.4–1.4 s: the packet moves along the rail once. One pass. No loop, no bounce.
- Total ≤ 1.4 s, and it must not push the first spoken word past the `datos de
  prueba` rule (said inside the first 8 s).
- **TBD from spec 011:** easing, rail geometry, whether the tagline and badge are in
  frame during the motion or after it, and whether it respects reduced motion by
  cutting to the end state (it must — every other motion in the app does).

**Fallback:** the static title card. Wordmark, tagline, badge, plain fade. Do not
hand-animate an intro that the product does not have; an invented 1.4 s of motion is
a claim.

### 3d. Rules for both

- Never name the product whose progressive-limit idea inspired this one, and never
  name a competitor. Not in the voiceover, not in a caption, not in a lower third.
- A level cap is a **design value**: if the shot cannot include the on-screen
  `Valor de diseño del piloto.` caption, the narrator says it out loud.
- Concrete level numbers are only spoken if the screen shows that exact level for
  that exact persona on that exact take.

---

## 4. Pre-flight — run this **before** the take, in order

1. **Freeze the tree.** `git status --short` clean for `apps/web/`. Note
   `git rev-parse HEAD` in the take log next to the recording file.
2. **Serve it.** `pnpm --filter @fiapact/web dev` (port 3000). Do not record over a
   hot-reload build — load every route once, so nothing compiles on camera.
3. **Copy gate.** `pnpm --filter @fiapact/web check:copy` exits 0. If it fails, the
   UI has jargon the borrower must never see; fix before recording.
4. **Browser.** One dedicated window, zoom 105–110 %, bookmarks bar hidden,
   notifications off, **pop-ups allowed for `localhost:3000`** (the trail window
   needs it). Second window reserved for the trail (§5).
5. **Intro motion gate.** Open `/` in a fresh tab and decide, on the spot: is the
   spec-011 intro motion there and does it land under 1.4 s? If either answer is no,
   mark **`intro: static fallback`** in the take log and record the title card.
   Never mix a hand-made intro into a take.
6. **Levels gate.** Open `/borrower` and `/audit`. If `Tu camino de niveles` or
   `Verificar nivel` exist and were verified by someone other than you, mark
   **`levels: spec-011 live`** and record §6 beat 12's primary column. Otherwise
   mark **`levels: shipped trio fallback`** and record that column. Decide once; do
   not improvise mid-take.
7. **Mode A only:** confirm `NEXT_PUBLIC_FIAPACT_MODE=live`,
   `NEXT_PUBLIC_SOLANA_CLUSTER=devnet`, `NEXT_PUBLIC_SOLANA_RPC_URL`, and
   `NEXT_PUBLIC_FIAPACT_PROGRAM_ID`. Then **prove it on screen**: the audit meta
   must read devnet and a real signature must open in the explorer (§8). If any of
   that is false, you are recording Mode B — say so in the take log, do not pretend.
   Never point the cluster at anything mainnet-ish: the app refuses and warns, and
   so do we.
8. **Reduce motion OFF** for the take (the dock, the packet, the split bar and the
   cast are the product). Then confirm once, with it ON, that the static fallback
   still tells the story.
9. **Seed the session state** — this is the part people forget, because it lives per
   tab: `sessionStorage` keys `fiapact.director`, `fiapact.levelup.<n>`, and the
   dock's expanded/corner memory. Clear them (`sessionStorage.clear()` in the
   console) right before the first take, or the hopper, the level-up dialog and the
   self-opening dock will have already fired.
10. **Warm every route once**, in this order: `/` → `/borrower` →
    `/borrower/catalog` → `/borrower/pact` → `/login` → `/funder` → `/supplier` →
    `/officer` → `/pact/<ref>/trail` → `/audit`. Note the reference: the pilot
    renders `Pact #<ref>`; copy the number the card shows and use that exact
    `<ref>`.
11. **Backup takes.** Record one 15 s clip of each on-chain-looking moment (beats
    5–8 and 12) in advance. Rate limits and a stalled validator are real; the backup
    is what saves the one take.
12. **Voiceover.** Record it separately, one file per beat, at ~2.5 words per
    second. Read each line against a stopwatch once. If a line overruns, cut a
    clause — never speed up.

---

## 5. Staging the two windows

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
`Pact #<ref>` badge and the `DATOS DE PRUEBA` badge, which is exactly why it can sit
next to the product without looking like a debug view. Window ~420×680, right half
of the frame. The dock's `Abrir en ventana aparte` opens the same page, but the
direct URL is deterministic — prefer it for a one-take.

Explorer tabs, pre-opened and **not** in the recorded frame: the pact account, the
order/custody account, the supplier account. See §8 for the exact link text.

**Timing budget.** Master **176 s (2:56)** inside a 180 s ceiling; short cut
**118 s (1:58)** inside 120 s. The headroom exists so a beat can breathe without
anyone speeding the read.

---

## 6. Master cut — 2:56 (≤ 3:00)

Legend — **Modo**: `B` = fixture today (labelled), `A` = needs the §8 gate.
**VO** is what the narrator says, in Venezuelan Spanish, `tú`, no shouting.

| # | In–out | s | Route / surface | Actions, exactly | VO (Venezuelan Spanish) | Proof on screen · mode · fallback |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 0:00–0:08 | 8 | Opening | **≤1.4 s intro motion** (wordmark + custody-rail packet) → settles into title card: wordmark `Fiapact`, tagline `El fiado que se paga solo.`, badge `PILOTO MVP · DEVNET · DATOS DE PRUEBA`. | «Esto es Fiapact: el fiado que se paga solo. Todo lo que vas a ver es un piloto con datos de prueba.» | Tagline + badge legible for the rest of the beat. B. Intro motion is spec-011-pending: if the motion is not built, record the static card for the full 8 s and log `intro: static fallback`. |
| 2 | 0:08–0:17 | 9 | Caption card | Three numbers fade in **with their source line**, last. | «En Venezuela, 87,3 % de los adultos tiene cuenta, pero solo 13,8 % llegó a pedir prestado a una institución formal. Y 25,6 % le pidió prestado a un familiar o a un amigo. Findex del Banco Mundial, 2024.» | `Findex 2024 · Venezuela` under the numbers. B. Only these three figures are ever spoken; the working-capital gap is **TBD** and never said. |
| 3 | 0:17–0:23 | 6 | `/` landing | Slow scroll just enough to show the role cards. No clicks. | «Cuatro papeles: quien compra, quien fondea, el proveedor y el oficial de cumplimiento. Cuatro pantallas, un solo rastro del dinero.» | Role cards with persona names. B. |
| 4 | 0:23–0:37 | 14 | `/borrower/catalog` | `Elegir este producto` on the phone-case listing → set `Cuántas unidades` to **40** (use `+`, or `Cabe en tu tope`) → total updates → open `¿Cómo funciona la custodia?`, hold 2 s → close → `Solicitar este pedido`. | «Carmen pide cuarenta forros a un proveedor verificado del catálogo. El dinero no va a sus manos: va a la custodia del programa hasta que ella confirme que la mercancía llegó bien. Y si el proveedor no despacha, el dinero vuelve a quien lo fondeó.» | h1 `Comprar para vender`; total `US$80,00` (40 × US$2,00, confirmed in `lib/chain/fixtures.ts`; if the seed changes, **stop and fix this line**); popover `¿Cómo funciona la custodia?`; footer "Los montos de esta pantalla son dólares digitales de prueba… Distribuidora Aurora es un proveedor ficticio del piloto." B. Fallback: the custody sentence is already in the subtitle — cut the popover, keep 14 s. |
| 5 | 0:37–0:48 | 11 | `/officer` (hopper: `Oficial`) | `1 · Confirmar términos` → `Revisar términos` → dialog → `Confirmar términos`. Let the result block land, then the toast. | «Las reglas proponen el nivel y el monto. Un oficial humano confirma los términos, y recién ahí el Pact queda listado. Ningún número lo inventa un modelo.» | Dialog chrome "Nada se aplica hasta que confirmes…"; toast `Términos confirmados por el comercio.`; in-page `Simulado`. B. Mode A shows the `confirm_terms` signature. Fallback: skip the dialog, show the toast and the terms row. |
| 6 | 0:48–1:04 | 16 | `/login` → `/funder` (hopper: `Luis`) | `/login`: `Correo del fondeador` + `Entrar` → `Ver los Pacts disponibles` → on `/funder`, `Fondear Pact por US$80,00` → sheet `Fondear este Pact` → read the notice 1.5 s → `Fondear Pact`. The dock opens itself on `PactFunded`. | «Luis entra con un correo. No hay billetera, no hay frase semilla. Fondea este Pact con dólares digitales de prueba, y el pedido queda en custodia esperando el despacho.» | `Acceso demo (simulado)`; sheet notice "El programa paga a Aurora, no a Carmen…"; toasts `Pact fondeado en dólares digitales de prueba.` and `Pedido en custodia, esperando el envío.`; dock lands on custody. B. Fallback: no dock → point at the pinned trail window, stage `En custodia`. |
| 7 | 1:04–1:16 | 12 | `/supplier` (hopper: `Aurora`) | Order card arrives (`Pagado y en custodia`) → tick `Confirmo que entrego …` → optional note → `Marcar enviado`. | «Aurora ve que el dinero ya está bloqueado antes de despachar. Marca el envío, y cobra cuando quien pidió confirme que llegó.» | `KYB verificado · simulado`; state moves to `Enviado`; toast `Distribuidora Aurora marcó el pedido como enviado.` B. |
| 8 | 1:16–1:39 | 23 | **HERO.** Left: `/borrower/pact` (hopper: `Carmen`). Right: pinned trail window | Scroll to `¿Llegó tu pedido?`, hold on `Confirma solo si revisaste la mercancía.` → `Llegó bien, es lo que pedí` → tick `Sí, revisé la mercancía y está como la pedí.` → submit. Watch the packet travel, the amounts swap, `Liberado` turn over. **Hold 1.5 s of silence.** | «Solo Carmen puede soltar el dinero, y solo después de revisar. Toca confirmar, y el programa le paga al proveedor. En ningún momento la plata pasó por sus manos.» | Release strip captions `Pagado al proveedor` (borrower) / `Liberado · pagado al proveedor` (ops); dock and trail window both move. B. The packet is the documented ≈1.2 s (vault pulse 0.4 s, travel 0.6 s, amounts settle at 700 ms); the code's observed sum is ≈0.8 s — hold on the settle, never on the docstring. Mode A adds the real release signature. Fallback: no animation → cut on the state change plus the trail window, keep the 1.5 s hold. |
| 9 | 1:39–1:52 | 13 | `/borrower/checkout` | Tab `Cobro con QR` → `Simular escaneo del cliente` → `Pago simulado` → `Cobrar y abonar a mi Pact`. | «Carmen vende treinta forros. Cada venta por QR se reparte en una sola operación: una parte abona sola el Pact, y el resto se queda con ella.» | Warning `Simulación de pantalla: este código no cobra nada de verdad.`; toast `Venta cobrada. Una parte ya se fue a devolver tu Pact.`; the split legend shows both sides. B. Fallback: no split bar → keep the scan + the toast. |
| 10 | 1:52–2:03 | 11 | `/borrower/checkout` | Tab **`Pago Móvil vía Coco`** → `Cobrar con Pago Móvil vía Coco (simulado)` → receipt `Cobro simulado del cliente` → **`Marcar como conciliado en el piloto`**. | «La mayoría de las ventas de aquí no son en dólares. Pago Móvil entra por Coco, y en el piloto la conciliación es manual y simulada: no se mueve un bolívar real.» | `Simulado en piloto · En proceso (no se movieron bolívares reales)` → `Conciliado en el piloto`; beneficiary masked. B, explicitly labelled. Fallback: stop at `En proceso` and say the reconciliation line anyway — it is the honest half. |
| 11 | 2:03–2:12 | 9 | `/borrower/daily-close` | Show `Hoy: <fecha>` and `Hora de Caracas` → scroll the checklist → `Cerrar el día`. If a `Tu línea está pausada.` fixture is loaded, show it 2 s here. | «Al cierre del día se abona la parte cobrada fuera del QR, con la fecha de Venezuela. Si no cierras, la línea se pausa. Ese es todo el control: cobras o no hay próximo Pact.» | `Resumen del día`, `Abona tu Pact` / `Se queda contigo`, `Cerrar el día`, `Tu línea está pausada.` B. |
| 12 | 2:12–2:30 | 18 | **LEVELS.** `/borrower` → `/borrower/pact` → `/audit` | **Primary (only if §4 step 6 says `levels: spec-011 live`):** `Tu camino de niveles` → Nivel 1 `US$100` → 2 `US$250` → 3 `US$500`, current level marked → profile analysis view, every input with its proof → `Verificar nivel` → `COINCIDE`. **Fallback (shipped trio):** `Tope por Pact` + `Valor de diseño del piloto.` → the inline `¡Subiste a Nivel 2!` notice → `/audit` `Verificar` → `NIVEL VERIFICADO`. | «Tu nivel no lo decide nadie a mano: lo sube el programa cuando devuelves a tiempo, y lo frena si te atrasas. Cada nivel abre un tope más grande — cien, doscientos cincuenta, quinientos dólares: valores de diseño del piloto. Y cualquiera puede recalcularlo.» | `Tope por Pact` + `Valor de diseño del piloto.`; `¡Subiste a Nivel 2!` + `Ahora puedes pedir hasta US$250,00 por Pact…`; `COINCIDE` + `NIVEL VERIFICADO`. B (fixture events; `/audit` says `fixture etiquetado`). Mode A: the same `Verificar` recomputed against devnet events. **Copy for the ladder rows, the analysis rows and `Verificar nivel` is TBD from spec 011 — never typed here.** Fallback: shipped trio above, and do not speak `Tu camino de niveles`. |
| 13 | 2:30–2:38 | 8 | `/borrower/restock` | `¿Por qué pidió esto?`, read the agent sentence, then `Apagar reposición automática` → confirm. | «Y el agente repone solo lo que vendió, con su propio dinero, dentro de sus topes. Un botón y no pide más.» | Fixture sentence `Vendiste 30 forros desde el último pedido; te quedan 10; pedí 30 a Distribuidora Aurora por US$60, dentro de tu tope diario.` Off copy `Reposición automática apagada. No se hará ningún pedido nuevo.` B. Fallback: drop the beat and give the 8 s to beat 12 (18 s → 26 s) — say the agent clause over the level proof. |
| 14 | 2:38–2:45 | 7 | `/audit` (hopper: `Auditoría`) | `Verificar en cadena` → pick the Pact → `Verificar` (the order-hash proof; skip if beat 12's fallback already used it on camera, and instead show the event timeline). | «Esta página no pide confianza: recalcula la huella del pedido y el nivel directo de los eventos, sin backend y sin indexador.» | `COINCIDE` + `LAS DOS PRUEBAS PASAN`. B (or A per §8). |
| 15 | 2:45–2:56 | 11 | Closing card | Wordmark, program address, repo URL, badge. Fade only. | «Fiapact. Devnet, datos de prueba, tres días de trabajo. Para producción hace falta un socio licenciado. La dirección del programa está en el README.» | Program id `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G` on screen. B. In Mode A the address is clickable to the devnet explorer. |

**Time check:** 8+9+6+14+11+16+12+23+13+11+9+18+8+7+11 = **176 s**.

Every beat must have one **Proof on screen** value. If a beat's claim has no proof
cell, the claim leaves the script.

---

## 7. Short cut — 1:58 (≤ 2:00)

Same recording, reassembled. It shows the three things a short cut must show: **the
Pact is named and purpose-bound, the money never touches her hands, and her own
income pays it back — then a judge can recompute the level.** The rail on screen is
`Pago Móvil vía Coco`, simulated, and the voiceover says so.

| Cut # | In–out | s | Source beat | Change from the master |
| --- | --- | --- | --- | --- |
| 1 | 0:00–0:06 | 6 | 1 | Same ≤1.4 s intro motion (or the static fallback), VO trimmed: name + "datos de prueba" inside 6 s. |
| 2 | 0:06–0:13 | 7 | 2 | Same three figures, same source line. |
| 3 | 0:13–0:26 | 13 | 4 | Keep the custody popover and `Solicitar este pedido`; 40 is pre-set, no quantity fiddling. |
| 4 | 0:26–0:33 | 7 | 5 | `Revisar términos` → `Confirmar términos`, toast only. |
| 5 | 0:33–0:51 | 18 | 6 | Extended: `Acceso demo (simulado)` login is visible, then funding + the dock opening. This is the "no wallet" moment; give it room. |
| 6 | 0:51–0:59 | 8 | 7 | `Marcar enviado`. |
| 7 | 0:59–1:19 | 20 | 8 | **Keep the 1.5 s hold.** The hero shot is not negotiable in either cut. |
| 8 | 1:19–1:30 | 11 | 9 | QR scan + split + repayment toast. |
| 9 | 1:30–1:37 | 7 | 10 | Coco Pago Móvil tab, CTA, `Marcar como conciliado en el piloto`. Both labels visible in one breath. |
| 10 | 1:37–1:51 | 14 | 12 | Compressed levels: `Tope por Pact` + `Valor de diseño del piloto.` → level-up notice → `Verificar` → `NIVEL VERIFICADO`. Primary column only if `levels: spec-011 live`; then it is the ladder + `Verificar nivel`. |
| 11 | 1:51–1:58 | 7 | 15 | Shortened closing: devnet, test data, licensed partner, address in the README. |

**Time check:** 6+7+13+7+18+8+20+11+7+14+7 = **118 s**.

Dropped on purpose: beat 3 (role overview — the short cut names the roles in the VO),
beat 11 (daily close, at most a clause), beat 13 (restock agent), beat 14 (the
order-hash proof, absorbed by the level proof in cut 10).

---

## 8. Live devnet proof shots — the gate, and the fallback

Mode A is a **conditional**, not a plan. It opens only when all four are true:

1. The release lane has finished and devnet has been seeded (program upgraded, demo
   accounts created, orders and sales in the states the beats need).
2. `NEXT_PUBLIC_FIAPACT_MODE=live` and `NEXT_PUBLIC_SOLANA_CLUSTER=devnet` on the
   recording machine, with the RPC reachable.
3. **A real signature has been opened in the explorer by the operator, before
   rolling**, and the explorer showed the right cluster and the right account.
4. The `/audit` meta reads devnet, not `localhost`.

If any of the four is false, the take is **Mode B** and §9 applies. No exceptions, no
"it'll be live by the time we edit".

What Mode A changes, exactly:

| Beat | Fixture proof (Mode B) | Live proof (Mode A) |
| --- | --- | --- |
| 5 | toast `Términos confirmados…` + `Simulado` block | `Ver prueba` in the toast → `confirm_terms` signature in the explorer |
| 6 | dock lands on custody, trail stage `En custodia` | `fund_pact` signature; the vault balance read from the cluster |
| 8 | release strip + amounts swap, `Simulado` | the release signature; the payee settlement visible in the explorer |
| 9 | `Venta cobrada…` toast | `repay_split` signature |
| 12 | `NIVEL VERIFICADO` over fixture events | the same recomputation against **devnet events** (`Verificar nivel` → `COINCIDE` once spec 011 lands) |
| 14 | `COINCIDE` + `LAS DOS PRUEBAS PASAN` over fixture events | the same over devnet events |

Explorer link text that exists today, and where:

| Surface | Link text |
| --- | --- |
| `/supplier` order card | `Ver la cuenta del pedido en el explorador` |
| `/supplier` supplier account | `Ver la cuenta del proveedor en el explorador` |
| `/funder` card | `Abrir en el explorador` |
| `/audit` supplier block | `abrir en el explorador` |
| `/audit` event timeline | `Abrir firma XXXX…` |
| `/audit` ledger | `firma XXXX…` |
| `/pact/<ref>` trail leg | `comprobante en el explorador` |
| Ops toasts with a signature | `Ver prueba` |

Two honest limits of those links: they are built as
`explorer.solana.com/{tx|address}/…?cluster=devnet`, and on **localnet** they use
`?cluster=custom&customUrl=…`, so they only resolve while the local validator is
running — the audit page says so on screen. And in Mode B an address link still
points at a fixture reference: **never open one on camera in Mode B.**

---

## 9. If devnet is not available

Decide **before** rolling, not mid-take.

**Mode B (fixture) is a complete take.** Every claim stays true because every screen
carries its own label. Change exactly three things:

1. VO: replace "en cadena" / "on-chain" with **"en el piloto, sobre datos de
   prueba"**. Both scripts above are already written that way.
2. Proof shots: no explorer signatures. The proof is the product's own label —
   `Simulado`, `DATOS DE PRUEBA`, `fixture etiquetado`, and the trail window.
3. Beat 15: the program id is **"la dirección del programa en devnet"**, and the
   video claims nothing about that cluster beyond the label.

**If even fixture misbehaves** (build broken, a route 500s):

- Fall back to the **backup takes** from pre-flight step 11 and assemble; keep the
  card beats live.
- Never fake a screen: no mocked screenshot, no composited explorer, no edited
  amount. If it cannot be recorded, it leaves the script and the VO is re-read.
- Never re-shoot against mainnet to "look real".

---

## 10. One-take recovery moves

Console open in a **third** window, out of frame, `sessionStorage.clear()` ready.
Every note below is a real behaviour of this app, not a guess.

| Symptom | What is really happening | Move |
| --- | --- | --- |
| Hopper is missing on `/borrower/pact` | The hopper is only mounted in the ops shell, never in the borrower layout | Navigate to any ops route with `?director=1` first, then the pill survives the navigation |
| Hopper appears in a shot meant to look like pure product | It is a presenter aid | Append `?director=0` to clear it |
| Intro motion is missing or overruns | It is spec-011 work, not shipped | Cut to the static card, log `intro: static fallback`, do not improvise motion |
| `Tu camino de niveles` / `Verificar nivel` are not there | Not built | Record the shipped trio, log `levels: shipped trio fallback`, and do not speak those two strings |
| A level cap on screen disagrees with the script | The ladder is a design value and the seed decides | The screen wins: say "valor de diseño del piloto" and read the number that is on screen |
| A toast covers the dock | Max 3 visible, newest first, auto-dismiss 5 s (8 s for warnings), paused while hovered | Do not hover; press `Esc` to dismiss the newest, or wait 5 s. Never click `×` on camera |
| `Fondear Pact` already ran and the dock did not open | The dock self-opens **once per session** on the first `PactFunded` | `sessionStorage.clear()`, reload, re-run the beat, or click the collapsed pill |
| Level-up dialog did not appear in beat 12 | It fires **once per session per level** (`fiapact.levelup.<n>`) | `sessionStorage.clear()` + reload `/borrower`; this is why pre-flight step 9 clears storage |
| Stepper still says `Enviado` after confirming delivery | The confirm action sets local state only; it does not re-read the chain, so nothing advances in Mode B | **Do not click twice.** The beat's motion is the release strip + the toast. If the shot needs `Liberado`, use the pinned trail window, or reload and record the state you can actually get |
| Trail popup did not open | Pop-up blocked | Allow pop-ups for `localhost:3000` before the take; or open `/pact/<ref>/trail` as a plain URL |
| Explorer link opens a dead page | Localnet explorer links only work with `solana-test-validator` running | Pre-open them in a background tab during pre-flight; if they are dead they do not enter the frame — say "datos de prueba" instead |
| `Marcar enviado` looks disabled | It requires the dispatch checkbox | Tick `Confirmo que entrego …` first; that click is part of the beat |
| Officer page shows `No hay disputas abiertas.` | Clean fixture run, by design | Do not narrate a dispute. Cut the section from the shot |
| `Verificar` returns `NO COINCIDE` | Something in the fixture or the cluster does not match the recorded hash | **Stop the take.** That is the product telling the truth; never edit it out, never scroll past it |
| A number on screen disagrees with the script | You are looking at a re-seeded fixture | **Stop the take.** The script loses, the screen wins: fix the line in §6 and re-read the VO |
| Jargon appears in a borrower shot | `check:copy` was not green | Stop, run `pnpm --filter @fiapact/web check:copy`, fix, restart the take |

Mid-take rule: **one reset is cheaper than one lie.** If a beat cannot be saved in
≤ 5 s, stop, `sessionStorage.clear()`, reload the route, re-enter that beat only —
beats are recorded per section precisely so a mistake costs seconds.

---

## 11. What the voiceover must never say

- "garantizado", "sin riesgo", "rendimiento", "inversionistas", "retornos".
- "banco", "financiera" — we are neither (`docs/compliance.md` §10).
- "en cadena" / "on-chain" in Mode B. In Mode A only when a signature is on screen.
- Any price, cap, or market figure that is not on the screen or in a cited source.
  The working-capital gap for Venezuela is **TBD**: never spoken.
- A level cap without "valor de diseño del piloto" when the on-screen caption is not
  in frame.
- `Tu camino de niveles` or `Verificar nivel` while they are unbuilt.
- "crédito personal", "préstamo de consumo" for Andreína — she gets a Pact with a
  concrete purpose, paid to the school.
- "somos cumplidores" / "cumplimos la norma". The honest version: the pilot
  minimises data and screens before funding; production needs a licensed partner.
- **Any competitor's name, and the name of the product whose progressive-level idea
  inspired this one.** Also no rail, scraper or voice vendor that is not integrated
  and visible on screen. If a viewer could think we claim a partnership, the
  sentence is cut.
- And never: a number the screen does not show. If the total on `/borrower/catalog`
  is not `US$80,00` on the day, the VO changes — the script does not.

---

## 12. What changed, and why

| Change | Why |
| --- | --- |
| The short cut no longer depends on a third-party rail | That rail is **not integrated**. The short cut rides the rail that exists in the product: `Pago Móvil vía Coco`, simulated and labelled |
| Voiceover language: English → **Venezuelan Spanish** | The audience: the borrowers in the product are Spanish-first, and burned English captions over Spanish UI were only ever a workaround |
| Levels get their own 18 s beat, driven by spec 011 | Levels are the differentiator, and a cap without a runnable proof is a number nobody can check. The beat always ends on a recomputation (`Verificar`) |
| Level caps are spoken as **design values** | They are. `/borrower` already says `Valor de diseño del piloto.`; the script now points at that caption instead of letting a figure float |
| Opening shot: wordmark + custody-rail packet, ≤1.4 s | The film now opens on the same packet the hero shot proves, and the budget is small enough that it cannot become filler |
| Fixed device strings (`Revisar términos`, `Marcar como conciliado en el piloto`, `Tope por Pact`) | The old table described intent ("officer confirms"); a one-take needs the literal string on the button |
| Added the simulated inventory, the designed-vs-built section, the Mode A gate, and the recovery table | They were the ways the previous version could have produced a false claim or a lost take |
| Master re-timed to 2:56 with a proofs column per beat | Same ceiling, room for levels, and no claim without a mapped proof |

---

## 13. Take log (fill one per recording)

```
date/time (America/Caracas):
operator:
git rev-parse HEAD:
mode (A devnet live / B fixture):
cluster + rpc on screen:
pact ref used:
take file(s):
intro: spec-011 motion | static fallback
levels: spec-011 live | shipped trio fallback
beats that used a fallback:
explorer signature opened and verified before rolling (Mode A): yes | n/a
lines re-read against the screen (numbers):
```

Recorded, checked against §2 and §11, then — and only then — approved for
submission. Submission itself is Rafael's call, not the operator's.
