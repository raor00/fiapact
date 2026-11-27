/**
 * Fiapact SDK — Solana Pay helpers (SKELETON).
 *
 * The QR in the merchant POS is a Solana Pay *transaction request*: the wallet
 * asks our endpoint for a transaction, we build it with `repay_split` inside,
 * and the customer signs. The split happens in the same transaction as the
 * payment. There is no "later" step, and that is the product claim.
 *
 * Spec: https://github.com/solana-foundation/solana-pay
 *
 * TODO(impl): sign the transaction server-side with the POS authority, set the
 * latest blockhash, and return `{ transaction, message }` in the documented
 * shape. Money-moving code needs tests before it merges.
 */

import { PublicKey } from "@solana/web3.js";

/** Transaction-request URL the QR encodes: `solana:<url>` per the spec. */
export interface TransactionRequest {
  /** Endpoint the wallet calls to receive an unsigned transaction. */
  url: string;
  /** Optional label shown in the wallet. */
  label?: string;
  /** Optional message shown in the wallet. Keep it plain and honest. */
  message?: string;
}

export interface RepayQrInput {
  /** Merchant POS base URL, e.g. https://pos.example.test */
  posBaseUrl: string;
  /** The Pact this sale repays. */
  pact: PublicKey;
  /** Sale amount in USDC base units. */
  amount: bigint;
  /** Unique per Pact; burning a nonce prevents replaying the same sale. */
  nonce: bigint;
}

/**
 * Build the `solana:` URI the POS renders as a QR.
 * TODO(impl): real endpoint path + signed request, then a QR encoder.
 */
export function buildRepayQrUri(input: RepayQrInput): string {
  const params = new URLSearchParams({
    pact: input.pact.toBase58(),
    amount: input.amount.toString(),
    nonce: input.nonce.toString(),
  });
  // TODO(impl): point at the real transaction-request endpoint.
  const url = `${input.posBaseUrl}/api/solana-pay/repay?${params.toString()}`;
  return `solana:${encodeURIComponent(url)}`;
}

/**
 * Resolve a transaction request into an unsigned transaction.
 * TODO(impl): server side only — this is where keys would live, so it must
 * never run in a browser bundle.
 */
export async function resolveTransactionRequest(
  _request: TransactionRequest,
): Promise<never> {
  throw new Error("fiapact: solana pay transaction request not implemented yet");
}

/** Parse a `solana:` URI back into its parts (used by tests and the POS). */
export function parseSolanaPayUri(uri: string): { url: string } {
  if (!uri.startsWith("solana:")) {
    throw new Error("not a solana pay uri");
  }
  return { url: decodeURIComponent(uri.slice("solana:".length)) };
}
