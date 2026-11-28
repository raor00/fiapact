# `@fiapact/sdk`

Shared TypeScript client. The instruction builders and account readers are
implemented and mirror the program; **nothing in this package has been executed
against a real cluster**, because no dependency install has been authorized in
this repository and no toolchain is available to build the program.

## Why the SDK exists

Three consumers read the same chain state and must never disagree:

- `apps/web` — the funder panel.
- `apps/merchant` — the merchant mini app and POS.
- `services/ai-level` — the level suggester reads history, never writes.

## Layout

| File | Contents |
| --- | --- |
| `src/types.ts` | Account and argument types, mirroring `state.rs` field by field |
| `src/pdas.ts` | PDA seeds, devnet USDC mint, Caracas business and close-period dates, split math |
| `src/args.ts` | Borsh argument payloads per instruction, dependency-free |
| `src/borsh.ts` | Minimal Borsh primitives (u8/u16/u32/u64/i64, bool, fixed bytes) |
| `src/discriminator.ts` | Anchor discriminators via Web Crypto SHA-256 |
| `src/account-codec.ts` | Account layouts mirroring `state.rs`, dependency-free |
| `src/instructions.ts` | One builder per program instruction, explicit account metas |
| `src/accounts.ts` | `Connection` readers that verify the discriminator and decode |
| `src/market-types.ts` | **PROVISIONAL** v5 market types (spec 003 §5) |
| `src/market-codec.ts` | **PROVISIONAL** v5 market account codecs |
| `src/market-pdas.ts` | **PROVISIONAL** v5 market PDA seeds |
| `src/market-args.ts` | **PROVISIONAL** v4/v5 argument payloads (spec 002 §4, spec 003 §7) |
| `src/market-instructions.ts` | **PROVISIONAL** v4/v5 builders, `PENDING_INSTRUCTION_NAMES` |
| `src/errors.ts` | Canonical program error codes, frozen, with reverse lookup |
| `src/events.ts` | Typed decoding of every committed Anchor event from log lines |
| `src/history.ts` | Audit history: signatures → transactions → decoded events, no indexer |
| `src/solana-pay.ts` | `solana:` URI builder and the transaction-request stubs |

## Two surfaces: grounded and provisional
Everything reachable from `src/index.ts` falls into one of two groups, and the
difference is not cosmetic.

**Grounded** — `types.ts`, `pdas.ts`, `args.ts`, `instructions.ts`, `accounts.ts`,
`account-codec.ts`. These mirror `programs/fiapact/src` at `HEAD`, and
`npm run check:fixtures` proves it against `target/idl/fiapact.json`, the layout
`anchor build` emitted from `state.rs`. When the program gains a field, this group
changes in the same commit. `initialize_market` (G11), `MarketConfig` and
`SupplierProfile` joined this group; the market decoders for the last two are
verified against the IDL, and the thirteen builders in `instructions.ts` match their
`#[derive(Accounts)]` structs.

**Provisional** — the rest of `market-*`: `Listing`, `PurchaseOrder`,
`InventoryPosition`, `RestockPolicy` and the instructions the core lane has not
committed (18 names as of WU-1c). For anything still spec-only, the
account order is this package's reading of the spec, not compiler evidence. The rules that keep that
honest:

- v3 names and layouts are untouched. A v3 client that never imports a
  `market-*` module behaves exactly as before (spec 002 option B).
- provisional instruction names live in `PENDING_INSTRUCTION_NAMES`, never in
  `INSTRUCTION_NAMES`. `check:discriminators` fails if one of them appears in
  `lib.rs`, so a landing handler cannot be forgotten in the provisional map.
- `check:fixtures` validates every market decoder twice: against the IDL for the
  committed structs (`MarketConfig`, `SupplierProfile`, `Listing`, `PurchaseOrder`,
  `InventoryPosition`) and against a spec-derived descriptor, including both `Option`
  branches and the full account length, for the one still in design. A pending builder whose `#[derive(Accounts)]` struct is
  already committed is audited too, so a struct cannot land ahead of its function
  and drift unnoticed.
- every provisional module says so in its header, and every field whose type or
  order the spec leaves open is called out inline: `update_listing`'s four
  optionals, the counted-list encoding for `create_order` and
  `set_restock_policy`, and `DisputeResolution`, whose variants spec 003 §8 never
  enumerates.

Before anyone signs a provisional builder against a deployed program, re-read its
account list next to the matching `#[derive(Accounts)]` struct.

## Audit history

`history.ts` is what the `/audit` page and the demo scripts call: signatures for an
account, their transactions, and the events those transactions emitted with
provenance attached.

```ts
const { events, transactions, issues } = await fetchFiapactHistory(connection, [pactKey], {
  limitPerAccount: 25,
});
// events[0] -> { name: "PactCreated", signature, slot, blockTime, accounts, data }
```

Design boundaries, because an audit trail is only worth what its edges are worth:

- **Structural connection.** `HistoryConnection` declares the two RPC methods used.
  A `Connection` satisfies it; a test passes a fake and opens no socket.
- **No hardcoded cluster.** There is no default RPC URL and no default cluster:
  `ClusterEndpoint` is `{ cluster, rpcUrl }` supplied by the caller, and
  `assertFiapactEndpoint` **throws** on a mainnet URL rather than warning, because a
  warning in a script is a log line nobody reads. `devnet`, `localnet` and `custom`
  are the only cluster values that exist in the type.
- **Facts, not noise.** A transaction whose instruction failed reverted its events, so
  it is excluded and reported as `failed-transaction` (`includeFailed: true` opts in,
  flagged). A missing meta block, an unavailable transaction, an RPC error isolated to
  one account, and every malformed log are reported as typed `issues` and never abort
  the batch. A signature that touched two requested accounts is fetched once, with
  both accounts listed in `accounts`.
- **No indexer.** Everything comes from `getSignaturesForAddress` plus
  `getTransaction`; `explorerTxUrl` builds the matching explorer link, including
  `cluster=custom&customUrl=…` for a local validator.

## The order money path

The seven WU-2 instructions are the only place the SDK builds transactions that move
user money. Their account order and flags come from the IDL, cross-checked with the
`#[derive(Accounts)]` structs, and each builder's doc comment states what moves:

| Builder | Money |
| --- | --- |
| `createOrder` | none: reserves listing quantity and opens the order |
| `escrowOrder` | Pact vault → order vault, `total`. **Permissionless**: no signer, so a funder can bundle `fund_pact` + `escrow_order` and no borrower can park funder money in the Pact vault |
| `markShipped` | none: records the shipment hash and the confirm deadline |
| `registerSupplier` | none: the settlement token account is now an *account* the program validates for mint and authority, not a raw pubkey in the arguments |
| `confirmDelivery` | order vault → supplier settlement, all of it |
| `openDispute` | none: records reason and evidence, stops the clock |
| `resolveDispute` | all-or-nothing: `10000` releases to the supplier, `0` refunds through the Pact vault to the funder |
| `expireOrder` | the windows decide: past `ship_by` refunds, past `confirm_by` releases |

`resolveDispute` refuses any `supplierBps` other than `0` or `10000` before it builds
the instruction, because the program rejects everything in between.

Three contracts from the money-path fix (722ef75) are pinned by `check:fixtures` so a
regression names itself: `register_supplier` sends the settlement account at index 3
and the token program, `escrow_order` sends eleven accounts and no signer, and
`DayClosed` decodes its `on_time` flag.

## Event decoding

`events.ts` turns a transaction's log lines into typed events, which is how the
funder panel and the audit page rebuild history without an indexer:

```ts
const { events, issues } = await decodeEventLogs(tx.meta.logMessages ?? []);
// events[0] -> { name: "PactCreated", discriminator: "…", data: { pact, amount, … } }
```

The grounding, because guessing here would be silent:

- **Discriminator.** `sha256("event:<EventName>")[0..8]`. The generated IDL lists
  that value for all 20 events it knows, and `check:fixtures` compares every one.
- **Payload.** `emit!` in anchor-attribute-event 1.2.2 is
  `sol_log_data(&[DISCRIMINATOR ++ borsh])`, so the payload has **no**
  `EVENT_IX_TAG_LE` prefix. That tag belongs to `emit_cpi!`, which this program does
  not use; a payload carrying it is reported as `emit-cpi-payload` rather than
  misread.
- **Coverage.** All 29 events declared in `events.rs` at the synced commit,
  including the v5 order and dispute events that handlers do not emit yet. Adding
  one later is one interface plus one entry in `EVENT_DECODERS`.
- **Failure mode.** A truncated or overlong payload throws. A foreign log line,
  an unknown discriminator or a malformed payload inside a log batch is reported as
  an issue, never thrown: one transaction logs from every program it touched.

## Checks

No install is needed for any of these; `node` is enough, and `check:fixtures` uses
the package's own `typescript` devDependency to load the `.ts` sources in memory.

| Command | What it proves |
| --- | --- |
| `npm run typecheck` | The whole public surface compiles under `strict` |
| `npm run check:discriminators` | Grounded names equal `lib.rs`, pending names are pending, all digests hash snake_case |
| `npm run check:history` | History retrieval against a fake connection: provenance, dedupe, reverted transactions, hostile logs, endpoint guards, zero network |
| `npm run check:fixtures` | Account codecs match the generated IDL field by field, consume the whole account, and stay append-only on enums; the grounded builders match their `#[derive(Accounts)]` struct in account and signer count; the error table equals `errors.rs` name by name and number by number; every event decoder matches `events.rs` and its discriminator matches the IDL; provisional codecs match spec 003 §5 |

### The checks read the committed program, not the working tree

Other lanes edit `lib.rs` and `state.rs` in the same repository, often for hours at
a time, and the IDL under `target/` is a build artifact of whatever they last built.
A check that trusted the working tree would fail on their in-flight code and pass on
layouts that never landed. So `scripts/program-source.mjs` reads `HEAD:<path>` when
git can resolve it, and the scripts print a note whenever the working tree diverges
or when the IDL describes an account `HEAD`'s `state.rs` does not have yet.

That rule is what keeps the surface honest: the SDK mirrors what the program
*committed*. When a core commit touches an account list or an argument set, this
package is behind by exactly that commit, and the notes say so instead of hiding it.

## How instructions are encoded without an IDL

There is no generated IDL in this repository, so the SDK does not depend on one:

1. account metas are written out explicitly, in the same order as the instruction
   context in `programs/fiapact/src/lib.rs`;
2. instruction data is `sha256("global:<snake_case_handler_name>")[0..8] || borsh(args)`,
   assembled by `args.ts` / `borsh.ts` with no third-party coder.

The preimage is the **Rust handler identifier**, not the camelCase name the IDL
would show. anchor-syn 0.30.1 builds the on-chain constant with
`sighash("global", ix.raw_method.sig.ident.to_string())` and dispatch matches on
it, so `create_pact` is `global:create_pact`. Hashing `global:createPact` produces
a digest the program answers with `InstructionFallbackNotFound`.

`scripts/check-discriminators.mjs` pins this: it reads the `pub fn` names out of
`lib.rs`, compares them with `INSTRUCTION_NAMES`, rejects any uppercase preimage,
and re-derives the digests with `node:crypto`. Run it with
`npm --workspace @fiapact/sdk run check:discriminators` (or plain
`node packages/sdk/scripts/check-discriminators.mjs`); it needs no install.

Both halves were exercised in Node against a stub for `@solana/web3.js`: all
grounded builders produce the expected account count, flags, discriminator and
payload. What that probe cannot prove is that the real `@solana/web3.js` classes
behave identically, or that Anchor hashes the same names on chain — see the
verification blockers in `docs/STATUS.md`.

## Rules for this package

- **Devnet only.** `DEVNET_USDC_MINT` is a public devnet address with zero value.
- **No secrets.** The SDK never accepts a private key as an argument. Signing
  happens in the caller's wallet or in a server process, not here.
- **Math is integer math.** USDC has 6 decimals; `number` is used only for basis
  points, never for amounts.
- **One source of truth for seeds.** If `programs/fiapact/src/lib.rs` changes a
  seed, this package changes in the same commit.
- **Error codes are frozen.** `errors.ts` names every committed code and never
  renumbers one; `check:fixtures` compares it with `HEAD:errors.rs`. The English
  `#[msg]` text stays in the program and must never reach a borrower screen.
- **No retired surface.** `MerchantProfile` is the borrower's single source of
  truth: the SDK must not resurrect `Score`, `update_score` or `fetchScore`, even if
  an old test still imports them.
- **A wrong account is an error.** Readers verify the discriminator and the
  program owner instead of decoding whatever bytes arrive.
- **Rail-B dates are period dates.** `record_offchain_sale` takes the open period
  (`caracasPeriodDate`), not "today": for a weekly borrower that is the Monday that
  opens the week, and the program rejects anything else with `WrongCloseDate`.
- **Enums are append-only.** `SaleMethod` gained `bankTransfer` at index 3, and no
  earlier variant may move.

## Open items

- [ ] Pin dependency versions; nothing was installed for this repository.
- [ ] Replace hand-written metas with a generated IDL client if the team prefers
      codegen (`anchor build` must run first).
- [ ] Unit tests for `splitSaleOf`, `platformFeeOf`, `factoringFeeOf`,
      `caracasBusinessDate` and the codecs (DST-free, but boundaries still deserve
      a test).
- [ ] Promote the provisional v5 builders once `state.rs` and `lib.rs` declare the
      market handlers; `check:discriminators` reports the promotion as a failure
      until then. `fundAndEscrow` (spec 003 demo notes) is still unwritten: it is
      `fundPact` + `escrowOrder` in one transaction, and `escrowOrder` has no
      handler yet.
- [ ] Confirm `DisputeResolution`'s variants with the core lane; spec 003 §8 only
      fixes the outcomes through `supplier_bps`.
- [x] Discriminator preimages: confirmed against anchor-syn 0.30.1 — the Rust
      snake_case handler name, not the camelCase IDL name — and guarded by
      `scripts/check-discriminators.mjs`.
- [ ] Confirm the same rule holds in whatever Anchor version is finally pinned:
      the repository still says `1.2.2`, which was never verified, and the
      installed CLI is `0.30.1`.
