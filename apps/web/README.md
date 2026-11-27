# Funder panel — `apps/web`

Next.js-style skeleton. **Nothing here runs yet.** No `npm install` was executed
for this pack and no dependency version was invented: every `"TODO_PIN_BEFORE_INSTALL"`
must be replaced with a real pinned version the day the team installs.

## What this app is

The verified funder's side of Fiapact:

- **Email login, no wallet.** The funder signs in with an email link (Pollar in
  the pilot). No seed phrase, no browser extension, no "connect wallet" screen.
- **Pact marketplace.** Named Pacts only: merchant profile, level, score,
  supplier, amount, term, discount, and the published repayment share.
- **Pact detail.** Live state of that one Pact: funded, disbursed to the
  supplier, repaid so far, outstanding. Every movement is tied to a signature.
- **Portfolio.** What this funder has funded, what came back, what is pending.

## Routes (stubs)

| Route | File | State |
| --- | --- | --- |
| `/` | `app/page.tsx` | landing + link to login |
| `/login` | `app/login/page.tsx` | email field stub, no auth yet |
| `/marketplace` | `app/marketplace/page.tsx` | Pact list stub, fake data |
| `/pact/[pactId]` | `app/pact/[pactId]/page.tsx` | detail stub, no chain read |
| `/portfolio` | `app/portfolio/page.tsx` | holdings stub |

## Hard rules that apply to this app

- **Devnet only.** No mainnet RPC, no mainnet mint in any config or default.
- **No secrets in the client.** Only public keys may appear in a bundle. API keys
  live server-side and are never prefixed `NEXT_PUBLIC_`.
- The funder sees **one named Pact at a time**. There is no anonymous pool, no
  "invest in the pot", no yield figure. That language is deliberately absent.
- A second demo funder may appear **on screen** only (proposal v3 §3.9). The
  program keeps 1 funder ↔ 1 Pact.

## TODOs before this becomes real

- [ ] Pin Next/React versions and install (`npm install` needs GO; skipped here).
- [ ] Wire `@fiapact/sdk` reads against devnet and the program ID from `.env`.
- [ ] Build the email-login exchange (Pollar) with a server-side session.
- [ ] Add the sanctions/PEP result to the onboarding gate, not to the UI copy.
- [ ] Add an "audit" view that reads program events by signature.
