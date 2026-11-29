import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { fundUserDevnetWallet } from "../../../../lib/devnet/server-executor";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { wallet?: string; role?: "borrower" | "funder" };
    const wallet = body.wallet?.trim() ?? "";
    if (!wallet) {
      return NextResponse.json({ ok: false, error: "Falta la dirección Solana Devnet." }, { status: 400 });
    }
    // Validate base58 pubkey strictly
    new PublicKey(wallet);
    const role = body.role === "funder" ? "funder" : "borrower";
    const result = await fundUserDevnetWallet(wallet, role);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
