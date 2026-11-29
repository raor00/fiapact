/**
 * Server-side Solana Devnet execution engine for Fiapact.
 *
 * Security & network invariants:
 *  - DEVNET / LOCALNET ONLY. Any RPC URL mentioning `mainnet` is unconditionally rejected.
 *  - Keypairs are NEVER committed or returned to clients; they are loaded exclusively from
 *    local devnet paths outside the repository (or server-only env vars) when running
 *    server-assisted demo/faucet operations.
 *  - Every returned signature is a real, confirmed transaction on Solana Devnet.
 */

import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  type TransactionInstruction,
} from "@solana/web3.js";
import {
  getAssociatedTokenAddressSync,
  getOrCreateAssociatedTokenAccount,
  mintTo,
} from "@solana/spl-token";
import {
  caracasBusinessDate,
  confirmDelivery,
  confirmTerms,
  createListing,
  createOrder,
  createPact,
  dailyClose,
  dailyClosePda,
  decodeListing,
  decodeSupplierProfile,
  escrowOrder,
  evaluatePact,
  fetchConfig,
  fetchDailyClose,
  fetchFunderProfile,
  fetchMerchantProfile,
  fetchPactByAddress,
  fetchPactEscrow,
  fetchPurchaseOrderByAddress,
  fundPact,
  listingPda,
  markShipped,
  pactPda,
  purchaseOrderPda,
  recordOffchainSale,
  registerFunder,
  registerMerchant,
  repaySplit,
  supplierProfilePda,
  type ReaderContext,
} from "@fiapact/sdk";

export const DEFAULT_DEVNET_RPC = "https://api.devnet.solana.com";
export const DEFAULT_PROGRAM_ID = "2mNnRw6uqzn9fvJMkUAVoUgpzEiKpork9EM6zzBnHD3G";
export const DEFAULT_USDC_MINT = "69yTtRFPzaYSKza53J65FP4nwUy9x6nrj1NM5tWFhvdH";

export type DevnetStepId =
  | "create-and-order"
  | "confirm-terms"
  | "fund-and-escrow"
  | "mark-shipped"
  | "confirm-delivery"
  | "daily-close"
  | "repay-split"
  | "evaluate-pact";

export type DevnetExecutionResult = {
  ok: true;
  step: DevnetStepId;
  signature: string;
  explorerUrl: string;
  slot: number;
  pactId: number;
  poIndex: number;
  pactAddress: string;
  orderAddress: string;
  listingAddress?: string;
  totalUsd?: number;
  quoteHashHex?: string;
  summary: string;
  instructions: string[];
};

export function assertDevnetRpc(rpcUrl: string): string {
  const clean = rpcUrl.trim() || DEFAULT_DEVNET_RPC;
  if (/mainnet/i.test(clean)) {
    throw new Error("Mainnet RPC is forbidden. Fiapact runs strictly on Solana Devnet.");
  }
  return clean;
}

export function getDevnetConfig() {
  const rpcUrl = assertDevnetRpc(
    process.env.SOLANA_RPC_URL ?? process.env.NEXT_PUBLIC_SOLANA_RPC_URL ?? DEFAULT_DEVNET_RPC,
  );
  const programId = new PublicKey(
    process.env.FIAPACT_PROGRAM_ID ??
      process.env.NEXT_PUBLIC_FIAPACT_PROGRAM_ID ??
      DEFAULT_PROGRAM_ID,
  );
  const usdcMint = new PublicKey(
    process.env.USDC_MINT_DEVNET ?? process.env.NEXT_PUBLIC_USDC_MINT ?? DEFAULT_USDC_MINT,
  );
  const connection = new Connection(rpcUrl, "confirmed");
  const reader: ReaderContext = {
    connection: connection as unknown as ReaderContext["connection"],
    programId,
  };
  return { rpcUrl, programId, usdcMint, connection, reader };
}

export function explorerTxUrl(signature: string): string {
  return `https://explorer.solana.com/tx/${signature}?cluster=devnet`;
}

export function explorerAccountUrl(address: string): string {
  return `https://explorer.solana.com/address/${address}?cluster=devnet`;
}

function loadKeypairFromEnvOrPath(envKey: string, defaultFilename: string): Keypair | null {
  const rawJson = process.env[envKey]?.trim();
  if (rawJson) {
    if (rawJson.startsWith("[")) {
      return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(rawJson) as number[]));
    }
    if (existsSync(rawJson)) {
      const bytes = JSON.parse(readFileSync(rawJson, "utf8")) as number[];
      return Keypair.fromSecretKey(Uint8Array.from(bytes));
    }
  }
  const localPath = join(homedir(), ".config", "solana", defaultFilename);
  if (existsSync(localPath)) {
    const bytes = JSON.parse(readFileSync(localPath, "utf8")) as number[];
    return Keypair.fromSecretKey(Uint8Array.from(bytes));
  }
  return null;
}

export function loadDevnetPersonas() {
  const officer = loadKeypairFromEnvOrPath("FIAPACT_DEVNET_OFFICER_KEYPAIR", "id.json");
  const carmen = loadKeypairFromEnvOrPath("FIAPACT_DEVNET_CARMEN_KEYPAIR", "fiapact-carmen.json");
  const aurora = loadKeypairFromEnvOrPath("FIAPACT_DEVNET_AURORA_KEYPAIR", "fiapact-aurora.json");
  const luis = loadKeypairFromEnvOrPath("FIAPACT_DEVNET_LUIS_KEYPAIR", "fiapact-luis.json");
  return {
    officer,
    carmen,
    aurora,
    luis,
    ready: Boolean(officer && carmen && aurora && luis),
  };
}

function sha256Bytes(text: string): Uint8Array {
  return Uint8Array.from(createHash("sha256").update(text).digest());
}

function encodeSku16(code: string): Uint8Array {
  const bytes = new Uint8Array(16);
  const encoded = new TextEncoder().encode(code.slice(0, 16));
  bytes.set(encoded, 0);
  return bytes;
}

async function resolveActiveAuroraListing(
  connection: Connection,
  programId: PublicKey,
  aurora: Keypair,
  minQty: number,
  autoCreate: boolean,
) {
  const supplierPda = supplierProfilePda(programId, aurora.publicKey)[0];
  const supplierRaw = await connection.getAccountInfo(supplierPda, "confirmed");
  if (!supplierRaw) throw new Error("Aurora SupplierProfile missing on Devnet.");
  const supplier = decodeSupplierProfile(supplierRaw.data);
  const count = Math.max(1, supplier.listingCount);

  let latest: { address: PublicKey; decoded: ReturnType<typeof decodeListing> } | null = null;
  for (let idx = count - 1; idx >= 0; idx -= 1) {
    const addr = listingPda(programId, aurora.publicKey, idx)[0];
    const raw = await connection.getAccountInfo(addr, "confirmed");
    if (!raw) continue;
    const decoded = decodeListing(raw.data);
    if (!latest) latest = { address: addr, decoded };
    if (decoded.active && decoded.qtyAvailable >= minQty) {
      return { supplier, listingAddress: addr, listing: decoded };
    }
  }

  if (autoCreate) {
    const nextIdx = supplier.listingCount;
    const ix = await createListing(
      { programId },
      {
        supplierOwner: aurora.publicKey,
        listingIndex: nextIdx,
        skuCode: encodeSku16("FRS-IP13-SIL"),
        titleHash: sha256Bytes("Forro de silicona para iPhone 13 - Lote Devnet"),
        unit: "unit",
        unitPrice: 2_000_000n,
        qtyAvailable: 1000,
        minOrderQty: 1,
        leadTimeHours: 24,
      },
    );
    await sendAndConfirm(connection, [ix], [aurora]);
    const addr = listingPda(programId, aurora.publicKey, nextIdx)[0];
    const raw = await connection.getAccountInfo(addr, "confirmed");
    if (!raw) throw new Error("New listing could not be read back from Devnet.");
    return { supplier, listingAddress: addr, listing: decodeListing(raw.data) };
  }

  if (!latest) throw new Error("No Aurora listing found on Devnet.");
  return { supplier, listingAddress: latest.address, listing: latest.decoded };
}

/** Canonical 48-byte preimage matching programs/fiapact order_lines_hash. */
function orderLinesHash(
  listing: PublicKey,
  listingVersion: number,
  qty: number,
  unitPrice: bigint,
): Uint8Array {
  const buf = Buffer.alloc(48);
  Buffer.from(listing.toBytes()).copy(buf, 0);
  buf.writeUInt32LE(listingVersion, 32);
  buf.writeUInt32LE(qty, 36);
  buf.writeBigUInt64LE(unitPrice, 40);
  return Uint8Array.from(createHash("sha256").update(buf).digest());
}

async function sendAndConfirm(
  connection: Connection,
  instructions: TransactionInstruction[],
  signers: Keypair[],
): Promise<{ signature: string; slot: number }> {
  const tx = new Transaction();
  for (const ix of instructions) tx.add(ix);
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
  tx.recentBlockhash = blockhash;
  tx.feePayer = signers[0].publicKey;
  tx.sign(...signers);
  const signature = await connection.sendRawTransaction(tx.serialize(), {
    skipPreflight: false,
    preflightCommitment: "confirmed",
  });
  const conf = await connection.confirmTransaction(
    { signature, blockhash, lastValidBlockHeight },
    "confirmed",
  );
  if (conf.value.err) {
    throw new Error(`Devnet transaction failed: ${JSON.stringify(conf.value.err)}`);
  }
  return { signature, slot: conf.context.slot };
}

/**
 * Fund any connected user's Devnet wallet (Privy / Phantom / Local Devnet Keypair)
 * with 0.05 Devnet SOL + 500.00 test USDC so they can immediately sign & test live!
 */
export async function fundUserDevnetWallet(walletAddress: string, role: "borrower" | "funder") {
  const { connection, programId, usdcMint, reader } = getDevnetConfig();
  const personas = loadDevnetPersonas();
  const target = new PublicKey(walletAddress);
  const signatures: { label: string; signature: string; explorerUrl: string }[] = [];

  if (!personas.officer) {
    // Fallback to public Solana Devnet SOL airdrop when local officer keypair is not mounted.
    const sig = await connection.requestAirdrop(target, Math.round(0.25 * LAMPORTS_PER_SOL));
    await connection.confirmTransaction(sig, "confirmed");
    signatures.push({ label: "Airdrop 0.25 SOL (Devnet)", signature: sig, explorerUrl: explorerTxUrl(sig) });
    return {
      ok: true,
      wallet: target.toBase58(),
      solFunded: 0.25,
      usdcFunded: 0,
      registeredOnChain: false,
      signatures,
      note: "Airdrop de SOL Devnet completado. El mint de USDC de prueba requiere la autoridad local en Devnet.",
    };
  }

  const officer = personas.officer;

  // 1. Transfer 0.04 Devnet SOL if balance < 0.02 SOL (avoids Devnet public faucet rate limits!)
  const currentLamports = await connection.getBalance(target, "confirmed");
  let solFunded = 0;
  if (currentLamports < 0.02 * LAMPORTS_PER_SOL) {
    const solAmount = Math.round(0.04 * LAMPORTS_PER_SOL);
    const res = await sendAndConfirm(
      connection,
      [
        SystemProgram.transfer({
          fromPubkey: officer.publicKey,
          toPubkey: target,
          lamports: solAmount,
        }),
      ],
      [officer],
    );
    solFunded = 0.04;
    signatures.push({
      label: "0.04 SOL (gas Devnet)",
      signature: res.signature,
      explorerUrl: explorerTxUrl(res.signature),
    });
  }

  // 2. Create ATA + mint 500.00 test USDC on Devnet
  const ata = await getOrCreateAssociatedTokenAccount(
    connection,
    officer,
    usdcMint,
    target,
    false,
    "confirmed",
  );
  const mintAmount = 500_000_000n; // 500.00 USDC (6 decimals)
  const mintSig = await mintTo(
    connection,
    officer,
    usdcMint,
    ata.address,
    officer,
    mintAmount,
    [],
    { commitment: "confirmed" },
  );
  signatures.push({
    label: "500,00 USDC de prueba (Devnet)",
    signature: mintSig,
    explorerUrl: explorerTxUrl(mintSig),
  });

  // 3. Register on-chain profile if missing (officer signs compliance attestation!)
  let registeredOnChain = false;
  const nowSec = BigInt(Math.floor(Date.now() / 1000));
  const oneYearLater = nowSec + 365n * 86400n;
  if (role === "funder") {
    const existing = await fetchFunderProfile(reader, target);
    if (!existing) {
      const ix = await registerFunder(
        { programId },
        {
          attestor: officer.publicKey,
          funderOwner: target,
          kycHash: sha256Bytes(`devnet-funder-kyc:${target.toBase58()}`),
          screeningHash: sha256Bytes(`devnet-funder-aml:${target.toBase58()}`),
          tier: 1,
          sanctioned: false,
          limitPerPact: 500_000_000n,
          screenedAt: nowSec,
          expiresAt: oneYearLater,
        },
      );
      const res = await sendAndConfirm(connection, [ix], [officer]);
      registeredOnChain = true;
      signatures.push({
        label: "register_funder en Devnet",
        signature: res.signature,
        explorerUrl: explorerTxUrl(res.signature),
      });
    } else {
      registeredOnChain = true;
    }
  } else {
    const existing = await fetchMerchantProfile(reader, target);
    if (!existing) {
      const ix = await registerMerchant(
        { programId },
        {
          attestor: officer.publicKey,
          merchantOwner: target,
          kind: "merchant",
          verification: "kyb",
          incomeSource: "posHistory",
          repayMode: "percentOfIncoming",
          closePeriod: "daily",
          verificationHash: sha256Bytes(`devnet-borrower-kyb:${target.toBase58()}`),
          attestedIncome: 1_500_000_000n,
          tier: 1,
          expiresAt: oneYearLater,
        },
      );
      const res = await sendAndConfirm(connection, [ix], [officer]);
      registeredOnChain = true;
      signatures.push({
        label: "register_merchant en Devnet",
        signature: res.signature,
        explorerUrl: explorerTxUrl(res.signature),
      });
    } else {
      registeredOnChain = true;
    }
  }

  return {
    ok: true,
    wallet: target.toBase58(),
    ata: ata.address.toBase58(),
    solFunded,
    usdcFunded: 500,
    registeredOnChain,
    signatures,
  };
}

/**
 * Read live Solana Devnet state directly from our deployed Anchor program.
 */
export async function fetchLiveDevnetSnapshot() {
  const { connection, programId, usdcMint, reader, rpcUrl } = getDevnetConfig();
  const personas = loadDevnetPersonas();

  const [config, recentSigs] = await Promise.all([
    fetchConfig(reader),
    connection.getSignaturesForAddress(programId, { limit: 12 }, "confirmed"),
  ]);

  let carmenProfile = null;
  let auroraListing = null;
  let carmenAddress: string | null = null;
  let luisAddress: string | null = null;
  let auroraAddress: string | null = null;
  let latestPacts: Array<{
    pactId: number;
    address: string;
    state: string;
    amountUsd: number;
    repaidUsd: number;
    orderAddress: string | null;
    orderState: string | null;
  }> = [];

  if (personas.carmen && personas.aurora && personas.luis) {
    carmenAddress = personas.carmen.publicKey.toBase58();
    luisAddress = personas.luis.publicKey.toBase58();
    auroraAddress = personas.aurora.publicKey.toBase58();

    const [merchant, resolved] = await Promise.all([
      fetchMerchantProfile(reader, personas.carmen.publicKey),
      resolveActiveAuroraListing(connection, programId, personas.aurora, 1, false).catch(() => null),
    ]);

    if (merchant) {
      carmenProfile = {
        address: carmenAddress,
        level: merchant.level,
        limitUsd: Number(merchant.limit) / 1_000_000,
        poCount: merchant.poCount,
        onTimePayments: merchant.onTimePayments,
        confirmedDeliveries: merchant.confirmedDeliveries,
        frozen: merchant.frozen,
      };
    }

    if (resolved) {
      const decoded = resolved.listing;
      auroraListing = {
        address: resolved.listingAddress.toBase58(),
        sku: new TextDecoder().decode(decoded.skuCode).replace(/\0/g, "").trim() || "FRS-IP13-SIL",
        unitPriceUsd: Number(decoded.unitPrice) / 1_000_000,
        qtyAvailable: decoded.qtyAvailable,
        minOrderQty: decoded.minOrderQty,
        version: decoded.version,
      };
    }

    // Probe the most recent pact IDs seeded or created via the live playground
    const candidateIds = [1, 2];
    const poCount = merchant?.poCount ?? 0;
    for (let id = Math.max(3, poCount - 2); id <= poCount + 2; id += 1) {
      candidateIds.push(id);
    }
    const seen = new Set<number>();
    for (const pid of candidateIds) {
      if (seen.has(pid)) continue;
      seen.add(pid);
      const [pAddr] = pactPda(programId, personas.carmen.publicKey, BigInt(pid));
      const pact = await fetchPactByAddress(reader, pAddr);
      if (pact) {
        const escrow = await fetchPactEscrow(reader, pAddr);
        latestPacts.push({
          pactId: pid,
          address: pAddr.toBase58(),
          state: pact.state,
          amountUsd: Number(pact.amount) / 1_000_000,
          repaidUsd: escrow ? Number(escrow.repaid) / 1_000_000 : 0,
          orderAddress: null,
          orderState: null,
        });
      }
    }
    latestPacts = latestPacts.sort((a, b) => b.pactId - a.pactId).slice(0, 6);
  }

  return {
    cluster: "devnet",
    rpcUrl,
    programId: programId.toBase58(),
    usdcMint: usdcMint.toBase58(),
    executorReady: personas.ready,
    config: config
      ? {
          authority: config.authority,
          globalPactCapUsd: Number(config.globalPactCap) / 1_000_000,
          platformFeeBps: config.platformFeeBps,
          levelLimitsUsd: config.levelLimits.map((v) => Number(v) / 1_000_000),
        }
      : null,
    carmen: carmenProfile,
    listing: auroraListing,
    personas: {
      carmen: carmenAddress,
      luis: luisAddress,
      aurora: auroraAddress,
    },
    pacts: latestPacts,
    recentTransactions: recentSigs.map((s) => ({
      signature: s.signature,
      slot: s.slot,
      blockTime: s.blockTime ?? null,
      ok: s.err === null,
      explorerUrl: explorerTxUrl(s.signature),
    })),
  };
}

/**
 * Execute a real step of the Fiapact contract lifecycle on Solana Devnet.
 * Returns the real confirmed signature, slot, PDA addresses, and Explorer URL.
 */
export async function executeLiveDevnetStep(params: {
  step: DevnetStepId;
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
}): Promise<DevnetExecutionResult> {
  const { connection, programId, usdcMint, reader } = getDevnetConfig();
  const personas = loadDevnetPersonas();
  if (!personas.ready || !personas.officer || !personas.carmen || !personas.aurora || !personas.luis) {
    throw new Error(
      "Los firmantes de Devnet no están montados en este servidor. En local se cargan desde ~/.config/solana/fiapact-*.json.",
    );
  }

  const { officer, carmen, aurora, luis } = personas;
  const config = await fetchConfig(reader);
  if (!config) throw new Error("Config account missing on Devnet.");

  const merchant = await fetchMerchantProfile(reader, carmen.publicKey);
  if (!merchant) throw new Error("Carmen MerchantProfile missing on Devnet.");

  const requestedQty = params.qty ?? 10;
  const { supplier, listingAddress: activeListingAddress, listing } =
    await resolveActiveAuroraListing(
      connection,
      programId,
      aurora,
      requestedQty,
      params.step === "create-and-order",
    );
  const supplierOwner = new PublicKey(supplier.owner);
  const supplierSettlement = new PublicKey(supplier.settlement);
  let listingAddress = activeListingAddress;

  const carmenAta = getAssociatedTokenAddressSync(usdcMint, carmen.publicKey);
  const luisAta = getAssociatedTokenAddressSync(usdcMint, luis.publicKey);
  const feeAuthority = new PublicKey(config.authority);
  const feeVault = getAssociatedTokenAddressSync(usdcMint, feeAuthority);

  // Resolve target Pact & PurchaseOrder
  let pactId = params.pactId;
  let poIndex = params.poIndex;

  if (params.step === "create-and-order") {
    // Pick next unused pactId cleanly by scanning from max(10, poCount + 1)
    let nextId = Math.max(10, merchant.poCount + 1);
    for (let i = 0; i < 40; i += 1) {
      const [probe] = pactPda(programId, carmen.publicKey, BigInt(nextId));
      const exists = await fetchPactByAddress(reader, probe);
      if (!exists) break;
      nextId += 1;
    }
    pactId = nextId;
    poIndex = merchant.poCount;

    const cleanName = (params.productName ?? "Forros de silicona iPhone 13").trim() || "Mercancía verificada";
    const cleanSku =
      (params.sku ?? "")
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, "")
        .slice(0, 16) ||
      cleanName
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 16) ||
      "PROD-DEVNET";

    const requestedPriceBase =
      typeof params.unitPriceUsd === "number" && Number.isFinite(params.unitPriceUsd) && params.unitPriceUsd > 0
        ? BigInt(Math.round(params.unitPriceUsd * 1_000_000))
        : listing.unitPrice;
    const qty = Math.max(1, Math.min(Math.round(params.qty ?? 10), 500));

    // If the user specified a custom SKU or unit price (or stock is insufficient),
    // create a real on-chain Listing on Solana Devnet for this exact product & price!
    let targetListingAddress = listingAddress;
    let targetListing = listing;
    const validPdfHashHex =
      typeof params.quotePdfHashHex === "string" && /^[0-9a-f]{64}$/i.test(params.quotePdfHashHex.trim())
        ? params.quotePdfHashHex.trim().toLowerCase()
        : undefined;
    const titleHashBytes = validPdfHashHex
      ? Uint8Array.from(Buffer.from(validPdfHashHex, "hex"))
      : sha256Bytes(cleanName);

    const currentSku = new TextDecoder().decode(listing.skuCode).replace(/\0/g, "").trim();
    const needsCustomListing =
      Boolean(validPdfHashHex) ||
      requestedPriceBase !== listing.unitPrice ||
      cleanSku !== currentSku ||
      listing.qtyAvailable < qty;

    if (needsCustomListing) {
      const nextIdx = supplier.listingCount;
      const createListingIx = await createListing(
        { programId },
        {
          supplierOwner: aurora.publicKey,
          listingIndex: nextIdx,
          skuCode: encodeSku16(cleanSku),
          titleHash: titleHashBytes,
          unit: "unit",
          unitPrice: requestedPriceBase,
          qtyAvailable: Math.max(qty * 5, 100),
          minOrderQty: 1,
          leadTimeHours: 24,
        },
      );
      await sendAndConfirm(connection, [createListingIx], [aurora]);
      targetListingAddress = listingPda(programId, aurora.publicKey, nextIdx)[0];
      const freshRaw = await connection.getAccountInfo(targetListingAddress, "confirmed");
      if (!freshRaw) throw new Error("No se pudo leer el nuevo producto en Solana Devnet.");
      targetListing = decodeListing(freshRaw.data);
    }

    const total = BigInt(qty) * targetListing.unitPrice;
    const cap =
      (config.levelLimits[merchant.level] ?? merchant.limit) < config.globalPactCap
        ? (config.levelLimits[merchant.level] ?? merchant.limit)
        : config.globalPactCap;
    if (total > cap) {
      throw new Error(
        `El total US$${(Number(total) / 1e6).toFixed(2)} supera tu tope actual en cadena de US$${(Number(cap) / 1e6).toFixed(2)}.`,
      );
    }

    const termDays =
      typeof params.termDays === "number" && params.termDays >= 7 && params.termDays <= 90
        ? Math.round(params.termDays)
        : 30;
    const repayBps =
      typeof params.repayBps === "number" && params.repayBps >= 200 && params.repayBps <= 3000
        ? Math.round(params.repayBps)
        : 800;

    const invoiceHash = orderLinesHash(
      targetListingAddress,
      targetListing.version,
      qty,
      targetListing.unitPrice,
    );
    const [pact] = pactPda(programId, carmen.publicKey, BigInt(pactId));
    const [purchaseOrder] = purchaseOrderPda(programId, carmen.publicKey, poIndex);

    const ix1 = await createPact(
      { programId },
      {
        merchant: carmen.publicKey,
        pactId: BigInt(pactId),
        invoiceHash,
        supplier: supplierOwner,
        amount: total,
        termDays,
        discountBps: 500,
        repayBps,
        purposeKind: "catalogOrder",
        installmentAmount: 0n,
        installmentEveryDays: 0,
        level: merchant.level,
        grade: "A",
        termsAttestor: officer.publicKey,
        usdcMint,
      },
    );
    const ix2 = await createOrder(
      { programId },
      {
        merchant: carmen.publicKey,
        poIndex,
        pact,
        supplierOwner,
        listing: targetListingAddress,
        qty,
        usdcMint,
      },
    );
    const { signature, slot } = await sendAndConfirm(connection, [ix1, ix2], [carmen]);
    const totalUsd = Number(total) / 1e6;
    return {
      ok: true,
      step: params.step,
      signature,
      explorerUrl: explorerTxUrl(signature),
      slot,
      pactId,
      poIndex,
      pactAddress: pact.toBase58(),
      orderAddress: purchaseOrder.toBase58(),
      listingAddress: targetListingAddress.toBase58(),
      totalUsd,
      quoteHashHex: validPdfHashHex,
      summary: `Pedido creado en Devnet: ${qty} × ${cleanName} (${cleanSku}) a US$${(Number(targetListing.unitPrice) / 1e6).toFixed(2)} = US$${totalUsd.toFixed(2)}${validPdfHashHex ? ` · Cotización PDF (${params.quoteFileName ?? "cotizacion.pdf"}) sellada con SHA-256` : ""} (Pact #${pactId}).`,
      instructions: needsCustomListing
        ? ["create_listing", "create_pact", "create_order"]
        : ["create_pact", "create_order"],
    };
  }

  if (!pactId) {
    throw new Error("Indica el pactId activo (primero ejecuta el paso 1: Crear Pact y Orden).");
  }
  const [pact] = pactPda(programId, carmen.publicKey, BigInt(pactId));
  const resolvedPoIndex = poIndex ?? Math.max(0, merchant.poCount - 1);
  const [purchaseOrder] = purchaseOrderPda(programId, carmen.publicKey, resolvedPoIndex);
  const existingPo = await fetchPurchaseOrderByAddress(reader, purchaseOrder);
  if (existingPo) {
    listingAddress = new PublicKey(existingPo.listing);
  }

  if (params.step === "confirm-terms") {
    const ix = await confirmTerms({ programId }, { attestor: officer.publicKey, pact });
    const { signature, slot } = await sendAndConfirm(connection, [ix], [officer]);
    return {
      ok: true,
      step: params.step,
      signature,
      explorerUrl: explorerTxUrl(signature),
      slot,
      pactId,
      poIndex: resolvedPoIndex,
      pactAddress: pact.toBase58(),
      orderAddress: purchaseOrder.toBase58(),
      summary: `Oficial confirmó términos del Pact #${pactId} en Devnet (Draft → Listed).`,
      instructions: ["confirm_terms"],
    };
  }

  if (params.step === "fund-and-escrow") {
    const pactAcc = await fetchPactByAddress(reader, pact);
    if (!pactAcc) throw new Error(`Pact #${pactId} no encontrado en Devnet.`);
    // Top up Luis test USDC if needed
    const luisBal = await connection.getTokenAccountBalance(luisAta, "confirmed").catch(() => null);
    if (!luisBal || BigInt(luisBal.value.amount) < pactAcc.amount) {
      await mintTo(connection, officer, usdcMint, luisAta, officer, pactAcc.amount * 2n, [], {
        commitment: "confirmed",
      });
    }
    const ix1 = await fundPact(
      { programId },
      {
        funder: luis.publicKey,
        pact,
        funderAta: luisAta,
        usdcMint,
        amount: pactAcc.amount,
      },
    );
    const ix2 = await escrowOrder(
      { programId },
      {
        pact,
        purchaseOrder,
        listing: listingAddress,
        usdcMint,
      },
    );
    const { signature, slot } = await sendAndConfirm(connection, [ix1, ix2], [luis]);
    return {
      ok: true,
      step: params.step,
      signature,
      explorerUrl: explorerTxUrl(signature),
      slot,
      pactId,
      poIndex: resolvedPoIndex,
      pactAddress: pact.toBase58(),
      orderAddress: purchaseOrder.toBase58(),
      summary: `Luis fondeó US$${(Number(pactAcc.amount) / 1e6).toFixed(2)} y el programa retuvo el dinero en custodia PDA en Devnet.`,
      instructions: ["fund_pact", "escrow_order"],
    };
  }

  if (params.step === "mark-shipped") {
    const ix = await markShipped(
      { programId },
      {
        supplierOwner,
        purchaseOrder,
        shipmentHash: sha256Bytes(`devnet-shipment:${purchaseOrder.toBase58()}:${Date.now()}`),
      },
    );
    const { signature, slot } = await sendAndConfirm(connection, [ix], [aurora]);
    return {
      ok: true,
      step: params.step,
      signature,
      explorerUrl: explorerTxUrl(signature),
      slot,
      pactId,
      poIndex: resolvedPoIndex,
      pactAddress: pact.toBase58(),
      orderAddress: purchaseOrder.toBase58(),
      summary: `Distribuidora Aurora marcó el pedido #${resolvedPoIndex} como despachado en Devnet.`,
      instructions: ["mark_shipped"],
    };
  }

  if (params.step === "confirm-delivery") {
    const ix = await confirmDelivery(
      { programId },
      {
        merchant: carmen.publicKey,
        purchaseOrder,
        pact,
        supplierOwner,
        supplierSettlement,
        listing: listingAddress,
        evidenceHash: sha256Bytes(`devnet-delivery:${purchaseOrder.toBase58()}:${Date.now()}`),
        usdcMint,
      },
    );
    const { signature, slot } = await sendAndConfirm(connection, [ix], [carmen]);
    return {
      ok: true,
      step: params.step,
      signature,
      explorerUrl: explorerTxUrl(signature),
      slot,
      pactId,
      poIndex: resolvedPoIndex,
      pactAddress: pact.toBase58(),
      orderAddress: purchaseOrder.toBase58(),
      summary: `Carmen confirmó la entrega: el programa liberó la custodia al proveedor en Devnet.`,
      instructions: ["confirm_delivery"],
    };
  }

  if (params.step === "daily-close") {
    const pactAcc = await fetchPactByAddress(reader, pact);
    if (!pactAcc) throw new Error(`Pact #${pactId} no encontrado.`);
    const saleBase = BigInt(Math.round((params.saleUsd ?? 10) * 1_000_000));
    const closeDate = caracasBusinessDate(new Date());

    // Ensure Carmen has enough test USDC for daily close settlement
    const carmenBal = await connection.getTokenAccountBalance(carmenAta, "confirmed").catch(() => null);
    if (!carmenBal || BigInt(carmenBal.value.amount) < saleBase) {
      await mintTo(connection, officer, usdcMint, carmenAta, officer, saleBase * 3n, [], {
        commitment: "confirmed",
      });
    }

    const ix1 = await recordOffchainSale(
      { programId },
      {
        merchant: carmen.publicKey,
        pact,
        nonce: pactAcc.nextSaleNonce,
        amount: saleBase,
        closeDate,
        method: "pagoMovil",
      },
    );
    const ix2 = await dailyClose(
      { programId },
      {
        merchant: carmen.publicKey,
        pact,
        closeDate,
        merchantAta: carmenAta,
        funder: luis.publicKey,
        funderAta: luisAta,
        feeAuthority,
        feeVault,
        usdcMint,
      },
    );
    const { signature, slot } = await sendAndConfirm(connection, [ix1, ix2], [carmen]);
    return {
      ok: true,
      step: params.step,
      signature,
      explorerUrl: explorerTxUrl(signature),
      slot,
      pactId,
      poIndex: resolvedPoIndex,
      pactAddress: pact.toBase58(),
      orderAddress: purchaseOrder.toBase58(),
      summary: `Venta Pago Móvil (US$${(Number(saleBase) / 1e6).toFixed(2)}) registrada y cierre diario ${closeDate} (Caracas) liquidado en Devnet.`,
      instructions: ["record_offchain_sale", "daily_close"],
    };
  }

  if (params.step === "repay-split") {
    const pactAcc = await fetchPactByAddress(reader, pact);
    const escrow = await fetchPactEscrow(reader, pact);
    if (!pactAcc || !escrow) throw new Error(`Pact #${pactId} o su escrow no encontrados.`);
    const remaining = escrow.outstanding - escrow.pendingRepayment;
    if (remaining <= 0n) {
      throw new Error(`El Pact #${pactId} ya tiene saldo pendiente US$0,00.`);
    }
    const repayBps = BigInt(pactAcc.repayBps || 800);
    // Compute exact sale volume to close remaining obligation (ceiling division)
    const saleAmount = (remaining * 10_000n + repayBps - 1n) / repayBps;

    // Distinct counter-buyer pays the sale (must be distinct from merchant, funder, and feeVault)
    const buyer = aurora;
    const buyerAta = (
      await getOrCreateAssociatedTokenAccount(
        connection,
        officer,
        usdcMint,
        buyer.publicKey,
        false,
        "confirmed",
      )
    ).address;
    const buyerBal = await connection.getTokenAccountBalance(buyerAta, "confirmed").catch(() => null);
    if (!buyerBal || BigInt(buyerBal.value.amount) < saleAmount) {
      await mintTo(connection, officer, usdcMint, buyerAta, officer, saleAmount + 50_000_000n, [], {
        commitment: "confirmed",
      });
    }

    const ix = await repaySplit(
      { programId },
      {
        payer: buyer.publicKey,
        pact,
        nonce: pactAcc.nextSaleNonce,
        amount: saleAmount,
        payerAta: buyerAta,
        funder: luis.publicKey,
        funderAta: luisAta,
        merchant: carmen.publicKey,
        merchantAta: carmenAta,
        feeAuthority,
        feeVault,
        usdcMint,
      },
    );
    const { signature, slot } = await sendAndConfirm(connection, [ix], [buyer]);
    return {
      ok: true,
      step: params.step,
      signature,
      explorerUrl: explorerTxUrl(signature),
      slot,
      pactId,
      poIndex: resolvedPoIndex,
      pactAddress: pact.toBase58(),
      orderAddress: purchaseOrder.toBase58(),
      summary: `Split automático liquidado en Devnet (venta US$${(Number(saleAmount) / 1e6).toFixed(2)} → Pact #${pactId} pagado completo).`,
      instructions: ["repay_split"],
    };
  }

  if (params.step === "evaluate-pact") {
    const closeDate = caracasBusinessDate(new Date());
    const closeAcc = await fetchDailyClose(reader, pact, closeDate);
    const poAcc = await fetchPurchaseOrderByAddress(reader, purchaseOrder);
    const ix = await evaluatePact(
      { programId },
      {
        caller: officer.publicKey,
        merchant: carmen.publicKey,
        pact,
        dailyClose: closeAcc ? dailyClosePda(programId, pact, closeDate)[0] : undefined,
        purchaseOrder: poAcc ? purchaseOrder : undefined,
      },
    );
    const { signature, slot } = await sendAndConfirm(connection, [ix], [officer]);
    const updatedMerchant = await fetchMerchantProfile(reader, carmen.publicKey);
    return {
      ok: true,
      step: params.step,
      signature,
      explorerUrl: explorerTxUrl(signature),
      slot,
      pactId,
      poIndex: resolvedPoIndex,
      pactAddress: pact.toBase58(),
      orderAddress: purchaseOrder.toBase58(),
      summary: `Evaluación determinística ejecutada en Devnet · Nivel actual: ${updatedMerchant?.level ?? merchant.level} · Pagos a tiempo: ${updatedMerchant?.onTimePayments ?? merchant.onTimePayments}.`,
      instructions: ["evaluate_pact"],
    };
  }

  throw new Error(`Paso desconocido: ${params.step}`);
}
