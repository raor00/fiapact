import { NextResponse } from "next/server";
import { fetchLiveDevnetSnapshot } from "../../../../lib/devnet/server-executor";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snapshot = await fetchLiveDevnetSnapshot();
    return NextResponse.json(snapshot, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
