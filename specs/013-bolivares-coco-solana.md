# Spec 013: Bolívares at the Edges via Coco, Digital Dollars on Solana

**Status:** Design & research only — **binding direction from Rafael** (replaces customer-side Coco flow in `specs/008` Amendment 1). No product code or devnet touched.
**Personas:** **Carmen** (shop), **Distribuidora Aurora** (supplier), and **Luis** (funder) are **fictional pilot personas with test data** (`AGENTS.md` Rule 5). Devnet / localnet test USDC only; zero real money.

> **Core rule (lead with the answer):** Inside Fiapact, **everything is digital dollars (USDC) on Solana** — funding, delivery escrow, release, and repayment. **Bolívares (Bs) appear only at the two edges** through **Coco** as on/off-ramp, while **Carmen's customers use ordinary Pago Móvil in Bs** with zero Coco or crypto friction. Cross-chain movement between Coco (**Polygon / Base**) and **Solana** requires a **bridge or licensed settlement partner**.

---

## 1. End-to-End Flow: Where Bs vs. Digital Dollars Live

```mermaid
flowchart LR
  subgraph EDGE1["Edge 1 — Ordinary Bs Sale (No Coco)"]
    CUST["Customer"] -->|"Bs · ordinary Pago Movil"| CARMEN_BS["Carmen local Bs account"]
    CARMEN_BS -.->|"Declare sale (no token move)"| REC["Solana: record_offchain_sale"]
  end

  subgraph EDGE2["Edge 2 — Bs -> USD On-Ramp + Bridge"]
    CARMEN_BS -->|"Pact share in Bs"| COCO_IN["Coco · Bs -> USD on-ramp (Polygon/Base)"]
    COCO_IN -->|"USD (EVM -> Solana)"| BRIDGE_IN["Bridge / Licensed Partner"]
  end

  subgraph SOLANA["Fiapact Spine — Solana (100% Digital Dollars · Test USDC)"]
    FUNDER["Luis (Funder)"] -->|"fund_pact + escrow_order"| ESCROW["Order Vault Escrow"]
    ESCROW -->|"confirm_delivery -> EscrowReleased"| AURORA_USD["Aurora Solana ATA (USD)"]
    BRIDGE_IN -->|"daily_close (USD)"| REPAY["Pact Repayment -> Luis + Fee"]
    REC -.->|"reserves obligation"| REPAY
  end

  subgraph EDGE3["Edge 3 — USD -> Bs Off-Ramp (Optional)"]
    AURORA_USD -->|"USD (Solana -> EVM)"| BRIDGE_OUT["Bridge / Licensed Partner"]
    BRIDGE_OUT -->|"USD -> Bs payout (Q-1 unverified)"| COCO_OUT["Coco · requestPagoMovilPayout"]
    COCO_OUT -->|"Bs · Pago Movil"| AURORA_BS["Aurora local Bs account"]
  end
```

---

## 2. Plain-Spanish Judge Explanation (5 Lines · ~20 Seconds)

1. Dentro de Fiapact todo corre en **dólares digitales en Solana**: el fondeo, la custodia hasta la entrega y el repago del Pact.
2. Los clientes de Carmen pagan normal en **bolívares por Pago Móvil**, sin usar Coco ni saber nada de cripto.
3. Al cierre del día, Carmen pasa solo la cuota del Pact en bolívares por **Coco** (Bs → dólares digitales) y un socio licenciado o puente liquida ese cierre en Solana.
4. Cuando Carmen confirma la mercancía, Solana libera los dólares a Distribuidora Aurora; si Aurora prefiere bolívares, **Coco** los convierte y le paga por Pago Móvil.
5. Así el crédito nunca se devalúa ni se vuelve efectivo libre, y los bolívares viven solo en las dos puertas de entrada y salida.

---

## 3. Honest Status per Bolívar Edge

| Edge | Currency & Rail | Built Today (Pilot) | Needs Coco Answer | Needs Bridge / Licensed Partner |
| --- | --- | --- | --- | --- |
| **1. Customer → Carmen** | **Bs** via ordinary Pago Móvil (no Coco) | **Live on Solana localnet/devnet:** Carmen books sale via `record_offchain_sale` (`PagoMovil`); reserves Pact share on chain (`docs/architecture.md` §4.9). | **None** — customer never touches Coco. | **None** for customer checkout; standard Venezuelan Pago Móvil rail. |
| **2. Carmen → Solana `daily_close`** | **Bs → USD** (Coco on-ramp) → **Solana USD** | **Simulated rail + live Solana `daily_close`:** `daily_close` settles exact reserved test USDC on Solana (`apps/web/app/borrower/daily-close`). Coco Bs→USD leg is **simulated only**. | **Yes (Q-1 below):** Consumer app advertises Bs→USD top-up via Pago Móvil/C2P, but `@cocowallet/miniapp-sdk` documents only USD→Bs (`requestPagoMovilPayout`). Programmatic Bs→USD API is **`no verificado`**. | **Yes:** Coco runs on **Polygon (`137`) / Base (`8453`)**, not Solana (`specs/008`). Moving USD from Coco EVM to Solana `daily_close` requires a bridge or licensed partner (`docs/compliance.md` §9). |
| **3. Solana `EscrowReleased` → Aurora** | **Solana USD** → **USD → Bs** (Coco off-ramp) | **Live Solana release; Coco payout `BLOCKED / UNVERIFIED`:** `confirm_delivery` releases test USDC to Aurora's Solana ATA (`specs/004`). Bs off-ramp shown only as disabled/blocked card (`specs/008` §4.3). | **Yes (Q-2, Q-3 below):** `requestPagoMovilPayout` matches USD→Bs, but is documented for end-user checkout (not business payout, `specs/008` Q-1) and returns only `status: "processing"` with no finality webhook (Q-2). | **Yes:** Requires Solana → Coco EVM settlement plus a licensed Venezuelan ramp/payout partner for real funds (`docs/compliance.md` §9). |

---

## 4. Virtual Card Research & Supplier-Locked Card Option

### 4.1 Does Coco Wallet (Venezuela) offer virtual cards?
- **No public confirmation — `no verificado` for card issuance.** Coco Wallet's official site (`cocowallet.app`) advertises US/EU *virtual receiving accounts* (ACH/SEPA), stablecoin networks (**USDC on Base**, **USDC/USDT on Polygon**), and Pago Móvil — **not** Visa/Mastercard payment cards.
- Independent tracker `billeteras.io` explicitly records **"No emite tarjeta virtual ni física para gastar el saldo"** (it accepts external card *top-ups* via third-party ramps, which is not card issuance).
- Programmable or merchant-locked virtual card APIs on Coco are **`no verificado`**.

### 4.2 Design Option: Supplier-Locked Virtual Card
- **Concept:** Issue a single-use virtual card per Pact locked strictly to the KYB-verified supplier's merchant ID (MID), exact Pact amount, and short expiry — so Carmen pays the supplier at checkout without ever holding spendable cash.
- **Feasibility:** Technically feasible via a card-issuing processor with real-time authorization webhooks (decline any MID ≠ Pact supplier), **not** via Coco today.
- **Issuer & licensing needs:** Requires a licensed BIN sponsor, Visa/Mastercard program approval, card-network KYB/KYC underwriting, and local regulatory review (`docs/compliance.md` §9 — Fiapact cannot issue cards or lend pooled funds without a licensed partner).
- **AML implications (`docs/compliance.md` §2, §11.2):** Preserves the purpose-bound rule (*credit never reaches the borrower as cash*), **but** shifts enforcement from auditable Solana PDA custody (`order-vault`) to an off-chain card-processor webhook, adds chargeback/collusion risk, and triggers card-network AML & Travel Rule duties (`[unverified]` locally).
- **Hackathon scope:** **Out of MVP code** (`specs/004` §2 explicitly cuts virtual cards). If shown in the deck/UI, limit to a static roadmap screen labelled **`Piloto · Hoja de ruta`** with zero competitor names in UI copy.

### 4.3 Fuentes
- Coco Wallet official site (networks: USDC Base, USDC/USDT Polygon; Pago Móvil; virtual receiving accounts): https://cocowallet.app/
- Coco Wallet Bs → USD top-up page (consumer app on-ramp): https://cocowallet.app/recargar-coco-wallet-con-bolivares
- Coco Wallet USD → Bs Pago Móvil payout page: https://cocowallet.app/enviar-bolivares-venezuela
- Google Play official listing (`com.cocomercado.cocowallet`): https://play.google.com/store/apps/details?id=com.cocomercado.cocowallet
- Billeteras.io profile (*"No emite tarjeta virtual ni física"*, Pago Móvil & C2P Bs top-up): https://billeteras.io/billeteras/coco-wallet
- Y Combinator company directory: https://www.ycombinator.com/companies/coco-wallet
- Internal authorities: `specs/008-coco-payment-rail.md` (Amendment 1), `docs/architecture.md`, `docs/compliance.md`, `specs/004-demo-experience.md`.

---

## 5. Questions to Send to Coco (Max 4)

1. **Bs → USD on-ramp API (Edge 2):** Does Coco offer an API, SDK method, or hosted flow so Carmen can convert Bs (Pago Móvil / C2P) into USD programmatically?
2. **Business USD → Bs payout (Edge 3 / `specs/008` Q-1):** Do you have a platform/business payout API to pay Bs to a KYB supplier, or is `requestPagoMovilPayout` strictly end-user checkout?
3. **Finality, sandbox & Solana support (`specs/008` Q-2/Q-3/Q-5):** Do you provide a payout finality webhook/status endpoint, a non-real-money sandbox, and any Solana settlement path beyond Polygon/Base?
4. **Virtual cards:** Does Coco issue (or plan to issue) Visa/Mastercard virtual cards with per-merchant authorization locks?
