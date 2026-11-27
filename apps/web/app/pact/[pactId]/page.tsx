/**
 * Pact detail — stub.
 *
 * Product rule: this screen is the proof the funder looks at.
 *   - who the supplier is and THAT the escrow was released to the supplier;
 *   - how much came back per sale, with the transaction signature;
 *   - what is still outstanding, and whether a daily close is pending.
 *
 * TODO(web): fetch the Pact + PactEscrow + Score accounts from devnet, then the
 * events filtered by Pact address. Link every movement to the devnet explorer.
 */

type PactDetailPageProps = {
  params: { pactId: string };
};

export default function PactDetailPage({ params }: PactDetailPageProps) {
  return (
    <main>
      <h1>Pact #{params.pactId} (skeleton)</h1>
      <section>
        <h2>Terms</h2>
        <p>Level, grade, amount, term, discount and repayment share: TODO.</p>
      </section>
      <section>
        <h2>Disbursement</h2>
        <p>TODO: show the escrow → supplier transfer signature. Never a merchant payout.</p>
      </section>
      <section>
        <h2>Repayments</h2>
        <p>TODO: list SaleSplit events, outstanding amount, pending daily close.</p>
      </section>
      <section>
        <h2>Fund this Pact</h2>
        <p>TODO: fund_pact via the SDK, after KYC/AML is verified server-side.</p>
      </section>
    </main>
  );
}
