# Spec 003: supplier catalog, delivery escrow and the restock agent (v5)

Status: **design spec, not implemented.** Written 2026-11-27, 9:45 PM Caracas
(UTC-4), from Rafael's direction at 9:41 PM and his confirmation at 9:42 PM:
*build it exactly as described, developed in depth.* Nothing in this spec is in
the Rust program, the SDK, the tests or the apps yet. The program deployed on
devnet (`2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G`) is the **v3 merchant
build**; v4/v4.1 (spec 002) and v5 (this spec) are designs on top of it.

Same authorized scope as specs 001 and 002: source edits, docs edits and local
commits. Still forbidden without a separate explicit GO from Rafael: push,
creating a new remote, `anchor deploy` / program upgrade, submission, keygen,
mainnet, real money. No PII on chain or in the repo, no key material in any file,
no invented figures (every number is a source, a **design value (TBD)** or a
**fixture value (test data)**, and says which).

---

## 1. Why: Rafael's model, in his words

> *"Yo pido plata porque quiero comprar unos forros de teléfono que voy a vender y
> a obtener N ganancia, pero negocio A puede poner esos forros en una plataforma
> donde el dinero que me prestan tiene trazabilidad, entonces quien me lo presta
> sabe que, efectivamente, lo gasté en lo que dije que lo iba a gastar, y el
> dinero tendría, como en Binance, una custodia donde hasta que no se entreguen
> los forros [...] y [se] confirme que la mercancía llegó bien y es la deseada, no
> se libera el dinero. Además, agentizar esa parte de tal modo que un agente pueda
> mover USDT de forma autónoma para reponer mercancía basado en lo que SÍ se
> vende."*

Four product rules come out of that, and this spec is built around them:

1. **The Pact is tied to one concrete purchase from another business listed on
   Fiapact.** The borrower does not ask for "money"; she asks for *40 phone cases
   from supplier A at the listed price*. The SKU, quantity, unit price and supplier
   are fixed before any funder sees the Pact.
2. **Full traceability for the funder.** Every unit of the funder's money can be
   followed on chain, per SKU: funder → Pact vault → order escrow → supplier. The
   funder never has to trust a receipt photo; the explorer shows where it went.
3. **Custody released only on the borrower's confirmation** (Binance P2P style
   escrow). The money leaves the funder, but the supplier receives it only after
   the borrower confirms that the goods arrived and are what was ordered. If the
   supplier never ships, the money goes back. If there is a dispute, a neutral
   arbiter decides. Timeouts protect both sides.
4. **An agent restocks on what actually sells.** An off-chain agent may move
   stablecoins **on its own** to reorder goods, but only inside a spending policy
   the program enforces: allowed suppliers and SKUs, caps per order and per day,
   never above the borrower's level limit, never more units than were really sold,
   only into an order escrow, never to an arbitrary address, with a kill switch
   the borrower and the compliance officer can pull at any time.

What this replaces: in v3/v4 `pay_supplier` / `pay_payee` sends the Pact amount
to the payee **immediately** after funding. For catalog Pacts that instruction is
disabled; money reaches the supplier only through the order escrow below.
Off-catalog Pacts (Andreína's school quote, an invoice from a supplier who is not
listed) keep working as in spec 002.

### 1.1 Stablecoin: USDT vs USDC (decision for Rafael)

Rafael said USDT. The program is mint-agnostic: `Config.mint` decides which SPL
token every vault uses, checked with `transfer_checked` on every leg. The current
devnet build uses Circle's **devnet USDC** test mint
(`4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`). Tether does not publish a
devnet USDT mint that we have verified **[unverified — TBD]**, so the honest
options are:

- **(a) Recommended for the hackathon:** keep devnet USDC (already wired, already
  in the faucet flow), and say in copy "dólares digitales de prueba". USDT is a
  one-field config change in production (mainnet USDT is an SPL token).
- **(b)** Create our own test mint labelled "USDT (test)" on devnet. Works, but
  it is a mint we control, and a judge may read it as a fake asset. It must be
  labelled on every screen.

The rest of this spec says "stablecoin" or "USDC (devnet)" and is identical for
either choice.

---

## 2. Names and glossary

- **Supplier catalog** (*catálogo de proveedores*): the new list of goods that
  verified suppliers sell through Fiapact. Not to be confused with the existing
  **funder marketplace** (the list of Pacts a funder can fund, `apps/web/marketplace`).
- **Listing**: one SKU offered by one supplier (price per unit, quantity
  available, unit, lead time).
- **Purchase order (PO)**: one order of 1–4 listing lines from one supplier, with
  its own escrow vault. A catalog Pact has exactly one PO. A restock agent order
  is a PO with no Pact (funded from the borrower's restock reserve).
- **Order escrow** (*custodia*): the program-owned token account
  `["order-vault", po]`. Only the program can move it, and only to the supplier
  (release) or back to the source (refund).
- **Arbiter**: who resolves a dispute. Pilot: `Config.compliance_authority`
  (a human officer). Roadmap: a panel or a licensed partner.
- **Restock agent** (*agente de reposición*): an off-chain service
  (`services/restock-agent`) holding a **delegate key** that can sign exactly one
  instruction, `agent_place_order`, within a `RestockPolicy`.

Naming of existing code: if Rafael keeps option B of spec 002 (no renames), read
`borrower` = `merchant` (`MerchantProfile`), `payee` = `supplier` (the Pact
field), `IncomeReceipt` = `SaleReceipt`, `IncomeClose` = `DailyClose`. Spec 003
adds new accounts and instructions only, so it applies on top of either option.

---

## 3. Actors and journeys

All people and businesses below are **fictional personas with test data**.
Fixture values (prices, quantities) are illustrative test data, not market prices.

### 3.1 Cast

| Actor | Persona | Role in the demo |
| --- | --- | --- |
| Borrower, `Merchant` | **Carmen**, bodega owner who also sells phone accessories | Rafael's example: buys phone cases (*forros*) to resell |
| Borrower, `Entrepreneur` | **Yusmary**, sells cakes on Instagram | Buys ingredients and cake boxes; the agent restocks boxes |
| Borrower, `Individual` | **Andreína**, administrative assistant paid every quincena | One productive purchase (the accounting course, or a work tool) from a listed provider; no restock agent |
| Supplier | **Distribuidora Aurora** (fictional) | Wholesaler of phone accessories; lists the cases |
| Supplier | **Empaques del Valle** (fictional) | Packaging and baking supplies for Yusmary |
| Supplier (service) | **Instituto Cardón** (fictional) | Lists the course seat Andreína already has a quote for |
| Funder | **Luis** (fictional, verified funder) | Funds Carmen's Pact and follows every dollar |
| Compliance officer / arbiter | **Oficial de cumplimiento** (fictional role) | Attests KYC/KYB, confirms terms, resolves disputes, can pause agents |
| Restock agent | `services/restock-agent` | Watches verified sales, reorders within policy |

### 3.2 Journey: the supplier (Distribuidora Aurora)

1. **Onboarding (KYB).** Aurora signs up in `apps/supplier` (new, small app or a
   section of `apps/web`). Off chain: business ID (RIF), legal representative,
   bank/settlement wallet, sanctions + PEP screening of the company and its
   representative, wallet risk screening. On chain the compliance authority calls
   `register_supplier` with **only**: owner wallet, `verification_hash` (salted
   hash of the KYB file), `kyb_attested = true`, `screening_hash`, `category`
   (append-only enum), `expires_at`. No name, no RIF, no address on chain.
2. **Catalog.** Aurora creates listings with `create_listing`: `sku_code`
   (short public code, e.g. `FRS-IP13-SIL`), `title_hash` (hash of the off-chain
   title/photo/description), `unit_price` (stablecoin base units), `qty_available`,
   `unit` (append-only enum: `Unit`, `Pack`, `Kg`, `Box`, `Seat`, `Hour`),
   `lead_time_hours`, `min_order_qty`. The human-readable title and photo live
   off chain and are shown next to the hash, so anyone can check the on-chain
   listing matches what the borrower saw.
3. **Receives an order.** Aurora sees a PO "**Pagado y en custodia**" (escrowed):
   the money is visible in the order vault on the explorer, so Aurora knows it is
   real before shipping. This is the supplier's reason to join: *guaranteed
   payment on delivery, no chasing debts*.
4. **Ships.** `mark_shipped` with an optional `shipment_hash` (hash of the
   delivery note / courier guide / photo), before `ship_by`.
5. **Gets paid** when Carmen confirms, or automatically after the confirmation
   window if Carmen stays silent and opens no dispute.
6. **Can cancel** before shipping (out of stock): full refund to the source, a
   `cancellations` counter goes up on its profile.
7. **Reputation.** `SupplierProfile` counters: `orders_released`,
   `orders_refunded_not_shipped`, `disputes_opened_against`, `disputes_lost`,
   `cancellations`. The officer can freeze a supplier (`set_supplier_status`);
   a frozen supplier cannot receive new orders, but open escrows still resolve.

### 3.3 Journey: the borrower (Carmen, Rafael's example)

1. Carmen is already a verified borrower at level 1 (limit US$100, design value,
   spec 002 §7.2).
2. In the borrower app she opens **"Comprar para vender"** (catalog), filters by
   category, and picks Aurora's silicone cases. Fixture: 40 units × US$2.00 =
   US$80.00, within her level-1 limit.
3. The app shows the plain proposal: *"Te pagamos los 40 forros directo a
   Distribuidora Aurora. El dinero queda en custodia hasta que tú confirmes que
   llegaron bien. Lo devuelves con un % de cada venta."* No wallet or blockchain
   words in the borrower UI.
4. The app creates the Pact (`create_pact` with `purpose_kind = CatalogOrder`,
   `payee = Aurora`, `amount = 80 USDC`) **and** the PO in `Draft`
   (`create_order`, one line: listing, qty 40, unit price copied from the
   listing). `purpose_hash` = hash of the PO lines, so the Pact and the order are
   cryptographically the same promise. Listing quantity is reserved.
5. The officer confirms terms (`confirm_terms`, the human in the loop), the Pact
   appears in the funder marketplace **with its SKU lines**.
6. Luis funds. The SDK bundles `fund_pact` + `escrow_order` in one transaction:
   funder → Pact vault → order vault. Carmen sees *"Tu pedido está pagado y en
   custodia. Aurora tiene hasta el [fecha] para enviarlo."*
7. Aurora ships. Carmen gets a notice: *"Aurora dice que envió tu pedido.
   Revísalo cuando llegue."*
8. Carmen receives the box, checks the 40 cases, and taps **"Llegó bien, es lo
   que pedí"** (`confirm_delivery`, optional photo → `evidence_hash`). The
   program releases the escrow to Aurora in the same instruction and adds 40 units
   to Carmen's `InventoryPosition` for that listing.
9. Or she taps **"Hay un problema"** (`open_dispute`): wrong model, fewer units,
   damaged. Funds stay frozen in custody until the arbiter decides.
10. She sells. Every QR sale splits as in v3/v4 (a % repays the Pact). When the
    sale is of a tracked SKU, the sale also records the SKU and quantity
    (`record_sku_sale`), which lowers `on_hand` and raises `sold_since_restock`.
11. When the Pact is repaid on time **and** its order was released on her
    confirmation, `evaluate_pact` raises her level (more limit next time).

### 3.4 Journey: the funder (Luis)

1. Logs in with email (Pollar or the labelled demo login), KYC/AML passed.
2. In the funder marketplace a catalog Pact shows: borrower kind and level,
   supplier (KYB-verified badge, its public counters), **SKU lines** (code, qty,
   unit price, total), the hash of the listing and a link to the listing account
   on the explorer.
3. Funds the Pact. From then on, the Pact detail page shows the **money trail**:

   | Step | From → to | Amount | Signature |
   | --- | --- | --- | --- |
   | Funded | Luis → Pact vault | 80.00 | explorer link |
   | In custody | Pact vault → order vault | 80.00 | explorer link |
   | Shipped | (no money) shipment hash | — | explorer link |
   | Released | order vault → Aurora | 80.00 | explorer link |
   | Repayment 1..n | Carmen's sales → Luis | per split | explorer links |

   and the **per-SKU view**: `FRS-IP13-SIL`, 40 ordered, 40 confirmed delivered,
   N sold so far (verified QR sales vs declared Pago Móvil/cash), repaid so far.
4. If the supplier never ships, Luis sees `OrderRefunded (NotShipped)` and the
   money returns to him; the Pact closes as `Cancelled` and Carmen's level is not
   affected.
5. If there is a dispute, Luis sees `DisputeOpened` and later `DisputeResolved`
   with the outcome; any refunded part returns to him and reduces what Carmen
   owes.

### 3.5 Journey: the restock agent (Carmen and Yusmary)

1. **The borrower turns it on.** In the app: *"Reponer solo lo que vendo"*. She
   picks the supplier and SKU, a reorder point (e.g. fixture: reorder when 10
   cases are left), a max per order, a max per day, and how much of each sale
   goes to her restock reserve. She signs `set_restock_policy` (the app signs
   for her, no wallet words). The program checks the caps against her level
   limit.
2. **Money for restocking** comes from her **own** sales, not from the funder:
   her share of each sale (or an explicit deposit) goes to her restock reserve
   vault `["restock-vault", borrower]` (`fund_restock_reserve`). This keeps the
   agent away from third-party funds in the MVP. Roadmap: a funder-approved
   revolving line (§11.6).
3. **The agent watches verified sales** (decoded `SkuSold` events and
   `InventoryPosition` accounts). When `on_hand <= reorder_point` for a policy
   line, it computes `qty = min(sold_since_restock, line.max_qty, …)`, rounds to
   the supplier's `min_order_qty`, prices it from the listing, and sends
   **`agent_place_order`**. The program re-checks every rule and moves the
   stablecoin from the restock reserve straight into a new order escrow. No
   human click, no address chosen by the agent.
4. **The supplier ships, the borrower confirms.** The agent **cannot** confirm
   delivery or resolve disputes. A human (the borrower) confirms that the goods
   arrived and are right; only then is the supplier paid. This is what keeps the
   agent autonomous on spending but never on accepting goods.
5. **Kill switches**: the borrower (`revoke_restock_policy`), the officer
   (`revoke_restock_policy` or `set_supplier_status`), and the platform
   (`set_agents_paused` — every agent stops at once). Every agent action emits an
   event that the audit page shows with the label "agente".
6. **Explains itself.** For every order the agent writes one plain sentence
   (*"Vendiste 30 forros desde el último pedido; quedan 10; pedí 30 a Aurora por
   US$60, dentro de tu tope diario"*). The sentence is generated from the same
   numbers the program checked; an optional LLM may rephrase it but never changes
   a number (spec 002 / AGENTS rule: the model proposes and explains; the program
   decides).

### 3.6 Journey: the compliance officer / arbiter

- Attests borrowers (KYC/KYB), funders (KYC/AML) and now suppliers (KYB).
- Confirms terms of every Pact (`confirm_terms`).
- Resolves disputes (`resolve_dispute`) with a reason code and an evidence hash.
- Freezes suppliers, revokes a borrower's agent policy, or pauses all agents.
- Cannot move escrow anywhere except the two legal exits (supplier or source).

---

## 4. Money path and traceability

```mermaid
flowchart LR
  F["Funder\n(verified)"] -- fund_pact --> PV["Pact vault\n[pact-vault, pact]"]
  PV -- escrow_order --> OV["Order escrow\n[order-vault, po]"]
  OV -- "confirm_delivery\nor auto-release\nor dispute award" --> S["Supplier\n(KYB-verified)"]
  OV -- "not shipped / cancelled\nor dispute award" --> PV
  PV -- "refund leg" --> F
  SALES["Borrower's sales\n(QR = verified,\nPago Móvil / cash = declared)"] -- "repay_split / income_close" --> F
  SALES -- "borrower share x reserve_bps" --> RV["Restock reserve\n[restock-vault, borrower]"]
  AG["Restock agent\n(delegate key)"] -. "agent_place_order\n(policy-checked)" .-> RV
  RV -- "agent_place_order" --> OV2["New order escrow"]
  OV2 -- "borrower confirms" --> S
```

**Invariants the program enforces (tests must prove each one):**

1. An order vault can only pay out to `po.supplier_settlement` (the supplier's
   ATA for `Config.mint`) or back to `po.source_vault` (the Pact vault or the
   restock reserve it came from). There is no third destination in any
   instruction.
2. `escrow_order` moves exactly `po.total` and only when the Pact is `Funded`
   and `pact.amount == po.total`.
3. `confirm_delivery` is signed by `po.borrower` only. Not the agent, not the
   supplier, not the officer.
4. The restock reserve can only go to an order escrow (`agent_place_order`) or
   back to the borrower's own ATA (`withdraw_reserve`, borrower-signed). The
   agent can sign neither `withdraw_reserve` nor anything else.
5. For a `CatalogOrder` Pact, `pay_payee` / `pay_supplier` fails with
   `UseOrderEscrow`.
6. Every transfer uses `transfer_checked` with `Config.mint`.

---

## 5. Accounts (new; append-only enums)

Sizes via `InitSpace`. No PII in any field.

### 5.1 `Config` additions

| Field | Type | Meaning |
| --- | --- | --- |
| `ship_window_secs` | `i64` | default time a supplier has to ship after escrow. **Design value TBD** (proposal 72 h); demo uses a short fixture (e.g. 120 s on localnet) to show the timeout live |
| `confirm_window_secs` | `i64` | time the borrower has to confirm or dispute after `mark_shipped`. **TBD** (proposal 48 h) |
| `dispute_window_secs` | `i64` | time after `mark_shipped` in which a dispute may be opened (= confirm window in the MVP) |
| `agents_paused` | `bool` | global kill switch for every restock agent |
| `max_order_lines` | `u8` | 4 in the MVP |

If adding fields to the deployed `Config` is a layout break, put them in a new
`MarketConfig` PDA `["market-config"]` created by `initialize_market` (platform
authority). **Recommended**, because it leaves the v3 `Config` untouched.

### 5.2 `SupplierProfile` — `["supplier", owner]`

| Field | Type | Note |
| --- | --- | --- |
| `owner` | `Pubkey` | supplier's signing wallet |
| `settlement` | `Pubkey` | supplier's ATA for `Config.mint`; the only release destination |
| `attestor` | `Pubkey` | compliance authority that attested |
| `verification_hash` | `[u8; 32]` | salted hash of the KYB file |
| `screening_hash` | `[u8; 32]` | hash of the sanctions/PEP/wallet screening record |
| `kyb_attested` | `bool` | flag only |
| `category` | `SupplierCategory` | `Accessories`, `Groceries`, `Packaging`, `Ingredients`, `Tools`, `Education`, `Parts`, `Other` |
| `status` | `SupplierStatus` | `Active`, `Frozen`, `Offboarded` |
| `orders_released` | `u32` | |
| `orders_refunded_not_shipped` | `u32` | |
| `cancellations` | `u32` | |
| `disputes_against` | `u32` | |
| `disputes_lost` | `u32` | |
| `listing_count` | `u16` | used as the listing seed index |
| `expires_at` | `i64` | KYB expiry |
| `bump` | `u8` | |

### 5.3 `Listing` — `["listing", supplier, listing_index]`

| Field | Type | Note |
| --- | --- | --- |
| `supplier` | `Pubkey` | `SupplierProfile` |
| `sku_code` | `[u8; 16]` | short public code, ASCII, no PII |
| `title_hash` | `[u8; 32]` | hash of off-chain title + photo + description |
| `unit` | `ListingUnit` | `Unit`, `Pack`, `Kg`, `Box`, `Seat`, `Hour` |
| `unit_price` | `u64` | stablecoin base units |
| `qty_available` | `u32` | decremented when a PO reserves it, restored on refund/cancel |
| `min_order_qty` | `u32` | |
| `lead_time_hours` | `u16` | shown to the borrower; `ship_by` = escrow time + `min(lead_time, ship_window)` |
| `active` | `bool` | |
| `version` | `u32` | bumped by `update_listing`; a PO stores the version it was priced at |
| `bump` | `u8` | |

A price change never changes an existing PO: the PO copies `unit_price` and
`version` at creation.

### 5.4 `PurchaseOrder` — `["po", borrower, po_index]`

`po_index` comes from a per-borrower counter (`BorrowerProfile.po_count`, or a
`BorrowerMarket` PDA `["borrower-market", borrower]` if the profile layout must
stay frozen).

| Field | Type | Note |
| --- | --- | --- |
| `borrower` | `Pubkey` | borrower profile |
| `supplier` | `Pubkey` | supplier profile |
| `supplier_settlement` | `Pubkey` | copied from the profile at creation |
| `pact` | `Option<Pubkey>` | `Some` for a catalog Pact, `None` for an agent order |
| `origin` | `OrderOrigin` | `Borrower`, `RestockAgent` |
| `source_vault` | `Pubkey` | Pact vault or restock reserve; the only refund destination |
| `lines` | `[OrderLine; 4]` + `line_count: u8` | `OrderLine { listing, listing_version, qty, unit_price }` |
| `total` | `u64` | sum of `qty * unit_price`, checked math |
| `lines_hash` | `[u8; 32]` | hash of the lines; equals `pact.purpose_hash` for a catalog Pact |
| `state` | `OrderState` | §6 |
| `created_at`, `escrowed_at`, `shipped_at`, `closed_at` | `i64` | |
| `ship_by`, `confirm_by` | `i64` | deadlines set by the program |
| `shipment_hash` | `[u8; 32]` | from the supplier, optional (zero = none) |
| `evidence_hash` | `[u8; 32]` | delivery photo / note from the borrower, optional |
| `dispute` | `DisputeRecord` | `opened_by: u8 (0 none, 1 borrower, 2 supplier)`, `reason: DisputeReason`, `evidence_hash`, `opened_at`, `resolution: DisputeResolution`, `supplier_bps: u16`, `resolver: Pubkey`, `resolution_hash` |
| `released_amount`, `refunded_amount` | `u64` | what actually moved, for the audit |
| `bump`, `vault_bump` | `u8` | |

Order vault: SPL token account `["order-vault", po]`, authority
`["order-authority", po]`.

### 5.5 `InventoryPosition` — `["inventory", borrower, listing]`

| Field | Type | Note |
| --- | --- | --- |
| `borrower`, `listing` | `Pubkey` | |
| `on_hand` | `u32` | `+qty` on `confirm_delivery`; `−qty` on `record_sku_sale` (saturating; an oversell is recorded in `oversold`) |
| `sold_since_restock` | `u32` | `+qty` per sale; reset to `0` (or reduced by the ordered qty) by `agent_place_order` |
| `sold_verified` | `u64` | lifetime units sold through rail A (QR / Solana Pay receipt) |
| `sold_declared` | `u64` | lifetime units declared through rail B (Pago Móvil / cash) |
| `delivered_total` | `u64` | lifetime units confirmed |
| `oversold` | `u32` | sales recorded beyond what was delivered (a red flag on the audit page) |
| `open_order_qty` | `u32` | units in orders that are escrowed or shipped (prevents double reorders) |
| `bump` | `u8` | |

### 5.6 `RestockPolicy` — `["restock-policy", borrower]`

| Field | Type | Note |
| --- | --- | --- |
| `borrower` | `Pubkey` | owner of the policy; signs set/revoke |
| `agent` | `Pubkey` | delegate public key held by `services/restock-agent` (key file outside the repo) |
| `funding_source` | `RestockFunding` | `SalesReserve` (MVP); `PactLine` appended for the roadmap (§11.6) |
| `lines` | `[PolicyLine; 4]` + `line_count` | `PolicyLine { listing, reorder_point: u32, max_qty: u32, units_per_sale_milli: u32 }` (1000 = 1 unit per unit sold; Yusmary's recipe factor is stretch) |
| `allowed_suppliers` | derived from the lines | each line's listing fixes its supplier; no free-form address anywhere |
| `per_order_cap` | `u64` | `<= Config.level_limits[profile.level]` at set time and re-checked at each order |
| `daily_cap` | `u64` | `<= level limit` |
| `max_open_orders` | `u8` | MVP 1–2 |
| `require_verified_sales` | `bool` | if `true`, only rail-A sales count toward a reorder |
| `reserve_bps` | `u16` | share of the borrower's own leg of each split routed to the reserve (stretch; MVP uses explicit deposits) |
| `spent_today`, `day_index` | `u64`, `u32` | Caracas calendar day (`yyyymmdd`, same rule as `daily_close`) |
| `open_orders` | `u8` | |
| `active`, `revoked` | `bool` | `revoked` is terminal; a new policy needs a new `set_restock_policy` |
| `revoked_by` | `u8` | 0 none, 1 borrower, 2 officer |
| `bump` | `u8` | |

Restock reserve: SPL token account `["restock-vault", borrower]`, authority
`["restock-authority", borrower]`. It holds the **borrower's own** money.

### 5.7 Pact changes

- `PurposeKind` gains `CatalogOrder` (appended).
- `Pact.order: Option<Pubkey>` (or stored only on the PO, with the PO address
  derivable from the Pact; choose the one that does not move the deployed
  layout).
- `PactState` gains `Cancelled` (appended): the supplier never shipped and the
  money went back.

### 5.8 `BorrowerProfile` changes (spec 002 §7.1)

Append: `confirmed_deliveries: u32`, `disputes_opened: u32`,
`disputes_lost: u32`, `po_count: u32`. If the profile layout is frozen by the
deployed build, these live in `BorrowerMarket`.

---

## 6. Order state machine

```mermaid
stateDiagram-v2
  [*] --> Draft: create_order (borrower)
  Draft --> Escrowed: escrow_order (after fund_pact)
  [*] --> Escrowed: agent_place_order (restock reserve)
  Draft --> Cancelled: cancel_order (borrower, before escrow)
  Escrowed --> Shipped: mark_shipped (supplier, before ship_by)
  Escrowed --> Refunded: expire_order (now > ship_by) / cancel_order (supplier)
  Shipped --> Released: confirm_delivery (borrower)
  Shipped --> Released: expire_order (now > confirm_by, no dispute)
  Shipped --> Disputed: open_dispute (before confirm_by)
  Disputed --> Released: resolve_dispute (supplier_bps = 10000)
  Disputed --> Refunded: resolve_dispute (supplier_bps = 0)
  Disputed --> Split: resolve_dispute (0 < supplier_bps < 10000, stretch)
  Released --> [*]
  Refunded --> [*]
  Split --> [*]
  Cancelled --> [*]
```

`OrderState` (append-only): `Draft`, `Escrowed`, `Shipped`, `Released`,
`Disputed`, `Refunded`, `Split`, `Cancelled`. There is no `Escrowed → Disputed`
edge: before shipping, the remedy is cancellation or expiry, never a dispute.

| Transition | Signer | Guards | Money | Event |
| --- | --- | --- | --- | --- |
| `create_order` | borrower | profile attested, not frozen/locked; supplier `Active` and KYB not expired; listings active, same supplier, `qty >= min_order_qty`, `qty <= qty_available`; `total <= level limit`; for a catalog Pact, `pact.purpose_kind == CatalogOrder`, `pact.amount == total`, `pact.purpose_hash == lines_hash`, `pact.payee == supplier.owner` | none; reserves listing qty | `OrderPlaced` (origin Borrower) |
| `escrow_order` | anyone (crank; SDK bundles it with `fund_pact`) | Pact `Funded`; PO `Draft`; vault balance ≥ total | Pact vault → order vault (`total`) | `OrderEscrowed` |
| `agent_place_order` | `policy.agent` | §11.3 | restock reserve → order vault | `OrderPlaced` (origin RestockAgent) + `OrderEscrowed` |
| `mark_shipped` | supplier owner | PO `Escrowed`; `now <= ship_by` | none | `OrderShipped` |
| `confirm_delivery` | **borrower only** | PO `Shipped` (or `Escrowed` if the borrower received it before the supplier marked it: allowed, sets `shipped_at = now`) | order vault → supplier settlement (all) | `DeliveryConfirmed` + `EscrowReleased (Confirmed)` |
| `open_dispute` | borrower or supplier | PO `Shipped`; `now <= confirm_by`; reason + evidence hash | none; stops the auto-release clock | `DisputeOpened` |
| `resolve_dispute` | `Config.compliance_authority` | PO `Disputed`; `supplier_bps` in {0, 10000} (MVP) or 0..=10000 (stretch); `resolution_hash` | order vault → supplier and/or source vault | `DisputeResolved` + `EscrowReleased (DisputeAward)` and/or `OrderRefunded (DisputeAward)` |
| `expire_order` | anyone (crank) | (a) `Escrowed` and `now > ship_by` → refund; (b) `Shipped`, no dispute, `now > confirm_by` → release | refund to source, or release to supplier | `OrderRefunded (NotShipped)` or `EscrowReleased (AutoTimeout)` |
| `cancel_order` | borrower (`Draft`) or supplier (`Escrowed`, before shipping) | — | `Escrowed`: refund to source | `OrderRefunded (Cancelled)` |

**Refund of a catalog Pact** goes order vault → Pact vault, and then the
existing Pact refund leg returns it to the funder (a new `refund_funder` path in
the same instruction, or a separate `close_cancelled_pact`). The Pact moves to
`Cancelled` (full refund) or its `outstanding` drops by the refunded amount
(partial award). The borrower never owes money for goods she did not receive.

---

## 7. Instructions (new, appended after spec 002's 14)

| # | Instruction | Signer | Tier |
| --- | --- | --- | --- |
| 15 | `initialize_market(ship_window_secs, confirm_window_secs, dispute_window_secs, max_order_lines)` | platform authority | MVP |
| 16 | `register_supplier(verification_hash, screening_hash, category, expires_at)` | compliance authority | MVP |
| 17 | `set_supplier_status(status, reason_code)` | compliance authority | MVP |
| 18 | `create_listing(sku_code, title_hash, unit, unit_price, qty_available, min_order_qty, lead_time_hours)` | supplier | MVP |
| 19 | `update_listing(unit_price?, qty_delta?, active?, title_hash?)` | supplier | Stretch (MVP may re-create) |
| 20 | `create_order(lines)` | borrower | MVP |
| 21 | `escrow_order()` | anyone | MVP |
| 22 | `mark_shipped(shipment_hash)` | supplier | MVP |
| 23 | `confirm_delivery(evidence_hash)` | borrower | MVP |
| 24 | `open_dispute(reason, evidence_hash)` | borrower / supplier | MVP |
| 25 | `resolve_dispute(supplier_bps, reason_code, resolution_hash)` | compliance authority | MVP (0 or 10000 only) |
| 26 | `expire_order()` | anyone | MVP |
| 27 | `cancel_order()` | borrower (Draft) / supplier (Escrowed) | Stretch |
| 28 | `record_sku_sale(listing, qty, receipt?)` | borrower | Agent MVP |
| 29 | `fund_restock_reserve(amount)` | borrower | Agent MVP |
| 30 | `withdraw_reserve(amount)` | borrower | Stretch |
| 31 | `set_restock_policy(agent, lines, per_order_cap, daily_cap, max_open_orders, require_verified_sales, reserve_bps)` | borrower | Agent MVP |
| 32 | `revoke_restock_policy(reason_code)` | borrower or compliance authority | Agent MVP |
| 33 | `agent_place_order(policy_line_index, qty)` | `policy.agent` | Agent MVP |
| 34 | `set_agents_paused(paused)` | platform or compliance authority | Agent MVP |

`record_sku_sale` with `receipt = Some(IncomeReceipt PDA)` counts as **verified**
(the receipt proves a real on-chain payment of at least `qty * min_sale_price`,
**TBD** whether to check the amount; MVP checks the receipt exists, belongs to
the borrower and has not been used for SKU tagging before). With `receipt = None`
it is **declared** (rail B) and counts only if
`policy.require_verified_sales == false`. Stretch: put the SKU lines directly in
the Solana Pay transaction request of `repay_split` so one QR scan does both.

### 7.1 New errors (appended)

`SupplierNotVerified`, `SupplierFrozen`, `ListingInactive`, `ListingSupplierMismatch`,
`InsufficientListingQty`, `BelowMinOrderQty`, `TooManyOrderLines`,
`OrderTotalMismatch`, `OrderHashMismatch`, `UseOrderEscrow`, `WrongOrderState`,
`ShipWindowClosed`, `ShipWindowOpen`, `ConfirmWindowClosed`, `ConfirmWindowOpen`,
`NotOrderBorrower`, `NotOrderSupplier`, `DisputeNotAllowed`, `InvalidAward`,
`WrongRefundDestination`, `WrongReleaseDestination`, `PolicyInactive`,
`PolicyRevoked`, `AgentsPaused`, `NotPolicyAgent`, `ListingNotInPolicy`,
`AboveReorderPoint`, `RestockExceedsSold`, `PerOrderCapExceeded`,
`DailyCapExceeded`, `OpenOrdersExceeded`, `CapAboveLevelLimit`,
`InsufficientReserve`, `ReceiptAlreadyTagged`, `UnverifiedSale`,
`KindNotAllowedForAgent`.

---

## 8. Disputes

**When:** only after `mark_shipped` (or a borrower's early receipt), and only
before `confirm_by`. Opening a dispute stops the auto-release clock.

**Reasons** (`DisputeReason`, append-only): `NotReceived`, `WrongItem`,
`ShortQuantity`, `Damaged`, `NotAsDescribed`, `SupplierClaimsDelivered` (opened by
the supplier when the borrower stays silent but the supplier wants a quicker
answer than the timeout), `Other`.

**Evidence:** both sides upload photos / delivery notes / chat exports **off
chain**; only their hashes go on chain (`evidence_hash`, `resolution_hash`). The
off-chain store keeps the files encrypted, with retention per
`docs/data-model.md` §5. Nothing personal on chain.

**Arbiter:** pilot = the compliance authority, a human. The arbiter checks the
listing's `title_hash` (what was promised), the `shipment_hash` (what the
supplier says it sent) and the `evidence_hash` (what the borrower received).

**Outcomes:**

| Outcome | `supplier_bps` | Money | Counters |
| --- | --- | --- | --- |
| Supplier right | 10000 | all to supplier | borrower `disputes_lost += 1`; the Pact is evaluated as if confirmed, **but** the dispute blocks the level-up for this Pact |
| Borrower right | 0 | all back to source (funder via Pact vault, or the reserve) | supplier `disputes_lost += 1`; the catalog Pact closes `Cancelled` or its outstanding drops; borrower counters unchanged |
| Partial (stretch) | 1..9999 | split | both `disputes_against`; outstanding drops by the refunded part |

**Arbiter timeout:** none in the pilot (a human resolves within the demo).
Roadmap: an SLA per `Config` and an escalation to a second arbiter.

**Abuse cases handled:**

- Borrower confirms then claims fraud: not possible on chain; confirmation is
  final. The app warns before the tap: *"Confirma solo si revisaste la
  mercancía."*
- Borrower never confirms to delay the supplier: auto-release at `confirm_by`.
- Supplier marks shipped without shipping: the borrower disputes `NotReceived`
  before `confirm_by`; the notices remind her one day before (stretch).
- Collusion borrower + supplier (fake goods, real money out): mitigated, not
  eliminated: KYB on both sides, listing price visible to the funder, per-level
  limits, supplier counters, the officer's confirm_terms, and sales that must
  later be **verified** for the level to grow. Stated as a residual risk in
  `docs/compliance.md`.
- Repeat disputes: N lost disputes (design value **TBD**) → the officer freezes
  the borrower line or the supplier; MVP leaves it manual.

---

## 9. Edge cases

| # | Case | Behavior |
| --- | --- | --- |
| 1 | Listing price changes after the PO was created | PO keeps its `unit_price` and `listing_version`; the Pact amount does not move |
| 2 | Listing goes out of stock between PO and escrow | qty was reserved at `create_order`; the supplier cannot sell it twice |
| 3 | Pact funded but `escrow_order` never called | anyone can crank it; the SDK bundles it with `fund_pact`, so in practice it is atomic |
| 4 | Supplier frozen while an order is escrowed | open orders still resolve (ship/confirm/expire/dispute); new orders fail with `SupplierFrozen` |
| 5 | Supplier KYB expires mid-order | same as frozen for new orders; open orders resolve |
| 6 | Borrower frozen (late close) while an order is shipped | she can still confirm or dispute (protects the funder's money); she cannot create new orders; the agent stops (`agent_place_order` checks the profile) |
| 7 | Borrower receives goods before the supplier taps "shipped" | `confirm_delivery` allowed from `Escrowed`; release happens |
| 8 | Not shipped by `ship_by` | anyone calls `expire_order` → full refund; supplier `orders_refunded_not_shipped += 1`; Pact `Cancelled`; borrower level untouched |
| 9 | Shipped, borrower silent past `confirm_by` | `expire_order` → release to supplier; counts as delivered for inventory; **does not** count as a confirmed delivery for the level |
| 10 | Dispute opened one second after `confirm_by` | fails `ConfirmWindowClosed`; release by expiry wins |
| 11 | Partial delivery (35 of 40) | MVP: dispute `ShortQuantity`, arbiter all-or-nothing; stretch: split by bps (35/40 = 8750 bps) |
| 12 | Wrong mint sent to an order vault | `transfer_checked` + mint constraint reject it |
| 13 | Release destination is not the supplier's settlement ATA | `WrongReleaseDestination` |
| 14 | Refund destination is not `po.source_vault` | `WrongRefundDestination` |
| 15 | Agent tries to order an SKU not in the policy | `ListingNotInPolicy` |
| 16 | Agent tries to order more than was sold since the last restock | `RestockExceedsSold` |
| 17 | Agent tries to reorder while stock is above the reorder point | `AboveReorderPoint` |
| 18 | Agent loop fires twice for the same low-stock signal | second call fails on `open_order_qty` / `max_open_orders`; the agent is idempotent off chain too (it reads open orders first) |
| 19 | Daily cap reached | `DailyCapExceeded`; the counter resets on the next Caracas day |
| 20 | Borrower's level drops (default) after the policy was set | caps are re-checked against the **current** level limit at each order; a level-0 borrower's agent can order nothing |
| 21 | Reserve has less than the order total | `InsufficientReserve`; the agent reports "falta saldo para reponer" |
| 22 | Agent key leaked | blast radius = the policy: only listed SKUs, only to escrow, only to KYB suppliers, within daily cap, and the borrower still has to confirm delivery before any supplier is paid. Revoke + rotate (new `set_restock_policy` with a new agent key) |
| 23 | Oversell (sales recorded beyond delivered units) | `on_hand` saturates at 0, `oversold` increments, shown in red on the audit page; the agent does not count oversold units toward a reorder |
| 24 | The same QR receipt used to tag two SKU sales | `ReceiptAlreadyTagged` |
| 25 | `Individual` borrower tries to set a restock policy | `KindNotAllowedForAgent` (MVP) |
| 26 | Supplier and borrower are the same owner | `create_order` fails (`ListingSupplierMismatch` variant or a dedicated `SelfDealing`) |
| 27 | Circle freezes an address (USDC issuer control) | out of the program's control; stated in compliance |

---

## 10. Levels

`evaluate_pact` (spec 002 §7.3) gains one condition for catalog Pacts:

| On-chain fact | Result |
| --- | --- |
| Pact `Repaid`, all closes/installments on time, **its PO `Released` by `confirm_delivery`**, no dispute lost by the borrower | level + 1 (as spec 002), `confirmed_deliveries += 1` |
| PO released by timeout (borrower silent) | Pact still evaluates on repayment, but **no level-up** for this Pact (silence is not a confirmation) |
| Borrower lost a dispute on this Pact | no level-up; `disputes_lost += 1` |
| PO refunded (not shipped / supplier lost) and Pact `Cancelled` | no change to the borrower |
| Agent orders | never affect the level directly; the goods they buy only feed future sales |

So the level grows from **paying on time and confirming real deliveries**, and an
observer can recompute it from events alone.

---

## 11. The restock agent

### 11.1 Where it runs

`services/restock-agent` (TypeScript, Node). Runs on localnet for development
and on devnet for the demo. Key: a devnet-only delegate keypair at a path
**outside the repo** (e.g. `~/.config/solana/fiapact-restock-agent.json`), read
from an env var. Creating that key is a GO gate (keygen). It never holds the
borrower's key and never needs one.

### 11.2 Loop (deterministic; the LLM is optional and only explains)

```text
every N seconds (fixture: 10 s in the demo):
  if MarketConfig.agents_paused: log "paused" and sleep
  for each RestockPolicy where agent == me and active and not revoked:
    profile = BorrowerProfile(policy.borrower)
    if profile.frozen or profile.locked or profile.level == 0: skip (log reason)
    for each line in policy.lines:
      inv = InventoryPosition(borrower, line.listing)
      if inv.open_order_qty > 0: skip            # one restock in flight per SKU
      if inv.on_hand > line.reorder_point: skip
      sold = policy.require_verified_sales ? verified part of inv.sold_since_restock
                                           : inv.sold_since_restock
      qty = min(sold * line.units_per_sale_milli / 1000, line.max_qty,
                listing.qty_available)
      qty = round_up_to(listing.min_order_qty) and re-cap; if qty == 0: skip
      total = qty * listing.unit_price
      if total > policy.per_order_cap or spent_today + total > policy.daily_cap
         or total > reserve balance or total > level_limit(profile.level): skip (log)
      simulate agent_place_order; if it fails, log the program error and skip
      send agent_place_order(line_index, qty); log signature + explorer link
      write one plain-language explanation from these numbers
```

### 11.3 What the program checks in `agent_place_order`

1. Signer == `policy.agent`; policy `active && !revoked`; `!agents_paused`.
2. Borrower profile attested, not frozen, not locked, `kind != Individual` (MVP).
3. `policy.lines[i].listing` is the listing passed; listing active; supplier
   `Active`, KYB not expired.
4. `inventory.on_hand <= line.reorder_point`; `inventory.open_order_qty == 0`
   (MVP) and `policy.open_orders < max_open_orders`.
5. `qty <= sold_since_restock(* units_per_sale)` (only verified sales if
   required), `qty <= line.max_qty`, `qty >= min_order_qty`,
   `qty <= qty_available`.
6. `total <= per_order_cap`, `total <= Config.level_limits[profile.level]`,
   `spent_today + total <= daily_cap` (day rolls over by Caracas date).
7. Reserve balance ≥ total. Transfer reserve → new order vault in the same
   instruction; PO created in `Escrowed` with `origin = RestockAgent`,
   `source_vault = restock reserve`.
8. Update `sold_since_restock -= qty_equivalent`, `open_order_qty += qty`,
   `spent_today += total`, `open_orders += 1`; emit `OrderPlaced` +
   `OrderEscrowed`.

### 11.4 What the agent can never do

Send funds to any address; create a listing; change a price; choose a supplier
outside the policy; confirm a delivery; open or resolve a dispute; withdraw the
reserve; touch a Pact vault or a funder's money (MVP); raise its own caps;
un-revoke itself. Each of these has a negative test.

### 11.5 Profiles

| Profile | Agent? | What it restocks | Sales signal |
| --- | --- | --- | --- |
| Carmen (`Merchant`) | Yes | Phone cases from Aurora, 1:1 (one case sold → one case reordered) | QR sales tagged with the SKU (verified) + Pago Móvil/cash at the daily close (declared) |
| Yusmary (`Entrepreneur`) | Yes | Cake boxes from Empaques del Valle, 1:1 per cake sold (MVP); ingredients by recipe factor `units_per_sale_milli` (stretch, e.g. kg of flour per cake **TBD**, fixture only) | Payment-link payments tagged "torta" (verified) + weekly close |
| Andreína (`Individual`) | **No** (MVP) | One productive catalog purchase (the course seat at Instituto Cardón, `unit = Seat`; or a work tool). Delivery confirmation = she confirms she is enrolled / received the tool | Salary installments, as in spec 002 |

### 11.6 Roadmap: agent drawing on a funder line (`RestockFunding::PactLine`)

Not in the MVP. A funder pre-approves a revolving line for one borrower
(`FundingMandate` PDA: max per Pact, max open, expiry), the officer confirms it
once (standing `confirm_terms`), and the agent may then create catalog Pacts
within the borrower's level limit that the mandate funds automatically. Every
other rule stays (escrow, borrower confirmation). This is where "the agent moves
the funder's money" would live, and it needs the licensed partner (compliance
§9) before production. Pitch it as roadmap only.

---

## 12. Events (16 new, appended to spec 002's 17 → 33 total)

| # | Event | Key fields (no PII) |
| --- | --- | --- |
| 18 | `SupplierRegistered` | supplier, category, verification_hash, screening_hash, expires_at |
| 19 | `SupplierStatusChanged` | supplier, status, reason_code, by |
| 20 | `ListingCreated` | listing, supplier, sku_code, title_hash, unit, unit_price, qty_available |
| 21 | `ListingUpdated` | listing, version, unit_price, qty_available, active |
| 22 | `OrderPlaced` | po, borrower, supplier, pact (opt), origin, lines_hash, total, line_count |
| 23 | `OrderEscrowed` | po, source_vault, order_vault, amount, ship_by |
| 24 | `OrderShipped` | po, shipment_hash, shipped_at, confirm_by |
| 25 | `DeliveryConfirmed` | po, borrower, evidence_hash, units_by_line |
| 26 | `EscrowReleased` | po, supplier_settlement, amount, reason (`Confirmed`, `AutoTimeout`, `DisputeAward`) |
| 27 | `OrderRefunded` | po, source_vault, amount, reason (`NotShipped`, `Cancelled`, `DisputeAward`) |
| 28 | `DisputeOpened` | po, opened_by, reason, evidence_hash |
| 29 | `DisputeResolved` | po, resolver, supplier_bps, reason_code, resolution_hash |
| 30 | `SkuSold` | borrower, listing, qty, verified, receipt (opt), on_hand_after |
| 31 | `RestockPolicySet` | borrower, agent, line_count, per_order_cap, daily_cap, require_verified_sales |
| 32 | `RestockPolicyRevoked` | borrower, by, reason_code |
| 33 | `AgentsPausedChanged` | paused, by |

There is no separate `OrderCancelled` event: a cancellation emits
`OrderRefunded (Cancelled)`, with `amount = 0` when the order was still `Draft`
and never held money, so the trail stays one row per state change. Reserve deposits are visible as plain token transfers and
in `RestockReserveFunded` **if** a 34th event is wanted (stretch; keep the count
honest in the README).

---

## 13. Funder audit view and the public audit page

`apps/web/app/audit` (spec 002 §7.5) gains:

- **Trail per Pact**: funded → escrowed → shipped → released/refunded →
  repayments, one row per event, with explorer links
  (`https://explorer.solana.com/tx/<sig>?cluster=devnet`).
- **Per-SKU view** per borrower: ordered, confirmed delivered, released by
  timeout, sold (verified vs declared), oversold, on hand, open orders, and the
  agent's orders tagged "agente".
- **Supplier card**: KYB badge (flag + expiry), counters, listings.
- **Check button**: recompute `lines_hash` from the listing accounts and compare
  with `pact.purpose_hash` and `po.lines_hash`; recompute the borrower level from
  events and compare with `BorrowerProfile.level`.

All from `getSignaturesForAddress` + log decoding; no indexer.

---

## 14. Compliance notes (details in `docs/compliance.md` §11)

- **Supplier KYB** off chain (business ID, legal representative, beneficial
  owners where applicable), sanctions/PEP screening of the company and its
  representative (OFAC SDN incl. EO 13850/13884 designations, UN lists), wallet
  risk screening of the settlement address. On chain: flag + hashes only. Fail
  closed: no screening, no listing.
- **Funds flow** is purpose-bound end to end: the borrower never receives the
  funder's money; it goes to a KYB-verified supplier only after delivery is
  confirmed. That is the core AML argument (no cash-out of third-party funds).
- **Escrow is the program, not us.** Pilot copy says "custodia del programa"
  (*program-held escrow*), never "we hold your money". Production custody and
  dispute resolution need the licensed partner (compliance §9) and terms of
  service; **not legal advice**.
- **The agent spends the borrower's own money** (her restock reserve) in the MVP.
  Agent access to a funder's money is roadmap (§11.6).
- **Disputes**: human arbiter, evidence hashed on chain, files off chain with
  retention rules.
- **Copy**: no bank, no yield, no return, no investors; the supplier catalog is
  "catálogo de proveedores verificados", the escrow is "custodia hasta que
  confirmes", the agent is "reposición automática dentro de tus topes".
- **Residual risks stated honestly**: collusion between borrower and supplier,
  fake shipments caught only by disputes, declared (rail-B) sales are weaker
  than QR sales, and stablecoin issuer controls.

---

## 15. Demo script additions (target ≤ 60 s inside the 3:00 master)

| Beat | Screen | Voice (Spanish) | Proof on screen |
| --- | --- | --- | --- |
| 1 | Carmen picks 40 forros from Distribuidora Aurora (fictional) | "Carmen no pide plata: pide 40 forros de un proveedor verificado." | listing account on explorer |
| 2 | Luis's Pact card with SKU lines | "Luis ve exactamente qué va a financiar." | `OrderPlaced` |
| 3 | Fund → "Pagado y en custodia" | "El dinero sale de Luis, pero Aurora todavía no lo cobra." | `PactFunded` + `OrderEscrowed`, order vault balance |
| 4 | Aurora taps "Enviado" | "Aurora ve el dinero en custodia y envía." | `OrderShipped` |
| 5 | Carmen taps "Llegó bien" | "Solo cuando Carmen confirma, se libera." | `DeliveryConfirmed` + `EscrowReleased`, Aurora's balance |
| 6 | Carmen sells 30 forros by QR; stock 10 | "Cada venta paga un pedacito a Luis y descuenta inventario." | `PaymentSplit` + `SkuSold` |
| 7 | The agent reorders 30 by itself | "El agente repone solo lo que se vendió, con la plata de las ventas de Carmen, dentro de sus topes." | `OrderPlaced (agente)` + `OrderEscrowed` |
| 8 | Kill switch | "Carmen lo apaga cuando quiera." | `RestockPolicyRevoked` |
| 9 (optional) | Timeout refund | "Si el proveedor no envía, el dinero vuelve solo." | `OrderRefunded (NotShipped)` |

Fixture values (40 × US$2.00, 30 sold, reorder at 10) are **test data**. Say
"devnet, datos de prueba" on screen. If the agent is not live on devnet by the
recording, beat 7 runs on localnet and is labelled so.

---

## 16. Tests (LiteSVM / `anchor test`)

Happy paths:

- `catalog_pact_full_path`: register supplier → listing → create Pact + PO →
  confirm terms → fund + escrow → ship → confirm → release; supplier ATA +80,
  borrower ATA unchanged, inventory +40.
- `not_shipped_refunds_funder`: expiry after `ship_by` returns 80 to the funder;
  Pact `Cancelled`; borrower level unchanged.
- `silent_borrower_auto_releases`: expiry after `confirm_by` releases; no level-up.
- `dispute_borrower_wins` and `dispute_supplier_wins` (bps 0 and 10000).
- `agent_restocks_what_sold`: 30 verified sales, stock 10 → agent orders 30 from
  the reserve → escrow → borrower confirms → supplier paid.
- `level_up_requires_confirmed_delivery`.

Negative (each must fail with its named error):

`pay_payee_rejected_for_catalog_pact`, `release_to_other_address_fails`,
`refund_to_other_address_fails`, `agent_cannot_confirm_delivery`,
`supplier_cannot_confirm_delivery`, `agent_unlisted_sku_fails`,
`agent_exceeds_sold_fails`, `agent_above_reorder_point_fails`,
`agent_daily_cap_fails`, `agent_over_level_limit_fails`,
`agent_when_paused_fails`, `agent_after_revoke_fails`,
`agent_individual_kind_fails`, `order_over_level_limit_fails`,
`order_hash_mismatch_fails`, `frozen_supplier_new_order_fails`,
`dispute_after_window_fails`, `double_release_fails`,
`receipt_reused_for_sku_fails`, `wrong_mint_fails`.

Every new instruction asserts its event in the logs.

---

## 17. Cut order (if time runs short)

1. **MVP, never cut once started:** supplier register (KYB flag) + listing +
   catalog Pact/PO + escrow + `confirm_delivery` release + `expire_order`
   (not-shipped refund) + events + audit trail per Pact.
2. **Agent MVP:** `RestockPolicy` + reserve + `record_sku_sale` +
   `agent_place_order` + revoke/pause, and `services/restock-agent` as a script
   on localnet/devnet. If short on time: the script runs once on command, not as
   a loop.
3. **Disputes simplified:** all-or-nothing award by the officer; no split, no
   supplier-opened disputes.
4. **Cut first:** `update_listing`, `cancel_order`, `withdraw_reserve`,
   `reserve_bps` auto-leg, recipe factor (Yusmary ingredients), SKU tags inside
   the Solana Pay request, the 34th event, the supplier app (seed the supplier
   with a script and show its view inside `apps/web`), `PactLine` funding.

If even the MVP cannot be on devnet by the recording, it runs on localnet and the
README says "localnet demo, devnet deploy pending" — never the other way round.

---

## 18. Decisions for Rafael

1. **USDT vs USDC devnet** (§1.1). Recommended: devnet USDC, "dólares digitales
   de prueba" in copy, USDT as a production config.
2. **Scope for Saturday:** MVP + agent MVP (recommended) or MVP only.
3. **Agent money source:** borrower's own sales reserve only (recommended, MVP)
   vs also a funder line (roadmap only).
4. **Windows:** ship 72 h, confirm 48 h (proposals, TBD); demo uses short
   fixture windows.
5. **Who arbitrates in the pilot:** the compliance authority (recommended).
6. **Andreína in the catalog:** course seat as a `Seat` listing (recommended) or
   only on screen.
7. **Program upgrade on devnet** (same program id, upgrade authority is the CLI
   devnet wallet): needs "GO deploy".
8. **Public visibility:** the GitHub repo is already public; pushing this spec
   makes the catalog + escrow + agent idea public before the submission. Push
   only with "GO push".
