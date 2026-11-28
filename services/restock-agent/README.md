# `services/restock-agent`

Deterministic restock agent for the supplier catalog (spec `003` section 11).

**Status: implemented off-chain, runs offline, sends nothing.** There is no RPC
endpoint, no signer and no chain adapter in this repository state. The only
supported mode is `--dry-run`. Keygen, deploy and devnet transactions are
separate GO gates that this service does not cross.

## The one sentence that matters

> The agent's entire authority is `agent_place_order` into an **order escrow**,
> funded from the borrower's own restock reserve.

It cannot send funds to any address, create a listing, change a price, choose a
supplier outside the policy, confirm a delivery, open or resolve a dispute,
withdraw the reserve, touch a Pact vault or a funder's money, raise its own caps
or un-revoke itself. `test/safety.test.ts` proves the service has no signing,
no RPC and no transaction-building surface at all.

## What it does, in order

The loop is spec 003 section 11.2, checked in this exact order:

| # | Check | Code |
| --- | --- | --- |
| 1 | `MarketConfig.agents_paused` | global stop, nothing evaluated |
| 2 | policy revoked / inactive / another delegate / `PactLine` / line count | `PolicyRevoked`, `PolicyInactive`, `AgentNotDelegate`, `UnsupportedFundingSource`, `TooManyPolicyLines` |
| 3 | borrower attested, not frozen, not locked, level > 0, `kind != Individual` | `BorrowerNotAttested`, `BorrowerFrozen`, `BorrowerLocked`, `BorrowerLevelZero`, `BorrowerKindNotAllowed` |
| 4 | `open_orders < max_open_orders` | `MaxOpenOrdersReached` |
| 5 | listing active, supplier active, KYB attested and unexpired | `ListingNotActive`, `SupplierFrozen`, `SupplierOffboarded`, `SupplierKybExpired` |
| 6 | `open_order_qty == 0`, `on_hand <= reorder_point` | `OrderInFlight`, `AboveReorderPoint` |
| 7 | qty from verified/declared sales × `units_per_sale_milli`, capped by line max, stock and MOQ | `VerifiedSalesUnknown`, `NothingSoldSinceRestock`, `OutOfStock`, `QtyBelowMinOrder`, `InvalidPolicyLine` |
| 8 | `per_order_cap`, `daily_cap` (Caracas day), `level_limits[level]`, reserve balance | `PerOrderCapExceeded`, `DailyCapExceeded`, `LevelLimitExceeded`, `InsufficientReserve` |
| 9 | simulate `agent_place_order`; a rejection is logged, never retried into a transaction | program error name |
| 10 | submit **only** in `live` mode, then write the borrower explanation | — |

Every branch comes with two texts: plain Venezuelan Spanish for the borrower
(no wallet, no blockchain, no hash) and one English line for the operator log.

## Run it

```sh
cd services/restock-agent

node src/cli.ts                    # one dry-run pass over the fixtures
node src/cli.ts --paused           # simulate the global kill switch
node src/cli.ts --loop --iterations 3 --interval 10
node src/cli.ts --json             # machine-readable report
node src/cli.ts --live             # refused, exit 2: nothing is wired

node --test test/*.test.ts         # 70 unit tests, no network, no deps
npx tsc -p tsconfig.json           # typecheck
```

Node 22.18+ runs the TypeScript directly (native type stripping); there is no
build step and **no dependency to install**. That is deliberate: the demo must
survive a dead registry.

## Shape of the code

| File | Role |
| --- | --- |
| `src/types.ts` | Read projections of the on-chain accounts (spec 003 section 5) |
| `src/money.ts` | `bigint` base units, u64 checks, Caracas `yyyymmdd`, `US$` formatting |
| `src/evaluate.ts` | The pure decision function: context in, decisions out |
| `src/explain.ts` | Borrower-facing Spanish + operator diagnostic, from the same numbers |
| `src/adapter.ts` | Ports: `MarketReader`, `OrderSimulator`, `OrderSubmitter`, clock, logger |
| `src/memory.ts` | Offline reference implementations, including a mirror of the program rules |
| `src/engine.ts` | One iteration and the `every N seconds` loop |
| `src/fixtures.ts` | The demo market as pure data (Carmen + Yusmary) |
| `src/cli.ts` | Dry-run entry point |

`ReferenceOrderSimulator` re-implements the on-chain checks of section 11.3
independently of `evaluate.ts`. If the two ever disagree the dry run fails
loudly, which is cheaper than a rejected transaction on stage.

## The chain/RPC boundary (`src/chain/`)

The engine never sees a cluster. Between it and the network there is one layer,
added as the WU-4 preparation slice, and every ungrounded WU-3 assumption in it
is an interface with an explicit `TODO(wu3)` and a default that **throws**:

| Piece | What it owns | State |
| --- | --- | --- |
| `transport.ts` | `RpcTransport`: read one account, simulate once, submit once. Raw bytes only: no `Connection`, no `Keypair`, no `Transaction`. | interface + `UnwiredRpcTransport` |
| `records.ts` | Wire records (`RestockPolicyRecord`, `InventoryRecord`, …) mirroring the committed structs, plus `ChainRecordDecoders`. | shapes fixed, decoders refuse |
| `address-book.ts` | Every PDA seed, and `PolicySource` (which policies point at this delegate key). | refuses, naming the seed |
| `reader.ts` | `RpcMarketReader implements MarketReader`: owner check, decode, then an explicit wire→domain mapping that throws on unknown enums and impossible numbers. | works over any transport + decoders |
| `orders.ts` | `RpcOrderSimulator` and `RpcOrderSubmitter` over `AgentOrderEncoder`. One submission per call, no retry, `assertEscrowOnlyIntent` first. | works over any transport + encoder |
| `cluster.ts` | `assertSupportedCluster`: localnet/devnet only, mainnet refused. | complete |

Two consequences worth stating plainly:

1. The engine is unchanged and still deterministic. `test/chain-adapter.test.ts`
   drives the **same** fixture market through `RpcMarketReader` +
   `RpcOrderSimulator` + `RpcOrderSubmitter` over a mock transport and asserts
   the identical decisions (30 and 16 units), which is what makes this boundary
   safe to swap for the real adapter later.
2. Nothing here invents program knowledge. `agent_place_order`'s account order,
   the borsh layouts and the PDA seeds stay behind `AgentOrderEncoder`,
   `ChainRecordDecoders` and `AddressBook` until the program lane commits them;
   calling an unwired one raises `EncoderNotWiredError`, `UndecodedLayoutError`
   or `AddressBookNotWiredError` with the TODO attached.

## Plugging the SDK/program lane in later

Implement the three ports against the real accounts and the Anchor client:

1. `MarketReader` → account fetches for `MarketConfig`, `RestockPolicy`,
   `BorrowerProfile`, `Listing`, `SupplierProfile`, `InventoryPosition`, plus the
   reserve token-account balance.
2. `OrderSimulator` → build the `agent_place_order` transaction and run
   `simulateTransaction`; never `sendTransaction`.
3. `OrderSubmitter` → the same transaction, signed by the delegate key read from
   an env-var path **outside the repo**, and sent only in `live` mode.

The keypair, the cluster endpoint and the deploy are all GO gates. Do not add
them here before Rafael says so.

## Ambiguities reported, not invented

1. **Verified sales since the last restock.** Section 5.5 defines only the
   lifetime counters `sold_verified` / `sold_declared`, while section 11.2 needs
   the verified part of `sold_since_restock`. The projection carries
   `soldSinceRestockVerified`, maintained by the off-chain indexer; when it is
   unknown and the policy requires verified sales, the agent **skips** with
   `VerifiedSalesUnknown` instead of guessing. Someone has to own that field.
2. **Rounding and the sold ceiling.** Section 11.2 says "round up to
   `min_order_qty` and re-cap", but section 11.3.5 caps `qty` at
   `sold_since_restock × units_per_sale`. Those can disagree (16 sold, MOQ 10).
   Resolved conservatively: `qty = min(sold × factor, max_qty, qty_available)`;
   if that is below the MOQ, lift it to the MOQ and re-cap to the same ceiling;
   if it still cannot reach the MOQ, skip. The program's check always wins.
3. **Supplier display names.** The chain stores only a `sku_code` and hashes, so
   the Spanish explanation uses optional off-chain names and falls back to the
   code. No PII is ever read from the chain.
4. **`lead_time_hours`** was added to the `Listing` projection because the
   program derives `ship_by` from it; the agent does not use it yet.
