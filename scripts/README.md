# Scripts

Helper scripts for the **devnet** pilot. Read this before running anything.

## What is here

| Script | What it does | Network | Safe to run now? |
| --- | --- | --- | --- |
| `setup-devnet.sh` | Prints the manual devnet setup steps. Runs nothing. | none | Yes — it only echoes text |
| `seed-test-data.ts` | Creates fake Pact / sales fixtures for the demo | writes to a local DB or devnet, **not** yet wired | No — stub, throws |
| `seed-restock-demo.ts` | Prints the supplier-catalog + restock-agent fixture market and one dry-run pass (Carmen and Yusmary). `--on-chain` is refused. | none | Yes — it writes nothing, reads no key |

`seed-restock-demo.ts` imports the fixtures and the offline ports from
`services/restock-agent`, so the numbers on screen are the same ones the unit
tests assert. It creates no account, builds no transaction and contacts no
cluster.

## What is deliberately absent

No script in this repository creates a keypair, requests an airdrop, deploys a
program, publishes a package or installs a global tool. Those actions need
Rafael's explicit GO, and `setup-devnet.sh` will only describe them.

## Hard rules

1. **Devnet only.** A script that points at mainnet is a defect, not a shortcut.
2. **No secrets on disk.** Keypair files are git-ignored; `.env` is git-ignored.
   Nothing is ever printed, logged or committed.
3. **Test data only.** Every amount is a test token with zero value, and every
   merchant is fictional. "Carmen" is a pilot persona, not a real store.
