# Storyboard v2 — frame board for the Fiapact demo

Companion to `docs/demo-script.md` (the operator runbook: truth, pre-flight,
recovery, take log). **This file answers "what is in frame"; the runbook answers
"what is true and what do I click".** Same beat numbers, same timings, locked by
§8 — if one changes, both change in the same commit.

Master **2:51** (≤ 3:00, 16 beats). Short cut **1:58** (≤ 2:00, 12 cuts). One
recording, two assemblies.

Levels, verifier and intro material comes from **`specs/011-wow-moment.md`**
(commit `13e8de0`, status **design spec, not implemented**). Every string quoted
from it is accepted copy. Whether the pixels exist on the recording machine is
decided in `docs/demo-script.md` §4 steps 5–7 — not assumed here.

> `specs/011` §10.1 is authoritative for placement and for the 2:51 master. It
> numbers its beats against an earlier board (1, 9, 12), so the mapping is stated
> here rather than silently renumbered. Nothing in §10.1 is dropped:
>
> | Spec 011 §10.1 | Content it asks for | This board |
> | --- | --- | --- |
> | Beat 1, 0:00–0:08 | Landing `/` opened with `?intro=1`; the 1.35 s intro opens the film, then settles on the hero | beat **1** |
> | Beat 9, 1:49–2:06 | After the QR split **and the daily close**: `¡Subiste a Nivel 2!` + `Tu camino de niveles` | beats **9, 10, 11, 12** (the ladder is its own beat) |
> | Beat 12, 2:24–2:43 | `/profile#verificar-nivel`: pan the inputs, `Verificar nivel directo en devnet`, green `COINCIDE · NIVEL VERIFICADO`, then 2 s `Simular cierre atrasado` → `NO COINCIDE` | beat **13**, 19 s |
> | Short cut | Keep the beat-1 intro **and** a 10 s verifier click immediately before the closing card | cuts **1** and **11** |
>
> Runtime follows §10.1 exactly: master **2:51**, inside the 3:00 ceiling. The one
> deliberate deviation is the voiceover: §10.1 carries English lines written against
> the previous board; this lane delivers Venezuelan Spanish (§12 of the runbook).
> The on-screen copy is used verbatim.

---

## 1. Canon

1. Every claim in the voiceover is followed within ~2 s by its proof: a toast with
   `Ver prueba`, an explorer link, a recomputed verdict, or the product's own badge.
   On borrower screens a proof never appears as a wallet, a hash or the word
   "blockchain".
1b. **Two badges, two jobs.** `Devnet` goes on anything read or written on the real
   cluster (a transaction, a decoded event, a decoded account, an explorer proof).
   `Piloto` goes on everything that is not live: fixture results, the Coco Pago
   Móvil rail, KYC/KYB and screening, the restock agent, Andreína.
   **`Simulado` and `Datos de prueba` do not render any more**, and the narrator does
   not say them either. `dólares digitales de prueba` stays — it describes the
   money, not the provenance. The rename map lives in `docs/demo-script.md` §0.
2. Say **"piloto"** inside the first 8 s.
3. Only sourced figures are spoken: Findex 2024 (87,3 % / 13,8 % / 25,6 %, and
   optionally 62,1 % who asked for a loan) and ENCOVI 2024 (41,2 % own account).
   The working-capital gap is **TBD** and is never spoken.
4. Level caps are **design values** — the `(valor de diseño)` caption is in frame,
   or the narrator says it. `Niveles 4 y 5` are **TBD**; no fourth cap is implied.
5. Any motion that is designed but not shipped is recorded as the static fallback.
   Never hand-animate a product moment the product does not have.
6. No competitor name, and no name of the product whose progressive-level idea
   inspired the ladder. Not in VO, not in a caption, not in a lower third.
7. Personas are fictional pilot personas on pilot data — said once, and present on
   screen in the product's own labels.

---

## 2. Frame map

| Zone | Size | Content |
| --- | --- | --- |
| Left | ~55 % of a 1920×1080 canvas (≈1060×720 window) | The product, driven by `?director=1` + the role hopper |
| Right | ~33 %, window ≈420×680 | The pinned money trail, `http://localhost:3000/pact/<ref>/trail` — no chrome, read-only, `Pact #<ref>` + `PILOTO` badges only |
| Bottom-left, inset | ~26 % | Face-cam during beats 1, 2, 16 only |
| Off-frame | — | Console (session reset), explorer tabs, second browser window |

Browser zoom 105–110 %, bookmarks bar hidden, notifications off, **pop-ups allowed
for `localhost:3000`** (the trail window depends on it). Beat 1 needs `/` opened
with `?intro=1` so the intro replays on camera.

---

## 3. Motion vocabulary — what actually moves

Only these, and only with the durations the code or the spec actually state.

| Element | Motion | Duration / behaviour | Reduced motion |
| --- | --- | --- | --- |
| **Intro (`/` only, spec 011)** | Flat veil; 1 px rail draws (`pathLength` 0→1); brass packet travels 4 stops `Fondeado`→`En custodia`→`Proveedor`→`Pagado`; stop 4 turns green; wordmark `Fiapact` + tagline settle (`y: 8px→0`); veil fades | **1,350 ms total.** 0–120 rail draws · 120–780 packet (stops at 120/340/560/780) · 760–920 wordmark+tagline · 1,040–1,120 hold · 1,120–1,350 exit. Once per session (`fiapact.intro.seen`); replay `?intro=1`; `Saltar` and any key dismiss ≈150 ms | **Renders `null`** — no intro at all (also `DYNAMIC=off`). The frame is the plain page |
| **Level-up micro-motion (spec 011 §5.3, optional)** | Connector between rungs draws, destination dot settles green, `AnimatedAmount` counts the cap | **760 ms total.** 0–440 connector (`pathLength`) · 440–760 dot + count `US$100,00 → US$250,00` | Final state, no motion |
| Toast | enter opacity + y | 0.28 s; max **3** visible, newest first; auto-dismiss **5 s** (warnings **8 s**); paused on hover/focus; `Esc` closes newest | No travel |
| Money-trail dock | Pill → expanded card; corner memory in `sessionStorage`; self-opens **once per session** on the first `PactFunded` | opens on the event, no timer | Drag disabled |
| Release strip (hero) | Vault pulse `scale [1, 1.02, 1]` **0.4 s** → packet **0.6 s** (delay 0.1) → amounts swap at **700 ms** → `Liberado` | docstring ≈1.2 s, code sums ≈0.8 s: **hold on the settle** | Static packet, final amounts |
| Stepper | Current stop marked `· aquí estás` | state change only | Same |
| Split bar / counted amounts | Segments scale or count up | **TBD from spec 009** — no beat waits for it | Final values |
| Level-up notice | Dialog opens, inline notice appears | **once per session per level** (`fiapact.levelup.<n>`) | Same |
| Audit / verifier report | Busy → result; verdict pill | final state appears | Final only |

**Rule:** if a movement is not in this table with a number, the beat does not wait
for it.

---

## 4. Burned captions

| Caption | Where | Why |
| --- | --- | --- |
| `Findex 2024 · Venezuela` + the figures | Beat 2 (both cuts) | Sourced numbers must survive a pause |
| `Devnet` / `Piloto` | Wherever the product's own badge is small — especially beat 13, which can be either | A muted, skimmed frame must still say which one it is |
| `PILOTO MVP · DEVNET` | Ops shell, whenever it is in frame | The banner says which cluster; the contextual badge says whether the number is live |
| `valores de diseño del piloto` with the caps | Beat 12 | Stops a design value reading as a promise |
| `Niveles 4 y 5: por definir (TBD)` | Beat 12 | The plateau exists; hiding it invents a cap |
| `Personas y comercios ficticios del piloto` | Beats 1 and 16 | Legal hygiene |
| Program id | Beat 16 | Verifiability |

Spanish in frame, Spanish captions (the VO is Venezuelan Spanish — the old
English/Spanish split is gone). No caption paraphrases a number; captions are lifted
from the screen or the source.

---

## 5. Board — master 2:51, 16 beats

`L` = left window, `R` = right window. Timings are identical to
`docs/demo-script.md` §6, which is the lock.

| # | In–out | Frame | Motion | Cursor / puppetry | Claim → proof |
| --- | --- | --- | --- | --- | --- |
| 1 | 0:00–0:08 | `/?intro=1`: 1,350 ms intro overlay → it unmounts onto the landing hero (wordmark `Fiapact`, `El fiado que se paga solo.`, badge `PILOTO MVP · DEVNET · PILOTO`) | 1,350 ms intro over the already-painted page (or a static card if unbuilt) | None on screen | — |
| 2 | 0:08–0:16 | Full-bleed caption card | Numbers fade in, source line last | None | source line on screen |
| 3 | 0:16–0:21 | L: `/` landing role cards | Slow scroll | None | — |
| 4 | 0:21–0:33 | L: `/borrower/catalog` + order panel + custody popover | Total updates on quantity; popover open/close | Pick product, `+` to 40, open popover, close, `Solicitar este pedido` | footer disclosure: montos de prueba, proveedor ficticio |
| 5 | 0:33–0:43 | L: `/officer`, `1 · Confirmar términos` | Dialog open/close | `Revisar términos` → `Confirmar términos` | toast `Términos confirmados por el comercio.` (+ `Ver prueba` in Mode A) |
| 6 | 0:43–0:56 | L: `/login` → `/funder` → fund sheet. R: appears when the dock opens | Dock opens on `PactFunded`, lands on `En custodia` | `Entrar` → `Ver los Pacts disponibles` → `Fondear Pact por US$80,00` → `Fondear Pact` | two toasts + dock + `En custodia` in R |
| 7 | 0:56–1:07 | L: `/supplier` order card | Pill → `Enviado` | Tick `Confirmo que entrego …` → `Marcar enviado` | toast `Distribuidora Aurora marcó el pedido como enviado.` |
| 8 | 1:07–1:27 | **HERO.** L: `/borrower/pact` on `¿Llegó tu pedido?`. R: trail | Pulse → packet → swap → `Liberado`; both windows move | Hold on `Confirma solo si revisaste la mercancía.` → `Llegó bien, es lo que pedí` → tick → submit. **No cursor movement during the 1.5 s hold** | `Pagado al proveedor` / `Liberado · pagado al proveedor`; Mode A adds the signature |
| 9 | 1:27–1:38 | L: `/borrower/checkout`, QR tab | Scan line, then split | `Simular escaneo del cliente` → `Cobrar y abonar a mi Pact` | `este código no cobra nada de verdad.`; repayment toast |
| 10 | 1:38–1:48 | L: same route, `Pago Móvil vía Coco` | Pill `En proceso (piloto)` → `Conciliado en el piloto` | CTA → receipt → `Marcar como conciliado en el piloto` | both pilot badges, `no se movieron bolívares reales` |
| 11 | 1:48–1:56 | L: `/borrower/daily-close` | None | Scroll checklist → `Cerrar el día` | `Hora de Caracas`, `Abona tu Pact` / `Se queda contigo` |
| 12 | 1:56–2:07 | **LADDER.** L: `/borrower`, Carmen's tab, `Tu camino de niveles` | Optional 760 ms level-up micro-motion on the rung that changed | Scroll the rungs, stop on the counters, then `Cómo subes` | `(valor de diseño)` per rung · counters · `Niveles 4 y 5 · Tope por definir (TBD)` · pilot disclosure |
| 13 | 2:07–2:26 | **WOW.** L: `/profile#verificar-nivel` | Report lands; simulator flips the chip red | Pan `Entradas que deciden el nivel` (two proof links visible) → `Verificar nivel directo en devnet` → 2 s `Simular cierre atrasado` → `NO COINCIDE` → `Restaurar estado real` | `COINCIDE · NIVEL VERIFICADO` + `DEVNET EN VIVO · DIRECTO DESDE TU NAVEGADOR`; `PILOTO · SOLO EN TU NAVEGADOR · NO MODIFICA LA CADENA`; `Nota de transparencia` (DayClosed) in frame |
| 14 | 2:26–2:33 | L: `/borrower/restock` | Popover opens | `¿Por qué pidió esto?` → `Apagar reposición automática` → confirm | agent sentence + `Reposición automática apagada…` |
| 15 | 2:33–2:40 | L: `/audit`, `Verificar en cadena` | Report lands | Pick the Pact → `Verificar` (or the event timeline if beat 13 used the verifier) | `COINCIDE` + `LAS DOS PRUEBAS PASAN` |
| 16 | 2:40–2:51 | Full-bleed closing: wordmark, program id, repo URL | Fade only | None | program id `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G` |

A beat without a proof column value does not exist. That column is why the board is
trusted.

---

## 6. Board — short cut 1:58, 12 cuts

| Cut # | In–out | Source | Frame difference |
| --- | --- | --- | --- |
| 1 | 0:00–0:06 | 1 | Intro for the full 1,350 ms (or static); `piloto` inside 6 s |
| 2 | 0:06–0:13 | 2 | Same figures, same source line |
| 3 | 0:13–0:24 | 4 | Popover + `Solicitar este pedido`; 40 pre-set, no `+` clicking |
| 4 | 0:24–0:30 | 5 | Toast only, no dialog |
| 5 | 0:30–0:47 | 6 | `Acceso demo (piloto)` in frame; funding + dock |
| 6 | 0:47–0:54 | 7 | `Marcar enviado` |
| 7 | 0:54–1:14 | 8 | Same hero, same 1.5 s hold. Not negotiable |
| 8 | 1:14–1:25 | 9 | QR + split |
| 9 | 1:25–1:31 | 10 | Coco tab, both labels in one breath |
| 10 | 1:31–1:37 | 12 | Ladder, three rungs + the `TBD` row |
| 11 | 1:37–1:47 | 13 | `Verificar nivel directo en devnet` → `COINCIDE · NIVEL VERIFICADO` + the live badge; optional 2 s `NO COINCIDE` if the cut allows |
| 12 | 1:47–1:58 | 16 | Shortened closing |

Dropped: 3, 11, 14, 15.

---

## 7. The spec-011 boards (designed, not shipped)

### 7a. Intro — millisecond chart

```
0 – 120 ms      veil (#0a0a0a) + 1 px rail draws (pathLength 0 → 1)
120 – 780 ms    brass packet 10×4 px travels x: 0 → 296
                stops: Fondeado 120 · En custodia 340 · Proveedor 560 · Pagado 780
                each label fades 0.35 → 1 as the packet passes
760 – 920 ms    stop 4 turns green (var(--state-ok)); wordmark Fiapact
                opacity 0 → 1, y: 8px → 0; tagline El fiado que se paga solo. +80 ms
1,040 – 1,120   hold (80 ms still beat: the eye reads Fiapact + Pagado)
1,120 – 1,350   veil fades 1 → 0 (230 ms); pointer-events none at 1,120
                unmount at 1,350; writes fiapact.intro.seen = "1"
```

Only `transform`, `opacity` and SVG `pathLength`. No glow, no gradient, no blur, no
`box-shadow`, no SVG logo mark. `Saltar` is always visible. `prefers-reduced-motion`
or `DYNAMIC=off` → **renders nothing**. Mounted on `/` only, **never** on
`/borrower/**`.

**Board fallback:** static title card for the whole of beat 1. The intro is the
first thing spec 011 says to cut, and a hand-made one is a claim.

### 7b. Ladder — `Tu camino de niveles` (Carmen's tab only)

Frame: title + pill `Nivel {level} · Tope {monto}` + tag `Valores de diseño`; four
rungs; then the counters; then the three rules; then the pilot disclosure.

| Rung | Frame text |
| --- | --- |
| 1 | `Nivel 1 · Tope US$100 · Inicio verificado (valor de diseño)` |
| 2 | `Nivel 2 · Tope US$250 · Al completar un Pact a tiempo con entrega confirmada (valor de diseño)` |
| 3 | `Nivel 3 · Tope US$500 · Historial constante sin atrasos ni disputas perdidas (valor de diseño)` |
| 4–5 | `Niveles 4 y 5 · Tope por definir (TBD) · En este piloto repite US$500; condiciones adicionales por definir.` |

Completed rungs: check in `--state-ok` (green as a *state*, never as decoration).
Active rung: `--signal` (brass) border. Future rungs: muted neutral. `frozen` →
`Pausado por cierre pendiente`; `locked` → `Línea bloqueada`.

Counters: `Pacts pagados completos` · `Pagos a tiempo` · `Entregas confirmadas` ·
`Cierres atrasados` (amber if > 0) · `Disputas perdidas` (red if > 0).

Rules: `Cómo subes: …` · `Qué te frena: …` · `Qué te baja: …` (full copy in
`docs/demo-script.md` §3a).

### 7c. Verifier — `/profile#verificar-nivel`

Frame top to bottom: `Análisis de perfil y nivel` + subtitle → `Entradas que deciden
el nivel` (a row per factor: label, value, effect, proof link) → `Escala de topes en
Config.level_limits` (six slots, active row highlighted) → `Verificar nivel directo
en devnet` with the RPC field and the profile selector → verdict pills → source
badge → `Simulador de reglas` → `Copiar comando curl (sin nuestra web)`.

Two frames matter for the cut:

1. **The green one:** `COINCIDE · NIVEL VERIFICADO` and
   `DEVNET EN VIVO · DIRECTO DESDE TU NAVEGADOR`, with the `Nota de transparencia`
   about `DayClosed` visible.
2. **The red one:** after `Simular cierre atrasado`, the chip flips to
   `NO COINCIDE` under `PILOTO · SOLO EN TU NAVEGADOR · NO MODIFICA LA CADENA`.
   **This frame is the reason a judge believes the green one.** If the cut has room
   for only one, it is still not enough — take 2 s from the pan.

If the verifier runs on the labelled snapshot, the badge reads
`PILOTO` and that is the frame that ships.

---

## 8. Consistency lock — values that must match between the two files

| Value | Master | Short cut |
| --- | --- | --- |
| Total runtime | 171 s (2:51) | 118 s (1:58) |
| Beat / cut count | 16 | 12 |
| Hero hold | 1.5 s | 1.5 s |
| Intro budget | 1,350 ms (≤ 1.4 s) | 1,350 ms |
| Label vocabulary | `Devnet` / `Piloto` only; never `Simulado` or `Datos de prueba` | same |
| Catalog total | `US$80,00` (40 × US$2,00) | same |
| Funding amount | `Fondear Pact por US$80,00` | same |
| Ladder caps on screen | `US$100` / `US$250` / `US$500` / `4–5 TBD` | same |
| Verifier CTA | `Verificar nivel directo en devnet` | same |
| Verifier verdicts shown | `COINCIDE · NIVEL VERIFICADO` **and** `NO COINCIDE` | `COINCIDE · NIVEL VERIFICADO` (+ `NO COINCIDE` if time) |
| Level-up micro-motion | 760 ms | not used |

Change any of these in one file only and the other is wrong. That is what §8 is for.

---

## 9. Mode A / Mode B — the visual difference

| | Mode B (fixture) | Mode A (devnet live) |
| --- | --- | --- |
| Badges | banner `PILOTO MVP · LOCALNET`; contextual `Piloto` on every number and result | banner `PILOTO MVP · DEVNET`; contextual `Devnet` on anything read from the cluster, `Piloto` on everything else |
| Toasts | no `Ver prueba` | `Ver prueba` → explorer signature |
| Explorer | tabs stay off-frame; **never opened on camera** | pre-opened tabs are the proof shots |
| `/audit` meta | `localhost @ …` | devnet RPC |
| **Beat 13** | independent: browser-direct devnet, or `PILOTO` if it fell back | same — the verifier does not depend on `MODE` |

The last row is the one people get wrong on camera. The verifier can be genuinely
live while the rest of the app is fixture, and the video says exactly that: the
verifier queries devnet from the browser, the surrounding screens are pilot data.
Never let one green badge imply the whole app is live.

Mode A opens only when the release lane has seeded devnet **and** a real signature
has been opened and verified before rolling. Gate: `docs/demo-script.md` §8.

---

## 10. Unknowns to settle before the take

- Whether P2/P3/P4 of spec 011 landed: decides beats 12 and 13's primary column and
  whether the intro exists at all. Its own cut order is micro-motion → intro → curl
  → simulator → Proof 3.
- Whether the recording machine reaches `api.devnet.solana.com` without a 429
  (decides whether beat 13 ships the live badge or the `SIMULADO` one).
- The exact motion durations for the split bar and counted amounts (spec 009) —
  until verified, no beat waits for them.
- Final program id and repo URL for beat 16 (confirm the README line on the day).
