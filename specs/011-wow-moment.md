# Spec 011: Demo Wow Moment — Niveles Progresivos Verificables, Análisis de Perfil e Intro Motion

Status: **design spec, not implemented.** Author role: Designer / Researcher (zero product code edited, zero devnet actions). Written 2026-11-28 (Caracas, UTC-4) for Rafael and the DeepSeek UI execution lane (build window ~2:00 PM – 9:00 PM Caracas UI freeze, ≈5–6 h).

This spec builds strictly on top of the **frozen Solana program** (`2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G`, 23 instructions, upgraded and seeded on devnet per `specs/010-devnet-release-runbook.md`), `specs/004-demo-experience.md`, and `specs/009-dynamic-ui.md` (T1–T4 already shipped). It introduces **zero new on-chain instructions, zero new backend services, zero paid accounts, and zero new npm dependencies**.

---

## 1. Thesis (Lead with the Answer)

In Venezuela, **87.3 %** of adults hold an account and **62.1 %** asked for a loan, yet only **13.8 %** borrowed from a formal institution while **25.6 %** relied on family or friends (World Bank Global Findex, survey year 2024), and **41.2 %** of employed people work on their own account (ENCOVI 2024, IIES-UCAB) — the working-capital gap itself has no published official figure (**TBD**). Fiapact proves this real problem is solved end to end: a named funder funds a concrete restock purchase paid straight to a verified supplier, released only when the borrower confirms delivery, repaid automatically from her own sales, and governed by **progressive levels (`Nivel 1 → Nivel 2 → Nivel 3`)** enforced deterministically on chain rather than in a paper notebook or a black-box score. Judges will remember Fiapact because they experience **the exact same level from three honest angles** — a calm, zero-jargon borrower ladder (**"Tu camino de niveles"**), a full funder/auditor underwriting breakdown (**"Análisis de perfil y nivel"**) where every single counter links to its Solana devnet proof, and a one-click **"Verificar nivel"** button whose **own browser** queries Solana devnet directly with zero backend and proves **`COINCIDE` / `NO COINCIDE`** in under two seconds (framed on landing by a 1.35 s custody-rail wordmark intro).

---

## 2. Candidate Evaluation & Selection

Three candidate wow moments were evaluated against the judging rubric (**60 % AI repository/code review + 40 % local judges**, `docs/judging-checklist.md` §2b), the frozen program, and the ~5–6 h build window before the 9:00 PM Caracas UI freeze.

| Candidate | What the Judge Sees | Impact (1–5) | Honesty Risk (1=low, 5=high) | Build Hours | Demo-Day Failure Risk (1=low, 5=high) | Verdict |
| --- | --- | :---: | :---: | :---: | :---: | --- |
| **C1. Niveles progresivos verificables + Análisis de perfil (zero-backend browser devnet proof)** | Three coordinated surfaces over existing `MerchantProfile` + `evaluate_pact`: (1) `/borrower` plain-Spanish ladder **"Tu camino de niveles"**, (2) `/profile` full underwriting analysis with per-input devnet Explorer links, (3) browser-direct **"Verificar nivel"** querying `api.devnet.solana.com` with zero backend (`COINCIDE` / `NO COINCIDE`) + local rule simulator, plus a ≤1.4 s wordmark intro on landing. | **5** | **1** | **4.5–5.5 h** | **2** | **PICKED** |
| **C2. Live browser-signed `evaluate_pact` crank & freeze toggle** | Connect a browser wallet extension on `/officer` or `/profile` to broadcast a live `evaluate_pact` tx on camera and watch Carmen move from Nivel 1 to Nivel 2 in real time. | 4 | 2 | 6–8 h | **4** | **Rejected** |
| **C3. Dual-window split-screen stage + narrative AI profile comparator** | Synchronized split-pane view of Carmen + Aurora + trail (over Spec 009) paired with an LLM underwriting narrative comparing Carmen, Yusmary, and Andreína. | 3 | **5** | 5–6 h | 3 | **Rejected** |

### Why C1 Wins (and Why C2 and C3 Are Rejected)

1. **C1 satisfies both judging halves simultaneously.** Local judges immediately recognize the **progressive-level** credit discipline (*start small, pay on time to unlock a higher limit, miss a close and progress pauses or reverses*) applied to productive merchant credit without cash leakage. The 60 % AI repo reviewer sees genuine Solana engineering: zero-backend browser JSON-RPC (`getMultipleAccounts`, `getSignaturesForAddress`, `getTransaction`), pure-TS Anchor binary decoding, WebCrypto SHA-256 verification (plus fixing the existing live-mode Base58 bug in `apps/web/lib/chain/verify.ts`), and brutal honesty about what on-chain events can and cannot prove.
2. **C1 works for every judge alone, with zero wallet and zero faucet.** Because `apps/web` live mode is read-only + unsigned instruction prep, C1 reads the already-seeded real devnet trail (Spec 010 Phase E) directly from the judge's browser. A judge opening the live link at 2:00 AM needs no Phantom extension, no devnet SOL airdrop, and no presenter CLI running in the background.
3. **Why C2 fails the constraints:** `apps/web` intentionally has no browser wallet signing (`LiveAdapter.submit()` returns `unsigned`); adding wallet adapters introduces new dependencies, React 19 peer risks, devnet confirmation stalls, and a one-shot state problem (`pact.evaluated` flips `true` once, breaking repeat judge clicks).
4. **Why C3 fails honesty and scope:** Spec 009 T4 already shipped `RoleHopper`, `MoneyTrailDock`, `CustodyReleaseStrip` (D4), and `/pact/[pactId]/trail`. Adding an LLM narrative comparator requires a paid/keyed API (disallowed), invents live profiles for Yusmary/Andreína (Andreína is strictly screen-only; `FixedInstallments` is rejected on chain), and violates `docs/compliance.md` §6 (levels come from deterministic `evaluate_pact`, never an AI score).

---

## 3. On-Chain Ground Truth Used (Frozen Program — Zero Chain Changes)

Every displayed metric and rule maps 1:1 to existing accounts and instructions in `programs/fiapact/src/state.rs` and `programs/fiapact/src/lib.rs`:

| On-Chain Source | Verified Fields / Mechanics | How Spec 011 Uses It |
| --- | --- | --- |
| `Config` PDA (`[b"config"]`) | `level_limits: [u64; 6]` (seeded design values: `[0, 100, 250, 500, 500, 500]` USDC base units; L4–L5 repeat L3 and are labelled **TBD**), `compliance_authority`, `usdc_mint`, `paused` | Drives the level ladder caps and verifies `profile.limit === config.level_limits[profile.level]`. |
| `MerchantProfile` PDA (`[b"merchant", owner]`) | `owner`, `attestor`, `tier`, `level` (`0..=5`), `limit`, `frozen`, `locked`, `expires_at`, `kind`, `verification` (`Kyb`/`Kyc`), `verification_hash` (salted 32B), `kyc_attested`, `income_source`, `attested_income`, `history_hash` (salted 32B), `on_time_payments`, `late_payments`, `closed_pacts`, `defaults`, `confirmed_deliveries`, `disputes_opened`, `disputes_lost`, `po_count` | Feeds every input row on `/profile` and Carmen's live progress checklist on `/borrower`. Zero PII on chain. |
| `evaluate_pact` (permissionless, `lib.rs` L1423–1589) | **Case A (overdue close past `America/Caracas` midnight):** `frozen = true`, `late_payments += 1`, emits `LineFrozen(by = 1111…1111, reason_code = 0)` + `PactEvaluated`. **Case B (`Repaid && !evaluated`):** `closed_pacts += 1`; if `!has_late_close && order.released_by_confirmation && no lost dispute` → `on_time_payments += 1`, `confirmed_deliveries += 1`, and if `!frozen && !locked && level < 5` → `level += 1`, `limit = config.level_limits[level]`, emits `LevelChanged` + `PactEvaluated`; else if `has_late_close` → freezes line. **Case C (`Defaulted && !evaluated`):** `defaults += 1`, `locked = true`, `level = level.saturating_sub(1)`, emits `LineLocked` + `PactEvaluated` + `LevelChanged`. | Exact deterministic transition engine reused for both the zero-backend verifier and the local "what-if" rule simulator. |
| Decoded Anchor events (`packages/sdk/src/events.ts`) | `AttestationIssued`, `PactCreated`, `TermsConfirmed`, `PactFunded`, `OrderEscrowed`, `OrderShipped`, `DeliveryConfirmed`, `EscrowReleased`, `SaleSplit`, `DayClosed`, `LineFrozen`, `LineReleased`, `LineLocked`, `DisputeOpened`, `DisputeResolved`, `PactDefaulted`, `PactEvaluated`, `LevelChanged` | Provides per-input Explorer tx proofs and feeds `replayLevel()` in `apps/web/lib/chain/verify.ts`. |
| Existing UI primitives | `/borrower` level dial (`profile-tabs.tsx`), Spec 009 M6 `LevelUpDialog` (`components/dynamic/level-up-dialog.tsx`), `AnimatedAmount` (`components/dynamic/animated-amount.tsx`), `IntegrityReportPanel` (`components/audit/integrity-report.tsx`), `replayLevel()` (`lib/chain/verify.ts`) | Reused directly; zero duplicate primitives. |

> **Honest observability note (must be surfaced in UI):** Today `DayClosed` does not emit `on_time`, and `PactEvaluated` does not emit an `eligible` boolean (`apps/web/lib/chain/verify.ts` L181–182). The browser verifier therefore cross-checks **both** decoded events and the raw `MerchantProfile` account bytes (`late_payments`, `on_time_payments`, `confirmed_deliveries`, `closed_pacts`, `frozen`, `locked`, `level`, `limit`) and explicitly displays the `unobservableChecks` disclosure whenever an event cannot prove a field alone.

---

## 4. Detailed Design: Three Surfaces + Intro Motion

### Surface A — Borrower Ladder: `"Tu camino de niveles"` (Mounted on `/borrower`)

**Audience:** Carmen (cheap Android in daylight, plain Venezuelan Spanish, **strictly zero crypto jargon**).  
**Mount point:** Inside Carmen's `"negocio"` tab in `apps/web/app/borrower/profile-tabs.tsx`, right below the existing `levelDial` card. **Never mounted inside Andreína's `"salario"` tab** (Andreína remains strictly `Solo pantalla · hoja de ruta (requiere revisión legal)`).

#### Structure & Visuals
1. **Header:** Title **`Tu camino de niveles`** + pill **`Nivel {level} · Tope {formatUsdc(limit)}`** + tag **`Valores de diseño`**.
2. **4-Rung Progressive Ladder** (vertical stack on mobile, 4-column horizontal rail on `≥ 768 px`; flat borders, no gradients/glow/box-shadow):
   - **`Nivel 1`** — Tope por Pact: **`US$100`** *(valor de diseño)* · Estado: *Inicio verificado*.
   - **`Nivel 2`** — Tope por Pact: **`US$250`** *(valor de diseño)* · Estado: *Desbloqueado al pagar a tiempo y confirmar tu entrega*.
   - **`Nivel 3`** — Tope por Pact: **`US$500`** *(valor de diseño)* · Estado: *Dos Pacts pagados a tiempo sin atrasos*.
   - **`Niveles 4 y 5`** — Tope por Pact: **`Por definir (TBD)`** · *En el piloto repite US$500; topes y condiciones adicionales por definir.*
   - Completed rungs show a check in `--state-ok` (Solana green as state only); the active rung shows `--signal` (brass) border; locked future rungs use muted neutral borders.
   - If `profile.frozen` is true, the next rung displays an unsoftened amber lock badge **`Pausado por cierre pendiente`**; if `profile.locked` is true, an unsoftened red badge **`Línea bloqueada`**.
3. **Live Progress Checklist (from real `MerchantProfile` counters — plain words only):**
   - `Pacts pagados completos: {closedPacts}`
   - `Pagos a tiempo: {onTimePayments}`
   - `Entregas confirmadas por ti: {confirmedDeliveries}`
   - `Cierres atrasados: {latePayments}` (amber if `> 0`)
   - `Disputas perdidas: {disputesLost}` (red if `> 0`)
4. **Three Clear Rules Card ("Cómo funciona tu nivel"):**
   - **Para subir:** *"Confirma que tu pedido llegó bien, cierra tus ventas a tiempo y completa el pago de tu Pact sin disputas perdidas. El programa te sube solo."*
   - **Qué te frena:** *"Si dejas un cierre del día pendiente, tu línea se pausa y no subes de nivel hasta ponerte al día y que el oficial la reactive."*
   - **Qué te baja:** *"Un incumplimiento baja tu nivel en uno y bloquea la línea."*
   - **Nota sobre condiciones:** *"Hoy cada nivel sube tu tope por Pact (valores de diseño del piloto). Plazos más largos o condiciones por nivel están por definir (TBD)."*
5. **Reuses Spec 009 M6 (`LevelUpDialog`):** When `profile.levelUp` has a corroborated `toLevel > fromLevel`, mounts the existing `LevelUpDialog` (and plays the optional 0.8 s level-up micro-motion in §5.2).

---

### Surface B — Ops / Funder / Audit Profile Analysis: `"/profile"` ("Análisis de perfil y nivel")

**Audience:** Funders (Luis), Compliance Officers, and Judges reviewing underwriting rigor.  
**Route:** `apps/web/app/profile/page.tsx` inside `OpsShell` (inherits `PILOTO MVP / DEVNET|LOCALNET / DATOS DE PRUEBA` demo bar, `ProvenanceBar`, and `RoleHopper`). Linked from `OpsHeader`, `/funder`, `/audit`, and `/`.

#### Structure (Top to Bottom)
1. **Profile Header Card:**
   - Borrower label (`Comercio 7xK2…` in live mode; `Bodega de Carmen · persona ficticia del piloto` in fixture mode), `BorrowerKind` (`Negocio`), current **`Nivel {level}`**, current cap **`{formatUsdc(limit)}`** (*valor de diseño*), line state pill (`Activa` green / `Congelada` amber / `Bloqueada` red), and clickable cluster-aware Explorer link to the `MerchantProfile` PDA (`[b"merchant", owner]`).
2. **Factor-by-Factor Underwriting Breakdown (`Entradas que deciden el nivel`):**
   Every factor is rendered as a crisp audit row with: **Factor**, **Valor actual**, **Efecto en el nivel**, and **Comprobante en cadena** (clickable cluster-aware Explorer link or explicit honest provenance):

   | Factor (UI Label) | Account Field | Effect Shown | Proof Link / Honest Note |
   | --- | --- | --- | --- |
   | **Pacts pagados completos** | `closed_pacts` | Base del historial; cada Pact pagado se evalúa una sola vez | Enlace a `PactEvaluated` tx(s) (o `Sin evaluación todavía`) |
   | **Pagos a tiempo** | `on_time_payments` | Sube +1 nivel si hubo entrega confirmada y cero disputas perdidas | Enlace a `LevelChanged` / `PactEvaluated` tx(s) |
   | **Entregas confirmadas** | `confirmed_deliveries` | Requisito obligatorio en pedidos de catálogo (`released_by_confirmation = true`) | Enlace a `DeliveryConfirmed` + `EscrowReleased` tx(s) |
   | **Cierres atrasados** | `late_payments` | Congela la línea e impide subir de nivel | Enlace a `LineFrozen` (`reason_code = 0`) + nota: *"DayClosed no publica on_time; contador leído directo de MerchantProfile."* |
   | **Disputas abiertas / perdidas** | `disputes_opened` / `disputes_lost` | Una disputa perdida (`supplier_bps = 10000`) bloquea la subida en ese Pact | Enlace a `DisputeOpened` / `DisputeResolved` tx(s) (o `Sin disputas`) |
   | **Incumplimientos** | `defaults` | Baja 1 nivel y bloquea la línea (`locked = true`) | Enlace a `PactDefaulted` / `LineLocked` tx(s) (o `0 incumplimientos`) |
   | **Estado de la línea** | `frozen`, `locked` | `Congelada` permite pagar pero bloquea nuevos Pacts y subidas; `Bloqueada` frena todo | Enlace a `MerchantProfile` PDA + último `LineFrozen`/`LineReleased`/`LineLocked` |
   | **Atestación KYB / KYC** | `kyc_attested`, `verification`, `tier`, `expires_at`, `verification_hash` | Habilita operar; vence en hora `America/Caracas`. **Etiqueta obligatoria: `Screening simulado · piloto`** | Enlace a `AttestationIssued` tx + hash salteado truncado (sin datos personales) |
   | **Ingreso atestado** | `income_source`, `attested_income`, `history_hash` | Referencia para la propuesta inicial (confirmada por un oficial humano) | Enlace a `MerchantProfile` PDA + `history_hash` salteado truncado; montos en `dólares digitales de prueba` |

3. **On-Chain Level Cap Table (`Escala de topes en Config.level_limits`):**
   - Renders all 6 slots (`Nivel 0` through `Nivel 5`) directly from `Config.level_limits`: `Nivel 0: US$0`, `Nivel 1: US$100 (valor de diseño)`, `Nivel 2: US$250 (valor de diseño)`, `Nivel 3: US$500 (valor de diseño)`, `Nivel 4–5: TBD (en piloto repite US$500; condiciones por definir)`.
   - Highlights the borrower's active row and links to the `Config` PDA on Explorer.

---

### Surface C — Judge-Verifiable `"Verificar nivel"` (Zero-Backend Browser Direct Devnet RPC)

**Location:** Dedicated anchor section `#verificar-nivel` inside `/profile` (also deep-linked from `/audit`).  
**Core promise:** Runs **100 % inside the judge's browser** using native `window.fetch` JSON-RPC directly against Solana Devnet — **zero Next.js API route, zero backend proxy, zero indexer, zero wallet sign-in**. A judge can open DevTools → Network and watch `POST https://api.devnet.solana.com` execute directly from their browser.

#### Controls & Flow
1. **Target Bar:**
   - **RPC Endpoint input** (defaults to `https://api.devnet.solana.com`, or `http://127.0.0.1:8899` if `NEXT_PUBLIC_SOLANA_CLUSTER=localnet`). **Hard guard:** any URL matching `/mainnet/i` is refused client-side before `fetch` with red notice *"Solo devnet o localnet. Este piloto rechaza mainnet."*
   - **Program ID** (pre-filled: `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G`, read-only display) + **Merchant Owner / Profile PDA** selector (auto-populated from live devnet scan or `NEXT_PUBLIC_DEVNET_DEMO_MERCHANT`, editable so a judge can paste any devnet account).
   - **Primary CTA:** **`Verificar nivel directo en devnet`** (always enabled even when the Next.js server runs in default `fixture` mode, so a judge visiting a static/fixture deployment can still run live devnet proof!).
   - **Secondary CTA:** **`Probar con datos del fixture (Simulado)`** (for offline fallback or if devnet rate-limits; stamps the entire output amber **`SIMULADO · DATOS DE PRUEBA`** and never claims a devnet verification).
2. **Execution Steps (Browser-Direct, Bounded to Avoid 429s):**
   - **Step 1 (1 RPC call):** `getMultipleAccounts([configPda, merchantProfilePda], { encoding: "base64", commitment: "confirmed" })`. Verifies `account.owner === programId` and 8-byte Anchor discriminators (`sha256("account:Config")[0..8]`, `sha256("account:MerchantProfile")[0..8]` via `crypto.subtle`). Decodes `Config` and `MerchantProfile` in pure TypeScript (`browser-decode.ts`).
   - **Step 2 (1 RPC call):** `getSignaturesForAddress(programId, { limit: 25 })` (bounded; on the seeded devnet program this captures the full happy-path lifecycle).
   - **Step 3 (bounded batch, concurrency = 2, 200 ms spacing, 1 retry on HTTP 429):** `getTransaction(sig, { maxSupportedTransactionVersion: 0, commitment: "confirmed" })` → extracts `meta.logMessages`, decodes Anchor `Program data:` events (`EscrowReleased`, `DeliveryConfirmed`, `DisputeResolved`, `DayClosed`, `PactEvaluated`, `PactDefaulted`, `LevelChanged`, `LineFrozen`, `LineReleased`, `LineLocked`, `AttestationIssued`).
   - **Step 4 (Deterministic Proofs — Zero Server Involvement):**
     - **Proof 1 — Nivel reconstruido (`replayLevel`):** Runs `replayLevel()` from `apps/web/lib/chain/verify.ts` over decoded devnet events and compares `factLevel` and `ledgerLevel` continuity against decoded `MerchantProfile.level`. Verdict pill: green **`COINCIDE · NIVEL VERIFICADO`** or red **`NO COINCIDE · NIVEL NO COINCIDE`**.
     - **Proof 2 — Tope consistente (`Config.level_limits`):** Compares `MerchantProfile.limit` against `Config.level_limits[MerchantProfile.level]`. Verdict pill: green **`COINCIDE`** or red **`NO COINCIDE`**.
     - **Proof 3 — Huella del pedido (`lines_hash` con llave Base58 real, when a catalog `PurchaseOrder` is discovered):** Decodes the 32-byte Base58 `listing` pubkey (`base58.ts`), computes the 48-byte `sha256(listing || version_u32le || qty_u32le || unit_price_u64le)` in WebCrypto, and compares against `po.lines_hash` and `pact.invoice_hash`. Verdict pill: green **`COINCIDE`** or red **`NO COINCIDE`**.
   - **Source Badge (unmistakable):**
     - Live RPC succeeded → green state pill **`DEVNET EN VIVO · DIRECTO DESDE TU NAVEGADOR`** + slot/latency/tx count (`N firmas · 0 llamadas a backend`).
     - Fixture mode → amber pill **`SIMULADO · DATOS DE PRUEBA`**.
     - RPC failed / rate-limited → red notice with exact error + one-click option to paste another devnet RPC URL or inspect the labelled simulated snapshot.
   - **Explicit Disclosure Box:** Prints `replay.unobservableChecks` verbatim whenever present (e.g., *"Sin evidencia en evento: DayClosed no publica on_time; el contador late_payments se verifica contra la cuenta MerchantProfile."*).
3. **Interactive Beat — `"Simulador de reglas (solo en tu navegador)"`:**
   - Clearly framed with persistent amber badge **`SIMULADO · SOLO EN TU NAVEGADOR · NO MODIFICA LA CADENA`**.
   - Three 1-click buttons running pure `simulateRuleOutcome(verifiedProfile, configLimits, scenario)`:
     1. **`+1 Pact pagado a tiempo`** → shows projected `Nivel N → Nivel N+1` and `Tope US$X → US$Y`, **and** immediately displays a red diff chip **`NO COINCIDE con la cuenta real en devnet`** (proving the verifier catches any divergence!).
     2. **`+1 cierre atrasado`** → shows `Línea congelada · sin subida de nivel · pagos siguen habilitados`.
     3. **`+1 incumplimiento`** → shows `Nivel N → Nivel N−1 · línea bloqueada`.
   - **`Restaurar datos reales`** button snaps cleanly back to the verified devnet state (`COINCIDE`).
4. **Independent Terminal Proof (`"Verificar sin nuestra web"`):**
   - One-click **`Copiar comando curl`** button copying a self-contained `curl` call to `https://api.devnet.solana.com` (`getAccountInfo` on the verified `MerchantProfile` PDA), proving that even if Fiapact's web app vanishes, the exact same account bytes live on Solana devnet.

---

## 5. Intro Motion (Binding Addendum)

### 5.1 Design & Restraint Rules

A crisp, editorial first-load entrance that communicates Fiapact's core mechanic in **1.35 seconds** without a single neon effect, gradient, glow, blur, `box-shadow`, or SVG logo mark (Open Decision O1 remains open — wordmark text **`Fiapact`** only).

- **What animates:**
  1. A flat near-black (`var(--bg)`, `#0a0a0a`) full-viewport overlay (`position: fixed; inset: 0; z-index: 60`) rendered **over** the already-painted server HTML (zero hydration dependency for underlying page content; if JS is slow/disabled, the page is already complete underneath).
  2. Centered inside: a minimal horizontal hairline custody rail (`viewBox="0 0 320 24"`, 1 px SVG stroke only) with four stops — **`Fondeado` · `En custodia` · `Proveedor` · `Pagado`** — and a single flat 10×4 px brass packet (`var(--signal)`) travelling left to right across the four stops.
  3. As the packet reaches **`Pagado`**, the final stop dot switches to Solana green (`var(--state-ok)`, green solely because *Pagado* is a state), the wordmark text **`Fiapact`** (Geist Sans) and subtitle **`El fiado que se paga solo.`** settle via `opacity` + `translateY(8px → 0)`, and the flat overlay fades out cleanly (`opacity: 1 → 0`), unmounting completely.
- **Hard rules (non-negotiable):**
  - **Total duration:** **1,350 ms** (`≤ 1.4 s`).
  - **Properties animated:** `transform`, `opacity`, and SVG `pathLength` ONLY. No `filter`, no `backdrop-filter`, no `box-shadow`, no gradients, no layout-triggering properties.
  - **Library & tokens:** Existing `motion` (`14.14.0`, `motion/react`) + `DURATION` / `EASE` (`[0.22, 1, 0.36, 1]`) from `apps/web/lib/motion/tokens.ts`. Zero new dependencies.
  - **Frequency:** Once per browser session via `sessionStorage.getItem("fiapact.intro.seen") === "1"`. Supports `?intro=1` query param to intentionally replay during video capture (Beat 1).
  - **Skippable immediately:** Any click, tap, or keydown (`Escape`, `Space`, `Enter`, etc.) immediately dismisses the overlay (`opacity → 0` in 120 ms, sets `sessionStorage`), plus a visible muted button **`Saltar`** (`aria-label="Saltar presentación"`).
  - **Hard off-switches:**
    - `useReducedMotion()` (`prefers-reduced-motion: reduce`) → **renders `null` (no intro)**.
    - `NEXT_PUBLIC_FIAPACT_DYNAMIC=off` → **renders `null` (no intro)** (honors Spec 009 kill flag).
    - **Route boundary:** Mounted **only on Landing `/` (`apps/web/app/page.tsx`)**, **NEVER on `/borrower/**`**. Rationale: borrower routes target low-end Android phones in daylight where instant first-tap usability matters more than a brand intro; keeping the intro strictly on `/` gives judges and video Beat 1 the full impression at zero cost to Carmen's phone performance budget.

### 5.2 Millisecond Timeline Table (Total: 1,350 ms)

| Window (ms) | Element | Motion (`transform` / `opacity` / SVG only) | Token / Curve |
| --- | --- | --- | --- |
| `0 – 120` | Overlay + rail baseline | Flat `#0a0a0a` veil present; 1 px rail line draws `pathLength: 0 → 1` | `EASE` `[0.22, 1, 0.36, 1]` |
| `120 – 780` | Custody packet (`10×4 px`, `var(--signal)`) | Translates `x: 0 → 296` across 4 stops (`Fondeado` at 120 ms → `En custodia` at 340 ms → `Proveedor` at 560 ms → `Pagado` at 780 ms); each stop label fades `opacity: 0.35 → 1` as packet passes | `EASE`, `transform` only |
| `760 – 920` | Stop 4 (`Pagado`) + wordmark **`Fiapact`** | Stop 4 dot switches to `var(--state-ok)`; wordmark **`Fiapact`** settles `opacity: 0 → 1`, `y: 8px → 0`; tagline **`El fiado que se paga solo.`** fades `opacity: 0 → 1` (`delay +80 ms`) | `DURATION.base` (280 ms) clamped to settle by 1,040 ms |
| `1,040 – 1,120` | Hold | 80 ms still beat so eye reads `Fiapact` + `Pagado` cleanly | Static |
| `1,120 – 1,350` | Overlay exit | Entire overlay fades `opacity: 1 → 0` (230 ms), `pointer-events: none` at `1,120 ms` so page is interactive before exit completes; unmounts at `1,350 ms` and writes `fiapact.intro.seen = "1"` | `EASE` |

### 5.3 Optional Consistent Level-Up Micro-Motion (≤ 800 ms)

Using the exact same hairline-rail + brass-packet + green-state language (zero confetti, zero bounce, zero glow):
- **Where:** Inside `"Tu camino de niveles"` (`components/borrower/level-ladder.tsx`) and Spec 009 M6 `LevelUpDialog` (`components/dynamic/level-up-dialog.tsx`), played **only** when a corroborated `levelUp` (`toLevel > fromLevel`) exists and `useReducedMotion()` is false.
- **Timeline (760 ms total):**
  - `0 – 440 ms`: Hairline connector between `Nivel {from}` and `Nivel {to}` draws `pathLength: 0 → 1` (`EASE`).
  - `440 – 760 ms`: Destination rung dot settles to `var(--state-ok)` while `AnimatedAmount` counts the cap from previous limit to new limit (`US$100,00 → US$250,00`).
- **Reduced motion / `DYNAMIC=off`:** Renders final state directly with zero motion.

### 5.4 Intro Motion Files, Acceptance Criteria & Cut Line

- **Files:**
  - Add `apps/web/components/dynamic/intro-motion.tsx` (`"use client"`, zero borrower jargon — remember `check-copy.mjs` scans `components/dynamic/**` under the borrower jargon gate!)
  - Append styles to `apps/web/components/dynamic/dynamic.module.css` (do NOT edit `globals.css`)
  - Mount `<IntroMotion />` once in `apps/web/app/page.tsx` (1-line mount-only edit)
- **Acceptance criteria:**
  - First visit to `/` plays the 1,350 ms sequence smoothly (DevTools 4x CPU throttle, zero CLS), then unmounts; reloading `/` does **not** replay it (`sessionStorage`).
  - Clicking anywhere or pressing `Escape` dismisses within 150 ms.
  - With OS `prefers-reduced-motion: reduce` OR `NEXT_PUBLIC_FIAPACT_DYNAMIC=off`, `<IntroMotion />` renders `null`.
  - Navigating to `/borrower/**` never mounts `<IntroMotion />`.
  - Zero `box-shadow`, `blur`, `gradient`, or SVG logo mark in CSS/TSX.
- **Cut line:** Intro motion is **Phase 4 (cut before any core level/profile/verifier work)**. If time slips past 7:30 PM Caracas, drop `<IntroMotion />` and the level-up micro-motion first while keeping Surfaces A, B, and C green.

---

## 6. Exact Spanish Copy Kit (Verified Against `check:copy`)

Every string below was audited against `apps/web/scripts/check-copy.mjs`:
- **Zero compliance-banned terms** across all routes (`banco`, `financiera`, `rendimiento`, `rentabilidad`, `garantizado`, `sin riesgo`, `inversionista`, `inversión`, `préstamo personal`, `crédito de consumo`, `USDT`, `yield`, `investor`, `bank`, `we hold your money`, `guaranteed`, `custodian`, `custodio`, `puntos de reputación`, `reputation points`, `cashback`, `recompensa en tokens`).
- **Zero borrower-jargon terms or Base58 strings** in borrower files and `components/dynamic/**` (`wallet`, `billetera`, `blockchain`, `cadena de bloques`, `transaction`, `transacción`, `tx`, `hash`, `on-chain`, `PDA`, `pubkey`).
- **Zero competitor names** anywhere.
- **All 5 Spec 004 mandatory phrases** remain verbatim and untouched in `apps/web/lib/borrower-copy.ts`, `app/borrower/layout.tsx`, and `components/site-shell.tsx`.

### 6.1 Borrower Surface (`/borrower` — Zero Jargon)

| Element | Exact Spanish Copy |
| --- | --- |
| Ladder title | `Tu camino de niveles` |
| Ladder subtitle | `Tu nivel sube solo cuando confirmas tus entregas y devuelves a tiempo. Nadie lo negocia ni se compra.` |
| Rung 1 | `Nivel 1 · Tope US$100 · Inicio verificado (valor de diseño)` |
| Rung 2 | `Nivel 2 · Tope US$250 · Al completar un Pact a tiempo con entrega confirmada (valor de diseño)` |
| Rung 3 | `Nivel 3 · Tope US$500 · Historial constante sin atrasos ni disputas perdidas (valor de diseño)` |
| Rung 4–5 | `Niveles 4 y 5 · Tope por definir (TBD) · En este piloto repite US$500; condiciones adicionales por definir.` |
| Progress counters | `Pacts pagados completos` · `Pagos a tiempo` · `Entregas confirmadas` · `Cierres atrasados` · `Disputas perdidas` |
| Rule: level up | `Cómo subes: confirma que tu mercancía llegó bien, cierra tus ventas a tiempo y devuelve tu Pact completo.` |
| Rule: freeze | `Qué te frena: un cierre atrasado pausa tu línea y detiene el avance hasta ponerte al día.` |
| Rule: drop | `Qué te baja: un incumplimiento baja tu nivel en uno y bloquea la línea.` |
| Conditions disclosure | `Los topes son valores de diseño del piloto en dólares digitales de prueba. Personas y negocios ficticios.` |

### 6.2 Ops / Profile & Verifier Surface (`/profile`)

| Element | Exact Spanish Copy |
| --- | --- |
| Page title & subtitle | `Análisis de perfil y nivel` / `Cada dato que decide el nivel viene del programa en Solana, con su comprobante.` |
| Underwriting section heading | `Entradas que deciden el nivel` |
| KYC disclosure badge | `Screening simulado · piloto (sin datos personales en cadena)` |
| Unobservable event caveat | `Nota de transparencia: el evento DayClosed no publica on_time; el contador de cierres atrasados se lee directo de la cuenta MerchantProfile.` |
| Verifier heading | `Verificar nivel directo en devnet` |
| Verifier subtitle | `Tu propio navegador consulta Solana devnet sin pasar por ningún servidor ni indexador, decodifica la cuenta y reconstruye el nivel desde los eventos.` |
| Primary CTA | `Verificar nivel directo en devnet` |
| Secondary CTA | `Probar con datos del fixture (Simulado)` |
| Source badges | `DEVNET EN VIVO · DIRECTO DESDE TU NAVEGADOR` / `SIMULADO · DATOS DE PRUEBA` |
| Verdicts | `COINCIDE · NIVEL VERIFICADO` / `NO COINCIDE · NIVEL NO COINCIDE` / `COINCIDE` / `NO COINCIDE` |
| Mainnet refusal | `Solo devnet o localnet. Este piloto rechaza mainnet.` |
| Simulator heading & badge | `Simulador de reglas` · `SIMULADO · SOLO EN TU NAVEGADOR · NO MODIFICA LA CADENA` |
| Simulator buttons | `Simular pago a tiempo` · `Simular cierre atrasado` · `Simular incumplimiento` · `Restaurar estado real` |
| Independent proof CTA | `Copiar comando curl (sin nuestra web)` |

### 6.3 Intro Motion (`components/dynamic/intro-motion.tsx` — Zero Jargon)

| Element | Exact Spanish Copy |
| --- | --- |
| Rail stops (4) | `Fondeado` · `En custodia` · `Proveedor` · `Pagado` |
| Wordmark & tagline | `Fiapact` · `El fiado que se paga solo.` |
| Skip control | `Saltar` (`aria-label="Saltar presentación"`) |

---

## 7. Files to Add & Mount-Only Edits (`apps/web` Only)

Zero edits under `programs/`, `packages/sdk/`, `services/`, `tests/`, `apps/merchant/`, `apps/web/package.json`, or `apps/web/app/globals.css`.

### New Files to Add
```text
apps/web/
  lib/profile-level/
    base58.ts                   # Pure-TS Base58 encode/decode (~45 LOC; fixes live-mode key decoding)
    browser-rpc.ts              # Browser-direct Solana JSON-RPC POST client + mainnet refusal + 429 retry
    browser-decode.ts           # Pure-TS Anchor account (Config, MerchantProfile, PO, Pact) & event decoders (WebCrypto)
    rules.ts                    # Level ladder model, Config.level_limits formatter, local rule simulator, fixture snapshot
    verify-level.ts             # Orchestrates browser-direct devnet proof -> replayLevel + cap check + curl builder
  components/borrower/
    level-ladder.tsx            # "use client" — "Tu camino de niveles" (zero jargon, zero Base58, optional micro-motion)
  components/profile/
    profile.module.css          # Scoped styles reusing globals.css tokens (no glow/gradients/blur/box-shadow)
    profile-analysis.tsx        # Underwriting inputs table with per-input Explorer proof links + Config.level_limits
    level-verifier.tsx          # "use client" — Zero-backend "Verificar nivel" + RPC input + local rule simulator + curl
  components/dynamic/
    intro-motion.tsx            # "use client" — <=1.35 s wordmark + custody-rail intro overlay (zero jargon)
  app/profile/
    page.tsx                    # Server route mounting ProfileAnalysis + LevelVerifier inside OpsShell
```

### Mount-Only / Minimal Edits to Existing Files
| Existing File | Minimal Change |
| --- | --- |
| `apps/web/lib/chain/types.ts` | Add optional `counters?: MerchantProfileCounters` and `accountRef?: string | null` on `BorrowerProfileView` (backwards-compatible) + `ProfileAnalysisView` type. |
| `apps/web/lib/chain/live/mapping.ts`, `live-adapter.ts`, `fixtures.ts` | Populate the additive `counters` from already-fetched `MerchantProfileAccount` (zero extra RPC calls in `LiveAdapter`!). |
| `apps/web/lib/chain/verify.ts` | Update `listingKeyHexFor()` to fall back to `base58ToHex()` from `lib/profile-level/base58.ts` for 32-byte live pubkeys (fixes latent live `/audit` crash). |
| `apps/web/app/borrower/profile-tabs.tsx` | Mount `<LevelLadder profile={profile} />` inside Carmen's `"negocio"` tab only (never in Andreína's tab). |
| `apps/web/components/site-shell.tsx` | Add `{ href: "/profile", label: "Perfil y nivel" }` to `OPS_LINKS`. |
| `apps/web/app/funder/page.tsx` | Mount one link `<Link href="/profile">Ver análisis de perfil y nivel</Link>` in the header/board. |
| `apps/web/app/audit/page.tsx` | Mount one link `<Link href="/profile#verificar-nivel">Verificar nivel directo en devnet</Link>` in the hero actions. |
| `apps/web/app/page.tsx` | Mount `<IntroMotion />` (1 line) and add `/profile` link to the role/CTA section. |
| `apps/web/components/dynamic/dynamic.module.css` | Append flat CSS classes for `intro-motion.tsx`. |

---

## 8. Execution Schedule (2:00 PM – 9:00 PM Caracas) & Cut Line

Total budget: **4.5–5.5 h** for a DeepSeek executor, leaving buffer before the **9:00 PM Caracas UI freeze**. Each phase ends with `typecheck` + `check:copy` green before starting the next.

| Phase | Target Window (Caracas) | Est. Hours | Deliverables | Gate |
| --- | --- | :---: | --- | --- |
| **P1: Pure Math & Browser RPC** | 2:00 – 3:30 PM | 1.5 h | `base58.ts`, `browser-rpc.ts`, `browser-decode.ts`, `rules.ts`, `verify-level.ts`, fix `verify.ts` Base58 support, additive counters in `types.ts`/`live-adapter.ts`/`fixtures.ts` | `pnpm --filter @fiapact/web typecheck` |
| **P2: `/profile` + `"Verificar nivel"`** | 3:30 – 5:00 PM | 1.5 h | `profile.module.css`, `profile-analysis.tsx`, `level-verifier.tsx`, `app/profile/page.tsx`, mount links in `site-shell.tsx`, `funder/page.tsx`, `audit/page.tsx` | `typecheck` + `check:copy` |
| **P3: Borrower `"Tu camino de niveles"`** | 5:00 – 6:00 PM | 1.0 h | `components/borrower/level-ladder.tsx`, mount in `app/borrower/profile-tabs.tsx` (Carmen tab only) | `check:copy` (borrower jargon = 0) |
| **P4: Intro Motion + Simulator + Polish** | 6:00 – 7:30 PM | 1.5 h | `intro-motion.tsx` + mount on `/`, 3-button local rule simulator + `curl` copy on `/profile`, optional level-up micro-motion, live devnet browser verification, `next build` | `typecheck` + `check:copy` + `build` |
| **Freeze Buffer** | 7:30 – 9:00 PM | 1.5 h | Fix any devnet edge case, rehearse video beats, verify 4x CPU throttle + reduced motion | All §9 checks green |

### Cut Line (If Time Slips Past 7:00 PM Caracas)
Drop strictly in this order — **never cut the core proof**:
1. Drop optional level-up micro-motion (§5.3) → keep static green state + existing M6 dialog.
2. Drop `<IntroMotion />` (§5.1) → keep `/` instant render.
3. Drop `"Copiar comando curl"` button → keep browser-direct devnet proof.
4. Drop 3-button local rule simulator → keep live devnet `"Verificar nivel"` (`COINCIDE` / `NO COINCIDE`).
5. Drop Proof 3 (`lines_hash`) inside `/profile` → already available on `/audit`.

**Never cut:** (a) `/borrower` `"Tu camino de niveles"` (zero jargon, `Nivel 1/2/3/TBD`), (b) `/profile` input breakdown with Explorer links, (c) zero-backend browser `"Verificar nivel"` against devnet returning `COINCIDE` / `NO COINCIDE`, (d) `Simulado` / `Valor de diseño` / `DayClosed.on_time` honesty labels, (e) `check:copy` exit 0.

---

## 9. Observable Acceptance Criteria

### A. Command Gates (Must Exit 0)
- [ ] `pnpm --filter @fiapact/web typecheck` exits 0.
- [ ] `pnpm --filter @fiapact/web check:copy` exits 0 (borrower jargon = 0, compliance = 0, mandatory phrases intact).
- [ ] `pnpm --filter @fiapact/web build` exits 0.
- [ ] `git diff --stat` touches **only** `apps/web/**` (no changes under `programs/`, `packages/sdk/`, `services/`, `tests/`, `apps/merchant/`, `apps/web/package.json`, or `apps/web/app/globals.css`).
- [ ] Secret & mainnet check: `rg -i 'mainnet-beta|BEGIN [A-Z ]*PRIVATE KEY' apps/web/app/profile apps/web/components/profile apps/web/lib/profile-level apps/web/components/borrower/level-ladder.tsx apps/web/components/dynamic/intro-motion.tsx` returns **zero matches** (except the explicit refusal guard pattern `/mainnet/i`).

### B. Browser Walkthrough (Observed Live)
- [ ] **Intro motion (`/`):** Fresh tab plays 1,350 ms custody rail (`Fondeado → En custodia → Proveedor → Pagado`) + `Fiapact` wordmark, then fades out; reload does **not** replay; click/Esc skips immediately; `prefers-reduced-motion: reduce` and `NEXT_PUBLIC_FIAPACT_DYNAMIC=off` skip completely; `/borrower` never shows the intro.
- [ ] **Borrower ladder (`/borrower`):** Carmen tab displays **`Tu camino de niveles`** (`Nivel 1 · US$100`, `Nivel 2 · US$250`, `Nivel 3 · US$500`, `Niveles 4–5 · TBD`), live counters, and plain-Spanish rules. Inspecting rendered `document.body.innerText` on `/borrower` finds zero banned jargon words and zero Base58 strings. Switching to Andreína's tab hides the ladder and preserves the `Solo pantalla · hoja de ruta` banner.
- [ ] **Profile analysis (`/profile`):** Shows every `MerchantProfile` input (`closed_pacts`, `on_time_payments`, `confirmed_deliveries`, `late_payments`, `disputes_opened`/`disputes_lost`, `defaults`, `frozen`/`locked`, `kyc_attested` labelled `Screening simulado`, `attested_income`) with working cluster-aware Explorer links and the `Config.level_limits` table.
- [ ] **Zero-backend `"Verificar nivel"` (`/profile#verificar-nivel`):** With DevTools → Network open, clicking **`Verificar nivel directo en devnet`** triggers `POST https://api.devnet.solana.com` directly from the browser (zero `/api/*` calls), decodes `Config` + `MerchantProfile` + devnet events, and resolves green **`COINCIDE · NIVEL VERIFICADO`** with source badge **`DEVNET EN VIVO · DIRECTO DESDE TU NAVEGADOR`** and the visible `DayClosed.on_time` transparency note.
- [ ] **Mainnet refusal & divergence proof:** Entering a `mainnet` RPC URL is rejected before any network call. Clicking **`Simular cierre atrasado`** or **`Simular pago a tiempo`** displays **`SIMULADO · SOLO EN TU NAVEGADOR`** and immediately flips the comparison chip to red **`NO COINCIDE`**, returning to green **`COINCIDE`** on **`Restaurar estado real`**.
- [ ] **Offline/fixture honesty:** Clicking **`Probar con datos del fixture (Simulado)`** stamps **`SIMULADO · DATOS DE PRUEBA`** and never displays a devnet-verified pill.

---

## 10. Video (≤ 3:00 Master) & README Integration

### 10.1 Placement in `docs/storyboard-v2.md` (Master stays ≤ 2:51)
- **Beat 1 (0:00–0:08) — Opening:** Capture Landing `/` with `?intro=1` so the 1.35 s custody-rail wordmark intro opens the video cleanly before settling on the hero (`"A shop owner buys stock on credit... This is Fiapact: the tab that pays itself back. Everything you see is test data."`).
- **Beat 9 (1:49–2:06) — Repayment + Borrower Ladder:** After Carmen's QR split and daily close, switch to `/borrower`: show Spec 009 M6 (`¡Subiste a Nivel 2!`) and **`Tu camino de niveles`** (`US$100 → US$250 → US$500`, plain Spanish, zero jargon). VO: *"Paid on time with a confirmed delivery, the program itself raises her level — from US$100 to US$250 — and she sees plain rules, never a wallet."*
- **Beat 12 (2:24–2:43) — The Wow Moment (`/profile#verificar-nivel`):** Open `/profile`, pan briefly across the underwriting inputs (each with its Explorer link), then click **`Verificar nivel directo en devnet`** with DevTools Network visible (or source badge `DEVNET EN VIVO · DIRECTO DESDE TU NAVEGADOR`) resolving green **`COINCIDE · NIVEL VERIFICADO`**, followed by a 2-second click on **`Simular cierre atrasado`** showing `Línea congelada · NO COINCIDE`. VO: *"Anyone can verify why she earned that level. This page queries Solana devnet straight from your browser — zero backend, zero wallet — recomputes the level from the events, and proves it matches. Miss one close, and the rules freeze the line."*
- **Pollar / Short Cut (≤ 2:00, if needed):** Keep Beat 1 intro + Beat 12 10-second `/profile#verificar-nivel` click (`COINCIDE`) right before the closing program-address card.

### 10.2 README Addition (4-Line Block under `README.md` §4 Demo)
Add a concise, verifiable callout (only after implementation is merged and observed):
> **Verify Carmen's level yourself (zero backend, zero wallet):** Open `/profile#verificar-nivel` and click **Verificar nivel directo en devnet**. Your browser queries Solana devnet directly for program `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G`, decodes `Config` and `MerchantProfile` bytes plus program events, and proves `COINCIDE` / `NO COINCIDE` locally. On `/borrower`, **Tu camino de niveles** shows the same progressive-level rules (`Nivel 1 US$100 → Nivel 2 US$250 → Nivel 3 US$500`, design values; `Niveles 4–5 TBD`) in plain Venezuelan Spanish with zero crypto jargon.

---

## 11. Self-Refutation: 3 Strongest Ways This Could Fail or Look Fake (and Mitigations)

| # | Strongest Failure / Skepticism Vector | Why It Happens | Concrete Mitigation Built Into Spec 011 |
| --- | --- | --- | --- |
| **1** | **Public devnet RPC 429 rate-limit or timeout kills `"Verificar nivel"` during live judging** | `https://api.devnet.solana.com` aggressively rate-limits parallel `getTransaction` bursts from browser IPs (especially shared venue Wi-Fi). If 60 txs fire concurrently, the verifier errors out on stage. | Use **1 single `getMultipleAccounts`** call for `Config` + `MerchantProfile`, bound `getSignaturesForAddress` to **`limit: 25`**, throttle `getTransaction` to **`concurrency: 2` with 200 ms spacing** and one backoff retry on 429, allow pasting any devnet/localnet RPC URL in the UI (mainnet hard-blocked), and offer a clearly stamped **`SIMULADO · DATOS DE PRUEBA`** fallback button so the page never dies blank. |
| **2** | **A sharp AI or Solana judge calls out that `DayClosed` omits `on_time` and `PactEvaluated` omits `eligible`** | Reading `programs/fiapact/src/events.rs` and `apps/web/lib/chain/verify.ts` L181 reveals that event logs alone cannot observe a non-frozen late close. Claiming "100 % proven from events alone" would look dishonest to the 60 % AI code reviewer. | Never overclaim. Cross-verify **two independent on-chain sources** (decoded events via `replayLevel` **and** raw `MerchantProfile` account counters `late_payments`, `on_time_payments`, `confirmed_deliveries`, `closed_pacts`, `frozen`, `locked`, `limit`), and render `replay.unobservableChecks` visibly right inside the verification card (*"DayClosed no publica on_time; contador leído directo de MerchantProfile"*). |
| **3** | **Judges think the verifier is faked because the rest of the hosted app runs in `fixture` mode (or the green badge looks hardcoded)** | By default `NEXT_PUBLIC_FIAPACT_MODE=fixture`. If `/profile` renders fixture numbers and `"Verificar nivel"` also ran over fixture props, a judge opening DevTools would see zero devnet traffic and suspect theater. | (a) Make **`Verificar nivel directo en devnet`** talk directly to `api.devnet.solana.com` from the browser **even when the server runs in `fixture` mode**, using the seeded devnet program ID and strict `DEVNET EN VIVO` vs. `SIMULADO` source pills. (b) Include the local **`Simulador de reglas`** so any judge can alter one outcome and watch the verdict flip red **`NO COINCIDE`** in real time — plus the **`Copiar comando curl`** proof outside our website. |
