/**
 * Fixture check: transaction/event history retrieval, with zero network.
 *
 * `history.ts` is the layer the `/audit` page and the demo scripts call, so its failure
 * modes matter more than its happy path: a reverted transaction must not appear as
 * history, a foreign `Program data:` line must not hide the events next to it, and one
 * account's RPC error must not abort the other accounts.
 *
 * Every case below uses a fake `HistoryConnection`: an object with the two methods the
 * module declares. No socket is opened, no client is constructed.
 *
 * Usage: node packages/sdk/scripts/check-history.mjs
 */

import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const sdkDir = join(here, "..");
const sdkSrcDir = join(sdkDir, "src");
const eventsSourcePath = join(sdkSrcDir, "events.ts");

const failures = [];
const pass = (label, detail = "") =>
  console.log(`ok   ${label}${detail ? ` — ${detail}` : ""}`);
const fail = (label, detail) => {
  failures.push(`${label}: ${detail}`);
  console.log(`FAIL ${label} — ${detail}`);
};

const sdkRequire = createRequire(join(sdkSrcDir, "index.ts"));

/** Compile the SDK sources in memory, same loader the other checks use. */
async function loadSdkModules(entryName) {
  const ts = await import(
    pathToFileURL(join(sdkDir, "node_modules/typescript/lib/typescript.js")).href
  )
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
    const requireShim = (specifier) =>
      specifier.startsWith("./")
        ? load(specifier.replace(/^\.\//, "").replace(/\.ts$/, ""))
        : sdkRequire(specifier);
    new Function("exports", "require", "module", outputText)(
      module.exports,
      requireShim,
      module,
    );
    return module.exports;
  };

  return load(entryName);
}

const historyModule = await loadSdkModules("history");
const eventsModule = await loadSdkModules("events");
const eventsSource = await readFile(eventsSourcePath, "utf8");
void eventsSource;

if (!historyModule || !eventsModule) {
  console.log("skip history check — cannot load the SDK sources in memory");
  process.exit(0);
}

const { PublicKey } = sdkRequire("@solana/web3.js");

const key = (n) => new PublicKey(new Uint8Array(32).fill(n));
const toBase64 = (bytes) => Buffer.from(bytes).toString("base64");

/** Build a synthetic `Program data:` log line for a real event. */
async function eventLog(name, payload) {
  const discriminator = await eventsModule.fiapactEventDiscriminators();
  const hex = discriminator.get(name);
  const bytes = new Uint8Array(8 + payload.length);
  bytes.set(Buffer.from(hex, "hex"), 0);
  bytes.set(payload, 8);
  return `Program data: ${toBase64(bytes)}`;
}

/** ConfigInitialized payload: 3 pubkeys + u64 + u16 + i64. */
function configInitializedPayload() {
  const bytes = new Uint8Array(32 * 3 + 8 + 2 + 8);
  bytes.fill(1, 0, 32);
  bytes.fill(2, 32, 64);
  bytes.fill(3, 64, 96);
  new DataView(bytes.buffer).setBigUint64(96, 500_000_000n, true);
  new DataView(bytes.buffer).setUint16(104, 150, true);
  new DataView(bytes.buffer).setBigInt64(106, 1_700_000_000n, true);
  return bytes;
}

/** LineLocked payload: one pubkey + i64. Short, used as a second event. */
function lineLockedPayload() {
  const bytes = new Uint8Array(40);
  bytes.fill(9, 0, 32);
  new DataView(bytes.buffer).setBigInt64(32, 1_700_000_001n, true);
  return bytes;
}

/** Fake connection: maps signature -> transaction, plus optional per-account errors. */
function fakeConnection({ signaturesByAccount, transactions, throwingAccounts = [] }) {
  const calls = { signatures: [], transactions: 0 };
  return {
    calls,
    async getSignaturesForAddress(address) {
      const base58 = address.toBase58();
      calls.signatures.push(base58);
      if (throwingAccounts.includes(base58)) {
        throw new Error(`rpc down for ${base58}`);
      }
      return signaturesByAccount[base58] ?? [];
    },
    async getTransaction(signature) {
      calls.transactions += 1;
      const found = transactions[signature];
      return found ?? null;
    },
  };
}

// ---------------------------------------------------------------------------
// 1: happy path, provenance and dedupe across accounts
// ---------------------------------------------------------------------------

const accountA = key(1);
const accountB = key(2);
const happySignature = "sig-happy";
const sharedSignature = "sig-shared";

const configLog = await eventLog("ConfigInitialized", configInitializedPayload());
const lockLog = await eventLog("LineLocked", lineLockedPayload());

const happyConnection = fakeConnection({
  signaturesByAccount: {
    [accountA.toBase58()]: [
      { signature: happySignature, slot: 10, blockTime: 1_700_000_100, err: null },
      { signature: sharedSignature, slot: 11, blockTime: 1_700_000_101, err: null },
    ],
    [accountB.toBase58()]: [
      { signature: sharedSignature, slot: 11, blockTime: 1_700_000_101, err: null },
    ],
  },
  transactions: {
    [happySignature]: {
      slot: 10,
      blockTime: 1_700_000_100,
      meta: { logMessages: [configLog, "Program log: Instruction: initialize_platform"], err: null },
    },
    [sharedSignature]: {
      slot: 11,
      blockTime: 1_700_000_101,
      meta: { logMessages: [lockLog], err: null },
    },
  },
});

const happy = await historyModule.fetchFiapactHistory(happyConnection, [accountA, accountB]);

if (happy.events.length !== 2) {
  fail("every event is decoded", `expected 2 events, got ${happy.events.length}`);
} else {
  const [first, second] = happy.events;
  const problems = [];
  if (first.name !== "ConfigInitialized") problems.push(`first name ${first.name}`);
  if (first.signature !== happySignature) problems.push(`first signature ${first.signature}`);
  if (first.slot !== 10) problems.push(`first slot ${first.slot}`);
  if (first.blockTime !== 1_700_000_100) problems.push(`first blockTime ${first.blockTime}`);
  if (first.data.platformFeeBps !== 150) problems.push(`first fee ${first.data.platformFeeBps}`);
  if (first.data.globalPactCap !== 500_000_000n) problems.push(`first cap ${first.data.globalPactCap}`);
  if (second.name !== "LineLocked") problems.push(`second name ${second.name}`);
  if (second.blockTime !== 1_700_000_101) problems.push(`second blockTime ${second.blockTime}`);
  if (problems.length > 0) {
    fail("every event is decoded", problems.join("; "));
  } else {
    pass("events carry name, payload, slot and blockTime");
  }
}

if (happy.transactions.length !== 2) {
  fail("a shared signature is fetched once", `expected 2 transactions, got ${happy.transactions.length}`);
} else if (happyConnection.calls.transactions !== 2) {
  fail(
    "a shared signature is fetched once",
    `getTransaction called ${happyConnection.calls.transactions} times`,
  );
} else {
  const shared = happy.transactions.find((tx) => tx.signature === sharedSignature);
  if (!shared || shared.accounts.length !== 2) {
    fail(
      "a shared signature is fetched once",
      `shared accounts ${JSON.stringify(shared?.accounts ?? [])}`,
    );
  } else {
    pass("a shared signature is fetched once", "2 signatures in, 2 transactions fetched");
  }
}

if (happy.issues.length !== 0) {
  fail("a clean history reports no issues", JSON.stringify(happy.issues));
} else {
  pass("a clean history reports no issues");
}

// ---------------------------------------------------------------------------
// 2: a reverted transaction is excluded and reported
// ---------------------------------------------------------------------------

const failedConnection = fakeConnection({
  signaturesByAccount: {
    [accountA.toBase58()]: [
      { signature: "sig-failed", slot: 20, blockTime: 1_700_000_200, err: { InstructionError: [] } },
    ],
  },
  transactions: {
    "sig-failed": {
      slot: 20,
      blockTime: 1_700_000_200,
      meta: { logMessages: [configLog], err: { InstructionError: [] } },
    },
  },
});

const failed = await historyModule.fetchFiapactHistory(failedConnection, [accountA]);
const failedReasons = failed.issues.map((issue) => issue.reason);
if (failed.events.length !== 0) {
  fail("a failed transaction emits no history", `${failed.events.length} event(s) surfaced`);
} else if (!failedReasons.includes("failed-transaction")) {
  fail("a failed transaction emits no history", `issues ${JSON.stringify(failedReasons)}`);
} else {
  pass("a failed transaction is reported, not decoded", failedReasons.join(", "));
}

const includedFailed = await historyModule.fetchFiapactHistory(failedConnection, [accountA], {
  includeFailed: true,
});
if (includedFailed.events.length !== 1 || !includedFailed.transactions[0]?.failed) {
  fail(
    "includeFailed opts a reverted event in",
    `${includedFailed.events.length} event(s), failed flag ${includedFailed.transactions[0]?.failed}`,
  );
} else {
  pass("includeFailed opts a reverted event in", "flagged as failed for the caller");
}

// ---------------------------------------------------------------------------
// 3: hostile inputs — no meta, unknown tx, foreign logs, RPC error, mainnet URL
// ---------------------------------------------------------------------------

const hostileConnection = fakeConnection({
  signaturesByAccount: {
    [accountA.toBase58()]: [
      { signature: "sig-no-meta", slot: 30 },
      { signature: "sig-missing", slot: 31 },
      { signature: "sig-foreign", slot: 32, blockTime: null },
    ],
    [accountB.toBase58()]: [],
  },
  transactions: {
    "sig-no-meta": { slot: 30, meta: null },
    "sig-foreign": {
      slot: 32,
      blockTime: null,
      meta: {
        logMessages: [
          "Program log: Instruction: create_pact",
          `Program data: ${toBase64(new Uint8Array(16).fill(0xab))}`,
          `Program data: ${toBase64(new Uint8Array([1, 2, 3]))}`,
          configLog,
        ],
        err: null,
      },
    },
  },
  throwingAccounts: [accountB.toBase58()],
});

const hostile = await historyModule.fetchFiapactHistory(hostileConnection, [accountA, accountB]);
const hostileReasons = hostile.issues.map((issue) => issue.reason).sort();
// Two malformed logs here: an unknown discriminator and a too-short payload. Both
// are wrapped with the signature that produced them.
const expectedHostile = [
  "malformed-log",
  "malformed-log",
  "missing-meta",
  "signature-lookup-failed",
  "transaction-unavailable",
];
if (JSON.stringify(hostileReasons) !== JSON.stringify(expectedHostile)) {
  fail("hostile input is reported per reason", `${JSON.stringify(hostileReasons)}`);
} else if (hostile.events.length !== 1 || hostile.events[0].name !== "ConfigInitialized") {
  fail(
    "a foreign log does not hide the real event",
    `${hostile.events.length} event(s): ${hostile.events.map((e) => e.name).join(",")}`,
  );
} else if (hostile.events[0].blockTime !== null) {
  fail("a null blockTime survives", `${hostile.events[0].blockTime}`);
} else {
  pass(
    "hostile input is reported and the real event still decodes",
    `${hostileReasons.length} reasons, 1 event`,
  );
}

// Malformed-log issues must keep the signature that produced them.
const malformedIssue = hostile.issues.find((issue) => issue.reason === "malformed-log");
if (!malformedIssue || malformedIssue.signature !== "sig-foreign") {
  fail("a malformed log carries its signature", JSON.stringify(malformedIssue ?? null));
} else {
  pass("a malformed log carries its signature", malformedIssue.issue.reason);
}

let mainnetRefused = false;
try {
  historyModule.assertFiapactEndpoint({
    cluster: "devnet",
    rpcUrl: "https://api.mainnet-beta.solana.com",
  });
} catch {
  mainnetRefused = true;
}
if (!mainnetRefused) {
  fail("mainnet endpoints are refused", "assertFiapactEndpoint accepted a mainnet URL");
} else {
  pass("mainnet endpoints are refused", "regardless of the declared cluster");
}

let emptyRefused = false;
try {
  historyModule.assertFiapactEndpoint({ cluster: "devnet", rpcUrl: "   " });
} catch {
  emptyRefused = true;
}
if (!emptyRefused) {
  fail("there is no default endpoint", "an empty rpcUrl was accepted");
} else {
  pass("there is no default endpoint", "an empty rpcUrl is refused");
}

// ---------------------------------------------------------------------------
// 4: explorer links and filters
// ---------------------------------------------------------------------------

const devnetEndpoint = { cluster: "devnet", rpcUrl: "https://api.devnet.solana.com" };
const localEndpoint = { cluster: "localnet", rpcUrl: "http://127.0.0.1:8899" };

const devnetUrl = historyModule.explorerTxUrl("sig-happy", devnetEndpoint);
const localUrl = historyModule.explorerTxUrl("sig-happy", localEndpoint);
if (!devnetUrl.includes("cluster=devnet")) {
  fail("devnet explorer link", devnetUrl);
} else if (!localUrl.includes("cluster=custom") || !localUrl.includes("127.0.0.1")) {
  fail("localnet explorer link", localUrl);
} else {
  pass("explorer links follow the cluster", "devnet param vs custom+customUrl");
}

const filtered = historyModule.eventsNamed(happy.events, ["LineLocked"]);
if (filtered.length !== 1 || filtered[0].name !== "LineLocked") {
  fail("eventsNamed filters by name", `${filtered.length} event(s)`);
} else {
  pass("eventsNamed filters by name");
}

const forA = historyModule.eventsForAccounts(happy.events, [accountA]);
const forB = historyModule.eventsForAccounts(happy.events, [accountB]);
if (forA.length !== 2 || forB.length !== 1) {
  fail(
    "eventsForAccounts filters by provenance",
    `A=${forA.length}, B=${forB.length}`,
  );
} else {
  pass("eventsForAccounts filters by provenance", "A=2, B=1");
}

if (historyModule.AUDIT_EVENT_NAMES.length !== eventsModule.FIAPACT_EVENT_NAMES.length) {
  fail(
    "AUDIT_EVENT_NAMES mirrors the event table",
    `${historyModule.AUDIT_EVENT_NAMES.length} vs ${eventsModule.FIAPACT_EVENT_NAMES.length}`,
  );
} else {
  pass("AUDIT_EVENT_NAMES mirrors the event table", `${historyModule.AUDIT_EVENT_NAMES.length} names`);
}

if (failures.length > 0) {
  console.error(`\n${failures.length} history check(s) failed`);
  process.exit(1);
}
console.log("\nAll history checks passed");
