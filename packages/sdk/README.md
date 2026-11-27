# `@fiapact/sdk`

Shared TypeScript client. **Every function is a stub that throws.** That is
deliberate: a stub that fabricates a transaction would be worse than one that
fails loudly.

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
| `src/instructions.ts` | One builder per program instruction, all throwing |
| `src/solana-pay.ts` | `solana:` URI builder and the transaction-request stubs |

## Rules for this package

- **Devnet only.** `DEVNET_USDC_MINT` is a public devnet address with zero value.
- **No secrets.** The SDK never accepts a private key as an argument. Signing
  happens in the caller's wallet or in a server process, not here.
- **Math is integer math.** USDC has 6 decimals; `number` is used only for basis
  points, never for amounts.
- **One source of truth for seeds.** If `programs/fiapact/src/lib.rs` changes a
  seed, this package changes in the same commit.

## TODO before implementation

- [ ] Generate the IDL and derive the Anchor `Program` client instead of
      hand-written builders, if the team prefers codegen.
- [ ] Unit tests for `splitSaleOf`, `platformFeeOf`, `factoringFeeOf` and
      `caracasBusinessDate`
      (DST-free, but boundary times still deserve a test).
- [ ] Pin dependency versions; nothing was installed for this skeleton.
