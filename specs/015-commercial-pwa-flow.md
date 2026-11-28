# Spec 015: Commercial Mobile PWA Guided Flow (`/start`)

**Status:** Design & IA spec — ready for execution (zero product code edited).  
**Target budget:** **< 90 minutes** (DeepSeek UI executor, before the **21:00 Caracas UI freeze**).  
**Canonical guided entry:** **`/start`** (short, memorable URL for both Spanish users and English-reading judges; recommended `start_url` for the separate PWA shell lane).  
**Personas:** **Carmen** (`Bodega Carmen`, merchant), **Distribuidora Aurora** (supplier), **Luis** (funder), and **Andreína** (salaried individual, screen-only) are **fictional pilot personas with test data** (`AGENTS.md` Rule 5). Solana Devnet / fixture test data only; zero real money.

> **Product direction:** Landing `/` (`specs/012-landing-showcase.md`) is the commercial teaser. Its primary mobile CTA hands off immediately into **`/start`**, a fast, visual, mobile-first guided flow that walks a judge or user through **Pilot Access → Purpose-Bound Request → Catalog Order → Custody & Delivery → Customer Sale → Daily Close → Bolívar Edge (Coco / Pago Móvil) → Public Proof**, reusing the existing `/borrower/*`, `/profile`, and `/audit` screens instead of rebuilding them.

---

## 1. Repo Reality Audit & Refutations

| Assumption / Idea | Verified Repo Reality | Verdict & Binding Fix |
| --- | --- | --- |
| Existing borrower & proof routes | Already built in `apps/web/app/`: `/borrower` (Carmen + `LevelLadder` + Andreína screen-only tab), `/borrower/catalog` (`FRS-IP13-SIL`, 40 forros, `proposalText`), `/borrower/pact` (`Stepper`, `ConfirmDeliveryDialog` M1, `MoneyTrailDock`), `/borrower/checkout` (3 tabs: QR, Pago Móvil/efectivo, **Pago Móvil vía Coco** via `CocoCheckoutEmbed`), `/borrower/daily-close` (Caracas date + split bar), `/borrower/restock` (reserve + kill switch, not on-chain), `/profile` (`#verificar-nivel`), `/audit` (zero-backend observatory). | **Reuse, do not duplicate.** Rebuilding 6 interactive routes inside `/start` exceeds 90 min and creates drift. `/start` owns only the lightweight onboarding entry (Steps 1–2) + an 8-step overview + a shared `<GuidedBar />` across existing routes. |
| "Registration" form with phone/ID | Zero backend services (`0` APIs, no DB). `AGENTS.md` Rule 5 & `docs/compliance.md` §5 ban PII on-chain and real customer onboarding in the pilot. | **Refuted as real signup.** Represent registration as **Acceso piloto**: pick fictional persona (**Carmen** active; **Andreína** `Solo pantalla · hoja de ruta`) with client-only `sessionStorage`. Zero PII inputs, zero fake auth writes. |
| Saying **"Coco Wallet"** in borrower UI | `apps/web/scripts/check-copy.mjs` enforces `BORROWER_JARGON` banning `/\bwallet\b/i`, `/\bbilletera\b/i`, `blockchain`, `hash`, `transaction`/`transacción`, `tx`, `on-chain`, `pda`, `pubkey`, and Base58 addresses on borrower and Coco surfaces. | **Refuted.** Inside `/start` and `/borrower/*`, ALWAYS write **"Pago Móvil vía Coco"** or **"Coco"**. Never write "Coco Wallet" or "billetera". Zero third-party logos (no Coco/bank/Solana SVGs without verified permission) and zero competitor names. |
| Bolívares & Coco role (`specs/013`) | `specs/013-bolivares-coco-solana.md` fixes the architecture: inside Fiapact everything is USDC on Solana; bolívares live only at the two edges (Edge 1: customer ordinary Pago Móvil in Bs → `record_offchain_sale`; Edge 2: Carmen Bs→USD via Coco + bridge/licensed partner → `daily_close`; Edge 3: supplier USD→Bs via Coco is **`Bloqueado / No verificado`**). Note: `specs/014-bolivar-connect-payout.md` covers a separate supplier payout lane. | **Aligned, zero overlap.** Reuse existing `CocoCheckoutEmbed` on `/borrower/checkout` (Tab 3) for the Coco Pago Móvil demo (`Piloto · En proceso`, manual reconciliation) and display one concise Spec 013 edge note explaining that bolívares stay at the edges and supplier Bs payout via Coco remains blocked. Do not edit `specs/012`, `specs/013`, `specs/014`, or `components/coco/**`. |
| Honesty labels (`lib/honesty-labels.ts`) | `check-copy.mjs` fails build/CI on rendered `"simulado/simulada/simulador"` or `"datos de prueba"`. Allowed rendered labels are **`Piloto` / `Modo piloto`** and **`Devnet`**. Disclosure **`"dólares digitales de prueba"`** is mandatory verbatim. | Import `PILOT`, `PILOT_MODE`, `DEVNET`, `clusterChip` from `apps/web/lib/honesty-labels.ts`. Never type retired labels anywhere under `app/start` or `components/start`. |

---

## 2. Canonical Flow Architecture (`/start`, 8 Steps, Reuse-First)

### Why `/start` over `/registro`
- **`/start` wins:** 5 characters, works cleanly for both English-reading judges and Spanish-speaking users, avoids implying a real KYC/PII signup (`/registro` invites judges to expect a backend registration form), and doubles cleanly as the PWA `start_url`.

### End-to-End 8-Step Map

```text
Landing (/) [Commercial teaser — Spec 012]
   │ CTA: "Abrir app piloto" -> /start
   ▼
Step 1: Acceso piloto          (/start · step=1)           [NEW — client selector, no PII]
Step 2: Pedir crédito          (/start · step=2)           [NEW — purpose + no-cash card]
Step 3: Catálogo y pedido      (/borrower/catalog?guided=1)[REUSE existing]
Step 4: Custodia y entrega     (/borrower/pact?guided=1)   [REUSE existing + M1 confirm modal]
Step 5: Cobrar venta           (/borrower/checkout?guided=1)[REUSE existing — QR / Pago Móvil]
Step 6: Cierre del día         (/borrower/daily-close?guided=1)[REUSE existing — Caracas close]
Step 7: Borde en Bs (Coco)     (/borrower/checkout?guided=1&tab=coco)[REUSE existing CocoCheckoutEmbed]
Step 8: Prueba y verificación  (/profile#verificar-nivel -> /audit)[REUSE existing browser verifier]
```

**Optional side link (never forced in the 8-step core):** `/borrower/restock` reachable from the existing bottom nav, explicitly badged `Piloto · no en cadena · solo tu reserva de ventas`.

### Guided State Mechanism (Zero Backend, Zero CLS)
- Entering `/start` sets `sessionStorage.setItem("fiapact.guided", "1")` and tracks completed steps in `sessionStorage` (`fiapact.guided.step`, values `1..8`).
- Navigating with `?guided=1` onto any `/borrower/*` route activates a compact `<GuidedBar />` (48px tall, docked **above** `BorrowerBottomNav` on mobile, inline top strip on desktop) showing:
  - Current step pill (`Paso 3 de 8 · Catálogo`)
  - 1-line Spanish action cue (`Elige 40 forros y revisa la custodia`)
  - Single primary next button (`Siguiente →`) + quiet `Salir` link back to `/start`.
- **Zero visual regression when not guided:** If `sessionStorage` does not have `fiapact.guided=1` and URL lacks `?guided=1`, `<GuidedBar />` renders `null` — keeping Spec 012 screenshots and direct `/borrower/*` navigation 100% untouched.

---

## 3. Language & Audience Decision

**Decision: Spanish-first (plain Venezuelan Spanish) across `/start` and `/borrower/*`, with zero bilingual text walls.**

- **Why:** `AGENTS.md` §4 and `docs/brand.md` §4 require plain Venezuelan Spanish with zero technical English in borrower screens. Duplicating every heading and button in ES+EN doubles mobile height and ruins the commercial product feel.
- **How English-reading judges stay oriented without polluting borrower UI:**
  1. Landing `/` (`specs/012`) and `/audit` / `/profile` provide the architectural/judge context.
  2. `/start` stays **100% plain Venezuelan Spanish** by default.
  3. **Optional enhancement (first item on the cut list):** A compact `ES | EN` toggle in `/start`'s top bar **only** that switches `/start`'s own step titles and the `<GuidedBar />` 1-line cue into plain non-jargon English (e.g., `Step 3/8 · Supplier catalog · Borrower UI stays in Spanish`). Never translate `/borrower/*` screens.

---

## 4. Mobile Wireframes & Exact Copy (360–390px Product-First)

Visual rules: flat `1px solid var(--line)` cards, zero gradients, zero `box-shadow`, zero neon, `>= 44px` tap targets, single primary CTA per viewport, Trust Blue (`--trust`) for custody/proof chips, `--signal` for primary CTA, `--state-ok` strictly for completed states.

### Screen A — `/start` · Step 1: Acceso piloto (Persona Picker)
```text
+------------------------------------------+
| MODO PILOTO · DEVNET    [Instalar app*]  |  <- slim 32px status bar (*optional PWA slot)
+------------------------------------------+
| Fiapact               Paso 1 de 8        |
| [==------]  (thin 3px progress track)    |
|                                          |
| Empieza sin clave ni papeleo             |  <- H1 (24px, crisp)
| Elige un perfil ficticio del piloto.     |  <- 1 line helper
|                                          |
| +--------------------------------------+ |
| | [ACTIVE] Bodega Carmen · Nivel 2     | |  <- selectable radio card (min-h 84px)
| | Tope US$250 · Comercio verificado    | |
| | Badge: Piloto                        | |
| +--------------------------------------+ |
| +--------------------------------------+ |
| | [MUTED] Andreína · Persona salarial  | |  <- disabled preview card
| | Compra productiva · cuotas fijas     | |
| | Badge: Solo pantalla · Hoja de ruta  | |
| +--------------------------------------+ |
|                                          |
| [ Continuar como Carmen  → ]  (48px CTA) |  <- advances to Step 2
|                                          |
| Ver mapa de los 8 pasos  ·  Ir a /audit  |  <- compact links
| Montos en dólares digitales de prueba.   |  <- 1-line disclosure
+------------------------------------------+
```
- **Exact copy:**
  - H1: `Empieza sin clave ni papeleo`
  - Helper: `Elige un perfil ficticio del piloto para ver el recorrido completo.`
  - Card 1: `Carmen · Bodega Carmen` / `Nivel 2 · tope US$250 por Pact · comercio ficticio` / badge: `{PILOT}`
  - Card 2: `Andreína · Persona con salario` / `Compra productiva y cuotas fijas` / badge: `Solo pantalla · Hoja de ruta` (disabled, non-selectable)
  - Primary CTA: `Continuar como Carmen`
  - Disclosure: `Personas y comercios ficticios · dólares digitales de prueba · sin datos personales.`

### Screen B — `/start` · Step 2: Pedir crédito con propósito
```text
+------------------------------------------+
| Fiapact               Paso 2 de 8        |
| [====----]                               |
|                                          |
| Pide mercancía, no efectivo              |  <- H1
| El monto va directo al proveedor.        |  <- 1 line helper
|                                          |
| +--------------------------------------+ |
| | Propósito elegido                    | |
| | ● Reposición de mercancía (Activo)   | |
| |   Distribuidora Aurora · tope US$250 | |
| | ○ Equipo o curso personal            | |
| |   Solo pantalla · Hoja de ruta       | |
| +--------------------------------------+ |
|                                          |
| +--------------------------------------+ |
| | Cómo se mueve tu crédito             | |  <- 3-icon horizontal flow strip
| | 1. Proveedor  2. Custodia  3. Ventas | |
| | Dinero en custodia del programa      | |
| | hasta que confirmes la entrega.      | |
| +--------------------------------------+ |
|                                          |
| [ Elegir producto del catálogo  → ]      |  <- navigates to /borrower/catalog?guided=1
| ← Volver a perfiles                      |
+------------------------------------------+
```
- **Exact copy:**
  - H1: `Pide mercancía, no efectivo`
  - Helper: `Cada Pact paga directo a un proveedor verificado. Nunca sale como efectivo libre.`
  - Flow strip caption: `El dinero queda en custodia del programa hasta que confirmes que llegó bien.`
  - Primary CTA: `Elegir producto del catálogo` → `/borrower/catalog?guided=1`

### Screens C–H — Guided Handoff Across Existing Screens (`<GuidedBar />`)

`<GuidedBar />` renders a single compact card/strip (max 2 lines + 1 primary button) without altering existing page content:

| Step | Route (Reused) | `<GuidedBar />` Badge | 1-Line Action Cue (Spanish) | Next Button Label → Target |
| :---: | --- | --- | --- | --- |
| **3** | `/borrower/catalog?guided=1` | `Paso 3/8 · Catálogo` | `Elige 40 forros de Distribuidora Aurora y revisa tu tope.` | `Ver custodia →` → `/borrower/pact?guided=1` |
| **4** | `/borrower/pact?guided=1` | `Paso 4/8 · Custodia` | `El dinero espera hasta que confirmes que la mercancía llegó bien.` | `Cobrar venta →` → `/borrower/checkout?guided=1` |
| **5** | `/borrower/checkout?guided=1` | `Paso 5/8 · Venta` | `Cobra una venta y mira cómo una parte abona sola a tu Pact.` | `Cierre del día →` → `/borrower/daily-close?guided=1` |
| **6** | `/borrower/daily-close?guided=1` | `Paso 6/8 · Cierre` | `Liquida lo cobrado por Pago Móvil o efectivo con hora de Caracas.` | `Ver riel en Bs →` → `/borrower/checkout?guided=1&tab=coco` |
| **7** | `/borrower/checkout?guided=1&tab=coco` | `Paso 7/8 · Bolívares` | `Bolívares solo en los bordes (Pago Móvil vía Coco · modo piloto). Pago al proveedor bloqueado.` | `Verificar prueba →` → `/profile#verificar-nivel` |
| **8** | `/profile#verificar-nivel` & `/audit` | *(OpsShell — no borrower bar; link in `/start` map)* | Judge clicks **`Verificar nivel directo en devnet`** on `/profile`, then inspects **`/audit`**. | — |

### Screen I — `/start#pasos` (Collapsible / Compact 8-Step Jump Map)
Below the Step 1/2 card on `/start`, render a compact vertical list of all 8 steps (each 48px high, single-line title + status pill `Piloto` / `Devnet` / `Bloqueado` + direct link) so Rafael or a judge can jump straight to any step in 1 tap during a 2-minute demo. Include one honest footer link to `/borrower/restock` (`Opcional: reposición automática · Piloto, no en cadena`).

---

## 5. Real vs. Screen-Only Truth Matrix

Every surface must enforce this split without exception:

| Capability | Classification | Exact Label on Screen | Honest Boundary |
| --- | --- | --- | --- |
| Pilot access & purpose pick (`/start`) | **Screen-only (`sessionStorage`)** | `Piloto` / `Modo piloto` | Fictional personas only; zero backend, zero PII, zero on-chain writes. |
| Deployed Solana program & public verification (`/profile`, `/audit`) | **Real on Solana Devnet** *(when `MODE=live`; `Piloto` in fixture mode)* | `Devnet` (live) / `Piloto` (fixture) | Program `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G` (23 instructions, 29 events). Browser-direct RPC verification with no backend. |
| Catalog order, custody, delivery confirm, sale, daily close (`/borrower/*`) | **Fixture / Devnet test USDC** | `Piloto` (fixture) / `Devnet` (live) | Zero real funds; mandatory disclosure **`dólares digitales de prueba`** kept verbatim; zero borrower cash-out. |
| Coco Pago Móvil rail (`/borrower/checkout` Tab 3) | **Pilot / manual reconciliation** | `Piloto` · `En proceso` | No real bolívares move; never claims finality; bolívares exist only at the edges (`specs/013`). |
| Supplier Bs payout via Coco | **Blocked / unverified** | `No verificado` · `Bloqueado` | Explicitly disabled; never promised as active in this flow. |
| Andreína (individual salaried flow) | **Screen-only roadmap** | `Solo pantalla · Hoja de ruta` | Disabled CTA; requires legal review (`docs/compliance.md` §4b). |
| Restock agent (`/borrower/restock`) | **Pilot, not on-chain** | `Piloto` · `Solo tu propio dinero` | Never touches funder capital; visible red kill switch. |

---

## 6. DeepSeek Executor Ownership, PWA Boundary & Acceptance Criteria

### Exact File Ownership (Zero Overlap With Other Lanes)
**Create (owned exclusively by this lane):**
- `apps/web/lib/start/steps.ts` — Typed 8-step manifest (titles, routes, Spanish cues, optional EN cues, honesty labels imported from `lib/honesty-labels.ts`).
- `apps/web/components/start/start.module.css` — Flat mobile-first styles (`1px solid var(--line)`, `>= 44px` targets, zero gradients/shadows/glow, responsive `320px–430px+`).
- `apps/web/components/start/start-flow.tsx` — `"use client"` Steps 1–2 interactive picker + 8-step jump map + optional `beforeinstallprompt` button slot.
- `apps/web/components/start/guided-bar.tsx` — `"use client"` Compact `<GuidedBar />` mounted on `/borrower/*` only when guided mode is active (`?guided=1` or `sessionStorage`).
- `apps/web/app/start/layout.tsx` — Isolated borrower-safe shell (`MODO PILOTO · DEVNET` bar, wordmark `Fiapact`, mandatory `"dólares digitales de prueba"` footer, zero technical jargon).
- `apps/web/app/start/page.tsx` — Server route rendering `<StartFlow />`.

**Minimal edits to existing files (strictly bounded):**
1. `apps/web/app/borrower/layout.tsx` — Mount `<GuidedBar />` right above `<BorrowerBottomNav />` (renders `null` outside guided mode; keep `"dólares digitales de prueba"` verbatim).
2. `apps/web/app/borrower/checkout/page.tsx` & `checkout-panel.tsx` *(optional; cut #3 if tight)* — Accept optional `initialMode?: "qr" | "movil" | "coco"` from `?tab=coco` so Step 7 opens Tab 3 directly.

**Do NOT touch:**
- `specs/012-landing-showcase.md`, `specs/013-bolivares-coco-solana.md`, `specs/014-bolivar-connect-payout.md`, `docs/**`
- `apps/web/app/page.tsx` (owned by Spec 012 lane — coordinate 1-line CTA link to `/start`)
- `apps/web/components/coco/**`, `apps/web/lib/rails/coco/**`
- `apps/web/public/manifest.*`, service worker files, `apps/web/app/layout.tsx` metadata (owned by the separate PWA shell lane)
- Dirty workspace files (`apps/web/next-env.d.ts`, `.taste-skill/`, `specs/009-dynamic-ui.md`).

### PWA Shell Integration Contract (Handoff Only)
- This lane builds **zero** manifest or service worker files.
- Provide the PWA lane with:
  1. Recommended `start_url: "/start"` (fallback `"/borrower"`).
  2. One progressive-enhancement slot in `/start`'s top bar (`Instalar app` button shown **only** if browser fires `beforeinstallprompt` and app is not already in `display-mode: standalone`; hidden otherwise with zero layout shift).

### Observable Acceptance Criteria
- [ ] **Gates exit 0:** `pnpm --filter @fiapact/web check:copy`, `pnpm --filter @fiapact/web typecheck`, and `pnpm --filter @fiapact/web build` all pass with zero new dependencies.
- [ ] **Borrower jargon & compliance clean on `/start`:** `rg -i '\b(wallet|billetera|blockchain|transaction|transacci[oó]n|tx|hash|on-chain|pda|pubkey|simulad|datos de prueba|banco|financiera|rendimiento|garantizado|usdt|inversionista)\b' apps/web/app/start apps/web/components/start apps/web/lib/start` returns **zero matches** (comments excluded).
- [ ] **Responsive zero overflow:** At **`320px`**, **`360px`**, **`390px`**, and **`430px`** widths on `/start` and every guided `/borrower/*` route, `document.documentElement.scrollWidth <= window.innerWidth`.
- [ ] **Touch targets:** Every button, persona card, and `<GuidedBar />` action measures `>= 44×44px` (`min-height: 44px`).
- [ ] **Zero CLS (`0.00`):** No layout shift on `/start` mount, install-button reveal, or `<GuidedBar />` render; when `<GuidedBar />` is active on mobile, page bottom padding clears both bars so no CTA is obscured.
- [ ] **Keyboard, reduced motion & kill switch:** Full `Tab`/`Enter`/`Space` navigation with visible `:focus-visible`; works identically static under `prefers-reduced-motion: reduce` and `NEXT_PUBLIC_FIAPACT_DYNAMIC=off`.
- [ ] **Non-guided isolation:** Visiting `/borrower` directly without `?guided=1` (clean `sessionStorage`) renders zero `<GuidedBar />` chrome.

---

## 7. 90-Minute Execution Plan & Strict Cut List

| Window | Deliverable |
| --- | --- |
| **0–20 min** | Create `lib/start/steps.ts`, `app/start/layout.tsx`, `components/start/start.module.css`. |
| **20–50 min** | Build `components/start/start-flow.tsx` (Steps 1–2 + 8-step jump map) and `app/start/page.tsx`. |
| **50–70 min** | Build `components/start/guided-bar.tsx` and wire into `app/borrower/layout.tsx` (+ optional `?tab=coco` on `/borrower/checkout`). |
| **70–90 min** | Run `check:copy`, `typecheck`, `build`; verify `320/360/390/430px`, keyboard, reduced-motion, `DYNAMIC=off`. |

### Cut Order If Time Runs Short
1. **Cut 1st:** `ES | EN` language toggle on `/start` → ship 100% Spanish-first.
2. **Cut 2nd:** `beforeinstallprompt` interactive install button → omit dynamic install prompt and let the PWA lane handle install chrome.
3. **Cut 3rd:** `?tab=coco` auto-select in `/borrower/checkout` → `<GuidedBar />` Step 7 links to `/borrower/checkout?guided=1` with cue `"Toca la pestaña Pago Móvil vía Coco"`.
4. **Cut 4th:** Step 1↔2 two-screen wizard split → collapse Steps 1–2 into one clean scrollable `/start` screen with Carmen selected + 1 primary CTA `Elegir producto del catálogo` → `/borrower/catalog?guided=1`.

**Never cut:** (a) `/start` entry with fictional-persona honesty & zero PII, (b) reuse of existing `/borrower/*` + `/profile` + `/audit` routes, (c) `Piloto`/`Devnet` labels + `"dólares digitales de prueba"` disclosure, (d) zero borrower jargon (no "Coco Wallet"), (e) `320/360/390/430px` zero overflow & `44px` tap targets, (f) `check:copy` + `typecheck` green.
