/**
 * Chain/RPC boundary of the restock agent (WU-4 preparation slice).
 *
 * Layering, from the network outwards:
 *
 *   RpcTransport          raw bytes: read one account, simulate, submit once
 *   ChainRecordDecoders   bytes -> wire record            (WU-3: TODO per account)
 *   AddressBook           addresses by PDA seed           (WU-3: TODO per seed)
 *   PolicySource          which policies point at me      (indexer or getProgramAccounts)
 *   reader.ts             wire record -> domain, validated
 *   orders.ts             intent -> encoded instruction -> simulate/submit
 *
 * The deterministic engine (`../engine.ts`) knows none of this: it depends on the
 * `MarketReader` / `OrderSimulator` / `OrderSubmitter` ports from
 * `../adapter.ts`, which is why the 70 fixture-based tests still pass unchanged
 * and why this whole boundary can be swapped for the real one later.
 *
 * No module here imports @solana/web3.js, holds a keypair or knows a borsh
 * layout. Every ungrounded WU-3 assumption is an interface with an explicit
 * `TODO(wu3)` marker and a default implementation that throws.
 */

export { AddressBookNotWiredError, AccountMissingError } from "./errors.ts";
export {
  AccountOwnerMismatchError,
  EncoderNotWiredError,
  RecordMappingError,
  UndecodedLayoutError,
} from "./errors.ts";

export { UNWIRED_DECODERS, decodersWith } from "./records.ts";
export type {
  BorrowerRecord,
  ChainRecordDecoders,
  InventoryRecord,
  ListingRecord,
  MarketConfigRecord,
  PolicyLineRecord,
  PurchaseOrderRecord,
  ReserveRecord,
  RestockPolicyRecord,
  SupplierRecord,
} from "./records.ts";

export { UnwiredAddressBook, UnwiredPolicySource } from "./address-book.ts";
export type { AddressBook, PolicySource } from "./address-book.ts";

export { UnwiredRpcTransport } from "./transport.ts";
export type {
  AccountSnapshot,
  ChainAddress,
  EncodedAccountMeta,
  EncodedInstruction,
  RpcTransport,
  SendOutcome,
  SimulationOutcome,
} from "./transport.ts";

export {
  mapBorrower,
  mapInventory,
  mapListing,
  mapMarketConfig,
  mapPolicy,
  mapPurchaseOrderState,
  mapSupplier,
  RpcMarketReader,
} from "./reader.ts";
export type { RpcMarketReaderOptions } from "./reader.ts";

export {
  RpcOrderSimulator,
  RpcOrderSubmitter,
  UnknownProgramErrorMapper,
  UnwiredAgentOrderEncoder,
} from "./orders.ts";
export type {
  AgentOrderEncoder,
  PlaceOrderRequest,
  ProgramErrorMapper,
  RpcOrderSimulatorOptions,
  RpcOrderSubmitterOptions,
} from "./orders.ts";

export { assertSupportedCluster, ClusterNotAllowedError } from "./cluster.ts";
export type { ClusterKind } from "./cluster.ts";
