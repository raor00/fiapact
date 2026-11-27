# Fiapact core implementation spec — final execution spec

Status: final implementation spec. Consolidated by the orchestrator after Gemini Neon completed the design refutation in its Paseo transcript but timed out before writing the file. Neon's rejected/confirmed points are incorporated below. DeepSeek must implement this file exactly or stop and report a contradiction.

> **Addendum (2026-11-27, after execution).** This spec was implemented work unit by
> work unit (`ce02802` … `5f6d44b`). Checked against the code before committing the
> file: twelve instructions exist, `PactEscrow.pending_repayment` and
> `Pact.next_sale_nonce` are in place, the vault is the `pact-vault` PDA owned by the
> `pact-authority` PDA, and error codes were appended to 6045 without renumbering.
>
> One clause is now stale. §1 lists `pnpm install` and global tool installation as
> forbidden: Rafael later authorized exactly that, limited to compiling and testing
> locally. Deployment, publishing, pushing and submission remain gated. See
> `docs/STATUS.md` → "Toolchain verification run".

## 1. Authorized scope

Work only inside `/Users/oviedo/Documents/GitHub/Dev3Pack/fiapact`.

Authorized now: source edits, docs edits, local commits.

Still forbidden without a separate explicit GO:

- `git remote add`, push, public repo creation, hackathon submission
- `anchor deploy`
- `solana-keygen new`, `solana airdrop`
- `npm install`, `pnpm install`, `yarn install`, lockfile generation
- global tool installation
- mainnet anything or real money

No PII, secrets, key material, real merchant/customer data, or invented figures. Devnet/localnet only.

## 2. Neon-refuted design decisions

### Economics

`discount_bps` is **not** invoice discounting and must not be described as yield. For the MVP it is a fixed factoring/credit cost embedded in the Pact terms:

```text
factoring_fee = floor(amount * discount_bps / 10_000)
total_repayable = amount + factoring_fee
```

`PactEscrow.outstanding` means the remaining funder obligation. At funding it becomes `total_repayable`. `Repaid` means `outstanding == 0`.

All arithmetic uses checked integer math. `discount_bps`, `repay_bps`, and `platform_fee_bps` are inputs/config, never hardcoded demo facts.

### Rail-B accounting

Use cash-basis settlement with reservation tracking:

- `record_offchain_sale` moves no tokens.
- It computes the funder share and platform fee for the sale.
- The funder share is capped by the unreserved outstanding obligation.
- It reserves that obligation by increasing `PactEscrow.pending_repayment`.
- `daily_close` transfers exactly the accumulated pending funder amount and platform fee.
- On successful close it decreases both `outstanding` and `pending_repayment` by the paid funder amount.
- The merchant remainder is not transferred at close because the merchant already received Pago Móvil/cash off-chain.

This prevents multiple rail-B sales from overcommitting the same outstanding obligation before cash settlement.

### Vault

Do not use an externally creatable ATA as the program vault. Create a dedicated program-derived SPL token vault:

- vault account seeds: `[b"pact-vault", pact.key().as_ref()]`
- vault authority PDA seeds: `[b"pact-authority", pact.key().as_ref()]`
- vault token authority is the vault authority PDA
- create the vault in `create_pact` using Anchor token constraints:
  `init`, `payer`, `seeds`, `bump`, `token::mint`, `token::authority`
- supplier payout uses `transfer_checked` signed with vault-authority PDA seeds

### Freeze semantics

A frozen merchant cannot create new Pacts or upgrade level. Existing cashflow must still be accepted:

- `repay_split` accepts `SupplierPaid`, `Repaying`, and `Frozen`
- `record_offchain_sale` accepts `SupplierPaid`, `Repaying`, and `Frozen`
- `daily_close` accepts `SupplierPaid`, `Repaying`, and `Frozen`
- `freeze_line` may freeze only actives lines; no unfreeze in MVP
- `freeze_line` never moves tokens

### Error codes

Do not keep explicit `= 6000` style discriminants if Anchor rejects them or duplicates the framework offset. Preserve ordering and rely on Anchor's normal 6000 offset, or verify the exact Anchor 1.2.2 behavior before changing. Never renumber released errors.

## 3. Data model corrections

Implement these field additions/changes and update docs/SDK/tests consistently:

### `Config`

Existing fields are sufficient. Add no tier table. Per-merchant caps live in the attested merchant profile.

### `MerchantProfile`

Add:

```rust
pub cap_per_pact: u64,
```

The attestor sets it based on off-chain review. On-chain enforcement is:

```text
amount <= min(cap_per_pact, Config.global_pact_cap)
```

### `Pact`

Add:

```rust
pub next_sale_nonce: u64,
```

Initialize to `1`. Every sale must use exactly this value, then increment by one.

### `PactEscrow`

Add:

```rust
pub pending_repayment: u64,
```

Meaning: funder obligation already reserved by unsettled rail-B sales. Initialize to zero.

Update the `outstanding` comment: remaining funder obligation including principal plus fixed factoring fee.

### `DailyClose`

Keep `pending_amount` as gross rail-B sale amount for backward-compatible shape, and add:

```rust
pub pending_funder_amount: u64,
pub pending_fee_amount: u64,
```

`settled_amount` means the actual USDC amount transferred at close (`pending_funder_amount + pending_fee_amount`). Keep `sale_count`, dates, state and timestamps.

### `SaleReceipt`

Existing shape is sufficient. For rail B, `repay_amount` and `fee_amount` are accrued obligations, not yet token transfers.

## 4. Instruction set

Implement these instructions.

### 4.1 `initialize_platform`

Args:

```rust
compliance_authority: Pubkey,
usdc_mint: Pubkey,
global_pact_cap: u64,
platform_fee_bps: u16,
```

Signer: platform authority. Initialize `Config` PDA. Validate `platform_fee_bps <= 10_000` and nonzero pubkeys. Emit `ConfigInitialized` or add the closest matching append-only event.

### 4.2 `register_merchant`

Args: merchant owner, `kyb_hash`, `tier`, `initial_level`, `attested_gmv`, `cap_per_pact`, `expires_at`.

Signer: attestor. For pilot, require `attestor == Config.compliance_authority`.

Initialize `MerchantProfile` and `Score`. Validate tier/level ranges, nonzero cap, expiry in future. Emit `AttestationIssued`.

### 4.3 `register_funder`

Args: funder owner, hashes, tier, sanctions verdict, limit, screened/expiry timestamps.

Signer: attestor, restricted to `Config.compliance_authority` for pilot. Initialize `FunderProfile`. Validate expiry and nonzero limit. Emit `AttestationIssued`; `ScreeningRecorded` may also be emitted if docs/events are updated.

### 4.4 `create_pact`

Signer: merchant owner.

Creates:

- `Pact` in `Draft`
- `PactEscrow`
- program-derived token vault

Validate:

- config not paused
- merchant profile owner, expiry, not frozen
- supplier != merchant
- amount > 0
- amount <= min(profile.cap_per_pact, config.global_pact_cap)
- level <= profile.level and <= MAX_LEVEL
- `repay_bps + config.platform_fee_bps <= 10_000`
- `discount_bps <= 10_000`
- term_days > 0

Initialize `next_sale_nonce = 1`, escrow counters zero, `outstanding = 0` until funding. Emit `PactCreated`.

### 4.5 `confirm_terms`

Signer: `Pact.terms_attestor`; for pilot require it equals `Config.compliance_authority` unless already validated at creation.

Transition `Draft -> Listed` only. Emit new append-only `TermsConfirmed` event and update docs/events.

### 4.6 `fund_pact`

Signer: funder.

Validate:

- state `Listed`
- config not paused
- funder profile owner, expiry, not sanctioned
- amount exactly equal to `Pact.amount` for MVP full funding
- amount <= funder `limit_per_pact`
- token accounts use `Config.usdc_mint`
- funder token account owner/authority is the funder
- vault address is the deterministic `pact-vault` PDA and its authority is the vault authority PDA

Transfer with `transfer_checked` from funder token account to vault. Set:

- `Pact.funder = funder`
- `funded_at = now`
- state `Funded`
- escrow `deposited = amount`
- escrow `outstanding = amount + floor(amount * discount_bps / 10_000)`

Emit `PactFunded`.

### 4.7 `pay_supplier`

Caller must be the pact funder or `Config.authority`.

Validate state `Funded`, supplier pubkey equality, supplier token account owner/authority is supplier, mint correct, vault is deterministic and has at least `Pact.amount`.

Transfer exactly `Pact.amount` from vault to supplier token account using vault authority PDA signer seeds. Never transfer to merchant. Update `released_to_supplier`, state `SupplierPaid`, emit `SupplierPaid` event.

### 4.8 `repay_split`

Signer: payer/customer. This is the Solana Pay QR rail.

Required token destinations:

- funder token account owned by `Pact.funder`
- merchant token account owned by `Pact.merchant`
- fee vault token account owned by `Config.authority`

Validate all mints and owners. Validate state `SupplierPaid | Repaying | Frozen`.

Math:

```text
requested_funder_share = floor(amount * repay_bps / 10_000)
funder_share = min(requested_funder_share, escrow.outstanding - escrow.pending_repayment)
fee = floor(amount * config.platform_fee_bps / 10_000)
merchant_remainder = amount - funder_share - fee
```

Require `amount > 0` and no underflow. Transfer all three legs atomically in the same instruction. If a leg is zero, skip only that transfer but keep accounting exact.

Create/burn `SaleReceipt` for nonce. Use exactly `pact.next_sale_nonce`; increment it. Duplicate nonce must fail deterministically. Preferred implementation: `init_if_needed` plus explicit existing-account detection if safe in Anchor 1.2.2; otherwise use `init` and document that duplicate nonce may surface as the framework account-exists error. Out-of-order future nonce must always produce `SaleNonceOutOfOrder` before initialization.

Update escrow:

- `repaid += funder_share`
- `outstanding -= funder_share`
- state becomes `Repaying` if outstanding > 0, `Repaid` plus `closed_at` if zero

Emit `SaleSplit` with actual amounts.

### 4.9 `record_offchain_sale`

Signer: merchant. Methods only `PagoMovil` or `Cash`.

Validate pact ownership, state `SupplierPaid | Repaying | Frozen`, correct close date, amount > 0, exact nonce.

Business date rule: America/Caracas fixed UTC-4. A close for a past open date may still be settled late, but new sales may only be recorded into the current Caracas business date. Future dates fail.

Initialize `DailyClose` if needed for `(pact, close_date)`. If it exists and is already `Settled`, fail `CloseAlreadySettled`.

Compute share and fee using the same math as §4.8, with funder share capped by `outstanding - pending_repayment`.

Update:

- `pending_amount += amount` (gross)
- `pending_funder_amount += funder_share`
- `pending_fee_amount += fee`
- `sale_count += 1`
- `escrow.pending_repayment += funder_share`

Do not move tokens. Do not reduce `outstanding` yet. Create receipt and increment nonce. Emit `SaleRecorded` or extend the existing event model consistently.

### 4.10 `daily_close`

Signer: merchant. No merchant-supplied settlement amount argument.

Validate merchant ownership, pact state `SupplierPaid | Repaying | Frozen`, close exists and is `Open`, and token accounts/mints/owners.

Transfer exactly:

- `pending_funder_amount` from merchant token account to funder token account
- `pending_fee_amount` from merchant token account to fee vault token account

No merchant remainder transfer. Require merchant balance sufficient; otherwise transaction fails and close remains open.

Update:

- `escrow.repaid += pending_funder_amount`
- `escrow.outstanding -= pending_funder_amount`
- `escrow.pending_repayment -= pending_funder_amount`
- `settled_amount = pending_funder_amount + pending_fee_amount`
- state `Settled`, `settled_at = now`
- pact state `Repaying` or `Repaid` as in §4.8

Emit `DayClosed` with gross, funder, fee and total settled amounts.

Overdue marking is out of MVP scope unless trivial; do not pretend Solana has cron.

### 4.11 `freeze_line`

Signer must equal `Config.compliance_authority` cryptographically.

Freeze `MerchantProfile.frozen`. If a Pact is supplied and is in `SupplierPaid | Repaying`, set it `Frozen`. Never freeze `Repaid`/`Defaulted`. Never move tokens. Emit `LineFrozen`.

### 4.12 `update_score`

Signer must equal `MerchantProfile.attestor`. Fail if merchant is frozen and the update increases level. Update score fields and `history_hash`. Keep prior behavior otherwise.

## 5. Account constraint requirements

Every token account must validate both mint and owner/authority. Important bindings:

- funder token account owner = funder signer/profile owner
- merchant token account owner = merchant signer/profile owner
- supplier token account owner = `Pact.supplier`
- fee vault owner = `Config.authority`
- vault address seeds = `[b"pact-vault", pact]`
- vault authority seeds = `[b"pact-authority", pact]`

Anchor duplicate mutable account protections are acceptable. Test keypairs must be distinct; do not weaken constraints to accommodate aliases.

## 6. Repository hygiene work unit

Before program implementation:

1. Restore `docs/assets/fiapact-board-v3.png` from the read-only reference copy `repo/docs/assets/fiapact-board-v3.png`.
2. Add `.codegraph/` to `.gitignore`.
3. Do not delete or commit `repo/`, `AGENTS copy.md`, `PACK-INFO.md`, `TREE.txt`, `.atl/`, `.env`, keypairs, node_modules, target or `.anchor`.
4. Do not touch `repo/` except that one read/copy operation.

## 7. SDK/docs/tests scope

After program work units:

- update `packages/sdk` types, PDAs, split math and builders to mirror the final program
- unskip/update `tests/fiapact.ts` progressively
- update `docs/architecture.md`, `docs/data-model.md`, `docs/STATUS.md`, `docs/tasks.md`, `programs/fiapact/src/events.rs` and README only where implementation semantics differ
- merchant copy must avoid wallet/blockchain/on-chain/PDA/transaction/hash
- no yield/return/projection copy

## 8. Verification limits

Installation is not authorized. The executor must not run dependency installation or `anchor build` if it would require installation. It may run only static checks that use already-installed tools and must report exactly what was not run.

If Rust/Anchor compilation is impossible without installation, that is a blocker to report, not permission to install.

## 9. Work-unit commits

Use small Conventional Commits, English, no AI attribution:

1. `chore: restore brand asset and ignore local analysis state`
2. `feat(program): add platform and profile bootstrap instructions`
3. `feat(program): implement pact creation and human confirmation`
4. `feat(program): implement escrow funding and supplier disbursement`
5. `feat(program): implement atomic sale split repayment`
6. `feat(program): implement off-chain sale recording and daily close`
7. `feat(program): implement freeze and score update enforcement`
8. `feat(sdk): mirror corrected program API`
9. `test: cover pact lifecycle and negative cases`
10. `docs: align architecture and status with corrected core`

Do not commit without actually changing the named scope. Do not batch unrelated files.

## 10. Executor escalation rule

If this spec is internally contradictory or impossible under the pinned dependencies, DeepSeek must stop, write the exact contradiction in its final report, and not invent alternate product semantics.
