# Spec 009: Dynamic Interface Layer (floating panels, popovers, toasts, modals, motion)

Status: **design spec, not implemented. Drop-in proposal for `specs/009-dynamic-ui.md`.** Written 2026-11-28 (Caracas, UTC-4) by Trompi's research executor for Rafael. Nothing in the repo was edited to produce it.

This spec adds a **presentation layer** on top of the screens that `specs/004-demo-experience.md` already defines. It changes **no on-chain behaviour, no instruction, no route, no mandatory phrase and no forbidden-vocabulary rule**. It aligns with `specs/003-execution-review.md` (event names), `docs/brand.md` (restraint), `docs/judging-checklist.md` (what is scored) and the code that exists today in `apps/web` (checked read-only on 2026-11-28 at HEAD `8f108ed` plus uncommitted lanes).

> **Design thesis (lead with the answer):** Judges and local viewers should *watch money move*. Today the money trail is a static diagram (plus one looping packet in `CapitalRail`). Spec 009 makes the UI **react to real events**: a toast when an on-chain event lands, a stepper that advances, a floating money-trail panel that stays on screen while roles change, a custody-release animation that plays **only when `EscrowReleased` (or `OrderRefunded`) is observed**, and confirmation modals around the irreversible buttons. Every motion is driven by an event or an adapter result, never by a timer pretending something happened.

---

## 1. Gap Analysis: what 004 says and what exists

| # | Finding (read-only check of `apps/web`, 28 Nov) | Consequence for this spec |
| --- | --- | --- |
| 1 | 004 specifies **status steppers, countdowns, one dispute modal, one confirmation modal, kill-switch buttons, filters and the Money Trail** as content, but gives **no behaviour** (no transitions, no event feedback, no floating or popover elements). The words "floating", "popover", "toast" and "animation" do not appear. | This spec is the first place the dynamic layer is written down. It is additive. |
| 2 | `motion` is **already a dependency** (`apps/web/package.json`, pinned `14.14.0`), with tokens in `lib/motion/tokens.ts` (durations 0.16 / 0.28 / 0.5 / 1.1 s, ease `[0.22,1,0.36,1]`, `PRESS_SPRING`) and primitives in `components/motion/` (`Press`, CSS-only `Reveal` / `Stagger`, `CapitalRail`). House rule already written there: transform/opacity/SVG only, everything honours `useReducedMotion`. | Reuse these. Do not add a second animation library. |
| 3 | **No modal, dialog, popover, tooltip or toast exists** in `apps/web` (grep for `role="dialog"`, `<dialog`, `aria-modal`, `toast`, `popover` returns nothing). The "confirmation modal" required by 004 §5.1 is currently an inline card on `/borrower/pact`. `Radix` is not installed. | New client components are needed. They must not touch server pages beyond mounting an island. |
| 4 | `ActionButton` already reports honest statuses (`simulated`, `unsigned`, `submitted`, `rejected`) and never claims a chain write it did not make (spec 006 C1). | All feedback (toast, dock, animation) must inherit that honesty: **`simulated` results get a visible "Simulado" tag**; nothing shows a green "done" for a result that was not `submitted` and observed. |
| 5 | The shipped theme is **off-black with a brass signal** (`--bg #0a0a0a`, `--signal #e0a95b`, `--state-ok #14f195`), already compliant with "no neon glow, no heavy gradients". 004 §5.4 / `docs/brand.md` describe near-white neutrals and "daylight contrast for a cheap Android". | Not a blocker for this spec (we change no colors), but flagged as **Open decision O3** for Rafael. |
| 6 | `scripts/check-copy.mjs` (`pnpm --filter @fiapact/web check:copy`) already enforces borrower jargon, forbidden vocabulary and mandatory phrases across `app/`, `components/` and `lib/`. | It is the main acceptance gate here. New copy must pass it before every commit. |
| 7 | `components/borrower/countdown.tsx` and `components/supplier/custody-clock.tsx` already tick once a second; `components/audit/*` already renders events. | Extend, do not duplicate. |

---

## 2. Inherited invariants (non-negotiable; copied from 004 / brand / AGENTS)

1. **Mandatory phrases stay verbatim and in the places 004 §5.1 names**: `custodia del programa hasta que confirmes` (catalog proposal card, `/borrower/pact` status banner, `/supplier` custody tooltip); `catálogo de proveedores verificados` (catalog subtitle, funder badge); `reposición automática dentro de tus topes` (restock subtitle and policy summary; extended: `...; tú confirmas lo que llega`); `Confirma solo si revisaste la mercancía.` (**immediately above the release button inside the confirmation modal**); `dólares digitales de prueba` (funding, reserve, footer disclosures). If a phrase moves into a modal, **keep the string where `check:copy` expects it** (import the constant into the modal; do not relocate the literal).
2. **Forbidden vocabulary** (004 §5.2) applies to every new string, toast, tooltip, aria-label and alt text, in Spanish and English. In particular never `USDT`, never return/yield language, never "custodian/custodio", never reputation points.
3. **Borrower surfaces** (`app/borrower/**` and borrower components, including the borrower variant of every dynamic element) show **no** `wallet`, `blockchain`, `transaction`, `tx`, `hash`, `on-chain`, `PDA`, base58 addresses, signatures or explorer links. Borrower toasts and the borrower dock use plain Venezuelan Spanish only.
4. **Visual restraint**: no neon glow, no `box-shadow` for depth, no `filter: blur`, no backdrop blur, no gradients beyond one flat accent. Overlay = flat 60% black. Green (`--state-ok`) only for states: paid, delivered, released, closed, level up. Amber/red never softened and never animated into something cute.
5. **Logo**: wordmark `Fiapact` only. No SVG logo, no mark, no animated logo until Rafael picks a v4 direction (see O1).
6. **Honest labelling**: cluster badge stays visible; fixtures carry `Datos de prueba`; simulated actions carry `Simulado`; Andreína stays **screen-only** (no toast, no dock, no animation implies a chain write for her; disabled CTAs say `Demostración visual · no activo en piloto`).
7. **Persona and numbers**: only the fixture cast and numbers from 004 §2 and §5.3 (Carmen, Luis, Distribuidora Aurora; 40 × US$2.00 = US$80.00; 30 sold; 10 left; agent order 30 for US$60). No new figures. Findex numbers only as in `docs/demo-script.md`.
8. **No new instruction, event, route-level data requirement or backend.** The only new route is the optional pop-out (`/pact/[pactId]/trail`, §6.3) and it is read-only.

---

## 3. Dynamic element catalogue

Eleven elements. IDs are used by the per-screen matrix (§4) and the cut order (§9).

### D1. Event bus (the single source of truth for all dynamics)

A small client store in `lib/dynamic/event-bus.ts`.

```ts
type UiEvent = {
  id: string;                    // `${signature}:${index}` or `sim:${uuid}`
  name: CanonicalEvent;          // names from EVENT_GLOSS (spec 003 §4.4)
  pactRef?: string; orderRef?: string;
  origin: "quien-pide" | "proveedor" | "fondeador" | "oficial" | "agente";
  amount?: string;               // already formatted by lib/chain/format
  signature?: string;            // ops/audit only, never rendered on borrower
  source: "chain" | "simulated"; // "simulated" = adapter answered status "simulated"
  at: number;                    // ms, client clock, for ordering only
};
```

Rules:
- **Live mode** (`AppConfig.mode === "live"`): a poller (`getSignaturesForAddress(programId, { until })`, then decode with the SDK `events.ts`) every **1.5 s on localnet, 4 s on devnet**, pausing when `document.hidden`. Events older than the session start are **not** replayed as toasts (the audit page has its own ledger).
- **Fixture mode**: no automatic events. The bus emits only when `ActionButton.onResult` returns, with `source: "simulated"`. Every UI element fed by such an event shows the `Simulado` tag.
- De-duplicate by `id`. Cap queue at 20. Never synthesize a `chain` event.
- A global flag `NEXT_PUBLIC_FIAPACT_DYNAMIC=off` makes the provider render children only (instant fallback if anything misbehaves on demo day).

### D2. Event toasts

Stack of at most **3**, bottom-right on desktop, top-center on `<640px`, `aria-live="polite"`. Auto-dismiss 5 s (8 s for amber/red), hover pauses, swipe or `Esc` dismisses. Enter: translateY 12px→0 + opacity, `DURATION.base`; exit: opacity, `DURATION.fast`. Anatomy: state dot (green/amber/red/neutral), one sentence, origin pill (`Quien pide`, `Proveedor`, `Fondeador`, `Oficial`, `Agente`), optional `Simulado` tag, and on **ops/audit only** a "Ver prueba" link using the existing cluster-aware `explorerTxUrl`. The sentence comes from the copy table in §5. Toasts never contain a hash or address text on borrower surfaces.

### D3. Floating money-trail dock ("Rastro del dinero")

A fixed panel that **stays on screen while the user changes pages/roles**.
- **Collapsed**: pill, height 40px: state dot + `En custodia · US$80,00` (current stage + amount).
- **Expanded**: 340px wide card: the five money-trail stages from 004 §7 (`Fondeado → En custodia → Enviado → Liberado / Reembolsado → Pagos`) as the existing `CapitalRail` (reuse; feed it the same legs the `/pact/[pactId]` page renders), the amount sitting in the current vault, a progress bar of repaid vs outstanding, and (ops only) "Ver prueba" per stage.
- **Behaviour**: draggable by its header (motion `drag`, constrained to viewport, snaps to nearest corner on release, position kept in `sessionStorage`); `Esc` collapses; on `<640px` it becomes a bottom sheet (no drag). Opens itself once on the first `OrderEscrowed` of the session, then respects the user's choice.
- **Borrower variant** (`/borrower/**`): title `Dónde está tu dinero`, three stops only (`Guardado para tu pedido`, `Enviado`, `Pagado al proveedor`), no links, no signatures, no addresses.
- **Where**: `/funder` (after funding), `/pact/[pactId]`, `/supplier`, `/officer`, `/audit`, borrower variant on `/borrower/pact`. Never on `/login`, never for Andreína.
- **Pop-out (stretch, §6.3)**: button "Abrir en ventana aparte" opens `/pact/[pactId]/trail` in a small `window.open` popup so the recording can show two windows side by side (e.g. Aurora's screen + the trail).

### D4. Custody release animation (the hero moment)

Plays inside the dock and inside the `/pact/[pactId]` money trail when the bus receives `EscrowReleased` (or `DeliveryConfirmed` followed by `EscrowReleased`). Timeline (ms, total ≈1200):

| t | What moves | Rule |
| --- | --- | --- |
| 0 | Vault node `En custodia · US$80,00` gets a 1-pulse outline (transform scale 1→1.02→1) | single pulse, no loop |
| 100–700 | A 10×4 px packet (signal color) travels the rail from the vault node to the `Distribuidora Aurora` node (SVG `y`/`x`, `EASE`) | transform only |
| 700–1100 | Vault amount tweens 80,00 → 0,00; Aurora amount tweens 0,00 → 80,00 (`AnimatedAmount`, D6) | end values equal the decoded event amount, never an interpolation target of our own |
| 700 | Aurora node border + stage label switch to `Liberado` in `--state-ok` | green because it is a state |
| 1100 | Toast D2 fires; stepper marks `Pagado completo` | |

- **Refund variant** (`OrderRefunded (NotShipped)`): packet travels **back** to the funder node, stage label `Reembolsado` in neutral/amber, **never green**, copy per §5.
- **Reduced motion**: no packet; instant state swap plus a 600 ms background highlight fade.
- **Honesty**: in fixture mode the whole sequence wears a `Simulado` tag and the dock caption reads `Simulado · datos de prueba`.

### D5. Stepper transitions

Borrower stepper on `/borrower/pact` (`En revisión → Buscando fondeo → Pagado y en custodia → Enviado → Entregado → Pagado completo`) and the supplier/officer order stepper. Active dot moves with a shared `layoutId` (transform), connector fills with `scaleX` (`DURATION.slow`), completed steps draw a check (SVG `pathLength`, `DURATION.base`). Step change is driven by pact/order state read from the adapter; a state *downgrade* (e.g. `Cancelled`) swaps to amber/neutral without a draw animation.

### D6. Animated numbers, progress and row flash

- `AnimatedAmount`: tabular-nums count between old and new value over 400 ms, `aria-hidden` while tweening plus an `sr-only` final value. Used for vault balances, `on_hand`, repaid/outstanding, supplier counters (`Entregas liberadas`).
- Repayment bar: `transform: scaleX` with `transform-origin: left`.
- Row flash: when `SkuSold`, `SaleSplit`, `DayClosed`, `LineFrozen` etc. update a table row, the row background fades from `--surface-3` (neutral) or `--warn-bg` / `--alert-bg` (honesty states) to normal over 1.2 s. No yellow-highlighter, no glow.

### D7. Modals (Radix Dialog)

Flat overlay (60% black), 12px radius, focus trap, `Esc`, return focus to trigger. `Enter` duration `DURATION.base` (opacity + 8px translate). Inventory:

| ID | Modal | Screen | Notes |
| --- | --- | --- | --- |
| M1 | **Confirmar entrega** | `/borrower/pact` | Title `¿Llegó tu pedido?`. Body: items and amount in plain words. **`Confirma solo si revisaste la mercancía.` directly above the primary button.** Primary `Llegó bien, es lo que pedí`; secondary `Todavía no`. On success D4 plays behind the closing modal. |
| M2 | **Hay un problema** | `/borrower/pact` | Reason radios (`ShortQuantity`, `WrongItem`, `Damaged` shown as plain Spanish), optional test photo, confirm. Copy: `Avisamos al oficial. El dinero sigue guardado hasta que decida.` |
| M3 | **Fondear Pact** (sheet) | `/funder` | Calm, numeric. Shows borrower kind and level, supplier with KYB badge, the SKU line, amount in `dólares digitales de prueba`, and `El programa paga a Distribuidora Aurora, no a Carmen.` No yield language. Primary `Fondear Pact`. On success dock opens. |
| M4 | **Apagar reposición automática** | `/borrower/restock`, `/officer` | Confirms `revoke_restock_policy`; button label stays `Apagar reposición automática`; after success the panel turns grey with `Reposición automática apagada. No se hará ningún pedido nuevo.` |
| M5 | **Fallo definitivo (resolver disputa / pausar agentes / congelar)** | `/officer` | Two-step: summary of the all-or-nothing effect, then confirm. Buttons `Liberar al proveedor (100%)` / `Devolver al origen (100%)` keep their 004 labels. |
| M6 | **Subiste de nivel** | `/borrower/pact` | Small, once per level change: `¡Subiste a Nivel 2! Ahora puedes pedir hasta US$250 por Pact.` (design value). No points, no confetti, no glow. |

### D8. Popovers and tooltips (Radix Popover / Tooltip)

| ID | Trigger | Content | Screen |
| --- | --- | --- | --- |
| P1 | "¿Cómo funciona la custodia?" | Mandatory phrase `custodia del programa hasta que confirmes` + 2 plain steps | `/borrower/catalog`, `/supplier` (**this is the 004 "custody tooltip"**) |
| P2 | "¿Por qué pidió esto?" on an agent order | The agent explanation template with real numbers (sold 30, left 10, reorder point 10, daily cap US$80) | `/borrower/restock`, `/audit` |
| P3 | `agente` pill | `Reserva de ventas propias`; `Pedido hecho por la reposición automática dentro de tus topes` (borrower) | `/audit`, `/borrower/restock` |
| P4 | Event row (ledger) | Spanish gloss + canonical English event name side by side (as `eventGloss` already does) | `/audit` |
| P5 | Truncated address/signature | Copy button; on copy a 1.5 s `Copiado` micro-label (no toast) | ops, audit only |
| P6 | Disabled CTA (Andreína) | `Demostración visual · no activo en piloto` | `/borrower` (Andreína tab), `/funder` preview |
| P7 | Supplier KYB badge, level cap, SKU code | Short definitions in plain words | `/funder`, `/supplier`, `/borrower` |

### D9. Agent activity feed

On `/borrower/restock` and `/audit`: new agent entries enter with a staggered reveal of the three clauses of the explanation (sold → left → ordered), a one-time `agente` pill pulse, then settle. After `RestockPolicyRevoked` or `AgentsPausedChanged(true)`, the feed header turns grey and shows the revoked copy. No "typing" effect, no fake thinking dots: the explanation is already computed.

### D10. Audit "Verificar" sequence

Clicking **Verificar** runs the two existing client-side proofs and **visualizes them**: three hash rows (`computed`, `PurchaseOrder.lines_hash`, `Pact.invoice_hash`) slide into alignment and resolve to green `COINCIDE`; then the level replay list ticks event by event (`PactEvaluated`, `DeliveryConfirmed`, `LevelChanged`, ...) ending in green `NIVEL VERIFICADO`. Any mismatch resolves red `NO COINCIDE` immediately with no celebratory motion. The proofs themselves are unchanged (004 §7); the animation only reveals results already computed. Reduced motion: results appear at once.

### D11. Role hopper (presenter aid)

A floating pill at bottom-center with `Carmen · Luis · Aurora · Oficial · Auditoría` that routes to `/borrower/pact`, `/funder`, `/supplier`, `/officer`, `/audit` without going through the landing. Labelled `Modo demostración`. Hidden by default; enabled by `?director=1` (stored in `sessionStorage`), **never rendered in the borrower layout** to keep that surface isolated and jargon-free. Its job is to make a one-take recording possible.

---

## 4. Per-screen matrix (004 screens B1-B6, W1-W6, landing)

| Screen | Dynamic elements | Trigger | Notes |
| --- | --- | --- | --- |
| **B1** `/borrower` | Profile toggle underline (shared layout), card crossfade (D5 pattern); P6 on disabled Andreína CTAs; P7 level cap; M6 on `LevelChanged` | Tab click / event | Andreína tab: persistent `Solo pantalla · hoja de ruta (requiere revisión legal)` banner, no toasts, no dock, no chain-like feedback |
| **B2** `/borrower/catalog` | Category chip transition; D6 total (`40 × US$2.00 = US$80.00`) updates with the quantity picker; proposal card reveal; P1; CTA feedback via `ActionButton` states + toast | Interaction | Phrase `custodia del programa hasta que confirmes` stays on the proposal card |
| **B3** `/borrower/pact` | **D5 stepper**, countdown ring, **M1**, **M2**, **M6**, borrower dock (D3), **D4** (plain-language), D2 toasts | `OrderEscrowed`, `OrderShipped`, `DeliveryConfirmed`, `EscrowReleased`, `OrderRefunded`, `DisputeOpened`, `LevelChanged` | Status banner keeps `custodia del programa hasta que confirmes` |
| **B4** `/borrower/checkout` | Simulated scan sequence (`Escaneando…` → `Cobrado`, labelled `Simulado`), **sale split bar** (segments to Luis, Fiapact fee, Carmen scale in with 80 ms stagger), `on_hand` D6 countdown, D2 toast | `SaleSplit` + `SkuSold` | Pago Móvil / efectivo tab: no scan, honest `se liquida en el cierre del día` |
| **B5** `/borrower/daily-close` | Caracas clock, completing ring on `Cerrar el día`, amber state for overdue (single pulse, no loop), frozen notice from the copy kit | `DayClosed`, `LineFrozen` | Frozen copy verbatim from 004 §5.3 |
| **B6** `/borrower/restock` | D9 feed, P2, P3, reserve meter fill, **M4**, revoked state | `OrderPlaced (RestockAgent)`, `RestockPolicyRevoked` | Subtitle and policy summary keep `reposición automática dentro de tus topes`; reserve label and `dólares digitales de prueba` stay |
| **W1** `/login` | KYC/AML checklist ticks one by one (<=900 ms total), labelled `Simulado` | Page load | No wallet UI, no extension prompt |
| **W2** `/funder` | Card press (existing `Press`), SKU detail expand (accordion), **M3**, dock opens after success, toasts, P7, P6 on Andreína preview | `PactFunded` + `OrderEscrowed` | Badge `catálogo de proveedores verificados` unchanged |
| **W3** `/pact/[pactId]` | Money trail with **D4**, D6 repayment bar and per-SKU row flash, dock mirrors, pop-out button (stretch) | `EscrowReleased`, `SaleSplit`, `SkuSold`, `OrderRefunded` | Percent copy from 004 §5.3 (`Este Pact se ha cobrado un 42 %...`) |
| **W4** `/supplier` | Incoming order card slide-in + `Nuevo` pill, vault balance D6, **P1 as the custody tooltip**, ship sheet (modal with optional photo), counters tick (`Entregas liberadas`) | `OrderEscrowed`, `OrderShipped`, `EscrowReleased` | Phrase `custodia del programa hasta que confirmes` in the tooltip |
| **W5** `/officer` | **M5** around irreversible actions, M4 for the agent brake, hash preview popover (P5) for dispute evidence, global pause as a distinct red control | `DisputeOpened`, `DisputeResolved`, `LineFrozen`, `AgentsPausedChanged` | Labels from 004 §3.2 unchanged |
| **W6** `/audit` | New ledger rows slide in at the top with a 1.2 s flash and header counter D6, **D10**, P2/P3/P4/P5, filter pills with layout animation, money trail with D4 | Poller events | Zero backend, zero indexer invariant untouched; "Ver prueba" links stay cluster-aware |
| **Landing** `/` | Role cards with `Press`, D11 enabled via `?director=1` | | Top banner `PILOTO MVP · LOCALNET · DATOS DE PRUEBA` unchanged |

---

## 5. Event → feedback map and copy kit

All strings are Spanish, plain, and pass `check:copy`. `{amount}` is formatted by `lib/chain/format`. Borrower strings contain no jargon; ops strings may mention signatures only via the "Ver prueba" link.

| Event | Rail / stepper effect | Borrower toast | Ops / funder / audit toast |
| --- | --- | --- | --- |
| `PactFunded` | Stage `Fondeado` lights | `Tu Pact ya tiene fondeo.` | `Pact fondeado · {amount} en dólares digitales de prueba.` |
| `OrderEscrowed` | `En custodia`; supplier card appears | `Pagado y en custodia. El dinero está en custodia del programa hasta que confirmes.` | `Pedido en custodia · {amount} esperan el envío.` |
| `OrderShipped` | `Enviado` | `Distribuidora Aurora avisó que despachó tu pedido. Revísalo al recibirlo.` | `Distribuidora Aurora marcó el pedido como enviado.` |
| `DeliveryConfirmed` + `EscrowReleased` | **D4**; `Pagado completo` | `Listo: confirmaste la entrega. Distribuidora Aurora ya cobró {amount}.` | `Custodia liberada · {amount} pagados a Distribuidora Aurora.` |
| `OrderRefunded` | D4 refund variant; Pact `Cancelled` | `Distribuidora Aurora no envió a tiempo. El dinero volvió a quien lo fondeó.` | `Pedido reembolsado por no envío · {amount} devueltos al fondeador.` |
| `DisputeOpened` | Order `Disputado` amber | `Avisamos al oficial. El dinero sigue guardado hasta que decida.` | `Disputa abierta · el oficial debe resolver todo o nada.` |
| `DisputeResolved` | Liberado or Reembolsado | `El oficial ya resolvió tu caso.` | `Disputa resuelta · {resultado}.` |
| `SaleSplit` + `SkuSold` | Per-SKU row flash, repayment bar | `Venta cobrada. Una parte ya se fue a devolver tu Pact.` | `Venta por QR · {amount} repartidos; quedan {pendiente} por cobrar.` |
| `DayClosed` | Close ring completes | `Cerraste el día. Estás al día.` | `Cierre del día registrado.` |
| `LineFrozen` | Amber state | `Tu línea está pausada porque quedó un cierre pendiente. Aún puedes pagar lo que debes; cuando estés al día, el oficial la reactiva.` | `Línea congelada · se siguen aceptando pagos.` |
| `LevelChanged` | M6 | `¡Subiste a Nivel 2! Ahora puedes pedir hasta US$250 por Pact.` *(design value)* | `Nivel actualizado a 2.` |
| `OrderPlaced (RestockAgent)` | D9 entry | `Vendiste 30 forros desde el último pedido; te quedan 10; pedí 30 a Distribuidora Aurora por US$60, dentro de tu tope diario. Queda en custodia del programa hasta que confirmes.` | `Agente · pedido de reposición por {amount} desde la reserva de ventas propias.` |
| `RestockPolicyRevoked` | Feed turns grey | `Reposición automática apagada. No se hará ningún pedido nuevo.` | `Política de reposición apagada.` |
| `AgentsPausedChanged(true)` | Global badge | `Reposición automática apagada. No se hará ningún pedido nuevo.` | `Todos los agentes están en pausa.` |

If an adapter result is `simulated`, append the tag `Simulado` to the toast. If `unsigned` or `rejected`, show the existing `ActionButton` honest text, in amber/red, and **no** state transition.

---

## 6. Implementation note (Next.js 16 / React 19)

### 6.1 Libraries

| Need | Choice | Why |
| --- | --- | --- |
| Motion | **`motion`** (already pinned `14.14.0`; import from `motion/react`) | Already used by `CapitalRail` and `Press`; `layoutId`, `AnimatePresence`, `drag`, `animate()`. No second library. |
| Modals, popovers, tooltips | **Radix primitives**: `@radix-ui/react-dialog`, `@radix-ui/react-popover`, `@radix-ui/react-tooltip` | Focus trap, `Esc`, ARIA and collision handling are solved problems; saves hours and review risk. Latest on the registry at time of writing: dialog 1.3.1, popover 1.3.1, tooltip 1.4.1 (re-check with `npm view` and **pin exact versions**, matching this repo's exact-pin convention; run `pnpm typecheck` to confirm React 19.2 compatibility). |
| Toasts | **`sonner`** (registry: 2.0.8; pin exactly) with `unstyled` + our CSS, or a ~80-line custom store on `motion` if the pin fails | Queue, stack, swipe and `aria-live` handled. Fallback is trivial because the bus (D1) is ours. |
| Icons | existing `@phosphor-icons/react` | Already installed. |
| Anything else (confetti, lottie, GSAP, three.js, particles) | **Not allowed** | Violates restraint and adds failure surface. |

Native alternative if Radix install causes trouble: `<dialog>` + Popover API for M1-M6 and P1-P7. Acceptable, slower to make accessible.

### 6.2 Structure

```text
apps/web/
  components/dynamic/
    dynamic-provider.tsx     # "use client"; mounts bus, <Toaster/>, <DockHost/>, <RoleHopper/>; honours NEXT_PUBLIC_FIAPACT_DYNAMIC=off
    money-trail-dock.tsx     # D3 + D4 (wraps/extends CapitalRail; borrower variant prop)
    animated-amount.tsx      # D6
    stepper.tsx              # D5
    confirm-delivery-dialog.tsx, dispute-dialog.tsx, fund-sheet.tsx, brake-dialog.tsx, ruling-dialog.tsx, level-up-dialog.tsx   # M1-M6
    popovers.tsx             # P1-P7
    verify-sequence.tsx      # D10
    role-hopper.tsx          # D11
    dynamic.module.css       # all new styles; do NOT edit app/globals.css (owned by other lanes)
  lib/dynamic/
    event-bus.ts, use-ui-events.ts, copy-borrower.ts, copy-ops.ts, tokens-extra.ts
  app/pact/[pactId]/trail/page.tsx   # §6.3 stretch only
```

Integration is **mount-only**: the root layout gains one `<DynamicProvider>` wrapper; each page gains one or two island imports. Server components stay server components. Anything with state/animation is a `"use client"` leaf. Do not rewrite existing panels; wrap them (e.g. the inline confirm card becomes a trigger that opens M1, keeping the literal from the existing constant).

### 6.3 Details that matter

- **Events**: add `subscribe(listener)` to the chain adapter interface (`lib/chain/adapter-core.ts`) rather than polling in components. Live adapter polls and decodes via the SDK; fixture adapter exposes `emitSimulated(event)` called by `ActionButton`.
- **Hydration**: first paint must be readable without hydration (this repo's rule for `Reveal`). Dynamic layers are progressive enhancement: no content may exist only inside a toast or dock.
- **Performance** (cheap Android in daylight): animate only transform and opacity; at most **two** simultaneous animated regions; no layout-affecting properties; no `will-change` blanket; the dock polls via the shared bus, not its own timers. Test with Chrome DevTools "4x slowdown".
- **Reduced motion**: `useReducedMotion()` in every motion component; CSS `@media (prefers-reduced-motion: reduce)` for anything CSS-only. The OS setting wins.
- **A11y**: toasts `role="status"` (errors `role="alert"`), modals labelled by their title, dock reachable by keyboard with `aria-expanded`, all tooltips also reachable on focus, tap targets ≥44px on borrower surfaces.
- **Pop-out stretch**: `/pact/[pactId]/trail` renders only the dock content (no site chrome, keeps cluster badge and `Datos de prueba`), read-only, polls by itself (no cross-window messaging needed).
- **Do not touch**: `programs/`, `packages/sdk`, `services/`, `tests/`, other lanes' uncommitted files. Add new files; for edits to existing files make the smallest possible diff and commit only your own paths.

---

## 7. Fixture vs live boundary for dynamics

| Element | Live mode | Fixture mode |
| --- | --- | --- |
| Toasts | Only from decoded events | Only from `ActionButton` results, tagged `Simulado` |
| Dock / D4 | Driven by decoded `EscrowReleased` / `OrderRefunded` | Driven by simulated result, caption `Simulado · datos de prueba` |
| Amounts | Decoded values | Fixture values, `Datos de prueba` |
| Verificar (D10) | Real computation on RPC data | Hidden or disabled with `Requiere conexión a la red local` rather than faking a pass |
| Role hopper, pop-out | Same | Same |

No animation may show green or "done" unless the underlying event was observed (live) or the adapter returned a `simulated` result (fixture, tagged).

---

## 8. Cut order for tonight (Sat 28 Nov, demo visible 11:00 PM Caracas; submission cutoff Sun 29 Nov 3:00 AM Caracas, internal readiness 2:00 AM)

Time estimates are rough planning numbers, not measured. Total budget **4-6 h** of Devin/DeepSeek time. Each tier ends in a commit and a green gate (`typecheck`, `check:copy`, `build`). Do not start a tier while the previous one is red.

| Tier | ~Hours | Contents | Why this order |
| --- | --- | --- | --- |
| **T0 (never cut)** | n/a | Everything 004 requires: mandatory phrases, `/audit` first, on-chain proof per claim, Andreína screen-only, kill switch, honesty tags | Judging is 60% AI code/product review + 40% local judges (reported, unconfirmed): correctness beats polish |
| **T1** | 1.5-2 | D1 event bus + D2 toasts; D6 `AnimatedAmount` + row flash; M1 confirm-delivery modal (phrase above button) + D5 stepper transition on `/borrower/pact` | Highest visible change per hour; all feed on adapter results that already exist |
| **T2** | 2 | D4 custody release animation (reuse `CapitalRail`); D3 floating dock (collapsed pill + expanded, drag optional); M3 fund sheet; M4/M5 confirms | The hero moment of the video |
| **T3** | 1-1.5 | P1 custody tooltip + P2 agent popover; D10 Verificar sequence; D9 agent feed polish; B4 split bar | Only if T1-T2 are green |
| **T4 (stretch)** | 0.5-1 | D11 role hopper; pop-out `/trail` window; M2 dispute and M6 level-up polish; B1 toggle underline | Recording comfort; drop first |

**Cut-first list (drop in this order if time slips):** pop-out route → role hopper → level-up modal polish → B1/B4 micro-animations → D9 stagger → D10 sequence → dock drag/snap (keep fixed corner) → M3 fund sheet (keep plain button) → popovers P2-P7 (keep P1 because 004 requires the custody tooltip phrase) → D4 simplified to a state swap with the amount tween. **Never cut:** D1 honesty rules, M1's guardrail phrase, `Simulado` tags, reduced-motion support, the kill flag.

**Proposed clock (Caracas, proposal for Rafael to approve):** T1 done by ~4:00 PM, T2 by ~7:00 PM, T3 by ~8:30 PM, **UI freeze 9:00 PM**, record 9:00-10:30 PM, demo 11:00 PM, submit with margin well before 2:00 AM.

---

## 9. Observable acceptance criteria

A. **Gates (command output)**
- [ ] `pnpm --filter @fiapact/web typecheck` clean; `pnpm --filter @fiapact/web check:copy` exits 0 (forbidden vocab, borrower jargon, mandatory phrases); `pnpm --filter @fiapact/web build` succeeds.
- [ ] `git diff --stat` shows **no** change under `programs/`, `packages/sdk`, `services/`, `tests/`, `docs/` (other than this spec) and no key material.
- [ ] Exact pinned versions for every new dependency; no `^` or `~`.

B. **Honesty (walkthrough)**
- [ ] In fixture mode every toast/dock/animation caused by a button carries `Simulado`; no green "done" without `submitted` (live) or tagged `simulated`.
- [ ] In live localnet mode, a toast appears **only** after the event is decodable from RPC; stopping the validator produces zero new toasts.
- [ ] Andreína tab: clicking anything produces no toast, no dock and no animation implying a transaction.

C. **Happy path on localnet (recorded in one take)**
- [ ] Luis funds on `/funder` → M3 → dock opens and shows `En custodia · US$80,00`; Carmen's balance does not change.
- [ ] Aurora's `/supplier` shows the new order slide in; the custody tooltip (P1) contains `custodia del programa hasta que confirmes`.
- [ ] After `Marcar enviado`, Carmen's stepper advances to `Enviado` with the transition; M1 opens with `Confirma solo si revisaste la mercancía.` directly above `Llegó bien, es lo que pedí`.
- [ ] Confirming plays D4 (≈1.2 s): Aurora amount tweens to `US$80,00`, vault to `0,00`, stage turns green `Liberado`; toast fires; `/audit` shows the new ledger rows with a flash.
- [ ] `/borrower/restock`: the agent order appears with the `agente` pill and the P2 popover shows the real numbers; **M4** → `Apagar reposición automática` → grey state and revoked copy; a second `--once` run creates no row.
- [ ] `/audit` **Verificar** plays D10 and ends with green `COINCIDE` and `NIVEL VERIFICADO`; a tampered fixture resolves red immediately.

D. **Safety paths**
- [ ] Not-shipped refund plays the refund variant (packet back to the funder, `Reembolsado`, never green) and the borrower toast reads `Distribuidora Aurora no envió a tiempo. El dinero volvió a quien lo fondeó.`
- [ ] Officer ruling and agent pause require the M5 two-step confirm.

E. **Quality**
- [ ] With the OS "reduce motion" setting on, no packet, no tween, no slide; state changes still visible.
- [ ] Keyboard only: open dock, expand, collapse with `Esc`; open and close every modal; focus returns to the trigger.
- [ ] Chrome DevTools 4x CPU throttle: animations stay visually smooth; no layout shift when toasts appear.
- [ ] Borrower pages (`/borrower/**`) rendered text contains none of: `wallet`, `billetera`, `blockchain`, `transaction`, `hash`, `on-chain`, `PDA`, base58 strings.
- [ ] `NEXT_PUBLIC_FIAPACT_DYNAMIC=off` yields the exact pre-009 behaviour.

---

## 10. Open decisions for Rafael

| # | Decision | Default if no answer |
| --- | --- | --- |
| O1 | Logo: still wordmark `Fiapact` until you pick a v4 direction (A-D on `docs/assets/fiapact-board-v4.png`). Once picked, only the nav and the closing card change; nothing in this spec depends on it. | Wordmark |
| O2 | Hold-to-confirm (press and hold ~700 ms) on the delivery release button, instead of a plain click | Plain click inside M1 |
| O3 | The app ships dark (off-black + brass) while 004/brand describe near-white daylight neutrals for the borrower's cheap Android | Keep as shipped; revisit after the demo |
| O4 | Enable the role hopper and pop-out window for the recording | Yes (T4, stretch) |
| O5 | Tracks that need the dynamic layer visible (Pollar needs login + send visible, video ≤2:00) | Master 2:51 plus a 1:58 cut |
