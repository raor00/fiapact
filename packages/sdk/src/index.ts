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
export * from "./errors";
export * from "./events";
export * from "./history";

// v4/v5 surface (spec 002 §4, spec 003 §5-§7). PROVISIONAL until the core lane
// lands the handlers and structs in `programs/fiapact/src`; nothing above moves.
export * from "./market-types";
export * from "./market-codec";
export * from "./market-pdas";
export * from "./market-args";
export * from "./market-instructions";
