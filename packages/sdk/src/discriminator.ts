/**
 * Fiapact SDK — Anchor discriminators, no dependencies.
 *
 * Anchor derives every 8-byte discriminator from SHA-256 of a namespaced name:
 *
 *   instruction: sha256("global:<snake_case_handler_name>")[0..8]
 *   account:     sha256("account:<RustAccountStructName>")[0..8]
 *   event:       sha256("event:<RustEventStructName>")[0..8]
 *
 * The instruction preimage is the **Rust handler identifier**, not the camelCase
 * name the IDL shows. Verified against anchor-syn 0.30.1:
 * `codegen/program/instruction.rs` builds the constant with
 * `sighash("global", ix.raw_method.sig.ident.to_string())` and
 * `codegen/program/dispatch.rs` matches on it, so `create_pact` is
 * `global:create_pact`. The camelCase form only names a generated struct.
 *
 * The account preimage follows the same idea: the Rust account struct name as
 * written (`Pact`, `PactEscrow`, ...). That is the rule this SDK relies on and the
 * one `check-discriminators.mjs` pins against `state.rs`'s type names.
 *
 * The hash comes from Web Crypto (`globalThis.crypto.subtle`), which exists in
 * browsers and in Node without an extra package. It is async, so the builders and
 * readers are async too, and results are memoised per name.
 */

const instructionCache = new Map<string, Uint8Array>();
const accountCache = new Map<string, Uint8Array>();
const eventCache = new Map<string, Uint8Array>();

export async function instructionDiscriminator(
  name: string,
): Promise<Uint8Array> {
  return memoised(instructionCache, `global:${name}`);
}

export async function accountDiscriminator(name: string): Promise<Uint8Array> {
  return memoised(accountCache, `account:${name}`);
}

/**
 * Event discriminator: `sha256("event:<Name>")[0..8]`.
 *
 * `emit!` writes it as the first 8 bytes of the `sol_log_data` payload, and the
 * generated IDL lists the same value for every event it knows about.
 */
export async function eventDiscriminator(name: string): Promise<Uint8Array> {
  return memoised(eventCache, `event:${name}`);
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
  // TypeScript 5.7+ narrowed `BufferSource` to ArrayBuffer-backed views, so a
  // `Uint8Array<ArrayBufferLike>` (which admits `SharedArrayBuffer`) is refused by
  // `subtle.digest` under a DOM lib config — the SDK's own `lib: es2020` build never
  // saw it, `apps/web`'s `next build` does. Copying into a fresh `Uint8Array` gives
  // Web Crypto exactly the ArrayBuffer-backed view it declares, with no cast, in both
  // configurations. Preimages are a few dozen bytes and every digest is memoised, so
  // the copy is paid once per name.
  const digest = await subtle.digest("SHA-256", new Uint8Array(bytes));
  return new Uint8Array(digest);
}
