# Spec 008: CocoWallet Venezuelan Payment Rail Architecture (Design, Refutation & Amendment 1)

**Status:** Design & refutation only — **Amendment 1 (binding revision, supersedes initial v1 draft). No implementation modified by this spec; no credentials; no live rail wired.**
**Date:** 2026-11-28 (Caracas, UTC-4)
**Authorities:** `AGENTS.md`, `docs/compliance.md`, `docs/data-model.md`, `specs/003-execution-review.md`, `specs/004-demo-experience.md`, `specs/006-demo-implementation-review.md`.

> **Executive decision (lead with the answer — Amendment 1):**
> 1. **Fiapact-first standalone web UX (binding product constraint from Rafael):** The hackathon MVP runs **entirely inside Fiapact's own web app (`apps/web`)**. **No redirect to Coco Wallet, no app-store or Coco catalog publication, and no separate product surface.** A momentary Coco popup/modal is acceptable *only* if a future live integration requires it.
> 2. **Solana remains the sole authoritative custody, credit, delivery-escrow, and public-audit spine** (`localnet` / `devnet` only; zero Anchor program changes in MVP).
> 3. **Customer checkout inside existing Fiapact flows (`/borrower/checkout`) is the primary MVP Coco rail** (simulated by default), matching Coco's documented customer → merchant `requestPagoMovilPayout` model. **Supplier payout (`supplier_payout_bs`) is demoted to `BLOCKED / UNVERIFIED`** until Coco's founders confirm a platform/business payout mechanism.
> 4. **`/coco/*` is at most an internal test harness** — never the primary user-facing surface.
> 5. **No fake finality:** `requestPagoMovilPayout` resolves **only `status: "processing"`** with no documented final status query or webhook; intents must terminate in honest **`processing` + `reconciliation_required`** states rather than claiming settlement finality.
> 6. **All real-funds / mainnet actions remain hard-blocked** behind Rafael's explicit GO (§12) and founder blocker answers (§11).

---

## 1. Verified Facts vs. Unresolved Gaps (Updated Documentation Analysis)

Every design choice rests strictly on verified repository facts and verified Coco documentation facts. Everything unconfirmed is marked **`TBD` / `[unverified]`** (`AGENTS.md` Rule 5).

### 1.1 Verified CocoWallet Facts

| Area | Verified Fact | Binding Implication for Fiapact |
| --- | --- | --- |
| Mini App distribution model | Public Coco Mini App docs center on a Claude Code plugin, TestFlight/dev wallet, catalog publication, and Coco-managed production deploy | **Rejected for hackathon UX** per Rafael's constraint: Fiapact stays standalone web-first inside `apps/web`, with no redirect to Coco Wallet and no catalog deployment |
| Remote MCP | `https://mcp.cocowallet.app/mcp` exists; returns **HTTP `401`** without user authorization | Private connector/docs stay inaccessible until Rafael authenticates |
| SDK bridge & `NO_BRIDGE` | `@cocowallet/miniapp-sdk` (v`0.4.2+` for Pago Móvil payout) works inside Coco WebView and returns **`NO_BRIDGE`** outside WebView | Standalone web browsers, SSR, CI, and judges always hit `NO_BRIDGE`; Fiapact must never crash or depend on WebView presence |
| `requestPagoMovilPayout` semantics | Charges the **current Coco user** in USD and pays Bs to a beneficiary (`phone`, `documentId`, `bankCode`, `bankName`); positioned as **customer → merchant checkout**, *not* platform/business settlement | **Reprioritizes customer checkout as primary MVP rail** and **demotes supplier payout to `BLOCKED / UNVERIFIED`** |
| No documented finality | `requestPagoMovilPayout` resolves **only `status: "processing"`** returning `transactionId`, `txHash`, `escrowOrderId`, `amounts`, `rate`, `reference`; **no documented final status query or webhook** | Fiapact **cannot** mark a Coco payout `settled` from the SDK response; must model honest `processing` + `reconciliation_required` states |
| `batchTransactions` | **EVM-only** atomic batches | Cannot atomically mutate or prove Solana state (`repay_split`, `escrow_order`, `daily_close`) |
| Chain support (contradictory) | Payments skill mentions **Polygon (`137`) and Base (`8453`)**; SDK skill says **always Polygon (`137`)** (ERC-4337 smart account + Coco paymaster) | Treat chain support as **unresolved** until founder confirmation + SDK pin; never hardcode mainnet RPCs/mints |
| Auto-swap & annotations | Payments support `requiredFunds` auto-swap (USDC/USDT); `recordTransaction` annotates Coco wallet activity | Keep `USDT` out of pilot UI copy (`check-copy.mjs`); keep `recordTransaction` notes strictly non-PII |
| Identity primitives | `getUserInfo`, `getAddress`, `signMessage`; **`signMessage` signs with owner EOA, NOT the smart account**; **verified identity fields are distinct from self-reported fields** | Never equate EOA `signMessage` with smart-account custody; never treat self-reported fields as KYC/KYB truth |
| Coco UI kit | Inside Coco WebView, UI kit enforces dark `#181818`, `Poppins`, fixed tokens, green `#00AF71` primary, `44px` targets | Standalone Fiapact keeps Fiapact-first design; any future Coco popup/modal should stay visually compatible (clean modal boundary, ≥44px targets) |

---

## 2. Adversarial Refutation of Naive Integration Assumptions

| # | Naive Assumption | Refutation & Evidence | Binding Rule |
| --- | --- | --- | --- |
| R-1 | **"Replace Solana escrow with Coco escrow."** | Breaks Dev3Pack Solana qualification, violates `AGENTS.md` Rule 1 (Solana devnet only, no real money), destroys purpose-bound supplier-only escrow, `repay_split`, Caracas daily close, `evaluate_pact`, restock reserve isolation, and `/audit`. | **Solana remains the sole custody, credit, and audit spine.** |
| R-2 | **"Ship Fiapact as a Coco Wallet Mini App / redirect users into Coco."** | Contradicts Rafael's binding product constraint (MVP runs entirely inside Fiapact's own web app; no redirect to Coco Wallet, no app-store/catalog deploy, no separate product surface). | **Fiapact-first standalone web inside `apps/web`.** Coco is an embedded payment rail; momentary modal/popup only if future live integration requires it. |
| R-3 | **"Use `requestPagoMovilPayout` for platform → supplier Bs settlement in MVP."** | Docs show `requestPagoMovilPayout` charges the *current Coco user* in USD for customer → merchant checkout, not platform treasury disbursement, and has no final status API/webhook. | **Supplier payout is `BLOCKED / UNVERIFIED`** pending founder confirmation of a business/platform payout API. Customer checkout inside Fiapact is the primary MVP rail. |
| R-4 | **"Mark a Pago Móvil payment `settled` when `requestPagoMovilPayout` resolves."** | SDK resolves only `status: "processing"` (`transactionId`, `txHash`, `escrowOrderId`, `amounts`, `rate`, `reference`) with no documented finality query or webhook. Marking it `settled` fabricates finality. | **Model `processing` → `reconciliation_required` explicitly.** Never show final `"Pagado"`/`"Liquidado"` without verified external reconciliation (or explicit `SIMULADO` pilot badge). |
| R-5 | **"Use `batchTransactions` to atomically settle Coco and Solana together."** | `batchTransactions` is strictly EVM-only; it cannot execute or prove Solana Anchor instructions (`repay_split`, `record_sku_sale`, `daily_close`). | **Two-domain PaymentIntent correlation only.** Omit `batchTransactions` in MVP; never claim cross-chain atomicity. |
| R-6 | **"Trust Coco `getUserInfo` / `signMessage` as Fiapact KYC or smart-account proof."** | `signMessage` uses the owner EOA (not the ERC-4337 smart account), verified vs. self-reported fields are distinct, and KYC reuse terms are unverified (`docs/onboarding-funder.md:145-146`). | **Keep Fiapact KYC/KYB independent.** Never accept self-reported Coco fields as verified identity or EOA signatures as smart-account custody proof. |
| R-7 | **"Store beneficiary PII on Solana or put `wallet`/`banco`/`USDT` in borrower UI."** | Violates `docs/data-model.md` §1 (zero PII on chain) and breaks `apps/web/scripts/check-copy.mjs` (bans `wallet`, `billetera`, `transaction`, `tx`, `hash`, `USDT`, `banco`, `bank`, base58-like tokens). | **Zero Pago Móvil PII on Solana; isolate SDK mapping inside `lib/rails/coco/bridge.ts`** so UI copy & borrower files stay 100% copy-gate clean. |

---

## 3. Target Architecture (Fiapact-First Standalone Web + Two-Spine Separation)

```mermaid
flowchart TB
  subgraph FIAPACT_WEB["apps/web — Single Fiapact-First Next.js App (NO redirect to Coco Wallet)"]
    PRIMARY["Primary User-Facing Fiapact Flows\n/borrower/checkout (PRIMARY Coco rail: customer checkout)\n/borrower/daily-close · /borrower/* · /funder · /pact/[id] · /supplier · /officer · /audit"]
    HARNESS["Internal Test Harness ONLY (non-primary)\n/coco/* (bridge probe, NO_BRIDGE harness, simulated rail diagnostics)"]
    MODAL["Optional Momentary Coco Popup / Modal\n(ONLY if future post-GO live web rail requires it; >=44px targets)"]
  end

  subgraph ADAPTERS["Strict Fail-Closed Adapter Seams (apps/web/lib/*)"]
    CHAIN["ChainAdapter (existing)\nlocalnet / devnet ONLY (mainnet rejected in cluster.ts)"]
    COCO_ADAPTER["CocoRailAdapter (fail-closed)\nSimulatedCocoRailAdapter (default)\nBridgeReadonlyAdapter (post-GO probe)\nLiveMainnetAdapter (HARD-BLOCKED in pilot)"]
  end

  subgraph SOLANA["Spine 1 — Authoritative Custody, Credit & Audit (Solana Localnet / Devnet)"]
    ANCHOR["Fiapact Anchor Program (ZERO MVP changes)\nPact · PactEscrow · PurchaseOrder · OrderVault · SaleReceipt · DailyClose"]
    AUDIT["Public /audit Verifier"]
  end

  subgraph EDGE["Spine 2 — Edge Venezuelan Payment Rail (Coco EVM — NEVER Custody)"]
    SDK["@cocowallet/miniapp-sdk >= 0.4.2 (or future web checkout)\nrequestPagoMovilPayout -> status: processing\nrecordTransaction · requiredFunds (Polygon 137 / Base 8453 UNRESOLVED)"]
  end

  subgraph OFFCHAIN["Off-Chain Private Boundary (Never on Solana)"]
    INTENTS[("PaymentIntent Store\nprocessing + reconciliation_required · idempotencyKey · masked beneficiary")]
  end

  PRIMARY --> CHAIN
  PRIMARY --> COCO_ADAPTER
  PRIMARY -. "future live only, if needed" .-> MODAL
  HARNESS --> COCO_ADAPTER

  CHAIN <--> ANCHOR
  ANCHOR --> AUDIT

  COCO_ADAPTER --> INTENTS
  COCO_ADAPTER -. "FEATURE-FLAGGED / BLOCKED IN PILOT" .-> SDK
```

### 3.1 Surface Placement & Packaging Rules

1. **No `apps/coco` app; no Coco app-store/catalog deployment.** Everything lives in `apps/web`.
2. **Primary UX lives inside existing Fiapact routes** — starting with **`/borrower/checkout`** (embedded Pago Móvil / Coco checkout flow styled as Fiapact first).
3. **`/coco/*` is strictly an internal test harness** for verifying `NO_BRIDGE` behavior, fail-closed config, and rail diagnostics — never linked as a separate user product or demo destination.
4. **Momentary popup/modal compatibility:** Standalone Fiapact retains Fiapact's visual identity. If a future post-GO live integration requires a momentary Coco-branded modal/popup (or embedded WebView fallback), isolate that modal with ≥44px touch targets and visually compatible dark/surface tokens (`#181818` / `#00AF71` compatibility without leaking into Fiapact's main palette).
5. **No program changes:** `programs/fiapact` stays untouched in MVP (`specs/005` F-13 already flagged `751,808` bytes).

---

## 4. Reprioritized Role Flows (All Fictional Pilot Personas — Test Data Only)

All personas (**Carmen**, **Yusmary**, **Andreína**, **Distribuidora Aurora**, **Luis**) are **fictional pilot personas with test data** (`AGENTS.md` Rule 5).

### 4.1 Primary MVP Coco Rail — Customer Checkout Inside Fiapact (`/borrower/checkout`)

**Why this is Primary:** `requestPagoMovilPayout` is documented as a **customer → merchant** Pago Móvil checkout flow (charging the current Coco user in USD and delivering Bs to the merchant's beneficiary details). Embedding it inside Carmen's existing `/borrower/checkout` screen aligns with both Coco's actual primitive and Rafael's Fiapact-first UX constraint.

1. **Counter checkout inside `/borrower/checkout`:** Carmen selects the SKU (`FRS-IP13-SIL`, fixture test data) and quantity. Alongside standard QR / cash declaration, the Fiapact-styled checkout offers **"Cobrar con Pago Móvil vía Coco (piloto simulado)"**.
2. **Beneficiary & opaque reference (off-chain only):** Carmen's registered merchant Pago Móvil destination is shown masked (`0412-***-0000 · J-0000****-0 · Entidad 0102`, fictional test data) with an opaque non-PII reference (`FP-SALE-1042-1`).
3. **Rail execution & honest non-final state:**
   - **Pilot (`simulated`, default):** Creates a `PaymentIntent` (`kind: "customer_checkout_pm"`) and transitions `draft → quoted → simulated_processing` (with explicit user/operator step to mark `simulated_reconciled`), displaying `MODO PILOTO · PAGO MÓVIL SIMULADO` and simulated `transactionId` / `escrowOrderId` / indicative rate preview. It never claims real Bs moved.
   - **Future post-GO (`live`, only if Coco supports standalone web popup/hosted checkout without WebView redirect):** Invokes Coco checkout (`requestPagoMovilPayout` / hosted checkout), captures the returned `status: "processing"` payload (`transactionId`, `txHash`, `escrowOrderId`, `amounts`, `rate`, `reference`), records `reconciliation_required`, and optionally calls `recordTransaction` with non-PII note `"Fiapact · Compra comercio"` — never claiming Bs finality until verified externally.
4. **Solana repayment linkage (two-domain, never atomic via EVM batch):** In the pilot, Carmen's checkout triggers the labelled Solana demo action (`record_offchain_sale` + Caracas `daily_close`, or simulated `repay_split` + `record_sku_sale` on verified QR sales) independently of EVM `batchTransactions`. Solana remains the sole record of Pact repayment progress.
5. **Hard AML rule preserved:** Pact credit funds **never** route to Carmen's Pago Móvil. Only customer-paid sales enter here.
6. **Andreína (`Individual`):** Remains strictly screen-only (`SOLO PANTALLA · HOJA DE RUTA`) with zero live or simulated Coco checkout actions.

### 4.2 Secondary (Simulated Only) — Borrower Daily Close (`/borrower/daily-close`) & Funder Entry (`/funder`)

- **Borrower daily close (`borrower_daily_close`):** Remains a secondary simulated rail option inside `/borrower/daily-close` (USD balance / `requiredFunds` auto-swap in future live mode → licensed partner settlement onto Solana `daily_close`). Never redirects out of Fiapact.
- **Funder funding entry (`funder_funding_ramp`):** Desktop `/funder` + `/pact/[pactId]` remains primary on Solana localnet/devnet (`fundAndEscrow`). Any future Coco USD funding entry is optional, simulated in pilot, and gated behind licensed cross-chain treasury settlement (Polygon/Base → Solana `PactEscrow`).

### 4.3 Demoted to `BLOCKED / UNVERIFIED` — Supplier Bs Payout (`supplier_payout_bs`)

- **Status:** **DEMOTED — BLOCKED / UNVERIFIED for live execution.**
- **Reason:** Coco documentation positions `requestPagoMovilPayout` as an end-user customer → merchant checkout (charging the logged-in Coco user), **not** a platform/business disbursement API. Using it to settle Distribuidora Aurora after Solana `OrderState::Released` cannot be assumed to exist or be permitted by Coco.
- **Pilot posture:** Do not showcase supplier Bs payout as a primary live Coco capability. If retained as a disabled/labelled roadmap card on `/supplier` or in the `/coco` internal harness, it must:
  1. Display **"Bloqueado · Pendiente de confirmación de mecanismo empresarial con Coco"**,
  2. Enforce `SOLANA_NOT_RELEASED` whenever `order.state !== "Released"`, and
  3. Remain non-executable in live mode until Founder Blocker **Q-1** (§11) is resolved.

---

## 5. Data Model & `PaymentIntent` State Machine (No Fake Finality)

### 5.1 Honest `processing` + Reconciliation Contract (`apps/web/lib/rails/coco/types.ts`)

```ts
export type CocoRailMode = "off" | "simulated" | "bridge-readonly"; // "live-mainnet" unrepresentable in pilot build

export type CocoBridgeStatus = "available" | "no_bridge" | "disabled";

export type PaymentIntentKind =
  | "customer_checkout_pm" // PRIMARY MVP rail: customer -> merchant checkout inside /borrower/checkout
  | "borrower_daily_close" // Secondary (simulated): Caracas daily close settlement
  | "funder_funding_ramp"  // Secondary (simulated): optional named-Pact USD entry
  | "supplier_payout_bs";  // DEMOTED: BLOCKED / UNVERIFIED pending Coco business payout confirmation

export type PaymentIntentState =
  | "draft"
  | "quoted"
  | "awaiting_coco_approval"
  | "submitted_to_coco"
  | "processing"              // Honest SDK resolution: requestPagoMovilPayout returns status: "processing" ONLY
  | "reconciliation_required" // Mandatory state awaiting external proof / officer check / future webhook
  | "settled"                 // ONLY after external verified reconciliation (never set directly from SDK response)
  | "simulated_processing"    // Pilot mirror of SDK status: "processing"
  | "simulated_reconciled"    // Pilot demo completion after explicit operator/UI confirmation
  | "no_bridge_blocked"
  | "rejected_by_user"
  | "quote_expired"
  | "refunded_verified"       // Only after verified refund/escrow reversal
  | "failed_retryable"
  | "failed_terminal"
  | "blocked_unverified";     // Enforced for demoted flows (e.g., live supplier_payout_bs)

/** Exact fields returned when requestPagoMovilPayout resolves with status: "processing". */
export type CocoProcessingReceipt = {
  status: "processing";
  transactionId: string;
  txHash: string;
  escrowOrderId: string;
  amountUsdBaseUnits: string;
  amountBsMinorUnits: string;
  rate: string;
  reference: string;
  /** Always false until an external status API, webhook, or human reconciliation confirms Bs delivery. */
  finalityVerified: false;
};
```

*Wire-mapping note for `check-copy.mjs`:* Internal domain types use `institutionCode` / `institutionName` (never `"bank"`/`"banco"` in UI or domain modules). Only the isolated wire-mapper in `apps/web/lib/rails/coco/bridge.ts` translates `institutionCode` / `institutionName` to Coco SDK payload keys (`bankCode` / `bankName`) when calling `requestPagoMovilPayout`, and `txHash` / `transactionId` never render on borrower-facing views.

### 5.2 State Machine Transitions

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> blocked_unverified: kind == supplier_payout_bs (live blocked)
  draft --> quoted: fetch_indicative_quote
  draft --> no_bridge_blocked: bridge == NO_BRIDGE (non-simulated)

  quoted --> quote_expired: now > quoteExpiresAtUnix
  quote_expired --> quoted: refresh_quote (same idempotencyKey)

  quoted --> simulated_processing: mode == simulated (explicit user confirm)
  simulated_processing --> simulated_reconciled: explicit pilot reconciliation step

  quoted --> awaiting_coco_approval: mode == live (post-GO only)
  awaiting_coco_approval --> rejected_by_user: user cancels
  awaiting_coco_approval --> failed_retryable: paymaster / transient failure
  awaiting_coco_approval --> submitted_to_coco: user approves in Coco

  submitted_to_coco --> processing: SDK resolves status == "processing" (transactionId/txHash/escrowOrderId)
  submitted_to_coco --> reconciliation_required: network drop / uncertain outcome

  processing --> reconciliation_required: no documented final status query or webhook
  reconciliation_required --> settled: verified external confirmation / officer reconciliation
  reconciliation_required --> refunded_verified: verified Coco escrow refund
  reconciliation_required --> failed_terminal: verified terminal failure / write-off

  failed_retryable --> awaiting_coco_approval: explicit retry (same idempotencyKey)
```

**Binding finality rule:** No adapter or UI action may transition `submitted_to_coco → settled` or `processing → settled` directly from the `requestPagoMovilPayout` promise resolution. Every live invocation terminates in `processing` → `reconciliation_required` until an external confirmation path (verified status API, signed webhook, or human officer check) exists.

---

## 6. What Can Be Built Now vs. Blocked / Feature-Flagged

| Capability | Build Now (Zero Credentials, Inside `apps/web`) | Feature-Flagged / Blocked (Post-GO & Founder Answers) |
| --- | --- | --- |
| Primary customer checkout rail UI inside `/borrower/checkout` | **YES** (Fiapact-first, simulated `processing` + reconciliation badge, zero redirects) | Live Coco web popup/hosted checkout (blocked on **Q-6**) |
| `PaymentIntent` state machine with `processing` + `reconciliation_required` | **YES** (`apps/web/lib/rails/coco/`, unit-tested, idempotency keys) | Finality webhook / status poller (blocked on **Q-2**) |
| `NO_BRIDGE` safe detector + `SimulatedCocoRailAdapter` | **YES** (SSR/browser/CI-safe; fail-closed `NEXT_PUBLIC_COCO_RAIL_MODE`) | Real SDK handshake (`@cocowallet/miniapp-sdk >= 0.4.2`, blocked on **Q-4**) |
| `/coco/*` internal test harness | **YES** (kept internal/diagnostic only, not primary UX) | **NO Coco catalog publication or Wallet redirect** (out of scope for MVP) |
| Beneficiary validator, PII masker, wire-mapper boundary | **YES** (validates `phone`, `documentId`, `institutionCode`, `institutionName`; never logs PII) | Real test beneficiary / sandbox validation (blocked on **Q-3**) |
| Supplier Bs payout (`supplier_payout_bs`) | **Demoted / Blocked card only** (enforces `SOLANA_NOT_RELEASED`, labelled pending Coco business payout) | Live business/platform payout API (blocked on **Q-1**) |
| Identity / KYC reuse (`getUserInfo`, `signMessage`) | **Not used** (keep Fiapact KYC/KYB independent) | Verified-field reuse & EOA vs. smart-account policy (blocked on **Q-7**) |

---

## 7. Honest Copy in Venezuelan Spanish & `check-copy.mjs` Rules

All `apps/web/scripts/check-copy.mjs` constraints remain binding:
- Zero `wallet`, `billetera`, `transaction`, `transacción`, `tx`, `hash`, `on-chain`, `pda`, `pubkey`, or 32–44 char address tokens on `/borrower/*`, `/coco/*`, `lib/borrower-copy.ts`, `lib/rails/coco/copy.ts`, or `components/action-button.tsx`.
- Zero `banco`, `bank`, `USDT`, `yield`, `rendimiento`, `inversión`, `garantizado`, `préstamo personal`, or `crédito de consumo` anywhere in `apps/web`.

| Surface / State | Approved Plain Venezuelan Spanish Copy | Never Say |
| --- | --- | --- |
| Embedded checkout rail pill (`/borrower/checkout`) | `Pago Móvil vía Coco · modo piloto simulado` | `Abrir Coco Wallet`, `Pagar con USDT` |
| Honest `processing` status (live or simulated) | `En proceso en Coco · Pendiente de confirmación final` | `Pago confirmado al instante` / `Liquidado` (from SDK `processing`) |
| Simulated pilot receipt badge | `Simulado en piloto · En proceso (no se movieron bolívares reales)` | `Enviado` / `Pagado` without simulation label |
| `reconciliation_required` notice | `Solicitud recibida por Coco. Falta confirmar la acreditación final en bolívares antes de marcarlo completo.` | `Transacción confirmada en blockchain` |
| `NO_BRIDGE` outside WebView (internal harness / standalone web) | `Esta pantalla funciona dentro de Fiapact sin abrir otra app. En el piloto puedes probar el flujo simulado.` | `Error NO_BRIDGE: instala Coco Wallet` |
| Demoted supplier payout card (`/supplier`) | `Pago a proveedores en bolívares vía Coco: bloqueado hasta confirmar soporte empresarial.` | `Retirar liquidación al banco ahora` |
| Beneficiary input labels | `Teléfono Pago Móvil` · `Cédula o RIF` · `Código de entidad (4 dígitos)` · `Nombre de la entidad` | `Banco` · `Billetera` |
| Internal `/coco` harness header | `PANEL INTERNO DE PRUEBAS · RIEL COCO (NO ES LA PANTALLA PRINCIPAL)` | `App oficial en Coco` |

---

## 8. Security, Identity & PII Constraints

1. **Zero Pago Móvil PII on Solana:** `phone`, `documentId`, `institutionCode`/`bankCode`, and `institutionName`/`bankName` never touch Solana accounts, URL params, `localStorage`, error logs, or `recordTransaction` notes. Display masked only (`0412-***-0000`, `J-0000****-0`); correlate off-chain via salted SHA-256 hash (`docs/data-model.md` §3).
2. **Opaque reference only:** `reference` matches `^FP-[A-Z0-9-]{4,24}$` (zero names, phones, or document IDs).
3. **`batchTransactions` disabled in MVP:** Omitted (`undefined`). EVM-only batches cannot prove Solana state and must never accept caller-supplied targets.
4. **Identity discipline (`getUserInfo` / `getAddress` / `signMessage`):**
   - Never treat self-reported Coco profile fields as verified KYC/KYB; only explicitly flagged verified fields could ever be considered, and only after legal/terms review.
   - Never treat `signMessage` (owner EOA signature) as smart-account execution authority or Solana custody proof.
5. **No blind retries after `submitted_to_coco` / `processing`:** Because Coco provides no documented final status query or webhook and idempotency guarantees are unverified (**Q-2**), any uncertain outcome transitions to `reconciliation_required` and blocks automatic re-invocation.
6. **Triple mainnet/real-funds lock (`AGENTS.md` Rule 1 & Rule 2):** Default `NEXT_PUBLIC_COCO_RAIL_MODE="simulated"`, `"live-mainnet"` unrepresentable in pilot builds, and all `.env.example` keys remain empty.

---

## 9. Error States & Deterministic Recovery

| Error Code | Trigger | State Transition | Plain Venezuelan Spanish Copy | Recovery Rule |
| --- | --- | --- | --- | --- |
| `NO_BRIDGE` | Running in standalone web / SSR / CI without Coco WebView | `draft → no_bridge_blocked` (or stay `simulated`) | `Estás usando Fiapact en navegador web. Aquí corre el modo piloto simulado.` | Never crash; never force redirect to Coco Wallet |
| `BLOCKED_UNVERIFIED_FLOW` | Live attempt on demoted `supplier_payout_bs` | `draft → blocked_unverified` | `El pago empresarial a proveedores por Coco todavía está bloqueado por confirmación técnica.` | Blocked until Founder Blocker **Q-1** resolved |
| `MAINNET_BLOCKED_IN_PILOT` | Config or call attempts live real-money rail | Stays `draft` | `Los pagos reales están apagados en este piloto. Solo corre el modo simulado.` | Fail closed; requires Rafael's explicit GO |
| `FINALITY_UNAVAILABLE` | SDK returned `status: "processing"` with no finality channel | `processing → reconciliation_required` | `Coco recibió la solicitud y está en proceso. Requiere confirmación antes de darla por cerrada.` | Reconcile externally; never auto-mark `settled` |
| `SOLANA_NOT_RELEASED` | Supplier roadmap check before `OrderState::Released` | Stays `draft` | `El pedido sigue en custodia del programa hasta confirmar la entrega.` | Wait for Solana `OrderReleased` |
| `INVALID_BENEFICIARY` | Malformed phone, cédula/RIF, 4-digit code, or entity name | Stays `draft` | `Revisa teléfono (04XX), cédula o RIF, código de 4 dígitos y nombre de la entidad.` | Fix input client-side; zero PII logged |
| `QUOTE_EXPIRED` | Quote TTL elapsed before approval | `quoted → quote_expired` | `La referencia en bolívares venció. Actualízala antes de continuar.` | Refresh quote preserving `idempotencyKey` |
| `USER_REJECTED` | User cancels in Coco prompt/modal | `awaiting_coco_approval → rejected_by_user` | `Cancelaste el pago en Coco. No se movió ningún monto.` | User may initiate a new attempt |
| `INSUFFICIENT_FUNDS_OR_SWAP_FAILED` | Insufficient USD or `requiredFunds` auto-swap failed | `awaiting_coco_approval → failed_retryable` | `No hubo saldo suficiente en Coco para completar el pago.` | Top up and retry explicitly |
| `DUPLICATE_INTENT` | Existing intent already `processing`, `reconciliation_required`, or `settled` | No state change | `Este cobro ya está en proceso o registrado. No se repetirá el envío.` | Return existing intent; prevent double charge |
| `NETWORK_UNCERTAIN` | Connection dropped after `submitted_to_coco` | `submitted_to_coco → reconciliation_required` | `Se perdió la conexión al enviar. Verificaremos el estado antes de reintentar.` | **NEVER auto-retry** |

---

## 10. Test Strategy (Standalone Web, `NO_BRIDGE`, & Zero Credentials)

1. **Layer 1 — State Machine, Finality & PII Unit Tests:**
   - Verify `submitted_to_coco` / `processing` **cannot** jump directly to `settled` (must enter `reconciliation_required`).
   - Verify `customer_checkout_pm` is the primary runnable pilot intent and `supplier_payout_bs` blocks live execution with `BLOCKED_UNVERIFIED_FLOW` (and `SOLANA_NOT_RELEASED` when not released).
   - Verify beneficiary validation (`phone`, `documentId`, `institutionCode`, `institutionName`), masking, wire-mapper translation (`bankCode`/`bankName` isolated to `bridge.ts`), idempotency keys, and zero PII in serialized state/logs/`recordTransaction` notes.
   - Verify fail-closed `readCocoConfig()` downgrades `live`/`mainnet` to `"simulated"`.
2. **Layer 2 — `NO_BRIDGE` & Standalone Web Tests:**
   - Assert SSR and desktop browsers report `bridgeStatus === "no_bridge"`, never crash, never redirect to Coco Wallet, and render Fiapact-first `/borrower/checkout` cleanly.
3. **Layer 3 — Mocked SDK `processing` Response Tests:**
   - Mock `requestPagoMovilPayout` resolving `{ status: "processing", transactionId, txHash, escrowOrderId, amounts, rate, reference }` and verify the intent lands in `reconciliation_required` with `finalityVerified: false` (never `settled`), plus tests for `USER_REJECTED`, `QUOTE_EXPIRED`, `NETWORK_UNCERTAIN`, `DUPLICATE_INTENT`.
4. **Layer 4 — Static Copy & Build Gates:**
   - `node apps/web/scripts/check-copy.mjs` exits `0` across `/borrower/*`, `/coco/*`, `lib/rails/coco/copy.ts`, and `apps/web` globally (zero `banco`/`bank`/`USDT`/`wallet`/address leaks).
   - `pnpm --filter @fiapact/web typecheck`, unit tests, and `next build` succeed with zero credentials.

---

## 11. Founder Questions (Explicit Blockers Before Any Live Integration)

No live Coco integration may proceed until Coco's founders / engineering team answer these **seven explicit blockers**:

| ID | Blocker Topic | Exact Question for Coco Founders | Blocks |
| --- | --- | --- | --- |
| **Q-1** | **Business / platform payout** | Does Coco offer a business, treasury, or API-driven Pago Móvil payout mechanism so a platform can disburse Bs to a KYB-verified supplier — or is `requestPagoMovilPayout` strictly limited to charging the currently logged-in end-user (customer → merchant checkout)? | Unblocking `supplier_payout_bs` |
| **Q-2** | **Finality, webhooks & idempotency** | Since `requestPagoMovilPayout` resolves only `status: "processing"`, is there an authenticated status-query endpoint or signed webhook to confirm final Bs delivery vs. escrow refund? Does Coco enforce a server-side idempotency key on `reference` or `escrowOrderId` to prevent double charges on mobile retries? | Moving past `reconciliation_required` to verified `settled` |
| **Q-3** | **Sandbox & test beneficiary** | Is there a non-real-money testnet/sandbox for `requestPagoMovilPayout` and `requiredFunds`, along with dummy Pago Móvil beneficiary credentials (`phone`, `documentId`, `bankCode`, `bankName`) safe for hackathon demos? | Any non-simulated demo test |
| **Q-4** | **SDK pin & compatibility** | What is the exact npm package/registry and pinned version (`>= 0.4.2`) for `@cocowallet/miniapp-sdk`, and is it verified compatible with Next.js `16.4.6` / React `19.2.9`? | Dependency-pin GO (`G-2`) |
| **Q-5** | **Authoritative chain support** | Coco's payments docs mention Polygon (`137`) and Base (`8453`), while SDK docs say always Polygon (`137`). Which chain(s) are actually supported for smart accounts, paymaster, `requiredFunds`, and `requestPagoMovilPayout`? | Any chain/network config |
| **Q-6** | **Standalone web popup / hosted checkout** | Can a standalone external web app (Fiapact's own domain, running outside Coco Wallet WebView) invoke Coco payment/Pago Móvil checkout via a momentary hosted modal/popup — without redirecting users into Coco Wallet's Mini App catalog? | Live checkout inside standalone Fiapact web |
| **Q-7** | **Identity & KYC reuse terms** | Can Coco's verified identity fields (distinct from self-reported fields) be relied on contractually for Fiapact compliance, and how should apps verify smart-account ownership when `signMessage` signs with the owner EOA rather than the ERC-4337 smart account? | Any identity reuse (`docs/onboarding-funder.md:145`) |

---

## 12. Explicit Gates Requiring Rafael's Later GO

All real-funds, mainnet, credentialed, and publication actions remain **strictly gated** (`AGENTS.md` §2):

| # | Gated Action | Why Blocked | Prerequisite |
| --- | --- | --- | --- |
| G-1 | **Coco login & MCP auth (`https://mcp.cocowallet.app/mcp`)** | Returns `401`; requires Rafael's account | Spec approved |
| G-2 | **Connector install & `@cocowallet/miniapp-sdk >= 0.4.2` pin** | External install (`AGENTS.md` Rule 6) | G-1 + **Q-4** answered |
| G-3 | **Standalone web modal/popup vs. WebView live wiring** | Must satisfy Rafael's Fiapact-first standalone web constraint (no Coco Wallet redirect / no catalog deploy) | **Q-3**, **Q-5**, **Q-6** answered |
| G-4 | **Any real-funds / Polygon or Base mainnet execution** | Hard-blocked by `AGENTS.md` Rule 1 & `docs/compliance.md` §2, §9 (licensed partner required for real operations) | Written post-pilot legal/product GO + **Q-1**, **Q-2**, **Q-3** |
| G-5 | **External deployment / `git push` / hackathon submission** | Hard-blocked by `AGENTS.md` Rule 3 | Separate explicit GO from Rafael |

---

## 13. Acceptance Criteria & Alignment Implementation Order (Pre-GO)

### Acceptance Criteria
- [ ] **Fiapact-first standalone web UX:** Primary Coco flow is embedded inside `/borrower/checkout` (no redirect to Coco Wallet, no app-store/catalog deployment, no separate product surface).
- [ ] **`/coco/*` demoted to internal harness:** Clearly labelled internal test harness only; not presented as a standalone product.
- [ ] **Supplier payout demoted:** `supplier_payout_bs` is marked `blocked_unverified` for live wiring until **Q-1** is answered, and still checks `SOLANA_NOT_RELEASED`.
- [ ] **Honest non-final state machine:** Live/mocked `requestPagoMovilPayout` (`status: "processing"`) transitions to `processing` → `reconciliation_required` (`finalityVerified: false`), never jumping directly to `settled`.
- [ ] **Solana spine intact:** Zero changes to Solana custody/credit/audit invariants (`programs/fiapact` untouched; `/audit` independent).
- [ ] **`NO_BRIDGE`, PII, & copy gates green:** Layer 1–4 tests, `check-copy.mjs` (zero `wallet`/`billetera`/`banco`/`bank`/`USDT`/address leaks), `typecheck`, and `next build` pass with zero credentials.
- [ ] **Founder blockers & Rafael GO gates preserved:** **Q-1**–**Q-7** and **G-1**–**G-5** remain enforced with no real-funds/mainnet path active.

### Alignment Implementation Order (Small Work Units, Pre-GO)
1. **WU-C5 — Align `PaymentIntent` state machine & types (`apps/web/lib/rails/coco/`):** Replace direct `settled` assumption with `processing` + `reconciliation_required` (`CocoProcessingReceipt`, `finalityVerified: false`), make `customer_checkout_pm` primary, mark `supplier_payout_bs` `blocked_unverified` for live execution, isolate `bankCode`/`bankName` mapping strictly inside `bridge.ts`, and update unit tests.
2. **WU-C6 — Embed primary simulated Coco checkout rail inside `/borrower/checkout`:** Add Fiapact-first Pago Móvil via Coco checkout option with honest `En proceso (simulado)` + reconciliation state and zero Coco Wallet redirect.
3. **WU-C7 — Demote `/coco/*` & `/supplier` copy:** Relabel `/coco/*` as internal test harness only and mark supplier Bs payout as blocked/pending Coco business payout confirmation; re-run `check-copy.mjs`, unit tests, `typecheck`, and `next build`.
4. **STOP — Await Founder Blockers (`Q-1`–`Q-7`) & Rafael's Explicit GO (`G-1`–`G-5`).**
