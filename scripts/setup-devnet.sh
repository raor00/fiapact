#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# Fiapact — devnet setup instructions.
#
# THIS SCRIPT RUNS NOTHING. It only prints the manual steps, so that nobody
# triggers a keypair, an airdrop or a deploy by accident.
#
# Rule 6 of the pack: no `anchor deploy`, no `solana airdrop`, no
# `solana-keygen new`, no global installs until Rafael gives explicit GO.
# Rule 1: devnet only. Never mainnet-beta, never a mainnet mint.
# ---------------------------------------------------------------------------
set -euo pipefail

cat <<'STEPS'
Fiapact — devnet setup (manual steps)
=====================================

Nothing below has been executed. Each line needs Rafael's GO first.

0) Check the toolchain you already have
   anchor --version
   solana --version
   node --version
   (If something is missing, ask before installing. No global installs yet.)

1) LOCAL keypair — only with GO, and it never leaves your machine
   solana-keygen new --outfile ~/.config/solana/fiapact-devnet.json
   # The file is git-ignored. Do not paste its contents anywhere. Do not
   # commit it. Do not share it in a chat, a screenshot or a DM.

2) Point the CLI at devnet (never mainnet-beta)
   solana config set --url devnet
   solana config get

3) Airdrop test SOL — devnet only, test tokens only
   solana airdrop 2
   (Rate-limited. If it fails, wait; do not switch networks to "make it work".)

4) Build and test
   anchor build
   anchor test            # LiteSVM harness per proposal v3 §5

5) Deploy to devnet — needs explicit GO, and check the VPS/build lock first
   anchor deploy --provider.cluster devnet
   anchor keys list
   # Then paste the REAL program ID into BOTH:
   #   Anchor.toml            [programs.devnet] fiapact = "..."
   #   programs/fiapact/src/lib.rs   declare_id!("...");

6) Devnet USDC for the demo (test tokens, zero value)
   Circle faucet: https://faucet.circle.com/?chain=SOL
   The devnet USDC mint is public and documented in docs/architecture.md.
   Never put a mint address for any mainnet asset in this repository.

7) Environment
   cp .env.example .env
   # Fill locally. .env is git-ignored. Never commit a filled .env.

Reminders
---------
- Solana devnet only. No mainnet RPC, no mainnet mint, no real money.
- One compile at a time on the shared VPS: check for a running build first.
- No git remote, no push, no submission without a separate GO.
STEPS
