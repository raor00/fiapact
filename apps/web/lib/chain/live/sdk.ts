/**
 * SDK + web3 loaders for the live seam.
 *
 * Everything is loaded lazily so the fixture path never pulls `@fiapact/sdk`,
 * `@solana/web3.js` or a socket into the bundle. Both are resolved from the
 * workspace (`@fiapact/sdk` is a declared dependency of apps/web; web3.js comes
 * with it) — see README for the one line the dependency-pin GO must add.
 */

import type { PublicKey } from "@solana/web3.js";
import type { ReaderContext } from "@fiapact/sdk";
import { getConfig } from "../cluster";
import { sha256Hex } from "../verify";
import { getConnection, getProgramKey, loadWeb3, rpcTarget } from "./rpc";

export type Sdk = typeof import("@fiapact/sdk");

let sdk: Promise<Sdk> | null = null;

export function loadSdk(): Promise<Sdk> {
  if (!sdk) {
    sdk = import("@fiapact/sdk").catch((cause: unknown) => {
      sdk = null;
      throw new Error(
        `@fiapact/sdk is not resolvable from apps/web: ${
          cause instanceof Error ? cause.message : String(cause)
        }`,
      );
    });
  }
  return sdk;
}

export type LiveContext = {
  sdk: Sdk;
  web3: Awaited<ReturnType<typeof loadWeb3>>;
  connection: Awaited<ReturnType<typeof getConnection>>;
  programId: PublicKey;
  /** What `ReaderContext` wants: a real `Connection` and the program key. */
  reader: ReaderContext;
};

let context: LiveContext | null = null;

export async function liveContext(): Promise<LiveContext> {
  if (context) return context;
  const [sdkModule, web3Module, programId] = await Promise.all([
    loadSdk(),
    loadWeb3(),
    getProgramKey(),
  ]);
  const connection = await getConnection();
  context = {
    sdk: sdkModule,
    web3: web3Module,
    connection,
    programId,
    reader: {
      connection: connection as unknown as ReaderContext["connection"],
      programId,
    },
  };
  return context;
}

export function resetLiveContextForTests(): void {
  context = null;
  sdk = null;
}

const DISCRIMINATOR_CACHE = new Map<string, Uint8Array>();

/**
 * Anchor account discriminator: the first 8 bytes of
 * `sha256("account:<AccountName>")`. This mirrors what the SDK's internal
 * `accountDiscriminator` does; it is recomputed here because that helper is not
 * part of the published surface, and a wrong prefix must fail, never decode.
 */
export async function accountDiscriminatorBytes(name: string): Promise<Uint8Array> {
  const cached = DISCRIMINATOR_CACHE.get(name);
  if (cached) return cached;
  const digest = await sha256Hex(new TextEncoder().encode(`account:${name}`));
  const bytes = new Uint8Array(8);
  for (let i = 0; i < 8; i += 1) {
    bytes[i] = Number.parseInt(digest.slice(i * 2, i * 2 + 2), 16);
  }
  DISCRIMINATOR_CACHE.set(name, bytes);
  return bytes;
}

export class AccountReadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AccountReadError";
  }
}

/**
 * Read and verify one program account. Returns `null` when the account does not
 * exist; throws when it exists but is not the expected type, because decoding the
 * wrong layout silently is worse than failing.
 */
export async function readAccountBytes(
  ctx: LiveContext,
  address: PublicKey,
  accountName: string,
): Promise<Uint8Array | null> {
  const info = await (
    ctx.reader.connection as unknown as {
      getAccountInfo: (
        key: PublicKey,
        commitment?: string,
      ) => Promise<{ owner: PublicKey; data: Uint8Array } | null>;
    }
  ).getAccountInfo(address, "confirmed");
  if (!info) return null;
  if (!info.owner.equals(ctx.programId)) {
    throw new AccountReadError(
      `${address.toBase58()} is owned by ${info.owner.toBase58()}, not by the Fiapact program`,
    );
  }
  const expected = await accountDiscriminatorBytes(accountName);
  const data = new Uint8Array(info.data);
  for (let i = 0; i < expected.length; i += 1) {
    if (data[i] !== expected[i]) {
      throw new AccountReadError(`${address.toBase58()} is not a ${accountName} account`);
    }
  }
  return data;
}

export function clusterName(): "localnet" | "devnet" {
  return rpcTarget().cluster;
}

export function programIdString(): string {
  return getConfig().programId;
}
