# Scripts

Helper scripts for the **localnet / devnet** pilot. Read this before running
anything.

## What is here

| Script | What it does | Network | Safe to run now? |
| --- | --- | --- | --- |
| `setup-devnet.sh` | Prints the manual devnet setup steps. Runs nothing. | none | Yes — it only echoes text |
| `seed-test-data.ts` | Creates fake Pact / sales fixtures for the demo | writes to a local DB or devnet, **not** yet wired | No — stub, throws |
| `seed-restock-demo.ts` | Prints the restock-agent fixture market and one dry run (Carmen/Aurora, Yusmary/Empaques). `--on-chain` is refused. | none | Yes — writes nothing, reads no key |
| `seed-catalog.ts` | Creates the catalog demo accounts: `Config`, `MarketConfig`, USDC ATAs, supplier (`Distribuidora Aurora`), listing `FRS-IP13-SIL` 40 × US$2.00, borrower (Carmen), funder (Luis). Plan mode by default. | localnet / devnet | Yes in plan mode (`--send` needs a live cluster and your keys) |
| `demo-catalog.ts` | Drives the Carmen catalog spine: pact → order → terms → fund → escrow → ship → confirm → sale/repayment → daily close → `evaluate_pact`, plus `--mode not-shipped` (refund) and `--mode dispute`. | localnet / devnet | Yes in plan mode; `--send` needs the seed done first |

## Prerequisites (all manual, all outside this repository)

1. **A cluster.** A local validator (`solana-test-validator`) or devnet. These
   scripts refuse any RPC URL that mentions mainnet, before connecting.
2. **The program deployed by you.** `--program-id` names it; the scripts never
   run `anchor deploy` and never upgrade a program.
3. **A test USDC mint (6 decimals)** you created yourself. `--mint` names it.
   The scripts never create a mint.
4. **Keypair files that already exist.** Four personas: officer/authority (the
   Solana CLI wallet by default) plus `fiapact-aurora`, `fiapact-carmen` and
   `fiapact-luis`. The scripts **read** them and nothing else.
5. `ts-node` (already a root devDependency) for the two SDK-facing scripts. No
   install is needed and none is performed.

Create the persona wallets yourself, outside the repo, for example:

```sh
# YOU run this, in your own shell. Neither script ever does.
solana-keygen new --no-bip39-passphrase -o ~/.config/solana/fiapact-aurora.json
solana-keygen new --no-bip39-passphrase -o ~/.config/solana/fiapact-carmen.json
solana-keygen new --no-bip39-passphrase -o ~/.config/solana/fiapact-luis.json
solana airdrop 2 --url devnet   # test SOL for fees, per wallet as needed
```

**Key material never enters this repository.** No keypair is printed, copied,
committed, generated or moved by any script here. `.gitignore` already covers
`.env*`, `*keypair*.json` and `id.json`.

## Seeding the catalog

```sh
# 1. Look before you leap: every PDA and ATA, no network call at all.
npx ts-node scripts/seed-catalog.ts \
  --program-id <program-id> --mint <test-usdc-mint> --derive-only

# 2. Plan against the real cluster (reads accounts, signs nothing).
npx ts-node scripts/seed-catalog.ts \
  --program-id <program-id> --mint <test-usdc-mint> \
  --aurora-keypair ~/.config/solana/fiapact-aurora.json \
  --carmen-keypair ~/.config/solana/fiapact-carmen.json \
  --luis-keypair   ~/.config/solana/fiapact-luis.json \
  --create-atas

# 3. Send, then mint test USDC to Luis and Carmen if your mint authority is the
#    officer wallet.
npx ts-node scripts/seed-catalog.ts ...same flags... --create-atas --send
npx ts-node scripts/seed-catalog.ts ...same flags... --fund-test-tokens 500 --send
```

It is idempotent per account: `Config`, `MarketConfig`, `SupplierProfile`,
`Listing`, `MerchantProfile` and `FunderProfile` are created only when missing,
and an existing `Config` with a different mint aborts instead of mixing mints.

### Values you must own, not the script

| Flag | Default | Why it is not a constant |
| --- | --- | --- |
| `--level1-limit` … `--level3-limit` | 100 / 250 / 500 USDC | Spec 002 §7.2 **examples**; levels 4-5 stay 0 (TBD) and block |
| `--global-pact-cap` | 500 USDC | A policy value, not a code value |
| `--platform-fee-bps` | `0` | No fee has been signed; 0 is the honest placeholder |
| `--ship-window-secs` / `--confirm-window-secs` / `--dispute-window-secs` | 120 / 600 / 600 | Demo fixtures (spec proposal is 72 h / 48 h), never production values |

The KYC/KYB, screening, invoice, shipment and evidence "hashes" are
`sha256("test-data/…")` placeholders. No file is read and no real attestation is
minted.

## Driving the catalog spine

```sh
# Plan the whole spine (no --send): prints every instruction, signs nothing.
npx ts-node scripts/demo-catalog.ts \
  --program-id <program-id> --mint <test-usdc-mint> \
  --aurora-keypair ... --carmen-keypair ... --luis-keypair ... \
  --repay-bps 800

# Run it end to end on localnet/devnet.
npx ts-node scripts/demo-catalog.ts ... --fee-vault <fee-ata> --send

# The two negative paths.
npx ts-node scripts/demo-catalog.ts ... --mode not-shipped --wait --send
npx ts-node scripts/demo-catalog.ts ... --mode dispute --supplier-bps 0 --send
```

`--mode not-shipped` waits for `ship_by` (with `--wait`, capped by
`--max-wait-secs`) and then calls `expire_order`, which refunds the funder and
cancels the Pact. `--mode dispute` opens a borrower dispute and lets the officer
resolve it all-or-nothing (`--supplier-bps 0` refunds, `10000` releases).

`--repay-bps` has **no default on purpose**: it is a signed term. The repayment
and daily-close steps are skipped, loudly, when `--fee-vault` is absent, because
they move platform fees.

The spine respects what the program actually enforces, which decides the order of
the steps: a catalog Pact may only be confirmed *after* its order exists
(`confirm_terms`), `create_order` requires
`Pact.invoice_hash == order_lines_hash(listing, version, qty, unit_price)` and
`Pact.amount == qty × unit_price`, `escrow_order` requires the Pact to be
`Funded`, and `MarketConfig.max_order_lines` must be exactly 1.

## What is actually runnable today

**Observed in this repository** (no cluster, no keys):

- `npx tsc -p scripts/tsconfig.json` — clean.
- `npx ts-node scripts/seed-catalog.ts --help` and `--derive-only` — prints every
  PDA/ATA offline.
- `npx ts-node scripts/demo-catalog.ts --help`; a missing `--repay-bps` aborts
  before any network call.
- Both scripts refuse `--rpc https://api.mainnet-beta.solana.com` with exit 2.
- `node scripts/seed-restock-demo.ts` — fixture market and dry run.

**Not observed, because it needs a live cluster and funded test keys:**

- Any `--send` path of `seed-catalog.ts` or `demo-catalog.ts`, including the
  three flows (`spine`, `not-shipped`, `dispute`). The instructions are built by
  the committed SDK and typechecked, but no transaction has been sent from this
  machine, so no green run is claimed.

**Pending / blocked by other lanes** (do not fake these):

| Item | Status |
| --- | --- |
| `orderLinesHash` export in `packages/sdk` | **Missing.** `scripts/lib/order-hash.ts` mirrors the program's 48-byte preimage; `create_order` rejects `OrderHashMismatch` without it. When the SDK exports the helper, delete the mirror and import theirs. |
| `record_sku_sale`, `set_restock_policy`, `agent_place_order`, `update_listing`, `cancel_order`, `withdraw_reserve` | **Pending in the program.** `market-instructions.ts` builds them, but no handler exists on chain, so no script calls them. |
| Restock-agent on chain | The service is offline-only (`services/restock-agent`): no RPC port is wired, and `--live` is refused. |
| Devnet deploy, keygen, push, PR | GO gates owned by Rafael. Nothing here performs them. |

## Hard rules

1. **Devnet/localnet only.** A script that points at mainnet is a defect; these
   refuse the URL instead of "just testing once".
2. **No secrets on disk.** Keypair files stay outside the repo, are read only,
   and are never printed. Nothing is generated.
3. **Test data only.** Every amount is a test token with zero value, and Carmen,
   Luis, Aurora and Yusmary are fictional pilot personas. "Fictional" is stated
   wherever they appear.
4. **Money numbers come from arguments or accounts**, never from a constant in a
   script.
