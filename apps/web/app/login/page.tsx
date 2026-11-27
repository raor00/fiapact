/**
 * Funder email login — stub.
 *
 * Product rule: the funder signs in with an email link and NEVER sees a wallet,
 * a seed phrase or "connect wallet". The wallet, if any, is created server-side
 * and stays invisible to this user.
 *
 * TODO(web): Pollar email-link exchange, server-side session, redirect to
 * /marketplace. Do not render any key material here, ever.
 */
export default function LoginPage() {
  return (
    <main>
      <h1>Funder sign-in</h1>
      {/* TODO(web): real form + POST to /api/auth/email */}
      <form>
        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" placeholder="you@example.com" />
        <button type="submit" disabled>
          Send me a link (TODO)
        </button>
      </form>
      <p>Skeleton: no authentication is wired yet.</p>
    </main>
  );
}
