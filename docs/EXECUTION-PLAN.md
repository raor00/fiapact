# Fiapact: plan de ejecución v2 (para pegar en el agente de código)

**Versión 2 · viernes 27 de noviembre de 2026, 9:45 PM hora de Caracas (UTC-4).**
Reemplaza la versión 1 (4:30 PM). Agrega la spec 003: catálogo de proveedores,
custodia hasta que se confirme la entrega y el agente de reposición. Las
explicaciones están en español para Rafael; los prompts para el agente van en
inglés, listos para copiar y pegar. El prompt completo, de una sola vez, está en
`docs/PROMPT-COMPLETO-v2.txt`.

> **Fecha límite:** la slide del kickoff dice **domingo 29 a las 07:00 UTC**; las
> notas dicen 7AM París / 2AM Caracas, y no coinciden (ver `docs/tasks.md` §
> Kickoff facts). Se planifica al instante más temprano: **listo a las 2:00 AM
> del domingo, hora de Caracas**. ⚠️ Confirmar en el dashboard. Meta de envío:
> **sábado 28 a las 11:00 PM de Caracas**.

**Dónde estamos (verificado en la Mac a las 9:42 PM):**

- El programa **v3** (solo comercio) está **desplegado en devnet**:
  `2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G`, con 18 tests verdes.
- El repo **ya tiene remoto y es público**: `origin` =
  `https://github.com/raor00/fiapact.git`. `main` va **1 commit por delante** de
  `origin` (sin push). Todo lo que se empuje queda público.
- La v4/v4.1 (spec 002) y la v5 (spec 003) están **diseñadas, no programadas**.
  No hay ningún commit de código v4 todavía: **vamos unas 5 horas atrasados**
  respecto a la versión 1 del plan (la fase 1 tenía que arrancar a las 6:00 PM).
- No se ha enviado nada al hackathon.

**Pasos que necesitan el GO de Rafael** (el agente para y pregunta, y mientras
tanto sigue con lo demás en localnet): crear una llave nueva (por ejemplo la del
agente de reposición) · **upgrade del programa en devnet** · **cada push** ·
enviar al hackathon · cualquier publicación que nombre a Fiapact.

---

## Línea de tiempo v2 (hora de Caracas)

| Bloque | Cuándo | Fase | Resultado |
| --- | --- | --- | --- |
| A | Vie 9:45 – 10:15 PM | **0. Leer toda la documentación** + línea base | Resumen de lo entendido y de los huecos; build y tests v3 pegados |
| B | Vie 10:15 PM – Sáb 2:00 AM | **1. Núcleo v4/v4.1** (spec 002, sin puntos) | Perfiles, límite por nivel, cobros, `evaluate_pact`, eventos; tests verdes en local |
| B2 | Sáb 2:00 – 5:30 AM | **1M. Catálogo + custodia** (spec 003, G11–G19) | Proveedor, listado, orden, custodia, entrega confirmada, reembolso por no envío, disputa simple |
| B3 | Sáb 5:30 – 7:30 AM | **1A. Agente de reposición on-chain** (G20–G23) | Política, reserva, ventas por SKU, `agent_place_order` con todos sus topes |
| — | Sáb 2:00 – 8:00 AM | Rafael duerme | El agente sigue **solo en localnet**; los GO esperan a que Rafael despierte |
| C | Sáb 8:00 – 9:00 AM | **2. Upgrade en devnet** (**GO de Rafael**) | Mismo program ID, nueva versión, `initialize_market` corrido |
| D | Sáb 9:00 – 11:00 AM | **3. SDK + scripts de demo + servicio del agente** (G25, G26) | El camino de Carmen (forros) y la reposición corren por script |
| E | Sáb 11:00 AM – 4:30 PM | **4. Apps + auditoría** (G24, G27) | Quien pide, proveedor, fondeador con rastro del dinero, oficial con disputas |
| E' | Sáb 12:00 – 3:00 PM (en paralelo) | **5. KYC/KYB/AML sandbox** (incluye proveedores, G29) | Atestaciones y screening simulados, con «simulado» en pantalla |
| F | Sáb 4:30 – 6:00 PM | **6. Opcionales + ensayo** | Solo lo que corra de verdad; ensayo fuera del wifi del lugar |
| G | Sáb 6:00 – 9:30 PM | **7A. Video + README** | Video ≤ 3:00 con el bloque de custodia y agente |
| H | Sáb 9:30 – 11:00 PM | **7B. Push + envío** (**GO de Rafael en cada paso**) | Enviado |
| — | Sáb 11:00 PM – Dom 2:00 AM | Margen | Solo arreglos de emergencia |

**Siendo sinceros:** sumando las estimaciones de `docs/tasks.md`, G1–G10 son
unas 17 horas y G11–G29 unas 29 horas de trabajo enfocado. Son horas de una
persona; un agente de código va más rápido, pero aun así **no cabe todo**. Por
eso el plan corta desde ya:

- **Recomendado: opción B de la spec 002** (no renombrar `merchant`/`supplier`
  en el código; solo agregar campos). Ahorra horas, no rompe el programa ya
  desplegado y la doc lleva el glosario.
- **Puntos de reputación fuera** del fin de semana (G9).
- **Andreína solo en pantalla**, con su compra en el catálogo (el cupo del
  curso) mostrada como pantalla si no da tiempo de correrla.
- **Disputa simple**: el oficial decide todo o nada.
- **El agente corre como script a pedido** si no da tiempo de dejarlo en bucle.

**Orden de recorte si se atrasa (en este orden):** (1) avisos y LLM de
explicación; (2) cuotas de Andreína en vivo → pantalla; (3) cierre semanal de
Yusmary → cierre diario; (4) bucle del agente → script de una sola corrida;
(5) `update_listing`, `cancel_order`, `withdraw_reserve`, reparto parcial en
disputas; (6) app aparte del proveedor → vista dentro de `apps/web`.
**Nunca se recorta:** programa en devnet, orden de compra ligada al Pact,
custodia que solo se libera cuando quien pide confirma, reembolso si el
proveedor no envía, nivel calculado on-chain, eventos y página de auditoría con
el rastro fondeador → custodia → proveedor.

**Red de seguridad:**

- Sáb 9:00 AM: se sube a devnet (con GO) **lo que esté verde**, aunque sea solo
  el núcleo v4. El catálogo sigue en localnet y se sube en un segundo upgrade.
- Sáb 1:00 PM: si la custodia del catálogo no está en devnet, se graba en
  localnet y el README lo dice tal cual («demo en localnet, deploy pendiente»).

---

## Prompt maestro (pegar primero, una sola vez)

El texto completo para pegar de una sola vez, con el modo corrido, está en `docs/PROMPT-COMPLETO-v2.txt`. Este es el bloque maestro:

```text
You are the coding agent for Fiapact, a Solana devnet pilot for the Dev3Pack
Global Hackathon (Nov 27-29, 2026). Work only in
~/Documents/GitHub/Dev3Pack/fiapact on branch main. Fiapact is purpose-bound
social financing: a verified funder funds one named Pact, the money goes to the
supplier (never cash to the borrower), and the borrower repays from her own
incoming money. v5 (spec 003) adds a supplier catalog, a delivery escrow
released only when the borrower confirms the goods, and a restock agent that
reorders what actually sold inside an on-chain spending policy.

CURRENT FACTS (verified Fri 27 Nov, 9:42 PM Caracas):
- The v3 merchant program is deployed on devnet:
  2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G (18 tests green). Upgrade
  authority is the existing CLI devnet wallet, whose key stays outside the repo.
- The repo already has ONE remote, origin = https://github.com/raor00/fiapact.git,
  and it is PUBLIC. main is ahead of origin. Anything pushed becomes public.
- AGENTS.md still says "no remote" and an older path; where it conflicts with
  these facts, these facts win, and every AGENTS.md rule that is stricter still
  applies.
- No v4/v4.1/v5 code exists yet. Specs 002 and 003 are designs.

HARD RULES. Breaking any of them means stop and report:
1. Devnet or localnet only. No mainnet RPC, mint or asset anywhere, ever.
2. Never write a private key, seed phrase, keypair JSON, API key or token into
   any file in the repo, a commit, a log or a message. Keys live only in
   environment variables or in keypair files OUTSIDE the repo (for example
   ~/.config/solana/fiapact-devnet.json, ~/.config/solana/fiapact-restock-agent.json).
   .gitignore must keep *keypair*.json, id.json and .env* out.
3. No `git push`, no new remote, no new GitHub repo, no change of repo
   visibility, no PR, no hackathon submission without an explicit "GO" from
   Rafael in this chat for that specific step. Every push needs its own GO.
4. No `anchor deploy` / `solana program deploy` / program upgrade and no
   `solana-keygen new` without an explicit "GO" from Rafael. Airdrops/faucet
   for the existing devnet wallet are fine.
5. Do not reveal Fiapact anywhere else publicly (no posts, no gists, no public
   issues). The repo being public is the only exposure, and it only changes
   on a pushed GO.
6. Test data and fictional personas only: borrowers Carmen (merchant), Yusmary
   (entrepreneur), Andreina (individual); suppliers Distribuidora Aurora,
   Empaques del Valle, Instituto Cardon; funder Luis. Never invent figures:
   every number is a source, a "design value (TBD)" or a "fixture value (test
   data)", and says which.
7. Product copy never says bank, finance company, yield, return, investors,
   personal loan or consumer credit. Borrower UI never says wallet or
   blockchain. The escrow is "custodia del programa hasta que confirmes", the
   catalog is "catalogo de proveedores verificados", the agent is "reposicion
   automatica dentro de tus topes".
8. Another agent may be committing in this repo. Before each commit run
   `git status` and `git log -3`, stage only the files you changed with
   explicit paths (never `git add -A` or `git add .`), never `--amend` a
   commit you did not create, never `reset --hard`, never `--no-verify`,
   never force-push, never rewrite history.
9. One reviewable unit per commit, Conventional Commits, tests with behavior.
10. The restock agent may never send funds to an address: the only money
   instruction it can sign is agent_place_order, which pays into an order
   escrow. Only the borrower confirms delivery. Tests must prove both.

Definition of done for every task: the acceptance criterion is observed (a
command output you paste), `anchor build` is clean, the relevant tests pass,
no secret pattern in `git diff --cached`, `git remote -v` shows only origin,
and nothing was pushed.
```

---

## Fase 0: leer toda la documentación + línea base (Vie 9:45 – 10:15 PM)

**Qué es, en corto:** antes de tocar código, el agente lee todo, explica con sus palabras qué entendió y qué no cuadra, y deja la foto de cómo está el código hoy.

```text
PHASE 0 - STEP 0: READ ALL DOCUMENTATION, THEN BASELINE. No code changes yet.
1. Read, completely, in this order:
   AGENTS.md
   README.md
   specs/001-core-implementation.md
   specs/002-borrower-generalization.md (all sections, including 7)
   specs/003-supplier-marketplace-escrow-agent.md (all sections)
   docs/product-spec.md
   docs/architecture.md (sections 0, 0b, then 1-9)
   docs/data-model.md (sections 1, 1b, 1c, then 2-6)
   docs/compliance.md (all, including 4b and 11)
   docs/tasks.md (F, G1-G29, S, D, Kickoff facts, critical paths)
   docs/EXECUTION-PLAN.md
   docs/onboarding-borrower.md, docs/onboarding-funder.md
   docs/demo-script.md, docs/judging-checklist.md
   docs/STATUS.md, docs/brand.md, CHANGELOG.md
   then skim programs/fiapact/src/*.rs, packages/sdk/src/*.ts, tests/fiapact.ts,
   services/ai-level, scripts/, apps/ to see what v3 code exists.
2. Print a summary (max ~40 lines): what Fiapact is, the money path of a
   catalog Pact, the order state machine, what the restock agent may and may
   not do, the GO gates, and a GAPS list: contradictions between docs, missing
   decisions, things that look impossible in the time left. Do not stop for
   answers; pick the documented recommendation and note it.
3. Print versions: anchor --version, solana --version, rustc --version,
   node -v, pnpm -v. Confirm Anchor.toml cluster = "devnet".
4. `solana config get` must point at devnet and at a keypair OUTSIDE the repo.
   Do not print any key. Check the devnet balance; request faucet SOL only for
   that existing wallet if needed.
5. Baseline: `anchor build` and the test command (`pnpm test:anchor` or
   `anchor test`) on the current v3 code; paste the result.
6. Verify .gitignore covers .env*, *keypair*.json, id.json, target/.
7. `git status`, `git log -5`, `git remote -v` (expect only origin), and
   `git status -sb` (ahead count). Never push.
Acceptance: summary + gaps printed; versions and baseline pasted; no key
material in git status.
```

---

## Fase 1: núcleo v4/v4.1 (Vie 10:15 PM – Sáb 2:00 AM)

**Qué es, en corto:** que el programa sirva para cualquiera que genere ingresos, con niveles que se ganan pagando. Recomendado: opción B (agregar campos, no renombrar) para no perder horas.

```text
PHASE 1 - v4/v4.1 CORE (spec 002). Use option B unless Rafael says A: keep the
v3 Rust identifiers (MerchantProfile, register_merchant, pay_supplier,
SaleReceipt, DailyClose) and ADD the new fields, enums and instructions; keep
the glossary in docs. Where 1.1-1.6 below name a v4 identifier
(BorrowerProfile, register_borrower, pay_payee, IncomeReceipt, IncomeClose),
read it as the v3 identifier under option B. No program accounts exist on
devnet yet (only the program), so layouts may change, but enums stay
append-only and existing variant indexes never move. Skip reputation points (G9) unless every other
phase is green. Prioritize in this order: 1.1, 1.2, 1.3, 1.5, 1.6 (events),
then 1.4 (installments and weekly close may become screens per the cut order).
```

### 1.1 Cuentas y Config (Vie 10:15 – 11:00 PM)

```text
PHASE 1.1 - ACCOUNTS. Implement spec 002 sections 3 and 7.1-7.2 in state.rs.
- New enums (append-only): BorrowerKind, VerificationKind, IncomeSource,
  RepayMode, PurposeKind, ClosePeriod.
- MerchantProfile -> BorrowerProfile, seeds ["borrower", owner], with kind,
  verification, verification_hash, kyc_attested (bool, no PII), income_source,
  attested_income, repay_mode, close_period, tier, level, limit,
  on_time_payments, late_payments, closed_pacts, defaults, frozen, locked,
  reputation_points, history_hash, cap_per_pact, expires_at, bump.
  Fold Score into it.
- Config: add level_limits [u64; 6] (example: L1 100 USDC, L2 250, L3 500 in
  base units; L4-L5 TBD, set by initialize_platform args), points_enabled,
  points_mint, points_tiers.
- Pact: borrower, payee, purpose_kind, purpose_hash, installment_amount,
  installment_every_days, next_due_at.
Acceptance: anchor build clean; account sizes via InitSpace; IDL regenerated.
Tests to enable: account layout tests in tests/fiapact.ts.
```

### 1.2 Alta y atestación (Vie 11:00 – 11:30 PM)

```text
PHASE 1.2 - BOOTSTRAP AND ATTESTATION.
- initialize_platform(level_limits, global_pact_cap, platform_fee_bps,
  points_enabled) creates Config once.
- register_borrower(kind, verification, income_source, repay_mode,
  close_period, verification_hash, attested_income, tier, expires_at), signed
  by Config.compliance_authority only. Sets kyc_attested = true, level = 1,
  limit = level_limits[1]. Emits BorrowerRegistered (no PII).
- register_funder unchanged; fund_pact still rejects sanctioned / expired.
Acceptance: each kind registers; a non-compliance signer fails; a second
registration for the same owner fails on init.
Tests: register_* happy + unauthorized + duplicate.
```

### 1.3 Pact, límite y escrow (Vie 11:30 PM – Sáb 12:15 AM)

```text
PHASE 1.3 - PACT, LIMIT, ESCROW.
- create_pact enforces amount <= min(Config.level_limits[profile.level],
  global_pact_cap); fails NotVerified if !kyc_attested; LineFrozen / LineLocked
  if frozen / locked; installment fields must match repay_mode
  (InstallmentModeMismatch). Creates the USDC vault PDA ["pact-vault", pact]
  with authority ["pact-authority", pact].
- confirm_terms: Draft -> Listed, signed by the compliance authority.
- fund_pact: full amount into the vault, transfer_checked, mint check.
- pay_payee (was pay_supplier): vault -> Pact.payee only; WrongPayee otherwise.
Acceptance: over-limit fails at L1 (100), L2 (250), L3 (500); payout to any
other wallet fails; borrower token balance never increases.
Tests: create/confirm/fund/pay happy path + over_limit_fails_per_level +
wrong_payee_fails + unverified_fails.
```

### 1.4 Cobros (Sáb 12:15 – 1:00 AM; cuotas y cierre semanal pueden quedar en pantalla)

```text
PHASE 1.4 - REPAYMENT.
- repay_split: every QR / payment-link payment splits atomically (funder share
  capped at outstanding - pending_repayment, fee, rest to borrower) and updates
  PactEscrow.outstanding / repaid. Nonce = receipt PDA replay guard.
- record_offchain_income (was record_offchain_sale): Pago Movil / cash /
  BankTransfer, reserves the obligation, moves no tokens.
- income_close (was daily_close): Daily or Weekly period (Caracas yyyymmdd;
  weekly = Monday), transfers exactly the reserved legs, records on_time.
- pay_installment: FixedInstallments only, amount >= installment_amount (or
  remaining), advances next_due_at.
Acceptance: balance after each payment equals the expected math; double settle
fails; short installment fails (InstallmentTooSmall).
Tests: rail A split, rail B record+close, weekly close, installment happy +
short.
```

### 1.5 Niveles y congelamiento (Sáb 1:00 – 1:40 AM)

```text
PHASE 1.5 - DETERMINISTIC LEVELS AND FREEZE (spec 002 section 7.3).
- evaluate_pact: permissionless. Repaid and all closes/installments on time ->
  on_time_payments += 1, closed_pacts += 1, level + 1 (max 5),
  limit = level_limits[level]. Any close/installment past due ->
  late_payments += 1, frozen = true, Pact Frozen. Defaulted -> defaults += 1,
  level - 1 (min 0), locked = true. Otherwise no change. Must be idempotent.
- freeze_line: compliance authority; manual freeze and release (unfreeze /
  unlock) with its own event. Payments still land while frozen; a payment
  never unfreezes.
- Remove update_score (replaced by evaluate_pact).
Acceptance: the four rule cases and idempotency observed in tests.
Tests: level_up_on_time, late_freezes, default_downgrades_and_locks,
evaluate_is_idempotent, frozen_line_rejects_draw, repayment_lands_while_frozen.
```

### 1.6 Eventos (Sáb 1:40 – 2:00 AM; los puntos quedan fuera)

```text
PHASE 1.6 - EVENTS AND OPTIONAL POINTS.
- Exactly one Anchor event per state change, no PII, the 17 events in spec 002
  section 7.5 (spec 003 adds 16 more in Phases 1M/1A: 33 total).
- Optional (skip if behind): init_reputation_mint creates a Token-2022 mint
  with the NonTransferable extension, mint authority PDA ["points-authority"];
  evaluate_pact mints points per on-time Pact when Config.points_enabled.
Acceptance: every instruction emits its event (test asserts on logs); if
points are on, a transfer of points fails.
Tests: events_emitted_per_instruction, points_minted_once,
points_not_transferable.
```

---

## Fase 1M: catálogo de proveedores + custodia (Sáb 2:00 – 5:30 AM, solo localnet)

**Qué es, en corto:** lo que pidió Rafael. Carmen no pide «plata»: pide 40 forros de un proveedor verificado del catálogo. El fondeador ve exactamente qué SKU financia. El dinero queda en custodia del programa y el proveedor solo cobra cuando Carmen confirma que llegó bien y es lo que pidió. Si no envía, el dinero vuelve solo. Si hay problema, decide el oficial.

```text
PHASE 1M - SUPPLIER CATALOG + DELIVERY ESCROW (spec 003, tasks G11-G19). Local
only. This is Rafael's centerpiece: a Pact tied to one purchase from another
business listed on Fiapact, full traceability for the funder, Binance-P2P-style
custody released only after the borrower confirms the goods are right.
1. G11: MarketConfig PDA ["market-config"] + initialize_market(ship_window_secs,
   confirm_window_secs, dispute_window_secs, max_order_lines=4) and
   agents_paused. Append enums: PurposeKind::CatalogOrder, PactState::Cancelled,
   SupplierCategory, SupplierStatus, ListingUnit, OrderOrigin, OrderState,
   DisputeReason, RestockFunding. Windows are design values (TBD); tests and
   demo use short fixture windows.
2. G12: SupplierProfile ["supplier", owner] + register_supplier (compliance
   authority only; flag + verification_hash + screening_hash, NO PII) +
   set_supplier_status.
3. G13: Listing ["listing", supplier, index] + create_listing (sku_code,
   title_hash, unit, unit_price, qty_available, min_order_qty,
   lead_time_hours, version).
4. G14: PurchaseOrder ["po", borrower, index] with order vault
   ["order-vault", po] / authority ["order-authority", po]; create_order with
   1-4 lines from ONE supplier; checks in spec 003 section 6 (attested borrower,
   active supplier, listing qty, total <= level limit; for a catalog Pact:
   amount == total, purpose_hash == lines_hash, payee == supplier). Reserve qty.
5. G15: escrow_order (anyone; Pact Funded -> moves exactly total from the Pact
   vault to the order vault). pay_supplier/pay_payee fails with UseOrderEscrow
   for CatalogOrder Pacts. SDK will bundle fund_pact + escrow_order.
6. G16: mark_shipped (supplier, before ship_by, optional shipment_hash);
   confirm_delivery (BORROWER ONLY, optional evidence_hash) releases the whole
   escrow to supplier.settlement in the same instruction and adds units to
   InventoryPosition (create it in 1A or here as a minimal stub).
7. G17: expire_order (anyone): Escrowed past ship_by -> refund to source vault
   -> funder, Pact Cancelled, borrower level untouched; Shipped, no dispute,
   past confirm_by -> auto-release to supplier (no level-up credit).
8. G18: open_dispute (borrower or supplier, Shipped, before confirm_by, reason
   + evidence hash) and resolve_dispute (compliance authority; supplier_bps 0
   or 10000 in the MVP; refund leg to source, release leg to supplier).
9. G19: evaluate_pact: a catalog Pact levels up only if repaid on time AND its
   order was released by confirm_delivery AND the borrower lost no dispute.
10. Events 18-29 for these instructions (spec 003 section 12), no PII.
Invariants to prove with tests (spec 003 section 4): an escrow pays out only to
the supplier's settlement ATA or back to po.source_vault; transfer_checked
with the config mint everywhere.
Tests: catalog_pact_full_path, not_shipped_refunds_funder,
silent_borrower_auto_releases, dispute_borrower_wins, dispute_supplier_wins,
level_up_requires_confirmed_delivery, pay_payee_rejected_for_catalog_pact,
release_to_other_address_fails, refund_to_other_address_fails,
supplier_cannot_confirm_delivery, order_over_level_limit_fails,
order_hash_mismatch_fails, frozen_supplier_new_order_fails,
dispute_after_window_fails, double_release_fails, wrong_mint_fails.
Acceptance: all of the above green locally; each instruction asserts its event.
Commit per task (G11..G19), explicit paths only.
```

---

## Fase 1A: agente de reposición on-chain (Sáb 5:30 – 7:30 AM, solo localnet)

**Qué es, en corto:** el agente puede mover dólares digitales solo para reponer lo que de verdad se vendió, con la plata de las ventas de quien pide, dentro de topes que el programa revisa (SKU, proveedor, tope por pedido y por día, nivel). Nunca puede mandar dinero a una dirección cualquiera ni confirmar entregas. Tres botones de apagado: quien pide, el oficial y la plataforma.

```text
PHASE 1A - RESTOCK AGENT, ON-CHAIN PART (spec 003 section 11, tasks G20-G23).
Local only. An agent may move stablecoins on its own to restock what actually
sold, but only inside a policy the program enforces.
1. G20: InventoryPosition ["inventory", borrower, listing] (on_hand,
   sold_since_restock, sold_verified, sold_declared, delivered_total, oversold,
   open_order_qty) + record_sku_sale(listing, qty, receipt?): with a rail-A
   receipt PDA = verified (reuse guard: ReceiptAlreadyTagged); without =
   declared. Emits SkuSold.
2. G21: restock reserve vault ["restock-vault", borrower], authority
   ["restock-authority", borrower]; fund_restock_reserve(amount) by the
   borrower. It holds the borrower's OWN money (her sales), never the funder's.
3. G22: RestockPolicy ["restock-policy", borrower]: agent pubkey, up to 4
   policy lines {listing, reorder_point, max_qty, units_per_sale_milli},
   per_order_cap, daily_cap (both <= current level limit), max_open_orders,
   require_verified_sales, active/revoked. set_restock_policy (borrower),
   revoke_restock_policy (borrower or compliance; terminal),
   set_agents_paused (platform or compliance; global kill switch).
   Individual kind fails with KindNotAllowedForAgent.
4. G23: agent_place_order(policy_line_index, qty), signer = policy.agent, with
   every guard in spec 003 section 11.3: policy active and not revoked, not
   paused, borrower attested/not frozen/not locked, listing in policy and
   active, supplier Active, on_hand <= reorder_point, open_order_qty == 0,
   qty <= units sold since last restock (verified only if required),
   qty <= max_qty, min_order_qty, qty_available, total <= per_order_cap and
   <= level limit, spent_today + total <= daily_cap (Caracas day), reserve
   balance >= total. Moves reserve -> new order vault and creates the PO in
   Escrowed with origin RestockAgent. Emits OrderPlaced + OrderEscrowed.
5. Events 30-33 (SkuSold, RestockPolicySet, RestockPolicyRevoked,
   AgentsPausedChanged).
Tests: agent_restocks_what_sold, agent_cannot_confirm_delivery,
agent_unlisted_sku_fails, agent_exceeds_sold_fails,
agent_above_reorder_point_fails, agent_daily_cap_fails,
agent_over_level_limit_fails, agent_when_paused_fails,
agent_after_revoke_fails, agent_individual_kind_fails,
receipt_reused_for_sku_fails. Also prove there is no instruction the agent
key can sign that moves funds anywhere except into an order escrow.
Acceptance: all green locally. If time is short, finish G20-G23 with the
minimum guards first (policy, listing, caps, sold, escrow-only), then add the
rest.
```

---

## Fase 2: upgrade en devnet (Sáb 8:00 – 9:00 AM) · **GO de Rafael requerido**

**Qué es, en corto:** el programa ya está en devnet (v3). Esto sube la versión nueva con el mismo ID. Si el catálogo no está verde, se sube el núcleo y el catálogo va en un segundo upgrade.

```text
PHASE 2 - DEVNET UPGRADE. Only after Rafael writes "GO deploy" (or
"GO upgrade"). While waiting, keep working on Phases 3-5 against localnet.
1. The program already exists on devnet at
   2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G. This is an UPGRADE with the
   same program id; declare_id! and Anchor.toml already match; verify with
   `anchor keys list`. The program keypair stays in target/deploy
   (git-ignored), never committed.
2. Check the upgrade authority wallet has enough devnet SOL (faucet if not).
3. anchor build && anchor upgrade (or anchor deploy) --provider.cluster devnet.
   Deploy only what is green. If 1M/1A are not green yet, upgrade with the v4
   core now and do a second upgrade later (each needs its own GO).
4. Run initialize_market on devnet with fixture windows; if Config needs new
   fields, use the MarketConfig PDA, never a layout break on Config.
5. Record program id, upgrade signature, slot and explorer links in
   docs/STATUS.md and README.md section 4. Commit only those docs.
Acceptance: `solana program show <ID> --url devnet` shows the new deployed
slot; README and STATUS show the signature. No push without "GO push".
```

---

## Fase 3: SDK, scripts de demo y servicio del agente (Sáb 9:00 – 11:00 AM)

```text
PHASE 3 - SDK, DEMO SCRIPTS AND THE RESTOCK AGENT SERVICE.
1. packages/sdk mirrors the new IDL: builders/readers for all new
   instructions and accounts (spec 002 + spec 003 15-34), event decoding for
   all 33 events, keep check-discriminators passing. Builder
   fundAndEscrow() bundles fund_pact + escrow_order in one transaction.
2. scripts/demo-devnet.ts: Carmen core path (register -> create -> confirm
   -> fund -> pay -> QR splits -> close -> evaluate).
3. scripts/seed-catalog.ts (G28): fictional suppliers Distribuidora Aurora
   (phone accessories), Empaques del Valle (packaging), Instituto Cardon
   (course seat, unit Seat), with listings; every price and qty is a fixture
   value labelled test data. Idempotent.
4. scripts/demo-catalog.ts (G25): Carmen orders 40 phone cases (fixture:
   40 x 2.00 = 80.00 within level 1) -> confirm_terms -> Luis funds + escrow ->
   Aurora ships -> Carmen confirms -> released -> 30 QR sales tagged with the
   SKU -> stock 10. Variant flags: --not-shipped (expiry refund),
   --dispute borrower|supplier.
5. services/restock-agent (G26): TypeScript, deterministic loop from spec 003
   section 11.2; --dry-run prints the decision and the reasons; --once places
   at most one order; loop mode every N seconds. Reads the agent key path from
   an env var (file outside the repo; creating it is a GO gate: until then use
   a localnet throwaway key generated in a temp dir outside the repo). Writes
   one plain-language Spanish explanation per decision built from the same
   numbers the program checks; an optional LLM may rephrase but never change a
   number. With agents_paused it does nothing and says so.
Acceptance: each script prints every signature with an explorer link
(localnet first, devnet after the upgrade); the agent --once places exactly
one escrowed order after the 30 sales and refuses a second one.
```

---

## Fase 4: apps + auditoría (Sáb 11:00 AM – 4:30 PM)

**Qué es, en corto:** las pantallas. Quien pide nunca ve «wallet» ni «blockchain». El fondeador ve el rastro de su dinero por SKU. El proveedor ve la plata en custodia antes de enviar.

```text
PHASE 4 - APPS + AUDIT (Next.js, devnet).
A. apps/merchant (rename to apps/borrower only under option A): onboarding by kind (shop /
   entrepreneur / salaried person), upload purpose + payee + income proof
   (seeded exports, labelled as test data), proposal card (level, limit, %, or
   installment), Pact status, QR checkout, Pago Movil/cash record, close (daily
   or weekly), installment, level and points. Spanish copy, no "wallet" /
   "blockchain" in user-facing strings (add a grep test).
B. apps/web funder panel: email login (Pollar if integrated, otherwise a
   labelled demo login), marketplace of named Pacts (kind, level, purpose,
   payee), fund, portfolio with repaid / outstanding. No return figures.
C. apps/web/app/audit: public page, reads program signatures
   (getSignaturesForAddress), decodes events, one row per event with
   https://explorer.solana.com/tx/<sig>?cluster=devnet; filter by Pact or
   borrower PDA.
Acceptance (core): the full Carmen path runs from the UI on devnet; Yusmary path
(weekly close) runs; the audit page lists every event of that Pact with
working links.
D. Catalog (spec 003): borrower screens "Comprar para vender" (catalog by
   category, listing detail with price/qty/lead time, plain proposal card),
   order status ("Pagado y en custodia", "Enviado", "Llego bien, es lo que
   pedi" / "Hay un problema" with optional photo -> evidence hash),
   "Reponer solo lo que vendo" (policy: SKU, reorder point, max per order,
   max per day, reserve deposit, big OFF button), and an agent activity list
   with its plain sentences. No wallet/blockchain words (grep test).
E. Supplier view (inside apps/web if time is short): orders in custody with
   the escrow balance visible, "Marcar enviado", listings, counters.
F. Funder Pact card with SKU lines, supplier KYB badge and counters; Pact
   detail with the money trail (funded -> custody -> shipped -> released /
   refunded -> repayments) and the per-SKU view; every row links to the
   devnet explorer.
G. Officer screen: confirm terms, open disputes with the three hashes
   (listing title, shipment, evidence), award all to supplier or all back,
   pause all agents, revoke one policy.
H. Audit page: add the money trail and per-SKU view, the "agente" label on
   agent orders, and a Check button that recomputes lines_hash and the level
   from events.
Acceptance (catalog): the full Carmen forros path runs from the UI; the
agent's reorder shows up on the audit page with its explorer link; the OFF
button stops the next agent run.
```

---

## Fase 5: KYC/KYB/AML en sandbox (Sáb 12:00 – 3:00 PM, en paralelo)

**Qué es, en corto:** verificación de quien pide, del fondeador y ahora del proveedor, sin datos reales. Todo simulado y dicho así.

```text
PHASE 5 - KYC/AML SANDBOX (mocked, documented).
- services/attestor: a small issuer that takes a test KYC/KYB file, hashes it
  with a salt kept off chain, runs mocked screening (sanctions list + wallet
  screening against a demo list), and calls register_borrower /
  register_funder as the compliance authority. Fail closed if screening is
  unavailable.
- Document the mock clearly in docs/compliance.md and on screen ("simulado").
- Never store real IDs; fixtures only.
- Supplier KYB (G29): same issuer registers suppliers with register_supplier
  after a mocked KYB + sanctions/PEP + wallet screening of the company and its
  representative; a deny-listed demo supplier is refused; fail closed.
Acceptance: a test borrower on the demo deny-list is blocked; a clean one gets
kyc_attested = true; a clean supplier gets kyb_attested = true;
nothing personal reaches the chain or the repo.
```

---

## Fase 6: opcionales + ensayo (Sáb 4:30 – 6:00 PM)

Solo si lo central está verde.

```text
PHASE 6 - OPTIONAL + REHEARSAL, in this order, stop when time runs out.
0. Rehearse the full demo twice on mobile data, off the venue wifi (S12).
1. Solana Pay transaction request endpoint for repay_split (the client cannot
   alter the split). 
2. Notices: WhatsApp text + ElevenLabs voice note for funded / % paid / close
   pending / installment due / level up (feature-flagged, test numbers only).
3. Level/terms AI helper (S8): proposes level, amount, % or installment and
   explains movements; waits for human confirmation; has no signer and moves
   no money. (Different from the restock agent, which is core v5.)
4. Stretch from spec 003 section 17: update_listing, cancel_order,
   withdraw_reserve, partial dispute split, SKU tags inside the Solana Pay
   request, Yusmary recipe factor.
Acceptance: each one demonstrated live once, or removed from README claims.
```

---

## Fase 7: video, README, push y envío (Sáb 6:00 – 11:00 PM)

```text
PHASE 7A - VIDEO + README (Sat 6:00-9:30 PM).
- Record per docs/demo-script.md (incl. the v5 beats, spec 003 section 15):
  master under 3:00, Pollar cut under 2:00 if
  claimed. "Devnet" and "test data" visible and said. Every claim has an
  explorer shot.
- README: built / demo-only / roadmap table updated to the truth (catalog,
  escrow and agent marked exactly as built, localnet-only, or roadmap), program ID,
  explorer links, video link placeholder, sourced figures only.
Acceptance: video file exported; README has no TBD where a real value exists.
```

```text
PHASE 7B - PUSH + SUBMISSION. GO DE RAFAEL REQUERIDO for each step.
The repo already exists and is public (origin = github.com/raor00/fiapact).
1. Secret scan of the full history and of the working tree (keys, seeds,
   .env, keypair JSON, API tokens). Must be clean; paste the commands and
   results.
2. Only after "GO push": git push origin main (no force, no --no-verify). If
   the push is rejected because origin moved, stop and report; never force.
3. Only after "GO envio": submit on the hackathon dashboard with repo URL,
   program ID, video, track claims (only what runs; catalog/agent claimed
   only if live on devnet, otherwise described as localnet demo).
Target: submitted by Sat 11:00 PM Caracas. Internal hard limit: Sun 2:00 AM
Caracas until the dashboard confirms the real time.
```

---

## Checklist según cómo evalúan

Pesos según lo indicado a Trompi: **60 % revisión de código con IA** y **40 %
jueces locales (contexto Venezuela)**. ⚠️ Confirmar en el dashboard.

**Revisión de código con IA (60 %)**

- [ ] Un solo programa Anchor, desplegado en devnet, ID en el README.
- [ ] Nada de código falso: cada instrucción hace lo que dice la doc.
- [ ] Tests que corren y pasan (`anchor test`), incluidos los negativos (límite por nivel, payee equivocado, congelamiento, idempotencia).
- [ ] Reglas de nivel deterministas y on-chain (`evaluate_pact`).
- [ ] Escrow PDA, `transfer_checked`, chequeo de mint, sin claves en el repo.
- [ ] Un evento por cambio de estado y la página de auditoría con enlaces al explorador.
- [ ] Custodia de la orden: solo sale al proveedor o de vuelta a la fuente; solo quien pide confirma; tests negativos del agente (SKU fuera de la política, más de lo vendido, topes, pausa, revocado).
- [ ] README claro: qué está construido, qué es demo y qué es roadmap.
- [ ] Commits pequeños y legibles; `AGENTS.md` y specs en el repo.

**Jueces locales, contexto Venezuela (40 %)**

- [ ] Se entiende en una frase: «te paga lo que ya cuadraste, directo al proveedor, y lo devuelves con lo que te entra».
- [ ] Los tres perfiles: Carmen (bodega), Yusmary (emprendedora), Andreína (quincena).
- [ ] Se entiende la custodia tipo Binance P2P: «el proveedor cobra cuando tú confirmas que llegó bien».
- [ ] El agente repone solo lo vendido, con la plata de las ventas, y se apaga con un botón.
- [ ] Pago Móvil y efectivo resueltos con el cierre, no solo USDC.
- [ ] Cifras con fuente: Findex 2024 (13,8 % crédito formal vs 25,6 % familia/amigos), ENCOVI 2024 (41,2 % por cuenta propia).
- [ ] Compliance honesto: KYC/KYB, sanciones, tope de US$100 en nivel 1, socio con licencia para producción, riesgo del perfil personal dicho de frente.
- [ ] Demo en vivo en devnet que no dependa del wifi del lugar.

---

## Lo que Rafael tiene que decidir

1. **Opción A o B de la spec 002.** Recomendado ahora: **B** (agregar campos, no renombrar), por tiempo y porque el programa ya está desplegado.
2. **USDT o USDC de prueba** (spec 003 §1.1). Recomendado: USDC devnet, que ya está conectado; en el texto, «dólares digitales de prueba»; USDT queda como configuración para producción.
3. **Alcance del sábado:** catálogo + custodia + agente on-chain (recomendado) o solo catálogo + custodia.
4. **De dónde sale la plata del agente:** solo de las ventas de quien pide (recomendado). Que use una línea del fondeador queda como roadmap.
5. **Ventanas:** 72 h para enviar y 48 h para confirmar (propuestas, por definir); la demo usa ventanas cortas de prueba.
6. **Andreína:** compra del cupo del curso en el catálogo, en vivo o solo en pantalla. Recomendado: pantalla.
7. **GO de upgrade en devnet** (sábado 8:00 AM o cuando esté verde) y **GO de la llave del agente** (llave aparte, fuera del repo).
8. **GO de push** (cada vez) y **GO de envío**. Ojo: el repo ya es público, así que cada push muestra la spec 003 antes del envío.
9. **Confirmar la hora límite** en el dashboard.
