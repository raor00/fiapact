/**
 * Pact marketplace — stub.
 *
 * Product rule: named Pacts only. No anonymous pool, no "invest", no yield.
 * The funder sees a merchant profile, a level, a score, a supplier, an amount,
 * a term and a published repayment share, for ONE Pact.
 *
 * TODO(web): read listed Pacts from @fiapact/sdk (devnet), render the cards,
 * link each card to /pact/[pactId].
 */

type PactCard = {
  pactId: string;
  merchantLabel: string; // pseudonymous label on chain; no PII
  level: number;
  grade: string;
  amountUsdc: string;
  termDays: number;
  discountBps: number;
  repayBps: number;
  state: string;
};

// Fake demo data. Amounts are devnet test tokens, not money.
const STUB_PACTS: PactCard[] = [
  {
    pactId: "TBD-after-deploy",
    merchantLabel: "pilot-merchant-01", // fictional pilot persona ("Carmen")
    level: 1,
    grade: "A",
    amountUsdc: "100.00",
    termDays: 30,
    discountBps: 400,
    repayBps: 800,
    state: "Listed",
  },
];

export default function MarketplacePage() {
  return (
    <main>
      <h1>Pact marketplace (skeleton)</h1>
      <p>Devnet only. Test data only. Nothing here is a real offer or a return.</p>
      <ul>
        {STUB_PACTS.map((pact) => (
          <li key={pact.pactId}>
            {pact.merchantLabel} · level {pact.level} · grade {pact.grade} ·{" "}
            {pact.amountUsdc} test USDC · {pact.termDays} days · repay{" "}
            {pact.repayBps / 100}% of each sale · {pact.state}
          </li>
        ))}
      </ul>
      {/* TODO(web): link each card to /pact/[pactId] */}
    </main>
  );
}
