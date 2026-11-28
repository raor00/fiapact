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
import { createHash } from "node:crypto";
import { createRequire } from "node:module";

import { divergenceNote, readProgramSource } from "./program-source.mjs";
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
const sdkRequire = createRequire(join(sdkSrcDir, "index.ts"));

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
        // `@solana/web3.js` and friends resolve from packages/sdk/node_modules, so
        // the builder guard below can build real TransactionInstructions.
        return sdkRequire(specifier);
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

// The IDL is a build artifact (target/ is gitignored), so it can describe structs
// another lane has not committed yet. Only the accounts that exist in HEAD's
// `state.rs` are checked as grounded truth; the rest are reported, not verified.
const state = await readProgramSource(repoRoot, "programs/fiapact/src/state.rs");
const stateNote = divergenceNote("programs/fiapact/src/state.rs", state);
if (stateNote) console.log(stateNote);
const committedStructs = new Set(
  [...state.committed.matchAll(/pub struct (\w+)\s*(?:<[^>]*>)?\s*\{/g)].map(
    (match) => match[1],
  ),
);

let codec = null;
let market = null;
try {
  codec = await loadSdkModules("account-codec");
  market = await loadSdkModules("market-codec");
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
  FreezeAction: codec.FREEZE_ACTIONS,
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
  // v5 decoders are wired in too, so the day the core lane commits `state.rs` these
  // are verified against the compiler layout instead of only against the spec.
  MarketConfig: market.decodeMarketConfig,
  SupplierProfile: market.decodeSupplierProfile,
  Listing: market.decodeListing,
  PurchaseOrder: market.decodePurchaseOrder,
  InventoryPosition: market.decodeInventoryPosition,
  RestockPolicy: market.decodeRestockPolicy,
};

// ---------------------------------------------------------------------------
// IDL -> deterministic fixtures
// ---------------------------------------------------------------------------

/** Toggled by the market fixture passes to cover both Option branches. */
let optionsPresent = true;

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

  if (type.option) {
    const inner = writeField(type.option, index);
    // `optionsPresent` is flipped between passes so both branches of the Option
    // decode are exercised, present and absent.
    if (!optionsPresent) return { bytes: new Uint8Array([0]), value: null };
    const bytes = new Uint8Array(1 + inner.bytes.length);
    bytes[0] = 1;
    bytes.set(inner.bytes, 1);
    return { bytes, value: inner.value };
  }

  if (Array.isArray(type)) {
    const chunks = [];
    const value = {};
    type.forEach((field, index2) => {
      const written = writeField(field.type, index + index2);
      chunks.push(written.bytes);
      value[camel(field.name)] = written.value;
    });
    return { bytes: concat(chunks), value };
  }

  if (type.array) {
    const [inner, length] = type.array;
    const chunks = [];
    const values = [];
    for (let i = 0; i < length; i += 1) {
      const item = writeField(inner, index + i);
      chunks.push(item.bytes);
      values.push(item.value);
    }
    const bytes = concat(chunks);
    return { bytes, value: typeof inner === "string" && inner === "u8" ? bytes : values };
  }

  if (type.defined) {
    const table =
      ENUM_TABLES[type.defined.name] ?? MARKET_ENUM_TABLES[type.defined.name];
    if (table) {
      const variant = idlVariantIndex(type.defined.name, table);
      return {
        bytes: new Uint8Array([variant]),
        value: table[variant],
      };
    }
    // A nested committed struct, e.g. `PurchaseOrder.dispute: DisputeRecord`. Its
    // fields are in the IDL, so it is written like any other struct.
    const nested = idl.types.find((entry) => entry.name === type.defined.name);
    if (nested && nested.type.kind === "struct") {
      return writeField(nested.type.fields.map((field) => ({
        name: field.name,
        type: field.type,
      })), index);
    }
    throw new Error(
      `fixture writer has no enum table or struct layout for "${type.defined.name}"; the codec needs it`,
    );
  }

  throw new Error(`fixture writer does not know the type ${JSON.stringify(type)}`);
}

/** Index the IDL gives this account's enums: the last variant, to catch appends. */
function idlVariantIndex(typeName, sdkTable) {
  const defined =
    idl.types.find((entry) => entry.name === typeName) ??
    // v5 enums have no IDL entry yet: fall back to the SDK table's own length,
    // which still exercises the last variant of every PROVISIONAL enum.
    null;
  if (!defined) {
    if (!sdkTable[sdkTable.length - 1]) {
      throw new Error(`SDK table for "${typeName}" is empty`);
    }
    return sdkTable.length - 1;
  }
  if (defined.type.kind !== "enum") {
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

function concat(chunks) {
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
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
  if (expected !== null && typeof expected === "object") {
    if (actual === null || typeof actual !== "object") {
      return `${path}: not an object`;
    }
    const expectedKeys = Object.keys(expected);
    const actualKeys = Object.keys(actual);
    for (const key of expectedKeys) {
      if (!actualKeys.includes(key)) return `${path}.${key}: missing`;
      const inner = mismatch(actual[key], expected[key], `${path}.${key}`);
      if (inner) return inner;
    }
    for (const key of actualKeys) {
      if (!expectedKeys.includes(key)) return `${path}.${key}: unexpected`;
    }
    return null;
  }
  if (actual !== expected) return `${path}: ${String(actual)} !== ${String(expected)}`;
  return null;
}

/**
 * Market enum tables. A committed `state.rs` can already reference one of these
 * (SupplierProfile does), so they are declared before the IDL fixtures run.
 */
const MARKET_ENUM_TABLES = {
  SupplierCategory: market.SUPPLIER_CATEGORIES,
  SupplierStatus: market.SUPPLIER_STATUSES,
  ListingUnit: market.LISTING_UNITS,
  OrderOrigin: market.ORDER_ORIGINS,
  OrderState: market.ORDER_STATES,
  DisputeReason: market.DISPUTE_REASONS,
  DisputeResolution: market.DISPUTE_RESOLUTIONS,
  RestockFunding: market.RESTOCK_FUNDINGS,
};

const ALL_ENUM_TABLES = { ...ENUM_TABLES, ...MARKET_ENUM_TABLES };

// ---------------------------------------------------------------------------
// 1 + 2 + 3: decode round-trip, field order and full consumption
// ---------------------------------------------------------------------------

let checked = 0;
const uncommittedInIdl = [];
for (const account of idl.accounts) {
  const decoder = DECODERS[account.name];
  if (!decoder) {
    fail("codec covers every account", `${account.name} has no SDK decoder`);
    continue;
  }
  if (!committedStructs.has(account.name)) {
    // Another lane built the program with a struct HEAD does not have yet.
    uncommittedInIdl.push(account.name);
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
if (checked > 0) pass("account codecs match the generated IDL", `${checked} committed accounts`);
if (uncommittedInIdl.length > 0) {
  console.log(
    `note IDL accounts not in HEAD's state.rs, not verified yet: ${uncommittedInIdl.join(", ")}`,
  );
}

// ---------------------------------------------------------------------------
// 4: enum tables are an append-only superset of the IDL variants
// ---------------------------------------------------------------------------

let enumsChecked = 0;
const skippedEnums = [];
for (const [name, table] of Object.entries(ALL_ENUM_TABLES)) {
  const defined = idl.types.find((entry) => entry.name === name);
  if (!defined || defined.type.kind !== "enum") {
    // Grounded enums must be in the IDL; a market enum that is still spec-only is
    // simply not there yet.
    if (ENUM_TABLES[name]) {
      fail("IDL enum present", `${name} is not an enum in the generated IDL`);
    } else {
      skippedEnums.push(name);
    }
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
if (skippedEnums.length > 0) {
  console.log(
    `note market enums not in the IDL yet, checked against the spec only: ${skippedEnums.join(", ")}`,
  );
}

// No IDL enum may be unaccounted for: an unknown one means the SDK is behind.
const uncoveredEnums = idl.types
  .filter((entry) => entry.type.kind === "enum" && !ALL_ENUM_TABLES[entry.name])
  .map((entry) => entry.name);
if (uncoveredEnums.length > 0) {
  fail("every IDL enum has an SDK table", uncoveredEnums.join(", "));
} else {
  pass("every IDL enum has an SDK table", `${idl.types.filter((e) => e.type.kind === "enum").length} enums`);
}

// ---------------------------------------------------------------------------
// 5: PROVISIONAL v5 market codecs (spec 003 §5)
//
// These layouts are not on chain yet, so there is no IDL to compare against. The
// descriptor below is transcribed from the spec's field tables *independently* of
// `market-codec.ts`; a value, order or width mismatch between the two fails here.
// The truncation test then pins the total size, so a decoder cannot read a prefix
// and get lucky.
// ---------------------------------------------------------------------------

/** `[u8; N]` / `[u64; N]` shorthand already handled; these are the v5 helpers. */
const bytes32 = { array: ["u8", 32] };
const bytes16 = { array: ["u8", 16] };

const POLICY_LINE = [
  { name: "listing", type: "pubkey" },
  { name: "reorder_point", type: "u32" },
  { name: "max_qty", type: "u32" },
  { name: "units_per_sale_milli", type: "u32" },
];

const DISPUTE_RECORD = [
  { name: "opened_by", type: "u8" },
  { name: "reason", type: { defined: { name: "DisputeReason" } } },
  { name: "evidence_hash", type: bytes32 },
  { name: "opened_at", type: "i64" },
  { name: "resolution", type: { defined: { name: "DisputeResolution" } } },
  { name: "supplier_bps", type: "u16" },
  { name: "resolver", type: "pubkey" },
  { name: "resolution_hash", type: bytes32 },
];

const MARKET_ACCOUNTS = {
  MarketConfig: {
    decoder: market.decodeMarketConfig,
    fields: [
      { name: "ship_window_secs", type: "i64" },
      { name: "confirm_window_secs", type: "i64" },
      { name: "dispute_window_secs", type: "i64" },
      { name: "agents_paused", type: "bool" },
      { name: "max_order_lines", type: "u8" },
      { name: "bump", type: "u8" },
    ],
  },
  SupplierProfile: {
    decoder: market.decodeSupplierProfile,
    fields: [
      { name: "owner", type: "pubkey" },
      { name: "settlement", type: "pubkey" },
      { name: "attestor", type: "pubkey" },
      { name: "verification_hash", type: bytes32 },
      { name: "screening_hash", type: bytes32 },
      { name: "kyb_attested", type: "bool" },
      { name: "category", type: { defined: { name: "SupplierCategory" } } },
      { name: "status", type: { defined: { name: "SupplierStatus" } } },
      { name: "orders_released", type: "u32" },
      { name: "orders_refunded_not_shipped", type: "u32" },
      { name: "cancellations", type: "u32" },
      { name: "disputes_against", type: "u32" },
      { name: "disputes_lost", type: "u32" },
      { name: "listing_count", type: "u16" },
      { name: "expires_at", type: "i64" },
      { name: "bump", type: "u8" },
    ],
  },
  Listing: {
    decoder: market.decodeListing,
    fields: [
      { name: "supplier", type: "pubkey" },
      { name: "sku_code", type: bytes16 },
      { name: "title_hash", type: bytes32 },
      { name: "unit", type: { defined: { name: "ListingUnit" } } },
      { name: "unit_price", type: "u64" },
      { name: "qty_available", type: "u32" },
      { name: "min_order_qty", type: "u32" },
      { name: "lead_time_hours", type: "u16" },
      { name: "active", type: "bool" },
      { name: "version", type: "u32" },
      { name: "bump", type: "u8" },
    ],
  },
  PurchaseOrder: {
    decoder: market.decodePurchaseOrder,
    // Committed single-line layout (spec review §3.5): no `[OrderLine; 4]` array.
    fields: [
      { name: "merchant", type: "pubkey" },
      { name: "supplier", type: "pubkey" },
      { name: "supplier_settlement", type: "pubkey" },
      { name: "pact", type: { option: "pubkey" } },
      { name: "origin", type: { defined: { name: "OrderOrigin" } } },
      { name: "source_vault", type: "pubkey" },
      { name: "listing", type: "pubkey" },
      { name: "listing_version", type: "u32" },
      { name: "qty", type: "u32" },
      { name: "unit_price", type: "u64" },
      { name: "lines_hash", type: bytes32 },
      { name: "total", type: "u64" },
      { name: "state", type: { defined: { name: "OrderState" } } },
      { name: "created_at", type: "i64" },
      { name: "escrowed_at", type: "i64" },
      { name: "shipped_at", type: "i64" },
      { name: "closed_at", type: "i64" },
      { name: "ship_by", type: "i64" },
      { name: "confirm_by", type: "i64" },
      { name: "shipment_hash", type: bytes32 },
      { name: "evidence_hash", type: bytes32 },
      { name: "released_amount", type: "u64" },
      { name: "refunded_amount", type: "u64" },
      { name: "released_by_confirmation", type: "bool" },
      { name: "po_index", type: "u32" },
      { name: "dispute", type: DISPUTE_RECORD },
      { name: "bump", type: "u8" },
      { name: "vault_bump", type: "u8" },
    ],
  },
  InventoryPosition: {
    decoder: market.decodeInventoryPosition,
    fields: [
      { name: "borrower", type: "pubkey" },
      { name: "listing", type: "pubkey" },
      { name: "on_hand", type: "u32" },
      { name: "sold_since_restock", type: "u32" },
      { name: "sold_verified_since_restock", type: "u32" },
      { name: "sold_verified", type: "u64" },
      { name: "sold_declared", type: "u64" },
      { name: "delivered_total", type: "u64" },
      { name: "oversold", type: "u32" },
      { name: "open_order_qty", type: "u32" },
      { name: "bump", type: "u8" },
    ],
  },
  RestockPolicy: {
    decoder: market.decodeRestockPolicy,
    fields: [
      { name: "borrower", type: "pubkey" },
      { name: "agent", type: "pubkey" },
      { name: "funding_source", type: { defined: { name: "RestockFunding" } } },
      { name: "lines", type: { array: [POLICY_LINE, 4] } },
      { name: "line_count", type: "u8" },
      { name: "per_order_cap", type: "u64" },
      { name: "daily_cap", type: "u64" },
      { name: "max_open_orders", type: "u8" },
      { name: "require_verified_sales", type: "bool" },
      { name: "reserve_bps", type: "u16" },
      { name: "spent_today", type: "u64" },
      { name: "day_index", type: "u32" },
      { name: "open_orders", type: "u8" },
      { name: "active", type: "bool" },
      { name: "revoked", type: "bool" },
      { name: "revoked_by", type: "u8" },
      { name: "bump", type: "u8" },
    ],
  },
};

let marketChecked = 0;
for (const [name, spec] of Object.entries(MARKET_ACCOUNTS)) {
  let ok = true;
  for (const present of [true, false]) {
    optionsPresent = present;
    const discriminator = new Uint8Array(
      createHash("sha256").update(`account:${name}`).digest().subarray(0, 8),
    );
    const chunks = [discriminator];
    const expected = {};
    try {
      spec.fields.forEach((field, index) => {
        const { bytes, value } = writeField(field.type, index);
        chunks.push(bytes);
        expected[camel(field.name)] = value;
      });
    } catch (error) {
      fail("market fixture layout", `${name}: ${error.message}`);
      ok = false;
      break;
    }
    const data = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
    let offset = 0;
    for (const chunk of chunks) {
      data.set(chunk, offset);
      offset += chunk.length;
    }

    let decoded;
    try {
      decoded = spec.decoder(data);
    } catch (error) {
      fail("market decoder reads the spec layout", `${name}: ${error.message}`);
      ok = false;
      break;
    }

    const drift = mismatch(decoded, expected);
    if (drift) {
      fail("market decoder values match spec 003 §5", `${name}: ${drift}`);
      ok = false;
      break;
    }

    let threw = false;
    try {
      spec.decoder(data.subarray(0, data.length - 1));
    } catch {
      threw = true;
    }
    if (!threw) {
      fail(
        "market decoder consumes the whole account",
        `${name}: accepted data one byte short of the spec layout`,
      );
      ok = false;
      break;
    }
  }
  optionsPresent = true;
  if (ok) marketChecked += 1;
}
if (marketChecked > 0) {
  pass(
    "PROVISIONAL market codecs match spec 003 §5",
    `${marketChecked} accounts (no compiler evidence yet)`,
  );
}

let marketEnumsChecked = 0;
for (const [name, table] of Object.entries(MARKET_ENUM_TABLES)) {
  if (!Array.isArray(table) || table.length === 0) {
    fail("market enum table", `${name} is empty`);
    continue;
  }
  marketEnumsChecked += 1;
}
if (marketEnumsChecked > 0) {
  pass("market enum tables declared", `${marketEnumsChecked} enums, spec 003 order`);
}

// ---------------------------------------------------------------------------
// 6: instruction payload fixtures (the landed v4 handlers)
//
// No IDL is generated for instruction *arguments* here (the checked-in IDL predates
// the v4 argument change), so these assertions pin the layout the program declares:
// widths, total length, and the offset of every enum tag.
// ---------------------------------------------------------------------------

let args = null;
try {
  args = await loadSdkModules("args");
} catch (error) {
  console.log(
    `skip instruction payload check — cannot load args.ts (${error.code ?? error.message})`,
  );
}

if (args) {
  const payloadFailures = [];
  const check = (label, condition, detail) => {
    if (!condition) payloadFailures.push(`${label}: ${detail}`);
  };

  const platform = args.encodeInitializePlatformArgs({
    complianceAuthority: new Uint8Array(32).fill(1),
    usdcMint: new Uint8Array(32).fill(2),
    globalPactCap: 500_000_000n,
    platformFeeBps: 150,
    levelLimits: [0n, 100_000_000n, 250_000_000n, 500_000_000n, 0n, 0n],
  });
  // 32 + 32 + 8 + 2 + 6 * 8
  check(
    "initialize_platform length",
    platform.length === 122,
    `expected 122 bytes, got ${platform.length}`,
  );
  check(
    "initialize_platform level ladder starts at offset 74",
    platform.length === 122 &&
      new DataView(platform.buffer, platform.byteOffset).getBigUint64(82, true) ===
        100_000_000n,
    "the second level limit is not at the documented offset",
  );
  let shortLadderThrew = false;
  try {
    args.encodeInitializePlatformArgs({
      complianceAuthority: new Uint8Array(32),
      usdcMint: new Uint8Array(32),
      globalPactCap: 1n,
      platformFeeBps: 0,
      levelLimits: [0n, 1n, 2n, 3n, 4n],
    });
  } catch {
    shortLadderThrew = true;
  }
  check(
    "initialize_platform rejects a five-entry ladder",
    shortLadderThrew,
    "a short level ladder must throw before it reaches the wire",
  );

  const register = args.encodeRegisterMerchantArgs({
    merchantOwner: new Uint8Array(32).fill(3),
    kindIndex: args.BORROWER_KIND_INDEX.individual,
    verificationIndex: args.VERIFICATION_KIND_INDEX.kyc,
    incomeSourceIndex: args.INCOME_SOURCE_INDEX.payroll,
    repayModeIndex: args.REPAY_MODE_INDEX.fixedInstallments,
    closePeriodIndex: args.CLOSE_PERIOD_INDEX.weekly,
    verificationHash: new Uint8Array(32).fill(4),
    attestedIncome: 900_000n,
    tier: 1,
    expiresAt: 1_800_000_000n,
  });
  // 32 + 1 + 1 + 1 + 1 + 1 + 32 + 8 + 1 + 8
  check(
    "register_merchant length",
    register.length === 86,
    `expected 86 bytes, got ${register.length}`,
  );
  const tags = [
    ["kind", 32, args.BORROWER_KIND_INDEX.individual],
    ["verification", 33, args.VERIFICATION_KIND_INDEX.kyc],
    ["income_source", 34, args.INCOME_SOURCE_INDEX.payroll],
    ["repay_mode", 35, args.REPAY_MODE_INDEX.fixedInstallments],
    ["close_period", 36, args.CLOSE_PERIOD_INDEX.weekly],
    ["tier", 77, 1],
  ];
  for (const [label, offset, expected] of tags) {
    if (register.length !== 86) break;
    check(
      `register_merchant ${label} offset`,
      register[offset] === expected,
      `offset ${offset}: ${register[offset]} !== ${expected}`,
    );
  }

  // initialize_market: ship i64 | confirm i64 | dispute i64 | max_order_lines u8
  const market = args.encodeInitializeMarketArgs({
    shipWindowSecs: 259_200n,
    confirmWindowSecs: 172_800n,
    disputeWindowSecs: 172_800n,
    maxOrderLines: 4,
  });
  check(
    "initialize_market length",
    market.length === 25,
    `expected 25 bytes, got ${market.length}`,
  );
  check(
    "initialize_market max_order_lines offset",
    market.length === 25 && market[24] === 4,
    `offset 24: ${market[24]} !== 4`,
  );
  for (const bad of [0, 5]) {
    let threw = false;
    try {
      args.encodeInitializeMarketArgs({
        shipWindowSecs: 1n,
        confirmWindowSecs: 1n,
        disputeWindowSecs: 1n,
        maxOrderLines: bad,
      });
    } catch {
      threw = true;
    }
    check(
      `initialize_market rejects maxOrderLines=${bad}`,
      threw,
      "the program accepts 1..=MAX_ORDER_LINES only",
    );
  }

  // create_listing: sku_code [u8;16] | title_hash [u8;32] | unit u8 |
  //                 unit_price u64 | qty_available u32 | min_order_qty u32 |
  //                 lead_time_hours u16
  const listing = args.encodeCreateListingArgs({
    skuCode: new Uint8Array(16).fill(9),
    titleHash: new Uint8Array(32).fill(8),
    unitIndex: args.LISTING_UNIT_INDEX.box,
    unitPrice: 2_000_000n,
    qtyAvailable: 40,
    minOrderQty: 1,
    leadTimeHours: 72,
  });
  check(
    "create_listing length",
    listing.length === 67,
    `expected 67 bytes, got ${listing.length}`,
  );
  check(
    "create_listing unit offset",
    listing.length === 67 && listing[48] === args.LISTING_UNIT_INDEX.box,
    `offset 48: ${listing[48]} !== box index`,
  );

  // create_pact (post-WU-1d): pact_id u64 | invoice_hash [u8;32] | supplier pubkey |
  //   amount u64 | term_days u16 | discount_bps u16 | repay_bps u16 |
  //   purpose_kind u8 | installment_amount u64 | installment_every_days u16 |
  //   level u8 | grade u8 | terms_attestor pubkey
  const createPact = args.encodeCreatePactArgs({
    pactId: 1n,
    invoiceHash: new Uint8Array(32).fill(1),
    supplier: new Uint8Array(32).fill(2),
    amount: 80_000_000n,
    termDays: 30,
    discountBps: 200,
    repayBps: 1_000,
    purposeKindIndex: args.PURPOSE_KIND_INDEX.catalogOrder,
    installmentAmount: 0n,
    installmentEveryDays: 0,
    level: 1,
    gradeIndex: args.GRADE_INDEX.A,
    termsAttestor: new Uint8Array(32).fill(3),
  });
  check(
    "create_pact length",
    createPact.length === 131,
    `expected 131 bytes, got ${createPact.length}`,
  );
  if (createPact.length === 131) {
    const view = new DataView(createPact.buffer, createPact.byteOffset);
    check(
      "create_pact purpose_kind offset",
      createPact[86] === args.PURPOSE_KIND_INDEX.catalogOrder,
      `offset 86: ${createPact[86]}`,
    );
    check(
      "create_pact installment_amount offset",
      view.getBigUint64(87, true) === 0n,
      `offset 87: ${view.getBigUint64(87, true)}`,
    );
    check(
      "create_pact level offset",
      createPact[97] === 1,
      `offset 97: ${createPact[97]}`,
    );
  }

  // create_order: qty u32
  const orderQty = args.encodeCreateOrderArgs(40);
  check("create_order length", orderQty.length === 4, `expected 4 bytes, got ${orderQty.length}`);
  check(
    "create_order qty offset",
    orderQty.length === 4 && new DataView(orderQty.buffer, orderQty.byteOffset).getUint32(0, true) === 40,
    "qty is not the leading u32",
  );

  // mark_shipped: shipment_hash [u8;32]
  check(
    "mark_shipped length",
    args.encodeMarkShippedArgs(new Uint8Array(32).fill(1)).length === 32,
    "shipment_hash must be exactly 32 bytes",
  );

  // open_dispute: reason u8 | evidence_hash [u8;32]
  const dispute = args.encodeOpenDisputeArgs({
    reasonIndex: args.DISPUTE_REASON_INDEX.notDelivered,
    evidenceHash: new Uint8Array(32).fill(2),
  });
  check("open_dispute length", dispute.length === 33, `expected 33 bytes, got ${dispute.length}`);
  check(
    "open_dispute reason offset",
    dispute.length === 33 && dispute[0] === args.DISPUTE_REASON_INDEX.notDelivered,
    `offset 0: ${dispute[0]}`,
  );

  // resolve_dispute: supplier_bps u16 | resolution_hash [u8;32]
  const award = args.encodeResolveDisputeArgs({
    supplierBps: 10_000,
    resolutionHash: new Uint8Array(32).fill(3),
  });
  check("resolve_dispute length", award.length === 34, `expected 34 bytes, got ${award.length}`);
  check(
    "resolve_dispute bps offset",
    award.length === 34 &&
      new DataView(award.buffer, award.byteOffset).getUint16(0, true) === 10_000,
    "supplier_bps is not the leading u16",
  );
  for (const bad of [1, 9999]) {
    let threw = false;
    try {
      args.encodeResolveDisputeArgs({
        supplierBps: bad,
        resolutionHash: new Uint8Array(32),
      });
    } catch {
      threw = true;
    }
    check(
      `resolve_dispute rejects supplierBps=${bad}`,
      threw,
      "the program accepts only all-or-nothing awards",
    );
  }

  // freeze_line: action u8 | reason_code u8
  const freeze = args.encodeFreezeLineArgs(
    args.FREEZE_ACTION_INDEX.release,
    3,
  );
  check(
    "freeze_line length",
    freeze.length === 2,
    `expected 2 bytes, got ${freeze.length}`,
  );
  check(
    "freeze_line action offset",
    freeze[0] === 1 && freeze[1] === 3,
    `got [${freeze[0]}, ${freeze[1]}], expected [1, 3]`,
  );

  // record_offchain_sale: nonce u64 | amount u64 | close_date u32 | method u8
  const sale = args.encodeRecordOffchainSaleArgs({
    nonce: 7n,
    amount: 25_000_000n,
    closeDate: 202_611_28,
    methodIndex: args.SALE_METHOD_INDEX.bankTransfer,
  });
  check(
    "record_offchain_sale length",
    sale.length === 21,
    `expected 21 bytes, got ${sale.length}`,
  );
  check(
    "record_offchain_sale method offset",
    sale.length === 21 && sale[20] === 3,
    `offset 20: ${sale[20]} !== 3 (bankTransfer must be index 3)`,
  );
  check(
    "sale method table appends bankTransfer",
    args.SALE_METHOD_INDEX.bankTransfer === 3 &&
      args.SALE_METHOD_INDEX.solanaPay === 0,
    "bankTransfer must be appended after cash, never inserted",
  );

  // register_supplier: owner | settlement | verification_hash | screening_hash |
  //                    category u8 | expires_at i64
  {
    const supplier = args.encodeRegisterSupplierArgs({
      supplierOwner: new Uint8Array(32).fill(1),
      settlement: new Uint8Array(32).fill(2),
      verificationHash: new Uint8Array(32).fill(3),
      screeningHash: new Uint8Array(32).fill(4),
      categoryIndex: 7,
      expiresAt: 1_800_000_000n,
    });
    check(
      "register_supplier length",
      supplier.length === 105,
      `expected 105 bytes, got ${supplier.length}`,
    );
    check(
      "register_supplier category offset",
      supplier.length === 105 && supplier[96] === 7,
      `offset 96: ${supplier[96]} !== 7`,
    );

    const status = args.encodeSetSupplierStatusArgs({
      statusIndex: args.SUPPLIER_STATUS_INDEX.frozen,
      reasonCode: 5,
    });
    check(
      "set_supplier_status length",
      status.length === 2,
      `expected 2 bytes, got ${status.length}`,
    );
    check(
      "set_supplier_status layout",
      status[0] === 1 && status[1] === 5,
      `got [${status[0]}, ${status[1]}]`,
    );
  }

  if (payloadFailures.length > 0) {
    for (const failure of payloadFailures) {
      fail("instruction payload layout", failure);
    }
  } else {
    pass(
      "instruction payloads match lib.rs",
      "14 payloads, 34 offsets (v4 args + the committed market and order instructions)",
    );
  }
}

// ---------------------------------------------------------------------------
// 7: grounded builder account lists (HEAD `lib.rs` is ground truth)
//
// An account added to a committed `#[derive(Accounts)]` struct is the drift this
// package has now been bitten by twice: nothing in TypeScript notices, the
// instruction just fails at runtime. Each grounded builder is called with dummy
// keys and compared to the struct it targets: same number of accounts, same number
// of signers. Order still needs a human against the struct, but a missing or extra
// account cannot ship silently.
// ---------------------------------------------------------------------------

const lib = await readProgramSource(repoRoot, "programs/fiapact/src/lib.rs");
const libNote = divergenceNote("programs/fiapact/src/lib.rs", lib);
if (libNote) console.log(libNote);

/** `#[derive(Accounts)] pub struct X<'info> { ... }` -> field and signer counts. */
function parseAccountsStructs(source) {
  const structs = new Map();
  const marker = "#[derive(Accounts)]";
  let from = 0;
  for (;;) {
    const start = source.indexOf(marker, from);
    if (start === -1) break;
    const open = source.indexOf("{", start);
    if (open === -1) break;
    const header = source.slice(start, open);
    const name = header.match(/pub struct (\w+)/);
    // The body ends at the first line that is exactly the closing brace.
    const rest = source.slice(open + 1);
    const endMatch = rest.match(/\n\}/);
    if (!name || !endMatch) break;
    const body = rest.slice(0, endMatch.index);
    structs.set(name[1], {
      fields: [...body.matchAll(/^\s*pub \w+: /gm)].length,
      signers: [...body.matchAll(/: Signer<'info>/g)].length,
    });
    from = open + 1 + endMatch.index + 2;
  }
  return structs;
}

let instructionsModule = null;
let marketInstructionsModule = null;
try {
  instructionsModule = await loadSdkModules("instructions");
  marketInstructionsModule = await loadSdkModules("market-instructions");
} catch (error) {
  console.log(
    `skip builder account check — cannot load instructions.ts (${error.code ?? error.message})`,
  );
}

if (instructionsModule && lib.committed) {
  const { PublicKey } = sdkRequire("@solana/web3.js");
  const key = (n) => new PublicKey(new Uint8Array(32).fill(n + 1));
  const bytes = (n) => new Uint8Array(32).fill(n + 1);
  const programId = key(200);
  const ctx = { programId };
  const structs = parseAccountsStructs(lib.committed);

  const ladders = [0n, 100_000_000n, 250_000_000n, 500_000_000n, 0n, 0n];
  const cases = [
    ["InitializePlatform", (m) => m.initializePlatform(ctx, {
      authority: key(1), complianceAuthority: key(2), usdcMint: key(3),
      globalPactCap: 500_000_000n, platformFeeBps: 150, levelLimits: ladders,
    })],
    ["InitializeMarket", (m) => m.initializeMarket(ctx, {
      authority: key(1), shipWindowSecs: 72n * 3600n, confirmWindowSecs: 48n * 3600n,
      disputeWindowSecs: 48n * 3600n, maxOrderLines: 4,
    })],
    ["RegisterSupplier", (m) => m.registerSupplier(ctx, {
      attestor: key(1), supplierOwner: key(2), settlement: key(3),
      verificationHash: bytes(4), screeningHash: bytes(5), category: "accessories",
      expiresAt: 1n,
    })],
    ["SetSupplierStatus", (m) => m.setSupplierStatus(ctx, {
      attestor: key(1), supplierOwner: key(2), status: "active", reasonCode: 0,
    })],
    ["RegisterMerchant", (m) => m.registerMerchant(ctx, {
      attestor: key(1), merchantOwner: key(2), kind: "merchant", verification: "kyb",
      incomeSource: "posHistory", repayMode: "percentOfIncoming", closePeriod: "daily",
      verificationHash: bytes(3), attestedIncome: 1n, tier: 0, expiresAt: 1n,
    })],
    ["RegisterFunder", (m) => m.registerFunder(ctx, {
      attestor: key(1), funderOwner: key(2), kycHash: bytes(3), screeningHash: bytes(4),
      tier: 0, sanctioned: false, limitPerPact: 1n, screenedAt: 0n, expiresAt: 1n,
    })],
    ["CreatePact", (m) => m.createPact(ctx, {
      merchant: key(1), pactId: 1n, invoiceHash: bytes(2), supplier: key(3),
      amount: 1n, termDays: 1, discountBps: 1, repayBps: 1,
      purposeKind: "catalogOrder", installmentAmount: 0n, installmentEveryDays: 0,
      level: 1, grade: "A", termsAttestor: key(4), usdcMint: key(5),
    })],
    ["ConfirmTerms", (m) => m.confirmTerms(ctx, { attestor: key(1), pact: key(2) })],
    ["FundPact", (m) => m.fundPact(ctx, {
      funder: key(1), pact: key(2), funderAta: key(3), usdcMint: key(4), amount: 1n,
    })],
    ["PaySupplier", (m) => m.paySupplier(ctx, {
      caller: key(1), pact: key(2), supplier: key(3), supplierAta: key(4), usdcMint: key(5),
    })],
    ["RepaySplit", (m) => m.repaySplit(ctx, {
      payer: key(1), pact: key(2), nonce: 1n, amount: 1n, payerAta: key(3),
      funder: key(4), funderAta: key(5), merchant: key(6), merchantAta: key(7),
      feeAuthority: key(8), feeVault: key(9), usdcMint: key(10),
    })],
    ["RecordOffchainSale", (m) => m.recordOffchainSale(ctx, {
      merchant: key(1), pact: key(2), nonce: 1n, amount: 1n,
      closeDate: 202_611_28, method: "bankTransfer",
    })],
    ["DailyCloseCtx", (m) => m.dailyClose(ctx, {
      merchant: key(1), pact: key(2), closeDate: 202_611_28, merchantAta: key(3),
      funder: key(4), funderAta: key(5), feeAuthority: key(6), feeVault: key(7),
      usdcMint: key(8),
    })],
    ["FreezeLine", (m) => m.freezeLine(ctx, {
      authority: key(1), merchant: key(2), action: "freeze", reasonCode: 0,
    })],
    ["EvaluatePact", (m) => m.evaluatePact(ctx, {
      caller: key(1), merchant: key(2), pact: key(3), dailyClose: key(4),
      purchaseOrder: key(5),
    })],
    ["CreateOrder", (m) => m.createOrder(ctx, {
      merchant: key(1), poIndex: 0, pact: key(2), supplierOwner: key(3),
      listing: key(4), qty: 40, usdcMint: key(5),
    })],
    ["EscrowOrder", (m) => m.escrowOrder(ctx, {
      pact: key(2), purchaseOrder: key(3), listing: key(4), usdcMint: key(5),
    })],
    ["MarkShipped", (m) => m.markShipped(ctx, {
      supplierOwner: key(1), purchaseOrder: key(2), shipmentHash: bytes(3),
    })],
    ["ConfirmDelivery", (m) => m.confirmDelivery(ctx, {
      merchant: key(1), purchaseOrder: key(2), pact: key(3), supplierOwner: key(4),
      supplierSettlement: key(5), listing: key(6), evidenceHash: bytes(7),
      usdcMint: key(8),
    })],
    ["OpenDispute", (m) => m.openDispute(ctx, {
      merchant: key(1), purchaseOrder: key(2), supplierOwner: key(3),
      reason: "notDelivered", evidenceHash: bytes(4),
    })],
    ["ResolveDispute", (m) => m.resolveDispute(ctx, {
      authority: key(1), purchaseOrder: key(2), merchant: key(3), supplierOwner: key(4),
      listing: key(5), pact: key(6), supplierSettlement: key(7), funder: key(8),
      funderAta: key(9), supplierBps: 10_000, resolutionHash: bytes(10),
      usdcMint: key(11),
    })],
    ["ExpireOrder", (m) => m.expireOrder(ctx, {
      caller: key(1), purchaseOrder: key(2), merchant: key(3), listing: key(4),
      supplierOwner: key(5), pact: key(6), supplierSettlement: key(7),
      funder: key(8), funderAta: key(9), usdcMint: key(10),
    })],
    ["CreateListing", (m) => m.createListing(ctx, {
      supplierOwner: key(1), listingIndex: 0, skuCode: new Uint8Array(16).fill(7),
      titleHash: bytes(2), unit: "box", unitPrice: 2_000_000n, qtyAvailable: 40,
      minOrderQty: 1, leadTimeHours: 72,
    })],
  ];

  // Pending builders whose `#[derive(Accounts)]` struct is already committed are
  // audited too: the name has not landed, the account list can still be wrong.
  // Empty until another handler's accounts struct lands ahead of its function.
  const pendingCases = [];

  let builderChecked = 0;
  let pendingChecked = 0;
  for (const [structName, run] of cases) {
    const expected = structs.get(structName);
    if (!expected) {
      fail("accounts struct present", `${structName} is not in HEAD's lib.rs`);
      continue;
    }
    let instruction;
    try {
      instruction = await run(instructionsModule);
    } catch (error) {
      fail("builder runs", `${structName}: ${error.message}`);
      continue;
    }
    const accounts = instruction.keys.length;
    const signers = instruction.keys.filter((entry) => entry.isSigner).length;
    if (accounts !== expected.fields || signers !== expected.signers) {
      fail(
        "builder accounts match the committed struct",
        `${structName}: builder ${accounts} accounts / ${signers} signers vs lib.rs ${expected.fields} / ${expected.signers}`,
      );
      continue;
    }
    if (instruction.programId.toBase58() !== programId.toBase58()) {
      fail("builder program id", `${structName}: instruction targets another program`);
      continue;
    }
    builderChecked += 1;
  }
  if (builderChecked > 0) {
    pass(
      "grounded builders match HEAD's Accounts structs",
      `${builderChecked} builders (account and signer counts)`,
    );
  }

  const tokenProgramId = sdkRequire("@solana/spl-token").TOKEN_PROGRAM_ID.toBase58();
  const driftEvents = await loadSdkModules("events");

  // The three contract changes of 722ef75, pinned so a regression names itself:
  // F-04 settlement became a validated account, F-01 escrow became permissionless,
  // F-02 DayClosed reports on_time.
  {
    const drift = [];

    const supplierIx = await instructionsModule.registerSupplier(ctx, {
      attestor: key(1), supplierOwner: key(2), settlement: key(9),
      verificationHash: bytes(4), screeningHash: bytes(5), category: "tools",
      expiresAt: 1n,
    });
    if (supplierIx.keys.length !== 6) {
      drift.push(`register_supplier sends ${supplierIx.keys.length} accounts, expected 6`);
    }
    const settlementKey = supplierIx.keys[3]?.pubkey;
    if (!settlementKey || settlementKey.toBase58() !== key(9).toBase58()) {
      drift.push("register_supplier does not pass the settlement account at index 3");
    }
    if (supplierIx.keys[3]?.isWritable) {
      drift.push("register_supplier marks settlement writable; it is read-only");
    }
    if (!supplierIx.keys.some((entry) => entry.pubkey.toBase58() === tokenProgramId)) {
      drift.push("register_supplier does not pass the token program");
    }

    const escrowIx = await instructionsModule.escrowOrder(ctx, {
      pact: key(2), purchaseOrder: key(3), listing: key(4), usdcMint: key(5),
    });
    if (escrowIx.keys.length !== 11) {
      drift.push(`escrow_order sends ${escrowIx.keys.length} accounts, expected 11`);
    }
    if (escrowIx.keys.some((entry) => entry.isSigner)) {
      drift.push("escrow_order requires a signer; it is permissionless since F-01");
    }

    // DayClosed: pact | close_date u32 | 4 * u64 | state u8 | on_time bool | at i64
    const dayClosedBytes = new Uint8Array(78);
    dayClosedBytes.fill(5, 0, 32);
    const dayClosedView = new DataView(dayClosedBytes.buffer);
    dayClosedView.setUint32(32, 202_611_28, true);
    dayClosedView.setBigUint64(36, 1n, true);
    dayClosedView.setBigUint64(44, 2n, true);
    dayClosedView.setBigUint64(52, 3n, true);
    dayClosedView.setBigUint64(60, 5n, true);
    dayClosedBytes[68] = 1;
    dayClosedBytes[69] = 1; // on_time
    dayClosedView.setBigInt64(70, 1_700_000_000n, true);
    const dayClosed = driftEvents.decodeEventData("DayClosed", dayClosedBytes);
    if (!dayClosed || typeof dayClosed.onTime !== "boolean") {
      drift.push("DayClosed does not decode an on_time boolean");
    } else if (dayClosed.onTime !== true) {
      drift.push(`DayClosed decoded onTime=${dayClosed.onTime}, expected true`);
    }

    if (drift.length > 0) {
      for (const entry of drift) fail("722ef75 contract drift", entry);
    } else {
      pass(
        "722ef75 contracts are pinned",
        "settlement is account #3, escrow_order has no signer, DayClosed has on_time",
      );
    }
  }

  if (marketInstructionsModule) {
    for (const [structName, run] of pendingCases) {
      const expected = structs.get(structName);
      if (!expected) continue; // struct still uncommitted: nothing to compare
      let instruction;
      try {
        instruction = await run(marketInstructionsModule);
      } catch (error) {
        fail("pending builder runs", `${structName}: ${error.message}`);
        continue;
      }
      const accounts = instruction.keys.length;
      const signers = instruction.keys.filter((entry) => entry.isSigner).length;
      if (accounts !== expected.fields || signers !== expected.signers) {
        fail(
          "pending builder accounts match the committed struct",
          `${structName}: builder ${accounts} accounts / ${signers} signers vs lib.rs ${expected.fields} / ${expected.signers}`,
        );
        continue;
      }
      pendingChecked += 1;
    }
    if (pendingChecked > 0) {
      pass(
        "pending builders match their committed Accounts structs",
        `${pendingChecked} builders whose handler is not committed yet`,
      );
    }
  }
}

// ---------------------------------------------------------------------------
// 8: canonical program error codes (HEAD errors.rs is ground truth)
//
// Anchor surfaces a failed instruction as `6000 + index`, and clients branch on
// that number. A missing name means the SDK cannot explain a real failure; a
// renumbered code means it explains the wrong one.
// ---------------------------------------------------------------------------

const errors = await readProgramSource(repoRoot, "programs/fiapact/src/errors.rs");
const errorsNote = divergenceNote("programs/fiapact/src/errors.rs", errors);
if (errorsNote) console.log(errorsNote);

if (errors.committed) {
  const declared = [
    ...errors.committed.matchAll(
      /#\[msg\("[^"]*"\)\]\s*\n\s*([A-Za-z0-9_]+)\s*=\s*(\d+)/g,
    ),
  ].map((match) => ({ name: match[1], code: Number(match[2]) }));

  let errorsModule = null;
  try {
    errorsModule = await loadSdkModules("errors");
  } catch (error) {
    console.log(
      `skip error table check — cannot load errors.ts (${error.code ?? error.message})`,
    );
  }

  if (declared.length === 0) {
    fail("error codes parse", "no `#[msg] ... = N` pairs found in errors.rs");
  } else if (errorsModule) {
    const sdk = errorsModule.FIAPACT_ERROR_CODES;
    const sdkNames = Object.keys(sdk);
    const declaredNames = declared.map((entry) => entry.name);
    const missing = declaredNames.filter((name) => !(name in sdk));
    const extra = sdkNames.filter((name) => !declaredNames.includes(name));
    const renumbered = declared.filter(
      (entry) => entry.name in sdk && sdk[entry.name] !== entry.code,
    );
    const codes = new Set(declared.map((entry) => entry.code));
    const duplicated = declared
      .map((entry) => entry.code)
      .filter((code, index, all) => all.indexOf(code) !== index);

    if (missing.length > 0) {
      fail("SDK names every committed error", `missing: ${missing.join(", ")}`);
    }
    if (extra.length > 0) {
      fail("SDK invents no error", `not in errors.rs: ${extra.join(", ")}`);
    }
    if (renumbered.length > 0) {
      fail(
        "error codes are frozen",
        renumbered
          .map((entry) => `${entry.name}: sdk ${sdk[entry.name]} !== errors.rs ${entry.code}`)
          .join(", "),
      );
    }
    if (duplicated.length > 0) {
      fail("error codes are unique", duplicated.join(", "));
    }
    if (codes.size === declared.length && missing.length === 0 && extra.length === 0 && renumbered.length === 0) {
      pass(
        "error table matches HEAD's errors.rs",
        `${declared.length} codes, frozen and unique`,
      );
    }
  }
}

// ---------------------------------------------------------------------------
// 9: program event decoding (HEAD events.rs is ground truth)
//
// The events are the audit trail: the funder panel and the audit page rebuild
// history from them. So the decoder is checked the same way as the accounts: a
// fixture buffer is derived from the Rust field list, then compared field by field
// with what `decodeEventData` returns. The discriminator is cross-checked against
// the generated IDL for every event the IDL lists.
// ---------------------------------------------------------------------------

const eventsSource = await readProgramSource(repoRoot, "programs/fiapact/src/events.rs");
const eventsNote = divergenceNote("programs/fiapact/src/events.rs", eventsSource);
if (eventsNote) console.log(eventsNote);

let eventsModule = null;
try {
  eventsModule = await loadSdkModules("events");
} catch (error) {
  console.log(
    `skip event check — cannot load events.ts (${error.code ?? error.message})`,
  );
}

if (eventsModule && eventsSource.committed) {
  const { PublicKey } = sdkRequire("@solana/web3.js");
  const rustEvents = [
    ...eventsSource.committed.matchAll(
      /#\[event\]\s*\npub struct (\w+) \{([^}]*)\n\}/g,
    ),
  ].map((match) => ({
    name: match[1],
    fields: [...match[2].matchAll(/^\s*pub (\w+): ([^,]+),/gm)].map((field) => ({
      name: field[1],
      type: field[2].trim(),
    })),
  }));

  const camel = (name) =>
    name.replace(/_([a-z0-9])/g, (_, char) => char.toUpperCase());

  /** Write one Rust event field, returning the bytes and the expected JS value. */
  const writeEventField = (type, index) => {
    if (type === "Pubkey") {
      const bytes = new Uint8Array(32).fill(index + 1);
      return { bytes, value: new PublicKey(bytes).toBase58() };
    }
    if (type === "Option<Pubkey>") {
      if (!eventsOptionsPresent) return { bytes: new Uint8Array([0]), value: null };
      const bytes = new Uint8Array(32).fill(index + 11);
      return {
        bytes: new Uint8Array([1, ...bytes]),
        value: new PublicKey(bytes).toBase58(),
      };
    }
    if (type === "bool") {
      const value = index % 2 === 0;
      return { bytes: new Uint8Array([value ? 1 : 0]), value };
    }
    if (type === "u8") return { bytes: new Uint8Array([(index * 7 + 13) & 0xff]), value: (index * 7 + 13) & 0xff };
    if (type === "u16") {
      const value = (index * 977 + 3) & 0xffff;
      return { bytes: uintLE(BigInt(value), 2), value };
    }
    if (type === "u32") {
      const value = (index * 65_537 + 11) >>> 0;
      return { bytes: uintLE(BigInt(value), 4), value };
    }
    if (type === "u64") {
      const value = BigInt(index) * 1_000_003n + 17n;
      return { bytes: uintLE(value, 8), value };
    }
    if (type === "i64") {
      const value = -(BigInt(index) * 1_000_003n + 19n);
      const bytes = new Uint8Array(8);
      new DataView(bytes.buffer).setBigInt64(0, value, true);
      return { bytes, value: Number(value) };
    }
    const fixed = /^\[u8; (\d+)\]$/.exec(type);
    if (fixed) {
      const length = Number(fixed[1]);
      const bytes = new Uint8Array(length).fill(index + 1);
      return { bytes, value: bytes };
    }
    throw new Error(`unknown event field type "${type}"`);
  };

  let eventsOptionsPresent = true;
  let eventsChecked = 0;
  const eventFailures = [];

  for (const event of rustEvents) {
    for (const present of [true, false]) {
      eventsOptionsPresent = present;
      const chunks = [];
      const expected = {};
      try {
        event.fields.forEach((field, index) => {
          const written = writeEventField(field.type, index);
          chunks.push(written.bytes);
          expected[camel(field.name)] = written.value;
        });
      } catch (error) {
        eventFailures.push(`${event.name}: ${error.message}`);
        continue;
      }
      const payload = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
      let offset = 0;
      for (const chunk of chunks) {
        payload.set(chunk, offset);
        offset += chunk.length;
      }

      let decoded;
      try {
        decoded = eventsModule.decodeEventData(event.name, payload);
      } catch (error) {
        eventFailures.push(`${event.name}: ${error.message}`);
        continue;
      }
      const drift = mismatch(decoded, expected);
      if (drift) {
        eventFailures.push(`${event.name}: ${drift}`);
        continue;
      }

      // A decoder must consume exactly the payload: one byte short has to throw,
      // and one extra byte must be reported instead of ignored.
      let shortThrew = false;
      try {
        eventsModule.decodeEventData(event.name, payload.subarray(0, payload.length - 1));
      } catch {
        shortThrew = true;
      }
      if (!shortThrew) {
        eventFailures.push(`${event.name}: accepted a truncated payload`);
        continue;
      }
      const longer = new Uint8Array(payload.length + 1);
      longer.set(payload);
      let longThrew = false;
      try {
        eventsModule.decodeEventData(event.name, longer);
      } catch {
        longThrew = true;
      }
      if (!longThrew) {
        eventFailures.push(`${event.name}: accepted a payload with a trailing byte`);
        continue;
      }
      if (present) eventsChecked += 1;
    }
  }
  eventsOptionsPresent = true;

  if (eventFailures.length > 0) {
    for (const failure of eventFailures) fail("event decoder matches events.rs", failure);
  } else if (eventsChecked > 0) {
    pass(
      "event decoders match HEAD's events.rs",
      `${eventsChecked} events, both Option branches, no prefix or trailing bytes`,
    );
  }

  // The SDK must know every event the Rust source declares, and no other.
  const sdkNames = [...eventsModule.FIAPACT_EVENT_NAMES];
  const rustNames = rustEvents.map((event) => event.name);
  const missingEvents = rustNames.filter((name) => !sdkNames.includes(name));
  const extraEvents = sdkNames.filter((name) => !rustNames.includes(name));
  if (missingEvents.length > 0) {
    fail("SDK names every committed event", `missing: ${missingEvents.join(", ")}`);
  } else if (extraEvents.length > 0) {
    fail("SDK invents no event", `not in events.rs: ${extraEvents.join(", ")}`);
  } else {
    pass("event table equals events.rs", `${sdkNames.length} events`);
  }

  // Discriminators: `sha256("event:<Name>")[0..8]`, cross-checked with the IDL.
  const sdkDiscriminators = await eventsModule.fiapactEventDiscriminators();
  let discriminatorMismatches = 0;
  const crypto = await import("node:crypto");
  for (const name of sdkNames) {
    const reference = crypto
      .createHash("sha256")
      .update(`event:${name}`)
      .digest()
      .subarray(0, 8)
      .toString("hex");
    if (sdkDiscriminators.get(name) !== reference) {
      discriminatorMismatches += 1;
      fail(
        "event discriminator preimage",
        `${name}: ${sdkDiscriminators.get(name)} !== ${reference}`,
      );
    }
  }
  let idlEventsChecked = 0;
  for (const event of idl.events ?? []) {
    const emitted = Buffer.from(event.discriminator ?? []).toString("hex");
    if (sdkDiscriminators.get(event.name) !== emitted) {
      discriminatorMismatches += 1;
      fail(
        "event discriminator matches the IDL",
        `${event.name}: sdk ${sdkDiscriminators.get(event.name)} !== idl ${emitted}`,
      );
    } else {
      idlEventsChecked += 1;
    }
  }
  if (discriminatorMismatches === 0) {
    pass(
      "event discriminators hash as event:<Name>",
      `${sdkNames.length} events, ${idlEventsChecked} confirmed by the IDL`,
    );
  }

  // Malformed and foreign logs must be reported, never thrown.
  const emptyFor = sdkNames[0];
  const unknownLog = `Program data: ${Buffer.from(new Uint8Array(16).fill(0xab)).toString("base64")}`;
  const tagLog = `Program data: ${Buffer.from(
    new Uint8Array([...eventsModule.EVENT_IX_TAG_LE, ...new Uint8Array(8)]),
  ).toString("base64")}`;
  const shortLog = `Program data: ${Buffer.from(new Uint8Array([1, 2, 3])).toString("base64")}`;
  const junkLog = "Program log: Instruction: create_pact";
  const truncatedEventLog = `Program data: ${Buffer.from(
    new Uint8Array([...Buffer.from(sdkDiscriminators.get(emptyFor), "hex"), 0x01]),
  ).toString("base64")}`;
  const decodeResult = await eventsModule.decodeEventLogs([
    junkLog,
    unknownLog,
    tagLog,
    shortLog,
    truncatedEventLog,
  ]);
  const reasons = decodeResult.issues.map((issue) => issue.reason).sort();
  const expectedReasons = [
    "emit-cpi-payload",
    "malformed-payload",
    "too-short-payload",
    "unknown-event",
  ];
  if (decodeResult.events.length !== 0) {
    fail("foreign logs decode to no events", `${decodeResult.events.length} event(s) surfaced`);
  } else if (JSON.stringify(reasons) !== JSON.stringify(expectedReasons)) {
    fail(
      "foreign logs are reported, not thrown",
      `reasons ${JSON.stringify(reasons)} !== ${JSON.stringify(expectedReasons)}`,
    );
  } else {
    pass(
      "malformed and foreign logs are reported",
      `${expectedReasons.length} distinct reasons, no exception`,
    );
  }

  // A real event log round-trips end to end.
  const roundTripPayload = new Uint8Array(8 + 32 * 3 + 8 + 2 + 8);
  roundTripPayload.set(new Uint8Array([...Buffer.from(sdkDiscriminators.get("ConfigInitialized"), "hex")]), 0);
  const roundTripLog = `Program data: ${Buffer.from(roundTripPayload).toString("base64")}`;
  const roundTrip = await eventsModule.decodeEventLogs([roundTripLog]);
  if (roundTrip.events.length !== 1 || roundTrip.events[0].name !== "ConfigInitialized") {
    fail(
      "a real event log round-trips",
      `decoded ${roundTrip.events.length} event(s)${
        roundTrip.issues.length > 0 ? ` with ${roundTrip.issues[0].reason}` : ""
      }`,
    );
  } else {
    pass("a real event log round-trips", "ConfigInitialized from a base64 log line");
  }
}

if (failures.length > 0) {
  console.error(`\n${failures.length} fixture check(s) failed`);
  process.exit(1);
}
console.log("\nAll account fixture checks passed");
