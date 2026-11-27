/**
 * Merchant onboarding — stub.
 *
 * Steps (docs/onboarding-merchant.md): phone sign-up -> KYB -> POS connect ->
 * level 1 with a small demo cap -> QR + voice/WhatsApp notices.
 *
 * TODO(merchant): phone OTP, KYB document upload (server-side only, hashed,
 * never on chain), POS connection, then create_pact.
 */
export default function MerchantOnboardingPage() {
  return (
    <main>
      <h1>Set up your shop (skeleton)</h1>
      <ol>
        <li>Phone number (TODO: OTP)</li>
        {/* TODO(merchant): KYB behind the scenes; on chain only a hash, never the documents. */}
        <li>Business check (TODO: upload a photo of your registration)</li>
        <li>Connect your POS (TODO)</li>
        <li>Level 1 unlocked with a small demo cap (TODO: design value, not regulatory)</li>
      </ol>
      <p>Piloto de demostración. Datos de prueba.</p>
    </main>
  );
}
