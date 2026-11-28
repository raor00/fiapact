# Spec 008: CocoWallet Venezuelan Payment Rail & Mini App Architecture (Design & Refutation)

**Status:** Design & refutation only — **no implementation, no credentials, no live rail wired.**
**Date:** 2026-11-28 (Caracas, UTC-4)
**Authorities:** `AGENTS.md`, `docs/compliance.md`, `docs/data-model.md`, `specs/003-execution-review.md`, `specs/004-demo-experience.md`, `specs/006-demo-implementation-review.md`.

> **Executive decision (lead with the answer):** Keep **Solana (localnet/devnet)** as Fiapact's sole authoritative custody, credit, delivery-escrow, and public-audit spine. Integrate **CocoWallet ("Coco")** strictly as an **edge Venezuelan payment/payout rail and mobile Mini App distribution surface** inside **`apps/web` (`/coco/*`)** behind a fail-closed, **simulated-by-default** rail adapter (`apps/web/lib/rails/coco/*`). Do **not** create a separate `apps/coco` app for the hackathon, do **not** replace Solana escrow with Coco escrow, and **hard-block** all real-money / Polygon mainnet execution until Rafael's explicit post-auth GO.

---

## 1. Verified Facts vs. Unverified Gaps

Every design choice in this spec rests only on verified repository facts and verified public CocoWallet facts. Everything unverified is marked **`TBD` / `[unverified]`** (`AGENTS.md` Rule 5).

### 1.1 Verified Public CocoWallet Facts

| Fact | Verified Detail | Architectural Implication |
| --- | --- | --- |
| Mini App runtime | Coco Mini Apps are **Next.js** apps rendered inside the Coco Wallet mobile WebView | Compatible in stack with `apps/web` (`next@16.4.6`, `react@19.2.9`), subject to post-GO SDK version verification |
| Remote MCP | `https://mcp.cocowallet.app/mcp` exists; returns **HTTP `401`** without user authorization | Cannot inspect private Mini App schema/connector specs until Rafael logs in |
| Rails supported | **USDC / USDT** and **Pago Móvil in bolívares (Bs)** | Matches Venezuela's last-mile reality, but USDT conflicts with pilot copy rules (`check-copy.mjs`) |
| Client SDK & bridge | `@cocowallet/miniapp-sdk` inside Coco WebView; returns **`NO_BRIDGE`** outside WebView | Desktop browsers, SSR, CI, and judge machines will always hit `NO_BRIDGE` unless guarded |
| Smart account chain | **ERC-4337 smart accounts on Polygon mainnet** with Coco paymaster | **Chain & real-money mismatch** against Fiapact's Solana localnet/devnet spine |
| Pago Móvil payout | `requestPagoMovilPayout({ amountUsd, beneficiary, reference, batchTransactions? })` charges USD and delivers Bs via Pago Móvil with escrow | Protects only the USD→Bs payout hop; handles high-sensitivity Venezuelan PII (`beneficiary`) |
| Activity annotation | `recordTransaction` annotates Coco wallet activity | Useful for legible receipts inside Coco; must never contain PII or compliance-banned claims |
| Auto-swap | Payments can auto-swap via `requiredFunds` | Reduces token-selection friction for USD legs in future live mode |
| Publication | Requires a Coco account and connector | Blocked until Rafael's explicit GO |

### 1.2 Unverified Items (Do Not Assume — Confirm After Coco Auth GO)

- Whether Coco offers a **testnet/sandbox** environment for `requestPagoMovilPayout` and `requiredFunds` (`[unverified, TBD]`).
- Exact npm package availability, version, and React 19 / Next.js 16 compatibility of `@cocowallet/miniapp-sdk` (`[unverified, TBD]`).
- Exact TypeScript signatures, error codes, field names inside `beneficiary`, and return payload of `requestPagoMovilPayout` and `recordTransaction` (`[unverified, TBD]`).
- Whether Coco Mini App submission requires a root-path `/` app origin, specific HTTP/CSP headers, or a custom manifest (`[unverified, TBD]`).
- Coco fees, minimum/maximum Pago Móvil limits, FX quote TTL, and settlement SLA (`[unverified, TBD]`).
- Whether Coco's identity/KYC status can ever be reused for Fiapact `FunderProfile` or `BorrowerProfile` (`docs/onboarding-funder.md:145-146`, `[unverified, TBD]`).

---

## 2. Adversarial Refutation of Naive Integration Assumptions

Before designing flows, six naive assumptions are explicitly refuted:

| # | Naive Assumption | Refutation & Evidence | Binding Rule |
| --- | --- | --- | --- |
| R-1 | **"Replace Solana escrow with Coco's escrow so everything is in one place."** | Breaks Dev3Pack Solana hackathon qualification, violates `AGENTS.md` Rule 1 (Solana devnet only, no real money), destroys Fiapact's programmable purpose-bound invariants (single-destination supplier release, atomic `repay_split`, Caracas daily close, `evaluate_pact`, restock reserve isolation, `/audit` verification), and puts real Polygon mainnet funds at risk without a licensed partner (`docs/compliance.md` §1, §2, §9). | **Solana remains the sole custody, credit, and audit spine.** Coco's payout escrow covers **only** the last-mile USD→Bs payout hop *after* Solana settles. |
| R-2 | **"Bridge Solana devnet USDC straight into Coco Pago Móvil automatically."** | Impossible and unsafe: Solana devnet USDC has zero monetary value (`2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G`), while Coco smart accounts run on Polygon mainnet (ERC-4337). There is no trustless or valid bridge between worthless devnet tokens and real bolívares. | **Two-domain PaymentIntent boundary.** In the hackathon pilot, Coco legs are explicitly **simulated** and linked by reference only. Production cross-chain settlement requires a licensed liquidity/treasury partner (`docs/compliance.md` §9). |
| R-3 | **"Let Carmen cash out her Pact into Bs via `requestPagoMovilPayout`."** | Directly violates `docs/compliance.md` §2 #3, #9, and §11.2 ("nobody receives cash"; funds move strictly from funder → program escrow → KYB-verified supplier). Opening a borrower cash-out destroys Fiapact's core AML argument. | **Pact credit funds NEVER route to borrower Pago Móvil.** In MVP, `requestPagoMovilPayout` is permitted **only** for a KYB-verified **supplier** after Solana `OrderState::Released`. |
| R-4 | **"Import `@cocowallet/miniapp-sdk` directly into `/borrower/*`."** | Fails on four concrete grounds: (1) throws/returns `NO_BRIDGE` in SSR, CI, and judge desktop browsers; (2) risks accidental Polygon mainnet execution; (3) breaks `apps/web/scripts/check-copy.mjs` (which bans `wallet`, `billetera`, `transaction`, `transacción`, `tx`, `hash`, `on-chain`, `USDT`, `banco`, `bank`, and 32–44 char address-like tokens); (4) couples UI components to an unpinned, unverified SDK. | **Strict adapter isolation.** All Coco SDK calls live behind `apps/web/lib/rails/coco/*`; UI components call clean domain methods only and stay 100% `NO_BRIDGE`-safe. |
| R-5 | **"Store Pago Móvil beneficiary data (phone, cédula/RIF, bank code) on Solana for auditability."** | Violates `docs/data-model.md` §1 ("never a person, never a document, never a business identifier in clear text") and `docs/compliance.md` §5. On-chain data is permanent and public. | **Zero Pago Móvil PII on Solana.** Beneficiary details stay strictly off-chain (masked in UI, never logged, never in URLs or `recordTransaction` notes). |
| R-6 | **"Spin up a brand-new `apps/coco` Next.js app right now."** | Doubles build/install/CSS/adapter drift and contradicts `specs/004-demo-experience.md` §1 #1 (which consolidated the hackathon UI into `apps/web` and left `apps/merchant` unbuilt). `apps/web` is already a Next.js App Router workspace member (`pnpm-workspace.yaml`). | **Embed `/coco/*` inside `apps/web` now.** Keep a clean module seam (`lib/rails/coco/*`) so extracting a thin `apps/coco` wrapper later is trivial *only if* post-GO Coco hosting/SDK constraints demand it. |

---

## 3. Safest Hackathon Architecture (Two-Spine Separation)

```mermaid
flowchart TB
  subgraph USERS["Distribution & Browser Surfaces (apps/web — Single Next.js App)"]
    BROWSER["Standard Browser (Desktop / Mobile / Judges)\n/borrower/* · /funder · /pact/[id] · /supplier · /officer · /audit"]
    COCO_VIEW["Coco Wallet WebView Surface\n/coco/* (mobile-first, zero crypto jargon, NO_BRIDGE-safe)"]
  end

  subgraph ADAPTERS["Strict Adapter Seams (apps/web/lib/*)"]
    CHAIN_ADAPTER["ChainAdapter (existing)\nFixtureAdapter | LiveAdapter\n(localnet / devnet ONLY — mainnet rejected in cluster.ts)"]
    COCO_ADAPTER["CocoRailAdapter (new — fail-closed)\nSimulatedCocoRailAdapter (default)\nBridgeReadonlyAdapter (post-GO probe)\nLiveMainnetAdapter (HARD-BLOCKED in pilot)"]
  end

  subgraph SOLANA["Spine 1 — Authoritative Custody, Credit & Audit (Solana Localnet / Devnet)"]
    ANCHOR["Fiapact Anchor Program\nPact · PactEscrow · PurchaseOrder · OrderVault\nSaleReceipt · DailyClose · InventoryPosition · RestockPolicy"]
    AUDIT["Public /audit Replayer\nRebuilds & verifies every state change from Solana signatures"]
  end

  subgraph COCO["Spine 2 — Edge Venezuelan Payment Rail (Coco / Polygon ERC-4337 — NEVER Custody)"]
    BRIDGE["@cocowallet/miniapp-sdk\nrequestPagoMovilPayout · recordTransaction · requiredFunds\n(Returns NO_BRIDGE outside Coco WebView)"]
    PM["Venezuelan Pago Móvil (Bs)\nEscrowed USD→Bs payout hop ONLY"]
  end

  subgraph OFFCHAIN["Off-Chain Private Boundary (Never on Solana)"]
    INTENTS[("PaymentIntent Store\n(in-memory in pilot; encrypted DB in prod)\nIdempotency keys · Masked beneficiary refs")]
  end

  BROWSER --> CHAIN_ADAPTER
  COCO_VIEW --> CHAIN_ADAPTER
  COCO_VIEW --> COCO_ADAPTER
  BROWSER -. "labelled simulated preview" .-> COCO_ADAPTER

  CHAIN_ADAPTER <--> ANCHOR
  ANCHOR --> AUDIT

  COCO_ADAPTER --> INTENTS
  COCO_ADAPTER -. "FEATURE-FLAGGED / BLOCKED IN PILOT" .-> BRIDGE
  BRIDGE -. "post-GO live only" .-> PM
```

### 3.1 Non-Negotiable Invariants

1. **Solana owns truth for money custody and credit state.** A `PurchaseOrder` is paid **only** when Solana `confirm_delivery` (or timeout/arbitration) emits `OrderReleased`. A `Pact` is funded **only** when Solana `fund_pact + escrow_order` settles. No Coco callback can mutate Solana state without an authorized Solana transaction.
2. **No program bloat in the hackathon.** `specs/005-implementation-refutation.md` (F-13) documented that `target/deploy/fiapact.so` is already `751,808` bytes. This integration requires **zero changes to `programs/fiapact`** for the hackathon. Solana-to-Coco correlation lives off-chain in `PaymentIntent` referencing Solana PDAs and transaction signatures.
3. **Fail-closed rail mode (`NEXT_PUBLIC_COCO_RAIL_MODE`).** Mirroring `apps/web/lib/chain/cluster.ts`, the rail mode defaults to `"simulated"`. Allowed values in the pilot codebase are `"off" | "simulated" | "bridge-readonly"`. Any `"live"` or `"mainnet"` value is **ignored and downgraded to `"simulated"` with a visible warning** until Rafael grants explicit GO and a dedicated release unlocks the live adapter.
4. **Honest provenance everywhere.** Every simulated Pago Móvil payout or Coco activity annotation renders `MODO PILOTO · PAGO MÓVIL SIMULADO` and never displays `"Enviado"` or `"Pagado"` without an unmistakable simulation badge (aligning with `specs/006-demo-implementation-review.md` C1).

---

## 4. Packaging Decision: `/coco/*` Inside `apps/web` vs. New `apps/coco`

| Criterion | Embed `/coco/*` in `apps/web` **(CHOSEN)** | Separate `apps/coco` Next.js App |
| --- | --- | --- |
| Build & install overhead | **Zero new app**; reuses `apps/web` (`next@16.4.6`, `pnpm-workspace.yaml`) | Adds second Next.js workspace, config, CSS, and build pipeline |
| Code reuse | Direct reuse of `ChainAdapter`, `borrower-copy.ts`, `format.ts`, and `check-copy.mjs` | Must extract shared UI/chain modules first or duplicate them |
| Judge & demo resilience | Same `localhost:3000` / single deploy serves `/audit`, `/funder`, `/borrower/*`, and `/coco/*` | Requires running/deploying two apps during a 3-minute demo |
| Isolation from ops routes | Dedicated `apps/web/app/coco/layout.tsx` (mobile WebView chrome, zero ops nav, zero jargon) | Full process isolation |
| Extraction risk | Low — if `lib/rails/coco/*` has zero coupling to `OpsShell`, extracting a thin wrapper later is a small follow-up slice | Upfront cost before knowing Coco's real manifest/version requirements |

### When to Revisit and Extract `apps/coco` (Post-GO Trigger Only)

After Rafael authenticates Coco (`https://mcp.cocowallet.app/mcp`) and inspects official Mini App requirements, extract a thin `apps/coco` shell **only if** at least one of these verified blockers appears:
1. `@cocowallet/miniapp-sdk` is incompatible with `next@16.4.6` / `react@19.2.9` and requires pinning Next 14/15.
2. Coco's Mini App platform requires the Mini App entry point to live at root `/` on a dedicated origin with WebView-only CSP/manifest headers that conflict with `apps/web`.
3. Coco's connector requires deploying a standalone repository/directory root.

---

## 5. What Can Be Built Now vs. Feature-Flagged / Simulated

| Capability | Build Now (Zero Credentials) | Feature-Flagged / Simulated (Post-GO) |
| --- | --- | --- |
| `CocoRailAdapter` contract + `SimulatedCocoRailAdapter` | **YES** (`apps/web/lib/rails/coco/adapter.ts`) | Live adapter stubbed to throw `MainnetBlockedError` |
| WebView bridge detector (`available` / `no_bridge` / `disabled`) | **YES** (pure feature check, SSR-safe, never crashes) | Real `@cocowallet/miniapp-sdk` handshake inside Coco WebView |
| `PaymentIntent` types, state machine, idempotency key helper | **YES** (`apps/web/lib/rails/coco/intents.ts`, unit-tested) | Persistent encrypted backend DB + webhook/poller reconciliation |
| Venezuelan Pago Móvil beneficiary validator + PII masker | **YES** (format validation, masking, log-scrubber tests) | Binding verified beneficiary profile to KYB-attested supplier DB |
| `/coco/*` mobile WebView routes inside `apps/web` | **YES** (`/coco`, `/coco/checkout`, `/coco/daily-close`, `/coco/supplier-payout`) | Hosting/registering URL in Coco Mini App directory |
| `requestPagoMovilPayout` UX & simulated receipt | **YES** (simulated intent + clear `SIMULADO` pill, zero real money) | Live Polygon ERC-4337 payout delivering real Bs |
| `recordTransaction` activity preview | **YES** (simulated non-PII payload preview & unit tests) | Writing real annotations into Coco Wallet activity feed |
| `requiredFunds` auto-swap UX disclosure | **YES** (modeled in intent contract; hidden from pilot borrower jargon) | Live Polygon token swap via Coco paymaster |
| Copy gate & `NO_BRIDGE` test suite | **YES** (`check-copy.mjs` extended + Node unit tests) | Real-device Android/iOS WebView E2E inside Coco Wallet |
| `@cocowallet/miniapp-sdk` install & `mcp.cocowallet.app/mcp` calls | **NO** — blocked until dependency-pin GO + Rafael login | Unlocked after Rafael authenticates Coco & approves pin |

---

## 6. Exact Role Flows (All Fictional Pilot Personas — Test Data Only)

All personas below (**Carmen**, **Yusmary**, **Andreína**, **Distribuidora Aurora**, **Luis**) are **fictional pilot personas with test data**, never real people, stores, or customers (`AGENTS.md` Rule 5).

### 6.1 Supplier Flow — Distribuidora Aurora (Primary Pago Móvil Payout Use Case)

**Why this is the cleanest, safest Pago Móvil leg:** Fiapact's Solana program already guarantees that funds reach Aurora **only** after Carmen confirms delivery (`confirm_delivery` → `OrderState::Released`). Converting Aurora's released settlement to bolívares via Pago Móvil never violates the purpose-bound credit invariant.

1. **Solana precondition (mandatory gate):** `PurchaseOrder` (`PO-1042-1`, `US$80.00` devnet test USDC) reaches `OrderState::Released` on Solana (`OrderReleased` event verifiable on `/audit`). If `order.state !== "Released"`, the Coco payout button is **disabled** and the adapter rejects with `SOLANA_NOT_RELEASED`.
2. **Initiate Bs payout (`/supplier` or `/coco/supplier-payout`):** Aurora clicks **"Pasar liquidación a bolívares (Pago Móvil vía Coco)"**.
3. **Beneficiary verification (off-chain only):** Aurora confirms her pre-registered KYB-linked Pago Móvil destination (masked display: `0412-***-0000 · J-0000****-0 · Entidad 0102`, fictional test data). Arbitrary unverified beneficiary override is blocked in production (`[policy: KYB-bound beneficiary only]`).
4. **Intent creation & idempotency:** Fiapact creates `PaymentIntent` (`kind: "supplier_payout_bs"`, `idempotencyKey = sha256("coco:supplier_payout_bs:" + orderAccountRef + ":0")`, `amountUsdBaseUnits: "80000000"`, `reference: "FP-PO1042-1"` — opaque, zero PII).
5. **Rail execution:**
   - **Pilot (`simulated`):** `SimulatedCocoRailAdapter` transitions `draft → quoted → simulated_settled` after explicit user confirmation, showing `MODO PILOTO · PAGO MÓVIL SIMULADO` and an indicative Bs preview explicitly labelled **"Tasa referencial de prueba — no vinculante"** (no invented market figure; rate comes from test fixture or `TBD`).
   - **Future post-GO (`live-mainnet`, behind licensed partner):** Invokes `requestPagoMovilPayout({ amountUsd, beneficiary, reference })` (using Coco's payout escrow for the USD→Bs leg only) and then `recordTransaction` with non-PII annotation `"Fiapact · Liquidación pedido PO-1042-1"`.
6. **Audit separation:** `/audit` continues verifying Solana escrow release independently. The supplier view displays the Coco payout receipt strictly as an **off-chain edge-rail receipt** linked to the Solana release signature.

### 6.2 Borrower Flow — Carmen (Merchant) & Yusmary (Entrepreneur)

> **Hard AML & Compliance Guardrail:** Borrowers **NEVER** receive Pact credit funds via `requestPagoMovilPayout`. Pact funds move strictly into Solana `order-vault` and out only to a KYB-verified supplier (`docs/compliance.md` §2 #3, #9, §11.2).

1. **Distribution surface (`/coco`):** Carmen opens Fiapact inside Coco on Android. She sees the same calm, jargon-free Venezuelan Spanish experience as `/borrower/*` (`Nivel 1 · Tope US$100`, catalog, active Pact status, checkout, daily close, restock kill switch).
2. **Customer QR sale (`/coco/checkout`, Rail A):**
   - Customer pays for SKU `FRS-IP13-SIL`. In future live Coco mode, customer USD payment can use `requiredFunds` auto-swap under the hood without exposing token/chain jargon to Carmen.
   - In the hackathon pilot: remains explicitly simulated on screen (`Pago simulado · datos de prueba`), mapping to Solana `repay_split` + `record_sku_sale`, plus a simulated `recordTransaction` activity preview (`"Fiapact · Venta y abono a tu Pact"`).
3. **Daily Close settlement (`/coco/daily-close`, Rail B):**
   - Carmen recorded daytime Pago Móvil / cash sales in Bs (`record_offchain_sale`). At Caracas business date (`yyyymmdd`) close, she owes `pending_funder_amount + pending_fee_amount` (e.g., `US$5.60` fixture test data).
   - She taps **"Cerrar el día con Coco"** (`kind: "borrower_daily_close"`).
   - **Pilot (`simulated`):** Creates a simulated `PaymentIntent`, shows `MODO PILOTO · SIMULADO`, and maps to Solana `daily_close`.
   - **Future post-GO (`live-mainnet`, behind licensed partner):** Charges Carmen's USD balance (with `requiredFunds` auto-swap if needed), annotates via `recordTransaction`, and triggers licensed-partner settlement onto Solana `daily_close`.
4. **Restock Reserve deposit (`/borrower/restock` or `/coco/restock`):** Strictly Carmen's own sales money (`Tu propio dinero de ventas; nunca dinero del fondeador`), simulated in pilot, never touching a funder's line.
5. **Andreína (`Individual`):** Remains **strictly screen-only** (`SOLO PANTALLA · HOJA DE RUTA — REQUIERE REVISIÓN LEGAL`) on `/coco` as well. Zero Coco intents, zero Solana actions.

### 6.3 Funder Flow — Luis (Optional Coco Entry Ramp; Desktop `/funder` Remains Primary)

1. **Hackathon primary path (unchanged):** Luis uses `/login` + `/funder` + `/pact/[pactId]` on desktop browser (Solana localnet/devnet `fundAndEscrow`). Judges never need Coco Wallet installed to verify the full Fiapact demo.
2. **Optional Coco USD entry ramp (simulated in pilot, post-GO roadmap):**
   - If Luis opens a named Pact card from Coco (`kind: "funder_funding_ramp"`), he reviews the exact SKU line, supplier KYB status, and custody rule (zero pool, zero yield/return language).
   - **Pilot (`simulated`):** Explicitly explains that Coco runs on Polygon while the pilot Pact custody runs on Solana devnet; marks the funding intent `simulated_settled` without moving real funds.
   - **Future post-GO (`live-mainnet`, behind licensed partner):** Luis's Polygon USD leg (optionally using `requiredFunds` auto-swap) settles to a licensed settlement partner, which funds the Solana `PactEscrow` via `fundAndEscrow` and records `recordTransaction` (`"Fiapact · Fondeo Pact #1042 — Distribuidora Aurora"`). `Pact` never leaves `Listed` until the Solana transaction confirms.

---

## 7. Data Model & `PaymentIntent` State Machine

### 7.1 Strict On-Chain vs. Off-Chain Boundary

| Storage Layer | What Lives There | Explicitly Forbidden |
| --- | --- | --- |
| **Solana Anchor Program (public, permanent)** | Existing PDAs only (`Pact`, `PurchaseOrder`, `OrderVault`, `SaleReceipt`, `DailyClose`, etc.) — **zero schema changes in MVP** | Phone numbers, cédulas, RIFs, bank/institution codes, Polygon `0x` addresses, Coco user IDs, Bs rates |
| **Off-Chain `PaymentIntent` Store (private, deletable)** | `intentId`, `idempotencyKey`, `kind`, `mode`, `simulated`, `state`, `amountUsdBaseUnits`, `solanaPdaRef`, `solanaTxSig`, `cocoRef`, `maskedBeneficiary`, `beneficiaryHash` (salted), `caracasDate`, `createdAtUnix`, `updatedAtUnix`, `errorCode` | Raw unmasked PII in logs, raw Coco auth tokens, private keys, seed phrases |
| **Browser Client State (ephemeral)** | In-flight form inputs cleared immediately on submit/unmount; masked display strings only | Persisting phone/cédula/RIF in `localStorage`, `sessionStorage`, URL query params, or analytics |

### 7.2 `PaymentIntent` TypeScript Contract (`apps/web/lib/rails/coco/types.ts`)

```ts
export type CocoRailMode = "off" | "simulated" | "bridge-readonly"; // "live-mainnet" unrepresentable in pilot build

export type CocoBridgeStatus = "available" | "no_bridge" | "disabled";

export type PaymentIntentKind =
  | "supplier_payout_bs"   // MVP primary: released Solana order -> Bs Pago Movil
  | "borrower_daily_close" // Rail B Caracas daily close settlement
  | "borrower_qr_sale"     // Rail A counter/QR sale split
  | "funder_funding_ramp"; // Optional named-Pact funding entry

export type PaymentIntentState =
  | "draft"
  | "quoted"
  | "awaiting_bridge_approval"
  | "submitted_to_coco"
  | "coco_escrowed"
  | "settled"
  | "simulated_settled"
  | "no_bridge_blocked"
  | "rejected_by_user"
  | "quote_expired"
  | "coco_escrow_refunded"
  | "failed_retryable"
  | "failed_terminal"
  | "reconciliation_mismatch";

export type MaskedBeneficiary = {
  /** Masked phone e.g. "0412-***-0000" (never raw phone in persisted UI view). */
  phoneMasked: string;
  /** Masked ID e.g. "J-0000****-0" (never raw cedula/RIF in persisted UI view). */
  documentMasked: string;
  /** 4-digit SUDEBAN entity code e.g. "0102" (use "institutionCode", not "bank"). */
  institutionCode: string;
  /** Salted SHA-256 hash of canonical beneficiary tuple for off-chain dedup only. */
  beneficiaryHashHex: string;
};

export type PaymentIntent = {
  intentId: string;
  /** sha256(rail + kind + solanaRef + legIndex) — prevents double payouts on retries. */
  idempotencyKey: string;
  kind: PaymentIntentKind;
  mode: CocoRailMode;
  /** Always true in pilot builds; UI must render a simulation badge whenever true. */
  simulated: boolean;
  state: PaymentIntentState;
  /** Integer USDC base units (6 decimals) as decimal string — never float math. */
  amountUsdBaseUnits: string;
  /** Indicative Bs minor units (2 decimals) or null when no quote is active. */
  indicativeBsMinorUnits: string | null;
  /** Explicit provenance: e.g. "fixture_indicative" | "coco_quote" | "unavailable". */
  fxQuoteSource: "fixture_indicative" | "coco_quote" | "unavailable";
  quoteExpiresAtUnix: number | null;
  /** Non-PII opaque reference passed to Coco (e.g. "FP-PO1042-1"). */
  opaqueReference: string;
  /** Authoritative Solana correlation (order PDA / pact PDA + tx signature). */
  solanaEntityRef: string;
  solanaTxSig: string | null;
  /** Edge-rail receipt ID returned by Coco (or "sim-coco-..." when simulated). */
  cocoPayoutRef: string | null;
  cocoAnnotationRef: string | null;
  beneficiary: MaskedBeneficiary | null;
  /** America/Caracas business date yyyymmdd (UTC-4, no DST). */
  caracasDate: string;
  createdAtUnix: number;
  updatedAtUnix: number;
  errorCode: CocoErrorCode | null;
};
```

### 7.3 State Machine Transitions

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> quoted: fetch_indicative_quote
  draft --> no_bridge_blocked: bridge == NO_BRIDGE (non-simulated)
  quoted --> quote_expired: now > quoteExpiresAtUnix
  quote_expired --> quoted: refresh_quote (new quote, same idempotencyKey)

  quoted --> simulated_settled: mode == simulated (explicit user confirm)
  quoted --> awaiting_bridge_approval: mode == live (post-GO only)

  awaiting_bridge_approval --> rejected_by_user: user cancels in Coco WebView
  awaiting_bridge_approval --> submitted_to_coco: Coco signs ERC-4337 userOp
  awaiting_bridge_approval --> failed_retryable: paymaster / transient RPC failure

  submitted_to_coco --> coco_escrowed: Coco locks USD in payout escrow
  submitted_to_coco --> reconciliation_mismatch: network drop / uncertain outcome

  coco_escrowed --> settled: Pago Movil confirmed + recordTransaction
  coco_escrowed --> coco_escrow_refunded: Pago Movil rejected / timeout (USD returned)
  coco_escrowed --> reconciliation_mismatch: status divergence vs Solana

  failed_retryable --> awaiting_bridge_approval: explicit retry (same idempotencyKey)
  reconciliation_mismatch --> settled: human officer reconciliation
  reconciliation_mismatch --> failed_terminal: human officer write-off / refund verified
```

**Critical safety rule on `NETWORK_UNCERTAIN`:** Once an intent enters `submitted_to_coco`, a dropped connection (common on Venezuelan mobile networks) **MUST NOT** automatically re-call `requestPagoMovilPayout`. The intent moves to `reconciliation_mismatch` and requires querying Coco status by `idempotencyKey` / `opaqueReference` (or human officer confirmation) before any new payout attempt.

---

## 8. Honest Copy in Venezuelan Spanish & `check-copy.mjs` Reconciliation

### 8.1 Repo-Specific Copy-Gate Collisions Caught in Static Audit

Inspecting `apps/web/scripts/check-copy.mjs` (lines 60–98) reveals **three exact lexical collisions** that naive Coco code will break:

| Term in Coco Docs | `check-copy.mjs` Rule Triggered | Required Resolution in `apps/web` |
| --- | --- | --- |
| `"Coco Wallet"`, `"wallet"`, `"billetera"`, `"transaction"`, `"transacción"`, `"tx"`, `"hash"`, `"on-chain"` | `BORROWER_JARGON` (blocks borrower surfaces) | In `/coco/*`, `/borrower/*`, and `lib/rails/coco/copy.ts`: write **`"Coco"`** or **`"tu cuenta en Coco"`** — never `"Coco Wallet"`, `"billetera"`, or `"transacción"`. Keep `@cocowallet/miniapp-sdk` imports and `recordTransaction` identifiers strictly inside `lib/rails/coco/bridge.ts` (outside borrower UI files). |
| `"banco"`, `"bank"` | `COMPLIANCE_WORDS` (global across `apps/web/app`, `components`, `lib`!) | For Venezuelan Pago Móvil routing codes, use **`"Entidad receptora"`** / **`"Código de entidad (4 dígitos)"`** in UI copy and **`institutionCode`** in TypeScript identifiers. Never write `"banco"` or `"bank"` inside `apps/web`. |
| `"USDT"` | `COMPLIANCE_WORDS` (global across `apps/web`; `docs/compliance.md` §11.5) | Pilot UI copy says **`"dólares digitales de prueba"`** only — never `"USDT"`. Any future Polygon token symbol mapping (`USDC`/`USDT`) stays out of UI strings and is gated behind post-GO compliance review. |
| Polygon `0x...` (42-char hex) | Can trip `BASE58` (`[1-9A-HJ-NP-Za-km-z]{32,44}`) on borrower surfaces | Never display ERC-4337 smart-account addresses or tx hashes on `/coco/*` or `/borrower/*`. |

### 8.2 Approved Venezuelan Spanish Copy Table (`lib/rails/coco/copy.ts`)

| Surface / State | Approved Copy (Plain Venezuelan Spanish) | Never Say |
| --- | --- | --- |
| Top pilot bar on `/coco/*` | `MODO PILOTO · PAGO MÓVIL SIMULADO · DATOS DE PRUEBA` | `PRODUCCIÓN`, `MAINNET`, `DINERO REAL` |
| Mandatory footer disclosure | `Los montos de esta pantalla son dólares digitales de prueba. No es dinero real. Personas y negocios ficticios del piloto.` | `Pago garantizado`, `dinero real` |
| `NO_BRIDGE` outside Coco WebView | `Estás viendo la vista previa fuera de Coco. En el piloto puedes probar el flujo en modo simulado; el cobro o envío real solo funciona dentro de la app de Coco cuando el equipo lo active.` | `Error NO_BRIDGE: ERC-4337 wallet provider missing` |
| Supplier payout CTA (after Solana release) | `Pasar liquidación a bolívares por Pago Móvil (simulado)` | `Retirar de la blockchain`, `transferir USDT al banco` |
| Supplier payout blocked (`OrderState !== Released`) | `Todavía no se puede pasar a bolívares: el dinero sigue en custodia del programa hasta que el comercio confirme la entrega.` | `Escrow PDA locked on Solana` |
| Pago Móvil beneficiary labels | `Teléfono Pago Móvil` · `Cédula o RIF` · `Código de entidad (4 dígitos)` | `Banco` · `Wallet destino` |
| Indicative Bs quote disclaimer | `Monto referencial en bolívares (solo demostración, no vinculante).` | `Tasa oficial garantizada` |
| Simulated payout receipt badge | `Simulado en piloto · No se movieron bolívares reales` | `Enviado` / `Pagado` without simulation label |
| Borrower daily-close CTA | `Cerrar el día desde Coco (simulado)` | `Ejecutar transacción on-chain` |
| Non-PII `recordTransaction` note (supplier) | `Fiapact · Liquidación pedido {poRef}` | Names, cédulas, phones, or `"rendimiento"` |
| Non-PII `recordTransaction` note (borrower close) | `Fiapact · Cierre del día {caracasDate}` | `"préstamo personal"`, `"crédito de consumo"` |
| Non-PII `recordTransaction` note (funder) | `Fiapact · Fondeo Pact {pactRef}` | `"inversión"`, `"rendimiento"`, `"interés garantizado"` |

---

## 9. Security & PII Constraints (Venezuelan Beneficiary Data)

| Field / Surface | Classification | Concrete Guardrails |
| --- | --- | --- |
| `beneficiary.phone` (Venezuelan mobile `04XX`) | **High PII** | Validate format (`^04\d{9}$` or E.164 `+58...`, exact allowed prefix set confirmed against Coco SDK `[TBD]`); mask immediately to `0412-***-0000` for display; **never** write to Solana, URL params, `localStorage`, `recordTransaction` notes, or logs. Pilot fixtures use obvious dummy values (`0412-000-0000`) labelled fictional. |
| `beneficiary.documentId` (`V`/`E`/`J`/`G` + digits) | **High PII** | Normalize uppercase + strip separators; mask to `J-0000****-0`; if off-chain correlation is needed, store `sha256(canonical_doc + offchain_salt)` only (`docs/data-model.md` §3). Never on Solana. |
| `beneficiary.institutionCode` (4-digit SUDEBAN code) | **Sensitive routing metadata** | Validate against 4-digit numeric format (`^\d{4}$`, authoritative entity list `[TBD from Coco SDK]`); keep off-chain only; label as `"Código de entidad"` (never `"banco"` in `apps/web`). |
| `reference` passed to `requestPagoMovilPayout` | **Opaque non-PII** | Strict regex `^FP-[A-Z0-9-]{4,24}$` (e.g., `FP-PO1042-1`). Reject if it contains spaces, phone patterns, or ID numbers. |
| `batchTransactions?` parameter | **High privilege / attack surface** | **Omitted (`undefined`) in MVP.** Never accept user-supplied `batchTransactions`. Post-GO use requires an explicit allowlist of audited contract/call targets inside the rail adapter. |
| Beneficiary hijacking (supplier payout) | **Financial theft risk** | In production, a supplier's Pago Móvil beneficiary must be bound to her KYB-verified profile and require compliance-officer re-approval to change. In pilot simulation, editable only inside the labelled demo fixture form. |
| Accidental Polygon mainnet / real-money execution | **Severity: Critical (`AGENTS.md` Rule 1)** | Triple lock: (1) `NEXT_PUBLIC_COCO_RAIL_MODE` defaults to `"simulated"`; (2) `"live-mainnet"` is not even a valid enum value in pilot builds; (3) no live `requestPagoMovilPayout` call path is wired before Rafael's explicit written GO. |
| Untrusted WebView bridge messages | **Spoofing risk** | Never listen to raw `window.addEventListener("message")` for payment confirmations. Use only the official `@cocowallet/miniapp-sdk` client once pinned and audited post-GO. |
| Secrets & `.env.example` | **Hard rule (`AGENTS.md` Rule 2)** | Any future Coco env vars (`NEXT_PUBLIC_COCO_RAIL_MODE=`, `COCO_MINIAPP_ID=`) stay **empty** in `.env.example`. Never commit OAuth tokens, MCP bearer tokens, or private keys. |

---

## 10. Error States & Deterministic Recovery

| Error Code | Trigger | State Transition | Plain Venezuelan Spanish Copy | Recovery / Retry Rule |
| --- | --- | --- | --- | --- |
| `NO_BRIDGE` | Page opened outside Coco WebView (desktop, browser, SSR, CI) | `draft → no_bridge_blocked` (or stay in `simulated`) | `Estás fuera de la app de Coco. Puedes revisar la demostración simulada aquí.` | Never crash; auto-offer simulated preview in pilot mode |
| `MAINNET_BLOCKED_IN_PILOT` | Config or call attempts live Polygon mainnet rail | Stays `draft` (blocked) | `Los pagos reales están apagados en este piloto. Solo funciona el modo simulado.` | Fail closed; requires Rafael's GO + release change |
| `SOLANA_NOT_RELEASED` | Supplier requests Bs payout before `OrderState::Released` | Stays `draft` (blocked) | `Este pedido todavía está en custodia del programa. Solo puedes pasarlo a bolívares cuando se libere.` | Wait for `confirm_delivery` / timeout / arbitration on Solana |
| `INVALID_BENEFICIARY` | Malformed phone, cédula/RIF, or 4-digit entity code | Stays `draft` | `Revisa los datos de Pago Móvil: teléfono (04XX), cédula o RIF y código de 4 dígitos.` | Fix input client-side; zero PII logged in error |
| `QUOTE_EXPIRED` | FX quote TTL elapsed before confirmation | `quoted → quote_expired` | `La referencia en bolívares venció. Actualízala antes de confirmar.` | Refresh quote reusing same `idempotencyKey` |
| `USER_REJECTED` | User declines signature/prompt in Coco WebView | `awaiting_bridge_approval → rejected_by_user` | `Cancelaste la operación en Coco. No se movió ningún monto.` | User may start a fresh attempt |
| `INSUFFICIENT_FUNDS_OR_SWAP_FAILED` | Insufficient USD balance or `requiredFunds` auto-swap failed | `awaiting_bridge_approval → failed_retryable` | `No hubo saldo suficiente en Coco para completar este pago.` | Top up balance in Coco, then retry with same `idempotencyKey` |
| `PAYMASTER_UNAVAILABLE` | Coco ERC-4337 paymaster temporarily down | `awaiting_bridge_approval → failed_retryable` | `Coco no pudo procesar la solicitud en este momento. Intenta de nuevo en unos minutos.` | Safe to retry (userOp not submitted) |
| `COCO_ESCROW_REFUNDED` | Pago Móvil bank network rejected or timed out; Coco refunded USD | `coco_escrowed → coco_escrow_refunded` | `El Pago Móvil no se completó y Coco devolvió el monto en dólares a tu cuenta.` | Verify beneficiary details before creating a new leg |
| `DUPLICATE_INTENT` | Same `(kind, solanaEntityRef, legIndex)` already `settled` or `submitted_to_coco` | No state change | `Este pedido ya tiene un envío en curso o completado. No se hará un cobro doble.` | Return existing intent status; block duplicate submit |
| `NETWORK_UNCERTAIN` | Mobile connection dropped after `submitted_to_coco` | `submitted_to_coco → reconciliation_mismatch` | `Se perdió la conexión mientras se enviaba. Estamos verificando el estado antes de reintentar.` | **NEVER auto-retry payout.** Reconcile by `opaqueReference` / officer check |

---

## 11. Test Strategy (Running Without Coco Credentials & Under `NO_BRIDGE`)

All four pre-GO test layers run locally and in CI with **zero Coco account, zero MCP auth, zero network calls, and zero real funds**:

1. **Layer 1 — Pure Domain & Security Unit Tests (`apps/web/lib/rails/coco/__tests__/*.test.ts`):**
   - `PaymentIntent` state machine: assert every valid transition succeeds and every illegal transition throws (e.g., `draft → settled`, `settled → submitted_to_coco`, `supplier_payout_bs` when `order.state !== "Released"`).
   - Idempotency: assert identical `(kind, solanaEntityRef, legIndex)` produces the exact same `idempotencyKey` and blocks duplicate execution (`DUPLICATE_INTENT`).
   - Beneficiary validation & PII scrubbing: test valid/invalid Venezuelan mobile prefixes (`0412/0414/0416/0424/0426`), cédula/RIF (`V/E/J/G`), 4-digit institution codes; assert serialized `PaymentIntent`, error messages, and `recordTransaction` notes **never** contain raw phone numbers or raw document IDs.
   - Integer money math: verify 6-decimal base-unit string handling (no floating-point rounding drift).
   - Fail-closed env config: pass `NEXT_PUBLIC_COCO_RAIL_MODE=live`, `mainnet`, `polygon`, or garbage and assert `readCocoConfig()` forces `"simulated"` and emits a warning.
2. **Layer 2 — `NO_BRIDGE` Contract Tests (Critical for Desktop, SSR & CI):**
   - Execute `detectCocoBridge()` in Node (SSR, no `window`) and simulated browser (`window` without Coco bridge) and assert `bridgeStatus === "no_bridge"` with **zero uncaught exceptions**.
   - Execute `BridgeReadonlyAdapter` against a stub returning `NO_BRIDGE` and assert payout calls return typed `{ ok: false, errorCode: "NO_BRIDGE" }` and never falsely report `"Enviado"` or `"Pagado"`.
   - Render `/coco/*` components under `NO_BRIDGE` and assert the plain-Spanish fallback banner + simulated pilot badge render cleanly.
3. **Layer 3 — Deterministic Mock WebView Bridge Tests:**
   - Inject a fake in-memory bridge conforming to the verified SDK surface (`requestPagoMovilPayout`, `recordTransaction`, `requiredFunds` swap) to exercise happy paths AND every error state (`USER_REJECTED`, `QUOTE_EXPIRED`, `COCO_ESCROW_REFUNDED`, `NETWORK_UNCERTAIN`, `INSUFFICIENT_FUNDS_OR_SWAP_FAILED`).
   - Verify `NETWORK_UNCERTAIN` moves the intent to `reconciliation_mismatch` and blocks automatic second invocation.
4. **Layer 4 — Static Copy & Repo Hygiene Gates:**
   - Extend `apps/web/scripts/check-copy.mjs` to scan `app/coco/**` and `lib/rails/coco/copy.ts` under **both** `BORROWER_JARGON` and `COMPLIANCE_WORDS` (enforcing zero `wallet`, `billetera`, `transaction`, `tx`, `hash`, `USDT`, `banco`, `bank`, `yield`, or address-like strings).
   - Run `pnpm --filter @fiapact/web typecheck`, `pnpm --filter @fiapact/web check:copy`, and `pnpm --filter @fiapact/web build`.
5. **Layer 5 — Post-GO Real WebView Verification (Blocked Until Rafael's GO):**
   - Only after Rafael authenticates Coco, pins `@cocowallet/miniapp-sdk`, and confirms whether a sandbox/testnet exists: verify rendering inside real Coco Wallet WebView on Android/iOS, confirm actual bridge handshake, and test non-value-moving calls first (`bridge-readonly`) before any payout testing.

---

## 12. Explicit Gates Requiring Rafael's Later GO

Nothing in the table below may be executed by any agent without Rafael's explicit GO (`AGENTS.md` §2):

| # | Gated Action | Why It Is Blocked | Prerequisite Before Requesting GO |
| --- | --- | --- | --- |
| G-1 | **Coco account login & MCP auth (`https://mcp.cocowallet.app/mcp`)** | Returns `401`; requires Rafael's personal/team Coco account | This spec approved |
| G-2 | **Coco connector install & `@cocowallet/miniapp-sdk` dependency pin** | External tool/dependency install (`AGENTS.md` Rule 6); SDK version & Next 16 compatibility unverified | G-1 completed + official SDK docs inspected |
| G-3 | **Confirm Coco sandbox/testnet vs. mainnet-only posture** | Public facts confirm ERC-4337 on Polygon **mainnet**; testnet support is `[unverified]` | G-1 completed |
| G-4 | **Public HTTPS deployment & Coco Mini App publication** | Public exposure + Coco account publication (`AGENTS.md` Rule 3) | Pre-GO test layers 1–4 green + G-2 verified |
| G-5 | **Any real-funds / Polygon mainnet execution (`requestPagoMovilPayout`, `requiredFunds`, paymaster)** | Hard-blocked by `AGENTS.md` Rule 1 & `docs/compliance.md` §2, §9 (requires licensed partner & legal review for real operations) | Explicit written product/legal decision outside hackathon pilot |
| G-6 | **KYC/KYB reuse from Coco (`identity.verified`)** | Coco terms unverified (`docs/onboarding-funder.md:145-146`) | G-1 + legal/terms check |
| G-7 | **`git push` / GitHub PR / Dev3Pack submission** | Hard-blocked by `AGENTS.md` Rule 3 | Separate explicit GO from Rafael |

---

## 13. Acceptance Criteria

This design is ready for implementation — and the pre-GO simulated slice is complete — only when **every** criterion below is observed:

- [ ] **Solana spine intact:** Zero changes to Solana escrow custody invariants; `/audit` still verifies all Solana events independently; `programs/fiapact` untouched for MVP.
- [ ] **Fail-closed mode:** `readCocoConfig()` defaults to `"simulated"`, rejects `"live"`/`"mainnet"` in pilot builds, and surfaces a visible warning if misconfigured.
- [ ] **`NO_BRIDGE` resilience:** Opening `/coco/*` in SSR, desktop Chrome/Safari, or CI produces zero runtime crashes, reports `bridgeStatus = "no_bridge"`, and shows honest Spanish fallback copy.
- [ ] **Purpose-bound AML boundary enforced:** `supplier_payout_bs` fails closed (`SOLANA_NOT_RELEASED`) unless Solana `OrderState === "Released"`; no borrower credit cash-out path exists anywhere in types or UI.
- [ ] **Idempotency & uncertain-network safety:** Duplicate payout submission returns `DUPLICATE_INTENT`; `NETWORK_UNCERTAIN` transitions to `reconciliation_mismatch` and blocks blind retry.
- [ ] **Zero PII leaks:** Unit tests prove raw phone numbers, cédulas, and RIFs never appear in Solana payloads, URLs, logs, `recordTransaction` notes, or persisted UI state.
- [ ] **Copy gate passes (`0` failures):** `node apps/web/scripts/check-copy.mjs` scans `app/coco/**` and `lib/rails/coco/copy.ts` and exits `0` (zero `wallet`, `billetera`, `USDT`, `banco`, `bank`, `tx`, `hash`, or address tokens; all pilot disclaimers present).
- [ ] **Build & tests green:** `typecheck`, unit tests (Layers 1–3), `check:copy`, and `next build` succeed with zero Coco credentials and zero network access.
- [ ] **No unauthorized external actions:** No Coco login, no MCP auth, no `@cocowallet/miniapp-sdk` install, no deployment, no `git push`.

---

## 14. Small Work-Unit Implementation Order (Pre-GO Slices)

Follow `work-unit-commits`: each slice is independently reviewable, <400 changed lines, and ships with its own tests and copy checks. **Stop after WU-C4** until Rafael grants G-1 / G-2.

1. **WU-C1 — Rail domain model, config & state machine (`apps/web/lib/rails/coco/`):**
   - Add `types.ts`, `config.ts` (fail-closed `readCocoConfig`), `beneficiary.ts` (Venezuelan Pago Móvil validator + masker + salted hash), `intents.ts` (state machine + idempotency key), and Layer-1 unit tests.
2. **WU-C2 — Bridge detector, `CocoRailAdapter`, `SimulatedCocoRailAdapter` & `NO_BRIDGE` tests:**
   - Add `bridge.ts` (SSR-safe `NO_BRIDGE` detector, zero SDK package dependency yet), `adapter.ts`, `simulated-adapter.ts`, `copy.ts`, and Layer-2/Layer-3 unit tests (`NO_BRIDGE`, `SOLANA_NOT_RELEASED`, `NETWORK_UNCERTAIN`, `DUPLICATE_INTENT`).
3. **WU-C3 — Copy-gate extension & `/coco` mobile WebView shell (`apps/web/app/coco/`):**
   - Extend `apps/web/scripts/check-copy.mjs` to cover `app/coco/**` and `lib/rails/coco/copy.ts`.
   - Add `app/coco/layout.tsx` (`MODO PILOTO · PAGO MÓVIL SIMULADO · DATOS DE PRUEBA`), `/coco` home, and `NO_BRIDGE` preview banner reusing `ChainAdapter` and `borrower-copy.ts`.
4. **WU-C4 — Simulated supplier Bs payout & borrower daily-close Coco panels:**
   - Add `/coco/supplier-payout` (and optional simulated Coco panel on `/supplier` gated on `OrderState::Released`) + `/coco/daily-close` + `/coco/checkout` reusing existing components, with unmistakable `Simulado en piloto` receipts and `recordTransaction` non-PII preview.
   - Verify `typecheck`, unit tests, `check:copy`, and `next build`.
5. **STOP — Await Rafael's explicit GO (G-1 → G-5):**
   - Only after Rafael authenticates Coco (`https://mcp.cocowallet.app/mcp`), reviews SDK/Next compatibility, and approves dependency pin: wire `@cocowallet/miniapp-sdk` behind `BridgeReadonlyAdapter` first (read-only WebView check), verify on device, and evaluate whether `apps/coco` extraction is needed.
