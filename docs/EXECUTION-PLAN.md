# Fiapact: plan de ejecución (para pegar en el agente de código)

**Versión 1 · viernes 27 de noviembre de 2026, 4:30 PM hora de Caracas (UTC-4).**
Para Devin, T3 o Cursor. Las explicaciones están en español para Rafael; los
prompts para el agente van en inglés, listos para copiar y pegar.

> **Fecha límite:** domingo 29 de noviembre, **7:00 AM hora de París = 2:00 AM
> hora de Caracas**. ⚠️ **Hay que confirmarla en el dashboard del hackathon**
> antes de planificar en serio. Este plan apunta a **enviar el sábado 28 a las
> 11:00 PM de Caracas**, para dejar 3 horas de margen.

**Dónde estamos hoy (verificado en la Mac a las 4:25 PM):** el repo local
`~/Documents/GitHub/Dev3Pack/fiapact` ya tiene el programa v3 (solo comercio)
escrito, y compila con anchor-cli 1.2.2. Hay otro agente trabajando ahí
(commits de build y tests). La v4 (comercio, emprendedor y persona) y la v4.1
(niveles on-chain, puntos y auditoría) están **diseñadas** en
`specs/002-borrower-generalization.md`, pero todavía no están en el código. No
hay nada desplegado, no hay remoto y no se ha enviado nada.

**Pasos que necesitan el GO de Rafael** (el agente debe parar y preguntar):
deploy a devnet · crear el repo de GitHub o hacer push · hacer el repo público ·
enviar al hackathon · cualquier publicación que nombre a Fiapact.

---

## Línea de tiempo (hora de Caracas)

> **Plazo real de envío (kickoff 27 Nov).** La slide de Dev3Pack dice **domingo 29 a
> las 07:00 UTC**, sin prórroga. Las notas de Rafael dicen 7AM París / 2AM Caracas, y
> eso no coincide ni con la slide ni consigo mismo (7AM París = 03:00 Caracas), y el
> dashboard todavía no está confirmado. Por eso este plan apunta al instante más
> temprano posible: **listo a las 02:00 Caracas del domingo**. Todo lo de abajo sigue
> sirviendo como margen, no como fecha límite. Fuente y lista completa de datos del
> kickoff: `docs/tasks.md` § Kickoff facts ([video](https://www.youtube.com/watch?v=yqjWEMdvfgg)).


| Bloque | Cuándo | Fase | Resultado |
| --- | --- | --- | --- |
| A | Vie 4:30 PM – 6:00 PM | **0. Setup** | Toolchain verificado, wallet de devnet aparte, USDC de prueba |
| B | Vie 6:00 PM – Sáb 1:00 AM | **1. Programa Anchor** (spec 002 + §7) | Programa v4.1 compilando, tests verdes en local |
| — | Sáb 1:00 AM – 7:30 AM | Dormir | — |
| C | Sáb 7:30 AM – 9:00 AM | **2. Deploy a devnet** (**GO de Rafael requerido**) | Program ID en el README y en el explorador |
| D | Sáb 9:00 AM – 11:00 AM | **3. SDK** | Builders y lectores al día con el IDL |
| E | Sáb 11:00 AM – 5:00 PM | **4. App de quien pide + panel del fondeador + auditoría** | El flujo completo corre en devnet |
| E' | Sáb 1:00 PM – 4:00 PM (en paralelo) | **5. KYC/AML sandbox** | Emisor de atestaciones y screening simulados, documentados |
| F | Sáb 5:00 PM – 7:00 PM | **6. Opcionales** (QR Solana Pay, avisos, agente IA) | Solo lo que corra de verdad |
| G | Sáb 7:00 PM – 10:00 PM | **7. Video + README** | Video de menos de 2–3 min, README construido / demo / roadmap |
| H | Sáb 10:00 PM – 11:00 PM | **7. Repo público + envío** (**GO de Rafael requerido**) | Enviado |
| — | Sáb 11:00 PM – Dom 2:00 AM | Margen | Solo arreglos de emergencia |

**Orden de recorte si se atrasa:** (1) sacar el agente IA y los avisos; (2)
mostrar a Andreína (persona) solo como pantalla; (3) dejar los puntos de
reputación apagados; (4) quedarse con un solo riel de cobro (QR). **Nunca se
recorta:** programa desplegado, escrow que le paga al proveedor, nivel calculado
on-chain, eventos y página de auditoría.

**Red de seguridad:** si a las 10:00 AM del sábado la v4.1 no compila, se
despliega la v3 que ya compila (con el GO de Rafael) y se sigue trabajando sobre
ella.

---

## Prompt maestro (pegar primero, una sola vez)

```text
You are the coding agent for Fiapact, a Solana devnet pilot for the Dev3Pack
Global Hackathon (Nov 27-29, 2026). Work only in
~/Documents/GitHub/Dev3Pack/fiapact on branch main.

Read first, in this order: AGENTS.md, specs/002-borrower-generalization.md
(including section 7), docs/architecture.md section 0, docs/data-model.md
section 1b, docs/tasks.md (G1-G10), docs/compliance.md, docs/EXECUTION-PLAN.md.

HARD RULES. Breaking any of them means stop and report:
1. Devnet or localnet only. No mainnet RPC, mint or asset anywhere, ever.
2. Never write a private key, seed phrase, keypair JSON, API key or token into
   any file in the repo, a commit, a log or a message. Keys live only in
   environment variables or in a keypair file OUTSIDE the repo (for example
   ~/.config/solana/fiapact-devnet.json). .gitignore must keep *keypair*.json,
   id.json and .env* out.
3. No git remote, no push, no GitHub repo, no public repo, no hackathon
   submission without an explicit "GO" from Rafael in this chat.
4. No `anchor deploy` without an explicit "GO" from Rafael.
5. Do not reveal Fiapact publicly (no posts, no public gists, no public
   issues, no public repo) before the submission.
6. Test data and fictional personas only (Carmen, Yusmary, Andreina). Never
   invent figures: every number needs a source or "TBD".
7. Product copy never says bank, finance company, yield, return, investors,
   personal loan or consumer credit. Borrower UI never says wallet or
   blockchain.
8. Another agent may be committing in this repo. Before each commit run
   `git status` and `git log -3`, stage only the files you changed (never
   `git add -A`), never `--amend` a commit you did not create, never
   `reset --hard`, never `--no-verify`.
9. One reviewable unit per commit, Conventional Commits, tests with behavior.

Definition of done for every task: the acceptance criterion is observed (a
command output you paste), `anchor build` is clean, the relevant tests pass,
no secret pattern in `git diff`, `git remote -v` is still empty.

Work phase by phase. At the end of each phase, print: what changed, the
commits, the test output, and what is blocked. Then wait for the next prompt.
```

---

## Fase 0: setup (Vie 4:30 PM – 6:00 PM)

**Qué es, en corto:** dejar la máquina lista y una wallet de devnet aparte, que
no sea ninguna wallet personal. Versiones vistas hoy en la Mac: anchor-cli
1.2.2, solana-cli 4.4.1, rustc 1.100.0, Node 26.7, pnpm 11.10.

```text
PHASE 0 - SETUP. No deploy, no remote.
1. Print versions: anchor --version, solana --version, rustc --version,
   node -v, pnpm -v. Confirm Anchor.toml anchor_version matches the CLI and
   remove the TODO(verify) once it does. cluster must be "devnet".
2. Devnet wallet, separate from any personal wallet:
   solana-keygen new --no-bip39-passphrase -o ~/.config/solana/fiapact-devnet.json
   (OUTSIDE the repo; never print the seed phrase into the chat or a file).
   solana config set --url https://api.devnet.solana.com --keypair ~/.config/solana/fiapact-devnet.json
   Ask Rafael before running keygen if this file does not exist yet.
3. Devnet SOL: solana airdrop 2 (or the web faucet https://faucet.solana.com if
   rate-limited). Devnet USDC: https://faucet.circle.com (Solana devnet), mint
   4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU.
4. If available, load the Solana agent skills / docs for Anchor 1.2.2 and
   Token-2022 into your context. Do not install global tools without asking.
5. Run `anchor build` and `pnpm test:anchor` (or `anchor test`) on the current
   code and paste the result. This is the baseline.
6. Verify .gitignore covers .env*, *keypair*.json, id.json, target/.
Acceptance: versions printed; baseline build result pasted; devnet wallet
exists outside the repo with SOL; git status shows no key material.
```

---

## Fase 1: programa Anchor (Vie 6:00 PM – Sáb 1:00 AM)

**Qué es, en corto:** pasar el programa de «solo comercio» a «cualquiera que
genere ingresos», con niveles que se ganan pagando, todo on-chain. Se hace en 6
entregas pequeñas, cada una con su commit y sus tests. Rafael decidió (o debe
decidir) la opción A de la spec 002: renombrar ahora (merchant → borrower,
supplier → payee). Si dice B, solo se agregan campos.

### 1.1 Cuentas y Config (Vie 6:00 – 7:30 PM)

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

### 1.2 Alta y atestación (Vie 7:30 – 8:30 PM)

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

### 1.3 Pact, límite y escrow (Vie 8:30 – 10:00 PM)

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

### 1.4 Cobros (Vie 10:00 – 11:30 PM)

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

### 1.5 Niveles y congelamiento (Vie 11:30 PM – Sáb 12:30 AM)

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

### 1.6 Eventos y puntos (Sáb 12:30 – 1:00 AM; los puntos son opcionales)

```text
PHASE 1.6 - EVENTS AND OPTIONAL POINTS.
- Exactly one Anchor event per state change, no PII, the 17 events in spec 002
  section 7.5.
- Optional (skip if behind): init_reputation_mint creates a Token-2022 mint
  with the NonTransferable extension, mint authority PDA ["points-authority"];
  evaluate_pact mints points per on-time Pact when Config.points_enabled.
Acceptance: every instruction emits its event (test asserts on logs); if
points are on, a transfer of points fails.
Tests: events_emitted_per_instruction, points_minted_once,
points_not_transferable.
```

---

## Fase 2: deploy a devnet (Sáb 7:30 – 9:00 AM) · **GO de Rafael requerido**

**Qué es, en corto:** subir el programa a devnet (dinero de prueba) y poner la
dirección en el README. Es lo que más pesa con los jurados: en mayo, 29 de los 30
proyectos del Top 30 tenían un programa desplegado.

```text
PHASE 2 - DEVNET DEPLOY. Only after Rafael writes "GO deploy".
1. anchor keys list; make sure declare_id! and Anchor.toml match. The program
   keypair stays in target/deploy (git-ignored), never committed.
2. anchor build && anchor deploy --provider.cluster devnet
3. Run initialize_platform on devnet with the example level limits.
4. Put the program ID, the Config PDA and explorer links
   (https://explorer.solana.com/address/<ID>?cluster=devnet) in README.md
   section 4. Commit only README.md and Anchor.toml/lib.rs id changes.
Acceptance: the address resolves on the devnet explorer as an executable
program; README shows it.
```

---

## Fase 3: SDK (Sáb 9:00 – 11:00 AM)

```text
PHASE 3 - SDK. packages/sdk mirrors the deployed IDL.
- Rename builders/readers per spec 002 section 4 (14 instructions), add
  readers for BorrowerProfile, Config.level_limits, events decoding.
- Keep check-discriminators.mjs passing against the new instruction names.
- Add a tiny devnet script (scripts/demo-devnet.ts) that runs the full Carmen
  path with test data: register -> create -> confirm -> fund -> pay_payee ->
  2 QR splits -> close -> evaluate. Keys from env / keypair path only.
Acceptance: the script prints every signature with an explorer link; check
passes.
```

---

## Fase 4: app de quien pide + panel del fondeador + auditoría (Sáb 11:00 AM – 5:00 PM)

**Qué es, en corto:** las pantallas. Quien pide nunca ve «wallet» ni
«blockchain». El fondeador entra con correo. La página de auditoría es pública.

```text
PHASE 4 - APPS (Next.js, devnet).
A. apps/borrower (rename apps/merchant): onboarding by kind (shop /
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
Acceptance: the full Carmen path runs from the UI on devnet; Yusmary path
(weekly close) runs; the audit page lists every event of that Pact with
working links.
```

---

## Fase 5: KYC/AML en sandbox (Sáb 1:00 – 4:00 PM, en paralelo)

**Qué es, en corto:** mostrar que hay verificación sin manejar datos reales. Todo
es simulado y debe decirse así.

```text
PHASE 5 - KYC/AML SANDBOX (mocked, documented).
- services/attestor: a small issuer that takes a test KYC/KYB file, hashes it
  with a salt kept off chain, runs mocked screening (sanctions list + wallet
  screening against a demo list), and calls register_borrower /
  register_funder as the compliance authority. Fail closed if screening is
  unavailable.
- Document the mock clearly in docs/compliance.md and on screen ("simulado").
- Never store real IDs; fixtures only.
Acceptance: a test borrower on the demo deny-list is blocked; a clean one gets
kyc_attested = true; nothing personal reaches the chain or the repo.
```

---

## Fase 6: opcionales (Sáb 5:00 – 7:00 PM)

Solo si las fases 1–5 están verdes. A cada premio se opta solo si de verdad corre.

```text
PHASE 6 - OPTIONAL, in this order, stop when time runs out.
1. Solana Pay transaction request endpoint for repay_split (the client cannot
   alter the split). 
2. Notices: WhatsApp text + ElevenLabs voice note for funded / % paid / close
   pending / installment due / level up (feature-flagged, test numbers only).
3. AI agent: proposes level, amount, % or installment and explains movements;
   waits for human confirmation; has no signer and moves no money.
Acceptance: each one demonstrated live once, or removed from README claims.
```

---

## Fase 7: video, README, repo público y envío (Sáb 7:00 – 11:00 PM)

```text
PHASE 7A - VIDEO + README (Sat 7:00-10:00 PM).
- Record per docs/demo-script.md: master under 3:00, Pollar cut under 2:00 if
  claimed. "Devnet" and "test data" visible and said. Every claim has an
  explorer shot.
- README: built / demo-only / roadmap table updated to the truth, program ID,
  explorer links, video link placeholder, sourced figures only.
Acceptance: video file exported; README has no TBD where a real value exists.
```

```text
PHASE 7B - PUBLIC REPO + SUBMISSION. GO DE RAFAEL REQUERIDO for each step.
1. Secret scan of full history (keys, seeds, .env, keypair JSON). Must be clean.
2. Only after "GO repo": create the GitHub repo, add remote, push main.
3. Only after "GO público": make it public.
4. Only after "GO envío": submit on the hackathon dashboard with repo URL,
   program ID, video, track claims (only what runs).
Target: submitted by Sat 11:00 PM Caracas. Hard limit per dashboard (confirm):
Sun 2:00 AM Caracas.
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
- [ ] README claro: qué está construido, qué es demo y qué es roadmap.
- [ ] Commits pequeños y legibles; `AGENTS.md` y specs en el repo.

**Jueces locales, contexto Venezuela (40 %)**

- [ ] Se entiende en una frase: «te paga lo que ya cuadraste, directo al proveedor, y lo devuelves con lo que te entra».
- [ ] Los tres perfiles: Carmen (bodega), Yusmary (emprendedora), Andreína (quincena).
- [ ] Pago Móvil y efectivo resueltos con el cierre, no solo USDC.
- [ ] Cifras con fuente: Findex 2024 (13,8 % crédito formal vs 25,6 % familia/amigos), ENCOVI 2024 (41,2 % por cuenta propia).
- [ ] Compliance honesto: KYC/KYB, sanciones, tope de US$100 en nivel 1, socio con licencia para producción, riesgo del perfil personal dicho de frente.
- [ ] Demo en vivo en devnet que no dependa del wifi del lugar.

---

## Lo que Rafael tiene que decidir

1. **Opción A o B de la spec 002** (renombrar ahora o solo agregar campos). Recomendado: A.
2. **GO de deploy** a devnet (sábado 7:30 AM, o antes como red de seguridad con la v3).
3. **Andreína en vivo o solo en pantalla.**
4. **Puntos de reputación:** sí o no para el fin de semana.
5. **GO de repo, GO de público y GO de envío** (sábado por la noche).
6. **Confirmar la hora límite** en el dashboard.
