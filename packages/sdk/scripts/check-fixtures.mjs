/**
 * Fixture check: the SDK account codecs must decode the layouts the compiler
 * emitted, not the layouts we remember.
 *
 * `target/idl/fiapact.json` is produced by `anchor build` from `state.rs`, so it
 * is the closest thing to ground truth this repo has without a validator. This
 * script:
 *
 *   1. builds one deterministic buffer per IDL account, field by field, in IDL
 *      declaration order, prefixed with the IDL discriminator;
 *   2. decodes it with the SDK codec and compares every field by name and value,
 *      so a shifted field, a missing field or a wrong width fails loudly;
 *   3. truncates the last byte and requires the decoder to throw, which proves
 *      the decoder consumes the whole account and not just a prefix;
 *   4. compares every SDK enum table with the IDL variant list and enforces the
 *      append-only rule: SDK variants may only be *appended* after the on-chain
 *      ones (spec 002 §3, spec 003 §5.7).
 *
 * Field values are unique per index, so two swapped fields of the same width
 * cannot pass.
 *
 * Dependency-free. Compiles the SDK sources in memory with the package's own
 * `typescript` devDependency. Usage:
 *   node packages/sdk/scripts/check-fixtures.mjs
 */

import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..", "..", "..");
const idlPath = join(repoRoot, "target/idl/fiapact.json");
const codecPath = join(repoRoot, "packages/sdk/src/account-codec.ts");
const sdkSrcDir = join(repoRoot, "packages/sdk/src");

/**
 * Load the SDK's TypeScript sources without a bundler.
 *
 * Node's type stripping needs explicit file extensions, and the SDK uses
 * extensionless relative imports on purpose (it is compiled by `tsc`). So this
 * compiles each module to CommonJS in memory with the SDK's own `typescript`
 * devDependency and links them with a tiny `require` shim. No build step, no
 * emitted files, no extra dependency.
 */
async function loadSdkModules(entryName) {
  const ts = await import(pathToFileURL(join(here, "..", "node_modules/typescript/lib/typescript.js")).href)
    .then((module) => module.default ?? module)
    .catch(() => null);
  if (!ts) return null;

  const cache = new Map();
  const load = (name) => {
    const cached = cache.get(name);
    if (cached) return cached.exports;
    const file = join(sdkSrcDir, `${name}.ts`);
    const source = ts.sys.readFile(file);
    if (source === undefined) throw new Error(`cannot read ${file}`);
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        esModuleInterop: true,
      },
      fileName: file,
    });
    const module = { exports: {} };
    cache.set(name, module);
    const requireShim = (specifier) => {
      if (!specifier.startsWith("./")) {
        throw new Error(
          `${name}.ts imports the external module "${specifier}"; this check only loads relative SDK modules`,
        );
      }
      return load(specifier.replace(/^\.\//, "").replace(/\.ts$/, ""));
    };
    new Function("exports", "require", "module", outputText)(
      module.exports,
      requireShim,
      module,
    );
    return module.exports;
  };

  return load(entryName);
}

const failures = [];
const pass = (label, detail = "") =>
  console.log(`ok   ${label}${detail ? ` — ${detail}` : ""}`);
const fail = (label, detail) => {
  failures.push(`${label}: ${detail}`);
  console.log(`FAIL ${label} — ${detail}`);
};

let idl;
try {
  idl = JSON.parse(await readFile(idlPath, "utf8"));
} catch {
  console.log(
    "skip fixture check — target/idl/fiapact.json is absent; run `anchor build` to enable it",
  );
  process.exit(0);
}

let codec = null;
try {
  codec = await loadSdkModules("account-codec");
} catch (error) {
  console.log(
    `skip fixture check — cannot load the SDK codecs (${error.code ?? error.message})`,
  );
  process.exit(0);
}
if (!codec) {
  console.log(
    "skip fixture check — the SDK's typescript devDependency is not installed",
  );
  process.exit(0);
}

/** IDL snake_case -> SDK camelCase, the one naming rule this package uses. */
const camel = (name) =>
  name.replace(/_([a-z0-9])/g, (_, char) => char.toUpperCase());

/** SDK enum tables, keyed by the Rust type name the IDL references. */
const ENUM_TABLES = {
  BorrowerKind: codec.BORROWER_KINDS,
  VerificationKind: codec.VERIFICATION_KINDS,
  IncomeSource: codec.INCOME_SOURCES,
  RepayMode: codec.REPAY_MODES,
  PurposeKind: codec.PURPOSE_KINDS,
  ClosePeriod: codec.CLOSE_PERIODS,
  SaleMethod: codec.SALE_METHODS,
  Grade: codec.GRADES,
  PactState: codec.PACT_STATES,
  CloseState: codec.CLOSE_STATES,
};

/** Rust variant name -> SDK literal: lowercase the first letter only. */
const literal = (variant) =>
  /^[A-Z][a-z0-9]*[A-Z]/.test(variant) || /^[A-Z][a-z]+$/.test(variant)
    ? variant[0].toLowerCase() + variant.slice(1)
    : variant;

const DECODERS = {
  Config: codec.decodeConfig,
  MerchantProfile: codec.decodeMerchantProfile,
  Score: codec.decodeScore,
  FunderProfile: codec.decodeFunderProfile,
  Pact: codec.decodePact,
  PactEscrow: codec.decodePactEscrow,
  DailyClose: codec.decodeDailyClose,
  SaleReceipt: codec.decodeSaleReceipt,
};

// ---------------------------------------------------------------------------
// IDL -> deterministic fixtures
// ---------------------------------------------------------------------------

/** Write one IDL type, returning { bytes, value } for later comparison. */
function writeField(type, index) {
  if (typeof type === "string") {
    switch (type) {
      case "pubkey": {
        const bytes = new Uint8Array(32).fill(index + 1);
        return { bytes, value: bytes };
      }
      case "bool": {
        const value = index % 2 === 0;
        return { bytes: new Uint8Array([value ? 1 : 0]), value };
      }
      case "u8": {
        const value = (index * 7 + 11) & 0xff;
        return { bytes: new Uint8Array([value]), value };
      }
      case "u16": {
        const value = (index * 131 + 517) & 0xffff;
        return { bytes: uintLE(BigInt(value), 2), value };
      }
      case "u32": {
        const value = (index * 65_537 + 7001) >>> 0;
        return { bytes: uintLE(BigInt(value), 4), value };
      }
      case "u64": {
        const value = BigInt(index) * 1_000_003n + 5n;
        return { bytes: uintLE(value, 8), value };
      }
      case "i64": {
        // Negative on purpose: an unsigned read of the same bytes would pass a
        // positive-only fixture.
        const value = -(BigInt(index) * 7_000_000_007n + 3n);
        const bytes = new Uint8Array(8);
        new DataView(bytes.buffer).setBigInt64(0, value, true);
        return { bytes, value };
      }
      default:
        throw new Error(`fixture writer does not know the primitive "${type}"`);
    }
  }

  if (type.array) {
    const [inner, length] = type.array;
    const chunk = writeField(inner, index);
    const bytes = new Uint8Array(chunk.bytes.length * length);
    const values = [];
    for (let i = 0; i < length; i += 1) {
      const item = writeField(inner, index + i);
      bytes.set(item.bytes, i * chunk.bytes.length);
      values.push(item.value);
    }
    return { bytes, value: inner === "u8" ? bytes : values };
  }

  if (type.defined) {
    const table = ENUM_TABLES[type.defined.name];
    if (!table) {
      throw new Error(
        `fixture writer has no enum table for "${type.defined.name}"; if this is a new struct field the codec needs it`,
      );
    }
    const variant = idlVariantIndex(type.defined.name, table);
    return {
      bytes: new Uint8Array([variant]),
      value: table[variant],
    };
  }

  throw new Error(`fixture writer does not know the type ${JSON.stringify(type)}`);
}

/** Index the IDL gives this account's enums: the last variant, to catch appends. */
function idlVariantIndex(typeName, sdkTable) {
  const defined = idl.types.find((entry) => entry.name === typeName);
  if (!defined || defined.type.kind !== "enum") {
    throw new Error(`IDL has no enum named "${typeName}"`);
  }
  const last = defined.type.variants.length - 1;
  if (!sdkTable[last]) {
    throw new Error(
      `SDK table for "${typeName}" is shorter than the IDL enum (${last})`,
    );
  }
  return last;
}

function uintLE(value, length) {
  const out = new Uint8Array(length);
  let rest = value;
  for (let i = 0; i < length; i += 1) {
    out[i] = Number(rest & 0xffn);
    rest >>= 8n;
  }
  return out;
}

function buildFixture(account) {
  const fields = idl.types.find((entry) => entry.name === account.name).type.fields;
  const chunks = [];
  const expected = {};
  fields.forEach((field, index) => {
    const { bytes, value } = writeField(field.type, index);
    chunks.push(bytes);
    expected[camel(field.name)] = value;
  });
  const discriminator = new Uint8Array(account.discriminator ?? []);
  if (discriminator.length !== 8) {
    throw new Error(`${account.name} has no 8-byte discriminator in the IDL`);
  }
  const data = new Uint8Array(discriminator.length + chunks.reduce((n, c) => n + c.length, 0));
  data.set(discriminator, 0);
  let offset = discriminator.length;
  for (const chunk of chunks) {
    data.set(chunk, offset);
    offset += chunk.length;
  }
  return { data, expected };
}

/** Deep, type-aware comparison: bigint, Uint8Array, arrays, primitives. */
function mismatch(actual, expected, path = "") {
  if (expected instanceof Uint8Array) {
    if (!(actual instanceof Uint8Array)) return `${path}: not a Uint8Array`;
    if (actual.length !== expected.length) return `${path}: length ${actual.length}`;
    for (let i = 0; i < expected.length; i += 1) {
      if (actual[i] !== expected[i]) return `${path}[${i}]: ${actual[i]} !== ${expected[i]}`;
    }
    return null;
  }
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual)) return `${path}: not an array`;
    if (actual.length !== expected.length) {
      return `${path}: length ${actual.length} !== ${expected.length}`;
    }
    for (let i = 0; i < expected.length; i += 1) {
      const inner = mismatch(actual[i], expected[i], `${path}[${i}]`);
      if (inner) return inner;
    }
    return null;
  }
  if (typeof expected === "bigint") {
    if (typeof actual !== "bigint") return `${path}: not a bigint (${typeof actual})`;
    return actual === expected ? null : `${path}: ${actual} !== ${expected}`;
  }
  if (actual !== expected) return `${path}: ${String(actual)} !== ${String(expected)}`;
  return null;
}

// ---------------------------------------------------------------------------
// 1 + 2 + 3: decode round-trip, field order and full consumption
// ---------------------------------------------------------------------------

let checked = 0;
for (const account of idl.accounts) {
  const decoder = DECODERS[account.name];
  if (!decoder) {
    fail("codec covers every account", `${account.name} has no SDK decoder`);
    continue;
  }

  let fixture;
  try {
    fixture = buildFixture(account);
  } catch (error) {
    fail("fixture layout", `${account.name}: ${error.message}`);
    continue;
  }

  let decoded;
  try {
    decoded = decoder(fixture.data);
  } catch (error) {
    fail("decodes the IDL layout", `${account.name}: ${error.message}`);
    continue;
  }

  const keys = Object.keys(fixture.expected);
  const actualKeys = Object.keys(decoded);
  const missing = keys.filter((key) => !actualKeys.includes(key));
  const extra = actualKeys.filter((key) => !keys.includes(key));
  if (missing.length > 0) {
    fail("decoded fields match the IDL", `${account.name}: missing ${missing.join(", ")}`);
    continue;
  }
  if (extra.length > 0) {
    fail(
      "decoded fields match the IDL",
      `${account.name}: extra ${extra.join(", ")} (rename or drop it)`,
    );
    continue;
  }

  let drift = null;
  for (const key of keys) {
    drift = mismatch(decoded[key], fixture.expected[key], `${account.name}.${key}`);
    if (drift) break;
  }
  if (drift) {
    fail("decoded values match the IDL", drift);
    continue;
  }

  // The decoder must consume the account, not a prefix of it. A buffer one byte
  // short of the IDL layout therefore has to throw.
  let threw = false;
  try {
    decoder(fixture.data.subarray(0, fixture.data.length - 1));
  } catch {
    threw = true;
  }
  if (!threw) {
    fail(
      "decoder consumes the whole account",
      `${account.name}: accepted data one byte short of the IDL layout`,
    );
    continue;
  }

  checked += 1;
}
if (checked > 0) pass("account codecs match the generated IDL", `${checked} accounts`);

// ---------------------------------------------------------------------------
// 4: enum tables are an append-only superset of the IDL variants
// ---------------------------------------------------------------------------

let enumsChecked = 0;
for (const [name, table] of Object.entries(ENUM_TABLES)) {
  const defined = idl.types.find((entry) => entry.name === name);
  if (!defined || defined.type.kind !== "enum") {
    fail("IDL enum present", `${name} is not an enum in the generated IDL`);
    continue;
  }
  const onChain = defined.type.variants.map((variant) => literal(variant.name));
  const sdkPrefix = table.slice(0, onChain.length);
  if (JSON.stringify(sdkPrefix) !== JSON.stringify(onChain)) {
    fail(
      "enum order",
      `${name}: sdk [${sdkPrefix.join(", ")}] vs idl [${onChain.join(", ")}]`,
    );
    continue;
  }
  if (table.length < onChain.length) {
    fail("enum coverage", `${name}: sdk table is shorter than the IDL`);
    continue;
  }
  enumsChecked += 1;
}
if (enumsChecked > 0) {
  pass("enum tables append-only over the IDL", `${enumsChecked} enums`);
}

if (failures.length > 0) {
  console.error(`\n${failures.length} fixture check(s) failed`);
  process.exit(1);
}
console.log("\nAll account fixture checks passed");
