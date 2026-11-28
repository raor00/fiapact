/**
 * Base58 and hex helpers for the zero-backend level verifier (spec 011 §4 C).
 *
 * The browser verifier decodes account keys and hashes without pulling
 * `@solana/web3.js` into the client bundle, so the alphabet and the
 * leading-zero rule are implemented here once. Bitcoin/Solana alphabet, no
 * checksum: a 32-byte key encodes to 43 or 44 characters.
 *
 * Failing closed matters more than being permissive: an invalid character
 * throws instead of decoding to a different key.
 */

const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

const INDEX: Record<string, number> = (() => {
  const table: Record<string, number> = {};
  for (let i = 0; i < ALPHABET.length; i += 1) table[ALPHABET[i]] = i;
  return table;
})();

export class Base58Error extends Error {
  constructor(message: string) {
    super(message);
    this.name = "Base58Error";
  }
}

export function base58Encode(bytes: Uint8Array): string {
  if (bytes.length === 0) return "";

  // Leading zero bytes are '1's in base58; the numeric conversion cannot see them.
  let zeros = 0;
  while (zeros < bytes.length && bytes[zeros] === 0) zeros += 1;

  let value = 0n;
  for (let i = zeros; i < bytes.length; i += 1) {
    value = value * 256n + BigInt(bytes[i]);
  }

  let out = "";
  while (value > 0n) {
    const remainder = Number(value % 58n);
    out = ALPHABET[remainder] + out;
    value /= 58n;
  }
  return "1".repeat(zeros) + out;
}

export function base58Decode(text: string): Uint8Array {
  const clean = text.trim();
  if (clean.length === 0) return new Uint8Array(0);

  let zeros = 0;
  while (zeros < clean.length && clean[zeros] === "1") zeros += 1;

  let value = 0n;
  for (let i = zeros; i < clean.length; i += 1) {
    const digit = INDEX[clean[i]];
    if (digit === undefined) {
      throw new Base58Error(`not a base58 character: ${JSON.stringify(clean[i])}`);
    }
    value = value * 58n + BigInt(digit);
  }

  const body: number[] = [];
  while (value > 0n) {
    body.unshift(Number(value % 256n));
    value /= 256n;
  }
  const out = new Uint8Array(zeros + body.length);
  out.set(body, zeros);
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) out += bytes[i].toString(16).padStart(2, "0");
  return out;
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim().toLowerCase().replace(/^0x/, "");
  if (clean.length % 2 !== 0 || /[^0-9a-f]/.test(clean)) {
    throw new Error("not a hex string");
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/** `7xK2…` style key text -> hex; the live-mode seam needs this for 32-byte pubkeys. */
export function base58ToHex(text: string): string {
  const bytes = base58Decode(text);
  if (bytes.length !== 32) {
    throw new Base58Error(`expected a 32-byte key, got ${bytes.length} bytes`);
  }
  return bytesToHex(bytes);
}

/** Hex digest -> base58 key text (used when a decoder returns raw key bytes). */
export function hexToBase58(hex: string): string {
  return base58Encode(hexToBytes(hex));
}

/** Base58 text that decodes to exactly `length` bytes; anything else is a typo. */
export function isBase58Key(text: string, length = 32): boolean {
  try {
    return base58Decode(text).length === length;
  } catch {
    return false;
  }
}

/** `7xK2…9pQ`: display form, never an identity claim. */
export function truncateKey(text: string, lead = 4, tail = 4): string {
  if (!text) return "—";
  if (text.length <= lead + tail + 1) return text;
  return `${text.slice(0, lead)}…${text.slice(-tail)}`;
}
