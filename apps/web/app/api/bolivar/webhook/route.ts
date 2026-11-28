/**
 * POST /api/bolivar/webhook — the provider's outcome delivery (spec 014 §3).
 *
 * The signed webhook is the source of truth of the settlement: the payout response
 * is not. Verification happens on the **raw** body, before any parse, exactly as
 * the provider documents — "si parseas el JSON y lo reserializas para calcular el
 * HMAC, el hash no va a coincidir"
 * (<https://bolivarconnect.com/docs/referencia/webhooks/>).
 *
 * `BOLIVAR_CONNECT_WEBHOOK_SECRET` is server-only. Without it every delivery is
 * rejected with 401 instead of trusted, which is the correct failure for a
 * receiver that cannot verify what it just received.
 */

import { NextResponse } from "next/server";
import { getBolivarConfig } from "../../../../lib/rails/bolivar/config";
import { handleWebhookDelivery } from "../../../../lib/rails/bolivar/http";
import { createFileIntentStore } from "../../../../lib/rails/bolivar/store";
import type { BolivarIntentStore } from "../../../../lib/rails/bolivar/intents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

let store: BolivarIntentStore | null = null;

function intentStore(): BolivarIntentStore {
  if (store === null) store = createFileIntentStore();
  return store;
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  const result = await handleWebhookDelivery(
    {
      rawBody,
      headers: {
        "x-signature": request.headers.get("x-signature"),
        "x-timestamp": request.headers.get("x-timestamp"),
        "x-event-type": request.headers.get("x-event-type"),
        "x-event-id": request.headers.get("x-event-id"),
        "x-delivery-attempt": request.headers.get("x-delivery-attempt"),
      },
    },
    { config: getBolivarConfig(), store: intentStore() },
  );
  return NextResponse.json(result.body, { status: result.status });
}
