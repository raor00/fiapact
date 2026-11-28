/**
 * POST /api/bolivar/payout — one action of the bolívar payout lane (spec 014 §3).
 *
 * Thin on purpose: the decisions and the copy live in
 * `lib/rails/bolivar/{flow,http}.ts`, so this file only builds the store, reads the
 * body as text and forwards the typed answer. The route is server-only and
 * `force-dynamic`: a cached POST would hand a supplier someone else's payout.
 *
 * The API key is read by `getBolivarConfig()` from the server environment
 * (`BOLIVAR_CONNECT_API_KEY` in `apps/web/.env.local`, git-ignored). It is never a
 * `NEXT_PUBLIC_*` variable and it never enters a response.
 *
 * Trust boundary (refutation B-05): the body carries an action and an order
 * reference. The order's state, the released amount and the supplier's eligibility
 * are read here, server-side, from the chain adapter; the destination is the
 * provider's documented fictional sandbox beneficiary. A forged POST cannot claim
 * an amount or a "Released" state.
 */

import { NextResponse } from "next/server";
import { getChainAdapter } from "../../../../lib/chain/adapter";
import { getBolivarConfig } from "../../../../lib/rails/bolivar/config";
import { handlePayoutRequest } from "../../../../lib/rails/bolivar/http";
import { createChainOrderLookup } from "../../../../lib/rails/bolivar/order-verification";
import { createFileIntentStore } from "../../../../lib/rails/bolivar/store";
import type { BolivarIntentStore } from "../../../../lib/rails/bolivar/intents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

let store: BolivarIntentStore | null = null;

/** One store per process, backed by the demo JSON file under the OS temp dir. */
function intentStore(): BolivarIntentStore {
  if (store === null) store = createFileIntentStore();
  return store;
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  const result = await handlePayoutRequest(rawBody, {
    config: getBolivarConfig(),
    store: intentStore(),
    // The order's state, its released amount and the supplier's KYB all come from
    // the adapter the rest of the app reads. The request body supplies neither.
    orderLookup: createChainOrderLookup(getChainAdapter()),
  });
  return NextResponse.json(result.body, { status: result.status });
}
