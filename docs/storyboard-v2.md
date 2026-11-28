# Storyboard v2 — frame board for the Fiapact demo

Companion to `docs/demo-script.md` (the operator runbook: truth, pre-flight,
recovery, take log). **This file answers "what is in frame"; the runbook answers
"what is true and what do I click".** Same beat numbers, same timings, locked by
§8 — if one changes, both change in the same commit.

Master **2:56** (≤ 3:00). Short cut **1:58** (≤ 2:00). One recording, two
assemblies. Fixture/simulated surfaces are named per beat; nothing here overrides
the runbook's honesty rules (§2, §11 there).

---

## 1. Canon

1. Every claim in the voiceover is followed within ~2 s by its proof: a toast with
   `Ver prueba`, or the explorer tab, or the product's own `Simulado` /
   `DATOS DE PRUEBA` label. On borrower screens a proof never appears as a wallet,
   a hash or the word "blockchain".
2. Say **"datos de prueba"** inside the first 8 s.
3. Only sourced figures are spoken: Findex 2024 (87,3 % / 13,8 % / 25,6 %). The
   working-capital gap is **TBD** and is never spoken.
4. Level caps are **design values** — spoken as such, or the on-screen caption
   `Valor de diseño del piloto.` is in frame.
5. Any motion that is designed but not shipped is recorded as the static fallback.
   Never hand-animate a product moment the product does not have.
6. No competitor name, and no name of the product whose progressive-level idea
   inspired the ladder. Not in VO, not in a caption, not in a lower third.
7. Personas are fictional pilot personas on test data — said out loud once, and
   present on screen in the product's own labels.

---

## 2. Frame map

| Zone | Size | Content |
| --- | --- | --- |
| Left | ~55 % of a 1920×1080 canvas (≈1060×720 effective window) | The product window, driven by `?director=1` + the role hopper |
| Right | ~33 %, window ≈420×680 | The pinned money trail, `http://localhost:3000/pact/<ref>/trail` — no chrome, read-only, `Pact #<ref>` + `DATOS DE PRUEBA` badges only |
| Bottom-left, inset | ~26 % | Kamera: optional face-cam during beats 1, 2, 15 only |
| Off-frame | — | Console (session reset), explorer tabs, second browser window |

Browser zoom 105–110 %, bookmarks bar hidden, notifications off, pop-ups allowed
for `localhost:3000`. Pop-ups matter: the dock's `Abrir en ventana aparte` is
blocked otherwise, and the trail window is half of the hero shot.

---

## 3. Motion vocabulary — what actually moves

Only these, and only with the durations the code has. Anything else is TBD.

| Element | Motion | Duration / behaviour | Reduced motion |
| --- | --- | --- | --- |
| Intro (spec 011, unbuilt) | Wordmark resolves, then one packet travels the custody rail | **≤ 1.4 s total**, one pass | Cut to end state (required) |
| Toast | enter opacity + y | 0.28 s; max **3** visible, newest first; auto-dismiss **5 s** (warnings **8 s**); paused on hover/focus; `Esc` closes newest | No travel, appear/disappear |
| Money-trail dock | Collapsed pill → expanded card; corner memory in `sessionStorage`; self-opens **once per session** on the first `PactFunded` | opens on the event, no timer | Drag disabled, no corner snapping |
| Release strip (hero) | Vault pulse `scale [1, 1.02, 1]` **0.4 s** → packet travels **0.6 s** (delay 0.1) → amounts swap at **700 ms** → `Liberado` turns over | docstring says ≈1.2 s, code sums ≈0.8 s: **hold on the settle** | Static packet, final amounts, no travel |
| Stepper | Current stop marked `· aquí estás` | state change only | Same |
| Split bar / amounts | Segments scale or count up | TBD from spec 009 — do not describe a duration that is not verified | Final values, no count |
| Level-up notice | Dialog opens, inline notice appears | **once per session per level** (`fiapact.levelup.<n>`) | Same |
| Audit verify | `Verificar` → busy → report | final state appears; no stagger under reduced motion | Final only |

**Rule:** if a movement is not in this table, the beat does not wait for it. A
recording that waits for an unverified animation stalls the take.

---

## 4. Burned captions

| Caption | Where | Why |
| --- | --- | --- |
| `Findex 2024 · Venezuela` + the three numbers | Beats 2 and 7 (short cut) | Sourced figures must be readable when paused |
| `DATOS DE PRUEBA` / `SIMULADO` | Wherever the product's own label is small | A judge skimming a muted frame must still see it |
| The level caps with `valores de diseño del piloto` | Beat 12 | Stops a design value from reading as a promise |
| `Personas y comercios ficticios del piloto` | Beats 1 and 15 | Legal hygiene |
| Program id | Beat 15 | Verifiability |

Spanish UI in frame; the burned captions are Spanish too (the VO is Venezuelan
Spanish — there is no longer an English/Spanish split). No caption paraphrases a
number; captions are lifted from the screen or the source.

---

## 5. Board — master 2:56

`L` = left window, `R` = right window. Timings are identical to
`docs/demo-script.md` §6 and are locked there.

| # | In–out | Frame | Motion | Cursor / puppetry | Claim → proof |
| --- | --- | --- | --- | --- | --- |
| 1 | 0:00–0:08 | Full-bleed title: wordmark, `El fiado que se paga solo.`, badge `PILOTO MVP · DEVNET · DATOS DE PRUEBA` | ≤1.4 s intro (spec 011) then hold; fade in only | None on screen | — |
| 2 | 0:08–0:17 | Full-bleed caption card, three numbers | Numbers fade in, source line last | None | source line on screen |
| 3 | 0:17–0:23 | L: `/` landing, role cards. R: empty | Slow scroll | None | — |
| 4 | 0:23–0:37 | L: `/borrower/catalog`, listing + order panel + custody popover | Total line updates on quantity; popover opens/closes | Deliberate: pick product, `+` to 40, open popover, close, `Solicitar este pedido` | footer disclosure: montos de prueba, proveedor ficticio |
| 5 | 0:37–0:48 | L: `/officer`, `1 · Confirmar términos` | Dialog open/close | `Revisar términos` → `Confirmar términos` | toast `Términos confirmados por el comercio.` (+ `Ver prueba` in Mode A) |
| 6 | 0:48–1:04 | L: `/login` → `/funder` → fund sheet. R: appears when the dock opens | Dock opens on `PactFunded` and lands on `En custodia` | `Entrar` → `Ver los Pacts disponibles` → `Fondear Pact por US$80,00` → `Fondear Pact` | two toasts + dock + `En custodia` stage in R |
| 7 | 1:04–1:16 | L: `/supplier`, order card | State pill → `Enviado` | Tick `Confirmo que entrego …` → `Marcar enviado` | toast `Distribuidora Aurora marcó el pedido como enviado.` |
| 8 | 1:16–1:39 | **HERO.** L: `/borrower/pact` on `¿Llegó tu pedido?`. R: trail window | Release strip: pulse → packet → amounts swap → `Liberado`; both windows move | Hold on `Confirma solo si revisaste la mercancía.` → `Llegó bien, es lo que pedí` → tick → submit. **No cursor movement during the 1.5 s hold** | `Pagado al proveedor` / `Liberado · pagado al proveedor`; Mode A adds the signature |
| 9 | 1:39–1:52 | L: `/borrower/checkout`, QR tab | Scan line, then split | `Simular escaneo del cliente` → `Cobrar y abonar a mi Pact` | warning `este código no cobra nada de verdad`; repayment toast |
| 10 | 1:52–2:03 | L: same route, `Pago Móvil vía Coco` tab | State pill: `En proceso (simulado)` → `Conciliado en el piloto` | CTA → receipt → `Marcar como conciliado en el piloto` | both pilot badges, `no se movieron bolívares reales` |
| 11 | 2:03–2:12 | L: `/borrower/daily-close` | None | Scroll checklist → `Cerrar el día` | `Hora de Caracas`, `Abona tu Pact` / `Se queda contigo` |
| 12 | 2:12–2:30 | **LEVELS.** L: `/borrower` (`Tope por Pact`, inline level-up) → `/borrower/pact` (dialog) → `/audit` | Dialog open (once per session per level); `Verificar` → report | Primary if spec 011 is live: ladder `Tu camino de niveles` → analysis view → `Verificar nivel`. Fallback: `Tope por Pact` → notice → `Verificar` | `Valor de diseño del piloto.`; `¡Subiste a Nivel 2!`; `COINCIDE` + `NIVEL VERIFICADO` |
| 13 | 2:30–2:38 | L: `/borrower/restock` | Popover opens | `¿Por qué pidió esto?` → `Apagar reposición automática` → confirm | agent sentence + `Reposición automática apagada…` |
| 14 | 2:38–2:45 | L: `/audit`, `Verificar en cadena` | Report lands | Pick the Pact → `Verificar` | `COINCIDE` + `LAS DOS PRUEBAS PASAN` |
| 15 | 2:45–2:56 | Full-bleed closing: wordmark, program id, repo URL | Fade only | None | program id `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G` |

Beats without a proof column value do not exist. That column is the reason the
board is trusted.

---

## 6. Board — short cut 1:58

| Cut # | In–out | Source | Frame difference |
| --- | --- | --- | --- |
| 1 | 0:00–0:06 | 1 | Intro motion (or static), VO trimmed; `datos de prueba` inside 6 s |
| 2 | 0:06–0:13 | 2 | Same three figures |
| 3 | 0:13–0:26 | 4 | Popover + `Solicitar este pedido`; quantity pre-set to 40, no `+` clicks |
| 4 | 0:26–0:33 | 5 | Toast only, no dialog |
| 5 | 0:33–0:51 | 6 | `/login` label `Acceso demo (simulado)` in frame; funding + dock |
| 6 | 0:51–0:59 | 7 | `Marcar enviado` |
| 7 | 0:59–1:19 | 8 | Same hero, same 1.5 s hold. Not negotiable |
| 8 | 1:19–1:30 | 9 | QR + split |
| 9 | 1:30–1:37 | 10 | Coco tab, both labels in one breath |
| 10 | 1:37–1:51 | 12 | Compressed levels; ends on `NIVEL VERIFICADO` (or `COINCIDE` when the ladder is live) |
| 11 | 1:51–1:58 | 15 | Shortened closing |

Dropped: 3, 11, 13, 14.

---

## 7. The two spec-011 boards (designed, not shipped)

### 7a. Opening shot — first-load intro

```
0.0 ─ 0.4 s   wordmark resolves (opacity/scale settle)
0.4 ─ 1.4 s   one packet travels the custody rail, left → right
1.4 s         cut to the title card (tagline + badge) for the rest of beat 1
```

Budget **≤ 1.4 s, hard**, one pass, no loop, no bounce. It opens on the same
packet the hero shot will prove. **TBD from spec 011:** easing, rail geometry,
whether the tagline/badge are in frame during the travel, exact wordmark
treatment. **Fallback:** static title card for the whole beat, logged
`intro: static fallback`. Reduced motion must cut to the end state.

### 7b. Levels moment

What the draft summary settles, and therefore what this board may show:

- Levels rise progressively **on on-time repayment**.
- Each level unlocks a bigger limit. **Design values: Nivel 1 US$100 → Nivel 2
  US$250 → Nivel 3 US$500.**
- **A late payment stops progress.** Nothing is bought, nothing falls.
- A **profile analysis view** lists **every input** of the computation with **its
  proof on chain**.
- Borrower ladder titled **`Tu camino de niveles`**.
- Judge-verifiable **`Verificar nivel` → `COINCIDE`**, recomputed from devnet.

Shot shape (18 s, beat 12): ladder wide → current level → analysis view, read two
rows with their proofs → `Verificar nivel` → `COINCIDE` → cut on the result.

**Not to be invented here:** row labels, locked/empty states, colours, icons,
whether the ladder is horizontal or vertical, any animation duration, and the
`COINCIDE` block layout. All **TBD from `specs/011-wow-moment.md`** once the file
exists and is accepted. Until then the beat records the shipped trio — see
`docs/demo-script.md` §3b and §6 beat 12.

---

## 8. Consistency lock — numbers that must match between the two files

| Value | Master | Short cut |
| --- | --- | --- |
| Total runtime | 176 s (2:56) | 118 s (1:58) |
| Beat count | 15 | 11 |
| Hero hold | 1.5 s | 1.5 s |
| Catalog total | `US$80,00` (40 × US$2,00) | same |
| Funding amount | `Fondear Pact por US$80,00` | same |
| Level caps on screen | `Nivel 2 · US$250,00` (`Tope por Pact`) | same |
| Intro budget | ≤ 1.4 s | ≤ 1.4 s |

Change any of these in one file only and the other is wrong. That is the whole
reason §8 exists.

---

## 9. Mode A / Mode B — the visual difference

| | Mode B (fixture) | Mode A (devnet live) |
| --- | --- | --- |
| Cluster badge | `LOCALNET` or `DEVNET` + `DATOS DE PRUEBA` + `fixture etiquetado` | `DEVNET` + `DATOS DE PRUEBA` |
| Toasts | no `Ver prueba` | `Ver prueba` → explorer signature |
| Explorer | pre-opened tabs stay off-frame; **never opened on camera** | pre-opened tabs are the proof shots |
| `/audit` meta | `localhost @ …` | devnet RPC |

Mode A opens only when the release lane has seeded devnet **and** a real signature
has been opened and verified by the operator before rolling. Gate list:
`docs/demo-script.md` §8. If the gate fails, the take is Mode B and the frame never
shows an explorer.

---

## 10. Unknowns to settle before the take

- Whether `specs/011-wow-moment.md` lands: it decides beat 12's primary column and
  whether the intro motion exists at all.
- The exact motion durations for the split bar and the counted amounts (spec 009) —
  until verified, no beat waits for them.
- Whether the recording machine reaches devnet (decides Mode A vs B).
- Final program id and repo URL for beat 15 (both are in `README.md` today; confirm
  the line is current on the recording day).
