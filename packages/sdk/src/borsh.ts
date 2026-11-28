/**
 * Fiapact SDK — minimal Borsh encoding, no dependencies.
 *
 * The SDK ships the exact primitives the program needs (u8/u16/u32/u64/i64,
 * bool, fixed byte arrays) instead of pulling a Borsh package. Two reasons:
 * the shapes are tiny, and the encoding stays reviewable without an installed
 * toolchain. This file imports nothing so it can be exercised with plain Node.
 */

/** Read-only byte helpers shared by the encoders and decoders. */
export function concatBytes(...chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const chunk of chunks) total += chunk.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

export function encodeU8(value: number): Uint8Array {
  return new Uint8Array([value & 0xff]);
}

export function encodeBool(value: boolean): Uint8Array {
  return encodeU8(value ? 1 : 0);
}

export function encodeU16(value: number): Uint8Array {
  return encodeUintLE(BigInt(value), 2);
}

export function encodeU32(value: number): Uint8Array {
  return encodeUintLE(BigInt(value), 4);
}

export function encodeU64(value: bigint): Uint8Array {
  return encodeUintLE(value, 8);
}

export function encodeI64(value: bigint): Uint8Array {
  const out = new Uint8Array(8);
  new DataView(out.buffer).setBigInt64(0, value, true);
  return out;
}

/** Fixed-size byte field (`[u8; N]`). Never truncates silently. */
export function encodeFixedBytes(bytes: Uint8Array, length: number): Uint8Array {
  if (bytes.length !== length) {
    throw new RangeError(
      `fiapact: expected ${length} bytes, received ${bytes.length}`,
    );
  }
  return bytes;
}

/**
 * Borsh `Option<T>`: a one-byte tag (0 = none, 1 = some) followed by the value.
 * The encoder is passed in so this stays dependency-free.
 */
export function encodeOption<T>(
  value: T | null | undefined,
  encode: (inner: T) => Uint8Array,
): Uint8Array {
  if (value === null || value === undefined) return encodeU8(0);
  return concatBytes(encodeU8(1), encode(value));
}

function encodeUintLE(value: bigint, length: number): Uint8Array {
  if (value < 0n) throw new RangeError(`fiapact: ${value} is not unsigned`);
  const max = 1n << BigInt(length * 8);
  if (value >= max) {
    throw new RangeError(`fiapact: ${value} does not fit in ${length} bytes`);
  }
  const out = new Uint8Array(length);
  let rest = value;
  for (let i = 0; i < length; i += 1) {
    out[i] = Number(rest & 0xffn);
    rest >>= 8n;
  }
  return out;
}

/** Sequential reader for account data. Throws instead of reading past the end. */
export class BorshReader {
  private readonly data: Uint8Array;
  private offset = 0;

  constructor(data: Uint8Array) {
    this.data = data;
  }

  get position(): number {
    return this.offset;
  }

  get remaining(): number {
    return this.data.length - this.offset;
  }

  u8(): number {
    return this.take(1)[0];
  }

  bool(): boolean {
    const value = this.u8();
    if (value > 1) throw new RangeError("fiapact: invalid bool");
    return value === 1;
  }

  u16(): number {
    return Number(this.readUintLE(2));
  }

  u32(): number {
    return Number(this.readUintLE(4));
  }

  u64(): bigint {
    return this.readUintLE(8);
  }

  i64(): bigint {
    // Read as unsigned then reinterpret: `take` returns a subarray view, so a
    // DataView over `bytes.buffer` would read from the wrong offset.
    const raw = this.readUintLE(8);
    const signBit = 1n << 63n;
    return raw >= signBit ? raw - (1n << 64n) : raw;
  }

  fixed(length: number): Uint8Array {
    return this.take(length);
  }

  /** Borsh `Option<T>`: read the tag, then the value only when it is present. */
  option<T>(read: () => T): T | null {
    const tag = this.u8();
    if (tag === 0) return null;
    if (tag !== 1) throw new RangeError(`fiapact: invalid option tag ${tag}`);
    return read();
  }

  private readUintLE(length: number): bigint {
    const bytes = this.take(length);
    let value = 0n;
    for (let i = length - 1; i >= 0; i -= 1) {
      value = (value << 8n) | BigInt(bytes[i]);
    }
    return value;
  }

  private take(length: number): Uint8Array {
    if (this.remaining < length) {
      throw new RangeError(
        `fiapact: account data ended at ${this.offset + this.remaining}, needed ${length} more bytes`,
      );
    }
    const slice = this.data.subarray(this.offset, this.offset + length);
    this.offset += length;
    return slice;
  }
}
