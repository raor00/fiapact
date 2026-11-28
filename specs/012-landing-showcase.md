# Spec 012: Landing Showcase, Real Screenshot Gallery, Coco Rail & Paleta con Intención

Status: **design spec, not implemented.** Author role: Designer / Researcher (zero product code edited, zero devnet actions). Written 2026-11-28 (Caracas, UTC-4) at `HEAD 2720eb1` for Rafael and the DeepSeek UI executor (≈4 h execution budget before the **9:00 PM Caracas UI freeze**).

This spec upgrades Landing `/` (`apps/web/app/page.tsx`) from a static launcher into an **animated, evidence-first showcase** featuring: (1) purposeful scroll and custody-rail motion built strictly on the existing `motion` (`14.14.0`) library, (2) **12 real screenshots** captured automatically from the running app via headless Chrome CDP (zero mockups, zero new npm dependencies), (3) a dedicated **Coco Wallet Venezuelan Pago Móvil rail** section, (4) a verifiable **"Cómo cumplimos"** requirements-to-proof matrix, and (5) a research-backed **"Paleta con intención"** introducing restrained **Trust Blue** for custody, verification, and audit, plus an evidence-based recommendation on Open Decision **O3** (daylight light mode for `/borrower/*`).

> **Design thesis (lead with the answer):** A judge landing on `/` should understand Fiapact in 15 seconds without clicking away: watch a single Pact move through program custody, inspect **12 real screenshots** of every role (phone-framed for Carmen, browser-framed for ops/audit), see how **Coco** handles Venezuelan Pago Móvil inside `/borrower/checkout` while Solana stays the custody and audit spine, and verify every hackathon claim directly against the deployed devnet program (`2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G`, **23 instructions · 29 events · 5 roles · 0 backend services**). Every honesty label imports from `apps/web/lib/honesty-labels.ts` (`Devnet` for live chain reads/txs, `Piloto` for everything non-live; zero `"Simulado"` or `"Datos de prueba"`; `"dólares digitales de prueba"` preserved verbatim).

---

## 0. Ground-Truth Audit (Verified at `HEAD 2720eb1`)

| Verified Repo Fact | Exact Truth Today | Action in Spec 012 |
| --- | --- | --- |
| Program ID on Solana devnet | `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G` (`apps/web/lib/chain/cluster.ts`, `specs/010-devnet-release-runbook.md`) | Surface directly in Hero + "Cómo cumplimos" with cluster-aware Explorer link (`explorerAddressUrl`). |
| Program size & counts | `programs/fiapact/src/lib.rs` has **23** `pub fn` instructions; `programs/fiapact/src/events.rs` has **29** `#[event]` structs. Current `apps/web/app/page.tsx` still displays stale `29` / `32`! | **Fix on `/`:** Proof strip displays **`23` instrucciones**, **`29` eventos**, **`5` roles en pantalla**, **`0` servicios de backend**. |
| Honesty labels (`apps/web/lib/honesty-labels.ts`) | Already merged (`2720eb1`). Exports `DEVNET`, `LOCALNET`, `PILOT`, `PILOT_MODE`, `PILOT_LC`, `PILOT_UPPER`, `clusterChip()`, `dataSourceLabel()`. `check-copy.mjs` rejects `"simulado/simulada"` and `"datos de prueba"` in rendered `app/` & `components/` copy. | Landing imports exclusively from `lib/honesty-labels.ts`. Zero `"Simulado"` or `"Datos de prueba"` anywhere in landing copy or alt text. `"dólares digitales de prueba"` remains verbatim. |
| Motion & dialog dependencies | `motion` `14.14.0`, `@radix-ui/react-dialog` `1.3.1`, `@phosphor-icons/react` `2.1.10` already installed in `apps/web/package.json`. `RevealOnScroll` in `components/motion/entrance.tsx` currently aliases CSS `.rise` (fires on page load, not scroll). | Reuse `motion/react` + `@radix-ui/react-dialog` (zero new npm deps). Add progressive below-fold `<ScrollReveal>` / `<ScrollStagger>` that stays 100 % visible without JS. |
| Capture tooling on machine | No `playwright`/`puppeteer` in `node_modules`. **Installed:** `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`, `node v26.7.0` (native global `WebSocket` + `fetch`), `/opt/homebrew/bin/cwebp`. | Zero-dependency CDP capture script `apps/web/scripts/capture-showcase.mjs` → WebP via `cwebp -q 82 -m 6` (PNG fallback if `cwebp` absent). |
| Confirm modal (`M1`) capture trap | In fixture mode, `/borrower/pact` loads Pact #1042 (`order.state === "Released"`), where `canConfirm` is `false` and the M1 trigger button is disabled. | Add a 6-line **fixture-only** `?stage=shipped` query preview in `apps/web/app/borrower/pact/page.tsx` (strictly guarded by `detail.fixture === true`; ignored in live mode) so the capture script opens the real M1 modal and triggers the real D3+D4 custody release strip cleanly. |

---

## 1. Landing Section Map (`/` — Top to Bottom)

All new landing components live in `apps/web/components/landing/` with scoped flat styles in `apps/web/components/landing/landing.module.css`. **Never place landing components inside `components/dynamic/`** (because `scripts/check-copy.mjs` enforces borrower-only jargon & Base58 address bans on `components/dynamic/**`, whereas the landing legitimately renders the Solana program ID and mentions Coco Wallet).

| # | Section (`id`) | Purpose | Visual / Color Intent | Motion Specification (`transform` / `opacity` / SVG only) |
| --- | --- | --- | --- | --- |
| **S0** | Intro overlay *(existing)* | 1.35 s brand beat on first visit of session (`Fondeado → En custodia → Proveedor → Pagado` + wordmark `Fiapact`). | Flat `#0a0a0a` veil, 1 px rail, flat `--signal` packet, `--state-ok` on `Pagado`. | Existing `<IntroMotion />` untouched; renders over already-painted SSR HTML; skippable; `null` under reduced motion or `DYNAMIC=off`. |
| **S1** | **Hero con riel de custodia animado** (`#inicio`) | State the core promise in one sentence, prove the live devnet program exists, and animate one Pact moving stop-by-stop through custody. | Editorial dark `--bg`; `--signal` primary CTA; **Trust Blue (`--trust`)** for the `En custodia` stop, program ID pill + Explorer link, and verification badge; `--state-ok` strictly on `Liberado` & `Cobros`. Flat `1px solid var(--line)` rail container (do **not** wrap in `<Depth>` — avoids gradient/inset shadow). | Above-fold text renders immediately at `opacity: 1` (zero JS required for first paint). `<HeroCustodyRail />` runs a smooth SVG travelling packet (`y` transform inside `viewBox="0 0 8 100"`) synchronized to an active-stop state (`Fondeado → En custodia → Enviado → Liberado → Cobros`) + hairline progress line (`scaleY`) + interactive click/hover/focus pause so a visitor can inspect each stage's plain explanation. Reduced motion / `DYNAMIC=off`: static rail, packet parked, all 5 stops interactive. |
| **S2** | **Galería real de pantallas — "Así se ve cada pantalla"** (`#pantallas`) | Show **12 real captures** of the running app (zero mockups) organized as Carmen's mobile phone journey + desktop operations & audit screens. | Flat CSS phone bezels (`390:844`) for the 6 borrower shots and flat CSS browser frames (`1440:900`) for the 6 ops/audit shots; filter tabs (`Todas (12)` · `Quien pide · móvil (6)` · `Operación y auditoría (6)`); **Trust Blue** route/proof pill; click any frame to open a flat Radix Dialog lightbox (`Esc`, focus trap, previous/next keyboard arrows). | `<ScrollStagger>` animates frame cards in groups as they enter the viewport (`y: 16 → 0`, `opacity: 0 → 1`, `stagger = 0.06`, `DURATION.slow`, `EASE`, `viewportOnce`); card hover uses `Press` (`y: -2`, `PRESS_SPRING`); tab switches crossfade via `opacity` only (`DURATION.fast`). Zero CLS (`width`/`height` + `aspect-ratio` locked). |
| **S3** | **Riel venezolano vía Coco Wallet — "Cobrar con Pago Móvil sin salir de Fiapact"** (`#riel-coco`) | Explain cleanly how Fiapact uses Coco as the edge Venezuelan Pago Móvil rail inside `/borrower/checkout` while Solana remains the sole custody/credit/audit spine, with full pilot honesty. | Two-column split: left = honest explanation + **Two-Spine SVG architecture diagram** (Spine 1 in **Trust Blue** = Solana Devnet custody/audit; Spine 2 in `--signal` = Pago Móvil vía Coco inside Fiapact; blocked supplier Bs payout clearly marked in muted/amber hairline); right = real phone-framed screenshot `borrower-checkout-coco.webp` + CTA to `/borrower/checkout`. `Piloto` badge imported from `lib/honesty-labels.ts`. | `<ScrollReveal>` on copy & frame; SVG connector lines between the two spines draw once on scroll (`pathLength: 0 → 1`, `DURATION.draw`, `EASE`, `viewportOnce`). Reduced motion / `DYNAMIC=off`: lines start at `pathLength: 1`. |
| **S4** | **Matriz "Cómo cumplimos"** (`#como-cumplimos`) | Give AI & local judges a 1-screen audit table mapping each requirement (only claims true today) → proving screen → direct route + devnet proof link. | Structured 7-row architectural ledger with `1px solid var(--line)` borders, **Trust Blue** verification badges (`ShieldCheck` / `Lock` icons) and `--state-ok` verified tags (`CheckCircle` icon + text label — never color alone). | `<ScrollStagger>` row reveal (`stagger = 0.05`, `y: 12 → 0`, `opacity: 0 → 1`, `viewportOnce`). |
| **S5** | **Recorrido por roles — "Cinco roles, un mismo pedido"** (`#recorrido`) | Let any judge jump straight into all 6 live routes (`/audit`, `/borrower`, `/funder`, `/profile`, `/supplier`, `/officer`). | Preserves existing 6-card grid with `Press` hover lift, **Trust Blue** tags for `/audit` and `/profile`, honest `Devnet` / `Piloto` source chips from `lib/honesty-labels.ts`. | `<ScrollStagger>` with `Press` (`whileHover={{ y: -2 }}`, `whileTap={{ scale: 0.995 }}`). |
| **S6** | **Alcance honesto, cierre y divulgación** (`#verdad`) | Surface exact verified counts (`23` / `29` / `5` / `0`), honest scope boundaries (what is live on devnet vs `Piloto`), closing CTA to `/audit` & `/profile#verificar-nivel`, and mandatory currency disclosure. | Flat `1px solid var(--line)` proof strip (`23` instrucciones, `29` eventos, `5` roles, `0` backend) + flat closing panel (`border-left: 2px solid var(--trust)`, **no radial gradient**). | `<ScrollReveal>` on list & proof strip. Closing CTA static and immediately clickable. |

### Binding Motion & Visual Restraint Rules (Non-Negotiable)

1. **Properties allowed:** `transform` (`translateY`, `translateX`, `scale`, `scaleY`), `opacity`, and SVG geometry (`pathLength`, `y` inside fixed `viewBox`) **ONLY**. Never animate `width`, `height`, `top`, `left`, `margin`, `padding`, `filter`, or `box-shadow`.
2. **Hard off-switches:** Every client motion component reads BOTH `useReducedMotion()` (`motion/react`) AND `DYNAMIC_ENABLED` (`apps/web/lib/dynamic/event-bus.ts`, driven by `NEXT_PUBLIC_FIAPACT_DYNAMIC=off`). If either is active, the component renders **completely static** (`opacity: 1`, `transform: none`, no SVG packet loop).
3. **Zero slop in `landing.module.css`:** Zero neon, zero glow, zero `filter: drop-shadow` / `blur`, zero `backdrop-filter`, zero `linear-gradient` / `radial-gradient`, zero `box-shadow`. Depth comes solely from hairline borders (`1px solid var(--line)` / `var(--line-strong)` / `var(--trust-border)`), typography scale, and generous whitespace.
4. **Wordmark only:** Keep text wordmark `Fiapact` (Open Decision O1 remains open; zero SVG logo marks).
5. **First paint readable without JS:**
   - S1 Hero copy, CTAs, facts, and all 5 custody rail stops render at `opacity: 1` in SSR HTML.
   - `<ScrollReveal>` / `<ScrollStagger>` in `apps/web/components/landing/scroll-reveal.tsx` render at `opacity: 1` during SSR and on initial mount; inside `useEffect`, **only** elements whose `getBoundingClientRect().top > window.innerHeight * 0.92` arm a `motion` `whileInView` entrance (`viewportOnce = { once: true, margin: "0px 0px -12% 0px" }`). With JS disabled or slow hydration, 100 % of the page is visible and legible with zero blank white/black voids.
6. **Concurrent animation cap:** At most **2** animated regions active simultaneously (the hero rail packet pauses via `IntersectionObserver` when scrolled out of view).

---

## 2. Paleta con Intención (Research-Backed Color Architecture & O3 Decision)

### 2.1 Evidence vs. Opinion (Strict Separation)

| Claim / Area | Classification | Empirical / Standard Evidence | Practical Consequence for Fiapact |
| --- | --- | --- | --- |
| **Blue signals competence, security & trustworthiness in financial services** | **Verified (peer-reviewed)** | **Labrecque & Milne (2012)** (*J. Acad. Mark. Sci.*) establish empirically that blue maps consistently to **competence** (reliability, intelligence, security) and serves as an appropriateness cue in financial services; **Alberts & van der Geest (2011)** (*Technical Communication*) show color acts as an immediate trustworthiness cue on websites; **Cyr, Head & Larios (2010)** (*Int. J. Hum.-Comput. Stud.*) confirm cross-cultural color appeal directly impacts perceived **trust** and satisfaction. | Introduce a restrained, non-neon **Trust Blue** exclusively for custody vaults, verification (`Verificar nivel`), audit ledger proofs, and Explorer links. |
| **Dark text on light background (positive polarity) improves mobile readability, especially for small text & daylight** | **Verified (peer-reviewed + UX guidelines)** | **Piepenbrock, Mayr, Mund & Buchner (2013, 2014)** (*Ergonomics*; *Human Factors*) prove a robust **positive polarity advantage**: higher display luminance constricts the pupil, increasing depth of field and reducing optical aberrations/astigmatic halation; critically, **the advantage increases linearly as character size decreases** (2014). **Nielsen Norman Group** confirms light mode outperforms dark mode in bright ambient light and for readers with astigmatism. **CGAP** & **GSMA** mobile-money UX guides warn that outdoor daylight glare on low-end Android LCDs washes out low-contrast and dark interfaces. | Strongly favors a **daylight light theme** on Carmen's mobile routes (`/borrower/*`), while keeping dark mode on desktop judge/audit consoles (`/`, `/audit`, `/profile`, `/funder`, `/supplier`, `/officer`). |
| **Accessible contrast & non-color state redundancy** | **Verified (W3C standard)** | **WCAG 2.2** mandates **SC 1.4.3** (≥ **4.5:1** normal text, ≥ **3.0:1** large text), **SC 1.4.11** (≥ **3.0:1** active UI borders & graphical objects), and **SC 1.4.1** (color must **never** be the sole indicator of state or action). | Every text/background pair below is mathematically verified ≥ 4.5:1; every semantic state pairs color + Phosphor icon + explicit Spanish label. |
| **Green = growth/success; warm amber/brass = optimism/warmth; red = alert** | **Partially verified / design convention** | General semantic UI conventions (Material / HIG / CGAP DFS guidelines) align green with completion and red with error/risk; however, broad pop-psychology mappings (e.g., "purple = wisdom", "pink = tenderness") lack peer-reviewed proof for fintech conversion (**no verificado**). | Use green **strictly as earned state** (`Pagado`, `Liberado`, `Nivel +1`, `COINCIDE`); use muted brass (`--signal`) for warm interactive CTAs (never as a success/failure state); use red **strictly for real alerts** (`Congelada`, `NO COINCIDE`, `Sobrevendido`, kill switch). Omit decorative purple and pink. |
| **Specific hue conversion lift among Venezuelan micro-merchants** | **No verificado** | No peer-reviewed empirical study measuring color-driven credit/fintech conversion specifically in Venezuela was found. | Treat cultural fit below as **contextual risk mitigation**, never as a claimed conversion metric. |

### 2.2 Cultural Fit for Venezuela (Zero Partisan or Competitor Collision)

- **National tricolor & political polarization:** Venezuela's flag triad — saturated primary **yellow**, primary **cobalt blue**, and primary **red** — carries intense patriotic and partisan political symbolism across public life. In particular, saturated red as a dominant brand/surface color is strongly associated with partisan politics in Venezuela. **Rule:** Never combine saturated primary yellow + primary blue + primary red in equal visual weight, and **never** use red as a brand, hero, or decorative color (red appears *only* for genuine risk/freeze/mismatch alerts).
- **Avoiding local bank & fintech lookalikes:** Local banking and retail-credit conventions in Venezuela lean heavily on saturated single-hue blue, bright green, or loud orange hero blocks (no Venezuelan bank, fintech, or political party is named anywhere in this repo).
- **Why Fiapact's editorial palette stays unmistakably neutral and trustworthy:**
  - **90–95 % warm monochrome neutrals** (off-black `#0a0a0a` + warm paper `#f2efe9` on desktop/audit; warm daylight stone `#faf8f5` + deep charcoal `#141312` on borrower light surfaces).
  - **Desaturated slate-cerulean Trust Blue** (`#6ea8f7` dark / `#1d4ed8` light) used as a **precision accent** for custody and cryptographic verification — never a heavy corporate banner.
  - **Muted warm brass** (`#e0a95b` dark / `#8f5c0e` light) instead of primary flag yellow — signals warmth and optimism without tricolor or retail-promo noise.
  - **Optional terracotta friendly accent** (`#e8925a` dark / `#b84a14` light) restricted to tiny welcoming cues on borrower surfaces (e.g., onboarding/profile greeting tag) — never competing with alert red.
  - **Solana purple (`#9945FF`) retired from UI accents** in favor of Trust Blue so verification reads as institutional clarity rather than crypto-hype mystery.

### 2.3 Decided Palette — Exact Hex Tokens & Verified WCAG 2.2 Contrast Ratios

All contrast ratios below were mathematically verified with the WCAG 2.1/2.2 relative luminance formula.

#### A. Dark Surfaces (`:root` — Landing `/`, `/audit`, `/profile`, `/funder`, `/pact/*`, `/supplier`, `/officer`)

| Semantic Role | CSS Custom Property | Hex | Tested Against | Verified Ratio | WCAG 2.2 | Allowed Usage |
| --- | --- | --- | --- | :---: | :---: | --- |
| Canvas | `--bg` | `#0a0a0a` | — | — | — | Page background (authority, focus, zero glare for desktop audit/video) |
| Elevated / Card | `--bg-elevated` / `--surface` | `#101010` / `#141312` | — | — | — | Flat hairline cards, browser/phone showcase frames |
| Secondary surface | `--surface-2` | `#1a1817` | — | — | — | Table hover, pills, nested panels |
| Primary ink | `--fg` | `#f2efe9` | `--bg` `#0a0a0a` | **17.25:1** | AAA | Headings, body copy, amounts |
| Secondary ink | `--fg-muted` | `#a49b90` | `--bg` / `--surface` | **7.23:1 / 6.78:1** | AAA / AA | Descriptions, table sub-copy |
| Faint ink (metadata) | `--fg-faint` *(lift from `#6f6862` to `#8c847b` for AA)* | `#8c847b` | `--bg` `#0a0a0a` | **5.38:1** | AA | Captions, mono labels (note: existing `#6f6862` is `3.61:1`, fails normal-text AA; lifting to `#8c847b` fixes AA across all metadata) |
| **Trust Blue (NEW)** | `--trust` | `#6ea8f7` | `--bg` / `--surface` / `--surface-2` | **8.11:1 / 7.61:1 / 7.25:1** | AAA | Custody vault node, `Verificar nivel`, audit ledger headers, Explorer proof links |
| **Trust Blue tint (NEW)** | `--trust-bg` | `#0e1a2b` | `--trust` / `--trust-text` `#b8d5fc` | **7.16:1 / 11.62:1** | AAA | Custody notices, verified-proof pills, `En custodia` highlight |
| **Trust Blue border (NEW)** | `--trust-border` | `#4a82cf` | `--surface` `#141312` | **4.76:1** | AA (1.4.11) | Active custody rail border, verification panel hairline |
| **Trust Blue solid ink (NEW)** | `--trust-ink` | `#071426` | `--trust` `#6ea8f7` | **7.57:1** | AAA | Text inside a filled Trust Blue button/chip |
| Growth / Success (state only) | `--state-ok` | `#14f195` | `--bg` / `--surface` / `#082019` | **13.24:1 / 12.41:1 / 11.41:1** | AAA | **States only:** `Pagado`, `Liberado`, `Nivel +1`, `COINCIDE` |
| Success solid ink | `--state-ok-ink` | `#03251a` | `--state-ok` `#14f195` | **10.94:1** | AAA | Text on filled success chip |
| Warm Signal (optimism) | `--signal` | `#e0a95b` | `--bg` / `--surface` | **9.42:1 / 8.83:1** | AAA | Primary CTAs, travelling packet, active nav accent (**never a state**) |
| Signal solid ink | `--signal-ink` | `#2a1d09` | `--signal` `#e0a95b` | **7.82:1** | AAA | Text on filled brass CTA |
| Warning (honesty amber) | `--warn` / `--warn-bg` | `#e0a95b` / `#241a0c` | `--warn` on `--warn-bg` | **8.14:1** | AAA | Overdue close, `Piloto` / `En proceso` honesty notices (paired with `Warning` icon) |
| Friendly Accent (optional) | `--friendly` | `#e8925a` | `--bg` / `--surface` | **8.19:1 / 7.68:1** | AAA | Small welcoming borrower micro-accent only (optional; never error/alert) |
| Alert Red (real alerts only) | `--alert` / `--alert-bg` | `#ff6b5a` / `#2a1210` | `--bg` / `--alert-bg` | **7.07:1 / 6.29:1** | AAA / AA | Frozen/locked line, `NO COINCIDE`, `Sobrevendido`, red kill switch (**never decorative**) |

#### B. Light Daylight Borrower Surfaces (`[data-theme="borrower-light"]` — `/borrower/*` if O3 Option A is approved)

| Semantic Role | CSS Custom Property | Hex | Tested Against | Verified Ratio | WCAG 2.2 |
| --- | --- | --- | --- | :---: | :---: |
| Daylight canvas | `--bg` | `#faf8f5` | — | — | Warm non-glare paper neutral (CGAP/NN/g daylight spec) |
| Card surface | `--bg-elevated` / `--surface` | `#ffffff` / `#ffffff` | — | — | Crisp separation with `1px solid #d9d4cc` (`--line`) |
| Secondary surface | `--surface-2` | `#f2eee8` | — | — | Subtle recessed panels, meter tracks |
| Control border (1.4.11) | `--line-strong` | `#8a8278` | `--surface` `#ffffff` | **3.79:1** | AA (1.4.11 ≥ 3.0:1) |
| Primary ink | `--fg` | `#141312` | `--bg` `#faf8f5` | **17.51:1** | AAA |
| Secondary ink | `--fg-muted` | `#57524c` | `--bg` / `#ffffff` | **7.29:1 / 7.73:1** | AAA |
| Faint ink | `--fg-faint` | `#666059` | `--bg` / `#ffffff` | **5.86:1 / 6.21:1** | AA |
| **Trust Blue** | `--trust` / `--trust-bg` | `#1d4ed8` / `#eef4fc` | `--bg` / `#ffffff` / `--trust-bg` | **6.32:1 / 6.70:1 / 6.06:1** | AA |
| **Trust Blue solid ink** | `--trust-ink` | `#ffffff` | `--trust` `#1d4ed8` | **6.70:1** | AA |
| Growth / Success (state) | `--state-ok` / `--ok-bg` | `#067a46` / `#eaf8f0` | `--bg` / `#ffffff` / `--ok-bg` | **5.11:1 / 5.41:1 / 4.94:1** | AA *(replaces `#14f195`, which fails AA on light backgrounds!)* |
| Warm Signal (CTA) | `--signal` / `--signal-ink` | `#8f5c0e` / `#ffffff` | `--bg` / `#ffffff` / `--signal` | **5.35:1 / 5.67:1 / 5.67:1** | AA |
| Warning (honesty) | `--warn` / `--warn-bg` | `#8a5200` / `#fdf4e3` | `--warn` on `--warn-bg` | **5.85:1** | AA |
| Friendly Accent | `--friendly` | `#b84a14` | `--bg` / `#ffffff` | **4.92:1 / 5.21:1** | AA |
| Alert Red | `--alert` / `--alert-bg` / `--alert-ink` | `#b91c1c` / `#fdecec` / `#ffffff` | `--bg` / `--alert-bg` / `--alert` | **6.10:1 / 5.66:1 / 6.47:1** | AA |

#### C. Color-Blind Safety (Protanopia & Deuteranopia — WCAG 1.4.1 Mandatory Contract)

Running Viénot/Machado dichromacy simulation on the palette above proves two critical facts:
1. **Trust Blue (`#6ea8f7` dark / `#1d4ed8` light) stays cleanly separated in blue** under both protanopia (`#88adfa` / `#0065dc`, contrast 8.33:1 / 5.39:1) and deuteranopia (`#76a0f5` / `#0053d5`, contrast 7.17:1 / 6.57:1).
2. **Green (`--state-ok`), Brass (`--signal`), Orange (`--friendly`), and Red (`--alert`) converge into overlapping yellow-olive hues** under red-green dichromacy (while keeping luminance contrast ≥ 4.57:1).

**Binding implementation rule (WCAG 1.4.1):** **No state or verdict may ever rely on color alone.** Every state badge, rail stop, and proof row MUST render three simultaneous cues:
- **Color token** (`--trust`, `--state-ok`, `--warn`, `--alert`)
- **Distinct Phosphor icon** (`Lock` / `ShieldCheck` for custody & verification; `CheckCircle` for paid/released/COINCIDE; `Warning` for overdue/frozen/NO COINCIDE; `Cpu` for agent)
- **Explicit Spanish text label** (`En custodia`, `Liberado`, `COINCIDE`, `NO COINCIDE`, `Pausado por cierre pendiente`, `Piloto`, `Devnet`).

### 2.4 Recommendation on Open Decision O3 (Light Borrower Theme vs. Dark Everywhere)

| Option | Description | Evidence Alignment | Hour Cost Before 9:00 PM Freeze | Verdict |
| --- | --- | --- | :---: | --- |
| **Option A — Scoped Daylight Light Borrower (`/borrower/*`) + Dark Landing/Ops** | Add `[data-theme="borrower-light"]` token block in `globals.css` + attribute on `app/borrower/layout.tsx` wrapper + swap 7 hardcoded hexes (`6` in `globals.css` `.demo-bar`/`.site-footer`/`.notice-*`/`.danger`, `1` in `components/coco/coco.module.css:104`). | **100 % aligned** with Piepenbrock et al. (2013/2014), NN/g, CGAP/GSMA, and `docs/brand.md` §3 (*cheap Android in daylight*). Also creates instant visual contrast in the landing's Screenshot Gallery (daylight phone captures pop cleanly inside dark flat bezels, proving the borrower/ops separation at a glance). | **1.0 – 1.25 h** *(must run **before** `capture-showcase.mjs` so phone screenshots capture the light UI)* | **RECOMMENDED** *(subject to `globals.css` being clean across lanes)* |
| **Option B — Dark Everywhere + Trust Blue Tokens Only** | Add only `--trust`, `--trust-bg`, `--trust-border`, `--trust-text`, `--trust-ink`, `--friendly` (and optional `--fg-faint` AA lift) to `:root` in `globals.css`; leave `/borrower/*` dark. | Satisfies Trust Blue & AA contrast on dark, but leaves O3 open (sub-optimal for outdoor cheap Android screens). | **0.25 h** | **Clean Cut-Line Fallback** *(take immediately if clock passes 17:30 Caracas or another lane has `globals.css` dirty)* |

### 2.5 Minimal Shared `apps/web/app/globals.css` Diff & Coordination Rule

> **Shared-file coordination rule (MANDATORY):** `apps/web/app/globals.css` is shared across lanes. Before editing it, the executor MUST verify `git status --short apps/web/app/globals.css` is empty and no other active lane holds uncommitted edits to `globals.css`. Apply the minimal token diff in **one isolated commit** (`style(web): add trust-blue palette tokens and optional borrower-light theme`) before landing components consume those variables.

**Exact existing files touched for Paleta con intención:**
1. `apps/web/app/globals.css` — minimal additive diff:
   - Inside `:root` (lines 16–80): add `--trust: #6ea8f7; --trust-bg: #0e1a2b; --trust-border: #4a82cf; --trust-text: #b8d5fc; --trust-ink: #071426; --friendly: #e8925a; --ok-bg: #082019; --ok-text: #a9f5d2; --alert-text: #ffc9c2; --warn-text: #f6d9ac; --chrome-bg: #060606; --footer-bg: #070707; --alert-ink: #1a0705;` and lift `--fg-faint` from `#6f6862` to `#8c847b` (AA 5.38:1). Add utility `.pill-trust` (matching `.pill-ok` structure with `--trust` / `--trust-bg` / `--trust-border`).
   - *(Only if Option A approved)* Replace the 7 hardcoded dark hexes at lines `274, 449, 613, 619, 624, 625, 784` with `var(--chrome-bg)`, `var(--footer-bg)`, `var(--alert-text)`, `var(--warn-text)`, `var(--ok-bg)`, `var(--ok-text)`, `var(--alert-ink)`, and append one scoped `[data-theme="borrower-light"]` block overriding `:root` variables with §2.3 B values (plus `color-scheme: light` and suppressing `body::before`/`body::after` inside the scoped wrapper via flat background `var(--bg)`).
2. *(Only if Option A approved)* `apps/web/app/borrower/layout.tsx` — wrap returned fragment in `<div data-theme="borrower-light" className="borrower-theme">...</div>` (preserve the literal `"dólares digitales de prueba"` untouched so `check:copy` passes).
3. *(Only if Option A approved)* `apps/web/components/coco/coco.module.css` line 104 — change `background: #060606;` to `background: var(--chrome-bg);`.
4. `apps/web/components/profile/profile.module.css` & `apps/web/components/audit/*` *(small 5-line follow-up if time permits; optional)* — apply `--trust` / `.pill-trust` to the `"Verificar nivel"` primary action/header pill and Explorer proof links so Trust Blue reads consistently from Landing `/` through `/audit` and `/profile`.

---

## 3. Real Screenshot Gallery & Zero-Dependency CDP Capture Script

### 3.1 Capture Script Specification (`apps/web/scripts/capture-showcase.mjs`)

- **Zero new dependencies in `package.json`:** Uses **Node 26 built-in `WebSocket` + `fetch`** driving headless Chrome via Chrome DevTools Protocol (CDP).
- **Browser resolution:** `process.env.CHROME_BIN` → `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome` → `google-chrome` / `chromium` on `PATH`. Fails fast with an actionable message if not found.
- **Target server:** `process.env.SHOWCASE_BASE_URL ?? "http://127.0.0.1:3000"`. Checks `GET /` returns HTTP 200 before launching Chrome (prints instructions to run `pnpm --filter @fiapact/web start` or `dev` if down).
- **Determinism protocol before every shot:**
  1. `Page.addScriptToEvaluateOnNewDocument`: sets `sessionStorage.setItem("fiapact.intro.seen", "1")` so `<IntroMotion />` never obscures screenshots.
  2. `Emulation.setEmulatedMedia({ features: [{ name: "prefers-reduced-motion", value: "reduce" }] })` so CSS/Motion transitions snap cleanly to their final resting frame.
  3. **Viewport emulation via `Emulation.setDeviceMetricsOverride`:**
     - **Phone (`phone`):** `width: 390, height: 844, deviceScaleFactor: 2, mobile: true` + `Emulation.setTouchEmulationEnabled({ enabled: true })`.
     - **Desktop (`desktop`):** `width: 1440, height: 900, deviceScaleFactor: 2, mobile: false` + `Emulation.setTouchEmulationEnabled({ enabled: false })`.
  4. Navigate → wait for `Page.loadEventFired` + `document.fonts.ready` + 350 ms settle → run shot-specific DOM interaction (if any) + 300 ms settle → `Page.captureScreenshot({ format: "png", captureBeyondViewport: false })`.
  5. **Image optimization:** If `cwebp` is on `PATH` (verified at `/opt/homebrew/bin/cwebp`), convert raw PNG via `cwebp -q 82 -m 6 -resize <outW> <outH>` (`outW=780, outH=1688` for 2× crisp phone frames or `390×844` if exceeding 90 KB; `outW=1440, outH=900` for desktop) and delete the temp PNG. If `cwebp` is absent, keep optimized `.png` and print a warning. Write a tiny manifest `apps/web/lib/landing/showcase-manifest.json` (or static TS table) recording actual filename, byte size, and `source` (`devnet` vs `piloto`) for each shot.
- **Size budgets (enforced by script exit warning / acceptance check):**
  - Phone `.webp`: **≤ 90 KB** each
  - Desktop `.webp`: **≤ 120 KB** each
  - Total 12-shot gallery: **≤ 1.1 MB** combined (**0 KB** transferred on initial mobile above-the-fold load thanks to `loading="lazy"`).

### 3.2 Complete 12-Shot Inventory (`apps/web/public/showcase/*.webp`)

Every single screenshot is a **real capture of the running app** (zero Figma/SVG mockups, zero invented UI). Every `alt` text is plain Spanish and `check:copy`-clean (zero `"simulado"`, zero `"datos de prueba"`, zero compliance-banned terms).

| # | Output File (`public/showcase/`) | Viewport | Route & Exact Capture Trigger | What It Proves | Spanish `alt` Text (Exact, `check:copy`-Clean) |
| --- | --- | :---: | --- | --- | --- |
| **01** | `01-borrower-profile-levels.webp` | Phone `390×844` | `/borrower` (Carmen tab active; scroll ~180 px so level dial + `"Tu camino de niveles"` 4-rung ladder fill frame) | Progressive levels in plain Venezuelan Spanish (`US$100 → US$250 → US$500`, `TBD` L4–L5) with zero technical jargon. | `Vista móvil del perfil de Carmen con su nivel actual y la escalera Tu camino de niveles en español claro.` |
| **02** | `02-borrower-catalog-proposal.webp` | Phone `390×844` | `/borrower/catalog` (scroll so Distribuidora Aurora `FRS-IP13-SIL` + plain Spanish proposal card with `custodia del programa hasta que confirmes` is centered) | Concrete single-line purchase order from verified supplier catalog, never cash to the borrower. | `Vista móvil del catálogo de proveedores verificados con la propuesta de compra de 40 forros a Distribuidora Aurora en custodia del programa.` |
| **03** | `03-borrower-pact-confirm-modal.webp` | Phone `390×844` | `/borrower/pact?stage=shipped` *(fixture-only preview hook)* → click button `"Llegó bien, es lo que pedí"` → wait for `[role="dialog"]` visible | Irreversible delivery confirmation guardrail (`¿Llegó tu pedido?` + `Confirma solo si revisaste la mercancía.`). | `Modal móvil de confirmación de entrega con el aviso Confirma solo si revisaste la mercancía antes de liberar el pago al proveedor.` |
| **04** | `04-borrower-checkout-coco.webp` | Phone `390×844` | `/borrower/checkout` → click `[role="tab"]` `"Pago Móvil vía Coco"` → click primary CTA inside `CocoCheckoutEmbed` so the honest in-page `Piloto` receipt renders | Coco Pago Móvil rail embedded directly inside Fiapact (zero redirect to another app, honest non-final `En proceso` receipt). | `Vista móvil de Cobrar venta con la pestaña Pago Móvil vía Coco dentro de Fiapact y su comprobante en modo piloto.` |
| **05** | `05-borrower-daily-close.webp` | Phone `390×844` | `/borrower/daily-close` (America/Caracas date & pending Pago Móvil/cash share visible) | Rail-B daily close rule anchored to `America/Caracas` business date. | `Vista móvil del Cierre del día con fecha de Caracas y el resumen de ventas en Pago Móvil o efectivo por liquidar.` |
| **06** | `06-borrower-restock.webp` | Phone `390×844` | `/borrower/restock` (policy caps + reserve label + red `"Apagar reposición automática"` button visible) | Bounded restock policy funded only by the borrower's own sales reserve, with visible red kill switch. | `Vista móvil de reposición automática dentro de tus topes, reserva de ventas propias y el botón rojo para apagarla.` |
| **07** | `07-funder-marketplace.webp` | Desktop `1440×900` | `/funder` (Carmen's named Pact with SKU breakdown & KYB badge + Andreína screen-only preview card) | 1 funder ↔ 1 named Pact (no pool), SKU transparency, zero yield promises, honest roadmap badge on Andreína. | `Pantalla de escritorio del fondeador con Pacts nominativos, desglose por producto, insignia de proveedor verificado y tarjeta de hoja de ruta.` |
| **08** | `08-supplier-portal.webp` | Desktop `1440×900` | `/supplier` (Distribuidora Aurora KYB badge, delivery counters, `Pagado y en custodia` order with vault balance & `"Marcar enviado"`) | Supplier sees funds locked in program custody before shipping and gets paid only upon borrower confirmation. | `Portal de Distribuidora Aurora en escritorio mostrando el pedido pagado y en custodia, contadores de entregas y acción de despacho.` |
| **09** | `09-officer-panel.webp` | Desktop `1440×900` | `/officer` (Confirm terms, Open disputes all-or-nothing ruling, Line freeze & global agent pause controls) | Human-in-the-loop compliance controls: confirm terms, all-or-nothing dispute arbitration, freeze line, pause agents. | `Panel del oficial de cumplimiento con confirmación de términos, resolución de disputas todo o nada, congelamiento de línea y pausa de agentes.` |
| **10** | `10-public-audit.webp` | Desktop `1440×900` | `/audit` → click `"Verificar"` button → wait for verification verdict + Money Trail & Per-SKU table visible | Zero-backend public audit reconstructed from program events with SHA-256 hash check and cluster-aware Explorer links. | `Pantalla de auditoría pública en escritorio con el rastro del dinero, tabla por producto, verificación de huella y enlaces al explorador.` |
| **11** | `11-profile-verify-level.webp` | Desktop `1440×900` | `/profile` → scroll `#verificar-nivel` into view → click `"Verificar nivel directo en devnet"` (wait up to 12 s for `COINCIDE`; if offline/rate-limited, fall back to fixture button and log source clearly!) | Zero-backend browser-direct Solana devnet verification of `MerchantProfile` + `Config.level_limits` + event replay (`COINCIDE` / `NO COINCIDE`). | `Pantalla Análisis de perfil y nivel con cada entrada verificable y el resultado de Verificar nivel directo desde el navegador.` |
| **12** | `12-money-trail-dock-release.webp` | Desktop `1440×900` | `/pact/1042` with `sessionStorage.setItem("fiapact.dock.expanded", "open")` before load (showing the live floating `MoneyTrailDock` + `CustodyReleaseStrip` right over the `/pact/1042` Money Trail & Per-SKU breakdown) | Floating money-trail dock that stays on screen across roles and visualizes custody release from vault to supplier. | `Detalle del Pact con el panel flotante Rastro del dinero abierto y la franja de liberación de custodia al proveedor.` |

### 3.3 Pure-CSS Device Frames & Zero-CLS Image Rules

- **Phone frame (`.phoneFrame` in `landing.module.css`):** Pure CSS only (zero PNG/SVG phone illustrations): `border: 1px solid var(--line-strong); border-radius: 26px; padding: 10px 8px 12px; background: var(--bg-elevated);` with a 52×4 px centered speaker notch drawn via `::before` (`background: var(--line-strong); border-radius: 999px;`). Inner `.phoneScreen` has `border: 1px solid var(--line); border-radius: 18px; overflow: hidden; aspect-ratio: 390 / 844;`. **Zero `box-shadow`, zero gradients.**
- **Desktop browser frame (`.desktopFrame`):** Flat `border: 1px solid var(--line-strong); border-radius: 10px; background: var(--bg-elevated); overflow: hidden;`, with a 28 px flat chrome bar showing 3 monochrome 6 px bordered dots + monospace route chip (e.g. `/audit`) + `Devnet` or `Piloto` badge. Inner `.desktopScreen` has `aspect-ratio: 1440 / 900; overflow: hidden;`.
- **Zero CLS (`<img>` contract):** Every gallery image uses native `<img>` (avoids Next image-optimizer overhead on local static files while keeping exact layout box) with **explicit HTML attributes**:
  - Phone: `width={390} height={844} loading="lazy" decoding="async"`
  - Desktop: `width={1440} height={900} loading="lazy" decoding="async"`
  - CSS: `display: block; width: 100%; height: auto;` inside its fixed `aspect-ratio` container → **CLS = `0.00`**.

---

## 4. "Cómo cumplimos" — Requirements-to-Proof Matrix (`#como-cumplimos`)

**Rule:** Only claims that are **100 % true and clickable today** appear in this section. Aspirational features (live Coco mainnet, on-chain restock instructions G20–G23, live Andreína installments, Pollar/Firecrawl/ElevenLabs) are never claimed as built.

| # | Requisito (Judging & Product) | Qué existe hoy (verdad observable) | Pantalla que lo prueba | Ruta en vivo | Comprobante directo |
| --- | --- | --- | --- | --- | --- |
| **1** | **Un solo programa Anchor en Solana Devnet** | Programa desplegado en devnet (`2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G`), **23 instrucciones** y **29 eventos**, sin servicios de backend. | Auditoría pública & Perfil (`10-public-audit`, `11-profile-verify-level`) | `/audit` | Enlace `explorerAddressUrl(programId)` (`Devnet`) |
| **2** | **Custodia liberada solo al confirmar entrega** | `confirm_delivery` exige confirmación de quien pide (`released_by_confirmation = true`); el monto pasa de `order-vault` a Distribuidora Aurora, nunca a las manos de Carmen. Resguardo literal `Confirma solo si revisaste la mercancía.` en modal `M1`. | Pact + modal M1 & Proveedor (`03-borrower-pact-confirm-modal`, `08-supplier-portal`, `12-money-trail-dock-release`) | `/borrower/pact` | `/supplier` · `/pact/1042` |
| **3** | **Reembolso si el proveedor no despacha** | `expire_order` devuelve el 100 % (`order-vault → pact-vault → fondeador`, evento `OrderRefunded`) y cancela el Pact sin penalizar el nivel de Carmen; disputas se resuelven todo-o-nada por oficial humano (`resolve_dispute`). | Oficial & Pact reembolsado (`09-officer-panel`, `10-public-audit`) | `/officer` | `/pact/1038` · `/audit` |
| **4** | **Niveles progresivos determinísticos en cadena** | `evaluate_pact` calcula `Nivel 1 → Nivel 2 → Nivel 3` (`US$100 → US$250 → US$500`, valores de diseño; L4–L5 `TBD`) sin caja negra ni puntos. Cualquiera puede verificar el nivel directo desde su navegador contra devnet (`COINCIDE` / `NO COINCIDE`). | Tu camino de niveles & Verificar nivel (`01-borrower-profile-levels`, `11-profile-verify-level`) | `/profile#verificar-nivel` | `/borrower` · `explorerAddressUrl(programId)` |
| **5** | **Auditoría pública sin backend** | `/audit` lee `getSignaturesForAddress`, decodifica eventos Anchor en el cliente, recalcula SHA-256 `lines_hash` y enlaza cada firma al explorador según el clúster. | Auditoría pública (`10-public-audit`) | `/audit` | `explorerAddressUrl(programId)` |
| **6** | **Riel venezolano de Pago Móvil vía Coco** | Cobro de ventas por **Pago Móvil vía Coco** integrado dentro de `/borrower/checkout` (sin salir de Fiapact), en modo `Piloto` con recibo honesto `En proceso` (`reconciliation_required`). Pago al proveedor vía Coco bloqueado hasta confirmación empresarial. | Cobrar venta vía Coco (`04-borrower-checkout-coco`) | `/borrower/checkout` | `#riel-coco` |
| **7** | **Honestidad de cumplimiento, privacidad y alcance** | Cero datos personales en cadena (solo hashes salteados e indicadores), KYC/KYB en modo `Piloto`, Andreína marcada como hoja de ruta (`Solo pantalla`), reposición automática en modo `Piloto` con botón rojo de apagado, y puerta automática `check:copy` en verde. | Perfil, Reposición & Oficial (`01-borrower-profile-levels`, `06-borrower-restock`, `09-officer-panel`) | `/borrower/restock` | `/officer` · `/borrower` |

---

## 5. Coco Wallet Section (`#riel-coco`)

**Headline:** `Pago Móvil vía Coco, sin salir de Fiapact`  
**Eyebrow:** `Riel venezolano · Piloto` *(uses `PILOT` from `lib/honesty-labels.ts`)*

### Exact Architectural Story (Two-Spine Separation — Spec 008 Amendment 1)

1. **Solana Devnet sigue siendo la única columna de custodia, crédito y auditoría** (rendered in **Trust Blue `--trust`**): El fondeo nominativo, la custodia de entrega (`order-vault`), los abonos por venta, el cierre diario en hora de Caracas, el cálculo de niveles (`evaluate_pact`) y la auditoría pública (`/audit`) ocurren en el programa Anchor. Coco **nunca** reemplaza la custodia en Solana.
2. **Coco actúa en el borde venezolano dentro de `/borrower/checkout`** (rendered in `--signal`): El cliente del comercio paga su compra con **Pago Móvil vía Coco** directamente dentro de la pantalla de cobro de Fiapact — **sin redirigir a otra aplicación, sin catálogo externo y sin sacar a Carmen de su pantalla**.
3. **Honestidad de estado (`Piloto`, sin finalidad inventada):** En este piloto el flujo de Coco corre en modo **`Piloto`** (`PILOT` / `PILOT_MODE` de `lib/honesty-labels.ts`) y muestra un comprobante en estado **`En proceso · Pendiente de confirmación final`** (reflejando que `requestPagoMovilPayout` solo devuelve `status: "processing"` y requiere conciliación externa antes de darse por liquidado; no se mueven bolívares reales).
4. **Liquidación al proveedor vía Coco — explícitamente bloqueada:** El pago directo en bolívares al proveedor vía Coco figura bloqueado hasta que el equipo de Coco confirme un mecanismo empresarial de desembolso (hoy la primitiva documentada cubre cobro cliente → comercio, no pago de plataforma a proveedor).

**Visual pairing:** Left column = the 3 short honesty cards + flat hairline 2-spine SVG diagram (`pathLength` draw on scroll, zero glow/gradients); Right column = CSS phone-framed real capture `04-borrower-checkout-coco.webp` + CTA `Probar cobro con Coco en /borrower/checkout`.

---

## 6. Honesty Labels Contract (`apps/web/lib/honesty-labels.ts` — Binding Update)

Per Rafael's binding decision (merged in `2720eb1`):
- **Import every honesty label on `/` from `apps/web/lib/honesty-labels.ts`:** `DEVNET`, `LOCALNET`, `PILOT`, `PILOT_MODE`, `PILOT_LC`, `PILOT_UPPER`, `clusterChip`, `dataSourceLabel`.
- **Use `DEVNET`** (paired with cluster-aware Explorer links on ops/landing surfaces) **only** for real devnet artifacts: the deployed Anchor program (`2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G`), Explorer links, and live decoded devnet RPC reads.
- **Use `PILOT` / `PILOT_MODE`** for everything not live on chain: fixture gallery captures, Coco Pago Móvil checkout, KYC/AML screening, restock agent dry-run, and Andreína's screen-only tab.
- **Zero `"Simulado"`, `"simulada"`, or `"Datos de prueba"`** anywhere in `apps/web/app/page.tsx`, `apps/web/components/landing/**`, or `apps/web/lib/landing/**` (`scripts/check-copy.mjs` enforces this and exits 1 on any hit).
- **`"dólares digitales de prueba"` stays verbatim** in funding/disclosure copy (mandatory Spec 004 §5.1 phrase).

---

## 7. Spanish Copy Kit (`check:copy`-Verified)

Every string below avoids every compliance-banned term (`banco`, `financiera`, `rendimiento`, `garantizado`, `sin riesgo`, `inversionista`, `inversión`, `préstamo personal`, `crédito de consumo`, `USDT`, `custodio`, `puntos de reputación`, `cashback`) and avoids `"simulado"` / `"datos de prueba"`.

| Section / Element | Exact Spanish Copy |
| --- | --- |
| Hero eyebrow | `{dataSourceLabel(config.mode, config.cluster)} · Solana {clusterChip(config.cluster)}` |
| Hero H1 | `El fiado que se paga solo.` |
| Hero lede | `Cada comercio pide la mercancía que necesita para vender. El dinero va directo al proveedor, queda en custodia del programa hasta que la persona confirme que llegó bien y se devuelve con un porcentaje de cada venta.` |
| Hero primary CTA / secondary CTA | `Verificar en auditoría` (`/audit`) · `Ver las pantallas` (`#pantallas`) · `Entrar como Carmen` (`/borrower`) |
| Hero program proof pill | `{DEVNET} · Programa 2mNnRw…HD3G · Ver en explorador` |
| Gallery heading & lede | `Así se ve cada pantalla` / `Capturas reales de la aplicación corriendo: seis vistas móviles para quien pide y seis pantallas de operación, perfil y auditoría.` |
| Gallery filter tabs | `Todas (12)` · `Quien pide · móvil (6)` · `Operación y auditoría (6)` |
| Gallery caption note | `Capturas tomadas directo de la aplicación en {PILOT_MODE.toLowerCase()} con personas y comercios ficticios.` |
| Coco section heading & lede | `Pago Móvil vía Coco, sin salir de Fiapact` / `Solana sostiene la custodia, el crédito y la auditoría pública. Coco entra en el cobro venezolano por Pago Móvil dentro de la misma pantalla del comercio.` |
| Coco status chip | `{PILOT} · Cobro cliente → comercio integrado · Pago a proveedor bloqueado` |
| Coco CTA | `Abrir cobro con Coco` (`/borrower/checkout`) |
| Requirements heading & lede | `Cómo cumplimos` / `Solo lo que corre y se puede comprobar hoy: cada requisito enlaza a su pantalla y a su prueba en cadena.` |
| Roles heading & lede | `El mismo dinero visto desde cada lado` / `Carmen pide, el programa paga al proveedor, Distribuidora Aurora despacha, el oficial arbitra y cualquiera puede verificarlo.` |
| Truth strip counters | `23` Instrucciones · `29` Eventos · `5` Roles en pantalla · `0` Servicios de backend |
| Truth note 1 (Chain) | `Las cuentas y los movimientos se leen directo del programa desplegado en {DEVNET}, con enlace al explorador según el clúster configurado.` |
| Truth note 2 (KYC) | `La verificación de identidad y sanciones corre en {PILOT_LC} y está rotulada: en cadena solo se guarda una referencia salteada, nunca el documento.` |
| Truth note 3 (Andreína) | `Andreína es solo pantalla: compra productiva y cuotas fijas como hoja de ruta pendiente de revisión legal.` |
| Truth note 4 (Currency) | `Nada de esto es dinero real: los montos son dólares digitales de prueba en un clúster de prueba.` |
| Closing CTA | `Empezá por el registro, no por la promesa.` / `Abrí la auditoría o verificá el nivel directo contra {DEVNET} desde tu navegador, sin servidor intermedio.` |
| Footer disclosure | `{PILOT} Fiapact · personas y comercios ficticios · montos en dólares digitales de prueba. Este sitio no publica cifras proyectadas ni promete resultado alguno.` |

---

## 8. Files to Add & Minimal Edits to Existing Files

Zero edits to `programs/`, `packages/sdk/`, `services/`, `tests/`, `apps/merchant/`, or `apps/web/package.json` dependencies.

### New Files
```text
apps/web/
  scripts/
    capture-showcase.mjs              # Zero-dep Node 26 + headless Chrome CDP capture + cwebp optimizer
  public/showcase/
    01-borrower-profile-levels.webp   # ... through 12-money-trail-dock-release.webp (12 real captures)
  lib/landing/
    showcase-data.ts                  # Typed shot catalog (12 shots, explicit w/h, Spanish alt, route, tag), requirements matrix (7 rows), Coco cards — imports honesty-labels.ts
  components/landing/
    landing.module.css                # All Spec 012 flat styles: hero rail, CSS phone/desktop frames, gallery grid, lightbox, Coco split, requirements ledger (zero glow/gradients/blur/box-shadow)
    scroll-reveal.tsx                 # "use client" — Progressive below-fold ScrollReveal & ScrollStagger (100% SSR visible without JS; respects reduced motion & DYNAMIC_ENABLED)
    hero-custody-rail.tsx             # "use client" — Animated custody rail with Trust Blue custody highlight, synced active stop, pause on scroll/hover/focus
    screenshot-gallery.tsx            # "use client" — Filterable 12-shot CSS-framed gallery + Radix Dialog lightbox (keyboard Esc / Left / Right)
    coco-rail-section.tsx             # "use client" — Two-spine SVG diagram (scroll pathLength) + real Coco checkout phone frame + honest Pilot disclosures
    requirements-matrix.tsx           # Server-safe (wrapped in ScrollStagger) — "Cómo cumplimos" 7-row verifiable table with Explorer & route links
```

### Minimal Edits to Existing Files
| Existing File | Minimal Change |
| --- | --- |
| `apps/web/app/globals.css` | Apply §2.5 minimal token diff (**only when `git status --short apps/web/app/globals.css` is clean across lanes**): Trust Blue tokens + `.pill-trust` + `--fg-faint` AA lift (`#8c847b`) + optional `[data-theme="borrower-light"]` block (Option A). |
| `apps/web/app/borrower/layout.tsx` *(Option A only)* | Wrap fragment in `<div data-theme="borrower-light" className="borrower-theme">`, keeping `"dólares digitales de prueba"` literal untouched. |
| `apps/web/components/coco/coco.module.css` *(Option A only)* | Line 104: `#060606` → `var(--chrome-bg)`. |
| `apps/web/app/borrower/pact/page.tsx` | Accept optional `searchParams?: Promise<{ stage?: string }>`; **strictly when `detail.fixture === true && stage === "shipped"`**, render Pact #1042 order in `Shipped` state so M1 modal is genuinely triggerable for capture & demo (zero effect in live mode). |
| `apps/web/app/page.tsx` | Assemble S0–S6 using the new `components/landing/*` modules, `getConfig()`, `explorerAddressUrl()`, and `lib/honesty-labels.ts`; update proof strip from stale `29/32` to exact `23/29`. |

---

## 9. 4-Hour Execution Plan (Before 9:00 PM Caracas UI Freeze) & Cut Line

| Phase | Est. Time | Deliverables | Hard Gate |
| --- | :---: | --- | --- |
| **P1: Palette Tokens (+ O3 Option A if approved)** | 0.5 – 1.0 h | Verify `globals.css` clean → commit Trust Blue tokens (+ `[data-theme="borrower-light"]` if Option A) + 6-line fixture-only `?stage=shipped` hook on `/borrower/pact`. | `typecheck` + `check:copy` |
| **P2: CDP Capture Script & 12 Real Screenshots** | 1.0 h | Write `apps/web/scripts/capture-showcase.mjs`, start `apps/web`, capture all 12 real WebP shots into `apps/web/public/showcase/`, inspect images visually & verify size budgets. | All 12 files present, ≤ budget, visually verified (no blank/intro-covered shots) |
| **P3: Landing Components & Motion (`/` Assembly)** | 1.5 h | Build `landing.module.css`, `scroll-reveal.tsx`, `hero-custody-rail.tsx`, `screenshot-gallery.tsx`, `coco-rail-section.tsx`, `requirements-matrix.tsx`, `showcase-data.ts`, and wire `apps/web/app/page.tsx`. | `typecheck` + `check:copy` + `build` |
| **P4: QA, Performance, Reduced-Motion & Polish** | 0.5 h | Verify Lighthouse Mobile ≥ 80 (CLS `0.00`), no-JS SSR HTML, `prefers-reduced-motion: reduce`, `NEXT_PUBLIC_FIAPACT_DYNAMIC=off`, 320 px/390 px zero overflow. | All §10 criteria green |

### Strict Cut Line (Drop in This Order If Clock Passes 19:30 Caracas)
1. **Drop O3 Option A** (borrower light theme) → keep Option B (dark everywhere + Trust Blue tokens only) — saves 1.0 h immediately.
2. **Drop gallery lightbox modal** (`@radix-ui/react-dialog`) → frames link directly to their live routes instead.
3. **Drop gallery filter tabs** → render two clean static sub-grids (`Comercio · móvil` 6 shots + `Operación y auditoría` 6 shots).
4. **Drop Coco two-spine SVG `pathLength` draw** → render the static flat SVG diagram + real screenshot.
5. **Trim gallery from 12 shots to 6 core shots** (`01-borrower-profile-levels`, `03-borrower-pact-confirm-modal`, `04-borrower-checkout-coco`, `07-funder-marketplace`, `10-public-audit`, `11-profile-verify-level`) — **only** if capture debugging threatens the 9:00 PM freeze.

**Never cut:** (a) real screenshots (never substitute mockups), (b) `"Cómo cumplimos"` matrix with live links & devnet program ID, (c) Coco section with honest `Piloto` & blocked supplier payout, (d) Trust Blue tokens & WCAG AA contrast, (e) `lib/honesty-labels.ts` imports & `check:copy` exit 0, (f) explicit image `width`/`height` (`CLS = 0.00`), (g) `prefers-reduced-motion` & `NEXT_PUBLIC_FIAPACT_DYNAMIC=off` static fallbacks.

---

## 10. Observable Acceptance Criteria

### A. Automated Command Gates (Exit 0)
- [ ] `pnpm --filter @fiapact/web typecheck` exits 0.
- [ ] `pnpm --filter @fiapact/web check:copy` exits 0 (zero `"simulado"`, zero `"datos de prueba"`, zero compliance-banned words, zero borrower jargon leaks, all 5 Spec 004 mandatory phrases intact).
- [ ] `pnpm --filter @fiapact/web build` exits 0 with **zero new dependencies** in `apps/web/package.json`.
- [ ] `rg -n 'box-shadow|drop-shadow|backdrop-filter|filter:\s*blur|linear-gradient|radial-gradient' apps/web/components/landing/landing.module.css` returns **zero matches**.
- [ ] `rg -i 'mainnet-beta|BEGIN [A-Z ]*PRIVATE KEY' apps/web/app/page.tsx apps/web/components/landing apps/web/lib/landing apps/web/scripts/capture-showcase.mjs` returns **zero matches**.

### B. Screenshot & Performance Verification
- [ ] All 12 real captures exist in `apps/web/public/showcase/*.webp` (non-zero bytes; each phone shot ≤ 90 KB, each desktop shot ≤ 120 KB, combined ≤ 1.1 MB) and visually show real app UI (no `<IntroMotion />` veil, no blank canvas, no broken fonts).
- [ ] Every `<img>` in the gallery declares explicit `width`, `height`, `loading="lazy"`, `decoding="async"`, and Spanish `alt`.
- [ ] **Performance & CLS budget:** Chrome Lighthouse Mobile on `/` achieves **Performance ≥ 80** and **CLS = 0.00** (or, if local dev server overhead skews Lighthouse, `next start` production build verifies LCP ≤ 2.5 s, CLS = 0.00, total initial-viewport image transfer = 0 KB, total JS bundle delta ≤ 12 KB gzip).

### C. Behavioral, Accessibility & Honesty Walkthrough
- [ ] **First paint without JS:** `curl -s http://127.0.0.1:3000/ | rg 'El fiado que|Cómo cumplimos|Pago Móvil vía Coco|2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G'` matches full SSR content, and disabling JS in DevTools renders the entire landing readable at `opacity: 1`.
- [ ] **Reduced motion & kill switch:** Enabling OS `prefers-reduced-motion: reduce` OR running `NEXT_PUBLIC_FIAPACT_DYNAMIC=off` renders every section, rail, and diagram completely static with zero animations.
- [ ] **Palette & CVD:** Trust Blue (`#6ea8f7` dark / `#1d4ed8` light) appears on custody, verification, and audit elements; every state badge combines color + icon + text label; zero contrast failures on DevTools CSS overview / Lighthouse Accessibility ≥ 95.
- [ ] **Mobile overflow:** At `320×568` and `390×844`, `document.documentElement.scrollWidth <= window.innerWidth` on `/` (and on `/borrower/*` if O3 Option A applied).
- [ ] **Truth counts:** Proof strip on `/` displays **`23` instrucciones** and **`29` eventos** (not stale `29`/`32`), and all honesty labels come from `apps/web/lib/honesty-labels.ts`.

---

## 11. Self-Refutation: 4 Strongest Ways This Could Fail (and Mitigations)

| # | Failure / Skepticism Vector | Why It Happens | Concrete Mitigation Built Into Spec 012 |
| --- | --- | --- | --- |
| **1** | **Scroll-reveal hides sections when JS is slow, blocked, or during screenshot capture** | Naive Framer Motion `initial={{ opacity: 0 }}` leaves SSR HTML invisible until hydration and causes blank screenshots or broken first paint. | Above-fold hero renders at `opacity: 1` without JS; `<ScrollReveal>` renders at `opacity: 1` in SSR and arms `whileInView` **only** after mount for elements strictly below the viewport fold, and disables completely under `prefers-reduced-motion` / `DYNAMIC=off`. |
| **2** | **CDP capture script produces stale, intro-covered, or broken-modal screenshots** | `<IntroMotion />` covers `/` on a fresh session, `/borrower/pact` defaults to `Released` (disabling M1), and `/profile` devnet RPC can 429 during capture. | Script injects `fiapact.intro.seen = "1"` + `prefers-reduced-motion: reduce` before load, uses the 6-line fixture-only `?stage=shipped` hook to open the real M1 modal, and waits explicitly for `document.fonts.ready` + selector visibility (with loud provenance logging on shot 11). |
| **3** | **12 full-resolution Retina screenshots tank mobile Lighthouse score and cause CLS** | Uncompressed 2× PNGs total 4–8 MB and jump layout as they decode. | `cwebp -q 82 -m 6` caps the entire 12-shot gallery at ≤ 1.1 MB, `loading="lazy"` keeps initial mobile transfer at 0 KB, and explicit `width`/`height` + CSS `aspect-ratio` guarantees `CLS = 0.00`. |
| **4** | **Light borrower theme (O3 Option A) breaks contrast on an overlooked dark pill/notice right before the 9:00 PM freeze** | `globals.css` has 7 hardcoded dark hexes (`.demo-bar`, `.site-footer`, `.notice-*`, `button.danger`) and `coco.module.css` has `#060606`; flipping `:root` alone would leave dark stripes or unreadable `#14f195` green text on white. | §2.3 B replaces `#14f195` with AA-verified `#067a46` on light surfaces, §2.5 names all 7 exact lines to convert to CSS variables, and §9 puts Option A at the **very top of the Cut Line** so the executor can fall back to Option B in 0 minutes if time slips. |

---

## 12. Fuentes

1. Labrecque, L. I., & Milne, G. R. (2012). *Exciting red and competent blue: The importance of color in marketing*. Journal of the Academy of Marketing Science, 40(5), 711–727. <https://doi.org/10.1007/s11747-010-0245-y>
2. Alberts, W. A., & van der Geest, T. M. (2011). *Color matters: Color as trustworthiness cue in web sites*. Technical Communication, 58(2), 149–160 (ISSN 0049-3155). <https://research.utwente.nl/en/publications/color-matters-color-as-trustworthiness-cue-in-web-sites>
3. Cyr, D., Head, M. M., & Larios, H. (2010). *Colour appeal in website design within and across cultures: A multi-method evaluation*. International Journal of Human-Computer Studies, 68(1–2), 1–21. <https://doi.org/10.1016/j.ijhcs.2009.08.005>
4. Piepenbrock, C., Mayr, S., Mund, I., & Buchner, A. (2013). *Positive display polarity is advantageous for both younger and older adults*. Ergonomics, 56(7), 1116–1124. <https://doi.org/10.1080/00140139.2013.790485> (PMID: <https://pubmed.ncbi.nlm.nih.gov/23654206/>)
5. Piepenbrock, C., Mayr, S., & Buchner, A. (2014). *Positive display polarity is particularly advantageous for small character sizes: Implications for display design*. Human Factors, 56(5), 942–951. <https://doi.org/10.1177/0018720813515509> (PMID: <https://pubmed.ncbi.nlm.nih.gov/25141597/>)
6. Piepenbrock, C., Mayr, S., & Buchner, A. (2014). *Smaller pupil size and better proofreading performance with positive than with negative polarity displays*. Ergonomics, 57(11), 1670–1677. <https://doi.org/10.1080/00140139.2014.948496> (PMID: <https://pubmed.ncbi.nlm.nih.gov/25135324/>)
7. Nielsen Norman Group (Budiu, R.). *Dark Mode vs. Light Mode: Which Is Better?* <https://www.nngroup.com/articles/dark-mode/>
8. W3C Web Content Accessibility Guidelines (WCAG) 2.2 — SC 1.4.1 Use of Color (<https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html>), SC 1.4.3 Contrast (Minimum) (<https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html>), SC 1.4.11 Non-text Contrast (<https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html>).
9. CGAP (Consultative Group to Assist the Poor). *Smartphones & Mobile Money: Principles for UI/UX Design*. <https://www.cgap.org/research/publication/smartphones-and-mobile-money-principles-uiux-design>
10. GSMA Mobile for Development. *Mobile Internet Skills & Inclusive UX Design Resources for LMICs*. <https://www.gsma.com/solutions-and-impact/connectivity-for-good/mobile-for-development/>
