/**
 * Fiapact — seed test data (SKELETON).
 *
 * Produces FAKE fixtures for the demo: one fictional merchant ("Carmen" is a
 * pilot persona, not a real store), one fictional supplier, one Pact, and a
 * handful of sales across both rails.
 *
 * DEVNET ONLY. Test data only. No real money, no real business, no real person.
 * This stub writes nothing and talks to no network.
 *
 * TODO(impl): wire to the local DB and to @fiapact/sdk. Every fixture address
 * must be a devnet address generated at run time from a local throwaway keypair
 * that is git-ignored — never a hardcoded key, never a committed keypair.
 */

export interface SeedPact {
  pactId: number;
  merchantLabel: string;
  supplierLabel: string;
  /** Placeholder hash: 32 bytes of test data, not a real document digest. */
  invoiceHashHex: string;
  amountUsdc: string;
  termDays: number;
  discountBps: number;
  repayBps: number;
  level: number;
  grade: "A" | "B" | "C" | "D";
}

export interface SeedSale {
  pactId: number;
  nonce: number;
  amountUsdc: string;
  method: "solanaPay" | "pagoMovil" | "cash";
  /** Caracas business date, yyyymmdd. */
  closeDate: number;
}

/** Fake fixtures. Amounts are devnet test tokens with zero value. */
export const SEED_PACTS: SeedPact[] = [
  {
    pactId: 123,
    merchantLabel: "pilot-merchant-01", // fictional pilot persona
    supplierLabel: "pilot-supplier-01", // fictional
    invoiceHashHex: "07".repeat(32), // test data, not a real invoice digest
    amountUsdc: "100.00",
    termDays: 30,
    discountBps: 400, // 4% — the example terms used in proposal v3
    repayBps: 800, // 8% of each sale — PLACEHOLDER, confirm before the demo
    level: 1,
    grade: "A",
  },
];

export const SEED_SALES: SeedSale[] = [
  { pactId: 123, nonce: 1, amountUsdc: "5.00", method: "solanaPay", closeDate: 20261127 },
  { pactId: 123, nonce: 2, amountUsdc: "3.50", method: "solanaPay", closeDate: 20261127 },
  { pactId: 123, nonce: 3, amountUsdc: "2.00", method: "pagoMovil", closeDate: 20261127 },
  { pactId: 123, nonce: 4, amountUsdc: "1.75", method: "cash", closeDate: 20261127 },
];

/**
 * Seed the fixtures.
 *
 * TODO(impl): implement, behind a `--confirm-devnet` flag, with a check that
 * the RPC URL contains "devnet" before writing anything.
 */
export async function seed(): Promise<never> {
  throw new Error(
    "fiapact: seed-test-data is a stub. Nothing was written. " +
      "Implementation needs Rafael's GO (devnet only).",
  );
}

// Guard so an accidental `ts-node seed-test-data.ts` cannot run anything.
if (require.main === module) {
  console.log("Fiapact seed stub: no data written. See the TODO in this file.");
  console.log(`Fixtures prepared: ${SEED_PACTS.length} Pact(s), ${SEED_SALES.length} sale(s).`);
}
