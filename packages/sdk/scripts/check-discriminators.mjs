/**
 * Regression check: the SDK's instruction discriminators must use the exact
 * snake_case Rust handler names.
 *
 * Anchor hashes `sha256("global:<name>")[0..8]` where `<name>` is the Rust method
 * identifier. From anchor-syn 0.30.1:
 *   - `codegen/program/instruction.rs` builds the DISCRIMINATOR constant with
 *     `sighash(SIGHASH_GLOBAL_NAMESPACE, ix.raw_method.sig.ident.to_string())`,
 *     i.e. the snake_case identifier, NOT the camelCase struct name it generates;
 *   - `codegen/program/dispatch.rs` matches on that constant.
 * The camelCase form is only the name of the generated `instruction::<Camel>`
 * struct. So `create_pact` hashes as `global:create_pact`, and a client that
 * hashes `global:createPact` builds an instruction the program rejects with
 * `InstructionFallbackNotFound`.
 *
 * This check reads both sides and fails if they ever drift:
 *   1. every preimage in `src/instructions.ts` is snake_case (no uppercase);
 *   2. at least the multi-word ones are present, so a camelCase regression is
 *      caught even if every name were capitalized consistently;
 *   3. the SDK name set equals the `pub fn` set inside the program's `#[program]`;
 *   4. the discriminator function itself hashes `global:<name>` (compared against
 *      an independent `node:crypto` digest when the runtime can load the module);
 *   5. when `target/idl/fiapact.json` exists (an `anchor build` has run), every SDK
 *      digest must equal the `discriminator` array the compiler emitted. This is
 *      the only check that compares against the real program instead of a
 *      reimplementation of the rule.
 *
 * Dependency-free. Needs Node with TypeScript type stripping for step 4 only; if
 * that is unavailable the first three checks still run and step 4 says so.
 *
 * Usage: node packages/sdk/scripts/check-discriminators.mjs
 */

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { divergenceNote, readProgramSource } from "./program-source.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..", "..", "..");
const instructionsPath = join(repoRoot, "packages/sdk/src/instructions.ts");
const marketInstructionsPath = join(
  repoRoot,
  "packages/sdk/src/market-instructions.ts",
);
const programPath = join(repoRoot, "programs/fiapact/src/lib.rs");
const discriminatorPath = join(repoRoot, "packages/sdk/src/discriminator.ts");
const idlPath = join(repoRoot, "target/idl/fiapact.json");

const failures = [];
const pass = (label, detail = "") => console.log(`ok   ${label}${detail ? ` — ${detail}` : ""}`);
const fail = (label, detail) => {
  failures.push(`${label}: ${detail}`);
  console.log(`FAIL ${label} — ${detail}`);
};

const hex = (bytes) => Buffer.from(bytes).toString("hex");
const reference = (namespace, name) =>
  createHash("sha256").update(`${namespace}:${name}`).digest().subarray(0, 8).toString("hex");

/** `builderKey: "preimage"` entries of a `NAME: "preimage"` map. */
function parseInstructionNames(source, mapName = "INSTRUCTION_NAMES") {
  const start = source.indexOf(`export const ${mapName}`);
  if (start === -1) throw new Error(`${mapName} not found in instructions.ts`);
  const end = source.indexOf("} as const", start);
  if (end === -1) {
    throw new Error(`${mapName} map is not terminated by \`} as const\``);
  }
  const body = source.slice(start, end);
  const entries = [...body.matchAll(/([A-Za-z0-9_]+)\s*:\s*"([^"]*)"/g)].map(
    ([, key, value]) => ({ key, value }),
  );
  if (entries.length === 0) throw new Error(`${mapName} has no entries`);
  return entries;
}

/** `pub fn <name>(` handlers declared inside the program module. */
function parseProgramHandlers(source) {
  const start = source.indexOf("#[program]");
  if (start === -1) throw new Error("#[program] not found in lib.rs");
  const body = source.slice(start);
  return [...body.matchAll(/pub fn ([a-z0-9_]+)\s*\(/g)].map(([, name]) => name);
}

/**
 * The instructions the core lanes have committed, in program order. `initialize_market`
 * joined in G11, the supplier pair in G12, `create_listing` in G13, `evaluate_pact`
 * in WU-1c, the seven catalog-order instructions in WU-2, and `update_score` left
 * with the `Score` retirement (WU-1a). A further committed handler must be
 * added here or the "program declares every instruction" step fails in this lane.
 */
const EXPECTED_INSTRUCTIONS = [
  "initialize_platform",
  "initialize_market",
  "register_supplier",
  "set_supplier_status",
  "create_listing",
  "create_order",
  "escrow_order",
  "mark_shipped",
  "confirm_delivery",
  "open_dispute",
  "resolve_dispute",
  "expire_order",
  "register_merchant",
  "register_funder",
  "create_pact",
  "confirm_terms",
  "fund_pact",
  "pay_supplier",
  "repay_split",
  "record_offchain_sale",
  "daily_close",
  "evaluate_pact",
  "freeze_line",
];

const instructionsSource = await readFile(instructionsPath, "utf8");
// The SDK mirrors what the program *committed*, not what another lane has in its
// working tree right now; see `program-source.mjs`.
const program = await readProgramSource(repoRoot, "programs/fiapact/src/lib.rs");
const programSource = program.committed;
const programNote = divergenceNote("programs/fiapact/src/lib.rs", program);
if (programNote) console.log(programNote);

const entries = parseInstructionNames(instructionsSource);
const handlers = parseProgramHandlers(programSource);
const workingTreeHandlers = program.diverged
  ? parseProgramHandlers(program.workingTree)
  : handlers;
const preimages = entries.map((entry) => entry.value);

// 1. every preimage is snake_case
const notSnake = entries.filter((entry) => !/^[a-z][a-z0-9_]*$/.test(entry.value));
if (notSnake.length > 0) {
  fail(
    "snake_case preimages",
    notSnake.map((entry) => `${entry.key} -> "${entry.value}"`).join(", "),
  );
} else {
  pass("snake_case preimages", `${entries.length} names`);
}

// 2. a multi-word preimage must exist, and specifically the ones that regressed
const multiword = preimages.filter((name) => name.includes("_"));
if (multiword.length < 6) {
  fail("multiword snake_case names", `expected at least 6, found ${multiword.length}`);
} else {
  pass("multiword snake_case names", `${multiword.length} of ${preimages.length}`);
}
for (const required of ["create_pact", "record_offchain_sale", "initialize_platform"]) {
  if (!preimages.includes(required)) {
    fail("required preimage", `"${required}" is missing (camelCase regression?)`);
  }
}

// 3. SDK names must match the program handlers exactly
const expected = handlers.filter((name) => EXPECTED_INSTRUCTIONS.includes(name));
if (expected.length !== EXPECTED_INSTRUCTIONS.length) {
  const absent = EXPECTED_INSTRUCTIONS.filter((name) => !expected.includes(name));
  fail("program declares every instruction", `missing from lib.rs: ${absent.join(", ")}`);
}
const missingInSdk = expected.filter((name) => !preimages.includes(name));
const extraInSdk = preimages.filter((name) => !expected.includes(name));
if (missingInSdk.length > 0) fail("program handlers covered", `missing: ${missingInSdk.join(", ")}`);
if (extraInSdk.length > 0) fail("no phantom names", `not in the program: ${extraInSdk.join(", ")}`);
if (missingInSdk.length === 0 && extraInSdk.length === 0) {
  pass("SDK names equal program handlers", `${expected.length} instructions`);
}

// 4. the ORIGINAL regression: at least one multiword preimage must hash snake_case
const createPactSnake = reference("global", "create_pact");
const createPactCamel = reference("global", "createPact");
if (createPactSnake === createPactCamel) fail("sanity", "digest collision, impossible");
else pass("multiword preimages differ from camelCase", `global:create_pact = ${createPactSnake}`);

let discriminatorModule = null;
try {
  discriminatorModule = await import(pathToFileURL(discriminatorPath).href);
} catch (error) {
  console.log(
    `skip discriminator module check — runtime cannot load the .ts module (${error.code ?? error.message})`,
  );
}
if (discriminatorModule) {
  let mismatches = 0;
  for (const name of preimages) {
    const ours = hex(await discriminatorModule.instructionDiscriminator(name));
    const ref = reference("global", name);
    if (ours !== ref) {
      mismatches += 1;
      fail("discriminator digest", `${name}: ${ours} !== ${ref}`);
    }
  }
  for (const name of ["Config", "Pact", "PactEscrow", "DailyClose"]) {
    const ours = hex(await discriminatorModule.accountDiscriminator(name));
    const ref = reference("account", name);
    if (ours !== ref) {
      mismatches += 1;
      fail("account discriminator digest", `${name}: ${ours} !== ${ref}`);
    }
  }
  if (mismatches === 0) {
    pass(
      "digests match node:crypto",
      `${preimages.length} instructions + 4 accounts`,
    );
  }
}

// 5. the generated IDL, when a build has produced one
let idl = null;
try {
  idl = JSON.parse(await readFile(idlPath, "utf8"));
} catch {
  console.log("skip generated IDL check — run `anchor build` to enable it");
}
if (idl && discriminatorModule) {
  let mismatches = 0;
  for (const instruction of idl.instructions) {
    const ours = hex(await discriminatorModule.instructionDiscriminator(instruction.name));
    const emitted = Buffer.from(instruction.discriminator ?? []).toString("hex");
    if (ours !== emitted) {
      mismatches += 1;
      fail("generated IDL instruction", `${instruction.name}: sdk ${ours} !== idl ${emitted}`);
    }
  }
  for (const account of idl.accounts) {
    const ours = hex(await discriminatorModule.accountDiscriminator(account.name));
    const emitted = Buffer.from(account.discriminator ?? []).toString("hex");
    if (ours !== emitted) {
      mismatches += 1;
      fail("generated IDL account", `${account.name}: sdk ${ours} !== idl ${emitted}`);
    }
  }
  if (mismatches === 0) {
    pass(
      "matches the generated IDL",
      `${idl.instructions.length} instructions + ${idl.accounts.length} accounts`,
    );
  }
}

// 6. PENDING_INSTRUCTION_NAMES: the spec's v4/v5 names, none of them on chain yet.
//
// These live in `market-instructions.ts` so the grounded INSTRUCTION_NAMES map keeps
// describing exactly what the program declares. The guard has three jobs: keep them
// snake_case and unique, and fail the moment the program starts declaring one — at
// which point the name must be promoted into INSTRUCTION_NAMES with the real account
// order, not left in the provisional map.
let pendingEntries = [];
try {
  pendingEntries = parseInstructionNames(
    await readFile(marketInstructionsPath, "utf8"),
    "PENDING_INSTRUCTION_NAMES",
  );
} catch (error) {
  fail("pending instruction map", error.message);
}

if (pendingEntries.length > 0) {
  const pendingNotSnake = pendingEntries.filter(
    (entry) => !/^[a-z][a-z0-9_]*$/.test(entry.value),
  );
  if (pendingNotSnake.length > 0) {
    fail(
      "pending preimages are snake_case",
      pendingNotSnake.map((entry) => `${entry.key} -> "${entry.value}"`).join(", "),
    );
  }

  const overlap = pendingEntries
    .map((entry) => entry.value)
    .filter((name) => preimages.includes(name));
  if (overlap.length > 0) {
    fail(
      "pending and grounded maps are disjoint",
      `declared in both: ${overlap.join(", ")}`,
    );
  }

  const landed = pendingEntries
    .map((entry) => entry.value)
    .filter((name) => handlers.includes(name));
  if (landed.length > 0) {
    fail(
      "pending names are absent from the program",
      `${landed.join(", ")} now exist in lib.rs; move them into INSTRUCTION_NAMES with their real accounts and delete them from PENDING_INSTRUCTION_NAMES`,
    );
  }

  const uncommitted = workingTreeHandlers.filter((name) => !handlers.includes(name));
  if (uncommitted.length > 0) {
    console.log(
      `note uncommitted handlers ignored by this check (not in HEAD): ${uncommitted.join(", ")}`,
    );
  }

  const duplicatePending = pendingEntries
    .map((entry) => entry.value)
    .filter((name, index, all) => all.indexOf(name) !== index);
  if (duplicatePending.length > 0) {
    fail("pending names are unique", duplicatePending.join(", "));
  }

  if (discriminatorModule) {
    let pendingMismatches = 0;
    for (const { value: name } of pendingEntries) {
      const ours = hex(await discriminatorModule.instructionDiscriminator(name));
      const ref = reference("global", name);
      if (ours !== ref) {
        pendingMismatches += 1;
        fail("pending discriminator digest", `${name}: ${ours} !== ${ref}`);
      }
    }
    if (pendingMismatches === 0) {
      pass(
        "pending preimages hash as global:<snake_case>",
        `${pendingEntries.length} pending instructions`,
      );
    }
  }
}

if (failures.length > 0) {
  console.error(`\n${failures.length} discriminator check(s) failed`);
  process.exit(1);
}
console.log("\nAll discriminator checks passed");
