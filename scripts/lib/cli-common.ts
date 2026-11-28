/**
 * Shared, deliberately boring helpers for the Fiapact demo scripts.
 *
 * Three rules that this file exists to enforce:
 *
 *   1. **Localnet or devnet only.** Any RPC URL that mentions mainnet is refused
 *      before a Connection is even built.
 *   2. **No key material is ever created, copied, printed or committed.** The
 *      scripts read an existing keypair file (yours) and nothing else. If a file
 *      is missing, the script stops and tells you to create it yourself with
 *      your own tooling.
 *   3. **Nothing is sent unless you asked for it.** The default mode builds and
 *      prints every instruction; `--send` is the only way a transaction leaves
 *      the process.
 *
 * Amounts are USDC base units (6 decimals) as `bigint`, exactly like the SDK.
 */

import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

import {
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";

/** One whole test stablecoin, 6 decimals. */
export const ONE_USDC = 1_000_000n;

/** Default cluster: the local validator. Never mainnet. */
export const DEFAULT_RPC = "http://127.0.0.1:8899";

/** The caller's existing Solana CLI wallet. Read-only, never modified. */
export const CLI_KEYPAIR_PATH = join(homedir(), ".config", "solana", "id.json");

/** Where a human may keep the extra demo signers, outside the repository. */
export function personaKeypairPath(persona: string): string {
  return join(homedir(), ".config", "solana", `fiapact-${persona}.json`);
}

/** Thrown for user errors: a missing flag, a missing key file, a refusal. */
export class DemoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DemoError";
  }
}

// ---------------------------------------------------------------------------
// Arguments
// ---------------------------------------------------------------------------

export interface ArgSpec {
  /** Flags that take no value, e.g. `--send`. */
  boolean?: readonly string[];
  /** Flags that take a value, e.g. `--rpc <url>`. */
  string?: readonly string[];
}

export interface ParsedArgs {
  has(name: string): boolean;
  get(name: string): string | undefined;
  require(name: string): string;
}

/**
 * Parse `--flag`, `--key value` and `--key=value`. Unknown flags are an error,
 * because a silently ignored `--sendd` typo is exactly how a demo sends when the
 * operator expected a dry run.
 */
export function parseArgv(argv: readonly string[], spec: ArgSpec): ParsedArgs {
  const booleans = new Set(spec.boolean ?? []);
  const strings = new Set(spec.string ?? []);
  const flags = new Set<string>();
  const values = new Map<string, string>();

  for (let index = 0; index < argv.length; index += 1) {
    const raw = argv[index]!;
    if (!raw.startsWith("--")) {
      throw new DemoError(`unexpected argument "${raw}": every input is a --flag`);
    }
    const body = raw.slice(2);
    const eq = body.indexOf("=");
    const name = eq === -1 ? body : body.slice(0, eq);
    const inline = eq === -1 ? undefined : body.slice(eq + 1);

    if (!booleans.has(name) && !strings.has(name)) {
      throw new DemoError(`unknown flag --${name}`);
    }
    if (booleans.has(name)) {
      if (inline !== undefined) throw new DemoError(`--${name} takes no value`);
      flags.add(name);
      continue;
    }
    if (inline !== undefined) {
      values.set(name, inline);
      continue;
    }
    const next = argv[index + 1];
    if (next === undefined || next.startsWith("--")) {
      throw new DemoError(`--${name} needs a value`);
    }
    values.set(name, next);
    index += 1;
  }

  return {
    has: (name) => flags.has(name) || values.has(name),
    get: (name) => values.get(name),
    require: (name) => {
      const value = values.get(name);
      if (value === undefined || value === "") {
        throw new DemoError(`--${name} is required`);
      }
      return value;
    },
  };
}

/** Parse a decimal `US$` amount into base units, refusing float slop. */
export function toBaseUnits(amount: string | number, label: string): bigint {
  const text = typeof amount === "number" ? amount.toFixed(6) : amount.trim();
  if (!/^\d+(\.\d{1,6})?$/.test(text)) {
    throw new DemoError(`${label} must be a plain decimal with at most 6 decimals, got "${text}"`);
  }
  const [whole, fraction = ""] = text.split(".");
  return BigInt(whole!) * ONE_USDC + BigInt(fraction.padEnd(6, "0"));
}

/** `US$60.00`, for logs. Dot decimals: these are operator logs, not borrower copy. */
export function formatUsdc(amount: bigint): string {
  const whole = amount / ONE_USDC;
  const fraction = (amount % ONE_USDC).toString().padStart(6, "0");
  return `US$${whole}.${fraction.slice(0, 2)}`;
}

// ---------------------------------------------------------------------------
// Connection
// ---------------------------------------------------------------------------

const MAINNET_MARKERS = ["mainnet", "mainnet-beta", "api.mainnet"];

/** Refuse anything that could be a real network. Devnet and localnet pass. */
export function assertNotMainnet(rpcUrl: string): void {
  const lowered = rpcUrl.toLowerCase();
  for (const marker of MAINNET_MARKERS) {
    if (lowered.includes(marker)) {
      throw new DemoError(
        `refusing RPC "${rpcUrl}": these scripts are devnet/localnet only, never mainnet.`,
      );
    }
  }
}

export function connect(rpcUrl: string): Connection {
  assertNotMainnet(rpcUrl);
  return new Connection(rpcUrl, "confirmed");
}

// ---------------------------------------------------------------------------
// Signers (read-only)
// ---------------------------------------------------------------------------

/**
 * Read an existing keypair file. Never creates one, never writes it back, never
 * prints its contents. The returned object lives in memory for this process.
 */
export function loadKeypair(label: string, path: string): Keypair {
  if (!existsSync(path)) {
    throw new DemoError(
      `${label}: no keypair at ${path}. ` +
        "Create it yourself with your own wallet tooling (this script never runs solana-keygen, " +
        "never writes key material and never copies it into the repository). " +
        "Then pass the path explicitly, e.g. --" + label + "-keypair <path>.",
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    throw new DemoError(`${label}: ${path} is not valid JSON (expected a secret-key byte array)`);
  }
  if (!Array.isArray(parsed) || parsed.length !== 64 || !parsed.every((n) => typeof n === "number")) {
    throw new DemoError(`${label}: ${path} is not a 64-byte secret key array`);
  }
  return Keypair.fromSecretKey(Uint8Array.from(parsed as number[]));
}

/** Short log form of an address. Full keys are printed only where they are the point. */
export function short(address: PublicKey | string): string {
  const text = typeof address === "string" ? address : address.toBase58();
  return text.length <= 12 ? text : `${text.slice(0, 6)}..${text.slice(-4)}`;
}

// ---------------------------------------------------------------------------
// Deterministic placeholder hashes
// ---------------------------------------------------------------------------

/**
 * SHA-256 of a fixed label. Used for `verification_hash`, `screening_hash`,
 * `invoice_hash`, shipment and evidence hashes in TEST DATA.
 *
 * It is a placeholder and it says so: no KYC file, invoice or photo is ever
 * read, hashed or needed. Never use this for a real attestation.
 */
export function placeholderHash(label: string): Uint8Array {
  return Uint8Array.from(createHash("sha256").update(label).digest());
}

export function hex(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("hex");
}

// ---------------------------------------------------------------------------
// Sending
// ---------------------------------------------------------------------------

export interface RunMode {
  /** `true` only when the operator passed `--send`. */
  send: boolean;
  rpcUrl: string;
}

export interface StepOptions {
  /** Human label, printed before the instruction list. */
  label: string;
}

/**
 * Print, or print and send. In plan mode nothing is signed and no request
 * leaves the process except account reads.
 */
export async function runStep(
  connection: Connection,
  mode: RunMode,
  step: StepOptions,
  instructions: readonly import("@solana/web3.js").TransactionInstruction[],
  signers: readonly Keypair[],
): Promise<string | null> {
  const { label } = step;
  const feePayer = signers[0];

  console.log(`\n-> ${label}`);
  if (feePayer) {
    console.log(
      `   signers: ${signers.map((signer) => short(signer.publicKey)).join(", ")}` +
        ` (fee payer ${short(feePayer.publicKey)})`,
    );
  }
  for (const instruction of instructions) {
    console.log(
      `   ${short(instruction.programId)} accounts=${instruction.keys.length} data=${instruction.data.length}B`,
    );
  }

  if (!mode.send) {
    console.log("   (plan mode: not signed, not sent; re-run with --send)");
    return null;
  }
  if (!feePayer) {
    throw new DemoError(`${label}: --send needs at least one signing keypair`);
  }

  const transaction = new Transaction().add(...instructions);
  const signature = await sendAndConfirmTransaction(connection, transaction, [...signers], {
    commitment: "confirmed",
  });
  console.log(`   sent: ${signature}`);
  console.log(`   ${explorerLink(mode.rpcUrl, signature)}`);
  return signature;
}

/** Explorer link that matches the cluster the operator actually used. */
export function explorerLink(rpcUrl: string, signature: string): string {
  const cluster = rpcUrl.includes("devnet")
    ? "?cluster=devnet"
    : rpcUrl.includes("127.0.0.1") || rpcUrl.includes("localhost")
      ? "?cluster=custom&customUrl=" + encodeURIComponent(rpcUrl)
      : "";
  return `https://explorer.solana.com/tx/${signature}${cluster}`;
}

// ---------------------------------------------------------------------------
// Account reads
// ---------------------------------------------------------------------------

export interface RawAccount {
  address: PublicKey;
  data: Uint8Array;
}

/** Read one program-owned account, or `null` when it does not exist yet. */
export async function readProgramAccount(
  connection: Connection,
  address: PublicKey,
  programId: PublicKey,
): Promise<RawAccount | null> {
  const info = await connection.getAccountInfo(address, "confirmed");
  if (!info) return null;
  if (!info.owner.equals(programId)) {
    throw new DemoError(
      `${address.toBase58()} exists but is owned by ${info.owner.toBase58()}, not by the program ` +
        `${programId.toBase58()}: wrong --program-id or wrong cluster.`,
    );
  }
  return { address, data: new Uint8Array(info.data) };
}

/** True when the account exists and is owned by the program. */
export async function accountExists(
  connection: Connection,
  address: PublicKey,
  programId: PublicKey,
): Promise<boolean> {
  return (await readProgramAccount(connection, address, programId)) !== null;
}

export function heading(title: string): void {
  console.log(`\n=== ${title} ===`);
}

export function note(message: string): void {
  console.log(`   ${message}`);
}
