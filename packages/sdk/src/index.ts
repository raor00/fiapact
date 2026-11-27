/**
 * @fiapact/sdk — public surface.
 *
 * Everything here mirrors `programs/fiapact/src`: account layouts in
 * `account-codec.ts`, instruction payloads in `args.ts`, builders in
 * `instructions.ts` and readers in `accounts.ts`. No IDL is required, because no
 * `anchor build` has run in this repository.
 */

export * from "./types";
export * from "./pdas";
export * from "./args";
export * from "./instructions";
export * from "./accounts";
export * from "./account-codec";
export * from "./solana-pay";
