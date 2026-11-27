/**
 * Public audit page — stub (spec 002 §7.5).
 *
 * TODO(web): list the program's signatures with getSignaturesForAddress
 * (devnet only), decode the Anchor events from each transaction's logs, and
 * render one row per event: time (America/Caracas), event name, Pact, borrower
 * PDA, amounts, and a link to
 * https://explorer.solana.com/tx/<signature>?cluster=devnet
 * TODO(web): filter by Pact or by borrower PDA. No PII is ever shown, because
 * no PII exists on chain.
 */
export default function AuditPage() {
  return (
    <main>
      <h1>Public audit (skeleton)</h1>
      <p>TODO: every on-chain event of the Fiapact program, with an explorer link.</p>
      <p>Devnet only. Test data only.</p>
    </main>
  );
}
