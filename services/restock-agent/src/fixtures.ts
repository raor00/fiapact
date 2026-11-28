/**
 * Demo fixtures (TEST DATA, no real money, no real people).
 *
 * The numbers are the ones in spec 003 section 15 and its roll-up in section 1:
 * 40 phone cases at US$2.00, 30 sold, reorder point 10, stock 10, so the agent
 * reorders 30 for US$60.00 out of an US$80.00 reserve. They exist so nobody has
 * to invent a figure on stage.
 *
 * The "addresses" are human-readable fixture labels, not base58 keys, and the
 * reserve balance is a test-token balance. Nothing here is funded, deployed or
 * signed. Carmen, Yusmary and Distribuidora Aurora are the fictional pilot
 * personas/products named in AGENTS.md.
 */

import type {
  BorrowerProfile,
  InventoryPosition,
  LineContext,
  Listing,
  MarketConfig,
  Pubkey,
  RestockPolicy,
  SupplierProfile,
} from "./types.ts";
import { caracasDayIndex, ONE_UNIT } from "./money.ts";
import type { DisplayNames } from "./explain.ts";
import { lineKey } from "./memory.ts";
import type { MarketSnapshot } from "./memory.ts";

/** Fixed instant for every fixture run: 2026-11-28 14:00:00Z (10:00 Caracas). */
export const FIXTURE_NOW_SECS = Math.floor(Date.UTC(2026, 10, 28, 14, 0, 0) / 1000);

/** This service's delegate key. A label, not a key: nothing is ever signed. */
export const FIXTURE_AGENT: Pubkey = "fixture-agent-delegate";

/** Devnet USDC stand-in identifier; fixture only. */
export const FIXTURE_MINT: Pubkey = "fixture-mint-devnet-usdc";

/** Level caps from spec 002 section 7.2. Levels 4-5 are TBD, so they are 0. */
export const FIXTURE_LEVEL_LIMITS = [
  0n,
  100n * ONE_UNIT,
  250n * ONE_UNIT,
  500n * ONE_UNIT,
  0n,
  0n,
] as const;

export const CARMEN: Pubkey = "fixture-borrower-carmen";
export const YUSMARY: Pubkey = "fixture-borrower-yusmary";

export const AURORA: Pubkey = "fixture-supplier-aurora";
export const EMPAQUES: Pubkey = "fixture-supplier-empaques-del-valle";

export const LISTING_CASES: Pubkey = "fixture-listing-forro-ip15";
export const LISTING_CAKE_BOXES: Pubkey = "fixture-listing-caja-torta-mediana";

export const POLICY_CARMEN: Pubkey = "fixture-restock-policy-carmen";
export const POLICY_YUSMARY: Pubkey = "fixture-restock-policy-yusmary";

/** Off-chain names for the borrower-facing explanation only. */
export const FIXTURE_NAMES: Readonly<Record<Pubkey, DisplayNames>> = {
  [AURORA]: { supplierName: "Distribuidora Aurora (ficticio)" },
  [EMPAQUES]: { supplierName: "Empaques del Valle (ficticio)" },
  [LISTING_CASES]: { skuName: "forros para iPhone" },
  [LISTING_CAKE_BOXES]: { skuName: "cajas para torta" },
};

export function fixtureConfig(options: { paused?: boolean } = {}): MarketConfig {
  return {
    agentsPaused: options.paused ?? false,
    levelLimits: FIXTURE_LEVEL_LIMITS,
    maxOrderLines: 4,
    mint: FIXTURE_MINT,
  };
}

function aurora(): SupplierProfile {
  return {
    address: AURORA,
    owner: "fixture-supplier-owner-aurora",
    settlement: "fixture-ata-aurora",
    kybAttested: true,
    status: "Active",
    expiresAt: FIXTURE_NOW_SECS + 90 * 24 * 60 * 60,
  };
}

function empaques(): SupplierProfile {
  return {
    address: EMPAQUES,
    owner: "fixture-supplier-owner-empaques",
    settlement: "fixture-ata-empaques",
    kybAttested: true,
    status: "Active",
    expiresAt: FIXTURE_NOW_SECS + 60 * 24 * 60 * 60,
  };
}

function listingCases(): Listing {
  return {
    address: LISTING_CASES,
    supplier: AURORA,
    skuCode: "FORRO-IP15",
    unit: "Unit",
    // US$2.00 per case (spec 003 section 15).
    unitPrice: 2n * ONE_UNIT,
    qtyAvailable: 500,
    minOrderQty: 10,
    leadTimeHours: 24,
    active: true,
    version: 1,
  };
}

function listingCakeBoxes(): Listing {
  return {
    address: LISTING_CAKE_BOXES,
    supplier: EMPAQUES,
    skuCode: "CAJA-TORTA-M",
    unit: "Box",
    // US$0.80 per box (fixture value; not a quoted price).
    unitPrice: 800_000n,
    qtyAvailable: 200,
    minOrderQty: 10,
    leadTimeHours: 72,
    active: true,
    version: 3,
  };
}

function inventoryCases(): InventoryPosition {
  return {
    borrower: CARMEN,
    listing: LISTING_CASES,
    // 30 sold since the last restock, stock down to 10: reorder fires.
    onHand: 10,
    soldSinceRestock: 30,
    soldSinceRestockVerified: 30, // all QR sales, rail A
    soldVerified: 30,
    soldDeclared: 0,
    deliveredTotal: 40,
    oversold: 0,
    openOrderQty: 0,
  };
}

function inventoryCakeBoxes(): InventoryPosition {
  return {
    borrower: YUSMARY,
    listing: LISTING_CAKE_BOXES,
    onHand: 5,
    soldSinceRestock: 20,
    soldSinceRestockVerified: 16, // 16 payment-link sales, 4 declared at the weekly close
    soldVerified: 16,
    soldDeclared: 4,
    deliveredTotal: 25,
    oversold: 0,
    openOrderQty: 0,
  };
}

function carmen(): BorrowerProfile {
  return {
    address: CARMEN,
    kind: "Merchant",
    level: 2,
    frozen: false,
    locked: false,
    attested: true,
  };
}

function yusmary(): BorrowerProfile {
  return {
    address: YUSMARY,
    kind: "Entrepreneur",
    level: 1,
    frozen: false,
    locked: false,
    attested: true,
  };
}

function carmenPolicy(): RestockPolicy {
  return {
    address: POLICY_CARMEN,
    borrower: CARMEN,
    agent: FIXTURE_AGENT,
    fundingSource: "SalesReserve",
    lines: [
      {
        lineIndex: 0,
        listing: LISTING_CASES,
        reorderPoint: 10,
        maxQty: 40,
        unitsPerSaleMilli: 1000, // one case sold -> one case reordered
      },
    ],
    // US$100 per order, US$150/day: the 30-case order (US$60) fits both.
    perOrderCap: 100n * ONE_UNIT,
    dailyCap: 150n * ONE_UNIT,
    maxOpenOrders: 2,
    requireVerifiedSales: true,
    reserveBps: 0,
    spentToday: 0n,
    dayIndex: caracasDayIndex(FIXTURE_NOW_SECS),
    openOrders: 0,
    active: true,
    revoked: false,
    revokedBy: 0,
  };
}

function yusmaryPolicy(): RestockPolicy {
  return {
    address: POLICY_YUSMARY,
    borrower: YUSMARY,
    agent: FIXTURE_AGENT,
    fundingSource: "SalesReserve",
    lines: [
      {
        lineIndex: 0,
        listing: LISTING_CAKE_BOXES,
        reorderPoint: 5,
        maxQty: 25,
        unitsPerSaleMilli: 1000,
      },
    ],
    perOrderCap: 50n * ONE_UNIT,
    dailyCap: 80n * ONE_UNIT,
    maxOpenOrders: 1,
    requireVerifiedSales: true,
    reserveBps: 0,
    spentToday: 0n,
    dayIndex: caracasDayIndex(FIXTURE_NOW_SECS),
    openOrders: 0,
    active: true,
    revoked: false,
    revokedBy: 0,
  };
}

export interface FixtureOptions {
  /** Simulate the global kill switch (`MarketConfig.agents_paused`). */
  paused?: boolean;
  /** Unix seconds to evaluate the fixtures at. */
  nowSecs?: number;
}

/** The whole demo market as pure data. Same input, same output, always. */
export function buildFixtureMarket(options: FixtureOptions = {}): MarketSnapshot {
  const nowSecs = options.nowSecs ?? FIXTURE_NOW_SECS;

  const lines: Record<string, LineContext> = {
    [lineKey(POLICY_CARMEN, 0)]: {
      line: carmenPolicy().lines[0]!,
      listing: listingCases(),
      inventory: inventoryCases(),
      supplier: aurora(),
    },
    [lineKey(POLICY_YUSMARY, 0)]: {
      line: yusmaryPolicy().lines[0]!,
      listing: listingCakeBoxes(),
      inventory: inventoryCakeBoxes(),
      supplier: empaques(),
    },
  };

  return {
    nowSecs,
    config: fixtureConfig({ paused: options.paused }),
    borrowers: { [CARMEN]: carmen(), [YUSMARY]: yusmary() },
    policies: { [POLICY_CARMEN]: carmenPolicy(), [POLICY_YUSMARY]: yusmaryPolicy() },
    lines,
    reserves: {
      [CARMEN]: 80n * ONE_UNIT,
      [YUSMARY]: 40n * ONE_UNIT,
    },
  };
}
