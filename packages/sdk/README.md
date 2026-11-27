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
| `src/pdas.ts` | PDA seeds, devnet USDC mint, Caracas business date, split math |
| `src/args.ts` | Borsh argument payloads per instruction, dependency-free |
| `src/borsh.ts` | Minimal Borsh primitives (u8/u16/u32/u64/i64, bool, fixed bytes) |
| `src/discriminator.ts` | Anchor discriminators via Web Crypto SHA-256 |
| `src/account-codec.ts` | Account layouts mirroring `state.rs`, dependency-free |
| `src/instructions.ts` | One builder per program instruction, explicit account metas |
| `src/accounts.ts` | `Connection` readers that verify the discriminator and decode |
| `src/solana-pay.ts` | `solana:` URI builder and the transaction-request stubs |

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
twelve builders produce the expected account count, flags, discriminator and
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
- **A wrong account is an error.** Readers verify the discriminator and the
  program owner instead of decoding whatever bytes arrive.

## Open items

- [ ] Pin dependency versions; nothing was installed for this repository.
- [ ] Replace hand-written metas with a generated IDL client if the team prefers
      codegen (`anchor build` must run first).
- [ ] Unit tests for `splitSaleOf`, `platformFeeOf`, `factoringFeeOf`,
      `caracasBusinessDate` and the codecs (DST-free, but boundaries still deserve
      a test).
- [x] Discriminator preimages: confirmed against anchor-syn 0.30.1 — the Rust
      snake_case handler name, not the camelCase IDL name — and guarded by
      `scripts/check-discriminators.mjs`.
- [ ] Confirm the same rule holds in whatever Anchor version is finally pinned:
      the repository still says `1.2.2`, which was never verified, and the
      installed CLI is `0.30.1`.
