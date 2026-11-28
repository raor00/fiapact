/**
 * GET /api/dynamic/events?since=<unixSeconds>
 *
 * The client-side poller of spec 009 §3 D1 asks this route, never the cluster:
 * `lib/chain/live/rpc.ts` keeps every RPC call server-side, and the audit ledger
 * already knows how to turn signatures into decoded events with the committed
 * SDK. The route only forwards facts that were decoded, and answers 200 with an
 * empty list when the validator is not running — a stopped validator must look
 * like silence, not like an error banner.
 *
 * Fixture mode answers an empty list: fixture feedback never claims to be chain.
 */

import { NextResponse } from "next/server";
import { getChainAdapter } from "../../../../lib/chain/adapter";
import { getConfig } from "../../../../lib/chain/cluster";

export const dynamic = "force-dynamic";

const MAX_EVENTS = 20;

export async function GET(request: Request) {
  const config = getConfig();
  if (config.mode !== "live") {
    return NextResponse.json({ mode: config.mode, events: [] as unknown[] });
  }

  const url = new URL(request.url);
  const rawSince = Number(url.searchParams.get("since") ?? "0");
  const since = Number.isFinite(rawSince) && rawSince > 0 ? rawSince : 0;

  try {
    const events = await getChainAdapter().getAuditEvents();
    const fresh = events
      .filter((event) => event.atUnix > since)
      .sort((a, b) => a.atUnix - b.atUnix)
      .slice(-MAX_EVENTS)
      .map((event) => ({
        id: event.id,
        name: event.event,
        atUnix: event.atUnix,
        amountBaseUnits: event.amountBaseUnits,
        pactRef: event.pactRef,
        poRef: event.poRef,
        origin: event.origin,
        signatureRef: event.signatureRef,
      }));
    return NextResponse.json({ mode: config.mode, events: fresh });
  } catch (cause) {
    return NextResponse.json({
      mode: config.mode,
      events: [] as unknown[],
      unavailable: cause instanceof Error ? cause.message : String(cause),
    });
  }
}
