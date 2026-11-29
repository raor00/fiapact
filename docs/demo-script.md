# Demo video — production runbook

Recording runbook for **one take**, cut twice: a **master ≤ 3:00** (2:51) and a
**short cut ≤ 2:00** (1:58). This is the operator document: routes, exact on-screen
labels, the narrator lines in Venezuelan Spanish, the fallback when a piece is not
there, and the recovery move when a click lands wrong mid-take.

The frame-level companion is `docs/storyboard-v2.md` (what is in frame, motion,
burned captions). Both files carry the same beat numbers and the same timings — if
one changes, the other changes in the same commit.

The **route-level** companion is `docs/recording-inputs.md`: the ordered surfaces,
the expected visible text, the guided 8-step path, the per-surface narration that is
allowed, the degraded-RPC / missing-credential / missing-asset fallbacks and the
pre-record checklist. This file owns the beats and the voiceover; that file owns
what is on screen behind them.

Authority for the levels/verifier/intro material: **`specs/011-wow-moment.md`**
(commit `13e8de0`, status **design spec, not implemented**). Every string quoted
from it below is accepted spec copy, not my invention. Whether it exists on the
recording machine is a **separate** question, answered by pre-flight §4 and by the
built-vs-designed table in §3.

**Two disclosures this document never drops, and neither may the video:**

1. Everybody in it is a **fictional pilot persona on pilot data** — Carmen (shop),
   Luis (funder), Distribuidora Aurora (supplier), the compliance officer.
2. Whatever the screen does not really do is called **`piloto` / `datos de
   prueba` in the same breath**, in the voiceover and on screen. §2 is the list.

Solana **devnet only**, test dollars only, no real money. Never mainnet.

---

## 0. Label grammar — the only three words on screen

Rafael's decision (~15:00, 2026-11-28): rendered copy **drops `Simulado` and
`Datos de prueba`**. Three tokens replace them, and each means exactly one thing.

| Token | Goes on | Never on |
| --- | --- | --- |
| **`Devnet`** | Anything read or written on the real cluster: a transaction, a decoded event, a decoded account, an explorer proof | fixture data, a projection, a what-if |
| **`Piloto`** | Anything that is not live: fixture results, the Coco Pago Móvil rail, KYC/KYB and screening, the restock agent, Andreína (`Solo pantalla · hoja de ruta`) | a devnet signature or a decoded account |
| `dólares digitales de prueba` | **Stays.** It describes the money, not the provenance | — |

What that means for the take:

- **A `Piloto` on screen is not a downgrade, it is the label.** Do not apologise for
  it, do not hide it, and do not explain it away in the voiceover.
- **`Devnet` is a claim.** It only appears in a frame where the proof appears too.
- **The forbidden words leave the narration as well**: the narrator never says
  "simulado" or "datos de prueba". The narrator says **"piloto"**, and says **"en
  devnet"** only over a real read.
- The global banner reads `PILOTO MVP` + the cluster (`DEVNET` or `LOCALNET`). The
  **contextual** badge next to a number or a result is the one that says `Devnet` or
  `Piloto`. Different jobs; both stay legible.

**Rename map** — what the tree renders today versus what the take expects. The copy
pass is another lane; until it lands, a survivor inside a recorded frame is a take
problem, not a narration problem (§4 step 3b).

| Today in the tree | Recording expectation |
| --- | --- |
| `Simulado` (action result badge) | `Piloto` |
| `DATOS DE PRUEBA` (demo bar third token) | the contextual `Devnet` / `Piloto` badge; the bar keeps `PILOTO MVP` + cluster |
| `Simulado · datos de prueba` (dock caption, fixture mode) | `Piloto` |
| `Simulación de pantalla: este código no cobra nada de verdad.` | `Piloto` badge + the same promise: `este código no cobra nada de verdad` legible |
| `SIMULADO · DATOS DE PRUEBA` (verifier fixture snapshot) | `PILOTO` |
| `SIMULADO · SOLO EN TU NAVEGADOR · NO MODIFICA LA CADENA` | `PILOTO · SOLO EN TU NAVEGADOR · NO MODIFICA LA CADENA` |
| `SIMULADO · COINCIDE` / `SIMULADO · NO COINCIDE` | `PILOTO · COINCIDE` / `PILOTO · NO COINCIDE` |
| `DEVNET EN VIVO · DIRECTO DESDE TU NAVEGADOR` | **stays** — it is `Devnet` by definition |
| `Probar con datos del fixture (Simulado)` | `Probar con los datos del piloto` |
| `Acceso demo (simulado)`, `KYB verificado · simulado`, `modo piloto simulado`, `(simulado)` on a CTA | `Acceso demo (piloto)`, `KYB verificado · piloto`, `modo piloto`, `(piloto)` |
| `Simulado en piloto · En proceso (…)`, `Simulado en piloto · Conciliado con datos de prueba (…)` | `Piloto · En proceso (…)`, `Piloto · Conciliado (…)` |
| `fixture · sin lectura de clúster` | `Piloto · sin lectura de clúster` |
| `dólares digitales de prueba` | **stays, verbatim** |

The exact punctuation of a rewritten sentence is the copy lane's call. The **token**
is not negotiable, and neither is the promise each sentence makes.

---

## 1. Where the truth lives today

| Thing | State right now | Evidence |
| --- | --- | --- |
| Web app default mode | **`fixture`** — every screen reads labelled demo data, buttons make no chain call | `apps/web/lib/chain/adapter.ts` (`NEXT_PUBLIC_FIAPACT_MODE`, default `fixture`) |
| Fixture action result | Always `status: "simulated"`; renders the `Piloto` badge (was `Simulado`) and a message saying nothing was written to the chain | `apps/web/lib/chain/adapter-core.ts`, `components/action-button.tsx` |
| Program on devnet | Deployed, id `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G`; seeded per `specs/010` Phase E | `docs/STATUS.md`, `specs/010-devnet-release-runbook.md` |
| Live mode (OS app reads the cluster) | A flag today, not a fact. Becomes recordable only when §8's gate passes | `lib/chain/adapter.ts`, `lib/chain/cluster.ts`, §8 |
| **`Verificar nivel` is different** | It is a **browser-direct** JSON-RPC client: spec 011 has it call `api.devnet.solana.com` from the page even when the server runs in `fixture`. If it exists, it is real regardless of `MODE` | `specs/011-wow-moment.md` §4 Surface C, §11 #3 |
| Coco rail | **Simulated settlement.** No vendor SDK, no network call, no bolívares move | `lib/rails/coco/config.ts` (`PILOT_DEFAULT_MODE = "simulated"`), `simulated-adapter.ts` |
| Restock agent | Off-chain **dry-run**; the on-chain restock instructions are not built | `specs/010-devnet-release-runbook.md` §3 |
| Level-up notice | **Built.** Dialog + inline notice, both driven by the adapter's `levelUp` | `components/dynamic/level-up-dialog.tsx`, `app/borrower/profile-tabs.tsx` |
| Ladder `Tu camino de niveles`, `Análisis de perfil y nivel` (`/profile`), `Verificar nivel directo en devnet`, intro motion | **Built in the tree** (`level-ladder.tsx`, `components/profile/*`, `intro-motion.tsx`). Copy is accepted (§3); behaviour must still be observed on the recording machine before it is spoken as working | `specs/011-wow-moment.md`; `apps/web/components/profile/`, `components/borrower/level-ladder.tsx`, `components/dynamic/intro-motion.tsx` |
| Third-party rails, scrapers, voice vendors | **Not integrated. Do not name them on screen or in the voiceover.** | `docs/judging-checklist.md` after the 2026-11-28 truth pass |

Two recording modes follow:

- **Mode A — devnet live.** Only after §8's gate passes. Beat 8 shows a real
  settlement and the proofs are explorer links.
- **Mode B — pilot.** The default, and the one that always works. Everything is
  labelled `Piloto` by the product itself. The voiceover says "en el piloto" and
  never says "en cadena", "on-chain" or "en devnet".

One exception that must not be flattened: **beat 13's verifier has its own
condition** (§8). It can be genuinely live while the rest of the app is fixture,
because it talks to devnet from the browser. That is the spec's whole point, and
the video says exactly that and no more.

**Mode B is not a downgrade of honesty; it is the honest mode.** Record Mode A only
when Mode A is true.

---

## 2. What is pilot, what is devnet, in the order it appears

Every row carries its badge. Show it, or say the row — no exceptions, no "later in
the video". **`Devnet` only over a real read; `Piloto` for everything else.**

| Surface | What is not real | How it is labelled |
| --- | --- | --- |
| Whole pilot | Test dollars, fictional people and businesses | Banner `PILOTO MVP · DEVNET` (or `LOCALNET`) + the contextual `Piloto` badge; disclosures keep `dólares digitales de prueba` |
| Carmen / Luis / Aurora / officer | Fictional personas, fixture data | `Personas y comercios ficticios del piloto`; `Los topes son valores de diseño del piloto en dólares digitales de prueba. Personas y negocios ficticios.` |
| Fund / release / ship / confirm clicks | In Mode B nothing is sent | `Piloto` + "no se envió nada al programa" |
| Funder login | Demo session, no auth | `Acceso demo (piloto)` at `/login` |
| KYC / KYB / screening | Not live, fail-closed | `Screening del piloto (sin datos personales en cadena)` |
| Supplier payout via Coco | Blocked by design unless the order is released | `SOLANA_NOT_RELEASED` / `BLOCKED_UNVERIFIED_FLOW` |
| Pago Móvil via Coco | Reconciliation is manual, off-cluster | `Piloto · Conciliado (no se movieron bolívares reales)` |
| QR scan | Screen only, charges nothing | `Piloto · este código no cobra nada de verdad.` |
| Restock agent | Dry-run, off-chain | `En palabras claras`, agent panel |
| **Level caps** | **Design values.** `Nivel 1 US$100 · Nivel 2 US$250 · Nivel 3 US$500`, and **`Niveles 4 y 5` repeat US$500 with topes and conditions `TBD`** | On screen: `(valor de diseño)` on every rung, tag `Valores de diseño`, and the pilot disclosure above. The spec forbids showing L4–L5 as settled — do not imply a fourth cap exists |
| **Rule simulator** (`Simular pago a tiempo` and friends) | Pure client-side what-if. It writes nothing | `PILOTO · SOLO EN TU NAVEGADOR · NO MODIFICA LA CADENA` |
| **Verifier offline fallback** | Replays a labelled snapshot instead of devnet | `Probar con los datos del piloto` → `PILOTO` |
| **Intro motion** | A fit-and-finish overlay, first on the spec's own cut list | Never record hand-made motion; if `<IntroMotion />` is absent, the page simply renders |

**Figures that may be spoken, and only these:** 87,3 % account, 13,8 % formal
credit, 25,6 % family/friends, and optionally 62,1 % who asked for a loan (all
World Bank Global Findex, survey year 2024) and 41,2 % working on their own account
(ENCOVI 2024, IIES-UCAB). Each with its source on screen. **The working-capital gap
is TBD and is never spoken.**

---

## 3. Levels, the verifier and the intro motion — designed vs built

Authority: `specs/011-wow-moment.md` (commit `13e8de0`). Its status line is
**design spec, not implemented**, and it schedules itself across P1–P4 with a
**cut line** (§8 of the spec). So this section is split in two, and the runbook
never lets one half speak for the other.

### 3a. Designed, with accepted copy — record only after §9 of the spec is observed

**Borrower ladder, mounted in Carmen's tab only** (`/borrower`, never in Andreína's
`salario` tab):

| Element | Accepted copy |
| --- | --- |
| Title | `Tu camino de niveles` |
| Subtitle | `Tu nivel sube solo cuando confirmas tus entregas y devuelves a tiempo. Nadie lo negocia ni se compra.` |
| Pill + tag | `Nivel {level} · Tope {monto}` + `Valores de diseño` |
| Rung 1 | `Nivel 1 · Tope US$100 · Inicio verificado (valor de diseño)` |
| Rung 2 | `Nivel 2 · Tope US$250 · Al completar un Pact a tiempo con entrega confirmada (valor de diseño)` |
| Rung 3 | `Nivel 3 · Tope US$500 · Historial constante sin atrasos ni disputas perdidas (valor de diseño)` |
| Rungs 4–5 | `Niveles 4 y 5 · Tope por definir (TBD) · En este piloto repite US$500; condiciones adicionales por definir.` |
| Counters | `Pacts pagados completos` · `Pagos a tiempo` · `Entregas confirmadas` · `Cierres atrasados` · `Disputas perdidas` |
| Rule — up | `Cómo subes: confirma que tu mercancía llegó bien, cierra tus ventas a tiempo y devuelve tu Pact completo.` |
| Rule — stop | `Qué te frena: un cierre atrasado pausa tu línea y detiene el avance hasta ponerte al día.` |
| Rule — down | `Qué te baja: un incumplimiento baja tu nivel en uno y bloquea la línea.` |
| Disclosure | `Los topes son valores de diseño del piloto en dólares digitales de prueba. Personas y negocios ficticios.` |
| Frozen / locked badges | `Pausado por cierre pendiente` / `Línea bloqueada` |

**Ops analysis route `/profile` (`Análisis de perfil y nivel`):** subtitle
`Cada dato que decide el nivel viene del programa en Solana, con su comprobante.`;
section `Entradas que deciden el nivel` with every `MerchantProfile` counter and
**its own explorer proof** per row; `Escala de topes en Config.level_limits` with
all six slots (`Nivel 0: US$0`, 1–3 as above, `Nivel 4–5: TBD`); KYB badge
`Screening piloto · piloto (sin datos personales en cadena)`.

**Verifier, `/profile#verificar-nivel`:**

| Element | Accepted copy |
| --- | --- |
| Heading + primary CTA | `Verificar nivel directo en devnet` |
| Subtitle | `Tu propio navegador consulta Solana devnet sin pasar por ningún servidor ni indexador, decodifica la cuenta y reconstruye el nivel desde los eventos.` |
| Offline fallback CTA | `Probar con los datos del piloto` |
| Source badges | `DEVNET EN VIVO · DIRECTO DESDE TU NAVEGADOR` / `PILOTO` |
| Verdicts | `COINCIDE · NIVEL VERIFICADO` / `NO COINCIDE · NIVEL NO COINCIDE` / `COINCIDE` / `NO COINCIDE` |
| Mainnet refusal | `Solo devnet o localnet. Este piloto rechaza mainnet.` |
| Simulator | `Simulador de reglas` · `PILOTO · SOLO EN TU NAVEGADOR · NO MODIFICA LA CADENA` · `Simular pago a tiempo` · `Simular cierre atrasado` · `Simular incumplimiento` · `Restaurar estado real` |
| Independent proof | `Copiar comando curl (sin nuestra web)` |
| **Transparency note (must not be cut)** | `Nota de transparencia: el evento DayClosed no publica on_time; el contador de cierres atrasados se lee directo de la cuenta MerchantProfile.` |

**Intro motion, `/` only, never `/borrower/**`:** total **1,350 ms** (`specs/011`
§5.2). Rail stops `Fondeado` · `En custodia` · `Proveedor` · `Pagado`; a flat brass
packet travels left to right; stop 4 turns green; wordmark `Fiapact` and tagline
`El fiado que se paga solo.` settle; the overlay fades and unmounts onto the
already-painted landing. Skip control `Saltar` (aria `Saltar presentación`); any
click or key dismisses within ~150 ms; once per session (`fiapact.intro.seen`);
replay with **`?intro=1`**; and it renders **nothing** under
`prefers-reduced-motion: reduce` or `NEXT_PUBLIC_FIAPACT_DYNAMIC=off`.

| Window | What moves |
| --- | --- |
| 0–120 ms | Flat veil present; 1 px rail draws (`pathLength` 0 → 1) |
| 120–780 ms | Packet travels to stops at 120 / 340 / 560 / 780 ms; each label fades in as it passes |
| 760–920 ms | Stop 4 turns green; wordmark and tagline settle (`y: 8px → 0`, tagline +80 ms) |
| 1,040–1,120 ms | Still hold — the 80 ms the eye needs to read `Fiapact` + `Pagado` |
| 1,120–1,350 ms | Veil fades out; `pointer-events: none` at 1,120 so the page is live before the exit ends; unmounts at 1,350 and records `fiapact.intro.seen` |

Only `transform`, `opacity` and SVG `pathLength`: no glow, gradient, blur or
`box-shadow`. **For beat 1 this means there is no separate title card in the
primary shot** — the intro *is* the title, and it resolves onto the landing hero.
The static card is the fallback, not the plan.

**Optional level-up micro-motion, 760 ms:** hairline connector draws 0–440 ms, then
the destination rung settles green while `AnimatedAmount` counts `US$100,00 →
US$250,00` (440–760 ms). Same rail-and-packet language as the intro. First thing
the spec cuts.

### 3b. Built today, and safe to record as built

| Surface | Route | Verbatim string |
| --- | --- | --- |
| Limit stat | `/borrower` | label `Tope por Pact`; caption `Valor de diseño del piloto.` |
| Level sentence | `/borrower` | `Tu nivel no se compra ni se negocia: lo calcula el programa cuando devuelves a tiempo y confirmas que la mercancía llegó bien.` |
| Level-up notice (inline) | `/borrower` | `¡Subiste a Nivel 2!` + `Ahora puedes pedir hasta US$250,00 por Pact. Te lo subió el programa solo, por pagar a tiempo.` |
| Level-up dialog | `/borrower/pact` | `¡Subiste a Nivel 2!` + `Ahora puedes pedir hasta US$250,00 por Pact. Lo calculó el programa cuando devolviste a tiempo y confirmaste que la mercancía llegó bien.` + `Entendido` |
| Level verification | `/audit` | `Verificar` → `COINCIDE` + `NIVEL VERIFICADO` / `NIVEL NO COINCIDE`; "Nivel: se reconstruye desde los eventos y se compara con el perfil." |

Built since that list was written: the ladder (`components/borrower/level-ladder.tsx`),
`/profile` with the verifier CTA and simulator (`components/profile/`), and the intro
motion (`components/dynamic/intro-motion.tsx`). "In the tree" is still not "observed
on the recording machine" — pre-flight step 7 decides, and
`docs/recording-inputs.md` §2b is the readback.

### 3c. The two states a take can be in, and the honest fallback

| State | Meaning | Beat 12 (ladder) | Beat 13 (verifier) | Beat 1 (intro) |
| --- | --- | --- | --- | --- |
| `levels: spec-011 live` | P3 landed and `/borrower` shows `Tu camino de niveles` | primary column | primary column if P2's verifier answers, else fallback | `?intro=1` if P4 landed |
| `levels: shipped trio fallback` | Today's tree | `Tope por Pact` + inline notice | `/audit` `Verificar` → `NIVEL VERIFICADO` | static title card |

Decide once in pre-flight (§4 step 6) and write it in the take log. **Never mix the
two inside one take**: a ladder in beat 12 and an audit page in beat 13 that answer
to different code paths is a video that cannot be defended under a question.

**The spec's own cut order is authoritative** (`specs/011` §8): drop the level-up
micro-motion first, then `<IntroMotion />`, then the `curl` button, then the
simulator, then Proof 3. **Never cut** the ladder, the input breakdown with its
explorer links, the browser-direct `COINCIDE` / `NO COINCIDE`, or the
`Piloto` / `Valor de diseño` / `DayClosed.on_time` labels. The runbook's fallbacks
follow exactly that order.

### 3d. Rules for the whole section

- Never name the product whose progressive-level idea inspired this one, and never
  name a competitor. Not in the voiceover, not in a caption, not in a lower third.
- A level cap is a **design value**: the caption `(valor de diseño)` must be in
  frame, or the narrator says it.
- `Niveles 4 y 5` are **TBD**. Never speak a fourth cap. If a judge asks on camera,
  the answer is "por definir", and it stays in the cut.
- Never say the level is "100 % proven from events alone": the spec itself says
  `DayClosed` does not publish `on_time`. Say what the screen says — the level is
  reconstructed from the events **and** cross-checked against the account.
- Concrete level numbers are spoken only if the screen shows that exact level for
  that exact persona on that exact take.

---

## 4. Pre-flight — run this **before** the take, in order

1. **Freeze the tree.** `git status --short` clean for `apps/web/`. Note
   `git rev-parse HEAD` in the take log next to the recording file.
2. **Serve it.** `pnpm --filter @fiapact/web dev` (port 3000). Do not record over a
   hot-reload build — load every route once, so nothing compiles on camera.
3. **Copy gate.** `pnpm --filter @fiapact/web check:copy` exits 0. It scans
   `components/dynamic/**` too, which is where the intro motion lives.
3b. **Vocabulary gate.** Render every route and search the visible text for
   `Simulado` and `Datos de prueba`, case-insensitive. The decision says they are
   gone, so a survivor on a surface you will record is a blocker: the voiceover can
   no longer cover for it. Two outcomes — the copy lane already fixed it, or you log
   the exact route and token in the take log and frame that shot around the
   `Piloto` / `Devnet` badge that *is* correct. **`dólares digitales de prueba` is
   not a survivor; it stays.**
4. **Browser.** One dedicated window, zoom 105–110 %, bookmarks bar hidden,
   notifications off, **pop-ups allowed for `localhost:3000`** (the trail window).
   A second window is reserved for the trail (§5). A third (off-frame) holds the
   console and the explorer tabs.
5. **Intro gate.** Open `/` with **`?intro=1`**: does the 1,350 ms rail play, and
   does `Saltar` work? If `<IntroMotion />` is not there, or the machine has
   `prefers-reduced-motion` on (which makes it render nothing), log
   **`intro: static fallback`** and record the title card. Never hand-animate it.
6. **Levels gate — one decision, written down.** Open `/borrower` (Carmen's tab)
   and `/profile#verificar-nivel`. Both present and working → `levels: spec-011
   live`. Either missing → `levels: shipped trio fallback` and record §6's fallback
   column. This is the single most important gate: it decides two beats.
7. **Verifier gate.** On `/profile#verificar-nivel`, click
   `Verificar nivel directo en devnet` **once, off-camera**, with DevTools →
   Network open. You must see a direct `POST https://api.devnet.solana.com` (not a
   `/api/*` call) and a green `COINCIDE · NIVEL VERIFICADO` with
   `DEVNET EN VIVO · DIRECTO DESDE TU NAVEGADOR`. If it 429s or times out, you are
   recording the `Probar con los datos del piloto` path, which stamps
   `PILOTO` — log that too, and never call it live.
8. **Mode A only:** confirm `NEXT_PUBLIC_FIAPACT_MODE=live`,
   `NEXT_PUBLIC_SOLANA_CLUSTER=devnet`, `NEXT_PUBLIC_SOLANA_RPC_URL`, and
   `NEXT_PUBLIC_FIAPACT_PROGRAM_ID`, then prove it on screen (§8). The verifier does
   not need this; beats 5–9 do. Never point the cluster at anything mainnet-ish.
9. **Reduce motion OFF** for the take (the dock, the packet, the split bar, the
   cast and the intro are the product). Then confirm once, with it ON, that the
   static fallback still tells the story — with it on, the intro shows nothing.
10. **Seed the session state** — it lives per tab: `fiapact.director`,
    `fiapact.levelup.<n>`, **`fiapact.intro.seen`**, and the dock's expanded/corner
    memory. Clear them (`sessionStorage.clear()`) right before the first take, or
    the hopper, the level-up dialog, the intro and the self-opening dock will have
    already fired. `?intro=1` replays the intro deliberately, so beat 1 is
    recoverable — the others are not.
11. **Warm every route once**, in this order: `/` → `/borrower` →
    `/borrower/catalog` → `/borrower/pact` → `/login` → `/funder` → `/supplier` →
    `/officer` → `/pact/<ref>/trail` → `/profile#verificar-nivel` → `/audit`. Copy
    the `<ref>` the card shows; never type a guessed id.
12. **Backup takes.** One 15 s clip of each on-chain-looking moment (beats 5–9) and
    of the verifier resolving. Rate limits and a stalled validator are real.
13. **Voiceover.** Record separately, one file per beat, at ~2.5 words per second.
    Read each line against a stopwatch once. If it overruns, cut a clause — never
    speed up.

---

## 5. Staging the two windows

**Left (main):** the product window, driven by the role hopper.

The hopper is a presenter aid, not product. It exists **only** with `?director=1`
and is **not mounted in the borrower layout**, so the first URL of the take is an
ops route:

```
http://localhost:3000/officer?director=1
```

Five stops, in this order, with these exact hrefs:

| Stop label | Route |
| --- | --- |
| `Carmen` | `/borrower/pact` |
| `Luis` | `/funder` |
| `Aurora` | `/supplier` |
| `Oficial` | `/officer` |
| `Auditoría` | `/audit` |

`/profile` is **not** a hopper stop (the spec leaves the five stops alone). Reach it
by typing `http://localhost:3000/profile#verificar-nivel` or via the ops nav item
`Perfil y nivel`. For a one-take, type the URL. Append `?director=0` to hide the
hopper for a clean judge-view shot.

**Right (pinned):** the money trail, alone, no chrome.

```
http://localhost:3000/pact/<ref>/trail
```

Rendered already expanded (`startExpanded`), read-only, no navigation, no
provenance bar, no footer — its only disclosures are the `Pact #<ref>` and
`PILOTO` badges, which is why it can sit next to the product without
looking like a debug view. Window ~420×680, right half of the frame.

**Timing.** Master **171 s (2:51)** — the runtime `specs/011` §10.1 asks for — inside
the 180 s track ceiling, leaving 9 s of headroom. Short cut **118 s (1:58)** inside
120 s. Both are re-derivable: each beat table in §6 and §7 sums to its stated total.

---

## 6. Master cut — 2:51 (≤ 3:00)

Legend — **Modo**: `B` = fixture today (labelled), `A` = needs the §8 gate.
**VO** is what the narrator says, in Venezuelan Spanish, `tú`, no shouting.

| # | In–out | s | Route / surface | Actions, exactly | VO (Venezuelan Spanish) | Proof on screen · mode · fallback |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 0:00–0:08 | 8 | `/` with `?intro=1` | Let the 1,350 ms intro play (rail `Fondeado`→`En custodia`→`Proveedor`→`Pagado`, wordmark `Fiapact`, tagline) over the already-painted landing, then hold **on the landing hero** as the overlay unmounts — there is no separate title card in the primary shot. | «Esto es Fiapact: el fiado que se paga solo. Todo lo que vas a ver es un piloto con piloto.» | Tagline + badge legible for the rest of the beat. B. If `<IntroMotion />` is absent: static card for the full 8 s, log `intro: static fallback`. Never hand-animate. |
| 2 | 0:08–0:16 | 8 | Caption card | Numbers fade in **with their source line**, last. | «En Venezuela, 87,3 % de los adultos tiene cuenta, pero solo 13,8 % llegó a pedir prestado a una institución formal, y 25,6 % le pidió prestado a un familiar o a un amigo. Findex del Banco Mundial, 2024.» | `Findex 2024 · Venezuela` under the numbers. B. Optional sourced extras: 62,1 % pidió un préstamo (Findex 2024), 41,2 % trabaja por su cuenta (ENCOVI 2024). The gap is **TBD**, never spoken. |
| 3 | 0:16–0:21 | 5 | `/` landing | Slow scroll across the role cards. No clicks. | «Cuatro papeles: quien compra, quien fondea, el proveedor y el oficial de cumplimiento. Cuatro pantallas, un solo rastro del dinero.» | Role cards with persona names. B. |
| 4 | 0:21–0:33 | 12 | `/borrower/catalog` | `Elegir este producto` → set `Cuántas unidades` to **40** → total updates → open `¿Cómo funciona la custodia?`, hold 2 s → close → `Solicitar este pedido`. | «Carmen pide cuarenta forros a un proveedor verificado. El dinero no va a sus manos: va a la custodia del programa hasta que ella confirme que la mercancía llegó bien. Y si el proveedor no despacha, el dinero vuelve a quien lo fondeó.» | h1 `Comprar para vender`; total `US$80,00` (40 × US$2,00, from `lib/chain/fixtures.ts`; if the seed changes, **stop and fix this line**); popover `¿Cómo funciona la custodia?`; footer disclosure. B. Fallback: the custody sentence is already in the subtitle — cut the popover. |
| 5 | 0:33–0:43 | 10 | `/officer` (hopper: `Oficial`) | `1 · Confirmar términos` → `Revisar términos` → dialog → `Confirmar términos`. Let the result land, then the toast. | «Las reglas proponen el nivel y el monto. Un oficial humano confirma los términos, y recién ahí el Pact queda listado. Ningún número lo inventa un modelo.» | Dialog chrome "Nada se aplica hasta que confirmes…"; toast `Términos confirmados por el comercio.`; in-page `Piloto`. B. A: the `confirm_terms` signature. |
| 6 | 0:43–0:56 | 13 | `/login` → `/funder` (hopper: `Luis`) | `/login`: `Correo del fondeador` + `Entrar` → `Ver los Pacts disponibles` → on `/funder`, `Fondear Pact por US$80,00` → sheet → read the notice 1.5 s → `Fondear Pact`. The dock opens itself on `PactFunded`. | «Luis entra con un correo. No hay billetera, no hay frase semilla. Fondea este Pact con dólares digitales de prueba, y el pedido queda en custodia esperando el despacho.» | `Acceso demo (piloto)`; notice "El programa paga a Aurora, no a Carmen…"; toasts `Pact fondeado en dólares digitales de prueba.` / `Pedido en custodia, esperando el envío.`; dock lands on custody. B. Fallback: point at the pinned trail, stage `En custodia`. |
| 7 | 0:56–1:07 | 11 | `/supplier` (hopper: `Aurora`) | Order card arrives → tick `Confirmo que entrego …` → optional note → `Marcar enviado`. | «Aurora ve que el dinero ya está bloqueado antes de despachar. Marca el envío, y cobra cuando quien pidió confirme que llegó.» | `KYB verificado · piloto`; state → `Enviado`; toast `Distribuidora Aurora marcó el pedido como enviado.` B. |
| 8 | 1:07–1:27 | 20 | **HERO.** Left: `/borrower/pact` (hopper: `Carmen`). Right: pinned trail | Hold on `Confirma solo si revisaste la mercancía.` → `Llegó bien, es lo que pedí` → tick `Sí, revisé la mercancía y está como la pedí.` → submit. Watch the packet, the amounts swap, `Liberado`. **Hold 1.5 s of silence.** | «Solo Carmen puede soltar el dinero, y solo después de revisar. Toca confirmar, y el programa le paga al proveedor. En ningún momento la plata pasó por sus manos.» | `Pagado al proveedor` (borrower) / `Liberado · pagado al proveedor` (ops); dock and trail both move. B. Documented ≈1.2 s (pulse 0.4, travel 0.6, settle 700 ms), observed ≈0.8 s — hold on the settle, never on the docstring. A adds the release signature. |
| 9 | 1:27–1:38 | 11 | `/borrower/checkout` | `Cobro con QR` → `Simular escaneo del cliente` → `Pago piloto` → `Cobrar y abonar a mi Pact`. | «Carmen vende treinta forros. Cada venta por QR se reparte en una sola operación: una parte abona sola el Pact, y el resto se queda con ella.» | Warning `este código no cobra nada de verdad.`; toast `Venta cobrada. Una parte ya se fue a devolver tu Pact.`; split legend shows both sides. B. |
| 10 | 1:38–1:48 | 10 | `/borrower/checkout` | Tab `Pago Móvil vía Coco` → `Cobrar con Pago Móvil vía Coco (piloto)` → receipt → `Marcar como conciliado en el piloto`. | «La mayoría de las ventas de aquí no son en dólares. Pago Móvil entra por Coco, y en el piloto la conciliación es manual: no se mueve un bolívar real.» | `Piloto · En proceso (no se movieron bolívares reales)` → `Conciliado en el piloto`. B, explicitly labelled. |
| 11 | 1:48–1:56 | 8 | `/borrower/daily-close` | Show `Hoy: <fecha>` + `Hora de Caracas` → scroll the checklist → `Cerrar el día`. If a `Tu línea está pausada.` fixture exists, 2 s here. | «Al cierre del día se abona la parte cobrada fuera del QR, con la fecha de Venezuela. Si no cierras, la línea se pausa. Ese es todo el control: cobras o no hay próximo Pact.» | `Resumen del día`, `Abona tu Pact` / `Se queda contigo`, `Cerrar el día`, `Tu línea está pausada.` B. |
| 12 | 1:56–2:07 | 11 | **LADDER.** `/borrower`, Carmen's tab | **Primary (`levels: spec-011 live`):** `Tu camino de niveles` — read `Nivel 1 · Tope US$100`, `Nivel 2 · Tope US$250`, `Nivel 3 · Tope US$500`, then the `Niveles 4 y 5 · Tope por definir (TBD)` row; scroll the counters and stop on `Cómo subes`. **Fallback:** `Tope por Pact` + `Valor de diseño del piloto.` + the inline `¡Subiste a Nivel 2!` | «Tu nivel no lo decide nadie a mano: lo sube el programa cuando confirmas la entrega y devuelves a tiempo. Cien, doscientos cincuenta, quinientos: son valores de diseño del piloto. Y del cuarto nivel en adelante está por definir.» | Primary: rung copy with `(valor de diseño)` on each · counters · disclosure `Los topes son valores de diseño del piloto en dólares digitales de prueba.` B (fixture counters). Fallback: `Tope por Pact` + `¡Subiste a Nivel 2!` + `Ahora puedes pedir hasta US$250,00 por Pact…`, and do **not** speak `Tu camino de niveles`. |
| 13 | 2:07–2:26 | 19 | **WOW.** `/profile#verificar-nivel` | **Primary:** pan the `Entradas que deciden el nivel` rows so two of them show their explorer proofs → click **`Verificar nivel directo en devnet`** → green `COINCIDE · NIVEL VERIFICADO` + badge `DEVNET EN VIVO · DIRECTO DESDE TU NAVEGADOR` → 2 s on `Simular cierre atrasado` → `NO COINCIDE` → `Restaurar estado real`. **Fallback:** `/audit` `Verificar` → `COINCIDE` + `NIVEL VERIFICADO`. | «Cada dato que decide el nivel tiene su comprobante en la cadena. Y esto lo hace tu propio navegador: consulta Solana devnet directo, sin servidor en medio, y recalcula el nivel desde los eventos. Si me atraso un cierre, la regla congela la línea — y el resultado deja de coincidir, en vivo.» | Primary: `COINCIDE · NIVEL VERIFICADO`; `PILOTO · SOLO EN TU NAVEGADOR · NO MODIFICA LA CADENA` on the simulator; `NO COINCIDE` must be shown, it is the honesty proof. The `Nota de transparencia` about `DayClosed` stays in frame or is said. **A-independent:** the verifier talks to devnet from the browser even when the server is fixture — but only if pre-flight step 7 saw it. Fallback: `/audit` verification over fixture events. |
| 14 | 2:26–2:33 | 7 | `/borrower/restock` | `¿Por qué pidió esto?`, read the agent sentence, then `Apagar reposición automática` → confirm. | «Y el agente repone solo lo que vendió, con su propio dinero, dentro de sus topes. Un botón y no pide más.» | Fixture `Vendiste 30 forros desde el último pedido; te quedan 10; pedí 30 a Distribuidora Aurora por US$60, dentro de tu tope diario.` Off copy `Reposición automática apagada. No se hará ningún pedido nuevo.` B. Fallback: drop the beat, give the 8 s to beat 13. |
| 15 | 2:33–2:40 | 7 | `/audit` (hopper: `Auditoría`) | `Verificar en cadena` → pick the Pact → `Verificar`. If beat 13 already used the verifier on camera, show the event timeline instead. | «Esta página no pide confianza: recalcula la huella del pedido y el nivel directo de los eventos, sin backend y sin indexador.» | `COINCIDE` + `LAS DOS PRUEBAS PASAN`. B (or A per §8). |
| 16 | 2:40–2:51 | 11 | Closing card | Wordmark, program address, repo URL, badge. Fade only. | «Fiapact. Devnet, piloto, tres días de trabajo. Para producción hace falta un socio licenciado. La dirección del programa está en el README.» | Program id `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G`. B. In Mode A the address is clickable to the devnet explorer. |

**Time check:** 8+8+5+12+10+13+11+20+11+10+8+11+19+7+7+11 = **171 s**.

Every beat must have one **Proof on screen** value. If a beat's claim has no proof
cell, the claim leaves the script.

---

## 7. Short cut — 1:58 (≤ 2:00)

Same recording, reassembled. It shows the three things a short cut must show: **the
Pact is named and purpose-bound, the money never touches her hands, and a judge can
recompute the level from devnet in front of them.** The rail on screen is
`Pago Móvil vía Coco`, simulated, and the voiceover says so.

| Cut # | In–out | s | Source beat | Change from the master |
| --- | --- | --- | --- | --- |
| 1 | 0:00–0:06 | 6 | 1 | Same 1,350 ms intro (or the static fallback); VO trimmed, `piloto` inside 6 s |
| 2 | 0:06–0:13 | 7 | 2 | Same figures, same source line |
| 3 | 0:13–0:24 | 11 | 4 | Keep the custody popover and `Solicitar este pedido`; 40 pre-set, no quantity clicking |
| 4 | 0:24–0:30 | 6 | 5 | `Revisar términos` → `Confirmar términos`, toast only |
| 5 | 0:30–0:47 | 17 | 6 | Extended: `Acceso demo (piloto)` login visible, then funding + the dock opening. The "no wallet" moment needs room |
| 6 | 0:47–0:54 | 7 | 7 | `Marcar enviado` |
| 7 | 0:54–1:14 | 20 | 8 | **Keep the 1.5 s hold.** The hero shot is not negotiable in either cut |
| 8 | 1:14–1:25 | 11 | 9 | QR + split + repayment toast |
| 9 | 1:25–1:31 | 6 | 10 | Coco tab, CTA, `Marcar como conciliado en el piloto` — both labels in one breath |
| 10 | 1:31–1:37 | 6 | 12 | Ladder only: the three rungs + the `Niveles 4 y 5 · TBD` row. Fallback: `Tope por Pact` + `¡Subiste a Nivel 2!` |
| 11 | 1:37–1:47 | 10 | 13 | The verifier: `Verificar nivel directo en devnet` → `COINCIDE · NIVEL VERIFICADO` + `DEVNET EN VIVO · DIRECTO DESDE TU NAVEGADOR`. Optional 2 s `Simular cierre atrasado` → `NO COINCIDE` if the 10 s allows (drop the pan first) |
| 12 | 1:47–1:58 | 11 | 16 | Shortened closing: devnet, piloto, licensed partner, address in the README |

**Time check:** 6+7+11+6+17+7+20+11+6+6+10+11 = **118 s**.

Dropped on purpose: beat 3 (roles — named in the VO), beat 11 (daily close, at most
a clause), beat 14 (restock agent), beat 15 (the audit order-hash proof, absorbed by
the verifier).

---

## 8. Devnet proof — the gate, and what it does not cover

Mode A is a **conditional**, not a plan. It opens only when all four are true:

1. The release lane has finished and devnet has been seeded (program upgraded, demo
   accounts created, the orders and sales the beats need, in the states they need).
2. `NEXT_PUBLIC_FIAPACT_MODE=live` and `NEXT_PUBLIC_SOLANA_CLUSTER=devnet` on the
   recording machine, with the RPC reachable.
3. A real signature has been **opened in the explorer by the operator, before
   rolling**.
4. `/audit`'s meta reads devnet, not `localhost`.

**Beat 13 is outside that gate, on purpose.** The verifier is browser-direct: spec
011 has it call `api.devnet.solana.com` from the page even when the server runs in
`fixture`, with its own source badge. Its condition is pre-flight step 7 — you saw
`POST api.devnet.solana.com` from the browser and a green
`COINCIDE · NIVEL VERIFICADO`. Two consequences the video must respect:

- If beat 13 is live while everything else is fixture, **say it that way**: "el
  verificador consulta devnet directo desde tu navegador; el resto de la pantalla
  son piloto". Do not let one green badge imply the whole app is live.
- If you used `Probar con los datos del piloto`, the badge reads
  `PILOTO` and you **never** call it devnet-verified.

What Mode A changes per beat:

| Beat | Fixture proof (Mode B) | Live proof (Mode A) |
| --- | --- | --- |
| 5 | toast `Términos confirmados…` + `Piloto` | `Ver prueba` → `confirm_terms` signature |
| 6 | dock lands on custody, trail stage `En custodia` | `fund_pact` signature; vault balance read from the cluster |
| 8 | release strip + amounts swap, `Piloto` | release signature; payee settlement in the explorer |
| 9 | `Venta cobrada…` toast | `repay_split` signature |
| 13 | — (own gate, see above) | verified `COINCIDE` from the browser; account + `Config` PDAs linkable |
| 15 | `COINCIDE` + `LAS DOS PRUEBAS PASAN` over fixture events | the same over devnet events |

Explorer link text that exists today:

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
| `/profile` (spec 011, when built) | per-input proof links: `PactEvaluated`, `LevelChanged`, `DeliveryConfirmed`, `EscrowReleased`, `LineFrozen`, `DisputeOpened` / `DisputeResolved`, `PactDefaulted` / `LineLocked`, `AttestationIssued` |

Two honest limits: those addresses are built as
`explorer.solana.com/{tx|address}/…?cluster=devnet`, and on **localnet** they use
`?cluster=custom&customUrl=…`, so they resolve only while the local validator runs —
`/audit` says so on screen. And in Mode B an address link still points at a fixture
reference: **never open one on camera in Mode B.**

---

## 9. If devnet is not available

Decide **before** rolling, not mid-take.

**Mode B (fixture) is a complete take.** Every claim stays true because every screen
carries its own label. Change three things:

1. VO: replace "en cadena" / "on-chain" / "en devnet" with **"en el piloto"**. Both
   scripts above are already written that way.
2. Proof shots: no explorer signatures. The proof is the product's own label —
   the `Piloto` badge, the trail window's own badges.
3. Beat 16: the program id is **"la dirección del programa en devnet"**, and the
   video claims nothing about that cluster beyond the label.

**Beat 13 if the browser cannot reach devnet:** use
`Probar con los datos del piloto`, keep the badge `SIMULADO · DATOS DE
PRUEBA` in frame, and let the VO say the verifier "puede consultar devnet directo"
rather than "está consultando". The screenshot of the honest limitation is worth
more than a fake green pill.

**If even fixture misbehaves:** fall back to the backup takes from pre-flight step
12 and assemble; keep the card beats live. Never fake a screen: no mocked
screenshot, no composited explorer, no edited amount. If it cannot be recorded, it
leaves the script and the VO is re-read. Never re-shoot against mainnet.

---

## 10. One-take recovery moves

Console open in a **third** window, out of frame, `sessionStorage.clear()` ready.
Every note below is a real behaviour of this app or of the spec, not a guess.

| Symptom | What is really happening | Move |
| --- | --- | --- |
| Hopper is missing on `/borrower/pact` | Mounted only in the ops shell, never in the borrower layout | Navigate to an ops route with `?director=1` first; the pill then survives navigation |
| Hopper appears in a shot meant to look like product | It is a presenter aid | Append `?director=0` |
| Intro did not play in beat 1 | Once per session (`fiapact.intro.seen`), or reduced motion, or `DYNAMIC=off`, or not built yet | Add **`?intro=1`** to replay it deliberately; if it still does not play, cut to the static card and log `intro: static fallback`. Never hand-animate |
| Intro overruns or stutters | 1,350 ms of overlay on a cold cache | Pre-warm `/` in pre-flight step 11; if it still stutters, record the static card |
| `Tu camino de niveles` / `/profile` not there | Not built (spec 011 is design-only until P1–P4 land) | Record the shipped trio, log `levels: shipped trio fallback`, and do not speak the ladder title |
| Ladder shows a cap the script does not | Fixture counters decide the level | The screen wins: say "valor de diseño del piloto" and read the number on screen |
| `Verificar nivel directo en devnet` 429s or times out | Public devnet RPC rate-limits browser IPs | Use `Probar con los datos del piloto` **and keep the `PILOTO` badge in frame**, or paste another devnet RPC in the field. Retry once, never loop on camera |
| Verifier returns `NO COINCIDE · NIVEL NO COINCIDE` | The account and the recomputed level genuinely disagree | **Stop the take.** That is the product being honest. Never edit it out, never scroll past it: either fix the seed, or make the divergence the point (the simulator beat exists for exactly this) |
| Someone asks on camera about `Niveles 4 y 5` | They are TBD by design, and the pilot repeats US$500 | Answer "por definir" and keep it in the cut |
| A toast covers the dock | Max 3 visible, newest first, auto-dismiss 5 s (8 s for warnings), paused while hovered | Do not hover; `Esc` dismisses the newest, or wait 5 s. Never click `×` on camera |
| `Fondear Pact` ran and the dock did not open | Self-opens **once per session** on the first `PactFunded` | `sessionStorage.clear()`, reload, re-run the beat, or click the collapsed pill |
| Level-up dialog missing in beat 12 | Fires **once per session per level** (`fiapact.levelup.<n>`) | `sessionStorage.clear()` + reload `/borrower` |
| Stepper still says `Enviado` after confirming delivery | The confirm sets local state only; it does not re-read the chain | **Do not click twice.** The beat's motion is the release strip + toast. If the shot needs `Liberado`, use the pinned trail — or reload and record the state you can actually get |
| Trail popup blocked | Pop-up blocked | Allow pop-ups for `localhost:3000`; or open `/pact/<ref>/trail` as a plain URL |
| Explorer link opens a dead page | Localnet links need `solana-test-validator` running | Pre-open in a background tab during pre-flight; if they are dead, they stay out of frame |
| `Marcar enviado` looks disabled | It requires the dispatch checkbox | Tick `Confirmo que entrego …` first |
| Officer page shows `No hay disputas abiertas.` | Clean fixture run, by design | Do not narrate a dispute |
| A number on screen disagrees with the script | You are looking at a re-seeded fixture | **Stop the take.** The script loses, the screen wins: fix the line in §6 and re-read the VO |
| Jargon appears in a borrower shot | `check:copy` was not green | Stop, run `pnpm --filter @fiapact/web check:copy`, fix, restart the take |

Mid-take rule: **one reset is cheaper than one lie.** If a beat cannot be saved in
≤ 5 s, stop, `sessionStorage.clear()`, reload the route, re-enter that beat only.

---

## 11. What the voiceover must never say

- "garantizado", "sin riesgo", "rendimiento", "inversionistas", "retornos".
- "banco", "financiera" — we are neither (`docs/compliance.md` §10).
- "en cadena" / "on-chain" / "en devnet" in Mode B. Only over a real read, and only
  when the signature or the decoded account is on screen.
- Any price, cap, or market figure that is not on screen or in a cited source. The
  working-capital gap is **TBD**: never spoken.
- A level cap without "valor de diseño del piloto" when the caption is not in frame.
- **A fourth or fifth cap.** `Niveles 4 y 5` are TBD.
- `Tu camino de niveles` or `Verificar nivel directo en devnet` while they are
  unbuilt.
- "probado al 100 % con los eventos": `DayClosed` does not publish `on_time`. The
  honest line is the screen's — reconstructed from the events **and** cross-checked
  against the account.
- "el resto de la app está en devnet" when only the verifier is.
- "crédito personal", "préstamo de consumo" for Andreína — she gets a Pact with a
  concrete purpose, paid to the school.
- "somos cumplidores" / "cumplimos la norma". The honest version: the pilot
  minimises data and screens before funding; production needs a licensed partner.
- "simulado", "datos de prueba" — in any form, on screen or spoken. Say `Piloto` for
  anything not live, and `Devnet` only when the proof is in the same frame.
  `dólares digitales de prueba` is the single allowed survivor.
- **Any competitor's name, and the name of the product whose progressive-level idea
  inspired this one.** Also no rail, scraper or voice vendor that is not integrated
  and visible on screen.
- And never: a number the screen does not show. If the catalog total is not
  `US$80,00` on the day, the VO changes — the script does not.

---

## 12. What changed, and why

| Change | Why |
| --- | --- |
| Levels became two beats: the borrower ladder (12) and the verifier (13) | The spec's own structure: one plain-Spanish story for Carmen, one recomputable proof for a judge. Compressed into one beat, one of them always looks like decoration |
| Beat 13 ends on `NO COINCIDE` before `Restaurar estado real` | The divergence is the honest part. A verifier that only ever says yes proves nothing, and the spec builds the simulator precisely to show it can say no |
| The ladder's fourth/fifth rung is now in the script, as `TBD` | `Config.level_limits` repeats US$500 for L4–L5 with conditions undefined. A video that shows three rungs and implies a fourth cap is inventing a product |
| Intro motion is now exact: 1,350 ms, four named stops, `Saltar`, `?intro=1` | Spec 011 §5 is a millisecond timeline. "≤1.4 s, TBD details" was enough to plan, not to record |
| The verifier has its own gate, separate from `MODE=live` | It is browser-direct by design, so it can be genuinely live while the app is fixture — and the video must say exactly that, not more |
| The spec's own cut order became the runbook's fallback order | Micro-motion → intro → curl → simulator → Proof 3. Following the builder's priority keeps the fallback and the build in step |
| Master re-timed to **2:51** across 16 beats — the runtime spec 011 §10.1 asks for — and the short cut to 1:58 across 12 cuts | Room for two levels beats, with the hero hold and the ~19 s verifier untouched |
| Labels are `Devnet` / `Piloto`; `Simulado` and `datos de prueba` are gone | Rafael's 15:00 decision. `Devnet` is a claim that needs a real read behind it; `Piloto` is the honest label for everything else — the Coco rail, screening, the agent, Andreína |
| `DayClosed` transparency note is a required on-screen element | Spec 011 §3 and §11 #2 make it the difference between a credible demo and an overclaim |
| Placement and the master runtime follow `specs/011` §10.1 rather than my earlier board | The spec is accepted (`13e8de0`), so its placement won: intro first, ladder after the daily close, verifier immediately before the closing card, 2:51 master. The only deviation is the VO language |
| The short cut no longer depends on a third-party rail | That rail is not integrated; `Pago Móvil vía Coco` is, simulated and labelled |
| Voiceover language: English → Venezuelan Spanish | The audience: the borrowers are Spanish-first |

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
intro: spec-011 motion (?intro=1) | static fallback
levels: spec-011 live | shipped trio fallback
verifier: devnet en vivo (POST api.devnet.solana.com seen) | piloto snapshot | not recorded
verdict shown: COINCIDE · NIVEL VERIFICADO (Devnet) | PILOTO · COINCIDE | both
labels: Devnet/Piloto clean | survivor still rendering: <route> <token>
beats that used a fallback:
explorer signature opened and verified before rolling (Mode A): yes | n/a
lines re-read against the screen (numbers):
```

Recorded, checked against §2 and §11, then — and only then — approved for
submission. Submission itself is Rafael's call, not the operator's.
