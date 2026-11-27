/**
 * Fiapact SDK — Anchor discriminators, no dependencies.
 *
 * Anchor derives every 8-byte discriminator from SHA-256 of a namespaced name:
 *
 *   instruction: sha256("global:<camelCaseName>")[0..8]
 *   account:     sha256("account:<PascalCaseName>")[0..8]
 *
 * The hash comes from Web Crypto (`globalThis.crypto.subtle`), which exists in
 * browsers and in Node without an extra package. It is async, so the builders and
 * readers are async too, and results are memoised per name.
 */

const instructionCache = new Map<string, Uint8Array>();
const accountCache = new Map<string, Uint8Array>();

export async function instructionDiscriminator(
  name: string,
): Promise<Uint8Array> {
  return memoised(instructionCache, `global:${name}`);
}

export async function accountDiscriminator(name: string): Promise<Uint8Array> {
  return memoised(accountCache, `account:${name}`);
}

async function memoised(
  cache: Map<string, Uint8Array>,
  preimage: string,
): Promise<Uint8Array> {
  const cached = cache.get(preimage);
  if (cached) return cached;

  const bytes = new TextEncoder().encode(preimage);
  const digest = await sha256(bytes);
  const discriminator = digest.slice(0, 8);
  cache.set(preimage, discriminator);
  return discriminator;
}

async function sha256(bytes: Uint8Array): Promise<Uint8Array> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error(
      "fiapact: Web Crypto is unavailable in this runtime; discriminators cannot be derived",
    );
  }
  const digest = await subtle.digest("SHA-256", bytes as unknown as BufferSource);
  return new Uint8Array(digest);
}
