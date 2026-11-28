import assert from "node:assert/strict";
import test from "node:test";

import {
  AccountMissingError,
  AccountOwnerMismatchError,
  AddressBookNotWiredError,
  ClusterNotAllowedError,
  EncoderNotWiredError,
  RecordMappingError,
  RpcMarketReader,
  RpcOrderSimulator,
  RpcOrderSubmitter,
  UndecodedLayoutError,
  UnknownProgramErrorMapper,
  UnwiredAddressBook,
  UnwiredAgentOrderEncoder,
  UnwiredPolicySource,
  UnwiredRpcTransport,
  UNWIRED_DECODERS,
  assertSupportedCluster,
  mapInventory,
  mapListing,
  mapPolicy,
  mapSupplier,
} from "../src/chain/index.ts";
import type {
  AddressBook,
  ChainAddress,
  ChainRecordDecoders,
  EncodedInstruction,
  PolicySource,
  RpcTransport,
  SimulationOutcome,
} from "../src/chain/index.ts";
import { MemoryLogger } from "../src/adapter.ts";
import { FixedClock } from "../src/adapter.ts";
import { runOnce } from "../src/engine.ts";
import type { EngineDeps } from "../src/engine.ts";
import type { OrderIntent } from "../src/evaluate.ts";
import { ONE_UNIT } from "../src/money.ts";
import {
  buildFixtureMarket,
  CARMEN,
  EMPAQUES,
  FIXTURE_AGENT,
  FIXTURE_MINT,
  FIXTURE_NAMES,
  FIXTURE_NOW_SECS,
  LISTING_CAKE_BOXES,
  LISTING_CASES,
  POLICY_CARMEN,
  POLICY_YUSMARY,
  YUSMARY,
} from "../src/fixtures.ts";
import { lineKey } from "../src/memory.ts";
import type { MarketSnapshot } from "../src/memory.ts";
import type { RestockPolicy } from "../src/types.ts";
import type {
  BorrowerRecord,
  InventoryRecord,
  ListingRecord,
  MarketConfigRecord,
  RestockPolicyRecord,
  SupplierRecord,
} from "../src/chain/index.ts";

// ---------------------------------------------------------------------------
// Fixtures: the same demo market, exposed as chain records + addresses
// ---------------------------------------------------------------------------

const PROGRAM_ID = "fixture-program";
const TOKEN_PROGRAM = "fixture-token-program";
const MARKET_CONFIG = "fixture-market-config";

/** The demo market, reshaped into the wire records a decoder would return. */
function wireRecords(snapshot: MarketSnapshot) {
  const carmen = snapshot.policies[POLICY_CARMEN]!;
  const yusmary = snapshot.policies[POLICY_YUSMARY]!;
  const carmenLines = snapshot.lines[lineKey(POLICY_CARMEN, 0)]!;
  const yusmaryLines = snapshot.lines[lineKey(POLICY_YUSMARY, 0)]!;

  const policy = (p: RestockPolicy): RestockPolicyRecord => ({
    address: p.address,
    borrower: p.borrower,
    agent: p.agent,
    fundingSource: p.fundingSource === "SalesReserve" ? "salesReserve" : "pactLine",
    lines: p.lines.map((line) => ({
      lineIndex: line.lineIndex,
      listing: line.listing,
      reorderPoint: line.reorderPoint,
      maxQty: line.maxQty,
      unitsPerSaleMilli: line.unitsPerSaleMilli,
    })),
    perOrderCap: p.perOrderCap,
    dailyCap: p.dailyCap,
    maxOpenOrders: p.maxOpenOrders,
    requireVerifiedSales: p.requireVerifiedSales,
    reserveBps: p.reserveBps,
    spentToday: p.spentToday,
    dayIndex: p.dayIndex,
    openOrders: p.openOrders,
    active: p.active,
    revoked: p.revoked,
    revokedBy: p.revokedBy,
  });

  const marketConfig: MarketConfigRecord = {
    agentsPaused: snapshot.config.agentsPaused,
    levelLimits: snapshot.config.levelLimits,
    maxOrderLines: snapshot.config.maxOrderLines,
    mint: snapshot.config.mint,
  };

  const listing = (entry: (typeof snapshot.lines)[string]): ListingRecord => ({
    address: entry.listing.address,
    supplier: entry.listing.supplier,
    skuCode: entry.listing.skuCode,
    unit: entry.listing.unit.toLowerCase() as ListingRecord["unit"],
    unitPrice: entry.listing.unitPrice,
    qtyAvailable: entry.listing.qtyAvailable,
    minOrderQty: entry.listing.minOrderQty,
    leadTimeHours: entry.listing.leadTimeHours,
    active: entry.listing.active,
    version: entry.listing.version,
  });

  const supplier = (entry: (typeof snapshot.lines)[string]): SupplierRecord => ({
    address: entry.supplier.address,
    owner: entry.supplier.owner,
    settlement: entry.supplier.settlement,
    kybAttested: entry.supplier.kybAttested,
    status: entry.supplier.status.toLowerCase() as SupplierRecord["status"],
    expiresAt: entry.supplier.expiresAt,
  });

  const inventory = (entry: (typeof snapshot.lines)[string]): InventoryRecord => ({
    borrower: entry.inventory.borrower,
    listing: entry.inventory.listing,
    onHand: entry.inventory.onHand,
    soldSinceRestock: entry.inventory.soldSinceRestock,
    soldVerifiedSinceRestock: entry.inventory.soldSinceRestockVerified,
    soldVerified: entry.inventory.soldVerified,
    soldDeclared: entry.inventory.soldDeclared,
    deliveredTotal: entry.inventory.deliveredTotal,
    oversold: entry.inventory.oversold,
    openOrderQty: entry.inventory.openOrderQty,
  });

  const borrowers: Record<string, BorrowerRecord> = {};
  for (const [address, profile] of Object.entries(snapshot.borrowers)) {
    borrowers[address] = {
      address,
      kind: profile.kind.toLowerCase() as BorrowerRecord["kind"],
      level: profile.level,
      frozen: profile.frozen,
      locked: profile.locked,
      attested: profile.attested,
    };
  }

  return {
    marketConfig,
    policies: [policy(carmen), policy(yusmary)],
    listings: new Map([
      [LISTING_CASES, listing(carmenLines)],
      [LISTING_CAKE_BOXES, listing(yusmaryLines)],
    ]),
    suppliers: new Map([
      [carmenLines.supplier.owner, supplier(carmenLines)],
      [yusmaryLines.supplier.owner, supplier(yusmaryLines)],
    ]),
    inventories: new Map([
      [`${CARMEN}:${LISTING_CASES}`, inventory(carmenLines)],
      [`${YUSMARY}:${LISTING_CAKE_BOXES}`, inventory(yusmaryLines)],
    ]),
    borrowers,
    reserves: new Map(Object.entries(snapshot.reserves)),
  };
}

/** Address book over fixture labels: same seeds, no PDA math needed. */
class FixtureAddressBook implements AddressBook {
  programId(): ChainAddress {
    return PROGRAM_ID;
  }
  marketConfig(): ChainAddress {
    return MARKET_CONFIG;
  }
  restockPolicy(borrower: ChainAddress): ChainAddress {
    return borrower === CARMEN ? POLICY_CARMEN : POLICY_YUSMARY;
  }
  restockReserve(borrower: ChainAddress): ChainAddress {
    return `fixture-restock-vault:${borrower}`;
  }
  borrowerProfile(borrower: ChainAddress): ChainAddress {
    return `fixture-profile:${borrower}`;
  }
  supplierProfile(owner: ChainAddress): ChainAddress {
    return owner === "fixture-supplier-owner-aurora" ? "fixture-supplier-aurora" : EMPAQUES;
  }
  listing(_supplier: ChainAddress, index: number): ChainAddress {
    return index === 0 ? LISTING_CASES : LISTING_CAKE_BOXES;
  }
  inventory(borrower: ChainAddress, listing: ChainAddress): ChainAddress {
    return `fixture-inventory:${borrower}:${listing}`;
  }
  purchaseOrder(borrower: ChainAddress, poIndex: number): ChainAddress {
    return `fixture-po:${borrower}:${poIndex}`;
  }
}

class FixturePolicySource implements PolicySource {
  readonly #addresses: readonly ChainAddress[];
  constructor(addresses: readonly ChainAddress[]) {
    this.#addresses = addresses;
  }
  async listPolicyAddresses(): Promise<readonly ChainAddress[]> {
    return this.#addresses;
  }
}

/** Records every call, and lets a test make any read fail. */
class MockTransport implements RpcTransport {
  readonly reads: ChainAddress[] = [];
  readonly simulations: EncodedInstruction[] = [];
  readonly submissions: EncodedInstruction[] = [];
  simulationOutcome: SimulationOutcome = { ok: true };
  submitError?: Error;

  readonly #accounts: Map<ChainAddress, { owner: ChainAddress; data: Uint8Array }>;

  constructor(accounts: Map<ChainAddress, { owner: ChainAddress; data: Uint8Array }>) {
    this.#accounts = accounts;
  }

  async readAccount(address: ChainAddress) {
    this.reads.push(address);
    const found = this.#accounts.get(address);
    return found ? { address, owner: found.owner, data: found.data } : null;
  }

  async simulateInstruction(instruction: EncodedInstruction): Promise<SimulationOutcome> {
    this.simulations.push(instruction);
    return this.simulationOutcome;
  }

  async submitInstruction(instruction: EncodedInstruction) {
    this.submissions.push(instruction);
    if (this.submitError) throw this.submitError;
    return { signature: `fixture-sig-${this.submissions.length}` };
  }
}

/** Encoders: one that records, one that is not wired. */
class RecordingEncoder {
  readonly requests: unknown[] = [];
  targetProgramId = PROGRAM_ID;

  async encodePlaceOrder(request: unknown): Promise<EncodedInstruction> {
    this.requests.push(request);
    return {
      programId: this.targetProgramId,
      data: new Uint8Array([1, 2, 3]),
      accounts: [{ address: FIXTURE_AGENT, isSigner: true, isWritable: false }],
    };
  }
}

/** Decoders over the fixture records: one byte of "data" per account. */
function fixtureDecoders(snapshot: MarketSnapshot): ChainRecordDecoders {
  const wire = wireRecords(snapshot);
  return {
    marketConfig: () => wire.marketConfig,
    restockPolicy: (data) => {
      const policy = wire.policies[data[0]!];
      if (!policy) throw new Error(`no fixture policy at index ${data[0]}`);
      return policy;
    },
    supplier: (data) => {
      const entry = [...wire.suppliers.values()][data[0]!];
      if (!entry) throw new Error("no fixture supplier");
      return entry;
    },
    listing: (data) => {
      const entry = wire.listings.get(data[0] === 0 ? LISTING_CASES : LISTING_CAKE_BOXES);
      if (!entry) throw new Error("no fixture listing");
      return entry;
    },
    borrower: (data) => {
      const entry = wire.borrowers[data[0] === 0 ? CARMEN : YUSMARY];
      if (!entry) throw new Error("no fixture borrower");
      return entry;
    },
    inventory: (data) => {
      const entry = wire.inventories.get(
        data[0] === 0 ? `${CARMEN}:${LISTING_CASES}` : `${YUSMARY}:${LISTING_CAKE_BOXES}`,
      );
      if (!entry) throw new Error("no fixture inventory");
      return entry;
    },
    purchaseOrder: () => {
      throw new Error("not used by the engine");
    },
    tokenAccountAmount: (data) => {
      const borrow = data[0] === 0 ? CARMEN : YUSMARY;
      return wire.reserves.get(borrow) ?? 0n;
    },
  };
}

/**
 * A transport whose accounts are one-byte "handles" that the fixture decoders
 * resolve. The point is not to fake borsh: it is to prove the reader asks for
 * the right address, checks the owner, and maps whatever the decoder returns.
 */
function fixtureTransport(snapshot: MarketSnapshot): MockTransport {
  const wire = wireRecords(snapshot);
  const accounts = new Map<string, { owner: string; data: Uint8Array }>();
  const put = (address: string, data: Uint8Array, owner = PROGRAM_ID) => {
    accounts.set(address, { owner, data });
  };

  put(MARKET_CONFIG, new Uint8Array([0]));
  wire.policies.forEach((policy, index) => put(policy.address, new Uint8Array([index])));
  put("fixture-supplier-aurora", new Uint8Array([0]));
  put(EMPAQUES, new Uint8Array([1]));
  put(`fixture-profile:${CARMEN}`, new Uint8Array([0]));
  put(`fixture-profile:${YUSMARY}`, new Uint8Array([1]));
  // `readLineContext` reads the listing by its address.
  put(LISTING_CASES, new Uint8Array([0]));
  put(LISTING_CAKE_BOXES, new Uint8Array([1]));
  put(`fixture-inventory:${CARMEN}:${LISTING_CASES}`, new Uint8Array([0]));
  put(`fixture-inventory:${YUSMARY}:${LISTING_CAKE_BOXES}`, new Uint8Array([1]));
  put(`fixture-restock-vault:${CARMEN}`, new Uint8Array([0]), TOKEN_PROGRAM);
  put(`fixture-restock-vault:${YUSMARY}`, new Uint8Array([1]), TOKEN_PROGRAM);

  return new MockTransport(accounts);
}

function readerFor(snapshot: MarketSnapshot, transport: MockTransport): RpcMarketReader {
  return new RpcMarketReader({
    transport,
    addressBook: new FixtureAddressBook(),
    decoders: fixtureDecoders(snapshot),
    policySource: new FixturePolicySource([POLICY_CARMEN, POLICY_YUSMARY]),
  });
}

// ---------------------------------------------------------------------------
// The boundary preserves the engine's behaviour
// ---------------------------------------------------------------------------

test("the chain adapter drives the same decisions as the fixture adapters", async () => {
  const snapshot = buildFixtureMarket();
  const transport = fixtureTransport(snapshot);
  const encoder = new RecordingEncoder();
  const logger = new MemoryLogger();

  const deps: EngineDeps = {
    reader: readerFor(snapshot, transport),
    simulator: new RpcOrderSimulator({
      transport,
      encoder,
      programId: PROGRAM_ID,
      agent: FIXTURE_AGENT,
    }),
    submitter: new RpcOrderSubmitter({
      transport,
      encoder,
      programId: PROGRAM_ID,
      agent: FIXTURE_AGENT,
    }),
    clock: new FixedClock({ atSecs: FIXTURE_NOW_SECS }),
    logger,
    agent: FIXTURE_AGENT,
    mode: "dry-run",
    names: FIXTURE_NAMES,
  };

  const report = await runOnce(deps);

  assert.equal(report.paused, false);
  assert.equal(report.policies.length, 2);
  assert.equal(report.planned, 2);
  assert.equal(report.submitted, 0);
  assert.deepEqual(
    report.policies.map((policy) => policy.orders[0]!.intent.qty),
    [30, 16],
  );
  assert.deepEqual(
    report.policies.map((policy) => policy.orders[0]!.intent.total),
    [60n * ONE_UNIT, 12_800_000n],
  );
  // Dry-run simulated both orders and submitted neither.
  assert.equal(transport.simulations.length, 2);
  assert.equal(transport.submissions.length, 0);
  assert.match(logger.lines.join("\n"), /dry-run, nothing sent/);
});

test("the chain adapter submits through the encoder in live mode", async () => {
  const snapshot = buildFixtureMarket();
  const transport = fixtureTransport(snapshot);
  const encoder = new RecordingEncoder();
  const deps: EngineDeps = {
    reader: readerFor(snapshot, transport),
    simulator: new RpcOrderSimulator({ transport, encoder, programId: PROGRAM_ID, agent: FIXTURE_AGENT }),
    submitter: new RpcOrderSubmitter({ transport, encoder, programId: PROGRAM_ID, agent: FIXTURE_AGENT }),
    clock: new FixedClock({ atSecs: FIXTURE_NOW_SECS }),
    logger: new MemoryLogger(),
    agent: FIXTURE_AGENT,
    mode: "live",
  };

  const report = await runOnce(deps);
  assert.equal(report.submitted, 2);
  assert.equal(transport.submissions.length, 2);
  assert.equal(encoder.requests.length, 4); // 2 simulations + 2 submissions
});

// ---------------------------------------------------------------------------
// Reading: fail loudly instead of guessing
// ---------------------------------------------------------------------------

test("a missing account fails with the address, never as a zero value", async () => {
  const snapshot = buildFixtureMarket();
  const transport = new MockTransport(new Map());
  const reader = readerFor(snapshot, transport);

  await assert.rejects(
    () => reader.readMarketConfig(),
    (error: unknown) =>
      error instanceof AccountMissingError &&
      error.address === MARKET_CONFIG &&
      /MarketConfig/.test(error.message),
  );
});

test("an account owned by another program fails instead of decoding", async () => {
  const snapshot = buildFixtureMarket();
  const transport = fixtureTransport(snapshot);
  // The market config suddenly belongs to someone else.
  const accounts = new Map([[MARKET_CONFIG, { owner: "someone-else", data: new Uint8Array([0]) }]]);
  const reader = new RpcMarketReader({
    transport: new MockTransport(accounts),
    addressBook: new FixtureAddressBook(),
    decoders: fixtureDecoders(snapshot),
    policySource: new FixturePolicySource([]),
  });

  await assert.rejects(
    () => reader.readMarketConfig(),
    (error: unknown) =>
      error instanceof AccountOwnerMismatchError && error.owner === "someone-else",
  );
});

test("the unwired decoders refuse with their WU-3 TODO", async () => {
  const snapshot = buildFixtureMarket();
  const transport = fixtureTransport(snapshot);
  const reader = new RpcMarketReader({
    transport,
    addressBook: new FixtureAddressBook(),
    decoders: UNWIRED_DECODERS,
    policySource: new FixturePolicySource([POLICY_CARMEN]),
  });

  await assert.rejects(
    () => reader.readMarketConfig(),
    (error: unknown) =>
      error instanceof UndecodedLayoutError && /committed MarketConfig struct/.test(error.message),
  );
  await assert.rejects(
    () => reader.listPoliciesForAgent(FIXTURE_AGENT),
    (error: unknown) =>
      error instanceof UndecodedLayoutError && /committed RestockPolicy struct/.test(error.message),
  );
});

test("the unwired address book refuses with the seed it cannot derive", async () => {
  const book = new UnwiredAddressBook();
  assert.throws(
    () => book.restockPolicy(CARMEN),
    (error: unknown) =>
      error instanceof AddressBookNotWiredError &&
      /\["restock-policy", borrower\]/.test(error.message),
  );
  assert.throws(() => book.programId(), AddressBookNotWiredError);
  await assert.rejects(new UnwiredPolicySource().listPolicyAddresses(), AddressBookNotWiredError);
});

test("an index that returns somebody else's policy is an error, not an order", async () => {
  const snapshot = buildFixtureMarket();
  const transport = fixtureTransport(snapshot);
  const reader = new RpcMarketReader({
    transport,
    addressBook: new FixtureAddressBook(),
    decoders: fixtureDecoders(snapshot),
    // Carmen's policy, but we ask for a different delegate key.
    policySource: new FixturePolicySource([POLICY_CARMEN]),
  });

  await assert.rejects(
    () => reader.listPoliciesForAgent("fixture-some-other-agent"),
    (error: unknown) => error instanceof RecordMappingError && /policy.agent/.test(error.message),
  );
});

test("the unwired transport refuses rather than pretending to read", async () => {
  const transport = new UnwiredRpcTransport();
  await assert.rejects(() => transport.readAccount(), /not wired/);
  await assert.rejects(() => transport.submitInstruction(), /not wired/);
});

// ---------------------------------------------------------------------------
// Mapping: wire record -> domain
// ---------------------------------------------------------------------------

test("mapping preserves every stock and sales field, including unknown verified sales", () => {
  const snapshot = buildFixtureMarket();
  const entry = snapshot.lines[lineKey(POLICY_CARMEN, 0)]!;
  const wire = wireRecords(snapshot);
  const record = wire.inventories.get(`${CARMEN}:${LISTING_CASES}`)!;

  assert.deepEqual(mapInventory(record), entry.inventory);

  const unknown = mapInventory({ ...record, soldVerifiedSinceRestock: null });
  assert.equal(unknown.soldSinceRestockVerified, null);

  assert.deepEqual(mapSupplier(wire.suppliers.get("fixture-supplier-owner-aurora")!), entry.supplier);
  assert.deepEqual(mapListing(wire.listings.get(LISTING_CASES)!), entry.listing);
});

test("mapping a policy keeps caps, day index and the append-only enums", () => {
  const wire = wireRecords(buildFixtureMarket()).policies[0]!;
  const mapped = mapPolicy(wire);
  assert.equal(mapped.fundingSource, "SalesReserve");
  assert.equal(mapped.perOrderCap, 100n * ONE_UNIT);
  assert.equal(mapped.dailyCap, 150n * ONE_UNIT);
  assert.equal(mapped.requireVerifiedSales, true);
  assert.equal(mapPolicy({ ...wire, fundingSource: "pactLine" }).fundingSource, "PactLine");
});

test("an unknown enum value is refused instead of collapsing to a default", () => {
  const wire = wireRecords(buildFixtureMarket());
  assert.throws(
    () => mapPolicy({ ...wire.policies[0]!, fundingSource: "mystery" as "salesReserve" }),
    (error: unknown) => error instanceof RecordMappingError && /fundingSource/.test(error.message),
  );
  assert.throws(
    () => mapSupplier({ ...wire.suppliers.get("fixture-supplier-owner-aurora")!, status: "gone" as "active" }),
    (error: unknown) => error instanceof RecordMappingError && /status/.test(error.message),
  );
});

test("a nonsensical number is refused at the mapping boundary", () => {
  const wire = wireRecords(buildFixtureMarket());
  assert.throws(
    () => mapInventory({ ...wire.inventories.get(`${CARMEN}:${LISTING_CASES}`)!, onHand: -1 }),
    (error: unknown) => error instanceof RecordMappingError && /onHand/.test(error.message),
  );
  assert.throws(
    () => mapInventory({ ...wire.inventories.get(`${CARMEN}:${LISTING_CASES}`)!, openOrderQty: 1.5 }),
    /non-negative integer/,
  );
});

test("an inventory position that tracks another listing is refused", async () => {
  const snapshot = buildFixtureMarket();
  const transport = fixtureTransport(snapshot);
  const decoders = fixtureDecoders(snapshot);
  const reader = new RpcMarketReader({
    transport,
    addressBook: new FixtureAddressBook(),
    decoders: {
      ...decoders,
      inventory: () => ({
        ...wireRecords(snapshot).inventories.get(`${CARMEN}:${LISTING_CASES}`)!,
        listing: LISTING_CAKE_BOXES,
      }),
    },
    policySource: new FixturePolicySource([]),
  });

  const policy = (await reader.listPoliciesForAgent(FIXTURE_AGENT), mapPolicy(wireRecords(snapshot).policies[0]!));
  await assert.rejects(
    () => reader.readLineContext(policy, policy.lines[0]!),
    (error: unknown) => error instanceof RecordMappingError && /inventory.listing/.test(error.message),
  );
});

// ---------------------------------------------------------------------------
// Orders: encode, simulate once, submit once
// ---------------------------------------------------------------------------

function fixtureIntent(): OrderIntent {
  return {
    kind: "order",
    policy: POLICY_CARMEN,
    borrower: CARMEN,
    lineIndex: 0,
    listing: LISTING_CASES,
    supplier: "fixture-supplier-aurora",
    skuCode: "FORRO-IP15",
    qty: 30,
    unitPrice: 2n * ONE_UNIT,
    total: 60n * ONE_UNIT,
    facts: { onHand: 10, reorderPoint: 10, effectiveSold: 30, reserveBalance: 80n * ONE_UNIT },
  };
}

test("the unwired encoder refuses instead of guessing an account order", async () => {
  const transport = fixtureTransport(buildFixtureMarket());
  const submitter = new RpcOrderSubmitter({
    transport,
    encoder: new UnwiredAgentOrderEncoder(),
    programId: PROGRAM_ID,
    agent: FIXTURE_AGENT,
  });

  await assert.rejects(
    () => submitter.placeAgentOrder(fixtureIntent()),
    (error: unknown) =>
      error instanceof EncoderNotWiredError && /agent_place_order/.test(error.message),
  );
  assert.equal(transport.submissions.length, 0);
  assert.equal(transport.simulations.length, 0);
});

test("a submitter refuses an intent that carries a destination, before encoding", async () => {
  const transport = fixtureTransport(buildFixtureMarket());
  const encoder = new RecordingEncoder();
  const submitter = new RpcOrderSubmitter({ transport, encoder, programId: PROGRAM_ID, agent: FIXTURE_AGENT });

  const tampered = { ...fixtureIntent(), destination: "attacker-wallet" } as unknown as OrderIntent;
  await assert.rejects(() => submitter.placeAgentOrder(tampered), /free-form destination field "destination"/);
  assert.equal(encoder.requests.length, 0);
  assert.equal(transport.submissions.length, 0);
});

test("a simulator refuses the same tampered intent", async () => {
  const transport = fixtureTransport(buildFixtureMarket());
  const encoder = new RecordingEncoder();
  const simulator = new RpcOrderSimulator({ transport, encoder, programId: PROGRAM_ID, agent: FIXTURE_AGENT });

  const tampered = { ...fixtureIntent(), recipient: "attacker" } as unknown as OrderIntent;
  await assert.rejects(() => simulator.simulateAgentOrder(tampered), /free-form destination field "recipient"/);
  assert.equal(transport.simulations.length, 0);
});

test("the submitter submits exactly once and returns the signature", async () => {
  const transport = fixtureTransport(buildFixtureMarket());
  const encoder = new RecordingEncoder();
  const submitter = new RpcOrderSubmitter({ transport, encoder, programId: PROGRAM_ID, agent: FIXTURE_AGENT });

  const result = await submitter.placeAgentOrder(fixtureIntent());
  assert.equal(result.signature, "fixture-sig-1");
  assert.equal(transport.submissions.length, 1);
  assert.equal(transport.simulations.length, 0, "submission must not simulate first, the engine already did");
});

test("a failed submission propagates and is never retried", async () => {
  const transport = fixtureTransport(buildFixtureMarket());
  transport.submitError = new Error("cluster said no");
  const submitter = new RpcOrderSubmitter({
    transport,
    encoder: new RecordingEncoder(),
    programId: PROGRAM_ID,
    agent: FIXTURE_AGENT,
  });

  await assert.rejects(() => submitter.placeAgentOrder(fixtureIntent()), /cluster said no/);
  assert.equal(transport.submissions.length, 1, "one attempt, no retry loop");
});

test("the submitter refuses an instruction aimed at another program", async () => {
  const transport = fixtureTransport(buildFixtureMarket());
  const encoder = new RecordingEncoder();
  encoder.targetProgramId = "fixture-some-other-program";
  const submitter = new RpcOrderSubmitter({ transport, encoder, programId: PROGRAM_ID, agent: FIXTURE_AGENT });

  await assert.rejects(() => submitter.placeAgentOrder(fixtureIntent()), /refusing to submit/);
  assert.equal(transport.submissions.length, 0);
});

test("a rejected simulation becomes a skip with the mapped program error", async () => {
  const transport = fixtureTransport(buildFixtureMarket());
  transport.simulationOutcome = { ok: false, programErrorCode: "DailyCapExceeded", message: "cap says no" };
  const encoder = new RecordingEncoder();

  const defaultMapped = await new RpcOrderSimulator({
    transport,
    encoder,
    programId: PROGRAM_ID,
    agent: FIXTURE_AGENT,
  }).simulateAgentOrder(fixtureIntent());
  assert.deepEqual(defaultMapped, { ok: false, code: "DailyCapExceeded", message: "cap says no" });

  const custom = await new RpcOrderSimulator({
    transport,
    encoder,
    programId: PROGRAM_ID,
    agent: FIXTURE_AGENT,
    errorMapper: { map: () => ({ code: "Mapped", message: "renamed by the SDK adapter" }) },
  }).simulateAgentOrder(fixtureIntent());
  assert.deepEqual(custom, { ok: false, code: "Mapped", message: "renamed by the SDK adapter" });
});

test("an unnamed rejection is reported as unknown, never as success", async () => {
  const transport = fixtureTransport(buildFixtureMarket());
  transport.simulationOutcome = { ok: false, logs: ["Program log: boom"] };
  const result = await new RpcOrderSimulator({
    transport,
    encoder: new RecordingEncoder(),
    programId: PROGRAM_ID,
    agent: FIXTURE_AGENT,
  }).simulateAgentOrder(fixtureIntent());

  assert.equal(result.ok, false);
  assert.equal(result.ok === false ? result.code : "", "UnknownProgramError");
});

test("the default error mapper keeps a provider-supplied code", () => {
  const mapped = new UnknownProgramErrorMapper().map({
    ok: false,
    programErrorCode: "AboveReorderPoint",
    message: "stock is fine",
  });
  assert.deepEqual(mapped, { code: "AboveReorderPoint", message: "stock is fine" });
});

// ---------------------------------------------------------------------------
// Cluster guard
// ---------------------------------------------------------------------------

test("the cluster guard refuses mainnet and accepts localnet/devnet", () => {
  assert.throws(
    () => assertSupportedCluster("https://api.mainnet-beta.solana.com"),
    (error: unknown) => error instanceof ClusterNotAllowedError,
  );
  assert.throws(() => assertSupportedCluster("https://rpc.mainnet.solana.com"), ClusterNotAllowedError);
  assert.equal(assertSupportedCluster("http://127.0.0.1:8899"), "localnet");
  assert.equal(assertSupportedCluster("http://localhost:8899"), "localnet");
  assert.equal(assertSupportedCluster("https://api.devnet.solana.com"), "devnet");
  assert.equal(assertSupportedCluster("https://my-gateway.example"), "custom");
});
