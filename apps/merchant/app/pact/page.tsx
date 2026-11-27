/**
 * Merchant Pact status — stub.
 *
 * Merchant-facing copy must stay plain: "Pact #123 · level 1 · grade A ·
 * funded · paid to the supplier · 40% collected". No addresses, no explorer
 * links, no "transaction", no "wallet".
 *
 * TODO(merchant): read the Pact + Score through @fiapact/sdk, map states to
 * plain Spanish notices, add the voice/WhatsApp notice triggers.
 */
export default function MerchantPactPage() {
  return (
    <main>
      <h1>Your Pact (skeleton)</h1>
      <p>Pact #TBD · level 1 · grade A</p>
      <ul>
        <li>Funded: TODO</li>
        <li>Paid to the supplier: TODO</li>
        <li>Collected so far: TODO</li>
        <li>Pending close: TODO</li>
      </ul>
      {/* TODO(merchant): never render a wallet address on this screen. */}
    </main>
  );
}
