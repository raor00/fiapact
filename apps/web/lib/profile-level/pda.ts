/**
 * Program-derived addresses in the browser (spec 011 §4 C, proof 1).
 *
 * A judge's browser has to find `Config` and `MerchantProfile` without any
 * backend, and without shipping `@solana/web3.js` to the client. Derivation is
 * the documented Solana rule and nothing else:
 *
 *   address = sha256(seeds... || programId || "ProgramDerivedAddress")
 *
 * and the result is only a valid PDA when those bytes are **not** a point on
 * the ed25519 curve, which is what `isOnCurve` decides below with plain BigInt
 * field arithmetic (p = 2^255 - 19, no dependency).
 *
 * A wrong answer here would make the verifier read the wrong account, which is
 * the same as lying. Every step throws instead of guessing.
 */

import { base58Decode, base58Encode, hexToBytes } from "./base58";

const P = 2n ** 255n - 19n;

/** Twisted-Edwards `d` constant: -121665/121666 mod p. */
const D = 37095705934669439343138083508754565189542113879843219016388785533085940283555n;

const PDA_MARKER = new TextEncoder().encode("ProgramDerivedAddress");

function mod(value: bigint): bigint {
  const remainder = value % P;
  return remainder >= 0n ? remainder : remainder + P;
}

function powMod(base: bigint, exponent: bigint): bigint {
  let result = 1n;
  let factor = mod(base);
  let power = exponent;
  while (power > 0n) {
    if (power & 1n) result = mod(result * factor);
    factor = mod(factor * factor);
    power >>= 1n;
  }
  return result;
}

function invert(value: bigint): bigint {
  return powMod(value, P - 2n);
}

/** Square root mod p for p = 5 (mod 8); `null` means the value is not a square. */
function sqrtMod(value: bigint): bigint | null {
  if (value === 0n) return 0n;
  const candidate = powMod(value, (P + 3n) / 8n);
  if (mod(candidate * candidate - value) === 0n) return candidate;
  const i = powMod(2n, (P - 1n) / 4n);
  const alt = mod(candidate * i);
  if (mod(alt * alt - value) === 0n) return alt;
  return null;
}

function littleEndianToBigInt(bytes: Uint8Array): bigint {
  let value = 0n;
  for (let i = bytes.length - 1; i >= 0; i -= 1) {
    value = (value << 8n) | BigInt(bytes[i]);
  }
  return value;
}

/**
 * True when the 32 bytes are a compressed ed25519 point, i.e. **not** a valid
 * program address. `x = 0` and a non-residue `x²` are the two edges a naive
 * implementation gets wrong, so both are handled explicitly.
 */
export function isOnCurve(bytes: Uint8Array): boolean {
  if (bytes.length !== 32) throw new Error(`expected 32 bytes, got ${bytes.length}`);
  const copy = Uint8Array.from(bytes);
  // The top bit holds the x sign and is not part of y.
  copy[31] &= 0x7f;

  const y = littleEndianToBigInt(copy);
  if (y >= P) return false;

  const y2 = mod(y * y);
  const u = mod(y2 - 1n);
  const v = mod(D * y2 + 1n);
  if (v === 0n) return false;

  const x2 = mod(u * invert(v));
  if (x2 === 0n) return true;
  return sqrtMod(x2) !== null;
}

async function sha256(parts: Uint8Array[]): Promise<Uint8Array> {
  const subtle = (globalThis as unknown as { crypto?: { subtle?: SubtleCrypto } }).crypto?.subtle;
  if (!subtle) throw new Error("WebCrypto is unavailable in this runtime");
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const buffer = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    buffer.set(part, offset);
    offset += part.length;
  }
  const digest = await subtle.digest("SHA-256", buffer as unknown as ArrayBuffer);
  return new Uint8Array(digest);
}

/**
 * Program id text -> bytes. The configured id is base58 key text; a 64-hex
 * value is accepted too so a misconfigured env fails loudly here instead of
 * deriving a plausible wrong address.
 */
export function programIdBytes(programId: string): Uint8Array {
  const clean = programId.trim();
  const bytes = /^[0-9a-fA-F]{64}$/.test(clean) ? hexToBytes(clean) : base58Decode(clean);
  if (bytes.length !== 32) {
    throw new Error(`program id must be 32 bytes, got ${bytes.length}`);
  }
  return bytes;
}

/** One candidate address, or `null` when the hash lands on the curve. */
export async function createProgramAddress(
  seeds: Uint8Array[],
  program: Uint8Array,
): Promise<Uint8Array | null> {
  if (program.length !== 32) throw new Error("program id must be 32 bytes");
  for (const seed of seeds) {
    if (seed.length > 32) throw new Error("a PDA seed is limited to 32 bytes");
  }
  const hash = await sha256([...seeds, program, PDA_MARKER]);
  return isOnCurve(hash) ? null : hash;
}

/**
 * `findProgramAddressSync` semantics: the highest bump that lands off the curve.
 * Returns raw bytes; callers encode them with `base58Encode`.
 */
export async function findProgramAddress(
  seeds: Uint8Array[],
  program: Uint8Array,
): Promise<Uint8Array> {
  for (let bump = 255; bump >= 0; bump -= 1) {
    const candidate = await createProgramAddress([...seeds, new Uint8Array([bump])], program);
    if (candidate) return candidate;
  }
  throw new Error("no viable program address for these seeds");
}

const CONFIG_SEED = new TextEncoder().encode("config");
const MERCHANT_SEED = new TextEncoder().encode("merchant");

/** `Config` PDA: `[b"config"]`. */
export async function deriveConfigAddress(programId: string): Promise<string> {
  const address = await findProgramAddress([CONFIG_SEED], programIdBytes(programId));
  return base58Encode(address);
}

/** `MerchantProfile` PDA: `[b"merchant", owner]`. */
export async function deriveMerchantProfileAddress(
  owner: string,
  programId: string,
): Promise<string> {
  const address = await findProgramAddress(
    [MERCHANT_SEED, base58Decode(owner)],
    programIdBytes(programId),
  );
  return base58Encode(address);
}
