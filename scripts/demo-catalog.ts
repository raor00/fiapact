/**
 * Drive the Carmen catalog spine on localnet or devnet with the committed SDK.
 *
 * Default mode (`spine`) walks the whole happy path:
 *
 *   create_pact (CatalogOrder)        Carmen, Draft
 *   create_order (40 x US$2.00)       links the Pact to the exact SKU line
 *   confirm_terms                     officer: Draft -> Listed
 *   fund_pact                         Luis funds the full principal
 *   escrow_order                      Pact vault -> order vault
 *   mark_shipped                      Aurora, inside the ship window
 *   confirm_delivery                  Carmen releases the escrow to Aurora
 *   repay_split                       one rail-A sale split (if --fee-vault is set)
 *   record_offchain_sale + daily_close  one rail-B sale period (if --fee-vault is set)
 *   evaluate_pact                     deterministic level rules, with the order
 *
 * `--mode not-shipped` stops after escrow, waits for `ship_by` (with `--wait`) and
 * calls `expire_order`, which refunds the funder and cancels the Pact.
 *
 * `--mode dispute` stops after shipping, opens a borrower dispute and lets the
 * compliance officer resolve it all-or-nothing (`--supplier-bps 0|10000`).
 *
 * Safety, same as the seed script: localnet/devnet only, no key material created
 * or printed, nothing sent without `--send`, and every amount comes from an
 * argument or from an on-chain account, never from a constant in this file.
 *
 * Usage:
 *   npx ts-node scripts/demo-catalog.ts --program-id <id> --mint <mint> \
 *     --aurora-keypair ... --carmen-keypair ... --luis-keypair ... \
 *     --repay-bps 800 --fee-vault <fee-ata> --send
 */

import { PublicKey } from "@solana/web3.js";
import type { Keypair } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";

import {
  caracasBusinessDate,
  confirmDelivery,
  confirmTerms,
  createOrder,
  createPact,
  dailyClose,
  dailyClosePda,
  decodeListing,
  decodeSupplierProfile,
  escrowOrder,
  evaluatePact,
  expireOrder,
  fetchConfig,
  fetchDailyClose,
  fetchMerchantProfile,
  fetchFunderProfile,
  fetchPactByAddress,
  fetchPactEscrow,
  fetchPurchaseOrderByAddress,
  fundPact,
  listingPda,
  marketConfigPda,
  markShipped,
  openDispute,
  pactPda,
  purchaseOrderPda,
  recordOffchainSale,
  repaySplit,
  resolveDispute,
  supplierProfilePda,
} from "../packages/sdk/src";
import type {
  ConfigAccount,
  MerchantProfileAccount,
  PactAccount,
  PurchaseOrderAccount,
} from "../packages/sdk/src";

import {
  CLI_KEYPAIR_PATH,
  DemoError,
  assertNotMainnet,
  connect,
  formatUsdc,
  heading,
  loadKeypair,
  note,
  parseArgv,
  personaKeypairPath,
  placeholderHash,
  readProgramAccount,
  runStep,
  short,
  toBaseUnits,
} from "./lib/cli-common";
import type { ParsedArgs, RunMode } from "./lib/cli-common";
import { orderLinesHash } from "./lib/order-hash";
import { levelUpBlockers, settlementVolumeFor } from "./lib/repayment";

const HELP = `
demo-catalog.ts — the Carmen catalog spine, driven by the committed SDK

Required
  --program-id <base58>       deployed Fiapact program
  --mint <base58>             test USDC mint used by the seed
  --repay-bps <n>             the share of each sale that repays the funder.
                              No default on purpose: it is a signed term, not a script constant.
                              With 0 the funder leg is always zero, so the Pact can never
                              reach Repaid and the level-up path cannot run.

Signers (read only; nothing is created)
  --keypair <path>            officer / compliance authority (default: CLI wallet)
  --aurora-keypair <path>     supplier (default: ~/.config/solana/fiapact-aurora.json)
  --carmen-keypair <path>     borrower (default: ~/.config/solana/fiapact-carmen.json)
  --luis-keypair <path>       funder   (default: ~/.config/solana/fiapact-luis.json)

Flow
  --mode spine|not-shipped|dispute   default: spine
  --pact-id <n>               default 1 (must be unused for this borrower)
  --qty <n>                   default 40 (must equal the seeded listing stock)
  --term-days <n>             default 30
  --discount-bps <n>          default 0 (no fee signed yet)
  --grade A|B|C|D             default A (terms label, not a credit score)
  --sale-usd <usd>            default 20.00, the rail-B declared sale per close
  --fee-vault <base58>        token account owned by Config.authority for the fee leg;
                              without it the repayment steps are skipped and the Pact
                              stays SupplierPaid (no level-up)
  --buyer-keypair <path>      the customer who pays the rail-A settlement
                              (default: ~/.config/solana/fiapact-buyer.json).
                              It must be a DIFFERENT wallet from Carmen.
  --simulate-buyer-as-borrower  explicit, labelled fixture: let Carmen pay her own
                              rail-A sale. Off by default because the merchant leg
                              becomes a self-transfer and the "sale" has no buyer.
  --supplier-bps <n>          dispute resolution, default 0 (refund the funder)
  --dispute-reason <name>     default notDelivered
  --wait                      not-shipped: sleep until ship_by before expiring
  --max-wait-secs <n>         default 300, hard cap for --wait
  --send                      actually submit; without it this is a plan
  --help                      this text
`;

type Mode = "spine" | "not-shipped" | "dispute";

const MODES: readonly Mode[] = ["spine", "not-shipped", "dispute"];

interface Inputs {
  rpcUrl: string;
  programId: PublicKey;
  mint: PublicKey;
  officer: ReturnType<typeof loadKeypair>;
  aurora: ReturnType<typeof loadKeypair>;
  carmen: ReturnType<typeof loadKeypair>;
  luis: ReturnType<typeof loadKeypair>;
  mode: RunMode;
  flow: Mode;
  pactId: bigint;
  qty: number;
  termDays: number;
  discountBps: number;
  repayBps: number;
  grade: "A" | "B" | "C" | "D";
  saleAmount: bigint;
  feeVault?: PublicKey;
  /** Path to a buyer keypair, read at runtime and only when rail A runs. */
  buyerKeypair: string;
  /** Explicit opt-in to a labelled fixture where Carmen is also the buyer. */
  simulateBuyerAsBorrower: boolean;
  supplierBps: number;
  disputeReason: "notAsDescribed" | "damaged" | "notDelivered" | "wrongItem" | "other";
  wait: boolean;
  maxWaitSecs: number;
}

function readInputs(args: ParsedArgs, mode: RunMode): Inputs {
  const rawMode = args.get("mode") ?? "spine";
  if (!MODES.includes(rawMode as Mode)) {
    throw new DemoError(`--mode must be one of ${MODES.join("|")}, got "${rawMode}"`);
  }
  const grade = args.get("grade") ?? "A";
  if (!["A", "B", "C", "D"].includes(grade)) {
    throw new DemoError(`--grade must be A, B, C or D, got "${grade}"`);
  }
  const reason = args.get("dispute-reason") ?? "notDelivered";
  const reasons = ["notAsDescribed", "damaged", "notDelivered", "wrongItem", "other"];
  if (!reasons.includes(reason)) {
    throw new DemoError(`--dispute-reason must be one of ${reasons.join("|")}, got "${reason}"`);
  }
  const supplierBps = Number(args.get("supplier-bps") ?? "0");
  if (supplierBps !== 0 && supplierBps !== 10_000) {
    throw new DemoError("--supplier-bps must be 0 (refund the funder) or 10000 (release to the supplier)");
  }
  const repayBps = Number(args.require("repay-bps"));
  if (!Number.isInteger(repayBps) || repayBps < 0 || repayBps > 10_000) {
    throw new DemoError("--repay-bps must be an integer between 0 and 10000");
  }

  return {
    rpcUrl: mode.rpcUrl,
    programId: new PublicKey(args.require("program-id")),
    mint: new PublicKey(args.require("mint")),
    officer: loadKeypair("keypair", args.get("keypair") ?? CLI_KEYPAIR_PATH),
    aurora: loadKeypair("aurora", args.get("aurora-keypair") ?? personaKeypairPath("aurora")),
    carmen: loadKeypair("carmen", args.get("carmen-keypair") ?? personaKeypairPath("carmen")),
    luis: loadKeypair("luis", args.get("luis-keypair") ?? personaKeypairPath("luis")),
    mode,
    flow: rawMode as Mode,
    pactId: BigInt(args.get("pact-id") ?? "1"),
    qty: Number(args.get("qty") ?? "40"),
    termDays: Number(args.get("term-days") ?? "30"),
    discountBps: Number(args.get("discount-bps") ?? "0"),
    repayBps,
    grade: grade as Inputs["grade"],
    saleAmount: toBaseUnits(args.get("sale-usd") ?? "20.00", "sale-usd"),
    feeVault: args.get("fee-vault") ? new PublicKey(args.require("fee-vault")) : undefined,
    buyerKeypair: args.get("buyer-keypair") ?? personaKeypairPath("buyer"),
    simulateBuyerAsBorrower: args.has("simulate-buyer-as-borrower"),
    supplierBps,
    disputeReason: reason as Inputs["disputeReason"],
    wait: args.has("wait"),
    maxWaitSecs: Number(args.get("max-wait-secs") ?? "300"),
  };
}

/** Everything the spine needs that must come from chain state, not from here. */
interface ChainState {
  config: ConfigAccount;
  merchant: MerchantProfileAccount;
  listing: PublicKey;
  listingVersion: number;
  listingQtyAvailable: number;
  unitPrice: bigint;
  supplierOwner: PublicKey;
  supplierSettlement: PublicKey;
  purchaseOrder: PublicKey;
  pact: PublicKey;
}

async function sleep(ms: number): Promise<void> {
  await new Promise<void>((resolve) => setTimeout(resolve, ms));
}

async function main(): Promise<number> {
  const argv = process.argv.slice(2);
  if (argv.includes("--help")) {
    console.log(HELP.trim());
    return 0;
  }

  const args = parseArgv(argv, {
    boolean: ["send", "wait", "simulate-buyer-as-borrower", "help"],
    string: [
      "rpc",
      "program-id",
      "mint",
      "keypair",
      "aurora-keypair",
      "carmen-keypair",
      "luis-keypair",
      "mode",
      "pact-id",
      "qty",
      "term-days",
      "discount-bps",
      "repay-bps",
      "grade",
      "sale-usd",
      "fee-vault",
      "buyer-keypair",
      "supplier-bps",
      "dispute-reason",
      "max-wait-secs",
    ],
  });

  const mode: RunMode = {
    send: args.has("send"),
    rpcUrl: args.get("rpc") ?? "http://127.0.0.1:8899",
  };
  // Refuse a real network before any plan is printed or any request is made.
  assertNotMainnet(mode.rpcUrl);
  const input = readInputs(args, mode);
  const { programId, mint } = input;
  const connection = connect(mode.rpcUrl);

  const supplierProfile = supplierProfilePda(programId, input.aurora.publicKey)[0];
  const [pact] = pactPda(programId, input.carmen.publicKey, input.pactId);

  heading("demo-catalog: preflight");
  console.log(`cluster      ${mode.rpcUrl}`);
  console.log(`program      ${programId.toBase58()}`);
  console.log(`mint         ${mint.toBase58()}`);
  console.log(`mode         ${input.flow}  (${mode.send ? "SEND" : "plan only"})`);
  console.log(`pact id      ${input.pactId}`);

  // ------------------------------------------------------------ preflight
  const config = await fetchConfig({ connection, programId });
  if (!config) {
    throw new DemoError("Config is missing: run scripts/seed-catalog.ts --send first.");
  }
  if (config.usdcMint !== mint.toBase58()) {
    throw new DemoError(`Config.usdc_mint is ${config.usdcMint}, but --mint is ${mint.toBase58()}`);
  }
  if (!(await readProgramAccount(connection, marketConfigPda(programId)[0], programId))) {
    throw new DemoError("MarketConfig is missing: run scripts/seed-catalog.ts --send first.");
  }

  const merchant = await fetchMerchantProfile({ connection, programId }, input.carmen.publicKey);
  if (!merchant) throw new DemoError("Carmen has no MerchantProfile: seed first.");
  if (merchant.frozen || merchant.locked) {
    throw new DemoError(
      `Carmen's line is ${merchant.frozen ? "frozen" : "locked"}: the program will reject the order.`,
    );
  }

  const funder = await fetchFunderProfile({ connection, programId }, input.luis.publicKey);
  if (!funder) throw new DemoError("Luis has no FunderProfile: seed first.");

  const supplierRaw = await readProgramAccount(connection, supplierProfile, programId);
  if (!supplierRaw) throw new DemoError("Aurora has no SupplierProfile: seed first.");
  const supplier = decodeSupplierProfile(supplierRaw.data);
  const supplierOwner = new PublicKey(supplier.owner);
  const supplierSettlement = new PublicKey(supplier.settlement);

  // The seeded single-line MVP listing is index 0 (fresh supplier). The index is
  // `SupplierProfile.listing_count`, so read it when the profile is there.
  const listingIndex = 0;
  const listingAddress = listingPda(programId, input.aurora.publicKey, listingIndex)[0];
  const listingRaw = await readProgramAccount(connection, listingAddress, programId);
  if (!listingRaw) throw new DemoError(`Listing index ${listingIndex} is missing: seed first.`);
  const listing = decodeListing(listingRaw.data);

  const total = BigInt(input.qty) * listing.unitPrice;
  const invoiceHash = orderLinesHash(listingAddress, listing.version, input.qty, listing.unitPrice);
  const purchaseOrder = purchaseOrderPda(programId, input.carmen.publicKey, merchant.poCount)[0];

  if (input.qty < listing.minOrderQty) {
    throw new DemoError(`--qty ${input.qty} is below the listing minimum ${listing.minOrderQty}`);
  }
  if (input.qty > listing.qtyAvailable) {
    throw new DemoError(`--qty ${input.qty} exceeds the listing stock ${listing.qtyAvailable}`);
  }
  const levelLimit = config.levelLimits[merchant.level] ?? 0n;
  const cap = levelLimit < config.globalPactCap ? levelLimit : config.globalPactCap;
  if (total > cap) {
    throw new DemoError(
      `order total ${formatUsdc(total)} exceeds min(level limit ${formatUsdc(levelLimit)}, ` +
        `global cap ${formatUsdc(config.globalPactCap)}). The program would reject it with CapExceeded.`,
    );
  }

  console.log(`\nCarmen    ${short(input.carmen.publicKey)} level ${merchant.level}, limit ${formatUsdc(merchant.limit)}, po_count ${merchant.poCount}`);
  console.log(`Luis      ${short(input.luis.publicKey)} limit/pact ${formatUsdc(funder.limitPerPact)}`);
  console.log(`Aurora    ${short(supplierOwner)} settlement ${short(supplierSettlement)}`);
  console.log(`Listing   ${listingAddress.toBase58()} v${listing.version} ${formatUsdc(listing.unitPrice)} x ${listing.qtyAvailable} in stock`);
  console.log(`Order     ${purchaseOrder.toBase58()} ${input.qty} units = ${formatUsdc(total)}`);
  console.log(`Pact      ${pact.toBase58()} (id ${input.pactId})`);
  console.log(`invoice   ${Buffer.from(invoiceHash).toString("hex")}  (order_lines_hash of this exact line)`);

  const existingPact = await fetchPactByAddress({ connection, programId }, pact);
  if (existingPact) {
    throw new DemoError(
      `Pact ${input.pactId} already exists in state "${existingPact.state}". ` +
        "Pass an unused --pact-id: this driver wants a clean run.",
    );
  }

  const carmenAta = getAssociatedTokenAddressSync(mint, input.carmen.publicKey);
  const luisAta = getAssociatedTokenAddressSync(mint, input.luis.publicKey);
  const state: ChainState = {
    config,
    merchant,
    listing: listingAddress,
    listingVersion: listing.version,
    listingQtyAvailable: listing.qtyAvailable,
    unitPrice: listing.unitPrice,
    supplierOwner,
    supplierSettlement,
    purchaseOrder,
    pact,
  };

  // ------------------------------------------------------------- steps 1-3
  await runStep(
    connection,
    mode,
    { label: "1/9 create_pact — CatalogOrder, Draft, amount = qty x unit_price" },
    [
      await createPact({ programId }, {
        merchant: input.carmen.publicKey,
        pactId: input.pactId,
        invoiceHash,
        // The program requires pact.supplier == supplier_profile.owner.
        supplier: state.supplierOwner,
        amount: total,
        termDays: input.termDays,
        discountBps: input.discountBps,
        repayBps: input.repayBps,
        purposeKind: "catalogOrder",
        installmentAmount: 0n,
        installmentEveryDays: 0,
        level: state.merchant.level,
        grade: input.grade,
        termsAttestor: input.officer.publicKey,
        usdcMint: mint,
      }),
    ],
    [input.carmen],
  );

  await runStep(
    connection,
    mode,
    { label: "2/9 create_order — links the Pact to this exact SKU line" },
    [
      await createOrder({ programId }, {
        merchant: input.carmen.publicKey,
        poIndex: state.merchant.poCount,
        pact: state.pact,
        supplierOwner: state.supplierOwner,
        listing: state.listing,
        qty: input.qty,
        usdcMint: mint,
      }),
    ],
    [input.carmen],
  );

  await runStep(
    connection,
    mode,
    { label: "3/9 confirm_terms — officer moves Draft -> Listed" },
    [await confirmTerms({ programId }, { attestor: input.officer.publicKey, pact: state.pact })],
    [input.officer],
  );

  await runStep(
    connection,
    mode,
    { label: `4/9 fund_pact — Luis deposits ${formatUsdc(total)}` },
    [
      await fundPact({ programId }, {
        funder: input.luis.publicKey,
        pact: state.pact,
        funderAta: luisAta,
        usdcMint: mint,
        amount: total,
      }),
    ],
    [input.luis],
  );

  await runStep(
    connection,
    mode,
    { label: "5/9 escrow_order — Pact vault -> order vault, sets ship_by" },
    [
      // Permissionless since spec 005 F-01: the instruction carries no signer, so
      // the merchant is only the fee payer of the transaction, never an authority.
      await escrowOrder({ programId }, {
        pact: state.pact,
        purchaseOrder: state.purchaseOrder,
        listing: state.listing,
        usdcMint: mint,
      }),
    ],
    [input.carmen],
  );

  const afterEscrow = await readOrder(connection, programId, state.purchaseOrder);
  if (afterEscrow) {
    note(`order state ${afterEscrow.state}; ship_by ${new Date(Number(afterEscrow.shipBy) * 1000).toISOString()}`);
  } else if (mode.send) {
    throw new DemoError("the order account is missing right after escrow_order: aborting");
  }

  // ---------------------------------------------------- not-shipped: refund
  if (input.flow === "not-shipped") {
    const order = await readOrder(connection, programId, state.purchaseOrder);
    if (!order) {
      note("plan mode: expire_order needs the escrowed order; run with --send and then this mode again");
      return 0;
    }
    const shipBy = Number(order.shipBy);
    const nowSecs = Math.floor(Date.now() / 1000);
    if (nowSecs <= shipBy) {
      const waitSecs = shipBy - nowSecs + 2;
      if (!input.wait) {
        console.log(
          `\nThe ship window closes at ${new Date(shipBy * 1000).toISOString()} ` +
            `(in ${waitSecs}s). Re-run this mode with --wait to sleep, or wait manually. Nothing was sent.`,
        );
        return 0;
      }
      if (waitSecs > input.maxWaitSecs) {
        throw new DemoError(
          `--wait would sleep ${waitSecs}s, above --max-wait-secs ${input.maxWaitSecs}. ` +
            "Raise the cap or wait manually.",
        );
      }
      console.log(`\nwaiting ${waitSecs}s for ship_by ...`);
      await sleep(waitSecs * 1000);
    }

    await runStep(
      connection,
      mode,
      { label: "expire_order — nobody shipped, so the funder is refunded and the Pact is cancelled" },
      [
        await expireOrder({ programId }, {
          caller: input.officer.publicKey,
          purchaseOrder: state.purchaseOrder,
          merchant: input.carmen.publicKey,
          listing: state.listing,
          supplierOwner: state.supplierOwner,
          pact: state.pact,
          supplierSettlement: state.supplierSettlement,
          funder: input.luis.publicKey,
          funderAta: luisAta,
          usdcMint: mint,
        }),
      ],
      [input.officer],
    );

    await evaluatePactStep(connection, mode, programId, input, state, null);
    return finish(mode, input);
  }

  // ------------------------------------------------------------ ship/confirm
  await runStep(
    connection,
    mode,
    { label: "6/9 mark_shipped — Aurora, inside ship_by" },
    [
      await markShipped({ programId }, {
        supplierOwner: state.supplierOwner,
        purchaseOrder: state.purchaseOrder,
        shipmentHash: placeholderHash("test-data/shipment/forros-lote-1"),
      }),
    ],
    [input.aurora],
  );

  if (input.flow === "dispute") {
    await runStep(
      connection,
      mode,
      { label: `open_dispute — Carmen (${input.disputeReason})` },
      [
        await openDispute({ programId }, {
          merchant: input.carmen.publicKey,
          purchaseOrder: state.purchaseOrder,
          supplierOwner: state.supplierOwner,
          reason: input.disputeReason,
          evidenceHash: placeholderHash("test-data/dispute/evidence"),
        }),
      ],
      [input.carmen],
    );

    await runStep(
      connection,
      mode,
      {
        label:
          input.supplierBps === 10_000
            ? "resolve_dispute — officer releases 100% to Aurora"
            : "resolve_dispute — officer refunds 100% to Luis, Pact Cancelled",
      },
      [
        await resolveDispute({ programId }, {
          authority: input.officer.publicKey,
          purchaseOrder: state.purchaseOrder,
          merchant: input.carmen.publicKey,
          supplierOwner: state.supplierOwner,
          listing: state.listing,
          pact: state.pact,
          supplierSettlement: state.supplierSettlement,
          funder: input.luis.publicKey,
          funderAta: luisAta,
          supplierBps: input.supplierBps,
          resolutionHash: placeholderHash("test-data/dispute/resolution"),
          usdcMint: mint,
        }),
      ],
      [input.officer],
    );

    await evaluatePactStep(connection, mode, programId, input, state, null);
    return finish(mode, input);
  }

  // --------------------------------------------------------------- spine
  await runStep(
    connection,
    mode,
    { label: "7/9 confirm_delivery — Carmen releases the escrow to Aurora's settlement" },
    [
      await confirmDelivery({ programId }, {
        merchant: input.carmen.publicKey,
        purchaseOrder: state.purchaseOrder,
        pact: state.pact,
        supplierOwner: state.supplierOwner,
        supplierSettlement: state.supplierSettlement,
        listing: state.listing,
        evidenceHash: placeholderHash("test-data/delivery/forros-recibidos"),
        usdcMint: mint,
      }),
    ],
    [input.carmen],
  );

  const afterConfirm = await readOrder(connection, programId, state.purchaseOrder);
  if (afterConfirm) {
    note(
      `order state ${afterConfirm.state}, released ${formatUsdc(afterConfirm.releasedAmount)}, ` +
        `released_by_confirmation ${afterConfirm.releasedByConfirmation}`,
    );
  }

  // ---------------------------------------------------------------------
  // Repayment, then level-up. The order matters because the program enforces
  // it: `record_offchain_sale` only accepts SupplierPaid / Repaying / Frozen,
  // so rail B is booked and settled BEFORE rail A closes the remainder, and
  // `evaluate_pact` only scores a Pact that is already terminal `Repaid`.
  // ---------------------------------------------------------------------
  const feeAuthority = new PublicKey(state.config.authority);
  const feeVault = input.feeVault;

  if (!feeVault) {
    heading("repayment skipped: no --fee-vault");
    note(
      "repay_split and daily_close move a platform fee leg and need a token account " +
        "whose authority is Config.authority. Pass --fee-vault <fee-ata>.",
    );
    note(
      "consequence, stated plainly: the Pact stays SupplierPaid, so it is not Repaid " +
        "and evaluate_pact cannot level the borrower up in this run.",
    );
    await evaluatePactStep(connection, mode, programId, input, state, null);
    return finish(mode, input);
  }

  // ---- Rail B: one declared cash/Pago Movil sale, booked and settled --------
  // Rail B is daily-only on chain (spec 005 F-03): `record_offchain_sale` accepts
  // nothing but today's Caracas business date, whatever `closePeriod` the profile
  // declares. A weekly value here is rejected with `WrongCloseDate`.
  const closeDate = caracasBusinessDate(new Date());
  const beforeClose = await readPact(connection, programId, state.pact);

  await runStep(
    connection,
    mode,
    { label: `8/9 record_offchain_sale — rail B booking for the ${closeDate} business date` },
    [
      await recordOffchainSale({ programId }, {
        merchant: input.carmen.publicKey,
        pact: state.pact,
        nonce: beforeClose ? beforeClose.nextSaleNonce : 1n,
        amount: input.saleAmount,
        closeDate,
        method: "pagoMovil",
      }),
    ],
    [input.carmen],
  );

  await runStep(
    connection,
    mode,
    { label: `8/9 daily_close — settles the ${closeDate} business date from Carmen's account` },
    [
      await dailyClose({ programId }, {
        merchant: input.carmen.publicKey,
        pact: state.pact,
        closeDate,
        merchantAta: carmenAta,
        funder: input.luis.publicKey,
        funderAta: luisAta,
        feeAuthority,
        feeVault,
        usdcMint: mint,
      }),
    ],
    [input.carmen],
  );

  const close = await fetchDailyClose({ connection, programId }, state.pact, closeDate);
  if (close) {
    note(
      `close ${closeDate}: state ${close.state}, settled ${formatUsdc(close.settledAmount)}, ` +
        `on_time ${close.onTime}`,
    );
  }

  // ---- Rail A: close the remaining funder obligation ------------------------
  const afterClose = await readPact(connection, programId, state.pact);
  const escrow = await fetchPactEscrow({ connection, programId }, state.pact);

  if (!escrow) {
    heading("rail A skipped: the escrow record was not readable");
    note("nothing was estimated: run with --send so the escrow exists, then re-run this mode.");
  } else if (afterClose && afterClose.state === "repaid") {
    heading("rail A not needed");
    note(
      "the rail-B close already settled the funder obligation, so the Pact is Repaid " +
        "(repay_split would be rejected with InvalidPactState).",
    );
  } else if (input.repayBps === 0) {
    heading("rail A impossible with --repay-bps 0");
    note(
      "the funder leg of a rail-A sale is `amount x repay_bps / 10000`, so with 0 bps the " +
        "obligation never decreases and the Pact can never reach Repaid. No level-up is claimed. " +
        "Re-run with --repay-bps > 0.",
    );
  } else {
    const available = escrow.outstanding - escrow.pendingRepayment;
    if (available <= 0n) {
      heading("rail A not needed");
      note("the remaining funder obligation is already zero.");
    } else {
      const payer = await resolveSalePayer(input, mode);
      if (payer.kind === "skip") {
        heading("rail A skipped: no distinct buyer");
        note(payer.reason);
        note(
          "consequence: the Pact stays Repaying, so evaluate_pact cannot level the borrower up. " +
            "Nothing was faked to avoid that.",
        );
      } else {
        // The sale volume needed to retire the remaining obligation, derived
        // from the obligation and repayBps by a helper that is verified offline
        // (`scripts/lib/repayment.ts`). Not a number invented here.
        const saleAmount = settlementVolumeFor(available, input.repayBps);
        if (saleAmount === null) {
          throw new DemoError(
            "cannot derive a rail-A settlement volume with repayBps 0; " +
              "the Pact can never reach Repaid in that configuration",
          );
        }
        const nonce = afterClose ? afterClose.nextSaleNonce : 1n;

        console.log(
          `\n   rail A: remaining obligation ${formatUsdc(available)}, repayBps ${input.repayBps} ` +
            `-> settlement volume ${formatUsdc(saleAmount)} paid by ${payer.label}`,
        );
        note(
          "this is ONE settlement of accumulated counter sales, not one phone case: the funder leg " +
            `is ${formatUsdc(available)}, the fee leg is derived from Config.platform_fee_bps, ` +
            "and the remainder is Carmen's.",
        );

        await runStep(
          connection,
          mode,
          { label: `8/9 repay_split — rail A settlement of ${formatUsdc(saleAmount)}` },
          [
            await repaySplit({ programId }, {
              payer: payer.payer.publicKey,
              pact: state.pact,
              nonce,
              amount: saleAmount,
              payerAta: payer.payerAta,
              funder: input.luis.publicKey,
              funderAta: luisAta,
              merchant: input.carmen.publicKey,
              merchantAta: carmenAta,
              feeAuthority,
              feeVault,
              usdcMint: mint,
            }),
          ],
          [payer.payer],
        );

        const afterRailA = await readPact(connection, programId, state.pact);
        if (afterRailA) {
          note(
            afterRailA.state === "repaid"
              ? "the Pact is Repaid: evaluate_pact can now score the terminal state"
              : `the Pact is ${afterRailA.state}, NOT Repaid: evaluate_pact will not level anything up`,
          );
        }
      }
    }
  }

  await evaluatePactStep(connection, mode, programId, input, state, closeDate);

  return finish(mode, input);
}

type SalePayer =
  | { kind: "ok"; payer: Keypair; payerAta: PublicKey; label: string }
  | { kind: "skip"; reason: string };

/**
 * Who pays a rail-A sale: the customer at the counter, NOT the borrower.
 *
 * The program does not care who signs (`payer` signs and pays in the same
 * instruction), so a driver can accidentally make Carmen pay herself and call it
 * a sale. That is why a distinct buyer keypair is required, and why the
 * borrower-as-buyer case has to be asked for explicitly and is labelled.
 */
async function resolveSalePayer(input: Inputs, mode: RunMode): Promise<SalePayer> {
  if (input.simulateBuyerAsBorrower) {
    return {
      kind: "ok",
      payer: input.carmen,
      payerAta: getAssociatedTokenAddressSync(input.mint, input.carmen.publicKey),
      label: "SIMULATED BUYER = Carmen (fixture only: the merchant leg is a self-transfer)",
    };
  }

  try {
    const buyer = loadKeypair("buyer", input.buyerKeypair);
    return {
      kind: "ok",
      payer: buyer,
      payerAta: getAssociatedTokenAddressSync(input.mint, buyer.publicKey),
      label: `${short(buyer.publicKey)} (buyer, distinct from Carmen)`,
    };
  } catch (error) {
    return {
      kind: "skip",
      reason:
        `${(error as Error).message} ` +
        "Either create a buyer wallet yourself and pass --buyer-keypair, or pass " +
        "--simulate-buyer-as-borrower to accept a labelled fixture where Carmen pays herself.",
    };
  }
}

/**
 * `evaluate_pact` with the optional accounts OMITTED, not zero-filled.
 *
 * Anchor's convention is that an absent optional account is passed as the
 * program id. Handing it the address of a DailyClose that does not exist makes
 * the transaction fail account resolution, so this function only passes an
 * optional account after observing that it exists on this cluster.
 */
async function evaluatePactStep(
  connection: ReturnType<typeof connect>,
  mode: RunMode,
  programId: PublicKey,
  input: Inputs,
  state: Pick<ChainState, "pact" | "purchaseOrder">,
  closeDate: number | null,
): Promise<void> {
  let dailyCloseAddress: PublicKey | undefined;
  if (closeDate !== null) {
    const close = await fetchDailyClose({ connection, programId }, state.pact, closeDate);
    if (close) {
      dailyCloseAddress = dailyClosePda(programId, state.pact, closeDate)[0];
    } else {
      note(`no DailyClose account for ${closeDate}: evaluate_pact runs without it (omitted, not zeroed)`);
    }
  }

  const order = await readOrder(connection, programId, state.purchaseOrder);
  if (!order) {
    note(
      "no PurchaseOrder account: omitting it. A catalog Pact without its order can never level up " +
        "(the program fails closed on purpose).",
    );
  }

  const before = await fetchMerchantProfile({ connection, programId }, input.carmen.publicKey);

  await runStep(
    connection,
    mode,
    { label: "9/9 evaluate_pact — deterministic level rules (idempotent, permissionless)" },
    [
      await evaluatePact({ programId }, {
        caller: input.officer.publicKey,
        merchant: input.carmen.publicKey,
        pact: state.pact,
        dailyClose: dailyCloseAddress,
        purchaseOrder: order ? state.purchaseOrder : undefined,
      }),
    ],
    [input.officer],
  );

  const after = await readPact(connection, programId, state.pact);
  const profileAfter = await fetchMerchantProfile({ connection, programId }, input.carmen.publicKey);

  if (!after) return;

  note(
    `pact state ${after.state}, evaluated ${after.evaluated}, has_late_close ${after.hasLateClose}, ` +
      `order ${short(after.order ?? "none")}`,
  );

  if (!before || !profileAfter) {
    note("merchant profile unreadable before/after: the level change is not reported");
    return;
  }

  if (profileAfter.level > before.level) {
    note(
      `level-up OBSERVED: ${before.level} -> ${profileAfter.level} ` +
        `(on_time_payments ${before.onTimePayments} -> ${profileAfter.onTimePayments}, ` +
        `confirmed_deliveries ${before.confirmedDeliveries} -> ${profileAfter.confirmedDeliveries})`,
    );
    return;
  }

  // Not a failure of the script: state exactly which program condition the
  // on-chain state does not satisfy. Classification lives in a verified helper.
  const reasons = levelUpBlockers({
    pactState: after.state,
    evaluated: after.evaluated,
    hasLateClose: after.hasLateClose,
    order: order
      ? {
          state: order.state,
          releasedByConfirmation: order.releasedByConfirmation,
          disputeOpenedBy: order.dispute.openedBy,
          disputeSupplierBps: order.dispute.supplierBps,
        }
      : null,
  });
  note(
    `no level-up this run: ${reasons.length > 0 ? reasons.join("; ") : "the credit condition was not met"} ` +
      `(level stays ${profileAfter.level}, confirmed_deliveries ${profileAfter.confirmedDeliveries})`,
  );
}

async function readPact(
  connection: ReturnType<typeof connect>,
  programId: PublicKey,
  pact: PublicKey,
): Promise<PactAccount | null> {
  return fetchPactByAddress({ connection, programId }, pact);
}

async function readOrder(
  connection: ReturnType<typeof connect>,
  programId: PublicKey,
  purchaseOrder: PublicKey,
): Promise<PurchaseOrderAccount | null> {
  return fetchPurchaseOrderByAddress({ connection, programId }, purchaseOrder);
}

function finish(mode: RunMode, input: Inputs): number {
  heading("done");
  if (!mode.send) {
    note("plan mode: nothing was signed or sent. Re-run with --send.");
  } else {
    note(`flow "${input.flow}" completed on ${mode.rpcUrl}.`);
  }
  note("TEST DATA ONLY: fictional personas, test tokens, no real money.");
  return 0;
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    if (error instanceof DemoError) {
      console.error(`\ndemo-catalog: ${error.message}`);
      process.exitCode = 2;
      return;
    }
    console.error(`\ndemo-catalog failed: ${(error as Error).stack ?? error}`);
    process.exitCode = 1;
  });
