import { NextResponse } from "next/server";
import {
  executeLiveDevnetStep,
  type DevnetStepId,
} from "../../../../lib/devnet/server-executor";

export const dynamic = "force-dynamic";

const ALLOWED_STEPS = new Set<DevnetStepId>([
  "create-and-order",
  "confirm-terms",
  "fund-and-escrow",
  "mark-shipped",
  "confirm-delivery",
  "daily-close",
  "repay-split",
  "evaluate-pact",
]);

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      step?: string;
      pactId?: number;
      poIndex?: number;
      qty?: number;
      unitPriceUsd?: number;
      productName?: string;
      sku?: string;
      termDays?: number;
      repayBps?: number;
      saleUsd?: number;
      quotePdfHashHex?: string;
      quoteFileName?: string;
    };
    const step = body.step as DevnetStepId | undefined;
    if (!step || !ALLOWED_STEPS.has(step)) {
      return NextResponse.json(
        { ok: false, error: `Paso Devnet no válido: ${String(body.step ?? "")}` },
        { status: 400 },
      );
    }
    const result = await executeLiveDevnetStep({
      step,
      pactId: typeof body.pactId === "number" ? body.pactId : undefined,
      poIndex: typeof body.poIndex === "number" ? body.poIndex : undefined,
      qty: typeof body.qty === "number" ? body.qty : undefined,
      unitPriceUsd: typeof body.unitPriceUsd === "number" ? body.unitPriceUsd : undefined,
      productName: typeof body.productName === "string" ? body.productName : undefined,
      sku: typeof body.sku === "string" ? body.sku : undefined,
      termDays: typeof body.termDays === "number" ? body.termDays : undefined,
      repayBps: typeof body.repayBps === "number" ? body.repayBps : undefined,
      saleUsd: typeof body.saleUsd === "number" ? body.saleUsd : undefined,
      quotePdfHashHex: typeof body.quotePdfHashHex === "string" ? body.quotePdfHashHex : undefined,
      quoteFileName: typeof body.quoteFileName === "string" ? body.quoteFileName : undefined,
    });
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
