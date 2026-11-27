/**
 * Checkout — stubs for both rails.
 *
 * RAIL A (QR): build a Solana Pay transaction request whose transaction contains
 * `repay_split`. The customer pays devnet USDC, the split happens in the same
 * transaction. See packages/sdk/src/solana-pay.ts.
 *
 * RAIL B (Pago Movil / cash): record the sale locally with a unique receipt and
 * a pending_settlement equal to this sale's repayment share. No USDC moves now.
 *
 * TODO(merchant): amount pad, method switch, nonce management, receipt print.
 */
export default function CheckoutPage() {
  return (
    <main>
      <h1>Charge a sale (skeleton)</h1>
      <section>
        <h2>QR (Solana Pay)</h2>
        <p>TODO: render the QR from the transaction request built by the SDK.</p>
      </section>
      <section>
        <h2>Pago Movil / cash</h2>
        <p>TODO: record the sale, reserve a nonce, add to today's pending total.</p>
      </section>
      <p>Test tokens only. Amounts here are not money.</p>
    </main>
  );
}
