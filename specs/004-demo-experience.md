# Spec 004: Minimum Credible Hackathon Demo Experience (Localnet-First)

Status: **design spec, not implemented.** Author role: Designer / Researcher / Refuter (Gemini Neon). Written 2026-11-28 (Caracas, UTC-4).

This spec defines the **minimum credible visible demo** for Fiapact (v4 core + v5 supplier catalog, delivery escrow, and restock agent) running live against **Solana localnet** (`solana-test-validator`), with a zero-redesign switch to **Solana devnet** once Rafael grants `"GO deploy"`. It aligns strictly with **`specs/003-execution-review.md`** (design authority) and reconciles `docs/PROMPT-COMPLETO-v2.txt`, `specs/002-borrower-generalization.md`, `specs/003-supplier-marketplace-escrow-agent.md`, `docs/product-spec.md`, `docs/demo-script.md`, `docs/brand.md`, `docs/compliance.md`, and `docs/EXECUTION-PLAN.md`.

> **Design thesis (lead with the answer):** Consolidate the entire demo UI into **one Next.js app (`apps/web`)** using isolated role routes (`/borrower/*`, `/funder`, `/pact/[pactId]`, `/supplier`, `/officer`, `/audit`), leaving `apps/merchant` as a **legacy v3 stub only** (uninstalled, not built). Prove one unbreakable on-chain money trail (**Carmen -> Distribuidora Aurora -> Luis -> Restock Agent -> Kill Switch -> Public Audit**), with **Andreína strictly on screen only** (labelled roadmap) and **reputation points completely omitted**. Every screen enforces plain Venezuelan Spanish copy, zero PII on chain, and honest `localnet` / `datos de prueba` labelling.

---

## 1. Refutation & Gap Reconciliation (Design Decisions)

Before building screens, five cross-document contradictions and traps are resolved unambiguously in alignment with `specs/003-execution-review.md`:

| # | Conflict / Risk Found Across Docs | Unambiguous Resolution (Spec 004 Rule) |
| --- | --- | --- |
| 1 | **Two Next.js apps double build/deploy/demo failure surface.** `docs/PROMPT-COMPLETO-v2.txt` references `apps/merchant` + `apps/web`, and `specs/003` mentions `apps/supplier`, yet neither `apps/web` nor `apps/merchant` has Next.js installed (`TODO_PIN_BEFORE_INSTALL`). | **Consolidate into `apps/web` ONLY** (per `specs/003-execution-review.md` §1, §5, §7). All borrower screens live under `apps/web/app/borrower/*` with a dedicated layout and zero shared crypto-jargon components. **`apps/merchant` is legacy/stub only** (never installed, never run during the demo). |
| 2 | **Explorer URLs break on localnet.** `specs/002` §7.5, `specs/003` §13, and `apps/web/app/audit/page.tsx` hardcode `?cluster=devnet`. On `solana-test-validator`, those links 404 on Solana Explorer. | Use one cluster-aware link helper driven by `NEXT_PUBLIC_SOLANA_CLUSTER`: on `localnet`, generate `https://explorer.solana.com/tx/<sig>?cluster=custom&customUrl=http%3A%2F%2F127.0.0.1%3A8899` (plus raw signature copy + local RPC confirmation badge); on `devnet`, use `?cluster=devnet`. |
| 3 | **Cluster badge vs. borrower "no jargon" rule.** `docs/brand.md` §3 requires `PILOT MVP · DEVNET · TEST DATA` always visible, while `AGENTS.md` §4 bans `wallet`, `blockchain`, `on-chain`, `PDA`, `transaction`, `hash` from borrower UI. | Keep `/borrower/*` layouts and components 100% free of banned words and base58 addresses. Render a thin top demo bar: on `/funder`, `/pact/*`, `/supplier`, `/officer`, and `/audit`, display `PILOTO MVP · LOCALNET · DATOS DE PRUEBA` (or `DEVNET`); on `/borrower/*`, display `MODO PILOTO · DATOS DE PRUEBA` (zero crypto jargon in the borrower view). |
| 4 | **Stale v3/v4 references in `compliance.md` and `demo-script.md`.** `compliance.md` §6 still mentions `update_score` and says the AI agent has no signer; `specs/002`/`003` mention multi-line POs (4 lines), `pay_installment`, weekly close, and `points_enabled`. | Follow `specs/003-execution-review.md` verdicts verbatim: (a) levels are computed deterministically by permissionless `evaluate_pact` (`Score`/`update_score` retired); (b) `PurchaseOrder` is **single-line MVP** (`max_order_lines = 1`); (c) **Andreína is on screen only** (`pay_installment` cut; `create_pact` rejects `FixedInstallments` with `KindNotAllowed`); (d) **reputation points (`G9`) are completely removed** (no fields, no mint, no UI); (e) distinguish the optional AI explanation helper (no signer, cut) from the **restock agent** (delegate key restricted strictly to `agent_place_order` into order escrow using only the borrower's own sales reserve). |
| 5 | **Slippage risk on UI build order.** If UI work slips before submission, building cosmetic screens first could leave judges without on-chain proof. | Follow WU-6 priority order (`specs/003-execution-review.md` §7): build **`/audit` FIRST**, then **`/borrower/*`** (catalog + confirm delivery + kill switch), then **`/funder` + `/pact/[pactId]`**, then **`/supplier`** and **`/officer`**. If `/supplier` or `/officer` slips, live CLI scripts drive those roles while `/audit`, `/funder`, and `/borrower/*` stay visible in the browser. |

---

## 2. Demo Architecture & Role Boundaries (Single `apps/web` App)

```mermaid
flowchart TB
  subgraph WEB["apps/web — Single Consolidated Next.js App (apps/merchant = legacy stub only)"]
    subgraph BORROWER["Isolated Borrower Layout (/borrower/* — Plain Venezuelan Spanish, Zero Crypto Jargon)"]
      B_HOME["/borrower — Tu perfil y nivel (Carmen live + Andreína SOLO PANTALLA)"]
      B_CAT["/borrower/catalog — Catálogo de proveedores verificados"]
      B_PACT["/borrower/pact — Tu Pact y entrega (custodia, confirmar, disputa)"]
      B_CHK["/borrower/checkout — Cobrar venta (QR + Pago Móvil / efectivo)"]
      B_CLS["/borrower/daily-close — Cierre del día"]
      B_AGT["/borrower/restock — Reposición automática dentro de tus topes"]
    end

    subgraph OPS["Funder, Supplier, Officer & Public Audit Routes"]
      W_LOGIN["/login — Acceso fondeador (demo etiquetado / Pollar)"]
      W_FUND["/funder — Pacts disponibles (SKU + KYB) [/marketplace alias]"]
      W_PD["/pact/[pactId] — Detalle del Pact: rastro del dinero y vista por SKU"]
      W_SUP["/supplier — Distribuidora Aurora (custodia y envío)"]
      W_OFF["/officer — Oficial (confirmar términos, disputas, congelar, pausa)"]
      W_AUD["/audit — Auditoría pública + botón Verificar (BUILD FIRST)"]
    end
  end

  CHAIN[("Solana Localnet / Devnet\nFiapact Anchor Program\n(29 instructions · 32 events · Option B)")]
  AGENT["services/restock-agent\n(--once / --dry-run)"]

  BORROWER <--> CHAIN
  OPS <--> CHAIN
  AGENT <--> CHAIN
```

### Fixed Demo Cast (All Fictional Pilot Personas — Test Data Only)

Every screen showing a persona or business must treat them explicitly as **fictional pilot personas with test data** (`AGENTS.md` Rule 5):

| Actor | Persona (Fictional) | Live On-Chain or Screen-Only? | What They Prove in the Demo |
| --- | --- | --- | --- |
| Borrower (`Merchant`) | **Carmen** (bodega + phone accessories) | **Live on chain** | Full single-line catalog Pact (40 cases), delivery confirmation, QR/rail-B repayment, daily close, level-up, restock policy & kill switch |
| Borrower (`Individual`) | **Andreína** (salaried administrative assistant) | **Screen-only (mocked UI)** | Productive purpose (course seat at Instituto Cardón), fixed quincena installments, no cash, no restock agent, labelled roadmap pending legal review |
| Funder | **Luis** (verified funder) | **Live on chain** | Email/demo login without wallet friction, KYC/AML gate (`simulado`), SKU-level Pact visibility, `fundAndEscrow`, live money trail & repayments |
| Supplier | **Distribuidora Aurora** (phone accessories wholesaler) | **Live on chain** | KYB-verified badge (`simulado`), catalog listing, sees escrowed funds before shipping, `mark_shipped`, gets paid only on Carmen's confirmation |
| Compliance Officer / Arbiter | **Oficial de cumplimiento** | **Live on chain** | Human-in-the-loop `confirm_terms`, mocked KYC/KYB attestation, borrower-opened all-or-nothing `resolve_dispute`, `freeze_line(Freeze/Release/WriteOff)`, `revoke_restock_policy`, global `set_agents_paused` |
| Restock Agent | `services/restock-agent` | **Live on chain (`--once`)** | Deterministic reorder of verified sold units only, from Carmen's own restock reserve into a new order escrow, plain Spanish explanation |

> **Explicitly cut (do not build or surface in UI):** Reputation points (`G9`), `pay_installment` on chain, weekly close on chain (daily Caracas close only), multi-line POs (2–4 lines), `update_listing`, `cancel_order`, `withdraw_reserve`, partial dispute splits, supplier-opened disputes, `reserve_bps` auto-leg, recipe factor, separate `apps/merchant` or `apps/supplier` apps, second funder on one Pact, virtual card, Bolívares off-ramp, `RestockFunding::PactLine`, WhatsApp/ElevenLabs notices, LLM rephraser.

---

## 3. Minimum Credible Screen Inventory (`apps/web` Only)

Total: **12 screens** inside **`apps/web`** (`6` under `/borrower/*`, `6` across funder/supplier/officer/audit). `apps/merchant` stays untouched as a legacy v3 skeleton.

### 3.1 Borrower Role Routes (`apps/web/app/borrower/*` — Isolated No-Jargon Layout)

| # | Route | Screen Title | Primary Actor | Key Components & On-Chain Actions |
| --- | --- | --- | --- | --- |
| B1 | `/borrower` | **Tu perfil y nivel** | Carmen (live) + **Andreína (screen-only tab)** | Demo profile toggle: **Negocio (Carmen — en vivo)** vs. **Persona con salario (Andreína — solo pantalla, hoja de ruta)**. Shows verified status (`Verificado · Nivel 1 · Tope US$100`), attested income summary, and for Andreína renders the labelled read-only course quote & quincena installment card (zero on-chain writes, zero restock tab). |
| B2 | `/borrower/catalog` | **Comprar para vender** | Carmen | **Catálogo de proveedores verificados**: category filter (`Accesorios`, `Empaques`, `Cursos`), Distribuidora Aurora listing (`FRS-IP13-SIL`, 40 × US$2.00 = US$80.00, fixture test data), supplier verified badge & delivery counters, quantity picker (single SKU per order in MVP), plain Spanish proposal card, single CTA **"Solicitar este pedido"** (`create_pact(CatalogOrder)` + `create_order`). |
| B3 | `/borrower/pact` | **Tu Pact y entrega** | Carmen | Live status stepper: `En revisión` -> `Buscando fondeo` -> **`Pagado y en custodia`** -> `Enviado` -> `Entregado` -> `Pagado completo`. Shows `"custodia del programa hasta que confirmes"`, ship-by / confirm-by countdown (America/Caracas), warning **"Confirma solo si revisaste la mercancía."**, primary CTA **"Llegó bien, es lo que pedí"** (`confirm_delivery`), secondary CTA **"Hay un problema"** (`open_dispute` modal with reason + optional photo -> `evidence_hash`). Displays level & limit progression (`Nivel 1 -> Nivel 2`), **no reputation points**, **no addresses, signatures, or hashes**. |
| B4 | `/borrower/checkout` | **Cobrar venta** | Carmen | Two tabs: **(A) Cobro con QR** (select SKU `FRS-IP13-SIL`, qty, simulated customer scan -> `repay_split` + `record_sku_sale(sale_receipt)` reducing `on_hand` and repaying Luis atomically); **(B) Pago Móvil / Efectivo** (declare sale -> `record_offchain_sale` + optional declared SKU tag). Shows remaining Pact balance and units left on shelf. |
| B5 | `/borrower/daily-close` | **Cierre del día** | Carmen | America/Caracas business date (`yyyymmdd`), pending Pago Móvil / cash share to settle, one-tap **"Cerrar el día"** (`daily_close`). Renders honest amber/red state when a close is overdue or line is frozen (`Tu línea está pausada hasta ponerte al día`). |
| B6 | `/borrower/restock` | **Reponer solo lo que vendo** | Carmen | Subtitled **`reposición automática dentro de tus topes`**. Policy form/card: SKU (`FRS-IP13-SIL`), supplier (`Distribuidora Aurora`), reorder point (`10 unidades`), max per order (`30 unidades`), max per day (`US$80`), verified-sales-only toggle, restock reserve deposit (`fund_restock_reserve` — clearly labelled *"Tu propio dinero de ventas"*), **big red OFF button `"Apagar reposición automática"`** (`revoke_restock_policy`), and agent activity feed showing plain Venezuelan Spanish explanations per order. |

### 3.2 Funder, Supplier, Officer & Public Audit Routes (`apps/web/app/*`)

| # | Route | Screen Title | Primary Actor | Key Components & On-Chain Actions |
| --- | --- | --- | --- | --- |
| W1 | `/login` | **Acceso Fondeador** | Luis | Email login (Pollar if wired; otherwise clearly labelled **"Acceso demo (simulado)"**), KYC/AML + sanctions screening status card (`Verificado · Screening simulado`). No seed phrase, no browser-extension prompt in UX. Redirects to `/funder`. |
| W2 | `/funder` *(alias: `/marketplace`)* | **Pacts disponibles** | Luis | List of `Listed` named Pacts (never a pool). Carmen's card shows: borrower kind (`Negocio`), level (`Nivel 1`), supplier (`Distribuidora Aurora` + KYB badge + counters), **SKU line** (`FRS-IP13-SIL`, 40 × US$2.00 = US$80.00), listing account link, and **"Fondear Pact"** (`fundAndEscrow()` bundling `fund_pact` + `escrow_order`). Also renders a clearly badged non-fundable preview card for Andreína (`Solo pantalla · hoja de ruta`). Zero yield/return copy. |
| W3 | `/pact/[pactId]` | **Detalle del Pact** | Luis | Live **Money Trail** (`Fondeado -> En custodia -> Enviado -> Liberado / Reembolsado -> Pagos`), **Per-SKU Inventory & Sales Table** (ordered, confirmed delivered, sold verified QR vs. declared, on hand, repaid), live `outstanding` vs. `repaid` progress bar, and cluster-aware Explorer links on every leg. Existing `/portfolio` links directly here. |
| W4 | `/supplier` | **Portal Proveedor (Distribuidora Aurora)** | Supplier | Shows KYB badge (`Verificado · simulado`), supplier counters (`Entregas liberadas`, `Reembolsos por no envío`, `Disputas perdidas`), active listing (`FRS-IP13-SIL`, available qty), and incoming orders highlighting **`Pagado y en custodia`** with live escrow vault balance and CTA **"Marcar enviado"** (`mark_shipped` with optional guide photo -> `shipment_hash`). |
| W5 | `/officer` | **Panel Oficial de Cumplimiento** | Officer / Arbiter | Four compact action panels: (1) **Confirmar términos** (`Draft -> Listed` via `confirm_terms`, requires linked PO for catalog Pacts); (2) **Disputas abiertas** (displays the 3 hashes: `title_hash`, `shipment_hash`, `evidence_hash` + off-chain fixture previews, and two all-or-nothing buttons: **"Liberar al proveedor (100%)"** vs. **"Devolver al origen (100%)"** -> `resolve_dispute`); (3) **Controles de riesgo** (`freeze_line` with `Freeze` / `Release` / `WriteOff`, `set_supplier_status`, `expire_order` crank button for live timeout demo); (4) **Freno de agentes** (`revoke_restock_policy` + global **"Pausar todos los agentes"** -> `set_agents_paused`). |
| W6 | `/audit` *(BUILD FIRST)* | **Auditoría Pública** | Anyone / Judges | Read-only public ledger rebuilt directly from `getSignaturesForAddress` + Anchor event decoding (no indexer, no backend DB). Filter bar, Money Trail, Per-SKU view with `"agente"` tag, Supplier KYB card, **Verificar** integrity button, and chronological event ledger with cluster-aware Explorer links. See §7. |

*(Landing `/` in `apps/web` serves as a clean demo launcher with role cards linking directly to `/borrower`, `/funder`, `/supplier`, `/officer`, and `/audit`, plus the top `PILOTO MVP · LOCALNET · DATOS DE PRUEBA` banner.)*

---

## 4. End-to-End User Flows

### 4.1 Carmen (`Merchant` — Primary Live Spine)

1. **Browse catalog (`/borrower/catalog`):** Carmen opens **Comprar para vender** inside the *catálogo de proveedores verificados*. She picks Distribuidora Aurora's silicone cases (`FRS-IP13-SIL`, fixture: `40 × US$2.00 = US$80.00`, inside her level-1 cap of `US$100` design value).
2. **Review plain proposal & create order (`/borrower/catalog`):** App displays plain Spanish terms (amount, supplier, repayment %, `"custodia del programa hasta que confirmes"`). Carmen taps **"Solicitar este pedido"** -> submits `create_pact(CatalogOrder)` + `create_order` (single line, `invoice_hash == lines_hash`, qty reserved, `pact.order = Some(po)`).
3. **Wait for human confirmation & funding (`/borrower/pact`):** After Officer calls `confirm_terms` and Luis funds, Carmen sees **`Pagado y en custodia`** with the ship-by deadline. Her token balance never increases.
4. **Receive goods & release custody (`/borrower/pact`):** After Aurora marks shipped, Carmen inspects the box, reads **"Confirma solo si revisaste la mercancía."**, and taps **"Llegó bien, es lo que pedí"** -> `confirm_delivery` releases `US$80.00` from `order-vault` straight to Aurora's settlement ATA, moves `Pact` to `SupplierPaid`, sets `released_by_confirmation = true`, and credits `40` units to Carmen's `InventoryPosition`.
   - *Alternate branch (dispute):* Carmen taps **"Hay un problema"** (`open_dispute`, borrower-only in MVP), picks a reason (`ShortQuantity` / `WrongItem` / `Damaged`), attaches a test photo -> `evidence_hash` stops auto-release until the Officer rules.
5. **Sell & repay (`/borrower/checkout` & `/borrower/daily-close`):** Carmen sells `30` cases via QR (`repay_split` + `record_sku_sale(sale_receipt)` -> `sold_verified_since_restock = 30`, `on_hand = 10`, `SaleReceipt.sku_tagged = true`, Luis repaid atomically per split) and records 1 Pago Móvil / cash sale (`record_offchain_sale`), then taps **"Cerrar el día"** (`daily_close`, sets `on_time = true`).
6. **Level up (`/borrower/pact`):** Once repaid on time with confirmed delivery and no lost dispute, permissionless `evaluate_pact` bumps Carmen from **Nivel 1 (US$100)** to **Nivel 2 (US$250)** (design values). No reputation points shown.
7. **Autonomous restock & kill switch (`/borrower/restock`):** Carmen deposits her own sales money into the reserve (`fund_restock_reserve`) and enables **`reposición automática dentro de tus topes`** (`set_restock_policy`: `FRS-IP13-SIL`, reorder point `10`, max `30`, daily cap `US$80`, `require_verified_sales = true`). Running `services/restock-agent --once` detects `on_hand (10) <= 10`, validates all on-chain guards, calls `agent_place_order(qty=30)`, moves `US$60.00` from `restock-vault` into a **new order escrow**, and writes a plain Spanish explanation shown on `/borrower/restock`. Carmen then taps **"Apagar reposición automática"** (`revoke_restock_policy`) — the next `--once` run is rejected on chain (`PolicyRevoked`) and places zero orders.

### 4.2 Andreína (`Individual` — On Screen Only, Non-Live)

> **Hard rule:** Andreína is **strictly on screen only**. On chain, `pay_installment` is cut, `create_pact` rejects `FixedInstallments` (`KindNotAllowed`), and `set_restock_policy` rejects `Individual` (`KindNotAllowedForAgent`).

1. **Profile preview (`/borrower` tab "Persona con salario" & `/funder` preview card):** Displays an unmistakable banner: **`SOLO PANTALLA · HOJA DE RUTA (REQUIERE REVISIÓN LEGAL)`**.
2. **Productive purpose only:** Shows Andreína's fictional example — an accounting certification seat at **Instituto Cardón** (`unit = Seat`, fixture price `US$90.00`, inside level-1 cap `US$100`), paid directly to the school, **never cash** and never consumer shopping.
3. **Fixed installments:** Displays a read-only quincena schedule (fixture test data) explaining in plain Spanish: *"El curso se paga directo al instituto; tú pagas en cuotas fijas cada quincena."*
4. **Disabled CTAs:** Action buttons are visibly disabled with caption `"Demostración visual · no activo en piloto"`. The `/borrower/restock` tab is hidden when previewing Andreína.

### 4.3 Luis (`Funder` — Live On-Chain via `/login`, `/funder`, `/pact/[pactId]`)

1. **Login (`/login`):** Signs in with email (`Acceso demo simulado` or Pollar). Sees verified KYC/AML + sanctions screening badge (`simulado`, fail-closed).
2. **Inspect named Pact (`/funder`):** Sees Carmen's `Listed` Pact (`Negocio · Nivel 1`), Distribuidora Aurora's KYB badge and delivery counters, exact SKU breakdown (`40 × Forro silicona iPhone 13 · FRS-IP13-SIL · US$80.00`), and Explorer link to the listing account. Zero yield, return, or pool language.
3. **Fund into escrow (`/funder` -> `/pact/[pactId]`):** Clicks **"Fondear Pact"** -> `fundAndEscrow()` executes `fund_pact` + `escrow_order` in one transaction (`Luis -> Pact vault -> Order vault`).
4. **Track money & stock (`/pact/[pactId]`):** Follows every state change live (`Fondeado -> En custodia -> Enviado -> Liberado -> Pagos`), watches verified QR sales vs. declared sales per SKU, and verifies atomic refunds (`OrderRefunded (NotShipped)` -> `order-vault -> pact-vault -> Luis ATA`, Pact `Cancelled`) if a supplier fails to ship.

### 4.4 Supplier (`Distribuidora Aurora` — Live On-Chain via `/supplier`)

1. **Verify custody before shipping (`/supplier`):** Sees Carmen's order in state **`Pagado y en custodia`** with the live `US$80.00` balance locked in `order-vault` (with Explorer link). Aurora never ships on a verbal promise.
2. **Ship (`/supplier`):** Attaches optional delivery note/photo (hashed off chain to `shipment_hash`) and clicks **"Marcar enviado"** (`mark_shipped` before `ship_by`).
3. **Receive settlement (`/supplier`):** Once Carmen taps **"Llegó bien, es lo que pedí"**, Aurora's settlement ATA increases by `US$80.00`, `orders_released` increments by `1`, and the order moves to `Liberado`.

### 4.5 Compliance Officer / Arbiter (`Oficial de cumplimiento` — Live On-Chain via `/officer`)

1. **Attest & confirm terms (`/officer`):** Triggers the mocked KYC/KYB attestor (`simulado`, fail-closed on demo deny-list) to register Carmen, Luis, and Aurora (flags + salted hashes only). Reviews Carmen's linked `Draft` Pact and clicks **"Confirmar términos"** (`confirm_terms` -> `Listed`).
2. **Resolve disputes (`/officer`):** On any `Disputed` order, inspects the three on-chain hashes (`title_hash`, `shipment_hash`, `evidence_hash`) alongside off-chain fixture previews and executes an all-or-nothing ruling (`resolve_dispute` with `supplier_bps = 10000` or `0`).
3. **Enforce controls (`/officer`):** Demonstrates (a) `freeze_line(Freeze)` (blocks new Pacts while still accepting repayments) and `freeze_line(Release)` / `WriteOff`, (b) `expire_order` on a short-window (`120s`) localnet fixture to prove automatic not-shipped refund to Luis, and (c) global **`set_agents_paused(true)`** kill switch.

---

## 5. Exact Copy Constraints (Plain Venezuelan Spanish)

### 5.1 Mandatory Exact Phrases (Must Appear Verbatim)

| Concept | Exact Required Spanish Copy | Where It Must Appear |
| --- | --- | --- |
| Delivery escrow | **`custodia del programa hasta que confirmes`** | `/borrower/catalog` proposal card, `/borrower/pact` status banner, `/supplier` custody tooltip |
| Supplier catalog | **`catálogo de proveedores verificados`** | `/borrower/catalog` page subtitle, `/funder` catalog badge |
| Restock agent | **`reposición automática dentro de tus topes`** | `/borrower/restock` page subtitle & policy summary (extended warning: *`reposición automática dentro de tus topes; tú confirmas lo que llega`*) |
| Confirmation guardrail | **`Confirma solo si revisaste la mercancía.`** | `/borrower/pact` confirmation modal right above the release button |
| Test currency | **`dólares digitales de prueba`** | Funding, reserve, and footer disclosures (never say `USDT` when running USDC) |

### 5.2 Forbidden Vocabulary (Automated CI / Grep Gate)

| Scope | Forbidden Words / Patterns (Case-Insensitive) | Why |
| --- | --- | --- |
| **All routes in `apps/web`, docs, voiceover** | `banco`, `financiera`, `rendimiento`, `rentabilidad`, `interés garantizado`, `garantizado`, `sin riesgo`, `inversionista`, `inversionistas`, `inversión`, `préstamo personal`, `crédito de consumo`, `USDT`, `we hold your money`, `custodian`, `custodio`, `puntos de reputación`, `reputation points`, `cashback`, `recompensa en tokens` | Regulatory posture (`docs/compliance.md` §10–11) + reputation points explicitly cut from demo |
| **Borrower UI ONLY (`apps/web/app/borrower/**` and borrower components)** | `wallet`, `billetera`, `blockchain`, `cadena de bloques`, `transaction`, `transacción`, `tx`, `hash`, `on-chain`, `PDA`, `pubkey`, base58 addresses (`[1-9A-HJ-NP-Za-km-z]{32,44}` rendered in UI text) | Borrower phone UX rule (`AGENTS.md` §4, `docs/brand.md` §4). Must read plain Venezuelan Spanish on a cheap Android in daylight. |

### 5.3 Approved Venezuelan Spanish Copy Kit (Ready for Implementation)

| Screen / Element | Exact Spanish Copy |
| --- | --- |
| Borrower tagline | `El fiado que se paga solo.` |
| Catalog header | `Comprar para vender` / subtitle: `catálogo de proveedores verificados` |
| Proposal card (Carmen) | `Te pagamos los 40 forros directo a Distribuidora Aurora. El dinero queda en custodia del programa hasta que confirmes que llegaron bien. Lo devuelves con un porcentaje de cada venta.` |
| Order status: Escrowed | `Pagado y en custodia · El dinero está en custodia del programa hasta que confirmes. Distribuidora Aurora tiene hasta las [hora Caracas] para enviar.` |
| Order status: Shipped | `Enviado · Distribuidora Aurora avisó que despachó tu pedido. Revísalo al recibirlo.` |
| Confirm CTA | `Llegó bien, es lo que pedí` |
| Dispute CTA | `Hay un problema` |
| Frozen line notice | `Tu línea está pausada porque quedó un cierre pendiente. Aún puedes pagar lo que debes; cuando estés al día, el oficial la reactiva.` |
| Level-up notice | `¡Subiste a Nivel 2! Ahora puedes pedir hasta US$250 por Pact.` *(design value)* |
| Agent section title | `Reponer solo lo que vendo` / subtitle: `reposición automática dentro de tus topes; tú confirmas lo que llega` |
| Agent reserve label | `Tu reserva de ventas (solo tu propio dinero; nunca dinero del fondeador)` |
| Agent OFF button | `Apagar reposición automática` |
| Agent plain explanation template | `Vendiste 30 forros desde el último pedido; te quedan 10; pedí 30 a Distribuidora Aurora por US$60, dentro de tu tope diario. Queda en custodia del programa hasta que confirmes.` |
| Agent paused / revoked state | `Reposición automática apagada. No se hará ningún pedido nuevo.` |
| Andreína banner (`Solo pantalla`) | `Solo pantalla · hoja de ruta (requiere revisión legal). Compra productiva pagada directo al instituto; cuotas fijas cada quincena. Sin agente automático.` |
| Funder Pact status (calm, numeric) | `Este Pact se ha cobrado un 42 % (US$33,60 de US$80,00). Quedan US$46,40 por cobrar.` *(no yield/return language)* |

### 5.4 Visual Restraint (`docs/brand.md` §3)

- 95% neutrals (near-white, near-black, warm grey); high daylight contrast for Android screens.
- `#14F195` (Solana green) **only as state**: paid, delivered, closed, level up.
- `#9945FF` (Solana purple) sparingly for links/accents.
- Amber/red **never softened** for overdue close, frozen line, dispute, oversold warning, or kill switch.
- No neon glow, no heavy gradients, no SVG logo committed until Rafael picks one of the v4 directions (use clean wordmark `Fiapact`).

---

## 6. Fixture Data vs. Live Chain Data Boundary

Every value displayed in the demo falls into one of five explicit buckets. Zero invented market figures are allowed anywhere (`AGENTS.md` Rule 5).

| Layer | Bucket | Exact Items | Required UI / Doc Label |
| --- | --- | --- | --- |
| **On-chain accounts & tokens** | **LIVE CHAIN (mandatory)** | 13 PDAs (`Config`, `MarketConfig`, `MerchantProfile`, `FunderProfile`, `SupplierProfile`, `Listing`, `Pact`, `PactEscrow` + `pact-vault`, `PurchaseOrder` + `order-vault`, `InventoryPosition`, `RestockPolicy` + `restock-vault`, `DailyClose`, `SaleReceipt`), SPL `transfer_checked` balances, and all 32 canonical Anchor events (`specs/003-execution-review.md` §4.4) | Live cluster badge (`LOCALNET` or `DEVNET`) + Explorer / signature proof |
| **Seeded scenario inputs** | **FIXTURE DATA (seeded on chain via script, labelled test data)** | Fictional personas (Carmen, Luis, Distribuidora Aurora; optional Yusmary / Empaques del Valle); catalog prices & quantities (`40 × US$2.00 = US$80.00`, `reorder_point = 10`, `max_qty = 30`, `daily_cap = US$80.00`); off-chain listing title/photo & shipment/delivery test photos; demo timeout windows (`ship_window_secs = 120`, `confirm_window_secs = 120` per `specs/003-execution-review.md` §6 #4; production proposal 72h / 48h TBD); design level caps (`[0, 100, 250, 500, 500, 500]` USDC, L4–L5 TBD) | `Datos de prueba` / `Valor de diseño (TBD)` |
| **Mocked compliance & auth** | **SIMULATED SERVICE (explicitly labelled)** | Mocked KYC/KYB + OFAC/UN/PEP/wallet screening endpoint (fail-closed on demo deny-list, sends real `register_merchant` / `register_funder` / `register_supplier` transactions with salted hashes); funder demo email login (if Pollar is not wired); simulated QR scan trigger on `/borrower/checkout` | `Simulado` visible on `/login`, `/officer`, and `/borrower` |
| **Non-live product showcase** | **SCREEN-ONLY (zero chain writes)** | **Andreína** (`Individual`, Instituto Cardón course seat, quincena installments) | `Solo pantalla · hoja de ruta` |
| **Sourced external statistics** | **CITED RESEARCH ONLY** | World Bank Global Findex 2024 Venezuela (`87.3%` account, `62.1%` asked for loan, `13.8%` formal institution, `25.6%` family/friends); ENCOVI 2024 (`41.2%` own-account workers). Venezuela working-capital gap = **`TBD`**. | Inline source citation; never blend or invent |

---

## 7. Audit Trail Visualization (`/audit` — Build First)

The public audit page at `apps/web/app/audit` is the judge's proof that **Fiapact requires zero trust in our UI**. It works with **zero backend and zero indexer**: it calls `connection.getSignaturesForAddress(programId)` and decodes the 32 canonical Anchor events directly.

### Page Layout (Top to Bottom)

1. **Header & Cluster Truth Bar**
   - Displays `Program ID`, active cluster (`localnet @ http://127.0.0.1:8899` or `devnet`), and total decoded events.
   - Filter controls: `Pact PDA`, `Borrower (Merchant) PDA`, `Supplier PDA`, and Origin pills (`Todos` | `Quien pide` | `Agente`).

2. **Deterministic Integrity Check Bar (`Verificar en cadena`)**
   - One prominent **"Verificar"** button running two client-side proofs against raw RPC accounts and decoded events:
     - **Hash proof:** Recomputes the canonical 48-byte single-line hash `sha256(listing || listing_version_u32_le || qty_u32_le || unit_price_u64_le)` (`specs/003-execution-review.md` §3.5) and verifies `computed_lines_hash === po.lines_hash === pact.invoice_hash`. Displays green `COINCIDE` or red `NO COINCIDE`.
     - **Level proof:** Replays `PactEvaluated`, `DeliveryConfirmed`, `DisputeResolved`, `LineFrozen`, `LineReleased`, `PactDefaulted`, and `LevelChanged` events from genesis and compares the recomputed level against `MerchantProfile.level`. Displays green `NIVEL VERIFICADO` or red mismatch.

3. **Money Trail Timeline (Per Pact)**
   - Visual stepper mapping every USDC leg from funder to supplier and back in repayments:

| Stage | Movement (`From -> To`) | Amount (USDC test) | Canonical On-Chain Event(s) | Proof Link |
| --- | --- | --- | --- | --- |
| 1. Fondeado | `Luis ATA -> Pact vault` | `80.00` | `PactFunded` | Explorer / sig |
| 2. En custodia | `Pact vault -> Order vault` | `80.00` | `OrderEscrowed` | Explorer / sig |
| 3. Enviado | *(sin movimiento de fondos)* `shipment_hash` | `—` | `OrderShipped` | Explorer / sig |
| 4. Liberado *(o Reembolsado)* | `Order vault -> Aurora settlement ATA` *(or `-> Pact vault -> Luis ATA`)* | `80.00` | `DeliveryConfirmed` + `EscrowReleased` *(or `OrderRefunded`)* | Explorer / sig |
| 5. Cobros | `Ventas QR / Cierre diario -> Luis + Fee + Carmen` | per split / close | `SaleSplit`, `DayClosed` | Explorer / sigs |
| 6. Reposición (`agente`) | `Restock vault (Carmen) -> Order vault #2` | `60.00` | `OrderPlaced (RestockAgent)` + `OrderEscrowed` | Explorer / sig |

4. **Per-SKU Traceability Panel**
   - Displays per `(merchant, listing)` from `InventoryPosition`:
     - `SKU` (`FRS-IP13-SIL`), `Pedido`, `Entregado confirmado`, `Liberado por tiempo`, `Vendido verificado (QR)`, `Vendido declarado (Pago Móvil/efectivo)`, `Disponible (on_hand)`, `Pedidos abiertos`.
     - **Red-flag alert:** if `oversold > 0`, highlight in unsoftened red (`Sobrevendido: +N — bloqueado para reposición`).
     - Every PO originated by the restock agent displays a distinct **`agente`** pill badge and its source (`Reserva de ventas propias`).

5. **Supplier KYB & Reputation Card (No PII)**
   - Displays `SupplierProfile` PDA, `KYB Verificado` flag + `expires_at` (America/Caracas), `verification_hash` / `screening_hash` (truncated with copy), and live counters (`orders_released`, `orders_refunded_not_shipped`, `disputes_against`, `disputes_lost`).

6. **Chronological Event Ledger**
   - Reverse-chronological table of all decoded events: `Hora (America/Caracas)`, `Evento`, `Origen` (`Quien pide` / `Proveedor` / `Fondeador` / `Oficial` / **`Agente`**), `Pact / PO`, `Monto`, and clickable cluster-aware Explorer link (`?cluster=custom&customUrl=http%3A%2F%2F127.0.0.1%3A8899` on localnet; `?cluster=devnet` on devnet).
   - **Zero PII invariant:** No legal names, RIFs, cedulas, phone numbers, or document contents ever appear in decoded chain data; fixture display labels are clearly marked as off-chain test labels.

---

## 8. Observable Acceptance Criteria (Localnet Visible Demo)

A localnet demo is **DONE** only when every item below is **observed live** (command output or recorded browser walkthrough), never assumed.

### A. Single-App Consolidation, Hygiene & Copy Gates
- [ ] **Single app only:** Only `apps/web` runs Next.js (`apps/merchant` remains an uninstalled legacy stub); all 12 routes render from one local server (`http://localhost:3000`).
- [ ] **Localnet boots cleanly:** Fresh `solana-test-validator` runs locally, the 29-instruction program deploys to localnet, `initialize_platform` and `initialize_market` (`ship_window_secs = 120`, `confirm_window_secs = 120`) succeed, `pnpm run check:discriminators` passes (29/29), and `scripts/seed-catalog.ts` seeds Distribuidora Aurora + `FRS-IP13-SIL` idempotently.
- [ ] **No secrets or mainnet:** `git diff` and working tree contain zero private keys, seed phrases, keypair JSONs, or `mainnet-beta` references.
- [ ] **Borrower jargon grep = 0:** Case-insensitive grep across `apps/web/app/borrower/**` and borrower UI components for `wallet`, `billetera`, `blockchain`, `transaction`, `transacción`, `hash`, `on-chain`, `PDA` returns **zero matches**.
- [ ] **Compliance & no-points grep = 0:** Case-insensitive grep across all `apps/web` user-facing strings for `banco`, `financiera`, `rendimiento`, `garantizado`, `inversionista`, `préstamo personal`, `crédito de consumo`, `USDT`, `puntos de reputación`, `reputation points` returns **zero matches**.
- [ ] **Mandatory phrases present:** Grep confirms verbatim presence of `custodia del programa hasta que confirmes`, `catálogo de proveedores verificados`, `reposición automática dentro de tus topes`, and `Confirma solo si revisaste la mercancía.`.

### B. Live On-Chain Walkthrough (Observed in Browser + RPC)
- [ ] **Catalog Pact & custody:** On `/borrower/catalog`, Carmen places a single-line `40 × US$2.00 = US$80.00` order with Distribuidora Aurora; Officer confirms terms on `/officer`; Luis sees SKU details on `/funder` and funds via `fundAndEscrow()`. `order-vault` balance reads `80.00` test USDC; Carmen's token balance does **not** increase; Aurora's balance does **not** increase yet.
- [ ] **Delivery confirmation releases funds:** Aurora marks shipped on `/supplier` (`mark_shipped`). Only when Carmen taps **"Llegó bien, es lo que pedí"** on `/borrower/pact` (`confirm_delivery`) does Aurora's settlement ATA increase by `80.00`, `Pact` move to `SupplierPaid`, and Carmen's `InventoryPosition.on_hand` become `40`.
- [ ] **Repayment, daily close & level-up:** Carmen runs verified QR sales totaling `30` cases on `/borrower/checkout` (`repay_split` + `record_sku_sale`, `on_hand` drops to `10`, `SaleReceipt.sku_tagged == true`, Luis receives split repayments) and settles 1 rail-B sale on `/borrower/daily-close` (`daily_close`). Once repaid, `evaluate_pact` raises Carmen from **Nivel 1** to **Nivel 2** on `/borrower/pact`.
- [ ] **Restock agent + kill switch:** Carmen deposits reserve funds and sets her policy on `/borrower/restock`. Running `services/restock-agent --once` places exactly **one** `US$60.00` escrowed order (`30` cases) from her reserve into a new order vault, emits `OrderPlaced (RestockAgent)` + `OrderEscrowed`, and displays the plain Spanish explanation on `/borrower/restock`. Clicking **"Apagar reposición automática"** (`revoke_restock_policy`) causes a second `--once` run to place **zero** orders.
- [ ] **Safety paths proven:** At least one **not-shipped timeout refund** (`expire_order` refunds `order-vault -> pact-vault -> Luis ATA`, Pact `Cancelled`, Carmen's level unchanged) OR one **officer dispute** (`open_dispute` -> `resolve_dispute` all-or-nothing) AND one **line freeze** (`freeze_line(Freeze)` blocks a new Pact while accepting repayment) are demonstrated live.

### C. Andreína & Public Audit Gates
- [ ] **Andreína screen-only verified:** Opening Andreína's view on `/borrower` shows the productive course seat, quincena schedule, and visible `Solo pantalla · hoja de ruta (requiere revisión legal)` badge; clicking produces **zero** on-chain transactions and zero restock agent UI.
- [ ] **Audit page self-verifies:** Opening `/audit` with no backend displays every emitted event of Carmen's Pact, the Money Trail (`Luis -> Pact vault -> Order vault -> Aurora -> Pagos`), the Per-SKU table, the **`agente`** badge on the restock order, working localnet Explorer links (or devnet links after `"GO deploy"`), and clicking **"Verificar"** returns green **`COINCIDE`** for the 48-byte `lines_hash` and green **`NIVEL VERIFICADO`** for Carmen's level.
